# DSA Vision — Authentication Requirements

**Status:** Draft (Day 7 Discovery)  
**Scope:** Requirements specification prior to provider selection and Architecture Decision Record (ADR)

---

## 1. Project Context

**DSA Vision** is an interactive Visual Execution Protocol (VEP) learning platform for Data Structures and Algorithms. Its current architecture consists of:

- **Frontend:** React 18 + TypeScript + Vite single-page application (React Flow canvas, Zustand playback state, step scrubber, source code tracker, variable watch, complexity analysis).
- **Backend:** Express 5 + Node.js (ESM) API serving algorithm metadata, generated VEP traces, and custom trace generation (`/api/traces`, `/api/traces/:id`, `/api/traces/:id/generate`).
- **Shared Layer:** Canonical Zod-validated VEP schema (`shared/vep.ts`) and deterministic algorithm trace generators (`shared/generators/`).

Currently, the application has no user accounts, authentication, or authorization. Introducing authentication is the foundational step for personalized student experiences (saved progress, custom inputs/traces, and eventual administrative capabilities).

---

## 2. Confirmed Authentication Requirements

The following baseline requirements have been confirmed for DSA Vision:

| # | Capability / Attribute | Requirement | Target Phase |
| :-: | :--- | :--- | :--- |
| 1 | **Email & Password Authentication** | Sign up and sign in using email + password | **Launch** |
| 2 | **Email Verification** | Verify user email address before granting full account access | **Launch** |
| 3 | **Password Reset** | Self-service forgot-password / reset-password flow via email | **Launch** |
| 4 | **Persistent Sessions ("Remember Me")** | Keep authenticated users signed in across browser restarts | **Launch** |
| 5 | **Student Role** | Default role assigned to newly registered learners | **Launch** |
| 6 | **Google Login (OAuth)** | Social sign-in via Google | **Future Phase** |
| 7 | **GitHub Login (OAuth)** | Social sign-in via GitHub | **Future Phase** |
| 8 | **Multi-Factor Authentication (MFA)** | TOTP / SMS / WebAuthn second factor | **Future Phase** *(Not required at launch)* |
| 9 | **Admin Role** | Elevated privileges for content/user management | **Future Phase** *(Eventually required)* |
| 10 | **Initial User Scale** | 50–100 active users | **Launch** |
| 11 | **Build vs. Buy Strategy** | Managed authentication preferred; vendor lock-in acceptable if it significantly reduces development time | **Architectural Constraint** |

---

## 3. Launch Requirements vs. Future Requirements

### 3.1 Launch Scope (Phase 1 — MVP)
- **Account Registration:** Users can create an account with a valid email address and password.
- **Email Verification:** New accounts receive a verification link or code; unverified accounts are prevented from accessing protected features until verified (with a resend-verification option).
- **Email/Password Sign-In:** Registered and verified users can sign in cleanly from the frontend UI.
- **Password Reset Flow:** Users can request a password reset email and set a new password securely.
- **Session Persistence:** Support persistent ("Remember me") sessions using secure token refresh or long-lived session cookies, plus explicit Sign Out.
- **Authorization Baseline (`Student` Role):** Authenticated users carry a `student` role claim/record recognized by both frontend UI state and backend Express middleware.
- **Protected vs. Public Boundary:** Clear separation between public routes (e.g., `/health`) and authenticated/role-gated backend endpoints as user-specific features are introduced.

### 3.2 Future Scope (Phase 2+)
- **OAuth Social Logins:** One-click sign-in with **Google** and **GitHub**, ideally linking seamlessly by verified email or account-linking flow without breaking existing email/password accounts.
- **Role Expansion (`Admin`):** Administrative role with restricted backend enforcement (RBAC) for managing algorithms, curricula, or user accounts.
- **Multi-Factor Authentication (MFA):** Optional or role-enforced MFA (especially for `admin` accounts once introduced).
- **Account Management Enhancements:** Change email, active session revocation/management, and audit logging.

---

## 4. Security Requirements

1. **Managed Credential Handling:** Password hashing (e.g., Argon2id or bcrypt), password strength enforcement, and reset/verification token generation should be delegated to a vetted managed authentication provider rather than hand-rolled.
2. **Backend Token / Session Verification:** The Express backend must independently verify authentication tokens or sessions on every protected request (signature, expiration, issuer, audience) rather than trusting client-supplied user IDs or roles.
3. **Transport & Cookie Security:** All authentication traffic in deployed environments must run over HTTPS. If cookies are used, they must set `HttpOnly`, `Secure` (in production), and appropriate `SameSite` attributes.
4. **CSRF & CORS Protection:** Cross-origin requests between the Vite frontend and Express backend must restrict allowed origins explicitly, and cookie-based session flows must include CSRF protection.
5. **Email Verification & Reset Hygiene:**
   - Verification and password-reset tokens must be single-use, time-limited, and cryptographically unpredictable.
   - Forgot-password responses should avoid user enumeration (return a generic confirmation regardless of whether an email exists).
