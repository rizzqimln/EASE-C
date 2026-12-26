# AGENTS.md

EASE-C is a free browser-based C learning site. Read `PRD.md` and `ARCHITECTURE.md` before changing code.

## Non-negotiables

- Free to learn: no pricing page, paid tier, upgrade prompt, payment code, or card requirement.
- Operator cost stays $0: Vercel Hobby, Supabase Free, Brevo Free SMTP, OnlineCompiler.io Free. Never add paid services or automatic upgrades.
- Do not add a framework, CMS, database ORM, or runner provider without updating `PRD.md` and `ARCHITECTURE.md` first.
- English only for the MVP. Do not add a language selector.
- Read `DESIGN.md` for UI direction, and apply the antislop rules as the visual filter.
- Keep changes aligned with the existing structure and conventions.

## Architecture rules

- Frontend: `apps/web`, Vite, Tailwind, vanilla JS ES modules. Plain accessible textarea editor; no UI framework.
- API: `apps/api`, Node 22, Express. `api/index.js` is only the Vercel entry.
- Auth: browser uses Supabase Auth with the publishable key. API verifies tokens with server-side `getUser()`, derives user id only from the returned user, and requires `email_confirmed_at`.
- API errors are JSON `{ error: { code, message } }` and never redirect. Frontend validates `next` as same-site.
- Database: all writes go through the API with the server-only Supabase secret key. RLS is default deny; browser roles keep no table, sequence, or function grants.
- SQL functions own atomic quota claims and progress completion. Do not move these rules into process memory or the browser.
- Runner: only `apps/api/src/services/runner.js` talks to OnlineCompiler.io. Compiler `gcc-15`, 5-second time limit, 512 MB memory. API key stays server-side.
- Content: public lessons in `apps/api/content/en/`, answers/hidden tests/reference solutions in `apps/api/content/private/en/`. Never return private fields or hidden test details to the browser.
- Runner calls: Run uses `/api/run-code-sync/`; Check uses `/api/run-tests/` with `trim`, `all_or_nothing`, stop on first failure. Daily caps: guest 20, member 60 runs per UTC day.
- Never log source code, passwords, tokens, OTPs, hidden tests, or secrets. Do not log submitted code by default.

## Commands

Run from the repo root once scaffolded:

- `npm run dev`: local web and API
- `npm run build`: production web build
- `npm test`: Node unit and API tests
- `npm run validate:content`: content schema and runner checks
- `npm run test:e2e`: Playwright smoke tests

## Checks before finishing

- Run relevant unit tests and content validation.
- Run the content runner validation when touching examples, exercises, or runner behavior.
- Keep PRD and architecture wording in sync with behavior changes.
- Never commit `.env*` files or secrets.
