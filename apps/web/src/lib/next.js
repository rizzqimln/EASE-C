const FALLBACK = '/';

export function safeNextPath(value, fallback = FALLBACK) {
  if (typeof value !== 'string') return fallback;
  if (value.length === 0 || value.length > 2048) return fallback;
  if (!value.startsWith('/') || value.startsWith('//')) return fallback;
  if (value.includes('\\') || /[\u0000-\u001f\u007f]/.test(value)) return fallback;
  if (/^[a-z][a-z0-9+.-]*:/i.test(value)) return fallback;
  return value;
}

export function nextFromUrl(locationLike, fallback = FALLBACK) {
  const params = new URLSearchParams(locationLike.search || '');
  return safeNextPath(params.get('next'), fallback);
}

export function withNext(path, next) {
  const safe = safeNextPath(next, '');
  if (!safe) return path;
  return `${path}?next=${encodeURIComponent(safe)}`;
}
