import { supabase } from './supabase.js';

export class ApiClientError extends Error {
  constructor(status, code, message, details = {}) {
    super(message);
    this.name = 'ApiClientError';
    this.status = status;
    this.code = code;
    this.details = details;
    this.resetAt = details.resetAt || null;
    this.retryAfter = details.retryAfter ?? null;
  }
}

export function errorMessage(error, fallback = 'Something went wrong. Try again.') {
  if (error instanceof ApiClientError) return error.message || fallback;
  if (error?.name === 'AbortError') return 'The request was cancelled.';
  return fallback;
}

async function currentAccessToken() {
  if (!supabase) return null;
  try {
    const { data } = await supabase.auth.getSession();
    return data?.session?.access_token || null;
  } catch {
    return null;
  }
}

async function parseBody(res) {
  const text = await res.text();
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function attempt(path, { method, body, signal }, token) {
  const headers = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;
  let res;
  try {
    res = await fetch(path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      signal,
      credentials: 'same-origin',
    });
  } catch (error) {
    if (error?.name === 'AbortError') throw error;
    throw new ApiClientError(0, 'NETWORK_ERROR', 'Could not reach EASE-C. Check your connection and try again.');
  }
  const data = await parseBody(res);
  return { res, data };
}

export async function apiRequest(path, { method = 'GET', body, signal, retryOn401 = true } = {}) {
  const token = await currentAccessToken();
  const { res, data } = await attempt(path, { method, body, signal }, token);

  if (res.status === 401 && token && retryOn401 && supabase) {
    let refreshed = null;
    try {
      const { data: refreshData, error } = await supabase.auth.refreshSession();
      if (!error) refreshed = refreshData?.session?.access_token || null;
      if (!refreshed) await supabase.auth.signOut({ scope: 'local' });
    } catch {
      refreshed = null;
    }
    if (refreshed) {
      const retry = await attempt(path, { method, body, signal }, refreshed);
      if (retry.res.ok) return retry.data;
      const err = retry.data?.error;
      throw new ApiClientError(
        retry.res.status,
        err?.code || 'REQUEST_FAILED',
        err?.message || 'Something went wrong. Try again.',
        err || {},
      );
    }
  }

  if (!res.ok) {
    const err = data?.error;
    throw new ApiClientError(
      res.status,
      err?.code || 'REQUEST_FAILED',
      err?.message || 'Something went wrong. Try again.',
      err || {},
    );
  }
  return data;
}
