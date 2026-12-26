# EASE-C Architecture

Status: v0.4
Date: 26 December 2026
Companion document: `PRD.md`

## 1. System shape

EASE-C is a same-origin web app: a static frontend and a Node API on one Vercel project, backed by Supabase and OnlineCompiler.io. The browser never calls the code runner directly and never queries Postgres directly.

```
Browser (Vite static SPA)
  |-- /api/* ----------> Express API (Vercel Node function)
  |                         |-- Supabase Auth: verify token with getUser()
  |                         |-- Supabase Postgres: progress and runner counters
  |                         `-- OnlineCompiler.io: run C code and judge tests
  |
  `-- Supabase Auth -----> signup, email OTP, password login, password reset
```

Brevo is used through Supabase custom SMTP for account emails. No other service is required.

## 2. Repository layout

```
PRD.md
ARCHITECTURE.md
package.json                  npm workspaces and root scripts
vercel.json                   build, rewrites, function bundle includes
api/index.js                  thin Vercel entry that exports the Express app
apps/web/
  index.html
  vite.config.js
  src/main.js                 router and app shell
  src/lib/supabase.js         browser Supabase client (auth only)
  src/lib/api.js              fetch wrapper and error handling
  src/views/                  landing, lesson, auth, dashboard
  src/components/             editor, feedback, step controls
  src/styles.css              Tailwind entry
apps/api/
  src/index.js                local server entry
  src/app.js                  Express app and routes
  src/config.js               caps, limits, env validation
  src/middleware/auth.js      guest/member resolution
  src/services/
    runner.js                 OnlineCompiler.io adapter
    progress.js               progress reads and step recording
    content.js                content loading and public/private merging
  content/en/                 public course and lesson files
  content/private/en/         answers, hidden tests, reference solutions
supabase/migrations/          schema, RLS, SQL functions
e2e/                          Playwright smoke tests
scripts/validate-content.js   content schema and runner validation
```

Node.js 22 LTS. Root scripts: `dev` (Vite + local API), `build`, `test`, `validate:content`.

## 3. Deployment and environment

### Vercel Hobby

One project at the repository root.

- Static output: `apps/web/dist`.
- API: `api/index.js` exports the Express app from `apps/api/src/app.js` as one Node function. Vercel gives it up to 300 seconds; the API enforces its own shorter runner timeouts.
- `vercel.json` includes `apps/api/content/**` in the function bundle, rewrites `/api/*` to the function, and falls back to `index.html` for frontend routes without swallowing API paths.
- API and frontend share an origin, so no CORS configuration is needed and the guest cookie is first-party.
- Hobby is non-commercial. The product has no ads, payments, or paid tiers.

### Environment variables

| Variable | Where | Purpose |
|---|---|---|
| `SUPABASE_URL` | API | Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | API | Supabase client for server-side token verification |
| `SUPABASE_SECRET_KEY` | API only | Postgres access; bypasses RLS; never exposed |
| `ONLINECOMPILER_API_KEY` | API only | Runner API key |
| `GUEST_COOKIE_SECRET` | API only | HMAC signing for the guest id cookie |
| `USAGE_TOKEN` | API only, optional | Bearer token enabling operator `GET /api/usage/` monitoring |
| `VITE_SUPABASE_URL` | Web build | Browser Supabase URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Web build | Browser auth key; not a secret |

The browser must not use `SUPABASE_SECRET_KEY` or `ONLINECOMPILER_API_KEY`. The Supabase publishable key only signs auth requests; browser roles have no database grants.

### Supabase project settings

- Custom SMTP: Brevo SMTP credentials, verified sender address.
- Confirm-signup template uses the six-digit `{{ .Token }}`; recovery template uses the recovery link.
- OTP expiry: 600 seconds. Resend cooldown: 60 seconds. Minimum password length: 10.
- Site URL and redirect allow list: production origin and local dev origin.
- Auth email rate limit uses the custom SMTP default until pilot traffic shows a different need.
- Anonymous sign-ins are disabled.

### Local development

