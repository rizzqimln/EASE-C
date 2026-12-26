import test from 'node:test';
import assert from 'node:assert/strict';
import { claimRunnerRuns, releaseRunnerRuns, runsRemaining, getRunsUsed, todayUtc } from '../src/services/quota.js';
import { emptyProgress, normalizeProgress, getLessonProgress, recordLessonStep } from '../src/services/progress.js';
import { createMockSupabase, MEMBER, utcDay } from './helpers.js';

test('quota claims respect the cap and release clamps at zero', async () => {
  const db = createMockSupabase();
  const subject = 'guest:abc';
  assert.equal(await claimRunnerRuns(db.supabase, { subject, amount: 5, cap: 8 }), true);
  assert.equal(await claimRunnerRuns(db.supabase, { subject, amount: 3, cap: 8 }), true);
  assert.equal(await claimRunnerRuns(db.supabase, { subject, amount: 1, cap: 8 }), false);
  assert.equal(db.getUsage(subject), 8);

  await releaseRunnerRuns(db.supabase, { subject, amount: 2 });
  assert.equal(db.getUsage(subject), 6);
  await releaseRunnerRuns(db.supabase, { subject, amount: 99 });
  assert.equal(db.getUsage(subject), 0);
  assert.equal((await runsRemaining(db.supabase, subject, 8)).valueOf(), 8);

  assert.equal(await claimRunnerRuns(db.supabase, { subject: '', amount: 1, cap: 8 }), false);
  assert.equal(await claimRunnerRuns(db.supabase, { subject, amount: 0, cap: 8 }), false);
  assert.equal(await claimRunnerRuns(db.supabase, { subject, amount: 9, cap: 8 }), false);
  assert.equal(await claimRunnerRuns(db.supabase, { subject, amount: 1, cap: -1 }), false);
});

test('runsRemaining reads only today and clamps at zero', async () => {
  const now = new Date('2026-05-10T12:00:00.000Z');
  assert.equal(todayUtc(now), '2026-05-10');
  const db = createMockSupabase({
    usage: [
      { subject: 'user:a', day_utc: '2026-05-09', runs_used: 19 },
      { subject: 'user:a', day_utc: '2026-05-10', runs_used: 7 },
      { subject: 'user:a', day_utc: '2026-05-10', runs_used: 25 },
    ],
  });
  assert.equal(await getRunsUsed(db.supabase, 'user:a', now), 25);
  assert.equal(await runsRemaining(db.supabase, 'user:a', 20, now), 0);
  assert.equal(await runsRemaining(db.supabase, 'user:missing', 20, now), 20);
});

test('releaseRunnerRuns ignores non-positive or invalid amounts', async () => {
  const db = createMockSupabase();
  await releaseRunnerRuns(db.supabase, { subject: 'guest:abc', amount: 0 });
  await releaseRunnerRuns(db.supabase, { subject: 'guest:abc', amount: -2 });
  await releaseRunnerRuns(db.supabase, { subject: 'guest:abc', amount: 1.5 });
  assert.equal(db.rpcCalls.length, 0);
  await releaseRunnerRuns(db.supabase, { subject: 'guest:abc', amount: 2 });
  assert.deepEqual(db.rpcCalls[0], { name: 'release_runner_runs', args: { p_subject: 'guest:abc', p_amount: 2 } });
});

test('progress normalization and step recording match the SQL rules', async () => {
  const db = createMockSupabase();
  assert.deepEqual(emptyProgress(false), {
    predictPassed: false,
    codePassed: false,
    explainPassed: false,
    completed: false,
    completedAt: null,
    saved: false,
  });
  assert.deepEqual(normalizeProgress(null), {
    predictPassed: false,
    codePassed: false,
    explainPassed: false,
    completed: false,
    completedAt: null,
    saved: true,
  });

  let progress = await recordLessonStep(db.supabase, MEMBER.id, 'your-first-c-program', 'predict');
  assert.equal(progress.saved, true);
  assert.equal(progress.predictPassed, true);
  assert.equal(progress.completed, false);

  progress = await recordLessonStep(db.supabase, MEMBER.id, 'your-first-c-program', 'explain');
  assert.equal(progress.explainPassed, true);
  assert.equal(progress.completed, false);

  progress = await recordLessonStep(db.supabase, MEMBER.id, 'your-first-c-program', 'code');
  assert.equal(progress.codePassed, true);
  assert.equal(progress.completed, true);
  assert.ok(progress.completedAt);

  const reread = await getLessonProgress(db.supabase, MEMBER.id, 'your-first-c-program');
  assert.deepEqual(reread, progress);
  const untouched = await getLessonProgress(db.supabase, MEMBER.id, 'counting-with-for-loops');
  assert.equal(untouched.saved, true);
  assert.equal(untouched.completed, false);
  assert.equal(db.getUsage('nobody'), 0);
  assert.equal(utcDay(new Date('2026-05-10T23:59:59Z')), '2026-05-10');
});
