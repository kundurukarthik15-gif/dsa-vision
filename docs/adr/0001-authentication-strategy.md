# ADR 0001: Authentication Strategy

## Status
Accepted

## Date
2026-12-04

---

## Context

**DSA Vision** is an interactive Visual Execution Protocol (VEP) learning platform built on a decoupled architecture:

- **Frontend:** React 18 + TypeScript + Vite SPA (`frontend/`) serving the React Flow visualization canvas, Zustand playback store, source code panel, variable watch, complexity analysis, progress indicator, and keyboard shortcuts.
- **Backend:** Node.js + Express 5 (TypeScript/ESM) API (`backend/`) exposing `/health`, `/api/traces`, `/api/traces/:id`, and `/api/traces/array-linear-search/generate`.
- **Shared Layer:** Canonical Zod-validated VEP schema (`shared/vep.ts`) and deterministic trace generators (`shared/generators/`).

As documented in [docs/auth-requirements.md](../auth-requirements.md), DSA Vision currently has no user accounts, database, or authentication layer. For the Day 7+ authentication rollout targeting **50–100 initial users**, we require:

- **Launch (Phase 1):** Email/password authentication, email verification, self-service password reset, persistent sessions ("Remember me"), and a baseline `student` role.
- **Future (Phase 2+):** Google and GitHub OAuth login, optional/role-based MFA, and an `admin` role.

Review of the repository (`README.md` and [docs/auth-requirements.md](../auth-requirements.md)) shows no prior authentication ADR or preexisting architectural decision record on file. Accordingly, this ADR evaluates the three primary candidate strategies—managed Firebase Authentication, custom Express JWT + bcrypt authentication, and managed Supabase Auth—from first principles against our requirements and constraints.

---

## Decision Drivers

1. **Limited Custom Auth Capacity:** Engineering capacity is constrained; we want to avoid hand-rolling credential hashing, verification token lifecycles, reset flows, and transactional auth emails.
2. **Security by Default:** Password storage, token signature verification, verification links, and brute-force mitigations must follow vetted industry practices without exposing secret keys or trusting client-supplied IDs/roles.
3. **PostgreSQL & RLS Alignment:** Future student and catalogue features (`public.profiles`, `public.problems`, `public.user_progress`) fit naturally in a relational PostgreSQL database enforced with Row-Level Security (RLS).
4. **React + Vite & Express 5 Compatibility:** Auth state must work seamlessly in the React SPA while allowing the Express backend to verify tokens independently and execute user-scoped operations under RLS.
5. **Phase 2 Feature Readiness:** Adding Google/GitHub OAuth, MFA, and `admin` authorization later should require configuration and incremental policy updates rather than re-architecting auth.
6. **Pragmatic Vendor Lock-In Tolerance:** Vendor lock-in is acceptable when it substantially reduces implementation time and ongoing operational maintenance.

---

## Considered Options

1. **Firebase Authentication + Firebase Admin SDK**
2. **Custom Express Authentication (JWT + bcrypt)**
3. **Supabase Auth**

---

## Evaluation

> *Note: All development effort and cost statements below are **estimates** assuming a single developer familiar with TypeScript, React, and Express, targeting Phase 1 launch requirements. Current provider plan limits and pricing must be verified during provisioning.*

