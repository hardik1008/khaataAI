import { useMemo, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  PenLine,
  Share2,
  AlertCircle,
} from 'lucide-react';
import type { ExpenseSession } from '../types/expense';
import { calculateExpenses, formatCurrency } from '../lib/calculations';
import { buildShareText, exportSummaryCsv, exportSummaryPdf } from '../lib/export';
import { getEntryTrustState, getTrustCopy } from '../lib/validation';

interface SummaryScreenProps {
  session: ExpenseSession;
  onEditExpenses: () => void;
  onStartNewScan: () => void;
}

export function SummaryScreen({
  session,
  onEditExpenses,
  onStartNewScan,
}: SummaryScreenProps) {
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  const summary = useMemo(
    () => calculateExpenses(session.entries, session.writtenTotal),
    [session.entries, session.writtenTotal]
  );

  async function handleShare() {
    const text = buildShareText(session, summary);
    setShareFeedback(null);
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `Khaata AI — ${session.title || 'Expense Summary'}`,
          text,
        });
        setShareFeedback('Shared');
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
      }
    }

    try {
      await navigator.clipboard.writeText(text);
      setShareFeedback('Copied to clipboard');
      setTimeout(() => setShareFeedback(null), 2600);
    } catch {
      setShareFeedback('Could not copy automatically');
    }
  }

  const displayDate =
    session.sheetDate ||
    new Date(session.updatedAt).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });

  return (
    <main className="mx-auto w-full max-w-4xl px-4 pb-20 pt-8 sm:px-6 sm:pt-12">
      <div className="rounded-3xl border border-[#E4DFD3] bg-white p-6 shadow-[0_1px_2px_rgba(36,40,32,0.04)] sm:p-10">
        {/* Confirmation Header */}
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#E6F2E8] text-[#174B3A]">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-[#242820] sm:text-4xl">
              Your expense sheet is ready.
            </h1>
            <p className="mt-1 text-sm text-[#575D52]">
              {session.title || 'Daily expense sheet'}
              <span className="mx-1.5" aria-hidden="true">·</span>
              {displayDate}
              <span className="mx-1.5" aria-hidden="true">·</span>
              {summary.activeCount} {summary.activeCount === 1 ? 'entry' : 'entries'}
            </p>
          </div>
        </div>

        {/* Hero Total Display */}
        <div className="mt-7 grid gap-4 rounded-2xl bg-[#E6F2E8] p-5 sm:grid-cols-2 sm:items-end sm:p-6">
          <div>
            <p className="text-xs font-semibold tracking-wide text-[#174B3A]">
              {summary.unresolvedCount === 0 ? 'CONFIRMED TOTAL EXPENSES' : 'CONFIRMED EXPENSES'}
            </p>
            <p className="font-display mt-1 text-4xl font-semibold tabular-nums tracking-tight text-[#174B3A] sm:text-5xl">
              {formatCurrency(summary.confirmedTotal, session.currency)}
            </p>
          </div>

          <div className="space-y-1 text-sm text-[#174B3A] sm:text-right">
            <p>
              <strong>{summary.confirmedCount}</strong> confirmed
              {summary.unresolvedCount > 0 && (
                <>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <strong className="text-[#8F4F12]">{summary.unresolvedCount}</strong> need review
                </>
              )}
              {summary.excludedEntries.length > 0 && (
                <>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>{summary.excludedEntries.length} excluded</span>
                </>
              )}
            </p>
            {summary.writtenTotal !== null && (
              <p className="text-xs text-[#2E5E4D]">
                Written total on sheet: {formatCurrency(summary.writtenTotal, session.currency)}
                {summary.writtenTotalDiscrepancy === 0 ? ' (exact match)' : ''}
              </p>
            )}
          </div>
        </div>

        {summary.unresolvedCount > 0 && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-[#E7A35B] bg-[#FDF4E8] px-4 py-3 text-sm text-[#8F4F12]">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>
              Provisional total including unconfirmed items:{' '}
              <strong className="font-mono tabular-nums">
                {formatCurrency(summary.provisionalTotal, session.currency)}
              </strong>
              . Open Edit expenses if you&apos;d like to confirm the remaining {summary.unresolvedCount}.
            </p>
          </div>
        )}

        {/* Primary Export & Share Actions */}
        <div className="no-print mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => exportSummaryPdf(session, summary)}
            className="inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#174B3A] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#113A2C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A] focus-visible:ring-offset-2"
          >
            <Download className="h-4 w-4" aria-hidden="true" />
            <span className="whitespace-nowrap">Download PDF</span>
          </button>

          <button
            type="button"
            onClick={() => exportSummaryCsv(session, summary)}
            className="inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#D7D1C2] bg-[#FAF8F3] px-4 py-2.5 text-sm font-semibold text-[#242820] transition-colors hover:bg-[#F3EFE6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A]"
          >
            <FileSpreadsheet className="h-4 w-4 text-[#575D52]" aria-hidden="true" />
            <span className="whitespace-nowrap">Download CSV</span>
          </button>

          <button
            type="button"
            onClick={() => void handleShare()}
            className="inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#D7D1C2] bg-[#FAF8F3] px-4 py-2.5 text-sm font-semibold text-[#242820] transition-colors hover:bg-[#F3EFE6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A]"
          >
            {shareFeedback === 'Copied to clipboard' || shareFeedback === 'Shared' ? (
              <Check className="h-4 w-4 text-[#174B3A]" aria-hidden="true" />
            ) : (
              <Share2 className="h-4 w-4 text-[#575D52]" aria-hidden="true" />
            )}
            <span className="whitespace-nowrap">{shareFeedback || 'Share summary'}</span>
          </button>
        </div>

        {/* Category Breakdown (only when useful categories exist) */}
        {summary.categoryTotals.length > 1 && (
          <section className="mt-8 border-t border-[#E4DFD3] pt-6">
            <h2 className="font-display text-xl font-semibold text-[#242820]">Breakdown by category</h2>
            <div className="mt-4 space-y-3">
              {summary.categoryTotals.map((cat) => {
                const denom = Math.max(1, Math.abs(summary.provisionalTotal || summary.confirmedTotal || 1));
                const pct = Math.min(100, Math.round((Math.abs(cat.amount) / denom) * 100));
                return (
                  <div key={cat.category}>
                    <div className="flex items-baseline justify-between text-sm">
                      <span className="font-medium text-[#242820]">
                        {cat.category}{' '}
                        <span className="text-xs font-normal text-[#73786D]">
                          · {cat.count} {cat.count === 1 ? 'item' : 'items'}
                        </span>
                      </span>
                      <span className="font-mono font-medium tabular-nums text-[#242820]">
                        {formatCurrency(cat.amount, session.currency)}
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#EFEBE1]">
                      <div
                        className="h-full rounded-full bg-[#174B3A]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {/* Itemized Ledger */}
        <section className="mt-8 border-t border-[#E4DFD3] pt-6">
          <h2 className="font-display text-xl font-semibold text-[#242820]">Itemized expenses</h2>
          <div className="mt-3 divide-y divide-[#EFEBE1]">
            {session.entries.map((entry) => {
              const trust = getEntryTrustState(entry);
              const status = entry.excluded
                ? 'Excluded'
                : entry.userVerified
                  ? 'Confirmed'
                  : getTrustCopy(trust).label;

              return (
                <div
                  key={entry.id}
                  className={`flex items-baseline justify-between gap-4 py-3 text-sm ${
                    entry.excluded ? 'text-[#73786D] line-through' : 'text-[#242820]'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="font-medium">{entry.description || 'Untitled expense'}</p>
                    <p className="mt-0.5 text-xs text-[#575D52] no-underline">
                      {entry.category || 'Other'}
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className={!entry.excluded && trust !== 'high' ? 'font-medium text-[#8F4F12]' : ''}>
                        {status}
                      </span>
                    </p>
                  </div>
                  <span className="font-mono shrink-0 font-semibold tabular-nums">
                    {formatCurrency(entry.amount, session.currency)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Bottom Navigation Actions */}
        <div className="no-print mt-8 flex flex-col gap-3 border-t border-[#E4DFD3] pt-6 sm:flex-row sm:justify-between">
          <button
            type="button"
            onClick={onEditExpenses}
            className="inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#D7D1C2] bg-white px-5 py-2.5 text-sm font-semibold text-[#242820] hover:bg-[#F3EFE6]"
          >
            <PenLine className="h-4 w-4 text-[#575D52]" aria-hidden="true" />
            <span>Edit expenses</span>
          </button>
          <button
            type="button"
            onClick={onStartNewScan}
            className="inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#E6F2E8] px-5 py-2.5 text-sm font-semibold text-[#174B3A] hover:bg-[#D4E9D8]"
          >
            <Camera className="h-4 w-4" aria-hidden="true" />
            <span>Start a new scan</span>
          </button>
        </div>
      </div>
    </main>
  );
}
