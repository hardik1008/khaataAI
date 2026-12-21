import type {
  ExpenseEntry,
  ExtractionPayload,
  SheetLegibility,
  SourceRegion,
  TrustState,
  UncertaintyField,
} from '../types/expense';

const ALLOWED_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ALLOWED_EXTENSIONS = /\.(jpe?g|png|webp)$/i;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024; // 10 MB

export function validateImageFile(file: File): { ok: true; mimeType: string } | { ok: false; message: string } {
  const normalizedType = (file.type || '').toLowerCase();
  let mimeType = normalizedType;

  if (!ALLOWED_TYPES.has(mimeType)) {
    if (ALLOWED_EXTENSIONS.test(file.name)) {
      if (/\.png$/i.test(file.name)) mimeType = 'image/png';
      else if (/\.webp$/i.test(file.name)) mimeType = 'image/webp';
      else mimeType = 'image/jpeg';
    } else {
      return {
        ok: false,
        message: 'Unsupported file format. Please choose a JPG, JPEG, PNG, or WebP photo.',
      };
    }
  }

  if (file.size === 0) {
    return { ok: false, message: 'This file appears to be empty. Please choose another photo.' };
  }

  if (file.size > MAX_IMAGE_BYTES) {
    return {
      ok: false,
      message: 'This photo is larger than 10 MB. Please choose a smaller image or retake it.',
    };
  }

  return { ok: true, mimeType };
}

const VALID_UNCERTAINTY_FIELDS = new Set<UncertaintyField>([
  'description',
  'amount',
  'sign',
  'crossed_out',
  'quantity_vs_amount',
  'duplicate',
]);

const VALID_LEGIBILITY = new Set<SheetLegibility>(['clear', 'partial', 'blurry', 'no_expenses']);

function parseSourceRegion(raw: unknown): SourceRegion | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const yMin = Number(r.y_min);
  const xMin = Number(r.x_min);
  const yMax = Number(r.y_max);
  const xMax = Number(r.x_max);
  if (![yMin, xMin, yMax, xMax].every((n) => Number.isFinite(n))) return null;
  if (yMin < 0 || xMin < 0 || yMax > 1000 || xMax > 1000) return null;
  if (yMax <= yMin || xMax <= xMin) return null;
  // Reject absurd full-page boxes as unusable region hints
  if (yMax - yMin > 650 && xMax - xMin > 850) return null;
  return { y_min: yMin, x_min: xMin, y_max: yMax, x_max: xMax };
}

function parseStringArray(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter((item) => item.length > 0);
}

function parseFiniteNumber(raw: unknown): number | null {
  if (raw === null || raw === undefined || raw === '') return null;
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? Math.round(raw * 100) / 100 : null;
  }
  if (typeof raw === 'string') {
    const cleaned = raw.replace(/[₹,\s]/g, '').replace(/\/-$/, '').replace(/^rs\.?/i, '');
    if (!cleaned) return null;
    const num = Number(cleaned);
    return Number.isFinite(num) ? Math.round(num * 100) / 100 : null;
  }
  return null;
}

export function validateAndNormalizeExtraction(raw: unknown): { ok: true; data: ExtractionPayload } | { ok: false; message: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, message: 'We couldn\'t organize the extracted entries from the AI response.' };
  }

  const obj = raw as Record<string, unknown>;
  const rawEntries = Array.isArray(obj.entries) ? obj.entries : null;
  if (!rawEntries) {
    return { ok: false, message: 'The AI response did not include a valid list of entries.' };
  }

  const currency = typeof obj.currency === 'string' && obj.currency.trim() ? obj.currency.trim().toUpperCase().slice(0, 6) : 'INR';
  const sheetTitle = typeof obj.sheet_title === 'string' && obj.sheet_title.trim() ? obj.sheet_title.trim() : null;
  const sheetDate = typeof obj.sheet_date === 'string' && obj.sheet_date.trim() ? obj.sheet_date.trim() : null;

  const rawLegibility = typeof obj.sheet_legibility === 'string' ? obj.sheet_legibility.trim().toLowerCase() : '';
  const sheetLegibility: SheetLegibility = VALID_LEGIBILITY.has(rawLegibility as SheetLegibility)
    ? (rawLegibility as SheetLegibility)
    : rawEntries.length > 0
      ? 'clear'
      : 'no_expenses';

  const entries: ExpenseEntry[] = rawEntries.map((item, idx) => {
    const rec = item && typeof item === 'object' ? (item as Record<string, unknown>) : {};
    const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : `row_${idx + 1}`;
    const rawDesc = typeof rec.description === 'string' ? rec.description.trim() : '';
    const originalText = typeof rec.original_text === 'string' ? rec.original_text.trim() : rawDesc;
    const description = rawDesc || originalText || `Unreadable item ${idx + 1}`;
    const amount = parseFiniteNumber(rec.amount);
    const rawConf = typeof rec.confidence === 'number' && Number.isFinite(rec.confidence) ? rec.confidence : null;
    const confidence = rawConf !== null ? Math.min(1, Math.max(0, rawConf)) : null;

    const uncertainSet = new Set<UncertaintyField>();
    if (Array.isArray(rec.uncertain_fields)) {
      for (const f of rec.uncertain_fields) {
        if (typeof f === 'string' && VALID_UNCERTAINTY_FIELDS.has(f as UncertaintyField)) {
          uncertainSet.add(f as UncertaintyField);
        }
      }
    }

    const isCrossedOut = Boolean(rec.is_crossed_out);
    if (isCrossedOut) uncertainSet.add('crossed_out');
    if (amount === null) uncertainSet.add('amount');
    if (!rawDesc) uncertainSet.add('description');

    const category =
      typeof rec.category === 'string' && rec.category.trim() ? rec.category.trim() : inferCategory(description);
    const note = typeof rec.note === 'string' && rec.note.trim() ? rec.note.trim() : null;
    const sourceRegion = parseSourceRegion(rec.source_region);

    return {
      id: `${id}_${idx + 1}`,
      description,
      amount,
      originalText,
      category,
      confidence,
      uncertainFields: Array.from(uncertainSet),
      isCrossedOut,
      excluded: isCrossedOut,
      note,
      sourceRegion,
      userVerified: false,
      source: 'ai',
      aiOriginalAmount: amount,
      aiOriginalDescription: description,
    };
  });

  const writtenTotal = parseFiniteNumber(obj.written_total);

  return {
    ok: true,
    data: {
      currency,
      sheetTitle,
      sheetDate,
      sheetLegibility,
      entries,
      writtenTotal,
      possibleMissingEntries: parseStringArray(obj.possible_missing_entries),
      ambiguousEntries: parseStringArray(obj.ambiguous_entries),
      notes: parseStringArray(obj.notes),
    },
  };
}

