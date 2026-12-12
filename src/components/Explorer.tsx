import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Group, Vehicle, VehicleSource } from '../types';
import { fetchVehiclePhotos } from '../lib/wikipedia';

interface ExplorerProps {
  vehicles: Vehicle[];
  sources: VehicleSource[];
  loadedKeys: Set<string>;
  loadingKeys: Set<string>;
  allProgress: { done: number; total: number; label: string } | null;
  onLoadSource: (src: VehicleSource) => Promise<Vehicle[]>;
  onLoadAll: () => void;
}

const groupChipClass = (g: string) =>
  g === 'Terrestre'
    ? 'bg-lime-400/15 text-lime-300 border-lime-400/20'
    : g === 'Aérien'
      ? 'bg-sky-400/15 text-sky-300 border-sky-400/20'
      : 'bg-yellow-400/15 text-yellow-300 border-yellow-400/20';

const keyOf = (src: VehicleSource) => `${src.group}::${src.sub}`;

export default function Explorer({
  vehicles, sources, loadedKeys, loadingKeys, allProgress, onLoadSource, onLoadAll,
}: ExplorerProps) {
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState<Group | 'Tous'>('Tous');
  const [sub, setSub] = useState('Tous');
  const [country, setCountry] = useState('Tous');
  const [selected, setSelected] = useState<Vehicle | null>(null);
  const [photos, setPhotos] = useState<string[]>([]);
  const [photosLoading, setPhotosLoading] = useState(false);
  const [imgIdx, setImgIdx] = useState(0);
  const scrollRef = useRef(0);

  const groupOptions = useMemo(
    () => ['Tous', ...Array.from(new Set(sources.map(s => s.group)))] as (Group | 'Tous')[],
    [sources]
  );

  // Types : tous les types si aucun milieu choisi, sinon ceux du milieu
  const subs = useMemo(() => {
    const list = group === 'Tous' ? sources : sources.filter(s => s.group === group);
    return Array.from(new Set(list.map(s => s.sub)));
  }, [group, sources]);

  const activeSource = useMemo(() => {
    if (group === 'Tous' || sub === 'Tous') return null;
    return sources.find(s => s.group === group && s.sub === sub) ?? null;
  }, [group, sub, sources]);

  // Chargement à la demande du deck sélectionné
  useEffect(() => {
    if (!activeSource) return;
    const key = keyOf(activeSource);
    if (!loadedKeys.has(key) && !loadingKeys.has(key)) void onLoadSource(activeSource);
  }, [activeSource, loadedKeys, loadingKeys, onLoadSource]);

  const activeLoading = activeSource ? loadingKeys.has(keyOf(activeSource)) : false;
  const activeLoaded = activeSource ? loadedKeys.has(keyOf(activeSource)) : true;

  // Sous-catégories « pays » : tous les véhicules d'une catégorie sont dans le
  // même menu, et les pays apparaissent comme sous-niveaux.
  const countries = useMemo(() => {
    let pool = vehicles;
    if (group !== 'Tous') pool = pool.filter(v => v.category === group);
    if (sub !== 'Tous') pool = pool.filter(v => v.subCategory === sub);
    return Array.from(new Set(pool.map(v => v.country).filter(Boolean))).sort((a, b) => a.localeCompare(b, 'fr'));
  }, [vehicles, group, sub]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return vehicles.filter(v => {
      const okSearch = !q ||
        v.name.toLowerCase().includes(q) ||
        v.country.toLowerCase().includes(q) ||
        v.subCategory.toLowerCase().includes(q);
      const okGroup = group === 'Tous' || v.category === group;
      const okSub = sub === 'Tous' || v.subCategory === sub;
      const okCountry = country === 'Tous' || v.country === country;
      return okSearch && okGroup && okSub && okCountry;
    });
  }, [vehicles, search, group, sub, country]);

  const unloadedCount = sources.filter(s => !loadedKeys.has(keyOf(s))).length;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelected(null);
      if (!selected || photos.length < 2) return;
      if (e.key === 'ArrowRight') setImgIdx(i => (i + 1) % photos.length);
      if (e.key === 'ArrowLeft') setImgIdx(i => (i - 1 + photos.length) % photos.length);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected, photos.length]);

  useEffect(() => {
    setImgIdx(0);
    setPhotos([]);
    if (selected) {
      scrollRef.current = window.scrollY;
      document.body.style.overflow = 'hidden';
      setPhotosLoading(true);
      fetchVehiclePhotos(selected)
        .then(setPhotos)
        .catch(() => setPhotos(selected.imageUrls.length ? selected.imageUrls : (selected.thumbnail ? [selected.thumbnail] : [])))
        .finally(() => setPhotosLoading(false));
    } else {
      document.body.style.overflow = '';
      window.scrollTo(0, scrollRef.current);
    }
    return () => { document.body.style.overflow = ''; };
  }, [selected]);

  return (
    <div className="max-w-6xl mx-auto px-4 pt-8 pb-16 animate-fade-up">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight mb-1">Explorer la base</h2>
          <p className="text-zinc-500 text-sm">
            {filtered.length} véhicule{filtered.length > 1 ? 's' : ''} chargé{filtered.length > 1 ? 's' : ''} · source Wikipédia / Commons
          </p>
        </div>
        {unloadedCount > 0 && (
          <button
            onClick={onLoadAll}
            disabled={allProgress !== null}
            className="px-5 py-2.5 rounded-full bg-white/5 border border-white/10 text-[11px] font-bold uppercase tracking-widest text-zinc-300 hover:border-accent/50 hover:text-accent transition-all disabled:opacity-40 active:scale-95"
          >
            {allProgress
              ? `Chargement… ${allProgress.done}/${allProgress.total}`
              : `Charger toute la base (${unloadedCount} decks restants)`}
          </button>
        )}
      </div>

      <div className="glass border border-white/5 rounded-3xl p-3 sm:p-4 mb-8 flex flex-col gap-3">
        <div className="relative">
          <svg viewBox="0 0 24 24" className="w-5 h-5 absolute left-4 top-1/2 -translate-y-1/2 text-zinc-500" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
          </svg>
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Rechercher dans les véhicules chargés…"
            className="w-full bg-white/5 border border-white/5 rounded-2xl pl-11 pr-4 py-3 text-sm outline-none focus:border-accent/50 focus:bg-white/[0.07] transition-colors placeholder:text-zinc-600"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-white/5 border border-white/5 rounded-full p-1">
            {groupOptions.map(g => (
              <button
                key={g}
                onClick={() => { setGroup(g); setSub('Tous'); setCountry('Tous'); }}
                className={`px-4 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wider transition-all ${
                  group === g ? 'bg-accent text-ink' : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {g}
              </button>
            ))}
          </div>

          {subs.length > 0 && (
            <div className="flex gap-2 overflow-x-auto pb-1 flex-1 [scrollbar-width:thin]">
              <Chip active={sub === 'Tous'} onClick={() => { setSub('Tous'); setCountry('Tous'); }}>
                Tous ({vehicles.filter(v =>
                  (group === 'Tous' || v.category === group) &&
                  (country === 'Tous' || v.country === country)
                ).length})
              </Chip>
              {(group === 'Tous' ? sources : sources.filter(s => s.group === group)).map(s => {
                const loaded = loadedKeys.has(keyOf(s));
                const loading = loadingKeys.has(keyOf(s));
                const count = vehicles.filter(v =>
                  (group === 'Tous' || v.category === group) &&
                  (country === 'Tous' || v.country === country) &&
                  v.subCategory === s.sub
                ).length;
                return (
                  <Chip key={keyOf(s)} active={sub === s.sub} onClick={() => { setSub(s.sub); setCountry('Tous'); }}>
                    {s.sub}
                    <span className={`ml-1.5 text-[9px] ${loaded ? 'text-accent' : 'text-zinc-600'}`}>
                      {loading ? '…' : loaded ? count : '○'}
                    </span>
                  </Chip>
                );
              })}
            </div>
          )}

          {countries.length > 0 && (
            <div className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:thin]">
              <Chip active={country === 'Tous'} onClick={() => setCountry('Tous')}>
                Tous les pays ({vehicles.filter(v =>
                  (group === 'Tous' || v.category === group) &&
                  (sub === 'Tous' || v.subCategory === sub)
                ).length})
              </Chip>
              {countries.map(c => (
                <Chip key={c} active={country === c} onClick={() => setCountry(c)}>
                  {c} ({vehicles.filter(v =>
                    (group === 'Tous' || v.category === group) &&
                    (sub === 'Tous' || v.subCategory === sub) &&
                    v.country === c
                  ).length})
                </Chip>
              ))}
            </div>
          )}
        </div>
      </div>

      {activeSource && !activeLoaded && (
        <div className="mb-6 flex items-center gap-3 rounded-2xl border border-accent/20 bg-accent/5 px-5 py-4 text-sm text-zinc-300">
          <span className="w-4 h-4 rounded-full border-2 border-accent/30 border-t-accent animate-spin shrink-0" />
          {activeLoading
            ? `Chargement du deck « ${activeSource.sub} » depuis Wikipédia…`
            : `Cliquez pour charger le deck « ${activeSource.sub} »`}
          {!activeLoading && (
            <button
              onClick={() => onLoadSource(activeSource)}
              className="ml-auto px-4 py-1.5 rounded-full bg-accent text-ink text-[10px] font-bold uppercase tracking-widest active:scale-95"
            >
              Charger
            </button>
          )}
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="py-24 text-center border border-dashed border-white/10 rounded-3xl text-zinc-600 text-xs font-bold uppercase tracking-[0.3em]">
          {activeSource && !activeLoaded ? 'Deck en attente de chargement' : 'Aucun véhicule chargé pour ce filtre'}
        </div>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-5">
          {filtered.map(v => (
            <button
              key={v.id}
              onClick={() => setSelected(v)}
              className="group text-left rounded-3xl overflow-hidden bg-zinc-900/60 border border-white/5 hover:border-accent/40 hover:-translate-y-1 transition-all duration-300 active:scale-[0.98]"
            >
              <div className="relative aspect-[4/3] bg-zinc-950 overflow-hidden">
                {v.thumbnail ? (
                  <img
                    src={v.thumbnail}
                    alt={v.name}
                    loading="lazy"
                    className="w-full h-full object-cover group-hover:scale-110 transition-transform duration-700"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-zinc-800">
                    <svg viewBox="0 0 24 24" className="w-10 h-10" fill="none" stroke="currentColor" strokeWidth="1.4"><rect x="3" y="7" width="18" height="11" rx="2"/><path d="M8 7l2-3h4l2 3"/></svg>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/90 via-transparent to-transparent" />
                <span className={`absolute top-2.5 left-2.5 text-[8px] font-mono font-semibold uppercase tracking-widest px-2 py-1 rounded-full backdrop-blur-md border ${groupChipClass(v.category)}`}>
                  {v.category}
                </span>
                {v.imageUrls.length > 1 && (
                  <span className="absolute top-2.5 right-2.5 flex items-center gap-1 text-[8px] font-mono font-semibold px-2 py-1 rounded-full backdrop-blur-md bg-black/60 text-zinc-300 border border-white/10">
                    <svg viewBox="0 0 24 24" className="w-2.5 h-2.5" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7l2-3h4l2 3"/><circle cx="12" cy="13" r="3.5"/></svg>
                    {v.imageUrls.length}
                  </span>
                )}
                <div className="absolute bottom-2.5 left-3 right-3">
                  <div className="font-display font-semibold text-sm text-white leading-tight line-clamp-2 group-hover:text-accent transition-colors">
                    {v.name}
                  </div>
                </div>
              </div>
              <div className="px-3 py-2.5 flex items-center justify-between gap-2">
                <span className="text-[9px] font-mono uppercase tracking-wider text-zinc-500 truncate">{v.subCategory}</span>
                {v.country && <span className="text-[9px] text-zinc-400 truncate">{v.country}</span>}
              </div>
            </button>
          ))}
        </div>
      )}

      {selected && createPortal(
        <div
          className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-6 animate-pop"
          onClick={() => setSelected(null)}
        >
          <div
            className="bg-zinc-900 border border-white/10 rounded-t-3xl sm:rounded-3xl w-full max-w-2xl max-h-[92vh] overflow-y-auto shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="relative aspect-video bg-black flex items-center justify-center group">
              {photosLoading ? (
                <span className="w-9 h-9 rounded-full border-2 border-white/10 border-t-accent animate-spin" />
              ) : photos.length > 0 ? (
                <img src={photos[imgIdx]} alt={selected.name} className="w-full h-full object-contain p-3" />
              ) : (
                <svg viewBox="0 0 24 24" className="w-14 h-14 text-zinc-800" fill="none" stroke="currentColor" strokeWidth="1.2"><rect x="3" y="7" width="18" height="11" rx="2"/><path d="M8 7l2-3h4l2 3"/></svg>
              )}

              {photos.length > 1 && (
                <>
                  <button
                    onClick={() => setImgIdx(i => (i - 1 + photos.length) % photos.length)}
                    className="absolute left-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full glass border border-white/10 hover:bg-accent hover:text-ink hover:border-accent flex items-center justify-center transition-all"
                  >
                    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
                  </button>
                  <button
                    onClick={() => setImgIdx(i => (i + 1) % photos.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full glass border border-white/10 hover:bg-accent hover:text-ink hover:border-accent flex items-center justify-center transition-all"
                  >
                    <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6"/></svg>
                  </button>
                  <span className="absolute bottom-3 left-1/2 -translate-x-1/2 text-[10px] font-mono px-2.5 py-1 rounded-full glass border border-white/10 text-zinc-300">
                    {imgIdx + 1} / {photos.length}
                  </span>
                </>
              )}

              <button
                onClick={() => setSelected(null)}
                className="absolute top-3 right-3 w-9 h-9 rounded-full glass border border-white/10 hover:bg-red-500 hover:border-red-500 hover:text-white flex items-center justify-center transition-all"
              >
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
              </button>
            </div>

            {photos.length > 1 && (
              <div className="flex gap-2 overflow-x-auto px-4 py-3 border-t border-white/5 bg-zinc-950/60 [scrollbar-width:thin]">
                {photos.map((url, i) => (
                  <button
                    key={`${url}-${i}`}
                    onClick={() => setImgIdx(i)}
                    className={`shrink-0 w-16 h-12 rounded-lg overflow-hidden border transition-all ${
                      i === imgIdx ? 'border-accent ring-1 ring-accent/50' : 'border-white/10 hover:border-white/30 opacity-70 hover:opacity-100'
                    }`}
                    title={`Photo ${i + 1}`}
                  >
                    <img src={url} alt="" loading="lazy" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}

            <div className="p-6 sm:p-8">
              <div className="flex flex-wrap items-center gap-2 mb-3">
                <span className={`text-[9px] font-mono font-semibold uppercase tracking-widest px-2.5 py-1 rounded-full border ${groupChipClass(selected.category)}`}>
                  {selected.category}
                </span>
                <span className="text-[9px] font-mono uppercase tracking-widest px-2.5 py-1 rounded-full bg-white/5 border border-white/10 text-zinc-400">
                  {selected.subCategory}
                </span>
                {selected.country && (
                  <span className="text-[9px] font-mono uppercase tracking-widest px-2.5 py-1 rounded-full bg-accent/10 text-accent border border-accent/20">
                    {selected.country}
                  </span>
                )}
              </div>

              <div className="flex items-center justify-between gap-4 mb-4">
                <h3 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">{selected.name}</h3>
                {photos.length > 0 && (
                  <span className="text-[9px] font-mono uppercase tracking-widest text-zinc-500 border border-white/10 rounded-full px-3 py-1.5 shrink-0">
                    Galerie · {photos.length} photo{photos.length > 1 ? 's' : ''}
                  </span>
                )}
              </div>

              {selected.description && (
                <p className="text-sm text-zinc-400 leading-relaxed mb-6 bg-white/[0.03] border border-white/5 rounded-2xl p-4">
                  {selected.description}
                </p>
              )}

              <a
                href={selected.pageUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-accent hover:text-lime-300 transition-colors"
              >
                Lire l'article Wikipédia
                <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M8 7h9v9"/></svg>
              </a>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`shrink-0 px-3.5 py-1.5 rounded-full text-[11px] font-semibold border transition-all ${
        active
          ? 'bg-accent text-ink border-accent'
          : 'bg-white/5 text-zinc-400 border-white/5 hover:text-zinc-100 hover:border-white/15'
      }`}
    >
      {children}
    </button>
  );
}
