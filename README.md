# CareLoop

**AI structures the data. Deterministic code makes the safety decision. A human approves the plan.**

CareLoop is a post-discharge patient care and risk-triage application. Doctors register or sign in, enroll their own patients, convert hospital discharge summaries into structured care plans with Gemini, review and approve them, monitor daily patient check-ins and per-dose medicine adherence, receive RED alert emails, contact patients, generate printable follow-up reports, and rely on an automatic 24-hour day-advance scheduler.

## Architecture

- **Frontend (`/client`)**: React + Vite + Tailwind CSS + React Router (mobile-first patient portal, desktop doctor triage dashboard & printable follow-up reports).
- **Backend (`/server`)**: Node.js + Express + SQLite (`better-sqlite3`) + Zod validation + JWT auth + `express-rate-limit` + `nodemailer` + `node-cron`.
- **AI Extraction (`server/src/services/geminiService.js`)**: Uses `@google/genai` with structured JSON output (`responseSchema`), low temperature (`0.2`), Zod validation + single retry on validation failure, and automatic mock fallback when `USE_MOCK_GEMINI=true` or the API fails. API keys stay strictly on the server.
- **Deterministic Rules Engine (`server/src/rules/engine.js` & `rules.json`)**: Pure JavaScript evaluating declarative JSON rules (`all`/`any` combinators; `equals`, `gte`, `lte`, `gt`, `lt` operators). Highest triggered level wins (`red > yellow > green`).
- **24-Hour Day Advance Scheduler (`server/src/services/dayAdvanceService.js` & `scheduler.js`)**: Runs via `node-cron` every minute and catches up on server startup. Records missed check-ins (raising a RED alert on a 2-day missed streak), generates the next day's `medicine_doses` rows, marks plans `completed` when the follow-up period ends (default 14 days), and shares the same code path with the demo **Simulate Next Day** button.

## Prerequisites

- Node.js 22+
- npm

## Setup & Run

1. Install dependencies from the repository root:
   ```bash
   npm install
   ```
2. Configure `.env` at the repository root (copy `.env.example` if needed):
   - `GEMINI_API_KEY` — Google Gemini API key (optional when `USE_MOCK_GEMINI=true`)
   - `GEMINI_MODEL` — Gemini Flash model name (e.g. `gemini-2.5-flash`)
   - `JWT_SECRET` — Secret used to sign session JWTs
   - `PORT` — Backend port (default `3001`)
   - `USE_MOCK_GEMINI` — Set `true` for offline/guaranteed mock extraction, `false` for live Gemini
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` — Optional SMTP settings for real alert/patient emails (if blank, emails are logged safely to the server console and marked `logged`)
   - `ALERT_FROM_EMAIL` — Sender address for alert emails (default `alerts@careloop.test`)
   - `APP_BASE_URL` — Base frontend URL included in alert emails (default `http://localhost:5173`)
