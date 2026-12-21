import { useEffect, useState } from 'react';
import { AlertTriangle, RotateCcw, ImageUp, PenLine, Loader2 } from 'lucide-react';
import type { ExtractionError } from '../types/expense';

interface ProcessingScreenProps {
  imageDataUrl: string | null;
  fileName: string | null;
  error: ExtractionError | null;
  onRetry: () => void;
  onChooseAnother: () => void;
  onEnterManually: () => void;
}

const PROGRESS_MESSAGES = [
  'Reading your notebook...',
  'Finding individual expenses...',
  'Checking amounts and entries...',
  'Organizing your calculations...',
];

export function ProcessingScreen({
  imageDataUrl,
  fileName,
  error,
  onRetry,
  onChooseAnother,
  onEnterManually,
}: ProcessingScreenProps) {
  const [messageIndex, setMessageIndex] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    if (error) return;
    setMessageIndex(0);
    setElapsedSeconds(0);

    const msgTimer = window.setInterval(() => {
      setMessageIndex((prev) => Math.min(PROGRESS_MESSAGES.length - 1, prev + 1));
    }, 2200);
    const secTimer = window.setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);

    return () => {
      window.clearInterval(msgTimer);
      window.clearInterval(secTimer);
    };
  }, [error]);

  return (
    <main className="mx-auto w-full max-w-5xl px-4 pb-16 pt-8 sm:px-6 sm:pt-12">
      <div className="grid items-stretch gap-6 lg:grid-cols-12 lg:gap-8">
        {/* Uploaded Notebook Sheet */}
        <div className="overflow-hidden rounded-3xl border border-[#E4DFD3] bg-[#F3EFE6] lg:col-span-5">
          <div className="relative h-64 w-full overflow-hidden bg-[#ECE7DB] sm:h-80 lg:h-full lg:min-h-[360px]">
            {imageDataUrl ? (
              <img
                src={imageDataUrl}
                alt={fileName || 'Uploaded expense sheet'}
                className="h-full w-full object-contain"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-[#575D52]">
                Photo preserved
              </div>
            )}
            {!error && (
              <div
                aria-hidden="true"
                className="animate-scan-line pointer-events-none absolute inset-x-0 top-0 h-20 bg-gradient-to-b from-[#174B3A]/20 to-transparent"
              />
            )}
          </div>
        </div>

        {/* Status / Recovery Panel */}
        <div className="flex flex-col justify-center rounded-3xl border border-[#E4DFD3] bg-white p-6 sm:p-8 lg:col-span-7">
          {!error ? (
            <>
              <div className="flex items-center gap-3 text-[#174B3A]">
                <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                <span className="text-sm font-semibold">Reading sheet with vision AI</span>
              </div>

              <h1 className="font-display mt-3 text-3xl font-semibold tracking-tight text-[#242820]">
                {PROGRESS_MESSAGES[messageIndex]}
              </h1>
              <p className="mt-2 text-sm text-[#575D52]">
                We&apos;ll show your original photo next to every extracted line so you can verify and edit anything.
                {elapsedSeconds >= 8 && ' Still working on tricky handwriting—thanks for waiting.'}
              </p>

              {/* Paper-to-rows transition preview */}
              <div className="mt-6 space-y-3" aria-hidden="true">
                {PROGRESS_MESSAGES.map((stepLabel, idx) => (
                  <div
                    key={stepLabel}
                    className={`flex items-center justify-between rounded-xl border px-4 py-3 text-sm transition-all duration-300 ${
                      idx <= messageIndex
                        ? 'border-[#C8DFCE] bg-[#E6F2E8]/60 text-[#174B3A]'
                        : 'border-[#EFEBE1] bg-[#FAF8F3] text-[#73786D]'
                    }`}
                  >
                    <span className="font-medium">{stepLabel}</span>
                    <span className="font-mono text-xs tabular-nums">
                      {idx < messageIndex ? 'Done' : idx === messageIndex ? `${elapsedSeconds}s` : 'Waiting'}
                    </span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div role="alert">
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-2xl bg-[#FDF4E8] text-[#8F4F12]">
                <AlertTriangle className="h-5 w-5" aria-hidden="true" />
              </div>

              <h1 className="font-display mt-4 text-2xl font-semibold text-[#242820] sm:text-3xl">
                {error.code === 'API_KEY_MISSING'
                  ? 'Vision AI isn\'t connected yet'
                  : error.code === 'MALFORMED_RESPONSE'
                    ? 'We couldn\'t organize the extracted entries'
                    : 'Something went wrong while reading your sheet'}
              </h1>

              <p className="mt-2 text-base leading-relaxed text-[#575D52]">{error.message}</p>

              <p className="mt-3 text-sm text-[#575D52]">
                Your uploaded photo is still safe on the left—you won&apos;t have to select it again to retry.
              </p>

              <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                <button
                  type="button"
                  onClick={onRetry}
                  className="inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#174B3A] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#113A2C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A] focus-visible:ring-offset-2"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  <span>Try again</span>
                </button>
                <button
                  type="button"
                  onClick={onChooseAnother}
                  className="inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#D7D1C2] bg-[#FAF8F3] px-5 py-3 text-sm font-semibold text-[#242820] transition-colors hover:bg-[#F3EFE6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A]"
                >
                  <ImageUp className="h-4 w-4 text-[#575D52]" aria-hidden="true" />
                  <span>Choose another photo</span>
                </button>
                <button
                  type="button"
                  onClick={onEnterManually}
                  className="inline-flex min-h-[48px] cursor-pointer items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold text-[#174B3A] hover:bg-[#E6F2E8] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A]"
                >
                  <PenLine className="h-4 w-4" aria-hidden="true" />
                  <span>Enter manually</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
