import type { ExpenseSession, SavedSessionSummary, TestSlotResult } from '../types/expense';
import { calculateExpenses } from './calculations';

const SESSIONS_KEY = 'khaata_ai_sessions_v1';
const TEST_SLOTS_KEY = 'khaata_ai_test_slots_v1';
const MAX_SAVED_SESSIONS = 12;

export function createDefaultTestSlots(): TestSlotResult[] {
  return Array.from({ length: 7 }, (_, i) => ({
    slotIndex: i + 1,
    label: `Test ${i + 1}`,
    imageName: null,
    imageMimeType: null,
    imageDataUrl: null,
    testedAt: null,
    runtimeModel: 'gemini-helium',
    provider: 'Google Gemini Interactions API',
    durationMs: null,
    status: 'untested',
    errorMessage: null,
    rawFirstAiResponse: null,
    firstAiStructured: null,
    firstAiCalculatedTotal: null,
    firstAiReviewNeededCount: 0,
    userCorrectedEntries: null,
    userCorrectedTotal: null,
    hadToCorrect: null,
    testerNotes: '',
  }));
}

function safeParse<T>(raw: string | null, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function loadSavedSessions(): ExpenseSession[] {
  const list = safeParse<ExpenseSession[]>(localStorage.getItem(SESSIONS_KEY), []);
  return Array.isArray(list) ? list : [];
}

export function saveSession(session: ExpenseSession): void {
  const existing = loadSavedSessions().filter((s) => s.id !== session.id);
  // Store lightweight copy if image data URL would blow localStorage quota
  const persistable: ExpenseSession = {
    ...session,
    imageDataUrl:
      session.imageDataUrl && session.imageDataUrl.length > 450_000 ? null : session.imageDataUrl,
  };
  const next = [persistable, ...existing].slice(0, MAX_SAVED_SESSIONS);
  try {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(next));
  } catch {
    // Retry without images when browser storage is tight
    const stripped = next.map((s) => ({ ...s, imageDataUrl: null }));
    try {
      localStorage.setItem(SESSIONS_KEY, JSON.stringify(stripped));
    } catch {
      // Ignore storage quota errors gracefully
    }
  }
}

export function deleteSavedSession(sessionId: string): void {
  const next = loadSavedSessions().filter((s) => s.id !== sessionId);
  try {
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
}

export function summarizeSession(session: ExpenseSession): SavedSessionSummary {
  const calc = calculateExpenses(session.entries, session.writtenTotal);
  return {
    id: session.id,
    title: session.title || (session.sheetDate ? `Sheet · ${session.sheetDate}` : 'Untitled expense sheet'),
    sheetDate: session.sheetDate,
    currency: session.currency,
    confirmedTotal: calc.unresolvedCount === 0 ? calc.confirmedTotal : calc.provisionalTotal,
    entryCount: calc.activeCount,
    unresolvedCount: calc.unresolvedCount,
    status: session.status,
    source: session.meta?.isManualSession ? 'manual' : 'scan',
    updatedAt: session.updatedAt,
  };
}

export function loadTestSlots(): TestSlotResult[] {
  const stored = safeParse<TestSlotResult[]>(localStorage.getItem(TEST_SLOTS_KEY), []);
  if (!Array.isArray(stored) || stored.length !== 7) {
    return createDefaultTestSlots();
  }
  return stored.map((slot, i) => ({
    ...createDefaultTestSlots()[i],
    ...slot,
    slotIndex: i + 1,
    label: `Test ${i + 1}`,
  }));
}

export function saveTestSlots(slots: TestSlotResult[]): void {
  // Never store giant base64 strings in localStorage test history
  const persistable = slots.map((slot) => ({
    ...slot,
    imageDataUrl: slot.imageDataUrl && slot.imageDataUrl.length > 220_000 ? null : slot.imageDataUrl,
  }));
  try {
    localStorage.setItem(TEST_SLOTS_KEY, JSON.stringify(persistable));
  } catch {
    const stripped = persistable.map((slot) => ({ ...slot, imageDataUrl: null }));
    try {
      localStorage.setItem(TEST_SLOTS_KEY, JSON.stringify(stripped));
    } catch {
      // ignore
    }
  }
}

export function clearTestSlots(): TestSlotResult[] {
  const fresh = createDefaultTestSlots();
  try {
    localStorage.removeItem(TEST_SLOTS_KEY);
  } catch {
    // ignore
  }
  return fresh;
}
