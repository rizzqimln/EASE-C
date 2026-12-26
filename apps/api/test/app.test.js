import test from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { createContentStore } from '../src/services/content.js';
import { RunnerError } from '../src/services/runner.js';
import {
  MEMBER,
  OTHER_MEMBER,
  UNVERIFIED,
  createMockAuth,
  createMockRunner,
  createMockSupabase,
  startTestServer,
  testConfig,
  utcDay,
} from './helpers.js';

const content = createContentStore(fileURLToPath(new URL('../content', import.meta.url)));
const FIRST = 'your-first-c-program';
const SECOND = content.orderedSlugs[1];
const THIRD = content.orderedSlugs[2];
const FIRST_TESTS = content.getPrivateLesson(FIRST).tests;

function authFixture() {
  return createMockAuth({
    'member-token': MEMBER,
    'other-token': OTHER_MEMBER,
    'unverified-token': UNVERIFIED,
  });
}

async function start(t, options = {}) {
  const db = options.db || createMockSupabase(options.dbOptions);
  const auth = options.auth || authFixture();
  const runner = options.runner || createMockRunner(options.handlers);
  const config = options.config || testConfig(options.env);
  if (options.guestCap != null) config.caps = { ...config.caps, guest: options.guestCap };
  const server = await startTestServer({ db, authClient: auth, runner, config, logger: options.logger ?? null });
  t.after(() => server.close());
  return { ...server, db, auth, runner, config };
}

test('API errors are JSON with code and message and never redirect', async (t) => {
  const { request } = await start(t);
  const missing = await request('/api/nope');
  assert.equal(missing.status, 404);
  assert.equal(missing.headers.get('location'), null);
  assert.equal(missing.data.error.code, 'NOT_FOUND');
  assert.equal(typeof missing.data.error.message, 'string');

  const malformed = await request(`/api/lessons/${FIRST}/run`, { method: 'POST', rawBody: '{"code":' });
  assert.equal(malformed.status, 400);
  assert.equal(malformed.headers.get('location'), null);
  assert.equal(malformed.data.error.code, 'VALIDATION_ERROR');
  assert.equal(malformed.text.includes('<!DOCTYPE'), false);
});

test('course outline reports guest and member access and progress', async (t) => {
  const guest = await start(t);
  const guestCourse = await guest.request('/api/course');
  assert.equal(guestCourse.status, 200);
  assert.equal(guestCourse.data.totalLessons, 15);
  assert.equal(guestCourse.data.firstLessonSlug, FIRST);
  assert.equal(guestCourse.data.nextLessonSlug, FIRST);
  assert.equal(guestCourse.data.completedCount, 0);
  const guestLessons = guestCourse.data.modules.flatMap((module) => module.lessons);
  assert.equal(guestLessons.length, 15);
  assert.equal(guestLessons[0].accessible, true);
  assert.equal(guestLessons[1].accessible, false);
  assert.equal(guestLessons[0].progress, null);
  assert.equal(guestLessons[0].completed, false);

  const memberDb = createMockSupabase({
    progress: [
      {
        user_id: MEMBER.id,
        lesson_slug: FIRST,
        predict_passed_at: '2026-01-01T00:00:00.000Z',
        code_passed_at: '2026-01-01T00:01:00.000Z',
        explain_passed_at: '2026-01-01T00:02:00.000Z',
        completed_at: '2026-01-01T00:02:00.000Z',
      },
      {
        user_id: MEMBER.id,
        lesson_slug: SECOND,
        predict_passed_at: '2026-01-02T00:00:00.000Z',
      },
      {
        user_id: OTHER_MEMBER.id,
        lesson_slug: THIRD,
        predict_passed_at: '2026-01-02T00:00:00.000Z',
        code_passed_at: '2026-01-02T00:01:00.000Z',
        explain_passed_at: '2026-01-02T00:02:00.000Z',
        completed_at: '2026-01-02T00:02:00.000Z',
      },
    ],
  });
  const member = await start(t, { db: memberDb });
  const memberCourse = await member.request('/api/course', { token: 'member-token' });
  assert.equal(memberCourse.status, 200);
  assert.equal(memberCourse.data.completedCount, 1);
  assert.equal(memberCourse.data.nextLessonSlug, SECOND);
  const memberLessons = memberCourse.data.modules.flatMap((module) => module.lessons);
  assert.equal(memberLessons[0].completed, true);
  assert.equal(memberLessons[0].accessible, true);
  assert.deepEqual(memberLessons[0].progress, {
    predictPassed: true,
    codePassed: true,
    explainPassed: true,
    completed: true,
    completedAt: '2026-01-01T00:02:00.000Z',
    saved: true,
  });
  assert.equal(memberLessons[1].completed, false);
  assert.equal(memberLessons[1].progress.predictPassed, true);
  assert.equal(memberLessons[1].progress.completed, false);
  assert.equal(memberLessons[2].completed, false);
  assert.equal(memberLessons[2].progress.predictPassed, false);
  assert.equal(memberCourse.text.includes(OTHER_MEMBER.id), false);

  const invalid = await member.request('/api/course', { token: 'bad-token' });
  assert.equal(invalid.status, 401);
  assert.equal(invalid.data.error.code, 'AUTH_REQUIRED');
  const unverified = await member.request('/api/course', { token: 'unverified-token' });
  assert.equal(unverified.status, 403);
  assert.equal(unverified.data.error.code, 'EMAIL_NOT_VERIFIED');
});

