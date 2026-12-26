# EASE-C

EASE-C is a free browser-based C learning site.

## Project layout

- `apps/web`: Vite, Tailwind, and vanilla JavaScript frontend
- `apps/api`: Express API, lesson content, and runner adapter
- `api/index.js`: Vercel API entry only
- `supabase/migrations`: database schema and SQL functions
- `e2e`: Playwright smoke tests
- `docs/design-references/stitch`: visual reference only. `apps/web` and `DESIGN.md` are the implementation source of truth.

## Local setup

Requires Node.js 22 or newer.

```sh
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:5173`. The web server proxies `/api` to `http://localhost:3001`.

Guest lesson access works without service keys. Supabase and the code runner require their environment values for account and execution features.

Never commit `.env.local` or real secrets.

## Checks

```sh
npm test
npm run validate:content
npm run build
npm run test:e2e
```

To preview the built frontend:

```sh
npm run build
npm run preview --workspace @ease-c/web
```

Preview uses `/api` on `http://localhost:3001`, so keep the API running in another terminal.