3. Start both backend and frontend dev servers:
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:3001`
   - The SQLite database (`server/data/careloop.db`) auto-seeds on first boot. To reset demo data at any time:
     ```bash
     npm run seed
     ```
4. Run all unit tests (rules engine + automatic day advance):
   ```bash
   npm test
   ```

## API Endpoints

- **Auth**: `POST /api/auth/login`, `POST /api/auth/register-doctor` (rate-limited), `GET /api/auth/me`
- **Patients (Doctor, tenant-isolated)**: `GET /api/patients`, `POST /api/patients`, `GET /api/patients/:id/checkins`, `POST /api/patients/:id/contact`, `GET /api/patients/:id/report`
- **Plans (Doctor, tenant-isolated)**: `GET /api/plans/sample-summary`, `POST /api/plans/extract`, `POST /api/plans/extract-image` (multipart `image`, max 8 MB JPEG/PNG/WebP/PDF, memory-only, rate-limited), `GET /api/plans/:id`, `PUT /api/plans/:id`, `POST /api/plans/:id/approve`
- **Alerts (Doctor, tenant-isolated)**: `GET /api/alerts`, `POST /api/alerts/:id/acknowledge`
- **Patient Portal**: `GET /api/my/plan`, `PUT /api/my/doses/:id`, `PUT /api/my/instructions/:index`, `POST /api/my/checkins`
- **Demo**: `POST /api/demo/simulate-next-day`

## Demo Accounts

All seeded accounts share the password **`demo1234`** (quick-fill buttons are on the login screen):

| Role | Name | Email | Pre-seeded State |
| :--- | :--- | :--- | :--- |
| Doctor | Dr. Ayesha Khan | `doctor@careloop.test` | Owns Ali, Sara, and Bilal |
| Patient | Bilal Hussain | `bilal@careloop.test` | No care plan yet (used for live demo) |
| Patient | Sara Ahmed | `sara@careloop.test` | Approved pneumonia plan + 1 **Yellow** check-in |
| Patient | Ali Raza | `ali@careloop.test` | Approved cardiac stent plan + 2 **Green** check-ins |

## Live Demo Script

1. **Doctor Sign Up & Tenancy (Optional)**: Click **Create a doctor account** on the login screen, sign up as a new doctor, click **+ Add Patient** to enroll a patient with an auto-generated one-time password, and notice Dr. Ayesha's patients are isolated from the new doctor.
2. **Discharge Extraction & Approval (Text or Image)**: Sign in as `doctor@careloop.test`, click **Create plan** for **Bilal**, toggle between **Paste text** (click **Load sample summary** &rarr; **Extract with Gemini**) or **Upload image** (upload a prescription JPEG/PNG/WebP/PDF &rarr; **Extract from Image**). On the review screen, low-confidence medicines are highlighted in yellow with **Please verify** and block approval until confirmed or edited; click **Approve and send to patient**.
3. **Per-Dose Checklist & Check-in**: Sign in as `bilal@careloop.test`, check off time-sorted per-dose medicines and care instructions (refresh to confirm persistence), see the `Day 1, next day starts in HH:MM` countdown, and submit a check-in with **fever** and **wound redness** (`RED`).
4. **Red Alert, Contact & Report**: Sign back in as `doctor@careloop.test`. See the **Unread Red Alert** banner (and server console email log), Bilal sorted to the top in **RED**, click **Contact patient** to send/log a follow-up, acknowledge the alert, and open **Report** &rarr; **Print / Save as PDF**.
5. **Simulate Next Day**: Click **Simulate Next Day** on the dashboard to advance active plans through the same 24h day-advance engine (recording missed check-ins if unsubmitted and creating the next day's doses).

## Production & Railway Deployment

CareLoop runs as a single Node.js service in production (`npm run build && npm start`), serving the compiled React app from `client/dist` alongside `/api/*` and the 24-hour `node-cron` scheduler.

1. **Configuration included**:
   - `railway.json` sets `buildCommand` (`npm install && npm run build`), `startCommand` (`npm start`), and `healthcheckPath` (`/api/health`).
   - `server/src/config.js` automatically stores SQLite at `$RAILWAY_VOLUME_MOUNT_PATH/careloop.db` when a Railway Volume is mounted (or uses `DB_PATH`).
2. **Deploy steps on Railway**:
   - Install Railway CLI (`npm install -g @railway/cli`) and authenticate (`railway login`), or connect a GitHub repo in the Railway dashboard.
   - Attach a **Persistent Volume** mounted at `/data` so `careloop.db` persists across redeploys.
   - Set environment variables in Railway:
     - `JWT_SECRET` (strong random secret)
     - `USE_MOCK_GEMINI=true` (or `false` with a valid `GEMINI_API_KEY` and `GEMINI_MODEL=gemini-2.5-flash`)
     - `APP_BASE_URL=https://<your-service>.up.railway.app`
     - Optional SMTP vars (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `ALERT_FROM_EMAIL`)
   - Run `railway up` (or push to your connected GitHub branch).

