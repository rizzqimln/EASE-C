import crypto from 'node:crypto';
import express from 'express';
import { loadConfig } from './config.js';
import { ApiError, errorBody, nextUtcMidnightIso } from './errors.js';
import { createAuthResolver } from './middleware/auth.js';
import { loadContentStore } from './services/content.js';
import { createAuthClient, createServiceClient } from './services/supabase.js';
import { claimRunnerRuns, releaseRunnerRuns, runsRemaining } from './services/quota.js';
import { emptyProgress, getAllProgress, getLessonProgress, recordLessonStep } from './services/progress.js';
import { runCode, judgeTests } from './services/runner.js';
import { getGuestId } from './services/guest.js';
import { tipFor } from './services/tips.js';

const RETRYABLE_VERDICTS = new Set(['internal_error', 'checker_error', 'problem_error', 'incomplete']);
const VALID_CONCEPTS = new Set(['predict', 'explain', 'review']);

function pickPublicLesson(lesson) {
  const { slug, title, summary, estimatedMinutes, idea, predict, apply, explain, review } = lesson;
  return { slug, title, summary, estimatedMinutes, idea, predict, apply, explain, review };
}

function failureKind(verdict) {
  switch (verdict) {
    case 'compilation_error':
      return 'compile_error';
    case 'time_limit_exceeded':
      return 'timeout';
    case 'memory_limit_exceeded':
      return 'memory_limit';
    case 'output_limit_exceeded':
      return 'output_limit';
    case 'wrong_answer':
      return 'wrong_output';
    case 'runtime_error':
      return 'runtime_error';
    default:
      return null;
  }
}

function dailyLimitMessage(auth, cap) {
  if (auth.role === 'guest') {
    return `You have used today's ${cap} guest runs. Create a free account to save your progress and keep learning. Accounts are free and need no payment details. Runs reset at 00:00 UTC.`;
  }
  return `You have used today's ${cap} runs. Your saved progress is safe. Runs reset at 00:00 UTC.`;
}

function runnerErrorToApi(err) {
  if (err.code === 'RUNNER_BUSY') {
    return new ApiError(503, 'RUNNER_BUSY', 'The code runner is busy right now. Try again in a moment. Your saved progress is safe.', {
      retryAfter: err.retryAfter,
    });
  }
  if (err.code === 'RUNNER_MONTHLY_LIMIT') {
    return new ApiError(503, 'RUNNER_MONTHLY_LIMIT', 'The shared code runner allowance for this month is used up. Your saved progress is safe. Try again after the monthly reset.');
  }
  return new ApiError(503, 'RUNNER_UNAVAILABLE', 'The code runner is not available right now. Try again shortly. Your saved progress is safe.');
}

function byteLength(value) {
  return Buffer.byteLength(value, 'utf8');
}

