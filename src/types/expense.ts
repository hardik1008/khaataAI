export type ScreenId = 'home' | 'upload' | 'processing' | 'review' | 'summary' | 'testing';

export type UncertaintyField =
  | 'description'
  | 'amount'
  | 'sign'
  | 'crossed_out'
  | 'quantity_vs_amount'
  | 'duplicate';

export type TrustState = 'high' | 'review' | 'unreadable';

export type SheetLegibility = 'clear' | 'partial' | 'blurry' | 'no_expenses';

export interface SourceRegion {
  y_min: number;
  x_min: number;
  y_max: number;
  x_max: number;
}

export interface ExpenseEntry {
  id: string;
  description: string;
  amount: number | null;
  originalText: string;
  category: string;
  confidence: number | null;
  uncertainFields: UncertaintyField[];
  isCrossedOut: boolean;
  excluded: boolean;
  note: string | null;
  sourceRegion: SourceRegion | null;
  /** True once the user explicitly confirms, edits, or manually adds this row. */
  userVerified: boolean;
  /** Origin of the entry for honest provenance. */
  source: 'ai' | 'manual';
  /** Original AI amount kept for audit / correction tracking. */
  aiOriginalAmount: number | null;
  /** Original AI description kept for audit / correction tracking. */
  aiOriginalDescription: string;
}

export interface ExtractionPayload {
  currency: string;
  sheetTitle: string | null;
  sheetDate: string | null;
  sheetLegibility: SheetLegibility;
  entries: ExpenseEntry[];
  writtenTotal: number | null;
  possibleMissingEntries: string[];
  ambiguousEntries: string[];
  notes: string[];
}

export interface ExtractionMeta {
  runtimeModel: string;
  provider: string;
  durationMs: number;
  rawResponse: string;
  isManualSession: boolean;
  extractedAt: string;
}

export interface ExpenseSession {
  id: string;
  title: string;
  sheetDate: string | null;
  currency: string;
  imageDataUrl: string | null;
  imageFileName: string | null;
  entries: ExpenseEntry[];
  writtenTotal: number | null;
  possibleMissingEntries: string[];
  ambiguousEntries: string[];
  notes: string[];
  sheetLegibility: SheetLegibility;
  meta: ExtractionMeta | null;
  status: 'draft' | 'confirmed';
  updatedAt: string;
  createdAt: string;
}

export interface SavedSessionSummary {
  id: string;
  title: string;
  sheetDate: string | null;
  currency: string;
  confirmedTotal: number;
  entryCount: number;
  unresolvedCount: number;
  status: 'draft' | 'confirmed';
  source: 'scan' | 'manual';
  updatedAt: string;
}

export interface CalculationSummary {
  confirmedTotal: number;
  provisionalTotal: number;
  confirmedEntries: ExpenseEntry[];
  unresolvedEntries: ExpenseEntry[];
  excludedEntries: ExpenseEntry[];
  unreadableEntries: ExpenseEntry[];
  negativeEntries: ExpenseEntry[];
  duplicateGroups: Map<string, string[]>;
  duplicateIds: Set<string>;
  confirmedCount: number;
  unresolvedCount: number;
  activeCount: number;
  writtenTotal: number | null;
  writtenTotalDiscrepancy: number | null;
  categoryTotals: Array<{ category: string; amount: number; count: number }>;
  formulaParts: Array<{ id: string; description: string; amount: number }>;
}

export interface ExtractionError {
  code: string;
  message: string;
  rawResponse?: string;
  durationMs?: number;
  runtimeModel?: string;
}

export interface TestSlotResult {
  slotIndex: number; // 1..7
  label: string;
  imageName: string | null;
  imageMimeType: string | null;
  imageDataUrl: string | null;
  testedAt: string | null;
  runtimeModel: string;
  provider: string;
  durationMs: number | null;
  status: 'untested' | 'running' | 'completed' | 'failed';
  errorMessage: string | null;
  rawFirstAiResponse: string | null;
  firstAiStructured: ExtractionPayload | null;
  firstAiCalculatedTotal: number | null;
  firstAiReviewNeededCount: number;
  userCorrectedEntries: ExpenseEntry[] | null;
  userCorrectedTotal: number | null;
  hadToCorrect: boolean | null;
  testerNotes: string;
}
