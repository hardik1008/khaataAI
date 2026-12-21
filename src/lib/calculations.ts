import type { CalculationSummary, ExpenseEntry } from '../types/expense';
import { getEntryTrustState } from './validation';

/**
 * Deterministic integer-paise arithmetic to avoid floating point drift
 * (e.g., 10.1 + 20.2 === 30.3 exactly).
 */
function toPaise(value: number): number {
  return Math.round(value * 100);
}

function fromPaise(paise: number): number {
  return Math.round(paise) / 100;
}

export function formatCurrency(amount: number | null, currency = 'INR'): string {
  if (amount === null || !Number.isFinite(amount)) return '—';
  const code = (currency || 'INR').toUpperCase();
  const isWhole = Math.abs(amount - Math.round(amount)) < 0.001;
  try {
    return new Intl.NumberFormat(code === 'INR' ? 'en-IN' : 'en-US', {
      style: 'currency',
      currency: code,
      minimumFractionDigits: isWhole ? 0 : 2,
      maximumFractionDigits: 2,
    }).format(amount);
  } catch {
    const sign = amount < 0 ? '-' : '';
    const abs = Math.abs(amount);
    return `${sign}${code} ${abs.toFixed(isWhole ? 0 : 2)}`;
  }
}

export function formatCurrencyPlain(amount: number | null, currency = 'INR'): string {
  if (amount === null || !Number.isFinite(amount)) return '—';
  const code = (currency || 'INR').toUpperCase();
  const prefix = code === 'INR' ? 'Rs. ' : `${code} `;
  const isWhole = Math.abs(amount - Math.round(amount)) < 0.001;
  const formatted = new Intl.NumberFormat(code === 'INR' ? 'en-IN' : 'en-US', {
    minimumFractionDigits: isWhole ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(amount));
  return `${amount < 0 ? '-' : ''}${prefix}${formatted}`;
}

export function detectDuplicates(entries: ExpenseEntry[]): {
  duplicateGroups: Map<string, string[]>;
  duplicateIds: Set<string>;
} {
  const signatureMap = new Map<string, string[]>();
  for (const entry of entries) {
    if (entry.excluded) continue;
    const desc = entry.description.trim().toLowerCase().replace(/\s+/g, ' ');
    if (!desc || entry.amount === null || !Number.isFinite(entry.amount)) continue;
    const key = `${desc}::${toPaise(entry.amount)}`;
    const list = signatureMap.get(key) ?? [];
    list.push(entry.id);
    signatureMap.set(key, list);
  }

  const duplicateGroups = new Map<string, string[]>();
  const duplicateIds = new Set<string>();
  for (const [key, ids] of signatureMap.entries()) {
    if (ids.length > 1) {
      duplicateGroups.set(key, ids);
      ids.forEach((id) => duplicateIds.add(id));
    }
  }
  return { duplicateGroups, duplicateIds };
}

/**
 * Deterministic calculation engine.
 * - Only confirmed/high-trust non-excluded entries with valid finite amounts enter confirmedTotal.
 * - Uncertain non-excluded entries with numeric amounts appear ONLY in provisionalTotal.
 * - Unreadable (null amount) entries never silently count as 0.
 * - Negative values are preserved explicitly.
 */
export function calculateExpenses(entries: ExpenseEntry[], writtenTotal: number | null): CalculationSummary {
  const confirmedEntries: ExpenseEntry[] = [];
  const unresolvedEntries: ExpenseEntry[] = [];
  const excludedEntries: ExpenseEntry[] = [];
  const unreadableEntries: ExpenseEntry[] = [];
  const negativeEntries: ExpenseEntry[] = [];

  let confirmedPaise = 0;
  let provisionalAddPaise = 0;

  for (const entry of entries) {
    if (entry.excluded) {
      excludedEntries.push(entry);
      continue;
    }

    const hasValidAmount = entry.amount !== null && Number.isFinite(entry.amount);
    if (!hasValidAmount) {
      unreadableEntries.push(entry);
      unresolvedEntries.push(entry);
      continue;
    }

    if ((entry.amount as number) < 0) {
      negativeEntries.push(entry);
    }

    const trust = getEntryTrustState(entry);
    if (trust === 'high') {
      confirmedEntries.push(entry);
      confirmedPaise += toPaise(entry.amount as number);
    } else {
      unresolvedEntries.push(entry);
      provisionalAddPaise += toPaise(entry.amount as number);
    }
  }

  const confirmedTotal = fromPaise(confirmedPaise);
  const provisionalTotal = fromPaise(confirmedPaise + provisionalAddPaise);

  const { duplicateGroups, duplicateIds } = detectDuplicates(entries);

  const categoryMap = new Map<string, { paise: number; count: number }>();
  for (const entry of [...confirmedEntries, ...unresolvedEntries]) {
    if (entry.amount === null || !Number.isFinite(entry.amount)) continue;
    const cat = entry.category?.trim() || 'Other';
    const current = categoryMap.get(cat) ?? { paise: 0, count: 0 };
    current.paise += toPaise(entry.amount);
    current.count += 1;
    categoryMap.set(cat, current);
  }

  const categoryTotals = Array.from(categoryMap.entries())
    .map(([category, info]) => ({
      category,
      amount: fromPaise(info.paise),
      count: info.count,
    }))
    .sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));

  const referenceTotal = unresolvedEntries.length === 0 ? confirmedTotal : provisionalTotal;
  const writtenTotalDiscrepancy =
    writtenTotal !== null && Number.isFinite(writtenTotal)
      ? fromPaise(toPaise(referenceTotal) - toPaise(writtenTotal))
      : null;

  const formulaParts = confirmedEntries.map((entry) => ({
    id: entry.id,
    description: entry.description,
    amount: entry.amount as number,
  }));

  return {
    confirmedTotal,
    provisionalTotal,
    confirmedEntries,
    unresolvedEntries,
    excludedEntries,
    unreadableEntries,
    negativeEntries,
    duplicateGroups,
    duplicateIds,
    confirmedCount: confirmedEntries.length,
    unresolvedCount: unresolvedEntries.length,
    activeCount: confirmedEntries.length + unresolvedEntries.length,
    writtenTotal,
    writtenTotalDiscrepancy,
    categoryTotals,
    formulaParts,
  };
}

export function createManualEntry(index: number): ExpenseEntry {
  return {
    id: `manual_${Date.now()}_${index}`,
    description: '',
    amount: null,
    originalText: '',
    category: 'Other',
    confidence: null,
    uncertainFields: [],
    isCrossedOut: false,
    excluded: false,
    note: null,
    sourceRegion: null,
    userVerified: true,
    source: 'manual',
    aiOriginalAmount: null,
    aiOriginalDescription: '',
  };
}

export function hasUserChangedFromFirstAi(
  original: ExpenseEntry[],
  current: ExpenseEntry[]
): boolean {
  if (original.length !== current.length) return true;
  for (let i = 0; i < original.length; i += 1) {
    const a = original[i];
    const b = current[i];
    if (
      a.description.trim() !== b.description.trim() ||
      a.amount !== b.amount ||
      a.excluded !== b.excluded
    ) {
      return true;
    }
  }
  return false;
}
