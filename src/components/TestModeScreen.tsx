import { useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Download,
  FileJson,
  Loader2,
  Play,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import type { TestSlotResult } from '../types/expense';
import { extractExpensesFromImage } from '../lib/api';
import { calculateExpenses, formatCurrency } from '../lib/calculations';
import { exportTestResultsCsv, exportTestResultsJson } from '../lib/export';
import { compressImageForUpload, readFileAsDataUrl, validateImageFile } from '../lib/validation';

interface TestModeScreenProps {
  slots: TestSlotResult[];
  runtimeModelName: string;
  onUpdateSlot: (slotIndex: number, updater: (prev: TestSlotResult) => TestSlotResult) => void;
  onClearAll: () => void;
  onBack: () => void;
  onOpenSlotInReview: (slot: TestSlotResult) => void;
}

export function TestModeScreen({
  slots,
  runtimeModelName,
  onUpdateSlot,
  onClearAll,
  onBack,
  onOpenSlotInReview,
}: TestModeScreenProps) {
  const [expandedSlot, setExpandedSlot] = useState<number | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const fileRefs = useRef<Record<number, HTMLInputElement | null>>({});

  const completedCount = slots.filter((s) => s.status === 'completed').length;
  const failedCount = slots.filter((s) => s.status === 'failed').length;
  const correctedCount = slots.filter((s) => s.hadToCorrect === true).length;

  async function runExtractionForSlot(slot: TestSlotResult, override?: { dataUrl: string; mimeType: string; name: string }) {
    const dataUrl = override?.dataUrl ?? slot.imageDataUrl;
    const mimeType = override?.mimeType ?? slot.imageMimeType ?? 'image/jpeg';
    const fileName = override?.name ?? slot.imageName ?? `test-${slot.slotIndex}.jpg`;
    if (!dataUrl) return;

    onUpdateSlot(slot.slotIndex, (prev) => ({
      ...prev,
      imageDataUrl: dataUrl,
      imageMimeType: mimeType,
      imageName: fileName,
      status: 'running',
      errorMessage: null,
    }));

    const compressed = await compressImageForUpload(dataUrl, mimeType);
    const result = await extractExpensesFromImage({
      imageDataUrl: compressed.dataUrl,
      mimeType: compressed.mimeType,
      fileName,
    });

    if (!result.ok) {
      onUpdateSlot(slot.slotIndex, (prev) => ({
        ...prev,
        status: 'failed',
        testedAt: new Date().toISOString(),
        runtimeModel: result.error.runtimeModel ?? runtimeModelName,
        durationMs: result.error.durationMs ?? null,
        errorMessage: result.error.message,
        rawFirstAiResponse: result.error.rawResponse ?? null,
      }));
      return;
    }

    const calc = calculateExpenses(result.payload.entries, result.payload.writtenTotal);
    const firstTotal = calc.unresolvedCount === 0 ? calc.confirmedTotal : calc.provisionalTotal;

    onUpdateSlot(slot.slotIndex, (prev) => ({
      ...prev,
      status: 'completed',
      testedAt: result.meta.extractedAt,
      runtimeModel: result.meta.runtimeModel,
      provider: result.meta.provider,
      durationMs: result.meta.durationMs,
      errorMessage: null,
      rawFirstAiResponse: result.meta.rawResponse,
      firstAiStructured: result.payload,
      firstAiCalculatedTotal: firstTotal,
      firstAiReviewNeededCount: calc.unresolvedCount,
      userCorrectedEntries: null,
      userCorrectedTotal: null,
      hadToCorrect: null,
    }));
    setExpandedSlot(slot.slotIndex);
  }

  async function handleFileSelect(slot: TestSlotResult, file: File | undefined) {
    if (!file) return;
    setUploadError(null);
    const valid = validateImageFile(file);
    if (!valid.ok) {
      setUploadError(`${slot.label}: ${valid.message}`);
      return;
    }
    const dataUrl = await readFileAsDataUrl(file);
    onUpdateSlot(slot.slotIndex, (prev) => ({
      ...prev,
      imageDataUrl: dataUrl,
      imageMimeType: valid.mimeType,
      imageName: file.name,
    }));
  }

  return (
    <main className="mx-auto w-full max-w-6xl px-4 pb-20 pt-6 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 text-sm font-medium text-[#575D52] hover:text-[#174B3A]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back to app</span>
      </button>

      <div className="mt-2 flex flex-col gap-4 border-b border-[#E4DFD3] pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-semibold tracking-wide text-[#174B3A]">EVALUATION BENCHMARK</p>
          <h1 className="font-display mt-1 text-3xl font-semibold tracking-tight text-[#242820] sm:text-4xl">
            Competition Test Mode
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#575D52]">
            Upload and run each of the 7 test sheets independently. The first AI response is permanently preserved separately from any user corrections so evaluation stays completely honest.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => exportTestResultsCsv(slots)}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-[#D7D1C2] bg-white px-4 py-2 text-xs font-semibold text-[#242820] hover:bg-[#F3EFE6]"
          >
            <Download className="h-4 w-4 text-[#575D52]" aria-hidden="true" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => exportTestResultsJson(slots)}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl border border-[#D7D1C2] bg-white px-4 py-2 text-xs font-semibold text-[#242820] hover:bg-[#F3EFE6]"
          >
            <FileJson className="h-4 w-4 text-[#575D52]" aria-hidden="true" />
            <span>Export JSON</span>
          </button>
          <button
            type="button"
            onClick={onClearAll}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#8D3221] hover:bg-[#FBEEE9]"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Reset all</span>
          </button>
        </div>
      </div>

      {/* Honest Session Summary */}
      <div className="mt-5 flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-[#575D52]">
        <span>
          Runtime model: <strong className="font-mono text-[#242820]">{runtimeModelName}</strong>
        </span>
        <span>
          Tested: <strong className="tabular-nums text-[#242820]">{completedCount} / 7</strong>
        </span>
        {failedCount > 0 && (
          <span>
            Failed: <strong className="tabular-nums text-[#8D3221]">{failedCount}</strong>
          </span>
        )}
        <span>
          Required correction: <strong className="tabular-nums text-[#242820]">{correctedCount}</strong>
        </span>
      </div>

      {uploadError && (
        <div role="alert" className="mt-4 rounded-xl border border-[#E7A35B] bg-[#FDF4E8] px-4 py-3 text-sm text-[#8F4F12]">
          {uploadError}
        </div>
      )}

      {/* Results Table */}
      <div className="mt-6 overflow-x-auto rounded-2xl border border-[#E4DFD3] bg-white">
        <table className="w-full min-w-[780px] border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#E4DFD3] bg-[#FAF8F3] text-xs font-semibold text-[#575D52]">
              <th className="px-4 py-3">Test</th>
              <th className="px-4 py-3">Image</th>
              <th className="px-4 py-3">Runtime Model</th>
              <th className="px-4 py-3">First AI Response</th>
              <th className="px-4 py-3 text-right">Extracted Total</th>
              <th className="px-4 py-3">Review Needed</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFEBE1]">
            {slots.map((slot) => {
              const isExpanded = expandedSlot === slot.slotIndex;
              return (
                <tr key={slot.slotIndex} className="align-top">
                  <td colSpan={7} className="p-0">
                    <div className="grid grid-cols-12 items-center gap-2 px-4 py-3">
                      {/* Test Label */}
                      <div className="col-span-1 font-semibold text-[#242820]">{slot.label}</div>

                      {/* Image */}
                      <div className="col-span-2 flex items-center gap-2">
                        <input
                          ref={(el) => {
                            fileRefs.current[slot.slotIndex] = el;
                          }}
                          type="file"
                          accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
                          className="sr-only"
                          onChange={(e) => {
                            void handleFileSelect(slot, e.target.files?.[0]);
                            e.target.value = '';
                          }}
                        />
                        {slot.imageDataUrl ? (
                          <img
                            src={slot.imageDataUrl}
                            alt={slot.imageName || slot.label}
                            className="h-9 w-9 shrink-0 rounded-md border border-[#E4DFD3] object-cover"
                          />
                        ) : null}
                        <button
                          type="button"
                          onClick={() => fileRefs.current[slot.slotIndex]?.click()}
                          className="inline-flex min-h-[34px] max-w-[140px] cursor-pointer items-center gap-1 truncate rounded-lg border border-[#D7D1C2] bg-[#FAF8F3] px-2.5 text-xs font-medium text-[#242820] hover:bg-[#F3EFE6]"
                        >
                          <Upload className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span className="truncate">{slot.imageName || 'Upload'}</span>
                        </button>
                      </div>

                      {/* Model & Latency */}
                      <div className="col-span-2 text-xs">
                        <p className="font-mono text-[#242820]">{slot.runtimeModel}</p>
                        {slot.durationMs !== null && (
                          <p className="mt-0.5 tabular-nums text-[#73786D]">
                            {(slot.durationMs / 1000).toFixed(2)}s
                          </p>
                        )}
                      </div>

                      {/* First AI Status */}
                      <div className="col-span-2 text-xs">
                        {slot.status === 'untested' && <span className="text-[#73786D]">Not tested</span>}
                        {slot.status === 'running' && (
                          <span className="inline-flex items-center gap-1.5 font-medium text-[#174B3A]">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                            Running AI...
                          </span>
                        )}
                        {slot.status === 'completed' && (
                          <span className="font-medium text-[#174B3A]">
                            {slot.firstAiStructured?.entries.length ?? 0} entries ·{' '}
                            {slot.firstAiStructured?.sheetLegibility ?? 'clear'}
                          </span>
                        )}
                        {slot.status === 'failed' && (
                          <span className="font-medium text-[#8D3221]">Failed</span>
                        )}
                      </div>

                      {/* Total */}
                      <div className="col-span-1 text-right font-mono text-xs font-semibold tabular-nums text-[#242820]">
                        {slot.firstAiCalculatedTotal !== null
                          ? formatCurrency(
                              slot.firstAiCalculatedTotal,
                              slot.firstAiStructured?.currency ?? 'INR'
                            )
                          : '—'}
                      </div>

                      {/* Review Needed */}
                      <div className="col-span-2 text-xs">
                        {slot.status === 'completed' ? (
                          <div>
                            <span
                              className={
                                slot.firstAiReviewNeededCount > 0
                                  ? 'font-semibold text-[#8F4F12]'
                                  : 'font-medium text-[#174B3A]'
                              }
                            >
                              {slot.firstAiReviewNeededCount > 0
                                ? `${slot.firstAiReviewNeededCount} flagged`
                                : 'None'}
                            </span>
                            {slot.hadToCorrect !== null && (
                              <span className="block text-[11px] text-[#575D52]">
                                Corrected: {slot.hadToCorrect ? 'Yes' : 'No'}
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-[#73786D]">—</span>
                        )}
                      </div>

                      {/* Actions */}
                      <div className="col-span-2 flex items-center justify-end gap-1.5">
                        <button
                          type="button"
                          disabled={!slot.imageDataUrl || slot.status === 'running'}
                          onClick={() => void runExtractionForSlot(slot)}
                          className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg bg-[#174B3A] px-2.5 text-xs font-semibold text-white hover:bg-[#113A2C] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                          {slot.status === 'completed' || slot.status === 'failed' ? (
                            <RotateCcw className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <Play className="h-3 w-3" aria-hidden="true" />
                          )}
                          <span>{slot.status === 'completed' ? 'Rerun' : 'Run'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setExpandedSlot(isExpanded ? null : slot.slotIndex)}
                          aria-label={`Toggle details for ${slot.label}`}
                          className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#575D52] hover:bg-[#F3EFE6]"
                        >
                          {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>

                    {/* Expanded Honest Audit Details */}
                    {isExpanded && (
                      <div className="border-t border-[#EFEBE1] bg-[#FAF8F3] px-5 py-4 text-xs">
                        {slot.errorMessage && (
                          <p className="mb-3 rounded-lg border border-[#E7A35B] bg-[#FDF4E8] px-3 py-2 text-[#8F4F12]">
                            Error: {slot.errorMessage}
                          </p>
                        )}

                        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-3">
                            <span className="font-semibold text-[#242820]">Did you have to correct the result?</span>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateSlot(slot.slotIndex, (prev) => ({ ...prev, hadToCorrect: false }))
                              }
                              className={`cursor-pointer rounded-lg border px-2.5 py-1 font-medium ${
                                slot.hadToCorrect === false
                                  ? 'border-[#174B3A] bg-[#E6F2E8] text-[#174B3A]'
                                  : 'border-[#D7D1C2] bg-white text-[#575D52]'
                              }`}
                            >
                              No
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                onUpdateSlot(slot.slotIndex, (prev) => ({ ...prev, hadToCorrect: true }))
                              }
                              className={`cursor-pointer rounded-lg border px-2.5 py-1 font-medium ${
                                slot.hadToCorrect === true
                                  ? 'border-[#8F4F12] bg-[#FDF4E8] text-[#8F4F12]'
                                  : 'border-[#D7D1C2] bg-white text-[#575D52]'
                              }`}
                            >
                              Yes
                            </button>
                          </div>

                          {slot.firstAiStructured && (
                            <button
                              type="button"
                              onClick={() => onOpenSlotInReview(slot)}
                              className="cursor-pointer font-semibold text-[#174B3A] underline underline-offset-2"
                            >
                              Open in Review Editor
                            </button>
                          )}
                        </div>

                        <div className="mb-4">
                          <label className="mb-1 block font-semibold text-[#242820]" htmlFor={`notes-${slot.slotIndex}`}>
                            Tester notes
                          </label>
                          <input
                            id={`notes-${slot.slotIndex}`}
                            type="text"
                            value={slot.testerNotes}
                            onChange={(e) =>
                              onUpdateSlot(slot.slotIndex, (prev) => ({ ...prev, testerNotes: e.target.value }))
                            }
                            placeholder="Record handwritten errors, lighting issues, or mismatches..."
                            className="min-h-[36px] w-full rounded-lg border border-[#D7D1C2] bg-white px-3 text-xs text-[#242820] focus:border-[#174B3A] focus:outline-none"
                          />
                        </div>

                        <div className="grid gap-4 lg:grid-cols-2">
                          <div>
                            <p className="mb-1 font-semibold text-[#242820]">Structured Parsed Response (First AI)</p>
                            <pre className="max-h-56 overflow-auto rounded-lg border border-[#E4DFD3] bg-white p-3 font-mono text-[11px] leading-relaxed text-[#242820]">
                              {slot.firstAiStructured
                                ? JSON.stringify(slot.firstAiStructured, null, 2)
                                : 'No structured response yet.'}
                            </pre>
                          </div>
                          <div>
                            <p className="mb-1 font-semibold text-[#242820]">Raw AI Response (Unmodified)</p>
                            <pre className="max-h-56 overflow-auto rounded-lg border border-[#E4DFD3] bg-white p-3 font-mono text-[11px] leading-relaxed text-[#242820]">
                              {slot.rawFirstAiResponse ?? 'No raw response captured yet.'}
                            </pre>
                          </div>
                        </div>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </main>
  );
}
