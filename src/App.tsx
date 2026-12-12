import { useEffect, useMemo, useState } from 'react';
import Navbar from './components/Navbar';
import Home from './components/Home';
import Explorer from './components/Explorer';
import Revision from './components/Revision';
import { buildVehicleDB, getAllStats } from './lib/wikipedia';
import type { Vehicle, View } from './types';

export default function App() {
  const [view, setView] = useState<View>('home');
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0, label: '' });

  useEffect(() => {
    if ((view !== 'explorer' && view !== 'revision') || vehicles.length > 0 || loading) return;
    setLoading(true);
    buildVehicleDB((done, total, label) => setProgress({ done, total, label }))
      .then(setVehicles)
      .catch(err => console.error('Erreur chargement Wikipédia:', err))
      .finally(() => setLoading(false));
  }, [view, vehicles.length, loading]);

  const accuracy = useMemo(() => {
    const stats = getAllStats();
    const vals = Object.values(stats);
    const reviews = vals.reduce((a, s) => a + s.reviews, 0);
    const correct = vals.reduce((a, s) => a + s.correct, 0);
    return reviews > 0 ? Math.round((correct / reviews) * 100) : null;
  }, [view]);

  const deckCount = useMemo(
    () => new Set(vehicles.map(v => `${v.category}::${v.subCategory}`)).size,
    [vehicles]
  );

  return (
    <div className="min-h-screen bg-ink text-zinc-100 font-sans">
      <Navbar activeView={view} setView={setView} vehicleCount={vehicles.length} />

      <main className="pt-16 min-h-screen">
        {view === 'home' && (
          <Home
            totalVehicles={vehicles.length}
            deckCount={deckCount || 30}
            accuracy={accuracy}
            loading={loading}
            onNavigate={setView}
          />
        )}

        {(view === 'explorer' || view === 'revision') && (loading || vehicles.length === 0) && (
          <div className="max-w-md mx-auto px-4 pt-32 text-center animate-fade-up">
            <span className="w-12 h-12 mx-auto mb-8 block rounded-full border-2 border-white/10 border-t-accent animate-spin" />
            <h2 className="font-display text-2xl font-bold tracking-tight mb-2">Connexion à Wikipédia</h2>
            <p className="text-zinc-500 text-sm font-mono">
              {progress.total > 0
                ? `${progress.done}/${progress.total} catégories — ${progress.label}`
                : 'Interrogation des API Wikipedia / Wikidata / Commons…'}
            </p>
          </div>
        )}

        {view === 'explorer' && vehicles.length > 0 && <Explorer vehicles={vehicles} />}
        {view === 'revision' && vehicles.length > 0 && (
          <Revision vehicles={vehicles} />
        )}
      </main>

      <footer className="border-t border-white/5 py-8 text-center">
        <p className="text-[9px] font-mono uppercase tracking-[0.3em] text-zinc-600">
          Données : Wikipédia · Wikidata · Wikimedia Commons — aucune base locale
        </p>
      </footer>
    </div>
  );
}
