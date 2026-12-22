# DSA Vision — Deployment Guide (Phase 5)

## Service Map

| Component | Platform | URL / Reference | Notes |
| --- | --- | --- | --- |
| **Frontend** (Vite + React + TS) | Vercel | `https://dsa-vision-omega.vercel.app` | Project `dsa-vision` (`prj_hP7iP2N1rE6M5u3FvFLiPSsCJgjZ`); default tab: **Generator**; public `/v/:id` share route handled via SPA rewrite |
| **Backend** (Express + TS + Execution Tracer) | Railway | `https://dsa-vision-backend-production.up.railway.app` | Project `dsa-vision` (`17833ff2-f6ac-4359-8288-60c1987af85b`), service `dsa-vision-backend` (`eb5a4be4-b42d-4279-8c43-40a6450051c2`), healthcheck `/health` |
| **Database & Auth (Production)** | Supabase | `laoyoxighqocxnyegnfn` | URL: `https://laoyoxighqocxnyegnfn.supabase.co` |
| **Database & Auth (Staging)** | Supabase | `yfidakmedpflsztehkae` | URL: `https://yfidakmedpflsztehkae.supabase.co` |

---

## Required Environment Variables (Names Only)

> Never commit secret values. Set these in each platform's Environment Variables / Dashboard settings. Keep local `backend/.env` and `frontend/.env.local` for staging development.

### 1. Backend Service (Railway / Render)

- **Build command (from repo root):** `npm ci --prefix backend && npm run build --prefix backend`
- **Start command (from repo root):** `npm start --prefix backend` (runs `node dist/backend/src/index.js`)
- **Healthcheck path:** `/health`

Environment variables:
- `SUPABASE_URL` — Production Supabase URL (`https://laoyoxighqocxnyegnfn.supabase.co`)
- `SUPABASE_PUBLISHABLE_KEY` — Production Supabase publishable/anon key
- `SUPABASE_SECRET_KEY` — Production Supabase secret (`service_role`) key
- `CORS_ORIGIN` — Strict comma-separated allowlist containing your Vercel production origin (`https://dsa-vision-omega.vercel.app` — never `*`)
- `GEMINI_API_KEY` *(optional)* — Enables LLM generation + repair loop alongside deterministic solvers and JS/Python execution tracing (`OPENAI_API_KEY`, `ANTHROPIC_API_KEY`, `DEEPSEEK_API_KEY`, `GROQ_API_KEY`, `XAI_API_KEY` also supported)
- `PORT` — Automatically injected by Railway/Render

### 2. Frontend Service (Vercel)

- **Root Directory:** `.` (repo root, so `@shared/*` resolves cleanly)
- **Build Command:** `npm ci --prefix frontend && npm run build --prefix frontend`
- **Output Directory:** `frontend/dist`
- **SPA Routing Config:** `frontend/vercel.json` (`rewrites` all paths including `/v/:id` to `/index.html`; if Vercel Root Directory is `.`, copy or mirror the rewrite rule in root config / Vercel project settings, or enable "Include files outside the root directory" when Root Directory is `frontend`)

Environment variables:
- `VITE_SUPABASE_URL` — Production Supabase URL (`https://laoyoxighqocxnyegnfn.supabase.co`)
- `VITE_SUPABASE_PUBLISHABLE_KEY` — Production Supabase publishable/anon key
- `VITE_API_BASE_URL` = `https://dsa-vision-backend-production.up.railway.app` (no trailing slash)

### 3. Supabase Auth Redirect URLs (Production)

In **Supabase Dashboard → `laoyoxighqocxnyegnfn` → Authentication → URL Configuration**:
- Set **Site URL** to `https://dsa-vision-omega.vercel.app`
- Add `https://dsa-vision-omega.vercel.app/**` to **Redirect URLs**

---

## Database Migrations (Supabase CLI → Production)

1. Ensure the production Supabase project (`laoyoxighqocxnyegnfn`) is **unpaused** in the Supabase Dashboard.
2. Link CLI explicitly to production:
   ```bash
   npx supabase link --project-ref laoyoxighqocxnyegnfn
   ```
3. Push pending migrations:
   ```bash
   npx supabase db push --linked --yes
   ```
4. Verify all migrations (including `20261215150517_create_visualizers_table` and `20261221160000_create_projects_and_execution_runs`) are applied:
   ```bash
   npx supabase migration list --remote
   ```
5. Switch local CLI link back to staging afterward when resuming staging work:
   ```bash
   npx supabase link --project-ref yfidakmedpflsztehkae
   ```

---

## Redeploying Updates

- **Backend (Railway / Render):** Push to main branch (if Git-connected) or run `railway up` from repo root, then confirm `/health` returns `{"status":"ok"}`.
- **Frontend (Vercel):** Push to main branch or run `vercel --prod` after updating `VITE_API_BASE_URL` / `CORS_ORIGIN`.
- **CORS verification:** After changing `CORS_ORIGIN` on the backend, restart/redeploy the backend service and verify preflight/fetch from the Vercel origin succeeds without CORS errors.