test('lesson detail returns public content and sample tests only', async (t) => {
  const { request } = await start(t);
  const first = await request(`/api/lessons/${FIRST}`);
  assert.equal(first.status, 200);
  assert.equal(first.data.lesson.slug, FIRST);
  assert.equal(first.data.lesson.review, null);
  assert.equal(first.data.sampleTests.length, FIRST_TESTS.filter((item) => !item.hidden).length);
  assert.deepEqual(Object.keys(first.data.sampleTests[0]).sort(), ['expectedOutput', 'index', 'input']);
  assert.deepEqual(first.data.progress, {
    predictPassed: false,
    codePassed: false,
    explainPassed: false,
    completed: false,
    completedAt: null,
    saved: false,
  });
  assert.deepEqual(first.data.position, { number: 1, total: 15 });
  assert.equal(first.data.module.title, 'Getting a C program to run');
  assert.equal(first.data.nextLesson.slug, SECOND);
  const publicKeys = [];
  const collectKeys = (value) => {
    if (Array.isArray(value)) value.forEach(collectKeys);
    else if (value && typeof value === 'object') {
      for (const [key, child] of Object.entries(value)) {
        publicKeys.push(key);
        collectKeys(child);
      }
    }
  };
  collectKeys(first.data.lesson);
  for (const privateKey of ['tests', 'answers', 'referenceSolution', 'expectedOutput', 'hidden', 'feedback']) {
    assert.equal(publicKeys.includes(privateKey), false, `lesson leaks ${privateKey}`);
  }
  assert.equal(first.text.includes('referenceSolution'), false);
  assert.equal(first.text.includes('"tests"'), false);

  const blocked = await request(`/api/lessons/${SECOND}`);
  assert.equal(blocked.status, 401);
  assert.equal(blocked.data.error.code, 'AUTH_REQUIRED');
  const unknown = await request('/api/lessons/not-a-real-lesson');
  assert.equal(unknown.status, 404);
  assert.equal(unknown.data.error.code, 'NOT_FOUND');

  const member = await start(t);
  const second = await member.request(`/api/lessons/${SECOND}`, { token: 'member-token' });
  assert.equal(second.status, 200);
  assert.equal(second.data.lesson.review.source.slug, FIRST);
  assert.equal(second.data.sampleTests.length, content.getPrivateLesson(SECOND).tests.filter((item) => !item.hidden).length);
  assert.equal(second.data.progress.saved, true);
  assert.equal(second.data.progress.predictPassed, false);
  assert.equal(second.text.includes('referenceSolution'), false);
});

