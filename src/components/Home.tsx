import type { View } from '../types';

interface HomeProps {
  totalVehicles: number;
  deckCount: number;
  accuracy: number | null;
  loading: boolean;
  onNavigate: (v: View) => void;
}

export default function Home({ totalVehicles, deckCount, accuracy, loading, onNavigate }: HomeProps) {
  return (
    <div className="relative overflow-hidden">
      <div className="absolute inset-0 bg-grid [mask-image:radial-gradient(ellipse_70%_60%_at_50%_0%,black,transparent)]" />
      <div className="absolute -top-32 left-1/2 -translate-x-1/2 w-[640px] h-[640px] rounded-full bg-accent/10 blur-[140px] pointer-events-none" />

      <div className="relative max-w-4xl mx-auto px-4 pt-20 pb-16 text-center animate-fade-up">
        <span className="inline-flex items-center gap-2 text-[10px] font-mono uppercase tracking-[0.3em] text-accent border border-accent/30 bg-accent/5 rounded-full px-4 py-1.5 mb-8">
          <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
          Données live · Wikipédia &amp; Wikimedia Commons
        </span>

        <h1 className="font-display text-5xl sm:text-7xl font-bold tracking-tight leading-[1.02] mb-6">
          Reconnaître<br />
          <span className="text-transparent bg-clip-text bg-gradient-to-r from-accent via-lime-200 to-accent">
            tout véhicule militaire
          </span>
        </h1>

        <p className="text-zinc-400 text-base sm:text-lg max-w-xl mx-auto mb-10 leading-relaxed">
          Entraînez votre œil sur les blindés, avions et hélicoptères du monde entier.
          Chaque carte de révision tire une photo au hasard dans la galerie Commons du véhicule.
        </p>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mb-16">
          <button
            onClick={() => onNavigate('revision')}
            className="w-full sm:w-auto px-8 py-4 rounded-2xl bg-accent text-ink font-bold text-sm uppercase tracking-wider hover:shadow-[0_0_32px_rgba(163,230,53,0.45)] hover:-translate-y-0.5 transition-all active:scale-95"
          >
            Lancer une révision
          </button>
          <button
            onClick={() => onNavigate('explorer')}
            className="w-full sm:w-auto px-8 py-4 rounded-2xl border border-white/10 bg-white/5 text-zinc-200 font-bold text-sm uppercase tracking-wider hover:bg-white/10 hover:-translate-y-0.5 transition-all active:scale-95"
          >
            Explorer la base
          </button>
        </div>

        <div className="grid grid-cols-3 gap-3 sm:gap-4 max-w-2xl mx-auto">
          <Stat label="Véhicules" value={loading ? '…' : String(totalVehicles)} hint="via Wikipédia" />
          <Stat label="Decks" value={String(deckCount)} hint="terrestre / aérien" />
          <Stat
            label="Précision"
            value={accuracy === null ? '—' : `${accuracy}%`}
            hint="sur vos révisions"
          />
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint: string }) {
  return (
    <div className="glass border border-white/5 rounded-2xl px-3 py-5">
      <div className="font-display text-2xl sm:text-3xl font-bold text-zinc-50">{value}</div>
      <div className="text-[9px] sm:text-[10px] font-mono uppercase tracking-[0.2em] text-accent mt-1">{label}</div>
      <div className="text-[9px] text-zinc-500 mt-0.5">{hint}</div>
    </div>
  );
}
