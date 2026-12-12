import { useCallback, useEffect, useMemo, useState } from 'react';
import type { Deck, Vehicle, VehicleSource } from '../types';
import { fetchVehiclePhotos, recordResult } from '../lib/wikipedia';

interface RevisionProps {
  vehicles: Vehicle[];
  sources: VehicleSource[];
  loadedKeys: Set<string>;
  loadingKeys: Set<string>;
  onLoadSource: (src: VehicleSource) => Promise<Vehicle[]>;
}

const DECKS_KEY = 'mili_decks_v1';
const subKey = (g: string, s: string) => `${g}::${s}`;
const keyOf = (src: VehicleSource) => subKey(src.group, src.sub);

export default function Revision({ vehicles, sources, loadedKeys, loadingKeys, onLoadSource }: RevisionProps) {
  const [mode, setMode] = useState<'config' | 'session' | 'done'>('config');
  const [tab, setTab] = useState<'decks' | 'packs'>('decks');
  const [starting, setStarting] = useState(false);

  const [selGroups, setSelGroups] = useState<string[]>([]);
  const [selSubs, setSelSubs] = useState<string[]>([]);
  const [selIds, setSelIds] = useState<string[]>([]);
  const [search, setSearch] = useState('');
  const [deckName, setDeckName] = useState('');
  const [savedDecks, setSavedDecks] = useState<Deck[]>([]);

  const [queue, setQueue] = useState<Vehicle[]>([]);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [busy, setBusy] = useState(false);
  const [frontPhotos, setFrontPhotos] = useState<string[]>([]);
  const [frontIdx, setFrontIdx] = useState(0);
  const [backPhotos, setBackPhotos] = useState<string[]>([]);
  const [backIdx, setBackIdx] = useState(0);
  const [score, setScore] = useState({ good: 0, total: 0 });

  const groups = useMemo(() => Array.from(new Set(sources.map(s => s.group))).sort(), [sources]);

  const availableSubs = useMemo(() => {
    if (selGroups.length === 0) return [];
    return Array.from(new Set(
      sources.filter(s => selGroups.includes(s.group)).map(s => subKey(s.group, s.sub))
    )).sort((a, b) => a.localeCompare(b, 'fr'));
  }, [sources, selGroups]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(DECKS_KEY);
      if (raw) setSavedDecks(JSON.parse(raw));
    } catch { /* ignore */ }
  }, []);

  const current = queue[idx];

  const loadPhotos = useCallback(async (v: Vehicle | undefined, setter: (p: string[]) => void, random: boolean) => {
    if (!v) { setter([]); return; }
    try {
      const urls = await fetchVehiclePhotos(v);
      setter(urls);
      if (random && urls.length > 0) setFrontIdx(Math.floor(Math.random() * urls.length));
    } catch {
      setter(v.imageUrls.length ? v.imageUrls : (v.thumbnail ? [v.thumbnail] : []));
    }
  }, []);

  useEffect(() => {
    if (mode === 'session' && current) {
      loadPhotos(current, setFrontPhotos, true);
      setBackIdx(0);
    }
  }, [mode, idx, queue, current, loadPhotos]);

  useEffect(() => {
    if (flipped && current) loadPhotos(current, setBackPhotos, false);
  }, [flipped, current, loadPhotos]);

  const results = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return vehicles.filter(v => v.name.toLowerCase().includes(q) || v.country.toLowerCase().includes(q)).slice(0, 8);
  }, [search, vehicles]);

  const toggle = (list: string[], setList: (f: (p: string[]) => string[]) => void, val: string) =>
    setList(prev => prev.includes(val) ? prev.filter(x => x !== val) : [...prev, val]);

  const persist = (decks: Deck[]) => {
    localStorage.setItem(DECKS_KEY, JSON.stringify(decks));
    setSavedDecks(decks);
  };

  const saveDeck = () => {
    if (!deckName.trim()) return alert('Nommez votre pack.');
    if (!selGroups.length && !selSubs.length && !selIds.length) return alert('Sélection vide.');
    persist([{
      id: Date.now().toString(),
      name: deckName.trim(),
      groupNames: selGroups,
      subKeys: selSubs,
      itemIds: selIds,
      createdAt: new Date().toISOString(),
    }, ...savedDecks]);
    setDeckName('');
  };

  const resolve = (pool: Vehicle[], deck?: Deck): Vehicle[] => {
    const g = deck ? deck.groupNames : selGroups;
    const s = deck ? deck.subKeys : selSubs;
    const ids = deck ? deck.itemIds : selIds;
    const combined = [
      ...pool.filter(v => g.includes(v.category)),
      ...pool.filter(v => s.includes(subKey(v.category, v.subCategory))),
      ...pool.filter(v => ids.includes(v.id)),
    ];
    return Array.from(new Map(combined.map(v => [v.id, v])).values());
  };

  /** Charge à la demande les decks sélectionnés puis démarre la session. */
  const start = async (deck?: Deck) => {
    const gNames = deck ? deck.groupNames : selGroups;
    const sKeys = deck ? deck.subKeys : selSubs;

    const needed = sources.filter(s => {
      const inGroup = gNames.includes(s.group);
      const inSub = sKeys.includes(keyOf(s));
      return inGroup || inSub;
    });

    setStarting(true);
    try {
      const loaded = (await Promise.all(needed.map(s => onLoadSource(s)))).flat();
      const pool = [...vehicles, ...loaded];
      const list = resolve(pool, deck);
      if (!list.length) { alert('Sélection vide.'); return; }
      setQueue([...list].sort(() => Math.random() - 0.5));
      setIdx(0);
      setFlipped(false);
      setBusy(false);
      setFrontPhotos([]);
      setBackPhotos([]);
      setScore({ good: 0, total: 0 });
      setMode('session');
    } finally {
      setStarting(false);
    }
  };

  const rate = async (good: boolean) => {
    if (busy || !current) return;
    setBusy(true);
    recordResult(current.id, good);
    setScore(s => ({ good: s.good + (good ? 1 : 0), total: s.total + 1 }));
    setFlipped(false);
    await new Promise(r => setTimeout(r, 320));

    if (!good) {
      setQueue(prev => {
        const i = prev.findIndex(v => v.id === current.id);
        if (i === -1) return prev;
        return [...prev.slice(0, i), ...prev.slice(i + 1), prev[i]];
      });
    } else if (idx < queue.length - 1) {
      setIdx(i => i + 1);
    } else {
      setMode('done');
    }
    setBusy(false);
  };

  if (mode === 'done') {
    const pct = score.total > 0 ? Math.round((score.good / score.total) * 100) : 0;
    return (
      <div className="max-w-md mx-auto px-4 pt-24 pb-16 text-center animate-fade-up">
        <div className="w-20 h-20 mx-auto rounded-full bg-accent/10 border border-accent/30 flex items-center justify-center mb-8">
          <svg viewBox="0 0 24 24" className="w-10 h-10 text-accent" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
        </div>
        <h2 className="font-display text-4xl font-bold tracking-tight mb-2">Session terminée</h2>
        <p className="text-zinc-500 text-sm mb-8">Vos résultats sont enregistrés localement.</p>
        <div className="glass border border-white/5 rounded-3xl p-8 mb-8">
          <div className="font-display text-6xl font-bold text-accent mb-2">{pct}%</div>
          <div className="text-[10px] font-mono uppercase tracking-[0.3em] text-zinc-500">
            {score.good} / {score.total} identifications correctes
          </div>
        </div>
        <div className="flex gap-3">
          <button onClick={() => setMode('config')} className="flex-1 py-4 rounded-2xl border border-white/10 bg-white/5 text-sm font-bold uppercase tracking-wider hover:bg-white/10 transition-all active:scale-95">
            Changer de deck
          </button>
          <button onClick={() => start()} className="flex-1 py-4 rounded-2xl bg-accent text-ink text-sm font-bold uppercase tracking-wider hover:shadow-[0_0_24px_rgba(163,230,53,0.4)] transition-all active:scale-95">
            Rejouer
          </button>
        </div>
      </div>
    );
  }

  if (mode === 'session') {
    const front = frontPhotos.length ? Math.min(frontIdx, frontPhotos.length - 1) : 0;
    const back = backPhotos.length ? Math.min(backIdx, backPhotos.length - 1) : 0;
    return (
      <div className="max-w-xl mx-auto px-4 pt-8 pb-16 animate-fade-up">
        <div className="flex items-center justify-between mb-4">
          <span className="text-[10px] font-mono uppercase tracking-[0.3em] text-zinc-500">
            Carte {idx + 1} / {queue.length}
          </span>
          <button onClick={() => setMode('config')} className="text-[10px] font-bold uppercase tracking-widest text-zinc-500 hover:text-accent border border-white/10 rounded-full px-4 py-1.5 transition-colors">
            Quitter
          </button>
        </div>
        <div className="h-1.5 rounded-full bg-white/5 overflow-hidden mb-6">
          <div className="h-full bg-accent rounded-full transition-all duration-500" style={{ width: `${(idx / queue.length) * 100}%` }} />
        </div>

        <div className="flip-scene">
          <div
            onClick={() => !flipped && !busy && setFlipped(true)}
            className={`flip-inner relative h-[480px] sm:h-[540px] cursor-pointer ${flipped ? 'flipped' : ''}`}
          >
            <div className="flip-face absolute inset-0 rounded-3xl border border-white/10 bg-zinc-900 overflow-hidden flex flex-col">
              <div className="relative h-1 overflow-hidden">
                <div className="absolute left-0 right-0 h-0.5 bg-accent/60 shadow-[0_0_12px_rgba(163,230,53,0.8)] animate-scanline" />
              </div>
              <div className="flex-1 m-4 mb-0 rounded-2xl bg-black border border-white/5 flex items-center justify-center overflow-hidden relative">
                {frontPhotos.length > 0 ? (
                  <img src={frontPhotos[front]} alt="" className="w-full h-full object-contain p-3" />
                ) : (
                  <span className="w-9 h-9 rounded-full border-2 border-white/10 border-t-accent animate-spin" />
                )}
                {!flipped && (
                  <span className="absolute bottom-3 left-1/2 -translate-x-1/2 text-[9px] font-mono uppercase tracking-[0.3em] text-zinc-500 bg-black/60 px-3 py-1.5 rounded-full border border-white/5">
                    Toucher pour révéler
                  </span>
                )}
              </div>
              <div className="p-5 text-center">
                <span className="text-[9px] font-mono uppercase tracking-[0.4em] text-accent block mb-1.5">Photo aléatoire · Commons</span>
                <span className="font-display text-xl font-bold uppercase tracking-tight">Quel est ce véhicule ?</span>
              </div>
            </div>

            <div className="flip-face flip-back absolute inset-0 rounded-3xl border border-accent/30 bg-zinc-900 overflow-hidden flex flex-col">
              <div className="p-6 pb-0">
                <span className="text-[9px] font-mono uppercase tracking-widest text-accent block mb-1.5">
                  {current.category} / {current.subCategory}
                </span>
                <h3 className="font-display text-3xl font-bold tracking-tight leading-tight">{current.name}</h3>
                {current.country && <p className="text-xs text-zinc-500 mt-1 font-mono uppercase tracking-wider">{current.country}</p>}
              </div>
              <div className="flex-1 overflow-y-auto p-6 space-y-4">
                {backPhotos.length > 0 && (
                  <div className="relative rounded-2xl overflow-hidden bg-black border border-white/5 aspect-video flex items-center justify-center">
                    <img src={backPhotos[back]} alt={current.name} className="w-full h-full object-contain p-2" />
                    {backPhotos.length > 1 && (
                      <>
                        <button
                          onClick={e => { e.stopPropagation(); setBackIdx(i => (i - 1 + backPhotos.length) % backPhotos.length); }}
                          className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full glass border border-white/10 hover:bg-accent hover:text-ink flex items-center justify-center"
                        >
                          <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
                        </button>
                        <button
                          onClick={e => { e.stopPropagation(); setBackIdx(i => (i + 1) % backPhotos.length); }}
                          className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full glass border border-white/10 hover:bg-accent hover:text-ink flex items-center justify-center"
                        >
                          <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6"/></svg>
                        </button>
                        <span className="absolute bottom-2 left-1/2 -translate-x-1/2 text-[9px] font-mono px-2 py-0.5 rounded-full glass border border-white/10 text-zinc-300">
                          {back + 1}/{backPhotos.length}
                        </span>
                      </>
                    )}
                  </div>
                )}
                {current.description && (
                  <p className="text-[13px] text-zinc-400 leading-relaxed bg-white/[0.03] border border-white/5 rounded-2xl p-4">
                    {current.description}
                  </p>
                )}
                <a
                  href={current.pageUrl}
                  target="_blank"
                  rel="noreferrer"
                  onClick={e => e.stopPropagation()}
                  className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-accent hover:text-lime-300"
                >
                  Article Wikipédia
                  <svg viewBox="0 0 24 24" className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M7 17 17 7M8 7h9v9"/></svg>
                </a>
              </div>
            </div>
          </div>
        </div>

        <div className={`grid grid-cols-2 gap-3 mt-6 transition-all duration-300 ${flipped && !busy ? 'opacity-100' : 'opacity-0 pointer-events-none translate-y-3'}`}>
          <button
            onClick={() => rate(false)}
            disabled={busy}
            className="py-4 rounded-2xl border border-red-400/20 bg-red-400/10 text-red-300 text-xs font-bold uppercase tracking-widest hover:bg-red-400/20 transition-all active:scale-95"
          >
            Encore
          </button>
          <button
            onClick={() => rate(true)}
            disabled={busy}
            className="py-4 rounded-2xl bg-accent text-ink text-xs font-bold uppercase tracking-widest hover:shadow-[0_0_24px_rgba(163,230,53,0.4)] transition-all active:scale-95"
          >
            Compris
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto px-4 pt-8 pb-16 animate-fade-up">
      <div className="mb-8">
        <h2 className="font-display text-3xl sm:text-4xl font-bold tracking-tight mb-1">Révision</h2>
        <p className="text-zinc-500 text-sm">
          Choisissez un deck — il est chargé depuis Wikipédia à la demande, puis une photo aléatoire par véhicule est tirée de Wikimedia Commons.
        </p>
      </div>

      <div className="flex gap-1 bg-white/5 border border-white/5 rounded-full p-1 w-fit mb-8">
        {[['decks', 'Decks'], ['packs', `Packs (${savedDecks.length})`]].map(([k, label]) => (
          <button
            key={k}
            onClick={() => setTab(k as 'decks' | 'packs')}
            className={`px-5 py-2 rounded-full text-xs font-bold uppercase tracking-wider transition-all ${tab === k ? 'bg-accent text-ink' : 'text-zinc-400 hover:text-zinc-100'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === 'decks' ? (
        <div className="space-y-10">
          <section>
            <h3 className="text-[10px] font-mono uppercase tracking-[0.3em] text-zinc-500 mb-4">Milieu</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {groups.map(g => {
                const active = selGroups.includes(g);
                const nDecks = sources.filter(s => s.group === g).length;
                const nLoaded = vehicles.filter(v => v.category === g).length;
                return (
                  <button
                    key={g}
                    onClick={() => {
                      setSelGroups(prev => {
                        const next = prev.includes(g) ? prev.filter(x => x !== g) : [...prev, g];
                        setSelSubs(sp => sp.filter(k => next.includes(k.split('::')[0])));
                        return next;
                      });
                    }}
                    className={`group relative text-left rounded-3xl border p-6 transition-all duration-300 active:scale-[0.98] ${
                      active
                        ? 'bg-accent/10 border-accent shadow-[0_0_32px_rgba(163,230,53,0.15)]'
                        : 'bg-zinc-900/60 border-white/5 hover:border-white/15 hover:-translate-y-1'
                    }`}
                  >
                    <div className={`font-display text-2xl font-bold tracking-tight mb-1 ${active ? 'text-accent' : 'text-zinc-100'}`}>
                      {g}
                    </div>
                    <div className="text-[10px] font-mono uppercase tracking-widest text-zinc-500">
                      {nDecks} decks{nLoaded > 0 ? ` · ${nLoaded} chargés` : ''}
                    </div>
                    {active && (
                      <span className="absolute top-4 right-4 w-6 h-6 rounded-full bg-accent text-ink flex items-center justify-center">
                        <svg viewBox="0 0 24 24" className="w-3.5 h-3.5" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          <section>
            <h3 className="text-[10px] font-mono uppercase tracking-[0.3em] text-zinc-500 mb-4">Decks disponibles</h3>
            {selGroups.length === 0 ? (
              <p className="text-xs text-zinc-600 bg-white/[0.03] border border-white/5 rounded-2xl px-4 py-3">Sélectionnez d'abord un milieu ci-dessus.</p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {availableSubs.map(key => {
                  const [g, s] = key.split('::');
                  const loaded = loadedKeys.has(key);
                  const loading = loadingKeys.has(key);
                  const count = vehicles.filter(v => v.category === g && v.subCategory === s).length;
                  const active = selSubs.includes(key);
                  return (
                    <button
                      key={key}
                      onClick={() => toggle(selSubs, setSelSubs, key)}
                      className={`relative text-left rounded-3xl border p-5 transition-all duration-300 active:scale-[0.98] ${
                        active
                          ? 'bg-accent text-ink border-accent shadow-[0_0_28px_rgba(163,230,53,0.25)]'
                          : 'bg-zinc-900/60 border-white/5 hover:border-accent/40 hover:-translate-y-0.5'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 mb-1">
                        <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${loaded ? (active ? 'bg-ink' : 'bg-accent') : loading ? 'bg-yellow-400 animate-pulse' : 'bg-zinc-600'}`} />
                        <span className={`font-display text-lg font-bold tracking-tight ${active ? 'text-ink' : 'text-zinc-100'}`}>{s}</span>
                      </div>
                      <div className={`text-[9px] font-mono uppercase tracking-widest ${active ? 'text-ink/60' : 'text-zinc-500'}`}>
                        {loaded ? `${count} véhicules chargés` : loading ? 'chargement…' : 'chargé à l\'ouverture'}
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          <section>
            <h3 className="text-[10px] font-mono uppercase tracking-[0.3em] text-zinc-500 mb-3">Véhicules spécifiques (parmi ceux chargés)</h3>
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder="Rechercher…"
              className="w-full bg-white/5 border border-white/5 rounded-2xl px-4 py-3 text-sm outline-none focus:border-accent/50 transition-colors placeholder:text-zinc-600"
            />
            {results.length > 0 && (
              <div className="mt-2 rounded-2xl border border-white/5 bg-zinc-900/60 divide-y divide-white/5 overflow-hidden">
                {results.map(v => (
                  <button
                    key={v.id}
                    onClick={() => { toggle(selIds, setSelIds, v.id); setSearch(''); }}
                    className="w-full px-4 py-3 flex items-center justify-between hover:bg-white/5 transition-colors"
                  >
                    <span className="text-xs font-semibold text-zinc-200">{v.name}</span>
                    <span className={`w-5 h-5 rounded-md border flex items-center justify-center ${selIds.includes(v.id) ? 'bg-accent border-accent text-ink' : 'border-white/15'}`}>
                      {selIds.includes(v.id) && (
                        <svg viewBox="0 0 24 24" className="w-3 h-3" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
                      )}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>

          <div className="glass border border-white/5 rounded-3xl p-5 flex flex-col sm:flex-row gap-3 items-stretch sm:items-center">
            <input
              value={deckName}
              onChange={e => setDeckName(e.target.value)}
              placeholder="Nom du pack (optionnel)…"
              className="flex-1 bg-white/5 border border-white/5 rounded-xl px-4 py-3 text-sm outline-none focus:border-accent/50 placeholder:text-zinc-600"
            />
            <button
              onClick={saveDeck}
              className="px-5 py-3 rounded-xl border border-white/10 text-zinc-300 text-xs font-bold uppercase tracking-widest hover:border-accent/50 hover:text-accent transition-all"
            >
              Sauvegarder
            </button>
            <button
              onClick={() => start()}
              disabled={starting || (!selGroups.length && !selSubs.length && !selIds.length)}
              className="px-6 py-3 rounded-xl bg-accent text-ink text-xs font-bold uppercase tracking-widest hover:shadow-[0_0_24px_rgba(163,230,53,0.4)] transition-all disabled:opacity-25 active:scale-95"
            >
              {starting ? 'Chargement…' : 'Lancer'}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 gap-4">
          {savedDecks.length === 0 ? (
            <div className="sm:col-span-2 py-20 text-center border border-dashed border-white/10 rounded-3xl text-zinc-600 text-xs font-bold uppercase tracking-[0.3em]">
              Aucun pack sauvegardé
            </div>
          ) : savedDecks.map(d => (
            <div key={d.id} className="glass border border-white/5 rounded-3xl p-6 flex flex-col hover:border-accent/30 transition-colors">
              <div className="flex items-start justify-between mb-4">
                <h3 className="font-display text-lg font-bold tracking-tight">{d.name}</h3>
                <button
                  onClick={() => persist(savedDecks.filter(x => x.id !== d.id))}
                  className="text-zinc-600 hover:text-red-400 transition-colors"
                >
                  <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M3 6h18M19 6v13a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5 mb-5">
                {d.groupNames.map(g => <span key={g} className="text-[9px] font-mono uppercase px-2 py-1 rounded-full bg-white/5 border border-white/5 text-zinc-400">{g}</span>)}
                {d.subKeys.length > 0 && <span className="text-[9px] font-mono uppercase px-2 py-1 rounded-full bg-accent/10 border border-accent/20 text-accent">{d.subKeys.length} decks</span>}
                {d.itemIds.length > 0 && <span className="text-[9px] font-mono uppercase px-2 py-1 rounded-full bg-white/5 border border-white/5 text-zinc-400">{d.itemIds.length} véhicules</span>}
              </div>
              <button
                onClick={() => start(d)}
                disabled={starting}
                className="mt-auto py-3 rounded-xl bg-white/5 border border-white/10 text-xs font-bold uppercase tracking-widest text-zinc-200 hover:bg-accent hover:text-ink hover:border-accent transition-all active:scale-95 disabled:opacity-40"
              >
                {starting ? 'Chargement…' : 'Lancer'}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