/**
 * Honest review policy combining confidence as only ONE signal alongside
 * missing amounts, description clarity, crossed-out status, and sign uncertainty.
 */
export function getEntryTrustState(entry: ExpenseEntry): TrustState {
  if (entry.userVerified && entry.amount !== null && Number.isFinite(entry.amount)) {
    return 'high';
  }
  if (entry.excluded && entry.userVerified) {
    return 'high';
  }
  if (
    entry.amount === null ||
    !Number.isFinite(entry.amount) ||
    (entry.confidence !== null && entry.confidence < 0.45 && entry.uncertainFields.length > 0) ||
    (/unreadable/i.test(entry.description) && entry.amount === null)
  ) {
    return 'unreadable';
  }
  if (
    entry.uncertainFields.length > 0 ||
    entry.isCrossedOut ||
    entry.amount < 0 ||
    (entry.confidence !== null && entry.confidence < 0.85)
  ) {
    return 'review';
  }
  return 'high';
}

export function getTrustCopy(state: TrustState): { label: string; hint: string } {
  switch (state) {
    case 'high':
      return { label: 'Read clearly', hint: 'AI read this clearly.' };
    case 'review':
      return { label: 'Needs review', hint: 'This amount may be incorrect.' };
    case 'unreadable':
      return { label: 'Unreadable', hint: 'We couldn\'t confidently read this entry.' };
  }
}

export function inferCategory(description: string): string {
  const text = description.toLowerCase();
  if (/veg|sabzi|vegetable|tomato|onion|potato|aaloo|pyaz|fruit|phal|palak|coriander|chilli|ginger|garlic/.test(text)) {
    return 'Produce';
  }
  if (/milk|doodh|paneer|curd|dahi|butter|ghee|cheese|cream|dairy/.test(text)) {
    return 'Dairy';
  }
  if (/auto|rickshaw|cab|taxi|petrol|diesel|fuel|freight|tempo|delivery|transport|fare|kiraya|bus|train/.test(text)) {
    return 'Transport';
  }
  if (/bag|pouch|box|carton|wrap|tape|pack|container|cup|plate|foil|polythene/.test(text)) {
    return 'Packaging';
  }
  if (/chai|tea|coffee|snack|biscuit|samosa|lunch|food|nashta|water|pani/.test(text)) {
    return 'Tea & Snacks';
  }
  if (/sugar|cheeni|rice|chawal|dal|oil|tel|atta|flour|salt|namak|masala|spice|soap|detergent|surf|grocery|kirana|ration/.test(text)) {
    return 'Groceries';
  }
  if (/electric|bijli|bill|rent|wifi|internet|recharge|phone|gas|cylinder|utility/.test(text)) {
    return 'Utilities';
  }
  if (/salary|wage|staff|helper|labour|majdoor|mazdoor|kamai|advance/.test(text)) {
    return 'Wages';
  }
  if (/repair|fix|plumber|bulb|switch|wire|paint|clean|broom|jhadu|wash/.test(text)) {
    return 'Maintenance';
  }
  if (/paper|pen|notebook|bill book|stationery|register|marker/.test(text)) {
    return 'Supplies';
  }
  return 'Other';
}

export function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the selected image file.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Downscale very large smartphone camera photos client-side before sending
 * to the API so uploads stay fast even on mid-range mobile connections,
 * while preserving crisp legibility for handwriting OCR.
 */
export async function compressImageForUpload(
  dataUrl: string,
  mimeType: string,
  maxDimension = 1400
): Promise<{ dataUrl: string; mimeType: string }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const { naturalWidth: w, naturalHeight: h } = img;
      if (w <= maxDimension && h <= maxDimension && dataUrl.length < 3_500_000) {
        resolve({ dataUrl, mimeType });
        return;
      }
      const scale = Math.min(1, maxDimension / Math.max(w, h));
      const targetW = Math.max(1, Math.round(w * scale));
      const targetH = Math.max(1, Math.round(h * scale));
      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        resolve({ dataUrl, mimeType });
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);
      const outMime = mimeType === 'image/png' && dataUrl.length < 4_000_000 ? 'image/png' : 'image/jpeg';
      const outDataUrl = canvas.toDataURL(outMime, 0.88);
      resolve({ dataUrl: outDataUrl, mimeType: outMime });
    };
    img.onerror = () => resolve({ dataUrl, mimeType });
    img.src = dataUrl;
  });
}
