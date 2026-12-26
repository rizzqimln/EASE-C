import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadConfig } from '../apps/api/src/config.js';
import { runCode, judgeTests } from '../apps/api/src/services/runner.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = path.join(root, 'apps/api/content/en');
const privateDir = path.join(root, 'apps/api/content/private/en');

const PRIVATE_KEYS = new Set(['tests', 'answers', 'referenceSolution', 'hidden', 'correct', 'feedback']);
const CONCEPT_KEYS = ['predict', 'explain'];

export function normalizeOutput(value) {
  return String(value)
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((line) => line.replace(/[ \t]+$/g, ''))
    .join('\n')
    .replace(/\n+$/g, '');
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function isNonEmptyString(value) {
  return typeof value === 'string' && value.trim().length > 0;
}

function collectKeys(value, keys = []) {
  if (Array.isArray(value)) {
    for (const item of value) collectKeys(item, keys);
  } else if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      keys.push(key);
      collectKeys(child, keys);
    }
  }
  return keys;
}

function validateQuestion(question, label, errors) {
  if (!question || typeof question !== 'object') {
    errors.push(`${label}: missing question`);
    return [];
  }
  if (!isNonEmptyString(question.question)) errors.push(`${label}: question text is required`);
  if (!Array.isArray(question.options) || question.options.length < 2) {
    errors.push(`${label}: at least two options are required`);
    return [];
  }
  const ids = new Set();
  for (const option of question.options) {
    if (!isNonEmptyString(option?.id) || !isNonEmptyString(option?.label)) {
      errors.push(`${label}: every option needs an id and label`);
      continue;
    }
    if (ids.has(option.id)) errors.push(`${label}: duplicate option id ${option.id}`);
    ids.add(option.id);
  }
  return [...ids];
}

function validateAnswer(answer, label, optionIds, errors) {
  if (!answer || typeof answer !== 'object') {
    errors.push(`${label}: missing answer key`);
    return;
  }
  if (!optionIds.includes(answer.correct)) errors.push(`${label}: correct option id is not one of the options`);
  if (!answer.feedback || typeof answer.feedback !== 'object') {
    errors.push(`${label}: feedback map is required`);
    return;
  }
  for (const id of optionIds) {
    if (!isNonEmptyString(answer.feedback[id])) errors.push(`${label}: missing feedback for option ${id}`);
  }
  for (const id of Object.keys(answer.feedback)) {
    if (!optionIds.includes(id)) errors.push(`${label}: feedback for unknown option ${id}`);
  }
}

