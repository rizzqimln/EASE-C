import { ApiError } from '../errors.js';

export function createAuthResolver({ authClient }) {
  return async function resolveAuth(req, _res, next) {
    const header = req.get('authorization');
    if (!header) {
      req.auth = { role: 'guest' };
      return next();
    }
    const match = /^Bearer\s+(\S+)$/i.exec(header);
    if (!match || !authClient) {
      throw new ApiError(401, 'AUTH_REQUIRED', 'Log in to continue.');
    }
    let result;
    try {
      result = await authClient.auth.getUser(match[1]);
    } catch {
      throw new ApiError(401, 'AUTH_REQUIRED', 'Your session has ended. Log in again.');
    }
    const user = result?.data?.user;
    if (result?.error || !user) {
      throw new ApiError(401, 'AUTH_REQUIRED', 'Your session has ended. Log in again.');
    }
    if (!user.email_confirmed_at) {
      throw new ApiError(403, 'EMAIL_NOT_VERIFIED', 'Confirm your email before continuing.');
    }
    req.auth = { role: 'member', id: user.id, email: user.email };
    return next();
  };
}
