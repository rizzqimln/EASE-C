import { once } from 'node:events';
import { createApp } from '../src/app.js';
import { loadConfig } from '../src/config.js';

export function utcDay(now = new Date()) {
  return now.toISOString().slice(0, 10);
}

export function testConfig(env = {}) {
  return loadConfig({
    GUEST_COOKIE_SECRET: 'test-guest-cookie-secret',
    ...env,
  });
}

export function createMockSupabase({ progress = [], usage = [] } = {}) {
  const progressRows = new Map();
  for (const row of progress) {
    progressRows.set(`${row.user_id}:${row.lesson_slug}`, {
      user_id: row.user_id,
      lesson_slug: row.lesson_slug,
      predict_passed_at: row.predict_passed_at ?? null,
      code_passed_at: row.code_passed_at ?? null,
      explain_passed_at: row.explain_passed_at ?? null,
      completed_at: row.completed_at ?? null,
    });
  }
  const usageRows = new Map();
  for (const row of usage) {
    usageRows.set(`${row.subject}:${row.day_utc}`, { ...row });
  }
  const rpcCalls = [];
  const released = [];

  function clone(value) {
    return value ? { ...value } : value;
  }

  function query(table, columns, filters) {
    function matchingRows() {
      if (table === 'lesson_progress') return [...progressRows.values()].filter((row) => filters.every(([col, value]) => row[col] === value) && (filters.length === 0 || !Object.hasOwn(row, 'day_utc')));
      return [...usageRows.values()].filter((row) => filters.every(([col, value, op]) => (op === 'gte' ? row[col] >= value : row[col] === value)));
    }
    const result = () => {
      const rows = matchingRows();
      if (columns === '*') return { data: rows.map(clone), error: null };
      const wanted = columns.split(',').map((part) => part.trim());
      return { data: rows.map((row) => Object.fromEntries(wanted.map((key) => [key, row[key] ?? null]))), error: null };
    };
    const builder = {
      eq(col, value) {
        filters.push([col, value, 'eq']);
        return builder;
      },
      gte(col, value) {
        filters.push([col, value, 'gte']);
        return builder;
      },
      maybeSingle() {
        const { data, error } = result();
        return Promise.resolve({ data: data[0] ? clone(data[0]) : null, error, count: data.length });
      },
      then(resolve, reject) {
        try {
          return Promise.resolve(result()).then(resolve, reject);
        } catch (error) {
          return Promise.reject(error);
        }
      },
    };
    return builder;
  }

  const supabase = {
    from(table) {
      return {
        select(columns = '*') {
          return query(table, columns, []);
        },
      };
    },
    rpc(name, args) {
      rpcCalls.push({ name, args });
      if (name === 'claim_runner_runs') {
        const { p_subject: subject, p_amount: amount, p_cap: cap } = args;
        if (!subject || !Number.isInteger(amount) || amount < 1 || !Number.isInteger(cap) || cap < 0 || amount > cap) {
          return Promise.resolve({ data: false, error: null });
        }
        const day = utcDay();
        const key = `${subject}:${day}`;
        const current = usageRows.get(key)?.runs_used ?? 0;
        if (current + amount > cap) return Promise.resolve({ data: false, error: null });
        usageRows.set(key, { subject, day_utc: day, runs_used: current + amount });
        return Promise.resolve({ data: true, error: null });
      }
      if (name === 'release_runner_runs') {
        const { p_subject: subject, p_amount: amount } = args;
        const day = utcDay();
        const release = Math.max(Number.isInteger(amount) ? amount : 0, 0);
        released.push({ subject, amount: release });
        const existing = usageRows.get(`${subject}:${day}`);
        if (existing && release > 0) existing.runs_used = Math.max(existing.runs_used - release, 0);
        return Promise.resolve({ data: null, error: null });
      }
      if (name === 'record_lesson_step') {
        const { p_user_id: userId, p_lesson_slug: slug, p_step: step } = args;
        if (!userId || !slug || !['predict', 'code', 'explain'].includes(step)) {
          return Promise.resolve({ data: null, error: null });
        }
        const key = `${userId}:${slug}`;
        const row = progressRows.get(key) || {
          user_id: userId,
          lesson_slug: slug,
          predict_passed_at: null,
          code_passed_at: null,
          explain_passed_at: null,
          completed_at: null,
        };
        const stamp = new Date().toISOString();
        row[`${step}_passed_at`] = row[`${step}_passed_at`] || stamp;
        if (row.predict_passed_at && row.code_passed_at && row.explain_passed_at && !row.completed_at) {
          row.completed_at = stamp;
        }
        progressRows.set(key, row);
        return Promise.resolve({ data: null, error: null });
      }
      return Promise.resolve({ data: null, error: { message: `unknown rpc ${name}` } });
    },
  };

  return {
    supabase,
    rpcCalls,
    released,
    usageRows,
    progressRows,
    setUsage(subject, day, runsUsed) {
      usageRows.set(`${subject}:${day}`, { subject, day_utc: day, runs_used: runsUsed });
    },
    getUsage(subject, day = utcDay()) {
      return usageRows.get(`${subject}:${day}`)?.runs_used ?? 0;
    },
  };
}

