# Dr. Ella Santos, DMD — Dental Appointment Site

A mobile-first, motion-rich dental appointment website with **multi-clinic scheduling**, **instant slot locking on proof-of-payment upload**, and a **password-protected dentist admin portal**.

Built to run **locally first** with zero cost, with a zero-rewrite path to **GitHub → Cloudflare + Turso**.

## Stack (100% Free & Open Source)
- **Frontend (`apps/web`):** React 19, Vite, TypeScript, Tailwind CSS v4, **Motion**, **GSAP + ScrollTrigger**, **Lenis**, Lucide icons
- **Backend (`apps/api`):** Hono, `@libsql/client`, Zod, Vitest
- **Database:** Local SQLite (`file:./data/local.db`) via libSQL → swap to **Turso** (`libsql://...`) on deploy
- **Proof Storage:** Local disk (`./data/uploads`) behind a `ProofStorage` adapter (swap to Cloudflare R2 on deploy)

## Run Locally

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` (already created for local dev) and adjust `ADMIN_PASSWORD` if desired.
3. Start both API (`:3001`) and frontend (`:5173`):
   ```bash
   npm run dev
   ```
4. Open:
   - **Public booking site:** `http://localhost:5173`
   - **Dentist admin portal:** `http://localhost:5173/admin` (default local password: `change-me-local` from `.env`)

## Customize Doctor & Clinic Info
- Doctor name, bio, credentials, and default payment fallback live in `apps/web/src/config/clinic.ts`.
- Clinics she attends, per-clinic addresses, GCash/payment details, weekly working hours, blocked dates, and dental services can all be edited directly inside **`/admin`**.

## Scripts
- `npm run dev` — runs API + web app together
- `npm test` — runs database, slot-locking, security, and API integration tests
- `npm run build` — typechecks API and builds production web bundle

## Future Deployment Path (GitHub → Cloudflare + Turso)
1. **Create a Turso database:** `turso db create ella-dental` and generate an auth token.
2. **Push this repo to GitHub.**
3. **Deploy to Cloudflare:**
   - Set environment variables: `DATABASE_URL` (your `libsql://...` URL), `DATABASE_AUTH_TOKEN`, and a strong `ADMIN_PASSWORD`.
   - Swap `createLocalProofStorage` in `apps/api/src/index.ts` for a Cloudflare R2 implementation of `ProofStorage` (`save`, `get`, `delete`).
   - Deploy `apps/web/dist` to Cloudflare Pages / Workers Static Assets and `apps/api` Hono app to Cloudflare Workers.