test('step checks validate options and save member progress only', async (t) => {
  const guestDb = createMockSupabase();
  const guest = await start(t, { db: guestDb });
  const correct = content.getPrivateLesson(FIRST).answers.predict.correct;
  const passed = await guest.request(`/api/lessons/${FIRST}/steps/predict`, {
    method: 'POST',
    body: { answer: correct },
  });
  assert.equal(passed.status, 200);
  assert.equal(passed.data.passed, true);
  assert.equal(typeof passed.data.feedback, 'string');
  assert.equal(passed.data.progress.saved, false);
  assert.equal(passed.data.progress.predictPassed, false);
  assert.equal(guestDb.rpcCalls.length, 0);

  const wrong = await guest.request(`/api/lessons/${FIRST}/steps/predict`, {
    method: 'POST',
    body: { answer: content.getLesson(FIRST).predict.options.find((option) => option.id !== correct).id },
  });
  assert.equal(wrong.status, 200);
  assert.equal(wrong.data.passed, false);
  assert.equal(wrong.data.progress.saved, false);

  for (const body of [{ answer: 'not-an-option' }, {}, { answer: '' }]) {
    const bad = await guest.request(`/api/lessons/${FIRST}/steps/predict`, { method: 'POST', body });
    assert.equal(bad.status, 400);
    assert.equal(bad.data.error.code, 'VALIDATION_ERROR');
  }
  const noReview = await guest.request(`/api/lessons/${FIRST}/steps/review`, {
    method: 'POST',
    body: { answer: 'anything' },
  });
  assert.equal(noReview.status, 400);
  const badStep = await guest.request(`/api/lessons/${FIRST}/steps/apply`, {
    method: 'POST',
    body: { answer: 'anything' },
  });
  assert.equal(badStep.status, 400);
  const protectedStep = await guest.request(`/api/lessons/${SECOND}/steps/predict`, {
    method: 'POST',
    body: { answer: content.getPrivateLesson(SECOND).answers.predict.correct },
  });
  assert.equal(protectedStep.status, 401);
  assert.equal(protectedStep.data.error.code, 'AUTH_REQUIRED');

  // Seed code pass so passing predict and explain through the step endpoint completes the lesson.
  const memberDb = createMockSupabase({
    progress: [{ user_id: MEMBER.id, lesson_slug: FIRST, code_passed_at: '2026-01-01T00:00:00.000Z' }],
  });
  const member = await start(t, { db: memberDb });
  const predict = await member.request(`/api/lessons/${FIRST}/steps/predict`, {
    method: 'POST',
    token: 'member-token',
    body: { answer: correct, userId: OTHER_MEMBER.id },
  });
  assert.equal(predict.status, 200);
  assert.equal(predict.data.passed, true);
  assert.equal(predict.data.progress.predictPassed, true);
  assert.equal(predict.data.progress.codePassed, true);
  assert.equal(predict.data.progress.explainPassed, false);
  assert.equal(predict.data.progress.completed, false);
  assert.equal(predict.data.progress.saved, true);
  assert.deepEqual(memberDb.rpcCalls[0], {
    name: 'record_lesson_step',
    args: { p_user_id: MEMBER.id, p_lesson_slug: FIRST, p_step: 'predict' },
  });

  const explainAnswer = content.getPrivateLesson(FIRST).answers.explain.correct;
  const explain = await member.request(`/api/lessons/${FIRST}/steps/explain`, {
    method: 'POST',
    token: 'member-token',
    body: { answer: explainAnswer },
  });
  assert.equal(explain.status, 200);
  assert.equal(explain.data.progress.explainPassed, true);
  assert.equal(explain.data.progress.completed, true);
  assert.ok(explain.data.progress.completedAt);

  const callsBeforeWrong = memberDb.rpcCalls.length;
  const wrongMember = await member.request(`/api/lessons/${FIRST}/steps/explain`, {
    method: 'POST',
    token: 'member-token',
    body: { answer: content.getLesson(FIRST).explain.options.find((option) => option.id !== explainAnswer).id },
  });
  assert.equal(wrongMember.status, 200);
  assert.equal(wrongMember.data.passed, false);
  assert.equal(wrongMember.data.progress.completed, true);
  assert.equal(memberDb.rpcCalls.length, callsBeforeWrong);

  const reviewAnswer = content.getPrivateLesson(SECOND).answers.review.correct;
  const callsBeforeReview = memberDb.rpcCalls.length;
  const review = await member.request(`/api/lessons/${SECOND}/steps/review`, {
    method: 'POST',
    token: 'member-token',
    body: { answer: reviewAnswer },
  });
  assert.equal(review.status, 200);
  assert.equal(review.data.passed, true);
  assert.equal(review.data.progress.saved, true);
  assert.equal(memberDb.rpcCalls.length, callsBeforeReview);

  const badToken = await member.request(`/api/lessons/${FIRST}/steps/predict`, {
    method: 'POST',
    token: 'invalid-token',
    body: { answer: correct },
  });
  assert.equal(badToken.status, 401);
  const unverified = await member.request(`/api/lessons/${FIRST}/steps/predict`, {
    method: 'POST',
    token: 'unverified-token',
    body: { answer: correct },
  });
  assert.equal(unverified.status, 403);
  assert.equal(unverified.data.error.code, 'EMAIL_NOT_VERIFIED');
});

