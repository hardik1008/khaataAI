import { useRef, useState, type DragEvent } from 'react';
import { ArrowLeft, Camera, ImageUp, RotateCcw, ArrowRight, AlertCircle } from 'lucide-react';
import { readFileAsDataUrl, validateImageFile } from '../lib/validation';

interface UploadScreenProps {
  initialImageDataUrl: string | null;
  initialFileName: string | null;
  initialMimeType: string | null;
  onBack: () => void;
  onImageReady: (dataUrl: string, mimeType: string, fileName: string) => void;
  onContinue: () => void;
  onClearImage: () => void;
}

export function UploadScreen({
  initialImageDataUrl,
  initialFileName,
  initialMimeType,
  onBack,
  onImageReady,
  onContinue,
  onClearImage,
}: UploadScreenProps) {
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isReadingFile, setIsReadingFile] = useState(false);

  async function handleFile(file: File | undefined) {
    if (!file) return;
    setErrorMessage(null);
    const check = validateImageFile(file);
    if (!check.ok) {
      setErrorMessage(check.message);
      return;
    }

    setIsReadingFile(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      onImageReady(dataUrl, check.mimeType, file.name);
    } catch {
      setErrorMessage('Could not load that image. Please try choosing another photo.');
    } finally {
      setIsReadingFile(false);
    }
  }

  function onDragOver(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(true);
  }

  function onDragLeave(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
  }

  function onDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    void handleFile(file);
  }

  return (
    <main className="mx-auto w-full max-w-4xl px-4 pb-24 pt-6 sm:px-6 sm:pt-8">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 text-sm font-medium text-[#575D52] transition-colors hover:text-[#174B3A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Back</span>
      </button>

      <div className="mt-2">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-[#242820] sm:text-4xl">
          {initialImageDataUrl ? 'Check your photo' : 'Upload your expense sheet'}
        </h1>
        <p className="mt-2 text-base text-[#575D52]">
          {initialImageDataUrl
            ? 'Make sure every line and amount is easy to see before reading.'
            : 'Upload a photo of your handwritten expense sheet.'}
        </p>
      </div>

      {/* Hidden inputs for Camera and Gallery */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        capture="environment"
        className="sr-only"
        aria-label="Take a photo with camera"
        onChange={(e) => {
          void handleFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
        className="sr-only"
        aria-label="Choose an image from gallery"
        onChange={(e) => {
          void handleFile(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {errorMessage && (
        <div
          role="alert"
          className="mt-5 flex items-start gap-3 rounded-xl border border-[#E7A35B] bg-[#FDF4E8] px-4 py-3.5 text-sm text-[#8F4F12]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <p>{errorMessage}</p>
        </div>
      )}

      {!initialImageDataUrl ? (
        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          {/* Upload Zone */}
          <div
            onDragOver={onDragOver}
            onDragLeave={onDragLeave}
            onDrop={onDrop}
            className={`flex flex-col items-center justify-center rounded-3xl border-2 border-dashed px-6 py-12 text-center transition-colors lg:col-span-8 ${
              isDragging
                ? 'border-[#174B3A] bg-[#E6F2E8]'
                : 'border-[#CFC9B9] bg-white hover:border-[#174B3A]/60'
            }`}
          >
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[#E6F2E8] text-[#174B3A]">
              <ImageUp className="h-7 w-7" aria-hidden="true" />
            </div>

            <p className="font-display mt-5 text-xl font-semibold text-[#242820]">
              {isReadingFile ? 'Opening your photo...' : 'Drop your sheet photo here'}
            </p>
            <p className="mt-1.5 text-sm text-[#575D52]">
              Supports JPG, JPEG, PNG, and WebP up to 10 MB
            </p>

            <div className="mt-7 flex w-full max-w-sm flex-col gap-3 sm:flex-row">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="inline-flex min-h-[48px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#174B3A] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#113A2C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A] focus-visible:ring-offset-2"
              >
                <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap">Take Photo</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[48px] flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#D7D1C2] bg-[#FAF8F3] px-5 py-3 text-sm font-semibold text-[#242820] transition-colors hover:bg-[#F3EFE6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A]"
              >
                <ImageUp className="h-4 w-4 shrink-0 text-[#575D52]" aria-hidden="true" />
                <span className="whitespace-nowrap">Choose File</span>
              </button>
            </div>
          </div>

          {/* Photography Tips */}
          <aside className="rounded-2xl border border-[#E4DFD3] bg-[#F3EFE6] p-5 lg:col-span-4">
            <h2 className="font-display text-lg font-semibold text-[#242820]">For the clearest reading</h2>
            <ul className="mt-4 space-y-3 text-sm text-[#41473C]">
              <li className="border-b border-[#E4DFD3] pb-2.5">Keep the sheet in good lighting.</li>
              <li className="border-b border-[#E4DFD3] pb-2.5">Capture the full page flat from above.</li>
              <li className="border-b border-[#E4DFD3] pb-2.5">Avoid heavy shadows across numbers.</li>
              <li>Make sure all amounts are visible.</li>
            </ul>
          </aside>
        </div>
      ) : (
        <div className="mt-6 rounded-3xl border border-[#E4DFD3] bg-white p-4 shadow-[0_1px_2px_rgba(36,40,32,0.04)] sm:p-6">
          <div className="overflow-hidden rounded-2xl bg-[#F3EFE6]">
            <img
              src={initialImageDataUrl}
              alt={initialFileName ? `Selected sheet: ${initialFileName}` : 'Selected expense sheet preview'}
              className="mx-auto max-h-[56vh] w-full object-contain"
            />
          </div>

          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-[#575D52]">
            <span className="truncate font-medium text-[#242820]">
              {initialFileName || 'Expense sheet photo'}
            </span>
            <span>{initialMimeType ? initialMimeType.replace('image/', '').toUpperCase() : 'Image'}</span>
          </div>

          <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => cameraInputRef.current?.click()}
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#D7D1C2] bg-[#FAF8F3] px-4 py-2 text-sm font-medium text-[#242820] transition-colors hover:bg-[#F3EFE6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A]"
              >
                <RotateCcw className="h-4 w-4 text-[#575D52]" aria-hidden="true" />
                <span className="whitespace-nowrap">Retake</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl border border-[#D7D1C2] bg-[#FAF8F3] px-4 py-2 text-sm font-medium text-[#242820] transition-colors hover:bg-[#F3EFE6] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A]"
              >
                <ImageUp className="h-4 w-4 text-[#575D52]" aria-hidden="true" />
                <span className="whitespace-nowrap">Choose another image</span>
              </button>
              <button
                type="button"
                onClick={onClearImage}
                className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl px-3 py-2 text-sm font-medium text-[#575D52] hover:text-[#242820] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A]"
              >
                Clear
              </button>
            </div>

            <button
              type="button"
              onClick={onContinue}
              className="inline-flex min-h-[50px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#174B3A] px-6 py-3 text-base font-semibold text-white transition-colors hover:bg-[#113A2C] active:scale-[0.99] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#174B3A] focus-visible:ring-offset-2"
            >
              <span className="whitespace-nowrap">Continue</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </main>
  );
}
