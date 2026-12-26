import test from 'node:test';
import assert from 'node:assert/strict';
import { RunnerError, runCode, judgeTests } from '../src/services/runner.js';

function config(overrides = {}) {
  return {
    runnerApiKey: 'test-runner-secret',
    runnerBaseUrl: 'https://runner.example/',
    runner: { compiler: 'gcc-15', timeLimitSeconds: 5, memoryLimitMb: 512 },
    ...overrides,
  };
}

function mockFetch({ status = 200, data = {}, headers = {}, throwError = null, text = null } = {}) {
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    if (throwError) throw throwError;
    const body = text !== null ? text : JSON.stringify(data);
    return new Response(body, { status, headers });
  };
  return { calls, fetchImpl };
}

test('runCode sends the runner contract and maps provider results', async () => {
  const { calls, fetchImpl } = mockFetch({
    data: { status: 'success', output: 'Hello\n', error: '', exit_code: 0, time: 0.02, memory: 1.2, truncated: false },
  });
  const result = await runCode({ code: 'int main(void){return 0;}', input: '7\n', config: config(), fetchImpl });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://runner.example/api/run-code-sync/');
  assert.equal(calls[0].options.method, 'POST');
  assert.equal(calls[0].options.headers.Authorization, 'test-runner-secret');
  assert.equal(calls[0].options.headers['Content-Type'], 'application/json');
  assert.ok(calls[0].options.signal instanceof AbortSignal);
  assert.deepEqual(JSON.parse(calls[0].options.body), {
    compiler: 'gcc-15',
    code: 'int main(void){return 0;}',
    input: '7\n',
    time_limit: 5,
    memory_limit: 512,
  });
  assert.deepEqual(result, { kind: 'ok', stdout: 'Hello\n', stderr: '', exitCode: 0, truncated: false });

  const cases = [
    [{ exit_code: 124, output: '', error: '', truncated: false }, 'timeout'],
    [{ exit_code: 153, output: '', error: '', truncated: false }, 'output_limit'],
    [{ exit_code: 0, output: 'too much...', error: '', truncated: true }, 'output_limit'],
    [{ exit_code: 1, output: '', error: 'Segmentation fault', truncated: false }, 'error'],
    [{ exit_code: null, output: 123, error: 456, truncated: false }, 'error'],
  ];
  for (const [data, expectedKind] of cases) {
    const mock = mockFetch({ data });
    const mapped = await runCode({ code: 'x', input: '', config: config(), fetchImpl: mock.fetchImpl });
    assert.equal(mapped.kind, expectedKind);
  }
});

test('judgeTests sends the test contract and maps results', async () => {
  const { calls, fetchImpl } = mockFetch({
    data: {
      verdict: 'wrong_answer',
      compile_error: '',
      tests: [
        { verdict: 'accepted', hidden: false, output: 'ok\n', error: '', exit_code: 0, time: 0.01, memory: 1 },
        { verdict: 'wrong_answer', hidden: true, output: 'secret', error: 'nope', exit_code: 1 },
      ],
    },
  });
  const tests = [
    { input: '1\n', expectedOutput: '1\n', hidden: false },
    { input: '2\n', expectedOutput: '2\n', hidden: true },
  ];
  const result = await judgeTests({ code: 'int main(void){return 0;}', tests, config: config(), fetchImpl });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://runner.example/api/run-tests/');
  const body = JSON.parse(calls[0].options.body);
  assert.deepEqual(body, {
    compiler: 'gcc-15',
    code: 'int main(void){return 0;}',
    tests: [
      { input: '1\n', expected_output: '1\n', hidden: false },
      { input: '2\n', expected_output: '2\n', hidden: true },
    ],
    checker: 'trim',
    scoring: 'all_or_nothing',
    stop_on_failure: true,
    time_limit: 5,
    memory_limit: 512,
  });
  assert.deepEqual(result, {
    verdict: 'wrong_answer',
    compileError: null,
    tests: [
      { verdict: 'accepted', hidden: false, output: 'ok\n', error: '', exitCode: 0 },
      { verdict: 'wrong_answer', hidden: true, output: 'secret', error: 'nope', exitCode: 1 },
    ],
  });

  const compile = mockFetch({
    data: { verdict: 'compilation_error', compile_error: "main.c:1: error: expected ';'", tests: [] },
  });
  const compiled = await judgeTests({ code: 'x', tests: [], config: config(), fetchImpl: compile.fetchImpl });
  assert.equal(compiled.compileError, "main.c:1: error: expected ';'");

  const malformed = mockFetch({ data: { verdict: 'accepted' } });
  await assert.rejects(
    judgeTests({ code: 'x', tests: [], config: config(), fetchImpl: malformed.fetchImpl }),
    (error) => error instanceof RunnerError && error.code === 'RUNNER_UNAVAILABLE',
  );
});

test('runner maps provider failures without leaking the key', async () => {
  await assert.rejects(
    runCode({ code: 'x', config: config({ runnerApiKey: null }), fetchImpl: mockFetch().fetchImpl }),
    (error) => error instanceof RunnerError && error.code === 'RUNNER_UNAVAILABLE' && error.refund === true,
  );

  const busy = mockFetch({ status: 429, headers: { 'retry-after': '17.2' } });
  await assert.rejects(
    runCode({ code: 'x', config: config(), fetchImpl: busy.fetchImpl }),
    (error) => error.code === 'RUNNER_BUSY' && error.retryAfter === 18 && error.refund === true && !error.message.includes('test-runner-secret'),
  );

  const monthly = mockFetch({ status: 429 });
  await assert.rejects(
    runCode({ code: 'x', config: config(), fetchImpl: monthly.fetchImpl }),
    (error) => error.code === 'RUNNER_MONTHLY_LIMIT' && error.refund === true,
  );

  const unavailable503 = mockFetch({ status: 503, headers: { 'retry-after': '5' } });
  await assert.rejects(
    judgeTests({ code: 'x', tests: [], config: config(), fetchImpl: unavailable503.fetchImpl }),
    (error) => error.code === 'RUNNER_BUSY' && error.retryAfter === 5 && error.refund === true,
  );

  const unavailable = mockFetch({ status: 500, text: 'upstream secret stack' });
  await assert.rejects(
    runCode({ code: 'x', config: config(), fetchImpl: unavailable.fetchImpl }),
    (error) => error.code === 'RUNNER_UNAVAILABLE' && error.refund === true && !error.message.includes('upstream'),
  );

  const network = mockFetch({ throwError: new TypeError('fetch failed') });
  await assert.rejects(
    runCode({ code: 'x', config: config(), fetchImpl: network.fetchImpl }),
    (error) => error.code === 'RUNNER_UNAVAILABLE' && error.refund === false,
  );

  const unreadable = mockFetch({ status: 200, text: 'not json' });
  await assert.rejects(
    runCode({ code: 'x', config: config(), fetchImpl: unreadable.fetchImpl }),
    (error) => error.code === 'RUNNER_UNAVAILABLE' && error.refund === false,
  );
});
