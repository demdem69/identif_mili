import type { Vehicle, VehicleStats } from '../types';
import { VEHICLE_SOURCES } from '../data/sources';

const WP_API = 'https://en.wikipedia.org/w/api.php';
const WD_API = 'https://www.wikidata.org/w/api.php';
const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';

const SRC_CACHE_PREFIX = 'mili_src_v2_';
const SRC_CACHE_TTL = 24 * 3600 * 1000;
const PHOTO_CACHE_PREFIX = 'mili_photos_';
const PHOTO_CACHE_TTL = 7 * 24 * 3600 * 1000;
const STATS_KEY = 'mili_stats_v1';

const MAX_IMAGES_PER_VEHICLE = 12;
const MAX_SUBCATS_PER_CATEGORY = 20;

const slugify = (title: string) =>
  title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');

/**
 * Détecte les articles qui ne sont PAS un matériel particulier :
 * listes (« List of… »), pages de désambiguïsation, ou l'article générique
 * du concept de la catégorie (ex. « Main battle tank » dans « Main battle tanks »).
 */
function isGenericArticle(title: string, category: string, extract?: string): boolean {
  const t = title.toLowerCase().trim();
  if (/^(list of|liste des|category:|catégorie:|template:|fichier:|file:)/.test(t)) return true;
  if (extract) {
    const head = extract.slice(0, 220).toLowerCase();
    if (/may refer to|disambiguation page|est une page d'homonymie/.test(head)) return true;
    if (/^(a|an|the)\s+[a-zà-ÿ\s-]+\s+(is|are)\s+(a\s+)?(type|class|category|genre)\s+of/.test(head)) return true;
  }
  const concept = category.replace(/^Category:/i, '').toLowerCase().replace(/s$/, '').trim();
  const norm = t.replace(/s$/, '').trim();
  if (concept && (norm === concept || concept === norm)) return true;
  return false;
}

async function apiGet(base: string, params: Record<string, string>): Promise<any> {
  const url = `${base}?origin=*&format=json&formatversion=2&${new URLSearchParams(params).toString()}`;
  let lastError: unknown = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetch(url, {
        headers: { 'Api-User-Agent': 'IdentifMili/1.0 (educational, github pages)' },
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return await res.json();
    } catch (e) {
      lastError = e;
      await new Promise(r => setTimeout(r, 400 * (attempt + 1)));
    }
  }
  throw lastError;
}

async function fetchCategoryTitles(category: string): Promise<string[]> {
  const titles: string[] = [];
  let cmcontinue = '';
  do {
    const params: Record<string, string> = {
      action: 'query',
      list: 'categorymembers',
      cmtitle: category,
      cmtype: 'page',
      cmnamespace: '0',
      cmlimit: '500',
    };
    if (cmcontinue) params.cmcontinue = cmcontinue;
    const data = await apiGet(WP_API, params);
    for (const m of data?.query?.categorymembers ?? []) {
      if (typeof m.title === 'string') titles.push(m.title);
    }
    cmcontinue = data?.continue?.cmcontinue ?? '';
  } while (cmcontinue);
  return titles;
}

/**
 * Arbre de catégorie : articles directs + articles des sous-catégories
 * (les véhicules sont rangés par pays, ex. « …of France »).
 */
async function fetchCategoryTree(category: string, depth = 1): Promise<string[]> {
  const titles = await fetchCategoryTitles(category);
  if (depth <= 0) return titles;

  const subcats: string[] = [];
  let cmcontinue = '';
  do {
    const params: Record<string, string> = {
      action: 'query',
      list: 'categorymembers',
      cmtitle: category,
      cmtype: 'subcat',
      cmlimit: '500',
    };
    if (cmcontinue) params.cmcontinue = cmcontinue;
    const data = await apiGet(WP_API, params);
    for (const m of data?.query?.categorymembers ?? []) {
      if (typeof m.title === 'string') subcats.push(m.title);
    }
    cmcontinue = data?.continue?.cmcontinue ?? '';
  } while (cmcontinue);

  const subs = subcats.slice(0, MAX_SUBCATS_PER_CATEGORY);
  for (let i = 0; i < subs.length; i += 6) {
    await Promise.all(subs.slice(i, i + 6).map(async sc => {
      try {
        titles.push(...await fetchCategoryTree(sc, depth - 1));
      } catch { /* sous-catégorie ignorée */ }
    }));
  }
  return titles;
}

interface PageMeta {
  title: string;
  qid?: string;
  thumbnail?: string;
  extract?: string;
  images?: string[];
}

async function fetchPagesMeta(titles: string[]): Promise<Map<string, PageMeta>> {
  const map = new Map<string, PageMeta>();
  for (let i = 0; i < titles.length; i += 50) {
    const data = await apiGet(WP_API, {
      action: 'query',
      prop: 'pageimages|pageprops|extracts|images',
      exintro: '1',
      explaintext: '1',
      exsentences: '5',
      pithumbsize: '800',
      imlimit: String(MAX_IMAGES_PER_VEHICLE),
      redirects: '1',
      titles: titles.slice(i, i + 50).join('|'),
    });
    for (const p of data?.query?.pages ?? []) {
      if (p.ns !== 0 || !p.title) continue;
      map.set(p.title, {
        title: p.title,
        qid: p.pageprops?.wikibase_item,
        thumbnail: p.thumbnail?.source,
        extract: typeof p.extract === 'string' ? p.extract.trim() : undefined,
        images: Array.isArray(p.images) ? p.images.map((im: any) => im.title).filter(Boolean) : [],
      });
    }
  }
  return map;
}

const isImageUrl = (url: string) => /\.(jpe?g|png|webp|gif)$/i.test(url);

/** Résout les URLs (vignettes 800px) d'une liste de fichiers (File:...) */
async function fetchImageUrls(fileTitles: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  for (let i = 0; i < fileTitles.length; i += 50) {
    const data = await apiGet(WP_API, {
      action: 'query',
      prop: 'imageinfo',
      iiprop: 'url',
      iiurlwidth: '800',
      titles: fileTitles.slice(i, i + 50).join('|'),
    });
    for (const p of data?.query?.pages ?? []) {
      const info = p.imageinfo?.[0];
      const url = info?.thumburl || info?.url;
      if (p.title && url && isImageUrl(url)) map.set(p.title, url);
    }
  }
  return map;
}

async function fetchWikidataClaims(
  qids: string[]
): Promise<Map<string, { commonsCategory?: string; countryQid?: string }>> {
  const map = new Map<string, { commonsCategory?: string; countryQid?: string }>();
  for (let i = 0; i < qids.length; i += 50) {
    const batch = qids.slice(i, i + 50);
    const data = await apiGet(WD_API, {
      action: 'wbgetentities',
      ids: batch.join('|'),
      props: 'claims',
    });
    for (const qid of batch) {
      const claims = data?.entities?.[qid]?.claims;
      if (!claims) continue;
      map.set(qid, {
        commonsCategory: claims.P373?.[0]?.mainsnak?.datavalue?.value,
        countryQid: claims.P17?.[0]?.mainsnak?.datavalue?.value?.id,
      });
    }
  }
  return map;
}

async function fetchLabels(qids: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>();
  for (let i = 0; i < qids.length; i += 50) {
    const batch = qids.slice(i, i + 50);
    const data = await apiGet(WD_API, {
      action: 'wbgetentities',
      ids: batch.join('|'),
      props: 'labels',
      languages: 'en|fr',
    });
    for (const qid of batch) {
      const labels = data?.entities?.[qid]?.labels;
      if (labels) map.set(qid, labels.fr?.value || labels.en?.value || qid);
    }
  }
  return map;
}

async function fetchCommonsPhotos(commonsCategory: string): Promise<string[]> {
  const cat = commonsCategory.startsWith('Category:')
    ? commonsCategory
    : `Category:${commonsCategory}`;
  const urls: string[] = [];
  let cmcontinue = '';
  do {
    const params: Record<string, string> = {
      action: 'query',
      list: 'categorymembers',
      cmtitle: cat,
      cmtype: 'file',
      cmlimit: '200',
      prop: 'imageinfo',
      iiprop: 'url',
      iiurlwidth: '1200',
    };
    if (cmcontinue) params.cmcontinue = cmcontinue;
    try {
      const data = await apiGet(COMMONS_API, params);
      for (const m of data?.query?.categorymembers ?? []) {
        const info = m.imageinfo?.[0];
        const url = info?.thumburl || info?.url;
        if (url && isImageUrl(url)) urls.push(url);
      }
      cmcontinue = data?.continue?.cmcontinue ?? '';
    } catch {
      break;
    }
  } while (cmcontinue);
  return urls;
}

/**
 * Charge UN deck (une catégorie source) en interrogeant Wikipédia en direct.
 * Cache localStorage 24h par source pour éviter tout rechargement au refresh.
 */
export async function loadSourceVehicles(src: (typeof VEHICLE_SOURCES)[number]): Promise<Vehicle[]> {
  const cacheKey = SRC_CACHE_PREFIX + slugify(src.category);
  try {
    const cached = localStorage.getItem(cacheKey);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed?.ts && Date.now() - parsed.ts < SRC_CACHE_TTL && Array.isArray(parsed.vehicles)) {
        return parsed.vehicles as Vehicle[];
      }
    }
  } catch { /* cache illisible */ }

  const titles = Array.from(new Set(await fetchCategoryTree(src.category, 1)));
  if (titles.length === 0) return [];

  const meta = await fetchPagesMeta(titles);
  const imageUrlMap = await fetchImageUrls(
    Array.from(new Set(Array.from(meta.values()).flatMap(m => m.images ?? [])))
  );
  const qids = Array.from(meta.values()).map(m => m.qid).filter((q): q is string => !!q);
  const claims = await fetchWikidataClaims(qids);
  const countryLabels = await fetchLabels(Array.from(new Set(
    Array.from(claims.values()).map(c => c.countryQid).filter((q): q is string => !!q)
  )));

  const vehicles: Vehicle[] = [];
  for (const [title, m] of meta.entries()) {
    if (isGenericArticle(title, src.category, m.extract)) continue;
    const claim = m.qid ? claims.get(m.qid) : undefined;
    const articleImages = (m.images ?? [])
      .map(t => imageUrlMap.get(t))
      .filter((u): u is string => !!u);
    const imageUrls = Array.from(new Set([m.thumbnail, ...articleImages].filter((u): u is string => !!u)));
    if (imageUrls.length === 0) continue; // pas de fiche sans image
    vehicles.push({
      id: slugify(title),
      name: m.title.replace(/\s*\(.*?\)\s*/g, ' ').replace(/\s+/g, ' ').trim(),
      category: src.group,
      subCategory: src.sub,
      country: claim?.countryQid ? countryLabels.get(claim.countryQid) || '' : '',
      description: m.extract || '',
      thumbnail: m.thumbnail || '',
      imageUrls,
      commonsCategory: claim?.commonsCategory,
      pageUrl: `https://en.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_'))}`,
    });
  }

  vehicles.sort((a, b) => a.name.localeCompare(b.name, 'en'));

  try {
    localStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), vehicles }));
  } catch { /* quota: reste en mémoire */ }

  return vehicles;
}

