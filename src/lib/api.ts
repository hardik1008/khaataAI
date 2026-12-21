import type { ExtractionError, ExtractionMeta, ExtractionPayload } from '../types/expense';
import { validateAndNormalizeExtraction } from './validation';

export interface HealthInfo {
  ok: boolean;
  model: string;
  provider: string;
  hasApiKey: boolean;
}

export async function fetchHealth(): Promise<HealthInfo | null> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) return null;
    return (await res.json()) as HealthInfo;
  } catch {
    return null;
  }
}

export type ExtractExpensesResult =
  | {
      ok: true;
      payload: ExtractionPayload;
      meta: ExtractionMeta;
    }
  | {
      ok: false;
      error: ExtractionError;
    };

export async function extractExpensesFromImage(params: {
  imageDataUrl: string;
  mimeType: string;
  fileName?: string | null;
  signal?: AbortSignal;
}): Promise<ExtractExpensesResult> {
  const clientStart = Date.now();
  let response: Response;

  try {
    response = await fetch('/api/extract-expenses', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageBase64: params.imageDataUrl,
        mimeType: params.mimeType,
        fileName: params.fileName ?? undefined,
      }),
      signal: params.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return {
        ok: false,
        error: {
          code: 'ABORTED',
          message: 'Scanning was cancelled. Your photo is still ready if you want to try again.',
          durationMs: Date.now() - clientStart,
        },
      };
    }
    return {
      ok: false,
      error: {
        code: 'NETWORK_ERROR',
        message: 'Could not reach the server. Check your connection and try again.',
        durationMs: Date.now() - clientStart,
      },
    };
  }

  let body: Record<string, unknown>;
  try {
    body = (await response.json()) as Record<string, unknown>;
  } catch {
    return {
      ok: false,
      error: {
        code: 'MALFORMED_RESPONSE',
        message: 'Received an unexpected response from the server. Your photo is preserved—please retry.',
        durationMs: Date.now() - clientStart,
      },
    };
  }

  if (!response.ok || !body.ok) {
    return {
      ok: false,
      error: {
        code: typeof body.errorCode === 'string' ? body.errorCode : 'AI_REQUEST_FAILED',
        message:
          typeof body.message === 'string'
            ? body.message
            : 'Something went wrong while reading your sheet. Your photo is preserved—please retry.',
        rawResponse: typeof body.rawResponse === 'string' ? body.rawResponse : undefined,
        durationMs: typeof body.durationMs === 'number' ? body.durationMs : Date.now() - clientStart,
        runtimeModel: typeof body.runtimeModel === 'string' ? body.runtimeModel : 'unknown',
      },
    };
  }

  const normalized = validateAndNormalizeExtraction(body.data);
  if (!normalized.ok) {
    return {
      ok: false,
      error: {
        code: 'MALFORMED_RESPONSE',
        message: normalized.message,
        rawResponse: typeof body.rawResponse === 'string' ? body.rawResponse : JSON.stringify(body.data),
        durationMs: typeof body.durationMs === 'number' ? body.durationMs : Date.now() - clientStart,
        runtimeModel: typeof body.runtimeModel === 'string' ? body.runtimeModel : 'unknown',
      },
    };
  }

  return {
    ok: true,
    payload: normalized.data,
    meta: {
      runtimeModel: typeof body.runtimeModel === 'string' ? body.runtimeModel : 'unknown',
      provider: typeof body.provider === 'string' ? body.provider : 'unknown',
      durationMs: typeof body.durationMs === 'number' ? body.durationMs : Date.now() - clientStart,
      rawResponse: typeof body.rawResponse === 'string' ? body.rawResponse : JSON.stringify(body.data),
      isManualSession: false,
      extractedAt: new Date().toISOString(),
    },
  };
}