export function validateStructure() {
  const errors = [];
  const courseFile = path.join(publicDir, 'course.json');
  let course;
  try {
    course = readJson(courseFile);
  } catch (error) {
    return { errors: [`course.json could not be read: ${error.message}`], lessons: [], course: null };
  }
  if (!Array.isArray(course.modules) || course.modules.length !== 5) {
    errors.push('course: exactly 5 modules are required');
  }
  const ordered = [];
  const moduleSlugs = new Set();
  for (const [moduleIndex, module] of (course.modules || []).entries()) {
    if (!isNonEmptyString(module?.slug) || !isNonEmptyString(module?.title)) errors.push(`course module ${moduleIndex + 1}: slug and title are required`);
    if (moduleSlugs.has(module.slug)) errors.push(`course: duplicate module slug ${module.slug}`);
    moduleSlugs.add(module.slug);
    if (!Array.isArray(module?.lessons) || module.lessons.length !== 3) {
      errors.push(`course module ${moduleIndex + 1}: exactly 3 lessons are required`);
      continue;
    }
    for (const slug of module.lessons) {
      if (!isNonEmptyString(slug)) errors.push(`course module ${moduleIndex + 1}: lesson slug must be text`);
      else ordered.push(slug);
    }
  }
  if (ordered.length !== 15) errors.push(`course: expected 15 lessons, found ${ordered.length}`);
  if (new Set(ordered).size !== ordered.length) errors.push('course: lesson slugs must be unique');

  const publicFiles = fs.existsSync(path.join(publicDir, 'lessons')) ? fs.readdirSync(path.join(publicDir, 'lessons')).filter((name) => name.endsWith('.json')).map((name) => name.slice(0, -5)) : [];
  const privateFiles = fs.existsSync(path.join(privateDir, 'lessons')) ? fs.readdirSync(path.join(privateDir, 'lessons')).filter((name) => name.endsWith('.json')).map((name) => name.slice(0, -5)) : [];
  for (const slug of publicFiles) if (!ordered.includes(slug)) errors.push(`public lessons: extra file for lesson not listed in course: ${slug}`);
  for (const slug of privateFiles) if (!ordered.includes(slug)) errors.push(`private lessons: extra file for lesson not listed in course: ${slug}`);

  const lessons = [];
  ordered.forEach((slug, index) => {
    const publicFile = path.join(publicDir, 'lessons', `${slug}.json`);
    const privateFile = path.join(privateDir, 'lessons', `${slug}.json`);
    if (!fs.existsSync(publicFile)) {
      errors.push(`${slug}: missing public lesson file`);
      return;
    }
    if (!fs.existsSync(privateFile)) {
      errors.push(`${slug}: missing private lesson file`);
      return;
    }
    let pub;
    let priv;
    try {
      pub = readJson(publicFile);
      priv = readJson(privateFile);
    } catch (error) {
      errors.push(`${slug}: invalid JSON (${error.message})`);
      return;
    }
    const before = errors.length;
    if (pub.slug !== slug) errors.push(`${slug}: public slug field does not match its filename`);
    if (priv.slug !== slug) errors.push(`${slug}: private slug field does not match its filename`);
    if (!isNonEmptyString(pub.title) || !isNonEmptyString(pub.summary)) errors.push(`${slug}: title and summary are required`);
    if (!Number.isInteger(pub.estimatedMinutes) || pub.estimatedMinutes < 1 || pub.estimatedMinutes > 30) errors.push(`${slug}: estimatedMinutes must be a sensible whole number`);

    const leaked = collectKeys(pub).filter((key) => PRIVATE_KEYS.has(key));
    if (leaked.length > 0) errors.push(`${slug}: public file contains private field(s): ${[...new Set(leaked)].join(', ')}`);
    if (Object.hasOwn(pub, 'review') && pub.review === null && index > 0) errors.push(`${slug}: review is required from lesson 2 onward`);
    if (index === 0 && pub.review !== null) errors.push(`${slug}: first lesson review must be null (review starts at lesson 2)`);

    const idea = pub.idea;
    if (!idea || typeof idea !== 'object') {
      errors.push(`${slug}: idea is required`);
    } else {
      if (!Array.isArray(idea.paragraphs) || idea.paragraphs.length === 0 || !idea.paragraphs.every(isNonEmptyString)) errors.push(`${slug}: idea.paragraphs must be a non-empty list of text`);
      const example = idea.workedExample;
      if (!example || !isNonEmptyString(example.filename) || !isNonEmptyString(example.code) || !isNonEmptyString(example.output)) errors.push(`${slug}: idea.workedExample needs filename, code, and output`);
      if (example && example.input !== undefined && typeof example.input !== 'string') errors.push(`${slug}: workedExample.input must be text when present`);
      if (!isNonEmptyString(idea.note)) errors.push(`${slug}: idea.note is required`);
    }

    const apply = pub.apply;
    if (!apply || typeof apply !== 'object') {
      errors.push(`${slug}: apply is required`);
    } else {
      if (!isNonEmptyString(apply.prompt)) errors.push(`${slug}: apply.prompt is required`);
      if (!isNonEmptyString(apply.starterCode)) errors.push(`${slug}: apply.starterCode is required`);
      if (typeof apply.runInput !== 'string') errors.push(`${slug}: apply.runInput must be text`);
      if (!Array.isArray(apply.hints) || apply.hints.length < 3 || !apply.hints.every(isNonEmptyString)) errors.push(`${slug}: apply.hints must have at least three text hints`);
    }

    const answers = priv.answers && typeof priv.answers === 'object' ? priv.answers : {};
    const allowedAnswerKeys = new Set([...CONCEPT_KEYS, ...(pub.review ? ['review'] : [])]);
    for (const key of Object.keys(answers)) if (!allowedAnswerKeys.has(key)) errors.push(`${slug}: private answers contain unexpected step ${key}`);
    for (const key of allowedAnswerKeys) if (!Object.hasOwn(answers, key)) errors.push(`${slug}: private answers missing step ${key}`);

    for (const key of CONCEPT_KEYS) {
      const ids = validateQuestion(pub[key], `${slug}.${key}`, errors);
      validateAnswer(answers[key], `${slug}.${key}`, ids, errors);
    }
    if (pub.review) {
      if (typeof pub.review !== 'object') {
        errors.push(`${slug}.review: must be an object or null`);
      } else {
        const source = pub.review.source;
        if (!source || !isNonEmptyString(source.slug) || !isNonEmptyString(source.title)) {
          errors.push(`${slug}.review: source { slug, title } is required`);
        } else if (!ordered.includes(source.slug) || ordered.indexOf(source.slug) >= index) {
          errors.push(`${slug}.review: source must be an earlier lesson in the course`);
        }
        const ids = validateQuestion(pub.review, `${slug}.review`, errors);
        validateAnswer(answers.review, `${slug}.review`, ids, errors);
      }
    }

    const tests = priv.tests;
    if (!Array.isArray(tests) || tests.length < 2) {
      errors.push(`${slug}: at least two tests are required`);
    } else {
      let sawHidden = false;
      let samples = 0;
      let hidden = 0;
      tests.forEach((entry, testIndex) => {
        if (!entry || typeof entry.input !== 'string' || typeof entry.expectedOutput !== 'string' || typeof entry.hidden !== 'boolean') {
          errors.push(`${slug}: test ${testIndex + 1} needs input, expectedOutput, and hidden boolean`);
          return;
        }
        if (entry.hidden) {
          sawHidden = true;
          hidden += 1;
        } else {
          if (sawHidden) errors.push(`${slug}: sample tests must come before hidden tests`);
          samples += 1;
        }
      });
      if (samples < 1) errors.push(`${slug}: at least one sample test is required`);
      if (hidden < 1) errors.push(`${slug}: at least one hidden test is required`);
    }
    if (!isNonEmptyString(priv.referenceSolution)) errors.push(`${slug}: referenceSolution is required`);
    if (errors.length === before) {
      lessons.push({ slug, index, publicLesson: pub, privateLesson: priv });
    }
  });
  return { errors, lessons, course };
}