export function createMockAuth(users = {}) {
  const calls = [];
  return {
    calls,
    auth: {
      async getUser(token) {
        calls.push(token);
        const user = users[token];
        if (!user) return { data: { user: null }, error: { message: 'invalid token' } };
        return { data: { user }, error: null };
      },
    },
  };
}

export const MEMBER = {
  id: '11111111-1111-4111-8111-111111111111',
  email: 'learner@example.com',
  email_confirmed_at: '2026-01-02T03:04:05.000Z',
};

export const OTHER_MEMBER = {
  id: '22222222-2222-4222-8222-222222222222',
  email: 'other@example.com',
  email_confirmed_at: '2026-01-02T03:04:05.000Z',
};

export const UNVERIFIED = {
  id: '33333333-3333-4333-8333-333333333333',
  email: 'new@example.com',
  email_confirmed_at: null,
};

export function createMockRunner(handlers = {}) {
  const calls = { runCode: [], judgeTests: [] };
  return {
    calls,
    async runCode(payload) {
      calls.runCode.push(payload);
      if (handlers.runCode) return handlers.runCode(payload);
      return { kind: 'ok', stdout: 'ok\n', stderr: '', exitCode: 0, truncated: false };
    },
    async judgeTests(payload) {
      calls.judgeTests.push(payload);
      if (handlers.judgeTests) return handlers.judgeTests(payload);
      return {
        verdict: 'accepted',
        compileError: null,
        tests: payload.tests.map(() => ({ verdict: 'accepted', output: 'ok\n', error: null, exitCode: 0 })),
      };
    },
  };
}

export async function startTestServer({ db, authClient, runner, config, logger = null } = {}) {
  const app = createApp({
    config: config || testConfig(),
    authClient: authClient || createMockAuth({ 'member-token': MEMBER }),
    supabase: db ? db.supabase : createMockSupabase().supabase,
    runner: runner || createMockRunner(),
    logger,
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const { port } = server.address();
  const base = `http://127.0.0.1:${port}`;

  async function request(path, { method = 'GET', body, rawBody, token, cookie, headers = {} } = {}) {
    const merged = { ...headers };
    if (body !== undefined || rawBody !== undefined) merged['Content-Type'] = 'application/json';
    if (token) merged.Authorization = `Bearer ${token}`;
    if (cookie) merged.Cookie = cookie;
    const res = await fetch(`${base}${path}`, {
      method,
      headers: merged,
      body: rawBody !== undefined ? rawBody : body !== undefined ? JSON.stringify(body) : undefined,
      redirect: 'manual',
    });
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = null;
    }
    return { status: res.status, headers: res.headers, data, text };
  }

  return {
    base,
    request,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