/**
 * Charge TOUTES les sources progressivement (bouton « tout charger »),
 * en réutilisant le cache par source.
 */
export async function buildVehicleDB(
  onProgress?: (done: number, total: number, label: string) => void,
  onVehicles?: (vehicles: Vehicle[]) => void
): Promise<Vehicle[]> {
  const vehicles: Vehicle[] = [];
  const seen = new Set<string>();
  let done = 0;

  for (let i = 0; i < VEHICLE_SOURCES.length; i += 3) {
    await Promise.all(VEHICLE_SOURCES.slice(i, i + 3).map(async src => {
      try {
        const vs = await loadSourceVehicles(src);
        for (const v of vs) if (!seen.has(v.id)) { seen.add(v.id); vehicles.push(v); }
      } catch (e) {
        console.warn('Catégorie ignorée:', src.category, e);
      } finally {
        done++;
        vehicles.sort((a, b) => a.name.localeCompare(b.name, 'en'));
        onProgress?.(done, VEHICLE_SOURCES.length, src.sub);
        onVehicles?.([...vehicles]);
      }
    }));
  }

  return vehicles;
}

/**
 * Galerie photos d'un véhicule : catégorie Wikimedia Commons si connue,
 * sinon les images de l'article Wikipédia. Cache 7 jours.
 */