export function createApp(options = {}) {
  const config = options.config || loadConfig();
  const content = options.content || loadContentStore(config);
  const authClient = Object.hasOwn(options, 'authClient') ? options.authClient : createAuthClient(config);
  const supabase = Object.hasOwn(options, 'supabase') ? options.supabase : createServiceClient(config);
  const runner = options.runner || {
    runCode: (payload) => runCode({ ...payload, config }),
    judgeTests: (payload) => judgeTests({ ...payload, config }),
  };
  const logger = options.logger === undefined ? console : options.logger;
  const firstLessonSlug = content.orderedSlugs[0];
  const resolveAuth = createAuthResolver({ authClient });

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '160kb' }));

  if (logger) {
    app.use((req, res, next) => {
      const requestId = crypto.randomUUID();
      const startedAt = Date.now();
      res.setHeader('X-Request-Id', requestId);
      res.on('finish', () => {
        const log = { requestId, method: req.method, path: req.originalUrl.split('?')[0], status: res.statusCode, latencyMs: Date.now() - startedAt };
        logger.info?.(log);
      });
      next();
    });
  }

  app.get('/api/usage/', async (req, res) => {
    if (!config.usageToken) throw new ApiError(404, 'NOT_FOUND', 'Not found.');
    const header = req.get('authorization') || '';
    const expected = `Bearer ${config.usageToken}`;
    const a = Buffer.from(header);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      throw new ApiError(401, 'AUTH_REQUIRED', 'A valid usage token is required.');
    }
    if (!supabase) throw new ApiError(503, 'RUNNER_UNAVAILABLE', 'Usage tracking is not configured.');
    const now = new Date();
    const monthStart = `${now.toISOString().slice(0, 7)}-01`;
    const today = now.toISOString().slice(0, 10);
    const { data, error } = await supabase.from('runner_usage').select('subject,day_utc,runs_used').gte('day_utc', monthStart);
    if (error) throw error;
    const rows = data || [];
    res.json({
      today,
      monthStart,
      runsToday: rows.filter((row) => row.day_utc === today).reduce((sum, row) => sum + row.runs_used, 0),
      runsThisMonth: rows.reduce((sum, row) => sum + row.runs_used, 0),
      subjectsToday: rows.filter((row) => row.day_utc === today).length,
    });
  });

  app.use('/api', resolveAuth);

  function assertLessonAccess(auth, slug) {
    if (!content.hasLesson(slug)) throw new ApiError(404, 'NOT_FOUND', 'Lesson not found.');
    if (auth.role === 'guest' && slug !== firstLessonSlug) {
      throw new ApiError(401, 'AUTH_REQUIRED', 'Create a free account to save your progress and keep learning. Accounts are free and need no payment details.');
    }
  }

  function requireRunnerDb() {
    if (!supabase) {
      throw new ApiError(503, 'RUNNER_UNAVAILABLE', 'The code runner is not available right now. Try again shortly.');
    }
  }

  function subjectAndCap(req, res) {
    if (req.auth.role === 'member') return { subject: `user:${req.auth.id}`, cap: config.caps.member };
    let guestId;
    try {
      guestId = getGuestId(req, res, config);
    } catch {
      throw new ApiError(503, 'RUNNER_UNAVAILABLE', 'The code runner is not available right now. Try again shortly.');
    }
    return { subject: `guest:${guestId}`, cap: config.caps.guest };
  }

  async function claimOrLimit(subject, cap, amount) {
    let claimed;
    try {
      claimed = await claimRunnerRuns(supabase, { subject, amount, cap });
    } catch {
      throw new ApiError(500, 'INTERNAL_ERROR', 'Something went wrong on our side. Try again.');
    }
    if (!claimed) {
      throw new ApiError(429, 'DAILY_RUN_LIMIT', dailyLimitMessage({ role: subject.startsWith('user:') ? 'member' : 'guest' }, cap), {
        resetAt: nextUtcMidnightIso(),
      });
    }
  }

  async function safeRelease(subject, amount) {
    try {
      await releaseRunnerRuns(supabase, { subject, amount });
    } catch {
      // The reservation stays counted; a refund failure must not hide the run result.
    }
  }

  async function safeRemaining(subject, cap) {
    try {
      return await runsRemaining(supabase, subject, cap);
    } catch {
      return null;
    }
  }

  app.get('/api/course', async (req, res) => {
    const auth = req.auth;
    let progressMap = new Map();
    if (auth.role === 'member') {
      if (!supabase) throw new ApiError(500, 'INTERNAL_ERROR', 'Something went wrong on our side. Try again.');
      progressMap = await getAllProgress(supabase, auth.id);
    }
    const modules = content.getCourse().modules.map((module) => ({
      slug: module.slug,
      title: module.title,
      lessons: module.lessons.map((slug) => {
        const lesson = content.getLesson(slug);
        const progress = auth.role === 'member' ? progressMap.get(slug) || emptyProgress(true) : null;
        return {
          slug,
          title: lesson.title,
          summary: lesson.summary,
          estimatedMinutes: lesson.estimatedMinutes,
          accessible: auth.role === 'member' || slug === firstLessonSlug,
          completed: Boolean(progress?.completed),
          progress,
        };
      }),
    }));
    const completedCount = auth.role === 'member' ? content.orderedSlugs.filter((slug) => progressMap.get(slug)?.completed).length : 0;
    const nextLessonSlug = auth.role === 'guest'
      ? firstLessonSlug
      : content.orderedSlugs.find((slug) => !progressMap.get(slug)?.completed) || null;
    res.json({
      modules,
      totalLessons: content.orderedSlugs.length,
      completedCount,
      firstLessonSlug,
      nextLessonSlug,
    });
  });

  app.get('/api/lessons/:slug', async (req, res) => {
    const { slug } = req.params;
    assertLessonAccess(req.auth, slug);
    const lesson = content.getLesson(slug);
    const order = content.getOrder(slug);
    let progress = emptyProgress(false);
    if (req.auth.role === 'member') {
      if (!supabase) throw new ApiError(500, 'INTERNAL_ERROR', 'Something went wrong on our side. Try again.');
      progress = await getLessonProgress(supabase, req.auth.id, slug);
    }
    res.json({
      lesson: pickPublicLesson(lesson),
      sampleTests: content.getSampleTests(slug),
      progress,
      position: { number: order.number, total: order.total },
      module: { slug: order.module.slug, title: order.module.title },
      nextLesson: order.nextLesson,
    });
  });

  app.post('/api/lessons/:slug/steps/:step', async (req, res) => {
    const { slug, step } = req.params;
    assertLessonAccess(req.auth, slug);
    if (!VALID_CONCEPTS.has(step)) throw new ApiError(400, 'VALIDATION_ERROR', 'Choose predict, explain, or review.');
    const answer = req.body?.answer;
    if (typeof answer !== 'string' || answer.length === 0) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Choose an answer first.');
    }
    const privateLesson = content.getPrivateLesson(slug);
    const answerKey = privateLesson?.answers?.[step];
    if (!answerKey || !Object.hasOwn(answerKey.feedback, answer)) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'That answer is not one of the choices.');
    }
    const passed = answer === answerKey.correct;
    let progress = emptyProgress(false);
    if (req.auth.role === 'member') {
      if (!supabase) throw new ApiError(500, 'INTERNAL_ERROR', 'Something went wrong on our side. Try again.');
      progress = passed && step !== 'review'
        ? await recordLessonStep(supabase, req.auth.id, slug, step)
        : await getLessonProgress(supabase, req.auth.id, slug);
    }
    res.json({ passed, feedback: answerKey.feedback[answer], progress });
  });

  app.post('/api/lessons/:slug/run', async (req, res) => {
    const { slug } = req.params;
    assertLessonAccess(req.auth, slug);
    requireRunnerDb();
    const code = req.body?.code;
    const input = req.body?.input ?? '';
    if (typeof code !== 'string' || byteLength(code) > config.limits.codeBytes) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Code must be text and at most 64 KB.');
    }
    if (typeof input !== 'string' || byteLength(input) > config.limits.inputBytes) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Program input must be text and at most 1 KB.');
    }
    const { subject, cap } = subjectAndCap(req, res);
    await claimOrLimit(subject, cap, 1);
    let result;
    try {
      result = await runner.runCode({ code, input });
    } catch (err) {
      if (err?.refund) await safeRelease(subject, 1);
      if (err?.code && typeof err.code === 'string') throw runnerErrorToApi(err);
      throw err;
    }
    const remaining = await safeRemaining(subject, cap);
    res.json({ ...result, runsRemaining: remaining });
  });

  app.post('/api/lessons/:slug/check', async (req, res) => {
    const { slug } = req.params;
    assertLessonAccess(req.auth, slug);
    requireRunnerDb();
    const code = req.body?.code;
    if (typeof code !== 'string' || byteLength(code) > config.limits.codeBytes) {
      throw new ApiError(400, 'VALIDATION_ERROR', 'Code must be text and at most 64 KB.');
    }
    const privateLesson = content.getPrivateLesson(slug);
    const tests = privateLesson?.tests || [];
    if (tests.length === 0) throw new ApiError(500, 'INTERNAL_ERROR', 'This lesson has no checks yet.');
    const { subject, cap } = subjectAndCap(req, res);
    await claimOrLimit(subject, cap, tests.length);

    let result;
    try {
      result = await runner.judgeTests({ code, tests });
    } catch (err) {
      if (err?.refund) await safeRelease(subject, tests.length);
      if (err?.code && typeof err.code === 'string') throw runnerErrorToApi(err);
      throw err;
    }

    const returned = result.tests;
    if (!Array.isArray(returned) || returned.length > tests.length) {
      throw runnerErrorToApi({ code: 'RUNNER_UNAVAILABLE' });
    }
    // Providers may omit tests stopped by stop_on_failure or mark them skipped; release every unrun test.
    const ran = returned.filter((test) => test.verdict !== 'skipped').length;
    const unused = tests.length - ran;
    if (unused > 0) await safeRelease(subject, unused);

    const hasRetryable = RETRYABLE_VERDICTS.has(result.verdict) || returned.some((test) => RETRYABLE_VERDICTS.has(test.verdict));
    if (hasRetryable) throw runnerErrorToApi({ code: 'RUNNER_UNAVAILABLE' });

    const passed = result.verdict === 'accepted'
      && returned.length === tests.length
      && returned.every((test) => test.verdict === 'accepted');
    let kind = passed ? null : failureKind(result.verdict);
    if (!passed && !kind) {
      const firstFailed = returned.find((test) => test.verdict !== 'accepted');
      kind = failureKind(firstFailed?.verdict) || 'runtime_error';
    }
    const compilerMessage = result.compileError || null;
    const responseTests = [];
    for (let index = 0; index < returned.length; index += 1) {
      const test = returned[index];
      if (test.verdict === 'skipped') continue;
      const original = tests[index];
      if (!original) throw runnerErrorToApi({ code: 'RUNNER_UNAVAILABLE' });
      if (original.hidden) {
        responseTests.push({ index, hidden: true, verdict: test.verdict, passed: test.verdict === 'accepted' });
      } else {
        responseTests.push({
          index,
          hidden: false,
          input: original.input,
          expectedOutput: original.expectedOutput,
          actualOutput: test.output ?? '',
          stderr: test.error ?? '',
          verdict: test.verdict,
          passed: test.verdict === 'accepted',
        });
      }
    }

    let progress = emptyProgress(false);
    if (req.auth.role === 'member') {
      try {
        progress = passed
          ? await recordLessonStep(supabase, req.auth.id, slug, 'code')
          : await getLessonProgress(supabase, req.auth.id, slug);
      } catch {
        progress = emptyProgress(false);
      }
    }
    const remaining = await safeRemaining(subject, cap);
    res.json({
      passed,
      failureKind: kind,
      compilerMessage,
      tip: kind === 'compile_error' ? tipFor(compilerMessage) : null,
      tests: responseTests,
      progress,
      runsRemaining: remaining,
    });
  });

  app.use((req, res) => {
    res.status(404).json(errorBody('NOT_FOUND', 'Not found.'));
  });

  app.use((err, req, res, _next) => {
    if (res.headersSent) return;
    if (err instanceof ApiError) {
      if (err.retryAfter != null) res.setHeader('Retry-After', String(err.retryAfter));
      return res.status(err.status).json(errorBody(err.code, err.message, err.extra));
    }
    if (err?.type === 'entity.too.large' || err?.type === 'entity.parse.failed' || err instanceof SyntaxError) {
      return res.status(400).json(errorBody('VALIDATION_ERROR', 'Request body is invalid or too large.'));
    }
    if (logger) logger.error?.({ event: 'unhandled_error', errorName: err?.name || 'Error', requestId: res.getHeader('X-Request-Id') });
    return res.status(500).json(errorBody('INTERNAL_ERROR', 'Something went wrong on our side. Try again.'));
  });

  return app;
}