- `apps/web` Vite dev server proxies `/api` to `http://127.0.0.1:3001`.
- Local API binds to `HOST` (default `127.0.0.1`) and `PORT` (default `3001`), loading `.env.local` for server variables. Vite reads `VITE_*` variables from the same repo-root `.env.local`. `.env*` files are gitignored.
- Supabase local CLI is optional; migrations are plain SQL in `supabase/migrations`.

## 4. Content model

Content stays in versioned files, split by trust level.

### Public files

`apps/api/content/en/course.json` lists modules in order and lesson slugs.

`apps/api/content/en/lessons/<slug>.json` contains only what a learner may see:

- lesson id, title, module, estimated minutes;
- idea text, worked example code, and its expected output;
- predict question and answer options;
- apply prompt, starter code, hints;
- explain question and answer options;
- review question and answer options.

### Private files

`apps/api/content/private/en/lessons/<slug>.json` contains:

- correct option ids and targeted feedback for predict, explain, and review;
- test cases: `input`, `expectedOutput`, `hidden`;
- reference solution source.

The API loads both files at startup. Public responses include sample test inputs and expected outputs because the lesson player shows them after a failed sample test. Hidden tests are never returned to the browser. Concept answer keys stay private.

### Validation

`scripts/validate-content.js` runs in CI and before deployment:

- schema check for all 15 lessons and both content trees;
- slug uniqueness, 15 lessons, 5 modules of 3, required steps and hints;
- every lesson has at least two tests, at least one sample and at least one hidden test;
- no private fields in public files;
- each worked example runs through `runCode` and matches its expected output;
- each reference solution compiles with `gcc-15` and passes all tests through the runner when `ONLINECOMPILER_API_KEY` is set. A production release requires that runner check, not only structural validation.

## 5. Authentication and access

### Browser auth flow

The browser uses the Supabase JS client with the publishable key for auth only:

1. `signUp({ email, password })` creates an unconfirmed user. Supabase sends the six-digit code through Brevo.
2. The verify page calls `verifyOtp({ email, token, type: 'email' })`. A correct code returns a session and signs the user in.
3. Login uses `signInWithPassword`. Logout uses `signOut`.
4. Password reset uses `resetPasswordForEmail` with a same-origin redirect URL; the reset page reads the recovery session and calls `updateUser({ password })`.
5. The API receives `Authorization: Bearer <access_token>` on member requests.

Supabase enforces the 60-second resend cooldown for the code. The UI shows the same cooldown on its resend button.

### API auth resolution

`middleware/auth.js` resolves each request in this order:

1. No `Authorization` header: request is a guest. Guest access is limited to the first lesson and the guest run cap.
2. Header present: call Supabase `getUser(token)` on the server. Do not decode claims locally.
   - Invalid or expired token: `401 AUTH_REQUIRED`.
   - Valid token with empty `email_confirmed_at`: `403 EMAIL_NOT_VERIFIED`.
   - Valid verified user: member. User id comes only from the returned user object.
3. A valid verified user requesting a resource their role cannot use: `403 FORBIDDEN`.

| Situation | Result |
|---|---|
| Guest, first lesson, within cap | Allowed, progress not saved |
| Guest, other lesson or member-only endpoint | `401 AUTH_REQUIRED` |
| Member, any lesson | Allowed, progress saved |
| Unverified token | `403 EMAIL_NOT_VERIFIED` |
| Invalid or missing token on a non-guest request | `401 AUTH_REQUIRED` |
| Verified token without permission | `403 FORBIDDEN` |

API errors are JSON responses with `{ error: { code, message } }`. The API never redirects. Frontend navigation uses a validated same-site `next` path: a path that starts with `/` and not `//`, has no scheme, and has no backslash.

### Guest identity

The API sets `easec_guest`, an HttpOnly, Secure, SameSite=Lax cookie valid for 30 days, containing a random id and an HMAC signature using `GUEST_COOKIE_SECRET`. Guest run counters use that id. Clearing cookies starts a new guest identity; the provider monthly limit and operator monitoring are the backstop.

