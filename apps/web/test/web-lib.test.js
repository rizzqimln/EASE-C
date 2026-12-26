import test from 'node:test';
import assert from 'node:assert/strict';
import { safeNextPath, nextFromUrl, withNext } from '../src/lib/next.js';
import { authErrorMessage, emailLooksValid } from '../src/lib/authMessages.js';

test('safeNextPath accepts only same-site absolute paths', () => {
  assert.equal(safeNextPath('/dashboard'), '/dashboard');
  assert.equal(safeNextPath('/lessons/reading-compiler-messages?x=1#outline'), '/lessons/reading-compiler-messages?x=1#outline');
  assert.equal(safeNextPath('/'), '/');
  for (const bad of [
    undefined,
    null,
    '',
    'dashboard',
    'https://evil.example/dashboard',
    '//evil.example',
    '///evil.example',
    '/\\evil.example',
    '/ok\\bad',
    '/ok\nheader',
    'javascript:alert(1)',
    'https://evil.example/',
    `/${'a'.repeat(3000)}`,
  ]) {
    assert.equal(safeNextPath(bad), '/', `expected fallback for ${JSON.stringify(bad)}`);
  }
  assert.equal(safeNextPath('https://evil.example', '/login'), '/login');
});

test('next helpers encode and extract safe next paths', () => {
  assert.equal(withNext('/login', '/lessons/good-slug'), '/login?next=%2Flessons%2Fgood-slug');
  assert.equal(withNext('/login', 'https://evil.example'), '/login');
  assert.equal(withNext('/signup', ''), '/signup');
  const location = { search: '?next=%2Fdashboard&email=a%40b.co' };
  assert.equal(nextFromUrl(location), '/dashboard');
  assert.equal(nextFromUrl({ search: '?next=https%3A%2F%2Fevil.example' }), '/');
  assert.equal(nextFromUrl({ search: '' }, '/dashboard'), '/dashboard');
});

test('auth error messages map common Supabase failures to plain language', () => {
  assert.match(authErrorMessage({ message: 'Invalid login credentials' }), /email or password did not match/i);
  assert.match(authErrorMessage({ message: 'Email not confirmed' }), /six-digit code/i);
  assert.match(authErrorMessage({ message: 'User already registered' }), /already has an account/i);
  assert.match(authErrorMessage({ message: 'Password should be at least 10 characters' }), /at least 10 characters/i);
  assert.match(authErrorMessage({ message: 'Token has expired or is invalid' }), /not correct or has expired/i);
  assert.match(authErrorMessage({ status: 429, message: 'Too many requests' }), /too many attempts/i);
  assert.match(authErrorMessage({ message: 'Failed to fetch' }), /could not reach/i);
  assert.equal(authErrorMessage({ message: 'Something novel' }, 'Fallback'), 'Something novel');
  assert.equal(authErrorMessage({}, 'Fallback'), 'Fallback');
  assert.equal(emailLooksValid('learner@example.com'), true);
  assert.equal(emailLooksValid('learner@'), false);
  assert.equal(emailLooksValid('not an email'), false);
});
