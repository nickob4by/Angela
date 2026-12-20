# Dental Appointment Site Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a mobile-first, motion-rich dental appointment website with immediate slot-locking upon proof-of-payment upload and a password-protected dentist admin portal, running locally first on libSQL/SQLite with a zero-rewrite path to GitHub → Cloudflare + Turso.

**Architecture:** Local monorepo with `apps/api` (Hono + TypeScript + `@libsql/client` + Zod) and `apps/web` (Vite + React + TypeScript + Tailwind CSS + Motion + GSAP/ScrollTrigger + Lenis). Local dev runs both processes via one root `npm run dev` command with Vite proxying `/api/*` to the Hono server. A storage adapter wraps proof-of-payment image reads/writes so local disk swaps cleanly to Cloudflare R2 later, and `@libsql/client` connects to `file:./data/local.db` locally or Turso in production via environment variables.

**Tech Stack:** Node.js, npm workspaces, TypeScript, Hono, `@hono/node-server`, `@libsql/client`, Zod, Vitest, Vite, React 19, React Router, Tailwind CSS v4, `motion`, `gsap`, `lenis`, `lucide-react`.

**Spec:** `docs/superpowers/specs/2026-12-20-dental-appointment-site-design.md`

## Global Constraints
- Must run completely locally first before deploying.
- All libraries, fonts, and tooling must be free and open source.
- Zero-rewrite path to **GitHub → Cloudflare + Turso**: use `@libsql/client` (no native-only SQLite drivers) and Hono (portable to Cloudflare Workers).
- Mobile-first UX designed at 390px viewport first, scaling cleanly to tablet and desktop, with ≥44px tap targets.
- Motion uses GPU-friendly `transform`/`opacity` animations and respects `prefers-reduced-motion`.
- Slot locking enforced at database level with a partial unique index on `(appointment_date, start_time) WHERE status IN ('pending', 'confirmed')`.
- Proof-of-payment screenshots must NOT be publicly accessible; serve only through auth-gated `GET /api/admin/proofs/:key`.
- Uses the edited white-coat portrait (`dentist_studio_portrait_1797737846868.jpg`) placed at `apps/web/public/images/dentist-portrait.jpg`.

## Review Focus
- **Concurrent double-booking:** Two simultaneous `POST /api/appointments` requests for the same date+time must let exactly one succeed (`201`) and return `409 Conflict` to the second.
- **Rejected/cancelled slot reuse:** Rejecting or cancelling a `pending`/`confirmed` appointment must allow a new patient to book that exact date+time slot again.
- **Malformed or oversized proof uploads:** Uploading a non-image file (e.g., `.txt`/`.html`/SVG) or a file >5 MB must be rejected with `400`/`413` without leaving orphan files on disk.
- **Path traversal on proof retrieval:** Calling `GET /api/admin/proofs/../../etc/passwd` must return `400`/`404` and never read outside the uploads directory.
- **Unauthenticated admin access:** Calling any `/api/admin/*` route (except `/login`) without a valid session token must return `401 Unauthorized`.

---

### Task 1: Workspace Scaffold, Portrait Asset & Env Config

**Files:**
- Create: `package.json`, `.gitignore`, `.env.example`, `apps/api/package.json`, `apps/api/tsconfig.json`, `apps/web/package.json`, `apps/web/tsconfig.json`, `apps/web/vite.config.ts`, `apps/web/index.html`
- Create: `apps/web/public/images/dentist-portrait.jpg` (copied from artifact `dentist_studio_portrait_1797737846868.jpg`)

**Interfaces:**
- Produces: Root `npm run dev` (starts API on `:3001` and Web on `:5173` with `/api` proxy), `npm test` (runs API tests), `npm run build` (typechecks and builds web + api).

