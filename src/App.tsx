import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type {
  ExpenseEntry,
  ExpenseSession,
  ExtractionError,
  ScreenId,
  TestSlotResult,
} from './types/expense';
import { extractExpensesFromImage, fetchHealth } from './lib/api';
import { calculateExpenses, createManualEntry, hasUserChangedFromFirstAi } from './lib/calculations';
import {
  clearTestSlots,
  deleteSavedSession,
  loadSavedSessions,
  loadTestSlots,
  saveSession,
  saveTestSlots,
  summarizeSession,
} from './lib/storage';
import { compressImageForUpload, inferCategory } from './lib/validation';
import { Header } from './components/Header';
import { HomeScreen } from './components/HomeScreen';
import { UploadScreen } from './components/UploadScreen';
import { ProcessingScreen } from './components/ProcessingScreen';
import { ReviewScreen } from './components/ReviewScreen';
import { SummaryScreen } from './components/SummaryScreen';
import { TestModeScreen } from './components/TestModeScreen';

function makeSessionId(): string {
  return `sess_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function createEmptyManualSession(): ExpenseSession {
  const now = new Date().toISOString();
  return {
    id: makeSessionId(),
    title: 'Today\'s expenses',
    sheetDate: new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
    currency: 'INR',
    imageDataUrl: null,
    imageFileName: null,
    entries: [createManualEntry(1)],
    writtenTotal: null,
    possibleMissingEntries: [],
    ambiguousEntries: [],
    notes: [],
    sheetLegibility: 'clear',
    meta: {
      runtimeModel: 'manual',
      provider: 'Manual entry',
      durationMs: 0,
      rawResponse: '',
      isManualSession: true,
      extractedAt: now,
    },
    status: 'draft',
    createdAt: now,
    updatedAt: now,
  };
}

export default function App() {
  const [screen, setScreen] = useState<ScreenId>('home');
  const [savedSessions, setSavedSessions] = useState<ExpenseSession[]>(() => loadSavedSessions());
  const [testSlots, setTestSlots] = useState<TestSlotResult[]>(() => loadTestSlots());
  const [activeTestSlotIndex, setActiveTestSlotIndex] = useState<number | null>(null);
  const [runtimeModelName, setRuntimeModelName] = useState<string>('gemini-helium');

  const [pendingImageDataUrl, setPendingImageDataUrl] = useState<string | null>(null);
  const [pendingMimeType, setPendingMimeType] = useState<string | null>(null);
  const [pendingFileName, setPendingFileName] = useState<string | null>(null);
  const [isLoadingSample, setIsLoadingSample] = useState(false);

  const [processingError, setProcessingError] = useState<ExtractionError | null>(null);
  const [session, setSession] = useState<ExpenseSession | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    void fetchHealth().then((info) => {
      if (info?.model) {
        setRuntimeModelName(info.model);
      }
    });
  }, []);

  useEffect(() => {
    saveTestSlots(testSlots);
  }, [testSlots]);

  // Persist active session edits cleanly
  useEffect(() => {
    if (!session) return;
    if (session.entries.length === 0 && !session.imageDataUrl) return;
    saveSession(session);
    setSavedSessions(loadSavedSessions());
  }, [session]);

  const recentSummaries = useMemo(
    () => savedSessions.map(summarizeSession),
    [savedSessions]
  );

  const runAiExtraction = useCallback(
    async (imageDataUrl: string, mimeType: string, fileName: string) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;

      setProcessingError(null);
      setActiveTestSlotIndex(null);
      setScreen('processing');

      const compressed = await compressImageForUpload(imageDataUrl, mimeType);
      const result = await extractExpensesFromImage({
        imageDataUrl: compressed.dataUrl,
        mimeType: compressed.mimeType,
        fileName,
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;

      if (!result.ok) {
        setProcessingError(result.error);
        return;
      }

      const now = new Date().toISOString();
      const payload = result.payload;
      const newSession: ExpenseSession = {
        id: makeSessionId(),
        title:
          payload.sheetTitle ||
          (payload.sheetDate ? `Expenses · ${payload.sheetDate}` : 'Scanned expense sheet'),
        sheetDate:
          payload.sheetDate ||
          new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'short' }),
        currency: payload.currency || 'INR',
        imageDataUrl,
        imageFileName: fileName,
        entries: payload.entries,
        writtenTotal: payload.writtenTotal,
        possibleMissingEntries: payload.possibleMissingEntries,
        ambiguousEntries: payload.ambiguousEntries,
        notes: payload.notes,
        sheetLegibility: payload.sheetLegibility,
        meta: result.meta,
        status: 'draft',
        createdAt: now,
        updatedAt: now,
      };

      setSession(newSession);
      setScreen('review');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    []
  );

  function handleStartScan() {
    setProcessingError(null);
    setActiveTestSlotIndex(null);
    setScreen('upload');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleStartManual() {
    setProcessingError(null);
    setActiveTestSlotIndex(null);
    setSession(createEmptyManualSession());
    setScreen('review');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleTrySample(sampleUrl: string) {
    setIsLoadingSample(true);
    try {
      const response = await fetch(sampleUrl);
      const blob = await response.blob();
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result);
        const mime = blob.type || 'image/jpeg';
        setPendingImageDataUrl(dataUrl);
        setPendingMimeType(mime);
        setPendingFileName('sample-kirana-notebook.jpg');
        void runAiExtraction(dataUrl, mime, 'sample-kirana-notebook.jpg');
      };
      reader.readAsDataURL(blob);
    } catch {
      setScreen('upload');
    } finally {
      setIsLoadingSample(false);
    }
  }

  function handleOpenSavedSession(sessionId: string) {
    const found = savedSessions.find((s) => s.id === sessionId);
    if (!found) return;
    setActiveTestSlotIndex(null);
    setSession(found);
    setScreen(found.status === 'confirmed' ? 'summary' : 'review');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function handleDeleteSavedSession(sessionId: string) {
    deleteSavedSession(sessionId);
    setSavedSessions(loadSavedSessions());
    if (session?.id === sessionId) {
      setSession(null);
    }
  }

  function updateSessionEntries(updater: (entries: ExpenseEntry[]) => ExpenseEntry[]) {
    setSession((prev) => {
      if (!prev) return prev;
      const nextEntries = updater(prev.entries);
      const nextSession: ExpenseSession = {
        ...prev,
        entries: nextEntries,
        status: 'draft',
        updatedAt: new Date().toISOString(),
      };

      // Sync correction tracking back into active Test Mode slot without overwriting first AI response!
      if (activeTestSlotIndex !== null) {
        setTestSlots((slots) =>
          slots.map((slot) => {
            if (slot.slotIndex !== activeTestSlotIndex || !slot.firstAiStructured) return slot;
            const calc = calculateExpenses(nextEntries, nextSession.writtenTotal);
            const changed = hasUserChangedFromFirstAi(slot.firstAiStructured.entries, nextEntries);
            return {
              ...slot,
              userCorrectedEntries: nextEntries,
              userCorrectedTotal:
                calc.unresolvedCount === 0 ? calc.confirmedTotal : calc.provisionalTotal,
              hadToCorrect: changed,
            };
          })
        );
      }

      return nextSession;
    });
  }

  function handleOpenTestSlotInReview(slot: TestSlotResult) {
    if (!slot.firstAiStructured) return;
    const now = new Date().toISOString();
    setActiveTestSlotIndex(slot.slotIndex);
    setSession({
      id: `test_slot_${slot.slotIndex}`,
      title: `${slot.label}${slot.imageName ? ` — ${slot.imageName}` : ''}`,
      sheetDate: slot.firstAiStructured.sheetDate,
      currency: slot.firstAiStructured.currency || 'INR',
      imageDataUrl: slot.imageDataUrl,
      imageFileName: slot.imageName,
      entries: slot.userCorrectedEntries ?? slot.firstAiStructured.entries.map((e) => ({ ...e })),
      writtenTotal: slot.firstAiStructured.writtenTotal,
      possibleMissingEntries: slot.firstAiStructured.possibleMissingEntries,
      ambiguousEntries: slot.firstAiStructured.ambiguousEntries,
      notes: slot.firstAiStructured.notes,
      sheetLegibility: slot.firstAiStructured.sheetLegibility,
      meta: {
        runtimeModel: slot.runtimeModel,
        provider: slot.provider,
        durationMs: slot.durationMs ?? 0,
        rawResponse: slot.rawFirstAiResponse ?? '',
        isManualSession: false,
        extractedAt: slot.testedAt ?? now,
      },
      status: 'draft',
      createdAt: now,
      updatedAt: now,
    });
    setScreen('review');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#FAF8F3] text-[#242820]">
      <Header
        currentScreen={screen}
        onNavigate={(next) => {
          abortRef.current?.abort();
          setScreen(next);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
        onStartScan={handleStartScan}
        onStartManual={handleStartManual}
        hasSessions={recentSummaries.length > 0}
      />

      <div className="flex-1">
        {screen === 'home' && (
          <HomeScreen
            recentSessions={recentSummaries}
            onStartScan={handleStartScan}
            onStartManual={handleStartManual}
            onTrySample={(url) => void handleTrySample(url)}
            onOpenSession={handleOpenSavedSession}
            onDeleteSession={handleDeleteSavedSession}
            isLoadingSample={isLoadingSample}
          />
        )}

        {screen === 'upload' && (
          <UploadScreen
            initialImageDataUrl={pendingImageDataUrl}
            initialFileName={pendingFileName}
            initialMimeType={pendingMimeType}
            onBack={() => setScreen('home')}
            onImageReady={(dataUrl, mimeType, fileName) => {
              setPendingImageDataUrl(dataUrl);
              setPendingMimeType(mimeType);
              setPendingFileName(fileName);
            }}
            onClearImage={() => {
              setPendingImageDataUrl(null);
              setPendingMimeType(null);
              setPendingFileName(null);
            }}
            onContinue={() => {
              if (pendingImageDataUrl && pendingMimeType) {
                void runAiExtraction(
                  pendingImageDataUrl,
                  pendingMimeType,
                  pendingFileName || 'expense-sheet.jpg'
                );
              }
            }}
          />
        )}

        {screen === 'processing' && (
          <ProcessingScreen
            imageDataUrl={pendingImageDataUrl}
            fileName={pendingFileName}
            error={processingError}
            onRetry={() => {
              if (pendingImageDataUrl && pendingMimeType) {
                void runAiExtraction(
                  pendingImageDataUrl,
                  pendingMimeType,
                  pendingFileName || 'expense-sheet.jpg'
                );
              }
            }}
            onChooseAnother={() => {
              setProcessingError(null);
              setScreen('upload');
            }}
            onEnterManually={handleStartManual}
          />
        )}

        {screen === 'review' && session && (
          <ReviewScreen
            session={session}
            onUpdateTitle={(title) =>
              setSession((prev) => (prev ? { ...prev, title, updatedAt: new Date().toISOString() } : prev))
            }
            onUpdateDate={(sheetDate) =>
              setSession((prev) => (prev ? { ...prev, sheetDate, updatedAt: new Date().toISOString() } : prev))
            }
            onUpdateEntry={(id, patch) => {
              updateSessionEntries((entries) =>
                entries.map((entry) => {
                  if (entry.id !== id) return entry;
                  const updated = { ...entry, ...patch };
                  if (patch.description !== undefined && entry.source === 'manual') {
                    updated.category = inferCategory(patch.description);
                  }
                  return updated;
                })
              );
            }}
            onDeleteEntry={(id) => {
              updateSessionEntries((entries) => entries.filter((entry) => entry.id !== id));
            }}
            onAddEntry={() => {
              updateSessionEntries((entries) => [...entries, createManualEntry(entries.length + 1)]);
            }}
            onConfirmAllPending={() => {
              updateSessionEntries((entries) =>
                entries.map((entry) =>
                  !entry.excluded && entry.amount !== null && Number.isFinite(entry.amount)
                    ? { ...entry, userVerified: true, uncertainFields: [] }
                    : entry
                )
              );
            }}
            onConfirmSession={() => {
              setSession((prev) =>
                prev ? { ...prev, status: 'confirmed', updatedAt: new Date().toISOString() } : prev
              );
              setScreen('summary');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onRescan={handleStartScan}
            onRetrySamePhoto={() => {
              if (session.imageDataUrl) {
                void runAiExtraction(
                  session.imageDataUrl,
                  pendingMimeType || 'image/jpeg',
                  session.imageFileName || 'expense-sheet.jpg'
                );
              }
            }}
          />
        )}

        {screen === 'summary' && session && (
          <SummaryScreen
            session={session}
            onEditExpenses={() => {
              setScreen('review');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            onStartNewScan={() => {
              setPendingImageDataUrl(null);
              setPendingMimeType(null);
              setPendingFileName(null);
              setScreen('upload');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}

        {screen === 'testing' && (
          <TestModeScreen
            slots={testSlots}
            runtimeModelName={runtimeModelName}
            onUpdateSlot={(slotIndex, updater) => {
              setTestSlots((prev) =>
                prev.map((slot) => (slot.slotIndex === slotIndex ? updater(slot) : slot))
              );
            }}
            onClearAll={() => setTestSlots(clearTestSlots())}
            onBack={() => setScreen('home')}
            onOpenSlotInReview={handleOpenTestSlotInReview}
          />
        )}
      </div>

      {/* Quiet Footer with discreet Testing entry */}
      <footer className="no-print border-t border-[#E4DFD3] bg-[#FAF8F3] py-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 text-xs text-[#575D52] sm:px-6 lg:px-8">
          <p>Khaata AI · From paper to clarity, in seconds.</p>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={handleStartManual}
              className="cursor-pointer hover:text-[#174B3A] hover:underline"
            >
              Manual entry
            </button>
            <button
              type="button"
              onClick={() => {
                setScreen('testing');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="cursor-pointer hover:text-[#174B3A] hover:underline"
            >
              Testing
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