### Database access and RLS

All tables have RLS enabled with default deny. Default privileges for `anon` and `authenticated` are revoked on tables, sequences, and functions. No browser role receives policies or grants. Only the API's server-side secret key reads or writes these tables.

## 6. Data model

Migrations create these tables and functions.

### `lesson_progress`

| Column | Type | Notes |
|---|---|---|
| `user_id` | `uuid` | references `auth.users`, cascades on delete |
| `lesson_slug` | `text` | lesson id from content |
| `predict_passed_at` | `timestamptz` | null until passed |
| `code_passed_at` | `timestamptz` | null until code check passes |
| `explain_passed_at` | `timestamptz` | null until passed |
| `completed_at` | `timestamptz` | set only when the three required steps are passed |
| `updated_at` | `timestamptz` | maintained by the recording function |

Primary key: `(user_id, lesson_slug)`. Review warm-up does not write progress.

### `runner_usage`

| Column | Type | Notes |
|---|---|---|
| `subject` | `text` | `user:<uuid>` or `guest:<id>` |
| `day_utc` | `date` | UTC calendar day |
| `runs_used` | `integer` | non-negative |

Primary key: `(subject, day_utc)`.

### SQL functions

- `claim_runner_runs(p_subject text, p_amount integer, p_cap integer)` inserts or adds atomically only when the new total is at or below the cap, and returns whether the claim succeeded. The day is derived from UTC in the database. This prevents concurrent requests from exceeding the cap.
- `release_runner_runs(p_subject text, p_amount integer)` subtracts unused or refunded runs, clamped to zero.
- `record_lesson_step(p_user_id uuid, p_lesson_slug text, p_step text)` sets the matching timestamp if null, and sets `completed_at` when predict, code, and explain timestamps are all present. The step is whitelisted in SQL. Review is ignored.

Caps live in API config, not in the database: guest 20 runs per UTC day, member 60 runs per UTC day. Execute permission on these functions is revoked from browser roles.

## 7. API surface

| Method and path | Access | Purpose |
|---|---|---|
| `GET /api/course` | Guest and member | Course outline; includes progress flags for verified members |
| `GET /api/lessons/:slug` | Guest for first lesson, member for all | Public lesson content, sample tests, and current progress |
| `POST /api/lessons/:slug/steps/:step` | Same as lesson | Check predict, explain, or review; record member progress |
| `POST /api/lessons/:slug/run` | Same as lesson, within daily cap | Run current code once; returns output |
| `POST /api/lessons/:slug/check` | Same as lesson, within daily cap | Run code against the lesson tests; record code pass |

### Step check

Request: `{ "answer": "<option id>" }`, where `:step` is `predict`, `explain`, or `review`.

Response: `{ "passed": boolean, "feedback": "...", "progress": { ... } }`. For verified members, a passed predict or explain writes `lesson_progress` and may set `completed_at`; `progress` is the member's current lesson flags so the page can update completion without another request. A passed review never writes progress, and guests receive the unsaved progress shape. No runner call is made and no daily run is consumed. Review is offered from lesson 2 onward as an optional warm-up; lesson 1 has no review step.

### Run

Request: `{ "code": "...", "input": "..." }`. `input` is optional stdin from the lesson page, capped at 1 KB. Code is capped at 64 KB. The lesson test inputs are not used for Run.

Response includes `kind` (`ok`, `error`, `timeout`, `output_limit`, `runner_unavailable`), `stdout`, `stderr`, `exitCode`, `truncated`, and `runsRemaining`. Compiler output appears in `stderr`. One Run reserves one runner run.

### Check

Request: `{ "code": "..." }`, capped at 64 KB. The API loads the private tests and sends code plus test cases to the runner. Sample tests come first, then hidden tests.

Response:

