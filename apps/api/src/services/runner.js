export class RunnerError extends Error {
  constructor(code, message, { retryAfter = null, refund = false } = {}) {
    super(message);
    this.name = 'RunnerError';
    this.code = code;
    this.retryAfter = retryAfter;
    this.refund = refund;
  }
}

function retryAfterSeconds(res) {
  const raw = res.headers.get('retry-after');
  if (!raw) return null;
  const seconds = Number(raw);
  return Number.isFinite(seconds) && seconds >= 0 ? Math.ceil(seconds) : null;
}

async function providerError(res) {
  if (res.status === 429) {
    const retryAfter = retryAfterSeconds(res);
    if (retryAfter !== null) {
      return new RunnerError('RUNNER_BUSY', 'The code runner is busy right now. Try again shortly.', { retryAfter, refund: true });
    }
    return new RunnerError('RUNNER_MONTHLY_LIMIT', 'The shared runner allowance for this month is used up. Saved progress is safe.', { refund: true });
  }
  if (res.status === 503) {
    const retryAfter = retryAfterSeconds(res);
    if (retryAfter !== null) {
      return new RunnerError('RUNNER_BUSY', 'The code runner is busy right now. Try again shortly.', { retryAfter, refund: true });
    }
  }
  return new RunnerError('RUNNER_UNAVAILABLE', 'The code runner is not available right now. Try again shortly.', { refund: true });
}

async function post(config, path, body, timeoutMs, fetchImpl = fetch) {
  if (!config.runnerApiKey) {
    throw new RunnerError('RUNNER_UNAVAILABLE', 'The code runner is not configured.', { refund: true });
  }
  let res;
  try {
    res = await fetchImpl(`${config.runnerBaseUrl.replace(/\/$/, '')}${path}`, {
      method: 'POST',
      headers: {
        Authorization: config.runnerApiKey,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    throw new RunnerError('RUNNER_UNAVAILABLE', 'The code runner did not answer in time. Try again shortly.');
  }
  if (!res.ok) throw await providerError(res);
  try {
    return await res.json();
  } catch {
    throw new RunnerError('RUNNER_UNAVAILABLE', 'The code runner returned an unreadable answer. Try again shortly.');
  }
}

function runKind(data) {
  const exitCode = data.exit_code;
  const signal = data.signal;
  if (exitCode === 124) return 'timeout';
  if (exitCode === 153 || signal === 25) return 'output_limit';
  if (data.truncated && (exitCode === 0 || exitCode == null)) return 'output_limit';
  if (exitCode === 0) return 'ok';
  return 'error';
}

export async function runCode({ code, input = '', config, fetchImpl = fetch }) {
  const data = await post(
    config,
    '/api/run-code-sync/',
    {
      compiler: config.runner.compiler,
      code,
      input,
      time_limit: config.runner.timeLimitSeconds,
      memory_limit: config.runner.memoryLimitMb,
    },
    20_000,
    fetchImpl,
  );
  return {
    kind: runKind(data),
    stdout: typeof data.output === 'string' ? data.output : '',
    stderr: typeof data.error === 'string' ? data.error : '',
    exitCode: Number.isInteger(data.exit_code) ? data.exit_code : null,
    truncated: Boolean(data.truncated),
  };
}

export async function judgeTests({ code, tests, config, fetchImpl = fetch }) {
  const data = await post(
    config,
    '/api/run-tests/',
    {
      compiler: config.runner.compiler,
      code,
      tests: tests.map((test) => ({
        input: test.input,
        expected_output: test.expectedOutput,
        hidden: Boolean(test.hidden),
      })),
      checker: 'trim',
      scoring: 'all_or_nothing',
      stop_on_failure: true,
      time_limit: config.runner.timeLimitSeconds,
      memory_limit: config.runner.memoryLimitMb,
    },
    40_000,
    fetchImpl,
  );
  if (!Array.isArray(data.tests)) {
    throw new RunnerError('RUNNER_UNAVAILABLE', 'The code runner returned an unexpected answer. Try again shortly.');
  }
  return {
    verdict: data.verdict,
    compileError: typeof data.compile_error === 'string' && data.compile_error.length > 0 ? data.compile_error : null,
    tests: data.tests.map((test) => ({
      verdict: test.verdict,
      hidden: Boolean(test.hidden),
      output: typeof test.output === 'string' ? test.output : null,
      error: typeof test.error === 'string' ? test.error : null,
      exitCode: Number.isInteger(test.exit_code) ? test.exit_code : null,
    })),
  };
}