test('run reserves one run per call, sets a guest cookie, and enforces daily caps', async (t) => {
  const guestDb = createMockSupabase();
  const runner = createMockRunner({
    runCode: ({ input }) => ({ kind: 'ok', stdout: `echo:${input}`, stderr: '', exitCode: 0, truncated: false }),
  });
  const guest = await start(t, { db: guestDb, runner, guestCap: 2 });

  const first = await guest.request(`/api/lessons/${FIRST}/run`, {
    method: 'POST',
    body: { code: 'int main(void){return 0;}', input: 'hi\n' },
  });
  assert.equal(first.status, 200);
  assert.equal(first.data.kind, 'ok');
  assert.equal(first.data.stdout, 'echo:hi\n');
  assert.equal(first.data.runsRemaining, 1);
  assert.deepEqual(runner.calls.runCode[0], { code: 'int main(void){return 0;}', input: 'hi\n' });
  const setCookie = first.headers.get('set-cookie');
  assert.match(setCookie, /^easec_guest=[a-f0-9]{32}\.[A-Za-z0-9_-]+;/);
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Lax/i);
  assert.match(setCookie, /Path=\//);
  const cookie = setCookie.split(';')[0];

  const second = await guest.request(`/api/lessons/${FIRST}/run`, {
    method: 'POST',
    cookie,
    body: { code: 'int main(void){return 0;}', input: '' },
  });
  assert.equal(second.status, 200);
  assert.equal(second.data.runsRemaining, 0);
  assert.equal(guestDb.getUsage(`guest:${cookie.slice('easec_guest='.length).split('.')[0]}`), 2);

  const third = await guest.request(`/api/lessons/${FIRST}/run`, {
    method: 'POST',
    cookie,
    body: { code: 'int main(void){return 0;}', input: '' },
  });
  assert.equal(third.status, 429);
  assert.equal(third.data.error.code, 'DAILY_RUN_LIMIT');
  assert.match(third.data.error.message, /Create a free account/i);
  assert.match(third.data.error.message, /no payment details/i);
  assert.equal(new Date(third.data.error.resetAt).getUTCHours(), 0);
  assert.ok(new Date(third.data.error.resetAt).getTime() > Date.now());
  assert.equal(runner.calls.runCode.length, 2);

  const protectedRun = await guest.request(`/api/lessons/${SECOND}/run`, {
    method: 'POST',
    body: { code: 'int main(void){return 0;}' },
  });
  assert.equal(protectedRun.status, 401);
  assert.equal(protectedRun.data.error.code, 'AUTH_REQUIRED');
  assert.equal(runner.calls.runCode.length, 2);
});