- [ ] **Step 1:** Create root `package.json` with workspaces (`apps/api`, `apps/web`), scripts (`dev`, `dev:api`, `dev:web`, `build`, `test`), `.gitignore`, and `.env.example` documenting `DATABASE_URL=file:./data/local.db`, `DATABASE_AUTH_TOKEN=`, `ADMIN_PASSWORD=change-me-local`, `UPLOAD_DIR=./data/uploads`, `PORT=3001`.
- [ ] **Step 2:** Copy `/home/nickopgs/.gemini/antigravity/brain/4992001a-7038-42e7-90f0-0fc0cb49f8d2/dentist_studio_portrait_1797737846868.jpg` into `apps/web/public/images/dentist-portrait.jpg`.
- [ ] **Step 3:** Scaffold `apps/api/package.json` (`hono`, `@hono/node-server`, `@libsql/client`, `zod`, `dotenv`, dev: `tsx`, `vitest`, `typescript`, `@types/node`) and `apps/web/package.json` (`react`, `react-dom`, `react-router-dom`, `motion`, `gsap`, `lenis`, `lucide-react`, dev: `vite`, `@vitejs/plugin-react`, `@tailwindcss/vite`, `tailwindcss`, `typescript`, `@types/react`, `@types/react-dom`).
- [ ] **Step 4:** Configure `apps/web/vite.config.ts` with Tailwind v4 plugin and `/api` proxy to `http://localhost:3001`.
- [ ] **Step 5:** Run `npm install` and verify clean install with zero errors.

---

### Task 2: Database Layer, Slot-Locking Schema & Proof Storage Adapter

**Files:**
- Create: `apps/api/src/db.ts`
- Create: `apps/api/src/schema.ts`
- Create: `apps/api/src/seed.ts`
- Create: `apps/api/src/storage.ts`
- Test: `apps/api/src/__tests__/db.test.ts`

**Interfaces:**
- Produces:
  - `createDb(url?: string, authToken?: string): Client`
  - `initSchema(db: Client): Promise<void>`
  - `seedDefaults(db: Client): Promise<void>`
  - `ProofStorage` interface: `{ save(key: string, data: Uint8Array, contentType: string): Promise<void>; get(key: string): Promise<{ data: Uint8Array; contentType: string } | null>; delete(key: string): Promise<void>; }`
  - `createLocalProofStorage(baseDir: string): ProofStorage`
  - `isSafeProofKey(key: string): boolean`

- [ ] **Step 1:** Write failing tests in `apps/api/src/__tests__/db.test.ts` verifying:
  - `initSchema` creates all 6 tables (`clinics`, `services`, `availability_rules`, `blocked_dates`, `appointments`, `admin_sessions`) and partial unique index `idx_active_slot`.
  - Inserting two `pending` appointments for the same `(appointment_date, start_time)`—even at different clinics—throws a unique constraint error.
  - Updating the first appointment to `rejected` or `cancelled` allows inserting a new `pending` appointment for the same `(appointment_date, start_time)`.
  - `isSafeProofKey` rejects `../secret`, `a/b.png`, and accepts safe UUID-based filenames like `550e8400-e29b-41d4-a716-446655440000.jpg`.
- [ ] **Step 2:** Run `npm test` and confirm tests fail (modules not yet implemented).
- [ ] **Step 3:** Implement `apps/api/src/schema.ts`, `apps/api/src/db.ts`, `apps/api/src/seed.ts` (2 sample clinics with distinct days so multi-clinic scheduling works out of the box, default dental services, 60-min slots), and `apps/api/src/storage.ts` (validating safe keys before path join, preventing traversal).
- [ ] **Step 4:** Run `npm test` and confirm all DB and storage tests pass.

---

### Task 3: Hono API (Public Booking + Auth-Gated Admin)

**Files:**
- Create: `apps/api/src/availability.ts`
- Create: `apps/api/src/auth.ts`
- Create: `apps/api/src/app.ts`
- Create: `apps/api/src/index.ts`
- Test: `apps/api/src/__tests__/api.test.ts`

**Interfaces:**
- Consumes: Task 2 (`createDb`, `initSchema`, `seedDefaults`, `ProofStorage`, `createLocalProofStorage`, `isSafeProofKey`).
- Produces: `createApp(deps: { db: Client; storage: ProofStorage; adminPassword: string }): Hono`.

