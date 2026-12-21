/**
 * 1-week (7-day) session lifetime policy helpers.
 * Pure, deterministic, zero DOM dependencies for fast unit testing.
 */

export const SESSION_TTL_DAYS = 7;
export const SESSION_TTL_MS = SESSION_TTL_DAYS * 24 * 60 * 60 * 1000;
export const SESSION_STORAGE_STARTED_KEY = 'ww_session_started_at_v1';

export function computeSessionExpiryMs(startedAtMs: number): number {
  const safeStart = Number.isFinite(startedAtMs) && startedAtMs > 0 ? startedAtMs : Date.now();
  return safeStart + SESSION_TTL_MS;
}

export function isSessionExpired(
  sessionStartedAt: number | string | null | undefined,
  nowMs: number = Date.now()
): boolean {
  if (sessionStartedAt === null || sessionStartedAt === undefined || sessionStartedAt === '') {
    return false;
  }
  const startMs =
    typeof sessionStartedAt === 'number'
      ? sessionStartedAt
      : Date.parse(String(sessionStartedAt));
  if (!Number.isFinite(startMs) || startMs <= 0) {
    return true;
  }
  return nowMs - startMs >= SESSION_TTL_MS;
}

export function getRemainingSessionMs(
  sessionStartedAt: number | string | null | undefined,
  nowMs: number = Date.now()
): number {
  if (sessionStartedAt === null || sessionStartedAt === undefined || sessionStartedAt === '') {
    return SESSION_TTL_MS;
  }
  const startMs =
    typeof sessionStartedAt === 'number'
      ? sessionStartedAt
      : Date.parse(String(sessionStartedAt));
  if (!Number.isFinite(startMs) || startMs <= 0) {
    return 0;
  }
  return Math.max(0, SESSION_TTL_MS - (nowMs - startMs));
}

function extractErrorText(errorOrMessage: unknown): { text: string; code: string } {
  if (typeof errorOrMessage === 'string') {
    return { text: errorOrMessage.toLowerCase(), code: '' };
  }
  if (errorOrMessage && typeof errorOrMessage === 'object') {
    const rec = errorOrMessage as { message?: unknown; code?: unknown };
    return {
      text: String(rec.message || '').toLowerCase(),
      code: String(rec.code || '').trim().toUpperCase(),
    };
  }
  return { text: '', code: '' };
}

export function isSessionExpiredError(errorOrMessage: unknown, code?: string | null): boolean {
  const extracted = extractErrorText(errorOrMessage);
  const normCode = String(code || extracted.code || '').trim().toUpperCase();
  if (normCode === 'SESSION_EXPIRED' || normCode === 'UNAUTHORIZED_EXPIRED') {
    return true;
  }
  const text = extracted.text;
  if (!text) return false;
  return (
    text.includes('session expired') ||
    text.includes('token expired') ||
    text.includes('id_token_expired') ||
    text.includes('token_expired') ||
    text.includes('please sign in again')
  );
}

export function isTransientTokenVerifyError(errorOrMessage: unknown): boolean {
  const text = extractErrorText(errorOrMessage).text;
  if (!text) return false;
  return (
    text.includes('unable to verify google sign-in token') ||
    text.includes('token verification failed') ||
    text.includes('temporarily busy') ||
    text.includes('firebase_api_key')
  );
}