test('member runs, validation limits, and runner failure refunds', async (t) => {
  const db = createMockSupabase();
  let mode = 'busy';
  const runner = createMockRunner({
    runCode: () => {
      if (mode === 'busy') throw new RunnerError('RUNNER_BUSY', 'The code runner is busy.', { retryAfter: 12, refund: true });
      if (mode === 'monthly') throw new RunnerError('RUNNER_MONTHLY_LIMIT', 'Monthly allowance used.', { refund: true });
      throw new RunnerError('RUNNER_UNAVAILABLE', 'The code runner is unavailable.');
    },
  });
  const member = await start(t, { db, runner });

  const busy = await member.request(`/api/lessons/${FIRST}/run`, {
    method: 'POST',
    token: 'member-token',
    body: { code: 'int main(void){return 0;}' },
  });
  assert.equal(busy.status, 503);
  assert.equal(busy.data.error.code, 'RUNNER_BUSY');
  assert.equal(busy.data.error.retryAfter, 12);
  assert.equal(busy.headers.get('retry-after'), '12');
  assert.equal(db.getUsage(`user:${MEMBER.id}`), 0);

  mode = 'monthly';
  const monthly = await member.request(`/api/lessons/${FIRST}/run`, {
    method: 'POST',
    token: 'member-token',
    body: { code: 'int main(void){return 0;}' },
  });
  assert.equal(monthly.status, 503);
  assert.equal(monthly.data.error.code, 'RUNNER_MONTHLY_LIMIT');
  assert.equal(db.getUsage(`user:${MEMBER.id}`), 0);

  mode = 'down';
  const down = await member.request(`/api/lessons/${FIRST}/run`, {
    method: 'POST',
    token: 'member-token',
    body: { code: 'int main(void){return 0;}' },
  });
  assert.equal(down.status, 503);
  assert.equal(down.data.error.code, 'RUNNER_UNAVAILABLE');
  assert.equal(db.getUsage(`user:${MEMBER.id}`), 1);

  const callsBefore = runner.calls.runCode.length;
  for (const body of [{}, { code: 123 }, { code: 'x'.repeat(64 * 1024 + 1) }, { code: 'ok', input: 5 }, { code: 'ok', input: 'x'.repeat(1025) }]) {
    const bad = await member.request(`/api/lessons/${FIRST}/run`, { method: 'POST', token: 'member-token', body });
    assert.equal(bad.status, 400);
    assert.equal(bad.data.error.code, 'VALIDATION_ERROR');
  }
  assert.equal(runner.calls.runCode.length, callsBefore);

  const unknown = await member.request('/api/lessons/nope/run', {
    method: 'POST',
    token: 'member-token',
    body: { code: 'ok' },
  });
  assert.equal(unknown.status, 404);

  const cappedDb = createMockSupabase();
  cappedDb.setUsage(`user:${MEMBER.id}`, utcDay(), 60);
  const capped = await start(t, { db: cappedDb, runner: createMockRunner() });
  const cappedRes = await capped.request(`/api/lessons/${FIRST}/run`, {
    method: 'POST',
    token: 'member-token',
    body: { code: 'ok' },
  });
  assert.equal(cappedRes.status, 429);
  assert.equal(cappedRes.data.error.code, 'DAILY_RUN_LIMIT');
  assert.match(cappedRes.data.error.message, /60 runs/i);
  assert.equal(/Create a free account/i.test(cappedRes.data.error.message), false);
  assert.equal(capped.runner.calls.runCode.length, 0);
});

