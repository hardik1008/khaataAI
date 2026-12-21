import { useMemo, useState } from 'react';
import {
  AlertCircle,
  Calculator,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  HelpCircle,
  ImageUp,
  Plus,
  RotateCcw,
  Trash2,
  ZoomIn,
  ZoomOut,
  ArrowRight,
  Undo2,
} from 'lucide-react';
import type { ExpenseEntry, ExpenseSession } from '../types/expense';
import { calculateExpenses, formatCurrency } from '../lib/calculations';
import { getEntryTrustState, getTrustCopy } from '../lib/validation';

interface ReviewScreenProps {
  session: ExpenseSession;
  onUpdateTitle: (title: string) => void;
  onUpdateDate: (date: string) => void;
  onUpdateEntry: (id: string, patch: Partial<ExpenseEntry>) => void;
  onDeleteEntry: (id: string) => void;
  onAddEntry: () => void;
  onConfirmAllPending: () => void;
  onConfirmSession: () => void;
  onRescan: () => void;
  onRetrySamePhoto: () => void;
}

export function ReviewScreen({
  session,
  onUpdateTitle,
  onUpdateDate,
  onUpdateEntry,
  onDeleteEntry,
  onAddEntry,
  onConfirmAllPending,
  onConfirmSession,
  onRescan,
  onRetrySamePhoto,
}: ReviewScreenProps) {
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [showCalculation, setShowCalculation] = useState(false);
  const [showPhotoOnMobile, setShowPhotoOnMobile] = useState(true);
  const [zoom, setZoom] = useState(1);
  const [rawDraftAmounts, setRawDraftAmounts] = useState<Record<string, string>>({});
  const [filterMode, setFilterMode] = useState<'all' | 'review'>('all');

  const summary = useMemo(
    () => calculateExpenses(session.entries, session.writtenTotal),
    [session.entries, session.writtenTotal]
  );

  const selectedEntry = session.entries.find((e) => e.id === selectedEntryId) ?? null;

  const visibleEntries = useMemo(() => {
    if (filterMode === 'review') {
      return session.entries.filter((e) => !e.excluded && getEntryTrustState(e) !== 'high');
    }
    return session.entries;
  }, [session.entries, filterMode]);

  const isManual = Boolean(session.meta?.isManualSession);
  const hasPhoto = Boolean(session.imageDataUrl);
  const showBlurryBanner = session.sheetLegibility === 'blurry';
  const showNoExpensesState = !isManual && session.entries.length === 0;

  function handleAmountInput(entry: ExpenseEntry, rawValue: string) {
    setRawDraftAmounts((prev) => ({ ...prev, [entry.id]: rawValue }));
    const trimmed = rawValue.trim();
    if (trimmed === '' || trimmed === '-' || trimmed === '.' || trimmed === '-.') {
      onUpdateEntry(entry.id, { amount: null, userVerified: false });
      return;
    }
    const cleaned = trimmed.replace(/[₹,\s]/g, '');
    const parsed = Number(cleaned);
    if (Number.isFinite(parsed)) {
      const rounded = Math.round(parsed * 100) / 100;
      onUpdateEntry(entry.id, {
        amount: rounded,
        userVerified: true,
        uncertainFields: entry.uncertainFields.filter((f) => f !== 'amount' && f !== 'quantity_vs_amount' && f !== 'sign'),
      });
    }
  }

  function clearAmountDraft(entryId: string) {
    setRawDraftAmounts((prev) => {
      if (!(entryId in prev)) return prev;
      const next = { ...prev };
      delete next[entryId];
      return next;
    });
  }

  function getDisplayAmountValue(entry: ExpenseEntry): string {
    if (entry.id in rawDraftAmounts) return rawDraftAmounts[entry.id];
    if (entry.amount === null || !Number.isFinite(entry.amount)) return '';
    return String(entry.amount);
  }

  function confirmSingleEntry(entry: ExpenseEntry) {
    if (entry.amount === null || !Number.isFinite(entry.amount)) {
      setSelectedEntryId(entry.id);
      document.getElementById(`amount-${entry.id}`)?.focus();
      return;
    }
    onUpdateEntry(entry.id, {
      userVerified: true,
      uncertainFields: [],
    });
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-28 pt-5 sm:px-6 sm:pt-7 lg:pb-16 lg:px-8">
      {/* Editable Session Heading */}
      <div className="flex flex-col gap-3 border-b border-[#E4DFD3] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-medium text-[#575D52]">
            {isManual ? 'Manual entry' : 'Extracted from photo'}
            {session.meta && !isManual && (
              <>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span>{session.meta.runtimeModel}</span>
                <span className="mx-1.5" aria-hidden="true">·</span>
                <span className="tabular-nums">{(session.meta.durationMs / 1000).toFixed(1)}s</span>
              </>
            )}
          </p>
          <div className="mt-1 flex flex-wrap items-baseline gap-3">
            <input
              type="text"
              value={session.title}
              onChange={(e) => onUpdateTitle(e.target.value)}
              aria-label="Expense sheet title"
              placeholder="Today's expenses"
              className="font-display min-w-[200px] flex-1 bg-transparent text-2xl font-semibold tracking-tight text-[#242820] placeholder:text-[#969B8F] focus:border-b focus:border-[#174B3A] focus:outline-none sm:text-3xl"
            />
            <input
              type="text"
              value={session.sheetDate ?? ''}
              onChange={(e) => onUpdateDate(e.target.value)}
              aria-label="Sheet date"
              placeholder="Add date"
              className="w-28 rounded-lg border border-transparent bg-transparent px-2 py-1 text-sm text-[#575D52] transition-colors hover:border-[#E4DFD3] focus:border-[#174B3A] focus:bg-white focus:text-[#242820] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasPhoto && (
            <button
              type="button"
              onClick={() => setShowPhotoOnMobile((prev) => !prev)}
              className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#D7D1C2] bg-white px-3.5 py-2 text-xs font-semibold text-[#242820] lg:hidden"
            >
              {showPhotoOnMobile ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              <span>{showPhotoOnMobile ? 'Hide photo' : 'Show photo'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={onRescan}
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl border border-[#D7D1C2] bg-white px-3.5 py-2 text-xs font-semibold text-[#242820] transition-colors hover:bg-[#F3EFE6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A]"
          >
            <ImageUp className="h-3.5 w-3.5 text-[#575D52]" aria-hidden="true" />
            <span className="whitespace-nowrap">Scan another</span>
          </button>
        </div>
      </div>

      {/* Blurry / Empty Extraction Guidance */}
      {showBlurryBanner && (
        <div
          role="alert"
          className="mt-5 flex flex-col gap-3 rounded-2xl border border-[#E7A35B] bg-[#FDF4E8] p-4 sm:flex-row sm:items-center sm:justify-between"
        >
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-[#8F4F12]" aria-hidden="true" />
            <div>
              <p className="font-semibold text-[#8F4F12]">
                We couldn&apos;t read this sheet clearly.
              </p>
              <p className="mt-0.5 text-sm text-[#6E4518]">
                Try uploading a sharper, brighter photo, or carefully verify every entry below.
              </p>
            </div>
          </div>
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={onRescan}
              className="min-h-[40px] cursor-pointer rounded-lg bg-[#8F4F12] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#733E0E]"
            >
              Upload sharper photo
            </button>
            <button
              type="button"
              onClick={onRetrySamePhoto}
              className="min-h-[40px] cursor-pointer rounded-lg border border-[#D9A773] bg-white px-3 py-2 text-xs font-semibold text-[#8F4F12] hover:bg-[#FAF1E4]"
            >
              Retry
            </button>
          </div>
        </div>
      )}

      {/* Main Side-by-Side Workspace */}
      <div className="mt-6 grid items-start gap-6 lg:grid-cols-12 lg:gap-8">
        {/* Left/Top: Original Uploaded Sheet */}
        {hasPhoto && (
          <section
            aria-label="Original uploaded expense sheet"
            className={`${showPhotoOnMobile ? 'block' : 'hidden'} lg:sticky lg:top-20 lg:col-span-5 lg:block`}
          >
            <div className="overflow-hidden rounded-2xl border border-[#E4DFD3] bg-white">
              <div className="flex items-center justify-between border-b border-[#EFEBE1] px-4 py-2.5">
                <span className="text-xs font-semibold text-[#242820]">Original photo</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    aria-label="Zoom out photo"
                    disabled={zoom <= 1}
                    onClick={() => setZoom((z) => Math.max(1, Number((z - 0.35).toFixed(2))))}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#575D52] hover:bg-[#F3EFE6] disabled:opacity-40"
                  >
                    <ZoomOut className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <span className="w-10 text-center font-mono text-xs tabular-nums text-[#575D52]">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    aria-label="Zoom in photo"
                    disabled={zoom >= 2.4}
                    onClick={() => setZoom((z) => Math.min(2.4, Number((z + 0.35).toFixed(2))))}
                    className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#575D52] hover:bg-[#F3EFE6] disabled:opacity-40"
                  >
                    <ZoomIn className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="max-h-[42vh] overflow-auto bg-[#F3EFE6] p-2 lg:max-h-[64vh]">
                <div
                  className="relative mx-auto origin-top-left transition-transform duration-150"
                  style={{ width: `${zoom * 100}%` }}
                >
                  <img
                    src={session.imageDataUrl ?? ''}
                    alt={session.imageFileName || 'Handwritten expense sheet'}
                    className="block h-auto w-full rounded-xl"
                  />
                  {/* Honest bounding highlight ONLY when model returned a real region */}
                  {selectedEntry?.sourceRegion && (
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute rounded-md border-2 border-[#E7A35B] bg-[#E7A35B]/20 shadow-sm"
                      style={{
                        top: `${selectedEntry.sourceRegion.y_min / 10}%`,
                        left: `${selectedEntry.sourceRegion.x_min / 10}%`,
                        height: `${(selectedEntry.sourceRegion.y_max - selectedEntry.sourceRegion.y_min) / 10}%`,
                        width: `${(selectedEntry.sourceRegion.x_max - selectedEntry.sourceRegion.x_min) / 10}%`,
                      }}
                    />
                  )}
                </div>
              </div>

              <div className="border-t border-[#EFEBE1] px-4 py-2.5 text-xs text-[#575D52]">
                {selectedEntry ? (
                  selectedEntry.sourceRegion ? (
                    <span>
                      Highlighting estimated area for <strong className="text-[#242820]">{selectedEntry.description}</strong>. Always double-check the paper.
                    </span>
                  ) : (
                    <span>
                      Compare <strong className="text-[#242820]">{selectedEntry.description}</strong> directly against your photo above.
                    </span>
                  )
                ) : (
                  <span>Tap any entry to check it beside your photo.</span>
                )}
              </div>
            </div>

            {session.notes.length > 0 && (
              <div className="mt-3 rounded-xl border border-[#E4DFD3] bg-[#F3EFE6] px-4 py-3 text-xs leading-relaxed text-[#41473C]">
                <p className="font-semibold text-[#242820]">Notes from your sheet</p>
                <ul className="mt-1 space-y-1">
                  {session.notes.map((n, i) => (
                    <li key={i}>• {n}</li>
                  ))}
                </ul>
              </div>
            )}
          </section>
        )}

        {/* Right/Bottom: Totals + Editable Table */}
        <section className={hasPhoto ? 'lg:col-span-7' : 'lg:col-span-12'}>
          {/* Total Summary Block — Deterministic Calculation Engine */}
          <div className="rounded-2xl border border-[#E4DFD3] bg-white p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="text-xs font-semibold tracking-wide text-[#174B3A]">
                  {summary.unresolvedCount === 0 ? 'CONFIRMED TOTAL' : 'CONFIRMED TOTAL SO FAR'}
                </p>
                <p className="font-display mt-1 text-4xl font-semibold tabular-nums tracking-tight text-[#174B3A] sm:text-5xl">
                  {formatCurrency(summary.confirmedTotal, session.currency)}
                </p>
                <p className="mt-2 text-xs text-[#575D52]">
                  {summary.confirmedCount} confirmed {summary.confirmedCount === 1 ? 'entry' : 'entries'}
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  {session.currency}
                  {summary.excludedEntries.length > 0 && (
                    <>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      {summary.excludedEntries.length} excluded
                    </>
                  )}
                </p>
              </div>

              {summary.unresolvedCount > 0 && (
                <div className="rounded-xl border border-[#E7A35B]/60 bg-[#FDF4E8] px-4 py-3 sm:min-w-[210px] sm:text-right">
                  <p className="text-xs font-semibold tracking-wide text-[#8F4F12]">
                    PROVISIONAL TOTAL
                  </p>
                  <p className="font-mono mt-0.5 text-2xl font-semibold tabular-nums text-[#8F4F12]">
                    {formatCurrency(summary.provisionalTotal, session.currency)}
                  </p>
                  <p className="mt-1 text-xs text-[#6E4518]">
                    {summary.unresolvedCount} {summary.unresolvedCount === 1 ? 'entry still needs' : 'entries still need'} confirmation.
                  </p>
                </div>
              )}
            </div>

            {/* Written Total Comparison */}
            {summary.writtenTotal !== null && (
              <div
                className={`mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs ${
                  summary.writtenTotalDiscrepancy === 0
                    ? 'bg-[#E6F2E8] text-[#174B3A]'
                    : 'bg-[#FDF4E8] text-[#8F4F12]'
                }`}
              >
                <span>
                  Written total on your sheet:{' '}
                  <strong className="font-mono tabular-nums">
                    {formatCurrency(summary.writtenTotal, session.currency)}
                  </strong>
                </span>
                <span className="font-semibold">
                  {summary.writtenTotalDiscrepancy === 0
                    ? 'Matches our calculated sum'
                    : `Difference: ${formatCurrency(Math.abs(summary.writtenTotalDiscrepancy ?? 0), session.currency)}`}
                </span>
              </div>
            )}

            {/* Calculation Explanation Toggle */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[#EFEBE1] pt-3">
              <p className="text-xs text-[#575D52]">
                Your total is calculated by adding all confirmed expense amounts.
              </p>
              <button
                type="button"
                onClick={() => setShowCalculation((prev) => !prev)}
                className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 whitespace-nowrap text-xs font-semibold text-[#174B3A] hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A]"
              >
                <Calculator className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{showCalculation ? 'Hide calculation' : 'View calculation'}</span>
                {showCalculation ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
              </button>
            </div>

            {showCalculation && (
              <div className="mt-3 rounded-xl bg-[#FAF8F3] p-4 text-xs">
                {summary.formulaParts.length > 0 ? (
                  <>
                    <div className="space-y-1.5">
                      {summary.formulaParts.map((part) => (
                        <div key={part.id} className="flex items-center justify-between text-[#41473C]">
                          <span className="truncate pr-4">{part.description}</span>
                          <span className="font-mono tabular-nums">{formatCurrency(part.amount, session.currency)}</span>
                        </div>
                      ))}
                    </div>
                    <div className="mt-2.5 flex items-center justify-between border-t border-[#DFD9CB] pt-2.5 font-semibold text-[#174B3A]">
                      <span>Deterministic sum ({summary.formulaParts.length} confirmed)</span>
                      <span className="font-mono tabular-nums">
                        {formatCurrency(summary.confirmedTotal, session.currency)}
                      </span>
                    </div>
                  </>
                ) : (
                  <p className="text-[#575D52]">
                    No confirmed amounts yet. Confirm or enter an expense amount below to include it in the total.
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Attention Callout & Filter Controls */}
          {summary.unresolvedCount > 0 && (
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E7A35B]/70 bg-[#FDF4E8] px-4 py-3 text-sm text-[#8F4F12]">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="font-medium">
                  {summary.unresolvedCount} {summary.unresolvedCount === 1 ? 'entry needs' : 'entries need'} your attention.
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setFilterMode((m) => (m === 'review' ? 'all' : 'review'))}
                  className="cursor-pointer rounded-lg px-2.5 py-1.5 text-xs font-semibold text-[#8F4F12] underline underline-offset-2 hover:bg-[#F7E5CD]"
                >
                  {filterMode === 'review' ? 'Show all entries' : 'Show flagged only'}
                </button>
                {summary.unreadableEntries.length === 0 && (
                  <button
                    type="button"
                    onClick={onConfirmAllPending}
                    className="cursor-pointer rounded-lg bg-[#8F4F12] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#733E0E]"
                  >
                    Mark all checked
                  </button>
                )}
              </div>
            </div>
          )}

          {summary.duplicateIds.size > 0 && (
            <div className="mt-3 rounded-xl border border-[#E4DFD3] bg-[#F3EFE6] px-4 py-2.5 text-xs text-[#41473C]">
              Possible duplicate entries detected with the same name and amount. Review them before confirming—we never remove entries automatically.
            </div>
          )}

          {/* No Expenses Empty State */}
          {showNoExpensesState ? (
            <div className="mt-5 rounded-2xl border border-[#E4DFD3] bg-white px-6 py-10 text-center">
              <p className="font-display text-2xl font-semibold text-[#242820]">
                We couldn&apos;t find expense amounts in this image.
              </p>
              <p className="mx-auto mt-2 max-w-md text-sm text-[#575D52]">
                Try uploading a clearer photo of the handwritten list, or add your expenses directly below.
              </p>
              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={onRescan}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl bg-[#174B3A] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#113A2C]"
                >
                  <ImageUp className="h-4 w-4" />
                  <span>Upload another photo</span>
                </button>
                <button
                  type="button"
                  onClick={onRetrySamePhoto}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[#D7D1C2] bg-white px-4 py-2.5 text-sm font-semibold text-[#242820] hover:bg-[#F3EFE6]"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Retry</span>
                </button>
                <button
                  type="button"
                  onClick={onAddEntry}
                  className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold text-[#174B3A] hover:bg-[#E6F2E8]"
                >
                  <Plus className="h-4 w-4" />
                  <span>Add expense manually</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-4 overflow-hidden rounded-2xl border border-[#E4DFD3] bg-white">
              {/* Table Header */}
              <div className="hidden grid-cols-12 items-center border-b border-[#E4DFD3] bg-[#FAF8F3] px-4 py-2.5 text-xs font-semibold text-[#575D52] sm:grid">
                <div className="col-span-7">Expense</div>
                <div className="col-span-3 text-right">Amount ({session.currency})</div>
                <div className="col-span-2 text-right">Actions</div>
              </div>

              <div className="divide-y divide-[#EFEBE1]">
                {visibleEntries.map((entry) => {
                  const trust = getEntryTrustState(entry);
                  const trustCopy = getTrustCopy(trust);
                  const isSelected = selectedEntryId === entry.id;
                  const isDuplicate = summary.duplicateIds.has(entry.id);
                  const needsAttention = !entry.excluded && trust !== 'high';

                  return (
                    <div
                      key={entry.id}
                      onClick={() => setSelectedEntryId(entry.id)}
                      className={`px-4 py-3.5 transition-colors ${
                        entry.excluded
                          ? 'bg-[#F8F6F1] opacity-75'
                          : isSelected
                            ? 'bg-[#F5FAF6]'
                            : needsAttention
                              ? 'bg-[#FFFCF7]'
                              : 'bg-white hover:bg-[#FAF8F3]/60'
                      }`}
                    >
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-12 sm:items-start">
                        {/* Description */}
                        <div className="sm:col-span-7">
                          <input
                            type="text"
                            value={entry.description}
                            onChange={(e) =>
                              onUpdateEntry(entry.id, {
                                description: e.target.value,
                                uncertainFields: entry.uncertainFields.filter((f) => f !== 'description'),
                              })
                            }
                            aria-label="Expense description"
                            placeholder="e.g. Vegetables, Milk, Auto"
                            className={`min-h-[42px] w-full rounded-lg border bg-transparent px-2.5 py-1.5 text-base font-medium focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#174B3A] sm:text-sm ${
                              entry.excluded
                                ? 'border-transparent text-[#73786D] line-through'
                                : 'border-[#E4DFD3]/80 text-[#242820] hover:border-[#CFC9B9]'
                            }`}
                          />

                          {/* Honest Metadata & Plain-Language Uncertainty */}
                          <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 px-1 text-xs">
                            {entry.excluded ? (
                              <span className="font-medium text-[#575D52]">
                                Excluded from total (crossed out or skipped)
                              </span>
                            ) : trust === 'high' ? (
                              <span className="inline-flex items-center gap-1 font-medium text-[#174B3A]">
                                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{entry.source === 'manual' ? 'Added manually' : entry.userVerified ? 'Confirmed by you' : trustCopy.label}</span>
                              </span>
                            ) : trust === 'unreadable' ? (
                              <span className="inline-flex items-center gap-1 font-semibold text-[#8D3221]">
                                <HelpCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{trustCopy.label} — {trustCopy.hint}</span>
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 font-semibold text-[#8F4F12]">
                                <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{trustCopy.label} — {entry.note || trustCopy.hint}</span>
                              </span>
                            )}

                            {entry.originalText && entry.originalText !== entry.description && (
                              <span className="text-[#73786D]">
                                Paper: &ldquo;{entry.originalText}&rdquo;
                              </span>
                            )}
                            {isDuplicate && !entry.excluded && (
                              <span className="font-medium text-[#8F4F12]">
                                Possible duplicate
                              </span>
                            )}
                            {entry.amount !== null && entry.amount < 0 && !entry.excluded && (
                              <span className="font-medium text-[#575D52]">
                                Deduction / refund
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Amount Input */}
                        <div className="flex items-center gap-2 sm:col-span-3 sm:justify-end">
                          <label htmlFor={`amount-${entry.id}`} className="sr-only">
                            Amount for {entry.description || 'expense'}
                          </label>
                          <div className="relative flex-1 sm:w-full">
                            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm text-[#73786D]">
                              {session.currency === 'INR' ? '₹' : ''}
                            </span>
                            <input
                              id={`amount-${entry.id}`}
                              type="text"
                              inputMode="decimal"
                              value={getDisplayAmountValue(entry)}
                              onChange={(e) => handleAmountInput(entry, e.target.value)}
                              onBlur={() => clearAmountDraft(entry.id)}
                              placeholder="Amount"
                              className={`font-mono min-h-[42px] w-full rounded-lg border bg-white py-1.5 pr-3 text-right text-base font-medium tabular-nums focus:outline-none focus:ring-2 focus:ring-[#174B3A] sm:text-sm ${
                                session.currency === 'INR' ? 'pl-7' : 'pl-3'
                              } ${
                                entry.excluded
                                  ? 'border-[#E4DFD3] text-[#73786D] line-through'
                                  : trust === 'unreadable'
                                    ? 'border-[#C97B6B] bg-[#FBEEE9]/40 text-[#242820]'
                                    : trust === 'review'
                                      ? 'border-[#E7A35B] bg-[#FDF4E8]/50 text-[#242820]'
                                      : 'border-[#E4DFD3] text-[#242820]'
                              }`}
                            />
                          </div>
                        </div>

                        {/* Row Actions */}
                        <div className="flex items-center justify-end gap-1 sm:col-span-2">
                          {needsAttention && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                confirmSingleEntry(entry);
                              }}
                              aria-label={`Confirm ${entry.description || 'entry'}`}
                              title="Confirm entry"
                              className="inline-flex min-h-[40px] cursor-pointer items-center gap-1 rounded-lg bg-[#E6F2E8] px-2.5 text-xs font-semibold text-[#174B3A] hover:bg-[#D4E9D8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A]"
                            >
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              <span className="sm:hidden">Confirm</span>
                            </button>
                          )}

                          {entry.isCrossedOut && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onUpdateEntry(entry.id, {
                                  excluded: !entry.excluded,
                                  userVerified: true,
                                });
                              }}
                              aria-label={entry.excluded ? 'Include entry in total' : 'Exclude entry'}
                              title={entry.excluded ? 'Include in total' : 'Exclude from total'}
                              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-[#575D52] hover:bg-[#F3EFE6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A]"
                            >
                              <Undo2 className="h-4 w-4" aria-hidden="true" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteEntry(entry.id);
                            }}
                            aria-label={`Delete ${entry.description || 'entry'}`}
                            title="Delete entry"
                            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg text-[#73786D] transition-colors hover:bg-[#FBEEE9] hover:text-[#8D3221] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A]"
                          >
                            <Trash2 className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Add Entry Row */}
              <div className="border-t border-[#E4DFD3] bg-[#FAF8F3] p-3">
                <button
                  type="button"
                  onClick={onAddEntry}
                  className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-[#CFC9B9] bg-white px-4 py-2 text-sm font-semibold text-[#174B3A] transition-colors hover:border-[#174B3A] hover:bg-[#E6F2E8]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>Add Expense</span>
                </button>
              </div>
            </div>
          )}

          {/* Desktop Confirm CTA */}
          {!showNoExpensesState && (
            <div className="mt-6 hidden items-center justify-between gap-4 sm:flex">
              <p className="text-sm text-[#575D52]">
                {summary.unresolvedCount > 0
                  ? `${summary.unresolvedCount} unconfirmed ${summary.unresolvedCount === 1 ? 'item stays' : 'items stay'} clearly labeled in your summary.`
                  : 'Every active entry is verified and ready.'}
              </p>
              <button
                type="button"
                onClick={onConfirmSession}
                className="inline-flex min-h-[52px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#174B3A] px-7 py-3 text-base font-semibold text-white transition-colors hover:bg-[#113A2C] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A] focus-visible:ring-offset-2"
              >
                <span className="whitespace-nowrap">Review &amp; Confirm</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          )}
        </section>
      </div>

      {/* Mobile Sticky Bottom Action Bar (<= 15% viewport height with header) */}
      {!showNoExpensesState && (
        <div className="no-print pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-[#E4DFD3] bg-[#FAF8F3]/95 px-4 pt-2.5 backdrop-blur-sm sm:hidden">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold text-[#575D52]">
                {summary.unresolvedCount > 0 ? 'Provisional' : 'Confirmed'}
              </p>
              <p className="font-mono truncate text-lg font-semibold tabular-nums text-[#174B3A]">
                {formatCurrency(
                  summary.unresolvedCount > 0 ? summary.provisionalTotal : summary.confirmedTotal,
                  session.currency
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={onConfirmSession}
              className="inline-flex min-h-[46px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-[#174B3A] px-5 py-2.5 text-sm font-semibold text-white active:scale-[0.99]"
            >
              <span>Review &amp; Confirm</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
