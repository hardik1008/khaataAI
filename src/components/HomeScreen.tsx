import { useState } from 'react';
import { ArrowRight, Camera, ChevronRight, PenLine, Trash2 } from 'lucide-react';
import type { SavedSessionSummary } from '../types/expense';
import { formatCurrency } from '../lib/calculations';

const SAMPLE_NOTEBOOK_SRC = '/src/assets/images/handwritten_notebook_hero_1797855547446.jpg';

interface HomeScreenProps {
  recentSessions: SavedSessionSummary[];
  onStartScan: () => void;
  onStartManual: () => void;
  onTrySample: (sampleUrl: string) => void;
  onOpenSession: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => void;
  isLoadingSample: boolean;
}

const EXAMPLE_ROWS = [
  { item: 'Vegetables', amount: '₹250' },
  { item: 'Milk', amount: '₹120' },
  { item: 'Auto transport', amount: '₹80' },
  { item: 'Packaging bags', amount: '₹150' },
];

export function HomeScreen({
  recentSessions,
  onStartScan,
  onStartManual,
  onTrySample,
  onOpenSession,
  onDeleteSession,
  isLoadingSample,
}: HomeScreenProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-16 pt-6 sm:px-6 sm:pt-10 lg:px-8 lg:pt-12">
      {/* Primary Hero Split */}
      <section className="grid items-stretch gap-8 lg:grid-cols-12 lg:gap-12">
        <div className="flex flex-col justify-center lg:col-span-6">
          <p className="text-sm font-medium text-[#174B3A]">
            Your handwritten expenses. Finally, in order.
          </p>
          <h1 className="font-display mt-3 text-[clamp(2.25rem,4.4vw,3.5rem)] font-semibold leading-[1.08] tracking-tight text-[#242820]">
            Let&apos;s make sense of today&apos;s expenses.
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-[#575D52] sm:text-lg">
            Take a photo of your notebook page. Khaata AI reads the items, flags anything unclear, lets you edit every line, and adds everything accurately.
          </p>

          {/* Primary Scan Action Card */}
          <div className="mt-7 rounded-2xl border border-[#E4DFD3] bg-white p-5 shadow-[0_1px_2px_rgba(36,40,32,0.04)] sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={onStartScan}
                className="inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2.5 rounded-xl bg-[#174B3A] px-6 py-3 text-base font-semibold text-white transition-all hover:bg-[#113A2C] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A] focus-visible:ring-offset-2 sm:w-auto sm:flex-1"
              >
                <Camera className="h-5 w-5 shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap">Scan Expense Sheet</span>
              </button>
              <button
                type="button"
                onClick={onStartManual}
                className="inline-flex min-h-[52px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#D7D1C2] bg-[#FAF8F3] px-5 py-3 text-sm font-semibold text-[#242820] transition-colors hover:bg-[#F3EFE6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A] sm:w-auto"
              >
                <PenLine className="h-4 w-4 shrink-0 text-[#575D52]" aria-hidden="true" />
                <span className="whitespace-nowrap">Enter Expenses Manually</span>
              </button>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFEBE1] pt-3.5 text-sm">
              <span className="text-[#575D52]">JPG, PNG, or WebP · Works on phone or desktop</span>
              <button
                type="button"
                disabled={isLoadingSample}
                onClick={() => onTrySample(SAMPLE_NOTEBOOK_SRC)}
                className="inline-flex min-h-[36px] cursor-pointer items-center gap-1 whitespace-nowrap font-semibold text-[#174B3A] underline-offset-4 hover:underline disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A]"
              >
                <span>{isLoadingSample ? 'Loading sample...' : 'Try sample notebook'}</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>

        {/* Right Visual: Real handwritten notebook becoming organized rows */}
        <div className="flex flex-col justify-between overflow-hidden rounded-3xl border border-[#E4DFD3] bg-[#F3EFE6] lg:col-span-6">
          <div className="relative h-56 w-full overflow-hidden sm:h-64 lg:h-72">
            {!imgFailed ? (
              <img
                src={SAMPLE_NOTEBOOK_SRC}
                alt="Handwritten daily grocery expense notebook on a wooden shop counter"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-[#E6F2E8] p-6 text-center">
                <p className="font-display text-lg text-[#174B3A]">
                  Veg 250 · Milk 120 · Auto 80 · Bags 150
                </p>
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#242820]/75 via-[#242820]/30 to-transparent px-5 pb-3 pt-10">
              <p className="text-xs font-medium tracking-wide text-white/95">
                Example photo · From handwritten page to editable total
              </p>
            </div>
          </div>

          <div className="flex flex-1 flex-col justify-between bg-white p-5 sm:p-6">
            <div>
              <div className="flex items-baseline justify-between border-b border-[#E4DFD3] pb-2 text-xs font-medium text-[#575D52]">
                <span>Example extracted expense list</span>
                <span>4 entries</span>
              </div>
              <div className="divide-y divide-[#EFEBE1]">
                {EXAMPLE_ROWS.map((row) => (
                  <div key={row.item} className="flex items-center justify-between py-2.5 text-sm">
                    <span className="font-medium text-[#242820]">{row.item}</span>
                    <span className="font-mono font-medium tabular-nums text-[#242820]">{row.amount}</span>
                  </div>
                ))}
              </div>
            </div>
            <div className="mt-3 flex items-baseline justify-between rounded-xl bg-[#E6F2E8] px-4 py-3">
              <span className="text-xs font-semibold tracking-wide text-[#174B3A]">
                Example total
              </span>
              <span className="font-display text-2xl font-semibold tabular-nums text-[#174B3A]">
                ₹600
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Calm 3-Step Strip */}
      <section aria-label="How Khaata AI works" className="mt-12 border-t border-[#E4DFD3] pt-8 sm:mt-16">
        <div className="grid gap-6 sm:grid-cols-3 sm:gap-8">
          <div>
            <p className="font-display text-lg font-semibold text-[#174B3A]">01. Snap or upload</p>
            <p className="mt-1.5 text-sm leading-relaxed text-[#575D52]">
              Photograph your daily khaata sheet in daylight or pick an existing photo from your gallery.
            </p>
          </div>
          <div>
            <p className="font-display text-lg font-semibold text-[#174B3A]">02. Review what&apos;s unclear</p>
            <p className="mt-1.5 text-sm leading-relaxed text-[#575D52]">
              Uncertain numbers or crossed-out lines are gently flagged so you can verify them against your page.
            </p>
          </div>
          <div>
            <p className="font-display text-lg font-semibold text-[#174B3A]">03. Trust the exact math</p>
            <p className="mt-1.5 text-sm leading-relaxed text-[#575D52]">
              Totals are calculated by ordinary code—never guessed—and update instantly with every edit you make.
            </p>
          </div>
        </div>
      </section>

      {/* Recent Saved Expense Sessions */}
      {recentSessions.length > 0 && (
        <section id="recent-sessions" className="mt-12 border-t border-[#E4DFD3] pt-8">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-2xl font-semibold text-[#242820]">Recent sheets</h2>
            <span className="text-sm text-[#575D52]">Saved on this device</span>
          </div>

          <div className="mt-4 divide-y divide-[#E4DFD3] rounded-2xl border border-[#E4DFD3] bg-white">
            {recentSessions.map((session) => (
              <div
                key={session.id}
                className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-[#FAF8F3] sm:px-5"
              >
                <button
                  type="button"
                  onClick={() => onOpenSession(session.id)}
                  className="flex min-h-[44px] flex-1 cursor-pointer items-center justify-between gap-4 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A]"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-[#242820]">{session.title}</p>
                    <p className="mt-0.5 text-xs text-[#575D52]">
                      {session.source === 'manual' ? 'Manual entry' : 'Photo scan'}
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      {session.entryCount} {session.entryCount === 1 ? 'entry' : 'entries'}
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      {session.unresolvedCount > 0 ? (
                        <span className="font-medium text-[#8F4F12]">
                          {session.unresolvedCount} need review
                        </span>
                      ) : session.status === 'confirmed' ? (
                        <span className="font-medium text-[#174B3A]">Confirmed</span>
                      ) : (
                        <span>Draft</span>
                      )}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="font-mono text-base font-medium tabular-nums text-[#242820]">
                      {formatCurrency(session.confirmedTotal, session.currency)}
                    </span>
                    <ChevronRight className="h-4 w-4 text-[#73786D]" aria-hidden="true" />
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => onDeleteSession(session.id)}
                  aria-label={`Delete ${session.title}`}
                  className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#73786D] transition-colors hover:bg-[#FBEEE9] hover:text-[#8D3221] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A]"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