- [ ] **Step 1:** Write failing tests in `apps/api/src/__tests__/api.test.ts` covering:
  - `GET /api/clinics` returns active clinics with their schedule summaries; `GET /api/services` returns seeded active services.
  - `GET /api/availability?clinicId=&date=YYYY-MM-DD` returns generated slots respecting that clinic's working hours, clinic-specific and global blocked dates/windows, and existing `pending`/`confirmed` appointments across all clinics.
  - `GET /api/availability/month?clinicId=&month=YYYY-MM` returns day summaries (`open` | `full` | `closed`).
  - `POST /api/appointments` with valid multipart fields (`clinicId`, `serviceId`, etc.) + PNG proof returns `201` with `reference_code` and `status: 'pending'`, immediately marking the slot `pending`.
  - Concurrent/duplicate `POST /api/appointments` for the same date+time (same clinic OR different clinic) returns `409`.
  - `POST /api/appointments` with non-image file (e.g., `text/html` / `.svg`) or >5 MB returns `400`/`413`.
  - Unauthenticated `GET /api/admin/appointments` and `GET /api/admin/proofs/:key` return `401`.
  - `POST /api/admin/login` with wrong password returns `401`; right password returns session token accepted via cookie or `Authorization: Bearer <token>`.
  - `PATCH /api/admin/appointments/:id` transitions status (`pending` → `confirmed`, `pending` → `rejected` freeing the slot again).
  - `GET /api/admin/proofs/:key` rejects path traversal (`../`) with `400`/`404` and streams saved image bytes for valid key.
  - Admin CRUD for clinics (including creating a new clinic with default weekly schedule rows), services, per-clinic availability rules, and blocked dates.
- [ ] **Step 2:** Run `npm test` and confirm API tests fail.
- [ ] **Step 3:** Implement `availability.ts`, `auth.ts`, `app.ts`, and `index.ts` (Node server entrypoint loading `.env`, initializing DB & seed data, mounting CORS for local dev).
- [ ] **Step 4:** Run `npm test` and confirm all tests pass.

---

### Task 4: Frontend Foundation, Config, Motion Primitives & Landing Page

**Files:**
- Create: `apps/web/src/config/clinic.ts` (centralized doctor name, clinic name, credentials, location, hours blurb, GCash/bank payment details)
- Create: `apps/web/src/index.css` (Tailwind v4 theme tokens: obsidian hero, royal plum/lilac accents, warm alabaster clinical surfaces, crisp typography)
- Create: `apps/web/src/components/SmoothScroll.tsx` (Lenis + GSAP ScrollTrigger sync, respects `prefers-reduced-motion`)
- Create: `apps/web/src/components/Navbar.tsx` (minimal mobile-first floating nav with smooth anchor links + subtle Admin link)
- Create: `apps/web/src/components/Hero.tsx` (full-bleed dark editorial hero with edited portrait, GSAP parallax/reveal, strong mobile composition, CTA to booking section)
- Create: `apps/web/src/components/AboutSection.tsx` (doctor summary, MMFC Doctor of Dental Medicine background, credentials, care philosophy)
- Create: `apps/web/src/components/ServicesSection.tsx` (live services loaded from `/api/services`, duration/price/deposit tags, tap-to-select jumping smoothly to booking)
- Create: `apps/web/src/components/MobileBookBar.tsx` (sticky thumb-friendly bottom CTA on mobile that hides when booking section is visible)

**Interfaces:**
- Consumes: `GET /api/services` (types in `apps/web/src/types.ts`).
- Produces: Clean landing page sections + `onSelectService(serviceId: string)` callback flowing into Task 5.

- [ ] **Step 1:** Set up `apps/web/index.html` (Google Fonts: *Cormorant Garamond* or *Plus Jakarta Sans* + *DM Sans*, mobile viewport meta, theme-color) and `apps/web/src/index.css` with semantic design tokens and reduced-motion rules.
- [ ] **Step 2:** Create `apps/web/src/types.ts`, `apps/web/src/lib/api.ts`, and `apps/web/src/config/clinic.ts` (single place to update real clinic name, doctor name, address, and GCash/bank details).
- [ ] **Step 3:** Build `SmoothScroll.tsx`, `Navbar.tsx`, `Hero.tsx` (using `/images/dentist-portrait.jpg` with seamless radial dark backdrop blend so edges never look boxed), `AboutSection.tsx`, `ServicesSection.tsx`, and `MobileBookBar.tsx`.

---

### Task 5: Mobile-First Availability Calendar & Booking Flow