function runLocalProgram({ code, input = '', timeoutMs = 5000, compileFlags = ['-std=c11', '-O0', '-Wall', '-Wextra', '-Werror'] }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'easec-validate-'));
  try {
    const source = path.join(dir, 'main.c');
    const binary = path.join(dir, 'main');
    fs.writeFileSync(source, code);
    const compile = spawnSync('gcc', [...compileFlags, source, '-o', binary], { encoding: 'utf8', timeout: 20_000 });
    if (compile.error) return { ok: false, compileError: `gcc could not run: ${compile.error.message}` };
    if (compile.status !== 0) return { ok: false, compileError: `${compile.stderr || compile.stdout}`.trim() };
    const run = spawnSync(binary, [], { input, encoding: 'utf8', timeout: timeoutMs, maxBuffer: 64 * 1024 });
    if (run.error) {
      const limit = run.error.code === 'ENOBUFS';
      return { ok: false, runtimeError: limit ? 'output limit exceeded' : run.error.code === 'ETIMEDOUT' ? 'time limit exceeded' : run.error.message };
    }
    return { ok: true, stdout: run.stdout ?? '', stderr: run.stderr ?? '', exitCode: run.status };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function checkWorkedExampleLocally(lesson) {
  const example = lesson.publicLesson.idea.workedExample;
  const result = runLocalProgram({ code: example.code, input: example.input || '' });
  if (!result.ok) return result.compileError ? `worked example did not compile: ${result.compileError.split('\n')[0]}` : `worked example failed: ${result.runtimeError}`;
  if (result.exitCode !== 0) return `worked example exited with code ${result.exitCode}`;
  if (normalizeOutput(result.stdout) !== normalizeOutput(example.output)) return `worked example output did not match expected output (got ${JSON.stringify(result.stdout)})`;
  return null;
}

function checkReferenceLocally(lesson) {
  const reference = lesson.privateLesson.referenceSolution;
  const tests = lesson.privateLesson.tests;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'easec-validate-'));
  try {
    const source = path.join(dir, 'main.c');
    const binary = path.join(dir, 'main');
    fs.writeFileSync(source, reference);
    const compile = spawnSync('gcc', ['-std=c11', '-O0', '-Wall', '-Wextra', '-Werror', source, '-o', binary], { encoding: 'utf8', timeout: 20_000 });
    if (compile.error) return `reference solution gcc could not run: ${compile.error.message}`;
    if (compile.status !== 0) return `reference solution did not compile: ${compile.stderr.split('\n').find((line) => line.includes('error:')) || compile.stderr.split('\n')[0]}`;
    for (const [index, entry] of tests.entries()) {
      const run = spawnSync(binary, [], { input: entry.input, encoding: 'utf8', timeout: 5000, maxBuffer: 64 * 1024 });
      if (run.error) return `reference solution test ${index + 1} failed: ${run.error.code || run.error.message}`;
      if (run.status !== 0) return `reference solution test ${index + 1} exited with code ${run.status}`;
      if (normalizeOutput(run.stdout) !== normalizeOutput(entry.expectedOutput)) {
        return `reference solution test ${index + 1} output mismatch (got ${JSON.stringify(run.stdout)})`;
      }
    }
    return null;
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

async function callWithBusyRetry(fn, maxRetries = 3) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await fn();
    } catch (error) {
      if (error?.code !== 'RUNNER_BUSY' || attempt >= maxRetries) throw error;
      const waitSeconds = Math.min(Math.max(error.retryAfter ?? 15, 1), 65);
      await new Promise((resolve) => setTimeout(resolve, waitSeconds * 1000));
    }
  }
}