test('member run reports remaining runs and charges the member subject', async (t) => {
  const db = createMockSupabase();
  const member = await start(t, { db });
  const res = await member.request(`/api/lessons/${FIRST}/run`, {
    method: 'POST',
    token: 'member-token',
    body: { code: 'int main(void){return 0;}', input: 'x' },
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.runsRemaining, 59);
  assert.equal(db.getUsage(`user:${MEMBER.id}`), 1);
  assert.equal(db.getUsage(`guest:${MEMBER.id}`), 0);
});

test('check judges tests, saves code pass, and hides unseen test details', async (t) => {
  const db = createMockSupabase({
    progress: [
      {
        user_id: MEMBER.id,
        lesson_slug: FIRST,
        predict_passed_at: '2026-01-01T00:00:00.000Z',
        explain_passed_at: '2026-01-01T00:02:00.000Z',
      },
    ],
  });
  const runner = createMockRunner();
  const member = await start(t, { db, runner });
  const code = content.getPrivateLesson(FIRST).referenceSolution;
  const res = await member.request(`/api/lessons/${FIRST}/check`, {
    method: 'POST',
    token: 'member-token',
    body: { code },
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.passed, true);
  assert.equal(res.data.failureKind, null);
  assert.equal(res.data.compilerMessage, null);
  assert.equal(res.data.tip, null);
  assert.equal(res.data.runsRemaining, 58);
  assert.equal(res.data.tests.length, 2);
  const [sample, hidden] = res.data.tests;
  assert.deepEqual(sample, {
    index: 0,
    hidden: false,
    verdict: 'accepted',
    input: FIRST_TESTS[0].input,
    expectedOutput: FIRST_TESTS[0].expectedOutput,
    actualOutput: 'ok\n',
    stderr: '',
    passed: true,
  });
  assert.deepEqual(hidden, { index: 1, hidden: true, verdict: 'accepted', passed: true });
  assert.equal(Object.hasOwn(hidden, 'input'), false);
  assert.equal(Object.hasOwn(hidden, 'expectedOutput'), false);
  assert.equal(Object.hasOwn(hidden, 'actualOutput'), false);
  assert.equal(res.data.progress.codePassed, true);
  assert.equal(res.data.progress.completed, true);
  assert.ok(res.data.progress.completedAt);
  assert.equal(db.getUsage(`user:${MEMBER.id}`), 2);

  assert.equal(runner.calls.judgeTests.length, 1);
  assert.equal(runner.calls.judgeTests[0].code, code);
  assert.equal(runner.calls.judgeTests[0].tests.length, FIRST_TESTS.length);
  assert.equal(runner.calls.judgeTests[0].tests[1].hidden, true);
  assert.deepEqual(runner.calls.judgeTests[0].tests, FIRST_TESTS);

  const protectedCheck = await member.request(`/api/lessons/${SECOND}/check`, {
    method: 'POST',
    body: { code: 'int main(void){return 0;}' },
  });
  assert.equal(protectedCheck.status, 401);
  assert.equal(protectedCheck.data.error.code, 'AUTH_REQUIRED');
});

test('guest check is allowed for lesson 1 only and does not save progress', async (t) => {
  const db = createMockSupabase();
  const runner = createMockRunner();
  const guest = await start(t, { db, runner });
  const res = await guest.request(`/api/lessons/${FIRST}/check`, {
    method: 'POST',
    body: { code: content.getPrivateLesson(FIRST).referenceSolution },
  });
  assert.equal(res.status, 200);
  assert.equal(res.data.passed, true);
  assert.equal(res.data.progress.saved, false);
  assert.equal(res.data.progress.codePassed, false);
  assert.equal(res.data.runsRemaining, 18);
  assert.equal(db.getUsage(`user:${MEMBER.id}`), 0);
  assert.equal(db.rpcCalls.some((call) => call.name === 'record_lesson_step'), false);

  for (const body of [{}, { code: 'x'.repeat(64 * 1024 + 1) }]) {
    const bad = await guest.request(`/api/lessons/${FIRST}/check`, { method: 'POST', body });
    assert.equal(bad.status, 400);
    assert.equal(bad.data.error.code, 'VALIDATION_ERROR');
  }
  assert.equal(runner.calls.judgeTests.length, 1);
});

test('check reports compile errors, wrong output, verdicts, and releases unrun tests', async (t) => {
  const db = createMockSupabase();
  let nextResult = null;
  const runner = createMockRunner({
    judgeTests: (payload) => nextResult(payload),
  });
  const member = await start(t, { db, runner });
  const check = (code = 'int main(void){return 0;}') => member.request(`/api/lessons/${FIRST}/check`, { method: 'POST', token: 'member-token', body: { code } });

  nextResult = () => ({
    verdict: 'compilation_error',
    compileError: "main.c:2:1: error: expected ';' before 'return'",
    tests: [
      { verdict: 'skipped', output: '', error: '', exitCode: null },
      { verdict: 'skipped', output: '', error: '', exitCode: null },
    ],
  });
  const compile = await check();
  assert.equal(compile.status, 200);
  assert.equal(compile.data.passed, false);
  assert.equal(compile.data.failureKind, 'compile_error');
  assert.equal(compile.data.compilerMessage, "main.c:2:1: error: expected ';' before 'return'");
  assert.match(compile.data.tip, /semicolon/i);
  assert.deepEqual(compile.data.tests, []);
  assert.equal(compile.data.runsRemaining, 60);
  assert.equal([...db.usageRows.values()].reduce((sum, row) => sum + row.runs_used, 0), 0);

  nextResult = () => ({
    verdict: 'wrong_answer',
    compileError: null,
    tests: [
      { verdict: 'wrong_answer', output: 'Hello, C!\n', error: '', exitCode: 0 },
      { verdict: 'wrong_answer', output: 'secret hidden output', error: 'hidden error', exitCode: 1 },
    ],
  });
  const wrong = await check();
  assert.equal(wrong.status, 200);
  assert.equal(wrong.data.passed, false);
  assert.equal(wrong.data.failureKind, 'wrong_output');
  assert.equal(wrong.data.tip, null);
  assert.equal(wrong.data.tests.length, 2);
  assert.deepEqual(wrong.data.tests[0], {
    index: 0,
    hidden: false,
    input: FIRST_TESTS[0].input,
    expectedOutput: FIRST_TESTS[0].expectedOutput,
    actualOutput: 'Hello, C!\n',
    stderr: '',
    verdict: 'wrong_answer',
    passed: false,
  });
  assert.deepEqual(wrong.data.tests[1], {
    index: 1,
    hidden: true,
    verdict: 'wrong_answer',
    passed: false,
  });
  assert.equal(wrong.text.includes('secret hidden output'), false);
  assert.equal(wrong.text.includes('hidden error'), false);

  // stop_on_failure may omit later tests entirely: only the first test is charged.
  nextResult = () => ({
    verdict: 'wrong_answer',
    compileError: null,
    tests: [{ verdict: 'wrong_answer', output: 'first failure', error: '', exitCode: 0 }],
  });
  const omitted = await check();
  assert.equal(omitted.status, 200);
  assert.equal(omitted.data.tests.length, 1);
  assert.equal(omitted.data.passed, false);

  // Explicit skipped verdicts are also uncharged and omitted from the response.
  nextResult = () => ({
    verdict: 'wrong_answer',
    compileError: null,
    tests: [
      { verdict: 'wrong_answer', output: 'first failure', error: '', exitCode: 0 },
      { verdict: 'skipped', output: '', error: '', exitCode: null },
    ],
  });
  const skipped = await check();
  assert.equal(skipped.status, 200);
  assert.equal(skipped.data.tests.length, 1);
  assert.equal(skipped.data.tests.some((item) => item.verdict === 'skipped'), false);
  assert.equal(skipped.data.passed, false);

  // 2 charged for wrong + 1 for omitted + 1 for skipped = 4 used out of 60.
  assert.equal(db.getUsage(`user:${MEMBER.id}`), 4);

  nextResult = ({ tests }) => ({
    verdict: 'compilation_error',
    compileError: 'compile failed',
    tests: tests.map(() => ({ verdict: 'skipped' })),
  });
  const verdicts = [
    ['wrong_answer', 'wrong_output'],
    ['runtime_error', 'runtime_error'],
    ['time_limit_exceeded', 'timeout'],
    ['memory_limit_exceeded', 'memory_limit'],
    ['output_limit_exceeded', 'output_limit'],
  ];
  for (const [verdict, expected] of verdicts) {
    nextResult = ({ tests }) => ({
      verdict,
      compileError: null,
      tests: tests.map(() => ({ verdict: 'skipped' })),
    });
    const mapped = await check();
    assert.equal(mapped.status, 200);
    assert.equal(mapped.data.passed, false);
    assert.equal(mapped.data.failureKind, expected, `verdict ${verdict}`);
  }
});

test('check keeps member completion accurate when a check fails and refunds runner failures', async (t) => {
  const db = createMockSupabase({
    progress: [
      {
        user_id: MEMBER.id,
        lesson_slug: FIRST,
        predict_passed_at: '2026-01-01T00:00:00.000Z',
        explain_passed_at: '2026-01-01T00:02:00.000Z',
      },
    ],
  });
  let mode = 'fail';
  const runner = createMockRunner({
    judgeTests: ({ tests }) => {
      if (mode === 'busy') throw new RunnerError('RUNNER_BUSY', 'busy', { retryAfter: 4, refund: true });
      if (mode === 'down') throw new RunnerError('RUNNER_UNAVAILABLE', 'down');
      if (mode === 'malformed') return { verdict: 'accepted', compileError: null, tests: [{ verdict: 'accepted' }, { verdict: 'accepted' }, { verdict: 'accepted' }] };
      if (mode === 'retryable') return { verdict: 'accepted', compileError: null, tests: tests.map(() => ({ verdict: 'accepted' })).map((item, index) => (index === 0 ? { ...item, verdict: 'internal_error' } : item)) };
      return {
        verdict: 'wrong_answer',
        compileError: null,
        tests: [
          { verdict: 'wrong_answer', output: 'nope', error: '', exitCode: 0 },
          { verdict: 'wrong_answer', output: 'nope', error: '', exitCode: 0 },
        ],
      };
    },
  });
  const member = await start(t, { db, runner });
  const body = { code: 'int main(void){return 0;}' };
  const call = () => member.request(`/api/lessons/${FIRST}/check`, { method: 'POST', token: 'member-token', body });

  const failed = await call();
  assert.equal(failed.status, 200);
  assert.equal(failed.data.passed, false);
  assert.equal(failed.data.progress.codePassed, false);
  assert.equal(failed.data.progress.completed, false);
  assert.equal(failed.data.progress.predictPassed, true);
  assert.equal(failed.data.progress.explainPassed, true);
  assert.equal(db.getUsage(`user:${MEMBER.id}`), 2);
  assert.equal(db.rpcCalls.filter((call) => call.name === 'record_lesson_step').length, 0);

  mode = 'busy';
  const busy = await call();
  assert.equal(busy.status, 503);
  assert.equal(busy.data.error.code, 'RUNNER_BUSY');
  assert.equal(busy.data.error.retryAfter, 4);
  assert.equal(db.getUsage(`user:${MEMBER.id}`), 2);

  mode = 'malformed';
  const malformed = await call();
  assert.equal(malformed.status, 503);
  assert.equal(malformed.data.error.code, 'RUNNER_UNAVAILABLE');
  assert.equal(db.getUsage(`user:${MEMBER.id}`), 4);

  mode = 'retryable';
  const retryable = await call();
  assert.equal(retryable.status, 503);
  assert.equal(retryable.data.error.code, 'RUNNER_UNAVAILABLE');
  assert.equal(db.getUsage(`user:${MEMBER.id}`), 6);

  mode = 'down';
  const down = await call();
  assert.equal(down.status, 503);
  assert.equal(down.data.error.code, 'RUNNER_UNAVAILABLE');
  assert.equal(db.getUsage(`user:${MEMBER.id}`), 8);
});

test('usage endpoint requires a configured bearer token and totals runs', async (t) => {
  const hidden = await start(t);
  const notFound = await hidden.request('/api/usage/', { headers: { Authorization: 'Bearer anything' } });
  assert.equal(notFound.status, 404);
  assert.equal(notFound.data.error.code, 'NOT_FOUND');

  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const monthStart = `${now.toISOString().slice(0, 7)}-01`;
  const rows = [
    { subject: 'guest:a', day_utc: today, runs_used: 3 },
    { subject: 'user:b', day_utc: today, runs_used: 2 },
  ];
  if (today !== monthStart) rows.push({ subject: 'guest:a', day_utc: monthStart, runs_used: 4 });
  const previousMonthDate = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 15));
  rows.push({ subject: 'guest:c', day_utc: previousMonthDate.toISOString().slice(0, 10), runs_used: 50 });
  const db = createMockSupabase({ usage: rows });
  const usageServer = await start(t, { db, env: { USAGE_TOKEN: 'usage-secret' } });

  const missing = await usageServer.request('/api/usage/');
  assert.equal(missing.status, 401);
  assert.equal(missing.data.error.code, 'AUTH_REQUIRED');
  const wrong = await usageServer.request('/api/usage/', { headers: { Authorization: 'Bearer wrong-secret' } });
  assert.equal(wrong.status, 401);
  const ok = await usageServer.request('/api/usage/', { headers: { Authorization: 'Bearer usage-secret' } });
  assert.equal(ok.status, 200);
  assert.equal(ok.data.today, today);
  assert.equal(ok.data.monthStart, monthStart);
  assert.equal(ok.data.runsToday, 5);
  assert.equal(ok.data.runsThisMonth, today !== monthStart ? 9 : 5);
  assert.equal(ok.data.subjectsToday, 2);
  assert.equal(ok.text.includes('usage-secret'), false);
});

