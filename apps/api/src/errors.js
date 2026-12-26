export class ApiError extends Error {
  constructor(status, code, message, extra = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.extra = extra;
    this.retryAfter = extra.retryAfter;
  }
}

export function errorBody(code, message, extra = {}) {
  return { error: { code, message, ...extra } };
}

export function nextUtcMidnightIso(now = new Date()) {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)).toISOString();
}
