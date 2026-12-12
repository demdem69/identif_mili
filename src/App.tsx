import { useCallback, useMemo, useRef, useState } from 'react';
import Navbar from './components/Navbar';
import Home from './components/Home';
import Explorer from './components/Explorer';
import Revision from './components/Revision';
import { buildVehicleDB, getAllStats, loadSourceVehicles } from './lib/wikipedia';
import { VEHICLE_SOURCES } from './data/sources';
import type { Vehicle, VehicleSource, View } from './types';

export default function App() {
  const [view, setView] = useState<View>('home');
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loadedKeys, setLoadedKeys] = useState<Set<string>>(new Set());
  const [loadingKeys, setLoadingKeys] = useState<Set<string>>(new Set());
  const [allProgress, setAllProgress] = useState<{ done: number; total: number; label: string } | null>(null);
  const inflightRef = useRef<Map<string, Promise<Vehicle[]>>>(new Map());
  const loadedRef = useRef<Set<string>>(new Set());

  const sourceKey = (src: VehicleSource) => `${src.group}::${src.sub}`;

  /** Charge un deck à la demande (cache 24h par source) et fusionne dans l'état. */
  const loadSource = useCallback((src: VehicleSource): Promise<Vehicle[]> => {
    const key = sourceKey(src);
    if (loadedRef.current.has(key)) return Promise.resolve([]);
    const inflight = inflightRef.current.get(key);
    if (inflight) return inflight;

    setLoadingKeys(prev => new Set(prev).add(key));
    const p = loadSourceVehicles(src)
      .then(vs => {
        loadedRef.current.add(key);
        setLoadedKeys(new Set(loadedRef.current));
        setVehicles(prev => {
          const ids = new Set(prev.map(v => v.id));
          return [...prev, ...vs.filter(v => !ids.has(v.id))];
        });
        return vs;
      })
      .finally(() => {
        inflightRef.current.delete(key);
        setLoadingKeys(prev => { const n = new Set(prev); n.delete(key); return n; });
      });
    inflightRef.current.set(key, p);
    return p;
  }, []);

  /** Charge progressivement TOUTE la base (bouton « tout charger »). */
  const loadAll = useCallback(() => {
    setAllProgress({ done: 0, total: VEHICLE_SOURCES.length, label: '' });
    buildVehicleDB(
      (done, total, label) => setAllProgress({ done, total, label }),
      (batch) => setVehicles(batch)
    ).then(batch => {
      setVehicles(batch);
      setLoadedKeys(new Set(VEHICLE_SOURCES.map(sourceKey)));
      setAllProgress(null);
    }).catch(err => {
      console.error('Erreur chargement global:', err);
      setAllProgress(null);
    });
  }, []);

  const accuracy = useMemo(() => {
    const stats = getAllStats();
    const vals = Object.values(stats);
    const reviews = vals.reduce((a, s) => a + s.reviews, 0);
    const correct = vals.reduce((a, s) => a + s.correct, 0);
    return reviews > 0 ? Math.round((correct / reviews) * 100) : null;
  }, [view]);

  const deckCount = VEHICLE_SOURCES.length;

  return (
    <div className="min-h-screen bg-ink text-zinc-100 font-sans">
      <Navbar activeView={view} setView={setView} vehicleCount={vehicles.length} />

      <main className="pt-16 min-h-screen">
        {view === 'home' && (
          <Home
            totalVehicles={vehicles.length}
            deckCount={deckCount}
            accuracy={accuracy}
            loading={loadingKeys.size > 0}
            onNavigate={setView}
          />
        )}

        {view === 'explorer' && (
          <Explorer
            vehicles={vehicles}
            sources={VEHICLE_SOURCES}
            loadedKeys={loadedKeys}
            loadingKeys={loadingKeys}
            allProgress={allProgress}
            onLoadSource={loadSource}
            onLoadAll={loadAll}
          />
        )}

        {view === 'revision' && (
          <Revision
            vehicles={vehicles}
            sources={VEHICLE_SOURCES}
            loadedKeys={loadedKeys}
            loadingKeys={loadingKeys}
            onLoadSource={loadSource}
          />
        )}
      </main>

      <footer className="border-t border-white/5 py-8 text-center">
        <p className="text-[9px] font-mono uppercase tracking-[0.3em] text-zinc-600">
          Données : Wikipédia · Wikidata · Wikimedia Commons — chargées par deck, aucune base locale
        </p>
      </footer>
    </div>
  );
}