| Criterion | 1. Firebase Auth + Admin SDK | 2. Custom Express Auth (JWT + bcrypt) | 3. Supabase Auth |
| :--- | :--- | :--- | :--- |
| **Security** | High. Google-managed credential storage, token issuance, and rate limiting. | Medium (high risk of implementation bugs in token rotation, reset tokens, CSRF, rate limits). | High. Managed GoTrue service, vetted hashing, short-lived JWTs + refresh tokens, built-in rate limits. |
| **React + Vite Compatibility** | Strong via `firebase/auth` modular Web SDK. | Manual React Context/store hooks, token storage, refresh interceptors, and form state. | Strong via `@supabase/supabase-js` with automatic session persistence & refresh handling. |
| **Express Backend Integration** | Good via `firebase-admin` `verifyIdToken()`. | Native (Express owns routes/middleware directly), but requires building all endpoints. | Clean. Express verifies caller access tokens via `getUser()` / `getClaims()` and forwards the verified token for user-scoped queries. |
| **PostgreSQL Integration** | Indirect. Auth lives outside PostgreSQL; requires syncing Firebase UIDs into a separate Postgres database. | Direct if Postgres is provisioned separately, requiring custom schema, migrations, and pooling. | Native. `auth.users` lives in the same PostgreSQL instance as `public.profiles`, `public.problems`, and `public.user_progress`. |
| **RLS Compatibility** | Weak. Firebase UIDs do not map natively to PostgreSQL `auth.uid()` without custom JWT minting or bypassing RLS from backend. | Complex. Requires custom transaction-scoped session variables (`SET LOCAL`) to emulate RLS. | Native first-class support (`auth.uid()` in PostgreSQL RLS policies). |
| **Email / Password Auth** | Built-in (`createUserWithEmailAndPassword`, `signInWithEmailAndPassword`). | Must implement signup, login, validation, and hashing manually. | Built-in (`signUp`, `signInWithPassword`). |
| **Email Verification & Reset** | Built-in with hosted action links and basic templates. | Must build token table, expiry, SMTP/email provider (Resend/Postmark), and templates. | Built-in (`resetPasswordForEmail`, verification flows, configurable templates/SMTP). |
| **Persistent Sessions** | Built-in (`browserLocalPersistence`). | Must build refresh-token table, rotation, revocation, and cookie/header handling. | Built-in (`persistSession: true`, automatic refresh token rotation). |
| **Google & GitHub OAuth** | Built-in; straightforward to enable in console. | High effort (Passport.js / OAuth2 state/PKCE, callback routes, account linking). | Built-in; OAuth providers configured in dashboard with `signInWithOAuth`. |
| **MFA (Phase 2)** | Built-in (SMS/TOTP; SMS may require upgrade plan). | Very high effort (TOTP enrollment, QR generation, backup codes, verification step). | Built-in TOTP MFA APIs (`mfa.enroll`, `mfa.verify`). |
| **Estimated Dev Effort *(Estimate)*** | **~2–3 days *(estimate)*** *(plus extra integration work if paired with external Postgres)*. | **~7–12 days *(estimate)*** *(auth endpoints, email delivery, refresh tokens, tests, security hardening)*. | **~1.5–3 days *(estimate)*** *(client setup, Express verification middleware, Postgres schema/RLS)*. |
| **Estimated Cost at 50–100 Users *(Estimate)*** | Likely low/free tier *(estimate; verify Blaze/SMS rules)*. | Hosting + Postgres + SMTP provider fees *(estimate)*. | Expected to fit within entry/free tier *(estimate; verify current plan limits during provisioning)*. |
| **Vendor Lock-In** | Moderate–High (Firebase-specific UIDs, client SDK, token format). | Very Low (portable JWT/Postgres logic), at the cost of owning all code. | Moderate (Supabase client/GoTrue conventions, though underlying data is standard PostgreSQL). |
| **Maintenance Overhead** | Low for auth; separate hosting/sync needed for relational DB. | High (security patches, token hygiene, email deliverability, dependency upkeep). | Low (managed auth + unified Postgres database in one platform). |

---

## Decision

**Supabase Auth is selected** for DSA Vision's authentication strategy.

*(Accepted on 2026-12-04 following human review.)*

### Architectural Boundaries & Invariants

Adopting Supabase Auth requires enforcing strict separation across identity, database schema, API clients, token verification, and authorization:

#### 1. Standardized Application User & Domain Data Model
- **`auth.users` (Supabase-owned):** Exclusively owns authentication identities, password hashes, email verification status, password reset state, OAuth identities, and MFA factors. DSA Vision never stores credentials in application tables.
- **`public.profiles` (Application User Table):** Stores application-level user metadata and authorization state (e.g., `id` referencing `auth.users(id) ON DELETE CASCADE`, display fields, `role` defaulting to `'student'`).
  - *Why `public.profiles` is preferred over duplicating authentication users (e.g., a separate `public.users` table):* Duplicating user tables creates split-brain state across emails/deletions and invites confusion with `auth.users`. A 1:1 `public.profiles` table referencing `auth.users(id) ON DELETE CASCADE` keeps authentication owned cleanly by Supabase Auth, guarantees automatic profile cleanup when an auth account is deleted, and isolates DSA Vision domain attributes and roles cleanly in the `public` schema.
- **`public.problems`:** Stores the algorithm catalogue (canonical algorithm definitions/metadata served by the platform).
- **`public.user_progress`:** Stores student progress records (scoped by `user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE` and `problem_id` referencing `public.problems(id)`).