6. **Abuse & Rate Limiting:** Sign-in, registration, verification resend, and password-reset endpoints must be protected against brute-force and credential-stuffing attacks (leveraging provider protections and/or Express rate limiting).
7. **Secret Hygiene:** Provider secret keys / service credentials must stay strictly on the Express backend (`backend/.env`, never committed to Git) and never be bundled into the Vite frontend.
8. **Error Handling:** Authentication errors returned to clients must avoid leaking internal stack traces, database errors, or sensitive token details.

---

## 5. Expected User Scale

- **Initial Cohort:** **50–100 users** (primarily students).
- **Traffic Profile:** Low sustained throughput with small concurrent classroom or workshop bursts (e.g., 10–30 concurrent users loading traces or signing in around the same time).
- **Free-Tier / Pricing Fit:** At 50–100 Monthly Active Users (MAU), virtually all major managed authentication providers comfortably fit within free or entry-level tiers, making developer velocity and integration simplicity higher-priority criteria than per-MAU cost optimization at launch.
- **Growth Headroom:** Architecture should tolerate scaling into the low thousands of users without requiring a rewrite of core Express authorization middleware.

---

## 6. Constraints and Assumptions

### Constraints
1. **Limited Custom Auth Capacity:** Engineering bandwidth for building and maintaining custom authentication infrastructure (salted hashing, email delivery pipelines, token rotation, brute-force protection) is limited. **Managed authentication is strongly preferred.**
2. **Vendor Lock-In Tolerance:** Vendor lock-in is acceptable when the chosen service substantially reduces implementation time and ongoing security maintenance.
3. **Existing Stack Compatibility:** Any solution must integrate cleanly with a **React 18 + Vite** SPA frontend and an **Express 5 + Node.js (TypeScript/ESM)** backend.
4. **No Provider Selected Yet:** This document strictly captures requirements; provider evaluation and final selection will occur in a subsequent Authentication ADR.

### Assumptions
1. **Email Delivery Availability:** The selected managed authentication service (or an attached transactional email integration) will handle sending verification and password-reset emails reliably without requiring DSA Vision to operate a custom SMTP server from scratch.
2. **Public vs. Authenticated Experience:** Core algorithm visualization (`/api/traces`) may either remain accessible to guests with optional login or require sign-in depending on product gating decisions (tracked in Open Questions below).
3. **Database Co-existence:** Even with a managed auth provider, DSA Vision will eventually need an application data store (or provider metadata) if user-owned learning progress, saved inputs, or admin controls are added.

---

## 7. Open Questions for the Authentication ADR

The upcoming Architecture Decision Record (ADR) should resolve the following design questions before implementation begins:

1. **Provider Selection:** Which managed authentication provider best fits our React + Express stack, supports email/password + verification + password reset + persistent sessions at launch, and makes Google/GitHub OAuth, MFA, and `student`/`admin` roles straightforward in Phase 2+?
2. **Public vs. Gated Visualization Access — RESOLVED (2026-12-07):**
   - **Decision:** Anonymous visitors and authenticated users can browse published problems (`public.problems` where `is_published = true`) and public algorithm visualizations. Personal progress (`public.user_progress`), profile management (`public.profiles`), and future personalized features require authenticated accounts. Unpublished problems remain inaccessible to both anonymous visitors and ordinary authenticated users.
   - **Security Qualifications:**
     - Email verification must be enforced through Supabase Auth configuration and verified during testing; `auth.uid()` alone does not establish email verification.
     - Supabase **Anonymous Sign-Ins** must remain disabled so the `authenticated` database role strictly represents real signed-in accounts.
     - Public `/api/traces` endpoints must expose only published visualization data.
     - `service_role` remains restricted exclusively to trusted server-side administrative operations.
3. **Session & Token Mechanism:** Will the frontend authenticate to the Express API via HTTP-only session cookies or short-lived Bearer JWTs (with refresh tokens for "Remember me"), and how does that interact with Vite's `/api` dev proxy and production deployment?
4. **Role Storage & Enforcement:** Will the `student` (and future `admin`) role be stored in the managed provider's custom claims/metadata, in an application database, or synchronized via webhooks?
5. **Local Development & Automated Testing:** How will developers run the app locally (`localhost:5173` / `localhost:3001`) and run automated backend/frontend Vitest suites (`api.test.ts`, hooks tests) cleanly without brittle external network dependencies?
6. **Transactional Email Configuration:** Does the chosen provider's built-in email sender suffice for 50–100 initial users, or is a custom domain + DNS/DKIM/SPF configuration required prior to launch to avoid spam filtering on verification and reset emails?
