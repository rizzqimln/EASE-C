import crypto from 'node:crypto';

const COOKIE_NAME = 'easec_guest';
const THIRTY_DAYS_MS = 30 * 24 * 60 * 60 * 1000;

function readCookie(req, name) {
  const header = req.get('cookie');
  if (!header) return null;
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    if (part.slice(0, index).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(index + 1).trim());
    } catch {
      return null;
    }
  }
  return null;
}

function sign(id, secret) {
  return crypto.createHmac('sha256', secret).update(id).digest('base64url');
}

function verify(value, secret) {
  const index = value.lastIndexOf('.');
  if (index <= 0) return null;
  const id = value.slice(0, index);
  const signature = value.slice(index + 1);
  if (!/^[a-f0-9]{32}$/.test(id)) return null;
  const expected = sign(id, secret);
  const a = Buffer.from(signature);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  return id;
}

export function getGuestId(req, res, config) {
  if (!config.guestCookieSecret) {
    throw new Error('GUEST_COOKIE_SECRET is required');
  }
  const existing = readCookie(req, COOKIE_NAME);
  if (existing) {
    const id = verify(existing, config.guestCookieSecret);
    if (id) return id;
  }
  const id = crypto.randomBytes(16).toString('hex');
  const value = `${id}.${sign(id, config.guestCookieSecret)}`;
  res.cookie(COOKIE_NAME, value, {
    httpOnly: true,
    secure: config.isProduction,
    sameSite: 'lax',
    maxAge: THIRTY_DAYS_MS,
    path: '/',
  });
  return id;
}
