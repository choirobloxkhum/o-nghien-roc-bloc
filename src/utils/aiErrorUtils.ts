export const CANDIDATE_AI_MODELS = [
  'gemini-helium',
  'gemini-3.5-flash-lite',
  'gemini-4-hydrogen',
] as const;

export interface ParsedAiError {
  status?: number;
  code?: string;
  message: string;
}

export function extractAiErrorInfo(err: unknown): ParsedAiError {
  if (!err) {
    return { message: '' };
  }

  let rawMessage = '';
  let status: number | undefined;
  let code: string | undefined;

  if (typeof err === 'string') {
    rawMessage = err;
  } else if (typeof err === 'object') {
    const e = err as Record<string, any>;
    rawMessage = String(e.message || e.error?.message || e.toString?.() || '');
    if (typeof e.status === 'number') {
      status = e.status;
    } else if (typeof e.error?.code === 'number') {
      status = e.error.code;
    } else if (typeof e.code === 'number') {
      status = e.code;
    }
    if (typeof e.error?.status === 'string') {
      code = e.error.status;
    } else if (typeof e.status === 'string') {
      code = e.status;
    } else if (typeof e.code === 'string') {
      code = e.code;
    }
  }

  // Some @google/genai errors embed JSON in the message string
  const jsonStart = rawMessage.indexOf('{');
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(rawMessage.slice(jsonStart));
      const inner = parsed?.error || parsed;
      if (typeof inner?.code === 'number' && !status) {
        status = inner.code;
      }
      if (typeof inner?.status === 'string' && !code) {
        code = inner.status;
      }
      if (typeof inner?.message === 'string') {
        rawMessage = inner.message;
      }
    } catch {
      // Ignore non-JSON trailing text
    }
  }

  return { status, code, message: rawMessage };
}

export function isNonRecoverableKeyError(err: unknown): boolean {
  const { status, code, message } = extractAiErrorInfo(err);
  const upper = `${code || ''} ${message}`.toUpperCase();
  return (
    status === 401 ||
    status === 403 ||
    upper.includes('API_KEY_INVALID') ||
    upper.includes('API KEY NOT VALID') ||
    upper.includes('PERMISSION_DENIED') ||
    upper.includes('UNAUTHENTICATED')
  );
}

export function isModelNotFoundError(err: unknown): boolean {
  const { status, code, message } = extractAiErrorInfo(err);
  const upper = `${code || ''} ${message}`.toUpperCase();
  return (
    status === 404 ||
    upper.includes('NOT_FOUND') ||
    upper.includes('MODEL IS NOT FOUND') ||
    upper.includes('DOES NOT EXIST')
  );
}

export function isRateLimitError(err: unknown): boolean {
  const { status, code, message } = extractAiErrorInfo(err);
  const upper = `${code || ''} ${message}`.toUpperCase();
  return (
    status === 429 ||
    upper.includes('RESOURCE_EXHAUSTED') ||
    upper.includes('QUOTA') ||
    upper.includes('RATE LIMIT')
  );
}

export function isRetryableAiError(err: unknown): boolean {
  if (isNonRecoverableKeyError(err) || isModelNotFoundError(err)) {
    return false;
  }
  const { status, code, message } = extractAiErrorInfo(err);
  const upper = `${code || ''} ${message}`.toUpperCase();
  return (
    status === 503 ||
    status === 500 ||
    status === 502 ||
    status === 504 ||
    status === 429 ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('HIGH DEMAND') ||
    upper.includes('OVERLOADED') ||
    upper.includes('TEMPORARILY') ||
    upper.includes('TIMEOUT') ||
    upper.includes('TIMED OUT') ||
    upper.includes('ECONNRESET') ||
    upper.includes('FETCH FAILED') ||
    upper.includes('FAILED TO FETCH') ||
    upper.includes('NETWORKERROR') ||
    upper.includes('INTERNAL')
  );
}

export function getAiErrorHttpStatus(err: unknown): number {
  const { status } = extractAiErrorInfo(err);
  if (isNonRecoverableKeyError(err)) return 403;
  if (isRateLimitError(err)) return 429;
  if (status === 503 || isRetryableAiError(err)) return 503;
  if (isModelNotFoundError(err)) return 404;
  return 500;
}

export function formatFriendlyAiError(err: unknown): string {
  const { status, code, message } = extractAiErrorInfo(err);
  const upper = `${code || ''} ${message}`.toUpperCase();

  if (message.includes('VITE_GEMINI_API_KEY')) {
    return 'Chưa cấu hình khóa AI cho bản GitHub Pages. Vui lòng thử lại sau hoặc mở bản web chính thức.';
  }
  if (
    status === 503 ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('HIGH DEMAND') ||
    upper.includes('OVERLOADED')
  ) {
    return 'Hệ thống AI đang quá tải tạm thời do lượng truy cập cao. Bạn vui lòng chờ vài giây rồi thử gửi lại nhé!';
  }
  if (isRateLimitError(err)) {
    return 'AI đã đạt giới hạn lượt gọi tạm thời. Bạn vui lòng thử lại sau ít phút nhé!';
  }
  if (isNonRecoverableKeyError(err)) {
    return 'Không thể xác thực kết nối tới dịch vụ AI lúc này. Vui lòng thử lại sau.';
  }
  if (isModelNotFoundError(err)) {
    return 'Mô hình AI tạm thời không khả dụng. Vui lòng thử lại sau ít phút!';
  }
  if (
    upper.includes('FETCH FAILED') ||
    upper.includes('FAILED TO FETCH') ||
    upper.includes('NETWORKERROR') ||
    upper.includes('TIMEOUT') ||
    upper.includes('ECONNRESET')
  ) {
    return 'Kết nối mạng bị gián đoạn khi gọi AI. Vui lòng kiểm tra lại mạng và thử gửi lại nhé!';
  }
  return 'Không thể tạo lệnh AI lúc này. Bạn vui lòng thử lại sau giây lát nhé!';
}

export function isStaticHosting(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.location.hostname.endsWith('.github.io') ||
    window.location.protocol === 'file:'
  );
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export interface RetryOptions {
  maxRetries?: number;
  baseDelayMs?: number;
  onRetry?: (attempt: number, delayMs: number, error: unknown) => void;
}

export async function runWithAiRetry<T>(
  operation: () => Promise<T>,
  options: RetryOptions = {}
): Promise<T> {
  const maxRetries = options.maxRetries ?? 2;
  const baseDelayMs = options.baseDelayMs ?? 800;

  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation();
    } catch (err) {
      lastError = err;
      if (attempt >= maxRetries || !isRetryableAiError(err)) {
        throw err;
      }
      // Shorter single retry for quota limits, exponential backoff + jitter for 503/network
      const isQuota = isRateLimitError(err);
      if (isQuota && attempt >= 1) {
        throw err;
      }
      const jitter = Math.floor(Math.random() * 250);
      const delayMs = isQuota
        ? 1200 + jitter
        : baseDelayMs * Math.pow(2, attempt) + jitter;
      options.onRetry?.(attempt + 1, delayMs, err);
      await sleep(delayMs);
    }
  }
  throw lastError;
}
