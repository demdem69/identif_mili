import type { View } from '../types';

interface NavbarProps {
  activeView: View;
  setView: (v: View) => void;
  vehicleCount: number;
}

const ITEMS: { key: View; label: string; icon: string }[] = [
  { key: 'home', label: 'Accueil', icon: 'M3 10.5 12 3l9 7.5M5 9.5V21h14V9.5' },
  { key: 'explorer', label: 'Explorer', icon: 'M12 3a7 7 0 1 0 0 14 7 7 0 0 0 0-14zm0 0v14M5 12h14' },
  { key: 'revision', label: 'Révision', icon: 'M12 4v3m0 10v3M4 12h3m10 0h3M6.3 6.3l2 2m7.4 7.4 2 2m0-11.4-2 2M8.3 15.7l-2 2' },
];

export default function Navbar({ activeView, setView, vehicleCount }: NavbarProps) {
  return (
    <header className="fixed top-0 inset-x-0 z-50 glass border-b border-white/5">
      <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
        <button onClick={() => setView('home')} className="flex items-center gap-3 group">
          <span className="w-9 h-9 rounded-xl bg-accent text-ink flex items-center justify-center shadow-[0_0_24px_rgba(163,230,53,0.35)] group-hover:scale-105 transition-transform">
            <svg viewBox="0 0 24 24" className="w-5 h-5" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
              <circle cx="12" cy="12" r="7" />
              <path d="M12 2v4M12 18v4M2 12h4M18 12h4" />
            </svg>
          </span>
          <span className="font-display font-bold text-lg tracking-tight">
            IDENTIF<span className="text-accent">·</span>MILI
          </span>
        </button>

        <nav className="flex items-center gap-1 bg-white/5 border border-white/5 rounded-full p-1">
          {ITEMS.map(item => (
            <button
              key={item.key}
              onClick={() => setView(item.key)}
              className={`flex items-center gap-1.5 px-3 sm:px-4 py-1.5 rounded-full text-xs font-semibold uppercase tracking-wider transition-all ${
                activeView === item.key
                  ? 'bg-accent text-ink shadow-[0_0_16px_rgba(163,230,53,0.3)]'
                  : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/5'
              }`}
            >
              <svg viewBox="0 0 24 24" className="w-3.5 h-3.5 hidden sm:block" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d={item.icon} />
              </svg>
              {item.label}
              {item.key === 'explorer' && vehicleCount > 0 && (
                <span className={`text-[9px] font-mono px-1.5 py-0.5 rounded-full ${activeView === 'explorer' ? 'bg-ink/20' : 'bg-white/10'}`}>
                  {vehicleCount}
                </span>
              )}
            </button>
          ))}
        </nav>
      </div>
    </header>
  );
}