**Files:**
- Create: `apps/web/src/components/BookingSection.tsx`
- Create: `apps/web/src/components/BookingSuccess.tsx`
- Create: `apps/web/src/pages/LandingPage.tsx`
- Modify: `apps/web/src/App.tsx`, `apps/web/src/main.tsx`

**Interfaces:**
- Consumes: `GET /api/availability/month`, `GET /api/availability?date=`, `POST /api/appointments` (`multipart/form-data`).
- Produces: Complete `/` route with end-to-end slot inspection, proof-of-payment upload (camera/gallery friendly), instant `pending` lock confirmation receipt, and graceful `409 Conflict` refresh if a slot is grabbed concurrently.

- [ ] **Step 1:** Build `BookingSection.tsx` with clean mobile-first flow (inline on the page, animated with Motion `AnimatePresence`):
  1. Clinic location selector (shows address & schedule days for each clinic she attends) + service selector (pre-selectable from Services cards).
  2. Interactive monthly calendar with dot indicators (`open` / `full` / `closed` for the selected clinic) + large 44px+ time-slot pills clearly distinguishing **Available**, **Pending Hold**, **Booked**, and **Blocked**.
  3. Patient details form + clinic-specific (or default) GCash/bank deposit instructions card + image proof upload (`accept="image/*"`, live thumbnail preview, 5 MB client-side check).
  4. Submit → handles `201` (shows `BookingSuccess` with reference code, clinic location & summary) or `409` (shows clear message and refreshes open slots).
- [ ] **Step 2:** Wire `LandingPage.tsx` and `App.tsx` with React Router (`/` and `/admin`).

---

### Task 6: Mobile-Friendly Dentist Admin Dashboard (`/admin`)

**Files:**
- Create: `apps/web/src/pages/AdminPage.tsx`
- Create: `apps/web/src/components/admin/AdminLogin.tsx`
- Create: `apps/web/src/components/admin/AppointmentsPanel.tsx`
- Create: `apps/web/src/components/admin/ProofModal.tsx`
- Create: `apps/web/src/components/admin/ClinicsPanel.tsx`
- Create: `apps/web/src/components/admin/SchedulePanel.tsx`
- Create: `apps/web/src/components/admin/ServicesPanel.tsx`

**Interfaces:**
- Consumes: All `/api/admin/*` endpoints.
- Produces: Password-protected `/admin` portal optimized for both phone and desktop.

- [ ] **Step 1:** Build `AdminLogin.tsx` with password input, error states, and clean dark/plum clinic branding.
- [ ] **Step 2:** Build `AppointmentsPanel.tsx` and `ProofModal.tsx`: KPI summary strip (Today, Pending Review, Confirmed, Total), status + **clinic** filter pills, responsive card list on mobile / table on desktop showing clinic location, one-click **View Proof** lightbox loading auth-gated `/api/admin/proofs/:key`, and **Approve** / **Reject** / **Complete** actions with immediate UI & KPI refresh.
- [ ] **Step 3:** Build `ClinicsPanel.tsx` (add/edit/toggle clinics she attends: name, address, phone, map URL, payment instructions), `SchedulePanel.tsx` (clinic selector + per-clinic weekly hours toggle/edit + block/unblock specific dates or time ranges for one or all clinics), and `ServicesPanel.tsx` (add/edit/toggle clinic services).
- [ ] **Step 4:** Wire `AdminPage.tsx` with session check, logout, and smooth animated tab switching.

---

### Task 7: Verification, Visual Inspection & Deployment Guide

**Files:**
- Create: `README.md` (local setup + exact GitHub → Cloudflare + Turso deployment guide)

- [ ] **Step 1:** Run `npm test` (verify all API/DB/storage tests pass).
- [ ] **Step 2:** Run `npm run build` (verify zero TypeScript or Vite build errors).
- [ ] **Step 3:** Start local server (`npm run dev`), verify live booking + proof upload + slot locking + admin login/approve/reject flow, and inspect rendered mobile (`390x844`) and desktop (`1440x900`) screenshots via `obscura` MCP.
- [ ] **Step 4:** Document exact commands and env vars in `README.md` so pushing to GitHub and connecting **Turso** + **Cloudflare** later is effortless.
