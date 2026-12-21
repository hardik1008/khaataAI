import type { ScreenId } from '../types/expense';

interface HeaderProps {
  currentScreen: ScreenId;
  onNavigate: (screen: ScreenId) => void;
  onStartScan: () => void;
  onStartManual: () => void;
  hasSessions: boolean;
}

export function Header({
  currentScreen,
  onNavigate,
  onStartScan,
  onStartManual,
  hasSessions,
}: HeaderProps) {
  return (
    <header className="no-print sticky top-0 z-30 h-14 border-b border-[#E4DFD3] bg-[#FAF8F3]/95 backdrop-blur-sm">
      <div className="mx-auto flex h-full max-w-6xl items-center justify-between gap-6 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Single-element display wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('home')}
          className="font-display cursor-pointer whitespace-nowrap shrink-0 text-xl font-semibold tracking-tight text-[#174B3A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF8F3]"
          aria-label="Khaata AI home"
        >
          Khaata AI
        </button>

        {/* Zone 2: Clean single-line navigation links */}
        <nav aria-label="Primary navigation" className="hidden items-center gap-6 text-sm font-medium text-[#575D52] md:flex">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className={`cursor-pointer whitespace-nowrap shrink-0 border-b-2 py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A] ${
              currentScreen === 'home'
                ? 'border-[#174B3A] text-[#174B3A]'
                : 'border-transparent hover:text-[#242820]'
            }`}
          >
            Home
          </button>
          <button
            type="button"
            onClick={onStartManual}
            className="cursor-pointer whitespace-nowrap shrink-0 border-b-2 border-transparent py-1 transition-colors hover:text-[#242820] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A]"
          >
            Manual Entry
          </button>
          {hasSessions && (
            <button
              type="button"
              onClick={() => {
                onNavigate('home');
                setTimeout(() => {
                  document.getElementById('recent-sessions')?.scrollIntoView({ behavior: 'smooth' });
                }, 60);
              }}
              className="cursor-pointer whitespace-nowrap shrink-0 border-b-2 border-transparent py-1 transition-colors hover:text-[#242820] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A]"
            >
              Recent Sheets
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('testing')}
            className={`cursor-pointer whitespace-nowrap shrink-0 border-b-2 py-1 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A] ${
              currentScreen === 'testing'
                ? 'border-[#174B3A] text-[#174B3A]'
                : 'border-transparent hover:text-[#242820]'
            }`}
          >
            Testing
          </button>
        </nav>

        {/* Zone 3: Single primary action */}
        <button
          type="button"
          onClick={onStartScan}
          className="inline-flex min-h-[40px] cursor-pointer items-center justify-center whitespace-nowrap shrink-0 rounded-xl bg-[#174B3A] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#113A2C] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A] focus-visible:ring-offset-2 focus-visible:ring-offset-[#FAF8F3]"
        >
          Scan Sheet
        </button>
      </div>
    </header>
  );
}