#### 2. Strict Client & Key Separation
- **API Key Terminology:**
  - **Public keys — Publishable (`sb_publishable_...`) / Legacy `anon` key:** Designed for browser/client usage and user-scoped requests (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` / `VITE_SUPABASE_ANON_KEY`). Every request using a public key is strictly governed by PostgreSQL RLS.
  - **Secret keys — Secret (`sb_secret_...`) / Legacy `service_role` key:** Privileged server-only credentials that bypass RLS completely. **Secret / `service_role` keys must never be placed in `frontend/`, `VITE_*` variables, or browser bundles.**
- **Client Separation in Express:**
  - **User-Scoped Client (Default for Student Operations):** For ordinary student/user operations (reading or updating one's own `public.profiles` or `public.user_progress`), Express must instantiate a per-request user-scoped Supabase client using the **public publishable/anon key** and **forwarding the verified caller's `Authorization: Bearer <access_token>` header**. This ensures PostgreSQL evaluates RLS policies against `auth.uid()` for every query.
  - **Administrative Client (Server-Only & Explicitly Scoped):** An administrative client initialized with the **secret / legacy `service_role` key** must exist strictly on the server (`backend/`), reserved exclusively for verified system-level or privileged administrative operations. **Never use the administrative client for ordinary student operations.**

#### 3. Express Token Verification (Never Trust Unverified Payloads)
- **Zero Trust in Unverified JWTs or Client Claims:** Never trust `jwt.decode()`, unverified JWT claims, or client-supplied `userId`, `email`, or `role` fields.
- **Supported Supabase Verification Methods:**
  - **`supabase.auth.getUser(accessToken)`:** Validates the access token against the Supabase Auth server (checking signature, expiration, and server-side revocation/user existence) and returns authoritative user identity. Recommended default for sensitive Express API routes.
  - **`supabase.auth.getClaims(accessToken)`:** Cryptographically verifies the JWT signature (against project JWKS when asymmetric signing is active) and standard claims (`exp`, `iss`, etc.) to extract verified claims cleanly without trusting unverified decoding.
  - **`supabase.auth.getSession()`:** Reads locally stored session state and **does not perform authoritative server-side verification of an incoming token**. **Never rely on `getSession()` alone for server-side identity verification in Express.**

#### 4. Hardened Profile Provisioning & Role Protection
- **Default `student` Role Trigger:** Provision `public.profiles` automatically upon signup via a PostgreSQL `AFTER INSERT ON auth.users` trigger function marked `SECURITY DEFINER`.
- **Hardened Trigger Function Rules:**
  - Explicitly pin a safe `search_path` on the function definition (`SET search_path = ''`) to prevent search-path shadowing attacks.
  - Fully qualify all schema and table references inside the function body (e.g., `INSERT INTO public.profiles (id, role) VALUES (NEW.id, 'student')`).
  - Always assign `'student'` explicitly inside the trigger—never copy a `role` field from user-controlled `raw_user_meta_data`.
- **Preventing Self-Privilege Escalation:**
  - Supabase Auth provides *authentication*, not application-level `'student'` / `'admin'` authorization.
  - Users must be blocked from modifying their own `role` or granting themselves `'admin'` privileges through **both**:
    1. Column-level SQL privileges / trigger checks / RLS `WITH CHECK` policies on `public.profiles` rejecting non-admin `role` changes.
    2. Explicit Express authorization middleware reading the verified user's server-side role from `public.profiles` (never from request parameters).

#### 5. Catalogue Visibility & Access Boundary Clarification *(Resolved 2026-12-07)*
- **Resolved Product Boundary (Open Question 2):** Anonymous visitors and authenticated users can browse published problems (`public.problems` where `is_published = true`) and public visualizations. Personal progress (`public.user_progress`), profile management (`public.profiles`), and future personalized features require authenticated accounts. Unpublished problems remain inaccessible to anonymous visitors and ordinary authenticated users.
- **Security Qualifications:**
  - Email verification must be enforced through Supabase Auth configuration and verified during testing; `auth.uid()` alone does not establish email verification.
  - Supabase **Anonymous Sign-Ins** must remain disabled so `authenticated` sessions do not include unauthenticated anonymous users.
  - Public `/api/traces` endpoints must expose only published visualization data.
  - `service_role` remains restricted to trusted server-side administrative operations.

---

## Consequences

### Positive
- **Rapid MVP Delivery:** Email/password signup, verification, password reset, and persistent sessions are provided out of the box within an estimated **~1.5–3 days *(estimate)***.
- **Unified Auth + Relational Data:** Authentication (`auth.users`) and domain tables (`public.profiles`, `public.problems`, `public.user_progress`) live in one PostgreSQL database with native RLS enforcement (`auth.uid()`).
- **Smooth Phase 2 Path:** Google OAuth, GitHub OAuth, and TOTP MFA integrate into the existing auth model without rewriting Express middleware.
- **Cost-Effective Launch Profile *(Estimate)*:** An initial cohort of 50–100 users is estimated to fit within entry-level/free-tier allocations, keeping initial cost low *(subject to verifying current plan limits during provisioning)*.

### Negative
- **Platform Dependency / Lock-In:** Auth flows (`@supabase/supabase-js`) and GoTrue token semantics couple the codebase to Supabase conventions.
- **Built-In Email Rate Limits:** Supabase's default built-in email sender enforces tight hourly limits and generic templates, which may throttle classroom onboarding bursts or trigger spam filters.
- **Trigger & RLS Misconfiguration Risk:** Errors in the `SECURITY DEFINER` signup trigger or overly permissive RLS policies could either block user signups or leak student data if not rigorously tested.
- **Test Isolation:** Fast offline Vitest suites (`api.test.ts`, `hooks.test.ts`) must remain independent of live external Supabase network calls.

### Mitigations
- **Dependency-Injected Auth Middleware:** Wrap token verification behind an Express `AuthService` / `requireAuth` dependency interface (matching `AppDependencies` in `backend/src/app.ts`) so Vitest API tests run cleanly offline with mock verifiers.
- **Custom SMTP Before Launch:** Configure a dedicated transactional email provider (e.g., Resend or Postmark) in Supabase Auth before onboarding 50–100 students, and verify exact free/pro plan limits, MAU quotas, and email send caps during provisioning.
- **Mandatory Multi-User RLS & Trigger Verification Suite:** Execute dedicated automated integration checks using **distinct real/simulated non-privileged user sessions** (not SQL Editor or `service_role` calls) plus signup-trigger failure tests before marking this ADR `Accepted` or shipping to production.
- **Build-Time Secret Audit:** Keep secret / legacy `service_role` keys strictly in gitignored `backend/.env` and verify built frontend assets never contain secret keys.

---

## Implementation Plan (Day 8 Roadmap)

> *No implementation steps below have been executed yet.*

1. **Human Review & ADR Acceptance:** Review this ADR, resolve open product gating decisions (public vs. sign-in-required visualization access), and update `Status` to `Accepted`.
2. **Project Provisioning & Plan Limit Verification:** Create the Supabase project, **check current Supabase plan limits (MAU, DB size, API/auth rate limits, built-in email caps)**, configure custom SMTP if needed, and record public publishable/anon vs. server secret/`service_role` keys in gitignored `.env` files.
3. **Database Schema, Hardened Trigger & RLS Policies:**
   - Create `public.profiles` (`id` FK → `auth.users(id) ON DELETE CASCADE`, `role` default `'student'`), `public.problems`, and `public.user_progress` (`user_id UUID REFERENCES public.profiles(id) ON DELETE CASCADE` as the sole foreign-key target for user ownership, and `problem_id` referencing `public.problems(id)`).
   - Deploy the hardened `SECURITY DEFINER` signup trigger (`SET search_path = ''`, fully qualified table names, forced `'student'` default role) and column/RLS protections preventing self-role modification.
4. **RLS Isolation & Trigger Failure Verification:**
   - **Important:** Do **not** rely on the Supabase SQL Editor or the administrative (`secret` / `service_role`) client to verify RLS, because both bypass user-level RLS enforcement.
   - Run automated multi-context verification proving:
     - Anonymous users cannot read private `public.profiles` or `public.user_progress`.
     - Alice cannot read or modify Bob's `public.profiles` row.
     - Bob cannot read or modify Alice's `public.user_progress` rows.
     - Alice can read and update her own `public.user_progress` (and allowed fields on her own profile, excluding `role`).
     - Administrative access works only under explicit server-side administrative tests, tested separately from student flows.
     - **Signup-trigger failure test:** Verify how signup behaves if profile insertion fails (ensuring clean transaction rollback / error reporting and no partial account with escalated or broken state).
5. **Backend Verification Middleware:** Add dependency-injected Express auth middleware using `getUser()` / `getClaims()` (never `getSession()` alone or unverified `decode()`), forward verified user access tokens for user-scoped queries, enforce `student` / `admin` authorization, and add offline unit tests.
6. **Frontend Auth Integration:** Install `@supabase/supabase-js` in `frontend/` using only public publishable/anon credentials, and build Sign Up, Sign In, Email Verification, Forgot/Reset Password, and Remember Me / Sign Out flows.
7. **Final Security Audit:** Verify secret / `service_role` keys do not appear in `frontend/dist/`, confirm all Day 1–6 VEP tests still pass, and run the full RLS + Express auth test suite.

---

## Related
- [Authentication Requirements](../auth-requirements.md)
- [Project Overview / Structure](../../README.md)