- `passed`: true only when every test passes.
- `failureKind`: `compile_error`, `runtime_error`, `timeout`, `memory_limit`, `output_limit`, `wrong_output`, or `null`.
- `compilerMessage`: raw compiler output when the code failed to compile.
- `tip`: plain-language hint for common compiler errors, or `null`.
- `tests`: sample tests include input, expected output, actual output, stderr, and verdict; hidden tests include only index and pass/fail. Tests skipped after the first failure are omitted.
- `progress`: member step flags and `completed_at`; guest receives the same shape with no saved progress.
- `runsRemaining`: remaining runs for today.

On success for a verified member, `record_lesson_step` writes `code_passed_at`.

### Error codes

| HTTP | Code | Meaning |
|---|---|---|
| 400 | `VALIDATION_ERROR` | Bad body, too much code or input, invalid step or option |
| 401 | `AUTH_REQUIRED` | Missing or invalid session token for a feature that needs one |
| 403 | `EMAIL_NOT_VERIFIED` | Valid token, email not confirmed |
| 403 | `FORBIDDEN` | Verified user lacks permission |
| 404 | `NOT_FOUND` | Unknown lesson or route |
| 429 | `DAILY_RUN_LIMIT` | Daily run cap reached; response includes `resetAt` |
| 503 | `RUNNER_BUSY` | Provider rate-limited or busy; response includes `retryAfter` |
| 503 | `RUNNER_MONTHLY_LIMIT` | Shared monthly allowance reached; no upgrade |
| 503 | `RUNNER_UNAVAILABLE` | Provider failure, timeout, or misconfiguration |
| 500 | `INTERNAL_ERROR` | Unexpected API failure; no stack trace in response |

## 8. Runner adapter

`apps/api/src/services/runner.js` is the only module that knows the provider. It exposes two functions: `runCode({ code, input })` and `judgeTests({ code, tests })`.

### Provider calls

Base URL: `https://api.onlinecompiler.io`. Compiler id: `gcc-15`. Authentication header uses the bare key, not `Bearer`:

```
Authorization: <ONLINECOMPILER_API_KEY>
Content-Type: application/json
```

Every request sends `time_limit: 5` and `memory_limit: 512`. The provider enforces its 64 KB per-stream output cap and returns `truncated` when output is cut. Request timeouts: 20 seconds for Run, 40 seconds for Check; a timeout becomes `RUNNER_UNAVAILABLE`.

**Run** uses `POST /api/run-code-sync/`:

```json
{ "compiler": "gcc-15", "code": "...", "input": "...", "time_limit": 5, "memory_limit": 512 }
```

Response fields used: `output`, `error`, `exit_code`, `truncated`, `time`, `memory`. `status: "error"` with exit code 124 is timeout; `truncated` or exit code 153 is output limit; other non-zero exits are runtime errors. Compiler errors appear in `error`.

**Check** uses `POST /api/run-tests/`:

```json
{
  "compiler": "gcc-15",
  "code": "...",
  "tests": [
    { "input": "...", "expected_output": "...", "hidden": false }
  ],
  "checker": "trim",
  "scoring": "all_or_nothing",
  "stop_on_failure": true,
  "time_limit": 5,
  "memory_limit": 512
}
```

`trim` matches the PRD normalization: trailing whitespace per line and trailing blank lines are ignored. Hidden tests return only verdict and `hidden`; visible tests also return output, error, exit code, time, and memory. `stop_on_failure` stops after the first failure to save runs. The provider counts each test that runs as one run.

Verdict map: `accepted` passes; `compilation_error` → compile error; `time_limit_exceeded` → timeout; `memory_limit_exceeded` → memory limit; `output_limit_exceeded` → output limit; `wrong_answer` → wrong output; `runtime_error` → runtime error; `internal_error`, `checker_error`, `problem_error`, `incomplete` → retryable runner failure.

### Quota flow

1. Validate lesson access and body limits.
2. Reserve runs atomically with `claim_runner_runs`: 1 for Run, number of tests for Check.
   - Guest cap 20, member cap 60 per UTC day. Failure returns `DAILY_RUN_LIMIT` with `resetAt` at the next 00:00 UTC.
