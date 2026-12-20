# Dental Appointment Site — Design Spec

**Date:** 2026-12-20
**Workspace:** `/home/nickopgs/Ella Project`
**Status:** Approved (incorporating mobile-first requirement)

## 1. Intent & Why

Build a modern, premium, **mobile-first** motion website for a dentist client that lets patients learn about her, browse her services, inspect open appointment schedules, and book a slot effortlessly from their phone with proof-of-payment upload—plus a separate mobile-friendly dentist admin dashboard to manage bookings, verify proof of payments, and control clinic availability. Everything runs locally first for zero cost, with a zero-rewrite path to **GitHub → Cloudflare + Turso**.

## 2. Goals, Non-Goals & Anti-Goals

### Goals
- **Public landing page (`/`):**
  - Hero featuring the edited dentist studio portrait (white lab coat over charcoal-plum scrub top on a dark charcoal backdrop) with smooth parallax/entrance motion.
  - Dentist summary / background section (education: Doctor of Dental Medicine, Mindanao Medical Foundation College, credentials, philosophy of care).
  - Services offered section with pricing ranges/durations and smooth staggered reveals.
  - Live available schedules view & inline booking section below: patient picks a **clinic location**, service, date, and open time slot, fills in contact details, uploads a proof-of-payment screenshot (e.g., GCash / bank transfer), and submits.
  - **Immediate slot locking (cross-clinic):** Submitting a booking with proof of payment immediately marks the slot as `pending` in the database across *all* her clinics so she can never be double-booked at two locations at the same date and time.
  - Booking confirmation state with a reference code, chosen clinic location, and clear next steps ("Pending dentist verification").