test('request logs include safe metadata only and no code or tokens', async (t) => {
  const logs = [];
  const logger = { info: (entry) => logs.push(entry), error: (entry) => logs.push(entry), log: () => {}, warn: (...args) => logs.push(args) };
  const runner = createMockRunner();
  const member = await start(t, { logger, runner });
  const secretCode = 'int main(void){/* NEVER_LOG_THIS_CODE */ return 0;}';
  const res = await member.request(`/api/lessons/${FIRST}/run`, {
    method: 'POST',
    token: 'member-token',
    body: { code: secretCode, input: 'NEVER_LOG_THIS_INPUT' },
  });
  assert.equal(res.status, 200);
  assert.ok(res.headers.get('x-request-id'));
  const serialized = JSON.stringify(logs);
  assert.equal(serialized.includes('NEVER_LOG_THIS_CODE'), false);
  assert.equal(serialized.includes('NEVER_LOG_THIS_INPUT'), false);
  assert.equal(serialized.includes('member-token'), false);
  assert.equal(logs.length, 1);
  assert.equal(logs[0].method, 'POST');
  assert.equal(logs[0].path, `/api/lessons/${FIRST}/run`);
  assert.equal(logs[0].status, 200);
  assert.equal(typeof logs[0].latencyMs, 'number');
  assert.equal(typeof logs[0].requestId, 'string');
  assert.equal(res.headers.get('x-request-id'), logs[0].requestId);
});