3. Call the runner.
4. On provider 429, release the reservation and map to `RUNNER_BUSY` with `Retry-After`, or `RUNNER_MONTHLY_LIMIT` when the monthly allowance is spent.
5. On Check, count tests whose verdict is not `skipped` and release the difference so failed-fast checks only charge runs that ran.
6. Network failure or timeout keeps the reservation because the provider may have run the code.
7. Return safe fields only. Never return provider credentials, raw provider errors, or hidden test data.

The provider monthly allowance is 100,000 runs. At the daily caps, it is the final backstop; no code path upgrades the plan or adds payment. `GET /api/usage/` is used by the operator for monitoring, not on every learner request.

### Failure tips

A small map from compiler message patterns to plain-language tips covers missing semicolons, undeclared identifiers, and format or argument mismatches. Unknown compiler errors still show the raw compiler output. Tips never include the reference solution.

## 9. Frontend

- Vite builds static ES modules and Tailwind CSS from `apps/web`.
- A small vanilla router handles `/`, `/lessons/:slug`, `/signup`, `/login`, `/verify`, `/reset`, and `/dashboard`. Unknown routes fall back to landing.
- Auth state comes from the Supabase browser client. The API wrapper attaches the current access token and returns typed error codes. A `401` refreshes or clears the session; it does not redirect inside the API.
- The lesson page loads one lesson from the API and renders the lesson parts on one page. Lesson 1 shows `1 Predict`, `2 Apply`, and `3 Explain`. From Lesson 2 onward, the optional Review warm-up sits first with marker `W` so opening a lesson starts on the left and required step numbers never shift. Predict and explain run through the step endpoint. Apply renders a labeled monospace textarea, Run and Check buttons, escalating hints, and the feedback area. Review never blocks completion.
- Sample failures show input, expected output, and actual output. Hidden failures show only pass/fail. Compile errors show raw compiler output and a tip. Wrong answers keep the learner's code.
- Limit and runner errors show inline messages and keep the editor state and saved progress. Guest limit prompts mention that an account is free and needs no payment details.
- No pricing page, upgrade prompt, or ad tracker exists. Guest progress lives only in page state.
- Layout stacks vertically at 360px and uses a two-column reading/editor layout when space allows. Controls are keyboard-operable with visible focus.

## 10. Testing and operations

- Unit tests with Node's built-in test runner: quota claim/release, progress completion rules, runner verdict mapping, `next` path validation, validation error mapping, content validator.
- API tests use mocked Supabase, auth, and runner adapters, and runner tests mock provider HTTP responses; CI makes no real provider calls.
- Content validation in CI: structural checks always; runner smoke check in the pre-release job with a real API key.
- Playwright smoke (`npm run test:e2e`, run `npx playwright install chromium` once) starts a local mock API and Vite dev server; it covers guest first lesson, protected lesson prompt, email verification state error, signup/login/reset forms, member completion saving, daily cap message, runner error keeping saved progress, and the 360px viewport.
- Logs contain method, path, status, latency, and internal request id. Never log source code, passwords, tokens, OTPs, hidden tests, or secrets.
- Monitor OnlineCompiler monthly usage and API error rates, Supabase usage, and Vercel function failures. Before the pilot, confirm Brevo sender/domain notices and Supabase project resume after any pause.
- If a free limit is reached, affected actions return the limit message and the rest of the site stays usable. No automatic plan upgrade.

### Pre-launch checklist

- Create the OnlineCompiler.io API key and run the reference solutions through validation.
- Configure Brevo custom SMTP and verify the sender, OTP template, and expiry.
- Apply migrations and verify browser roles have no table, sequence, or function access.
- Set production environment variables and confirm only `VITE_*` values appear in the web bundle.
- Run the content validation and smoke suite against a preview deployment.

## 11. Deferred

- Custom domain, branded sender, SPF/DKIM/DMARC.
- Backups and paid tiers, only if the operator explicitly chooses them.
- Runner provider swap or self-hosted runner; `services/runner.js` is the only module to change.
- Per-language content selection when a second language ships.