- **Dentist Admin Page (`/admin`):**
  - Protected by a simple password login (session cookie / bearer token).
  - Dashboard overview (Today's Appointments, Pending Reviews, Confirmed, Cancelled/Rejected).
  - Appointment queue & table with status and **clinic** filters (`pending`, `confirmed`, `completed`, `rejected`, `cancelled`).
  - Proof-of-payment viewer (click to open full-resolution screenshot in a modal/lightbox) with one-click **Approve → `confirmed`** and **Reject → `rejected`** (releasing the slot back to open).
  - **Multi-clinic management:** Add, edit, and toggle the different clinics she attends (name, address, phone, optional map link, and clinic-specific payment/GCash notes).
  - **Per-clinic schedule & clinic admin controls:** Set working hours/days for each clinic, block specific dates or time slots (breaks, holidays, or clinic-specific closures), and add/edit/toggle services.
- **Visual, Motion & Mobile-First Craft:**
  - **Mobile-first UX** designed for 390px phone viewports first and scaled cleanly to tablet and desktop.
  - Thumb-friendly tap targets (≥44px), a sticky mobile bottom "Book Appointment" bar that hides once the booking section is in view, swipeable/compact horizontal service & date strips where appropriate, and direct phone gallery/camera upload (`accept="image/*"`) for GCash/bank proof-of-payment screenshots.
  - Mobile-ready `/admin` view so the dentist can review proof screenshots and approve/reject bookings smoothly from her phone as well as desktop.
  - Free, open-source motion stack: **Motion (Framer Motion)**, **GSAP + ScrollTrigger**, and **Lenis** smooth scrolling—using GPU-friendly `transform`/`opacity` animations for 60fps on mobile and honoring `prefers-reduced-motion`.
  - Cohesive palette anchored by the portrait: dark obsidian/charcoal hero blending into the studio backdrop, royal plum/lilac accents echoing dental regalia, transitioning smoothly into airy warm-white clinical sections.
- **Zero-rewrite future deployment:**
  - Local dev uses a local SQLite file via **`@libsql/client`** (`file:local.db`) and local disk storage for payment proofs.
  - Production swaps to **Turso** (`DATABASE_URL` + `DATABASE_AUTH_TOKEN`) on **Cloudflare Workers + Static Assets** (with proof-of-payment storage abstracted behind a small storage adapter so Cloudflare R2 drops in cleanly).

### Non-Goals (for v1)
- Online payment gateway checkout (Stripe/PayMongo webhooks)—manual proof-of-payment screenshot upload is the intended workflow.
- Multi-dentist scheduling (supports **one dentist practicing across multiple clinic locations**).
- Automated SMS/email notifications (can be added later via Cloudflare Email Routing or Resend).
- Patient accounts/login (patients book as guests and receive a booking reference).

### Anti-Goals
- **No double-booking race conditions:** Enforce slot uniqueness at the database level so two simultaneous submissions for the same date+time cannot both succeed.
- **No generic blue-and-white template look:** Keep the editorial studio mood established by the portrait.
- **No paid tools, MCPs, or locked-in SaaS.**

## 3. Constraints
- Must run completely **locally first** before deploying.
- All libraries and tooling must be **free and open source**.
- Must be ready for **GitHub → Cloudflare + Turso** deployment without rewriting the API or schema.

## 4. Approaches Considered

1. **Vite + React + Tailwind + Motion/GSAP/Lenis + Hono API + `@libsql/client` (Chosen)**
   - *Pros:* Fast local dev; Hono runs identically on Node locally and on Cloudflare Workers later; `@libsql/client` reads a local `file:local.db` now and connects to Turso in production with just env vars; real DB uniqueness constraints for slot locking; clean static build for Cloudflare.
   - *Cons:* Two lightweight modules (`frontend` + `api`), unified with a single dev command and Vite proxy.
2. **Next.js (App Router) + SQLite/Turso**
   - *Pros:* Single framework with built-in API routes.
   - *Cons:* Heavier local footprint and extra adapter complexity on Cloudflare Workers.
3. **Frontend-only prototype (`localStorage`)**
   - *Pros:* Fastest UI preview.
   - *Cons:* Not a real multi-user booking system; would require a full backend rewrite before real use.

## 5. Architecture & Data Model

### Project Layout (local-first monorepo)
- `apps/web` — Vite + React + TypeScript + Tailwind CSS + Motion + GSAP + Lenis + Lucide icons.
  - `/` — Public landing page (Hero → About/Background → Services → Availability & Booking → Footer).
  - `/admin` — Dentist portal (Login → Overview → Appointments & Proof Review → Schedule/Services Admin).
- `apps/api` — Hono + TypeScript + `@libsql/client` + Zod validation.
  - Runs on Node locally (serves `/api/*` and local uploaded proof images with auth check).
  - Keeps a clean storage interface (`saveProof`, `getProof`) so local disk (`./data/uploads`) swaps to Cloudflare R2 on deploy.
- Root `package.json` with a single `npm run dev` script to start both web and api together.

### Database Schema (libSQL / SQLite → Turso)
- `clinics`: `id`, `name`, `address`, `phone`, `map_url` (nullable), `payment_instructions` (nullable), `is_active`, `sort_order`.
- `services`: `id`, `name`, `description`, `duration_minutes`, `price_php`, `deposit_php`, `is_active`, `sort_order`.
- `availability_rules`: `id`, `clinic_id` (FK), `day_of_week` (0–6), `start_time` (`HH:MM`), `end_time` (`HH:MM`), `slot_interval_minutes`, `is_open`.
- `blocked_dates`: `id`, `clinic_id` (nullable FK — null blocks all clinics), `date` (`YYYY-MM-DD`), `reason`, `start_time` (nullable for full-day block), `end_time` (nullable).
- `appointments`: `id`, `reference_code` (unique), `clinic_id` (FK), `service_id` (FK), `patient_name`, `patient_email`, `patient_phone`, `appointment_date` (`YYYY-MM-DD`), `start_time` (`HH:MM`), `status` (`pending` | `confirmed` | `completed` | `rejected` | `cancelled`), `notes`, `payment_proof_key`, `payment_reference`, `created_at`, `updated_at`.
  - **Cross-Clinic Slot Lock Constraint:** Partial unique index `CREATE UNIQUE INDEX idx_active_slot ON appointments(appointment_date, start_time) WHERE status IN ('pending', 'confirmed');` — prevents the dentist from being double-booked at the same date & time even across different clinics, while allowing a rejected/cancelled slot to be booked again.
- `admin_sessions`: `token` (PK), `created_at`, `expires_at`.

### API Endpoints
- **Public**
  - `GET /api/clinics` — Active clinic locations with their weekly schedule summary.
  - `GET /api/services` — Active services.
  - `GET /api/availability?clinicId=&date=YYYY-MM-DD` — Returns generated slots for that clinic with status (`open` | `blocked` | `pending` | `confirmed`).
  - `GET /api/availability/month?clinicId=&month=YYYY-MM` — Calendar day indicators for that clinic (`open` | `full` | `closed`).
  - `POST /api/appointments` (`multipart/form-data`) — Validates fields, `clinicId`, `serviceId`, & proof image (PNG/JPG/WebP, max 5 MB), saves proof, inserts `pending` appointment atomically, returns `409 Conflict` if slot is already taken at any clinic.
- **Admin (auth required)**
  - `POST /api/admin/login` / `POST /api/admin/logout` — Checks `ADMIN_PASSWORD` env var, issues secure session cookie/token.
  - `GET /api/admin/appointments` — Filterable list (by status and `clinicId`) + counts.
  - `PATCH /api/admin/appointments/:id` — Approve (`confirmed`), Reject (`rejected`), Complete (`completed`), or Cancel (`cancelled`).
  - `GET /api/admin/proofs/:key` — Auth-gated proof-of-payment image streaming (not publicly exposed!).
  - `GET / POST / PUT / DELETE /api/admin/clinics` — Manage clinics the dentist attends (name, address, phone, map URL, payment notes, active toggle).
  - `POST / PUT / DELETE /api/admin/services` — Manage services.
  - `GET / PUT /api/admin/availability-rules` — View/update weekly working hours per `clinicId`.
  - `GET / POST / DELETE /api/admin/blocked-dates` — Block/unblock dates or time windows (for a specific clinic or all clinics).

## 6. Builder Defaults (Easy to Swap Later)
- **Identity & Copy:** Placeholder clinic name, doctor display name (`Dr. Ella Santos, DMD` — replaceable in one config file), location, phone, and GCash/bank payment instructions until client details are provided.
- **Clinic Hours Default:** Mon–Sat, 9:00 AM–5:00 PM, 60-minute slots, Sunday closed.
- **Local Admin Password:** Configured in `.env` (`ADMIN_PASSWORD`, with a clear dev default documented in `.env.example`).
- **Portrait Asset:** Uses the edited studio portrait (`dentist_studio_portrait_1797737846868.jpg`) copied into `apps/web/public/images/dentist-portrait.jpg`.
