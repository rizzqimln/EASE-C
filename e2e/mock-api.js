import express from 'express';
import { createApp } from '../apps/api/src/app.js';
import { loadConfig } from '../apps/api/src/config.js';
import { RunnerError } from '../apps/api/src/services/runner.js';
import {
  MEMBER,
  UNVERIFIED,
  createMockAuth,
  createMockSupabase,
  createMockRunner,
} from '../apps/api/test/helpers.js';

const config = loadConfig({ GUEST_COOKIE_SECRET: 'e2e-guest-cookie-secret' });
const db = createMockSupabase();
const authUsers = {
  'e2e-member-token': MEMBER,
  'e2e-unverified-token': UNVERIFIED,
};
const authClient = createMockAuth(authUsers);
let runnerMode = 'normal';

function busyError() {
  return new RunnerError('RUNNER_BUSY', 'The code runner is busy right now. Try again in a moment.', { retryAfter: 8, refund: true });
}

function downError() {
  return new RunnerError('RUNNER_UNAVAILABLE', 'The code runner did not answer in time. Try again shortly.');
}

const runner = createMockRunner({
  runCode: async (payload) => {
    if (runnerMode === 'busy') throw busyError();
    if (runnerMode === 'down') throw downError();
    const stdout = payload.code.includes('MOCK_ECHO')
      ? `Echo: ${payload.code.match(/MOCK_ECHO[^\n]*/)?.[0] || ''}\n`
      : 'Hello, EASE-C!\nC is learnable in small steps.\n';
    return { kind: 'ok', stdout, stderr: '', exitCode: 0, truncated: false };
  },
  judgeTests: async (payload) => {
    if (runnerMode === 'busy') throw busyError();
    if (runnerMode === 'down') throw downError();
    if (payload.code.includes('MOCK_COMPILE')) {
      return {
        verdict: 'compilation_error',
        compileError: "main.c:2:1: error: expected ';' before 'return'",
        tests: payload.tests.map(() => ({ verdict: 'skipped', output: null, error: null, exitCode: null })),
      };
    }
    if (payload.code.includes('MOCK_WRONG')) {
      return {
        verdict: 'wrong_answer',
        compileError: null,
        tests: [{ verdict: 'wrong_answer', output: 'Hello, C!\n', error: '', exitCode: 0 }],
      };
    }
    return {
      verdict: 'accepted',
      compileError: null,
      tests: payload.tests.map((test) => ({
        verdict: 'accepted',
        output: test.expected_output,
        error: '',
        exitCode: 0,
      })),
    };
  },
});

const app = createApp({
  config,
  authClient,
  supabase: db.supabase,
  runner,
  logger: null,
});

function resetState() {
  db.progressRows.clear();
  db.usageRows.clear();
  db.rpcCalls.length = 0;
  db.released.length = 0;
  runnerMode = 'normal';
  config.caps = { guest: 20, member: 60 };
  for (const key of Object.keys(authUsers)) {
    if (!['e2e-member-token', 'e2e-unverified-token'].includes(key)) delete authUsers[key];
  }
}

function seedProgress(entries = []) {
  for (const entry of entries) {
    const userId = entry.user_id || MEMBER.id;
    const stamp = '2026-01-02T03:04:05.000Z';
    const steps = new Set(entry.steps || []);
    const completed = steps.has('predict') && steps.has('code') && steps.has('explain');
    db.progressRows.set(`${userId}:${entry.slug}`, {
      user_id: userId,
      lesson_slug: entry.slug,
      predict_passed_at: steps.has('predict') ? stamp : null,
      code_passed_at: steps.has('code') ? stamp : null,
      explain_passed_at: steps.has('explain') ? stamp : null,
      completed_at: completed ? stamp : null,
    });
  }
}

const outer = express();
outer.use(express.json({ limit: '1mb' }));

outer.post('/__reset', (_req, res) => {
  resetState();
  res.json({ ok: true });
});

outer.post('/__control', (req, res) => {
  const { runner: mode, guestCap, memberCap, seedProgress: entries, seedUsage } = req.body || {};
  if (typeof mode === 'string') runnerMode = mode;
  if (Number.isInteger(guestCap)) config.caps = { ...config.caps, guest: guestCap };
  if (Number.isInteger(memberCap)) config.caps = { ...config.caps, member: memberCap };
  if (Array.isArray(entries)) seedProgress(entries);
  if (Array.isArray(seedUsage)) {
    for (const row of seedUsage) db.setUsage(row.subject, row.day_utc, row.runs_used);
  }
  res.json({ ok: true, runnerMode, caps: config.caps });
});

outer.use(app);

const port = 3001;
outer.listen(port, '127.0.0.1', () => {
  console.log(`EASE-C mock API for E2E listening on http://127.0.0.1:${port}`);
});