export async function fetchVehiclePhotos(vehicle: Vehicle): Promise<string[]> {
  try {
    const cached = localStorage.getItem(PHOTO_CACHE_PREFIX + vehicle.id);
    if (cached) {
      const parsed = JSON.parse(cached);
      if (parsed?.ts && Date.now() - parsed.ts < PHOTO_CACHE_TTL && Array.isArray(parsed.urls) && parsed.urls.length > 0) {
        return parsed.urls;
      }
    }
  } catch { /* ignore */ }

  let urls: string[] = [];
  if (vehicle.commonsCategory) urls = await fetchCommonsPhotos(vehicle.commonsCategory);
  // Fusion galerie Commons + images de l'article Wikipédia (plusieurs photos garanties)
  urls = Array.from(new Set([...urls, ...(vehicle.imageUrls || [])])).slice(0, 40);
  if (urls.length === 0 && vehicle.thumbnail) urls = [vehicle.thumbnail];

  try {
    localStorage.setItem(PHOTO_CACHE_PREFIX + vehicle.id, JSON.stringify({ ts: Date.now(), urls }));
  } catch { /* ignore */ }

  return urls;
}

/* ---- Statistiques de révision (localStorage) ---- */

export function getAllStats(): Record<string, VehicleStats> {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function recordResult(vehicleId: string, correct: boolean): void {
  const stats = getAllStats();
  const prev = stats[vehicleId] || { reviews: 0, correct: 0 };
  stats[vehicleId] = {
    reviews: prev.reviews + 1,
    correct: prev.correct + (correct ? 1 : 0),
  };
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(stats));
  } catch { /* ignore */ }
}