async function checkWithRunner(lesson, config) {
  const example = lesson.publicLesson.idea.workedExample;
  const run = await callWithBusyRetry(() => runCode({ code: example.code, input: example.input || '', config }));
  if (run.kind !== 'ok') return `worked example runner result was ${run.kind}${run.stderr ? `: ${run.stderr.split('\n')[0]}` : ''}`;
  if (normalizeOutput(run.stdout) !== normalizeOutput(example.output)) return 'worked example runner output did not match expected output';
  const judged = await callWithBusyRetry(() => judgeTests({ code: lesson.privateLesson.referenceSolution, tests: lesson.privateLesson.tests, config }));
  if (judged.verdict !== 'accepted' || judged.tests.some((entry) => entry.verdict !== 'accepted')) {
    return `reference solution runner verdict was ${judged.verdict}`;
  }
  return null;
}

export async function runContentChecks({ requireRunner = false, config = loadConfig(), log = console } = {}) {
  const { errors, lessons } = validateStructure();
  if (errors.length > 0) {
    for (const error of errors) log.error(`content: ${error}`);
    return { ok: false, errors: [...errors], stats: null };
  }
  const useProvider = Boolean(config.runnerApiKey);
  if (requireRunner && !useProvider) {
    const message = 'ONLINECOMPILER_API_KEY is required for the production runner check.';
    log.error(`content: ${message}`);
    return { ok: false, errors: [message], stats: null };
  }
  const failures = [];
  for (const lesson of lessons) {
    let failure = null;
    try {
      if (useProvider) {
        failure = await checkWithRunner(lesson, config);
      } else {
        failure = checkWorkedExampleLocally(lesson) || checkReferenceLocally(lesson);
      }
    } catch (error) {
      failure = error?.code === 'RUNNER_BUSY' || error?.code === 'RUNNER_MONTHLY_LIMIT' || error?.code === 'RUNNER_UNAVAILABLE'
        ? `runner unavailable: ${error.message}`
        : `check failed: ${error.message}`;
    }
    if (failure) {
      failures.push(`${lesson.slug}: ${failure}`);
      log.error(`content: ${lesson.slug}: ${failure}`);
    }
  }
  if (failures.length > 0) return { ok: false, errors: failures, stats: null };
  const stats = {
    mode: useProvider ? 'OnlineCompiler.io runner' : 'local gcc (development fallback)',
    lessons: lessons.length,
    workedExamples: lessons.length,
    referenceSolutions: lessons.length,
    testCases: lessons.reduce((sum, lesson) => sum + lesson.privateLesson.tests.length, 0),
  };
  log.log(`Content valid: ${stats.lessons} lessons, ${stats.workedExamples} worked examples, ${stats.referenceSolutions} reference solutions, ${stats.testCases} tests (${stats.mode}).`);
  return { ok: true, errors: [], stats };
}

async function main() {
  const requireRunner = process.argv.includes('--require-runner') || process.env.REQUIRE_RUNNER === '1';
  const result = await runContentChecks({ requireRunner });
  process.exitCode = result.ok ? 0 : 1;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await main();
}
