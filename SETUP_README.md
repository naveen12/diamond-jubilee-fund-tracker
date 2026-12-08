# Setup & Deployment Guide — School Diamond Jubilee Fund Management Portal

This step-by-step handbook is written so that **anyone—even a first-time user with no prior cloud setup experience—can deploy, configure, and run this entire application from scratch** using 100% cloud-hosted services.

---

## 1. Architecture Overview

```text
[ Alumni / Committee Browser & Mobile PWA ]
       │                                  │
       │ Real-time Data & Auth            │ POST /api/extract-upi-receipt
       ▼                                  ▼
[ Firebase Firestore / Supabase ]   [ Express App Server (server.ts, Port 3000) ]
       ▲                                  │ (Server-side GEMINI_API_KEY)
       │ Midnight IST Daily Backup        ▼
[ GitHub Actions Cron Workflow ]    [ Gemini Vision API (UPI UTR Extraction) ]

Optional Cloud Backend Stack (for Standalone Supabase + Render Deployments):
[ Python FastAPI Backend (Render) ] ──► [ Zero-Cost Auth: Admin Approval Only OR Free Supabase Email OTP ]
```

### Supported Deployment Modes
1. **AI Studio / Full-Stack Node.js + Firebase Mode (Active Default)**:
   - Runs `server.ts` (Express + Vite on Port 3000) serving both the React PWA and the server-side `/api/extract-upi-receipt` Gemini Vision route.
   - Persists all contributions, expenses, deletion requests, signup approvals, custom branding/UPI settings, and immutable `auditLogs` in **Firebase Firestore** with **Firebase Authentication**.
2. **Standalone Supabase + Render + Vercel Mode (Included Cloud Stack)**:
   - Uses `supabase/schema.sql` (PostgreSQL + RLS + `receipts` Storage), `backend/` (Python 3.11 FastAPI on Render for zero-cost auth + Excel/PDF exports), `frontend/` (React + Vite PWA), and `.github/workflows/daily_backup.yml` (automated midnight IST backups).

### Free / Cloud Accounts You Will Need (₹0 SMS / WhatsApp Cost)
1. **GitHub** ([github.com](https://github.com)) — hosts your code and runs daily automated backups.
2. **Google AI Studio / Gemini API** ([aistudio.google.com](https://aistudio.google.com)) — provides `GEMINI_API_KEY` for automatic UPI screenshot UTR extraction (stays strictly server-side).
3. **Firebase** ([console.firebase.google.com](https://console.firebase.google.com)) **OR Supabase** ([supabase.com](https://supabase.com)) — hosts your live database, auth, storage, and optional free Email OTP.
4. **Render** ([render.com](https://render.com)) *(optional, for Python FastAPI backend)* — hosts `backend/`.
5. **Vercel** ([vercel.com](https://vercel.com)) or **Cloud Run** — hosts your web server / PWA frontend.
6. **No Paid SMS / WhatsApp Gateway Required**: MSG91 and Twilio have been completely removed—Committee registration works at **₹0 cost** via **Admin Approval Only** or **Free Supabase Email OTP**.

---

## 2. Master Checklist of URLs, API Keys & Secrets

Use this table as your setup checklist. Every key is explained step-by-step below.

| Variable Name | Where to Put It | Where to Collect / Generate It | Public or Secret? |
| :--- | :--- | :--- | :---: |
| `GEMINI_API_KEY` | Node App Server (`.env`, Cloud Run / AI Studio Secrets) | [Google AI Studio → API Keys](https://aistudio.google.com/apikey) — powers server-side UPI screenshot UTR extraction (`/api/extract-upi-receipt`) | **SECRET — Server-side only! NEVER use `VITE_` prefix!** |
| `APP_URL` | Node App Server (`.env`, Cloud Run) | Your live app URL (e.g., `https://your-school-jubilee.run.app`) | Config |
| `VITE_SUPABASE_URL` | Frontend (`frontend/.env`, Vercel) | Supabase Dashboard → **Project Settings → API → Project URL** | Public |
| `VITE_SUPABASE_ANON_KEY` | Frontend (`frontend/.env`, Vercel) | Supabase Dashboard → **Project Settings → API → `anon` `public` key** | Public (RLS protected) |
| `VITE_API_BASE_URL` | Frontend (`frontend/.env`, Vercel) | Deployed Render FastAPI URL (e.g., `https://jubilee-api.onrender.com`) | Public |
| `SUPABASE_URL` | Backend (Render) & GitHub Secrets | Same as `VITE_SUPABASE_URL` | Internal |
| `SUPABASE_SERVICE_ROLE_KEY` | Backend (Render) & GitHub Secrets | Supabase Dashboard → **Project Settings → API → `service_role` secret** | **SECRET — NEVER share in frontend!** |
| `SUPABASE_DB_URL` | GitHub Secrets (for `pg_dump` backup) | Supabase Dashboard → **Project Settings → Database → Connection string (URI)** | **SECRET** |
| `JWT_SECRET` | Backend (Render) & GitHub Secrets | Generate locally (64-char random hex string — see Section 4) | **SECRET** |
| `OTP_HMAC_SECRET` | Backend (Render) | Generate locally (64-char random hex string — see Section 4) | **SECRET** |
| `ALLOWED_ORIGINS` | Backend (Render) | Comma-separated frontend URLs (e.g., `https://your-school.vercel.app`) | Config |
| `EMAIL_OTP_PROVIDER` | Backend (Render) | `supabase` (free Supabase built-in Email OTP) or `console` (local dev logs) — **₹0 cost** | Config |

---

## 3. Step 1 — Set Up Database & Security Rules

### Option A: Firebase Firestore (Active Full-Stack Setup)
1. Provision Firestore and Firebase Authentication (Google Sign-In enabled) in your Firebase project and place your config in `firebase-applet-config.json`.
2. Deploy `firestore.rules` to your Firestore database. The rules enforce:
   - Public read access for transparent fund totals, batches, contributions (with `isAnonymous` masking and hidden payment mode/UTR/proofs for public visitors), `batchCoordinators` (10th Batch Captains), and `workUpdates` (Completed Works photo gallery).
   - Approved **Committee Members** can create/update contributions, expenses, batch coordinators, and completed work updates, submit deletion requests, and append entries to `auditLogs`.
   - Approved **Admins** have full approval powers, direct delete (including coordinators and work updates), exclusive write access to `appSettings/branding` (name, logo, goal, event date, helpline, UPI ID, bank details), and read access to the tamper-proof `auditLogs` collection (`update` and `delete` on `auditLogs` are permanently denied for everyone).
3. Review `firestore.rules` before sharing the portal broadly with alumni.

### Option B: Supabase PostgreSQL + Storage (Standalone Cloud Stack)
1. Go to [supabase.com](https://supabase.com), sign in, and click **New Project**.
2. Choose an Organization, enter a project name (e.g., `diamond-jubilee-fund`), set a strong **Database Password** (save it securely), select a region near India (`Mumbai / ap-south-1` or `Singapore / ap-southeast-1`), and click **Create new project**.
3. **Run the Database Schema**:
   - In the left sidebar, click **SQL Editor** → **New query**.
   - Open `supabase/schema.sql`, copy the entire file, paste it into the SQL Editor, and click **Run**.
   - This automatically creates:
     - All 60 standardized 10th-standard batches (`1966-1967` through `2025-2026`)
     - `app_users`, `otp_verifications`, `contributions` (with `payment_proof_url` and `is_anonymous`), `expenses`, `deletion_requests`, `batch_coordinators`, `work_progress_updates`, `app_settings` (with `target_goal_amount`, `event_date`, `helpline_contact`, `upi_id`, `upi_payee_name`, `bank_details`), and immutable `audit_logs`
     - Public phone-masking views (`public_contributions`, `public_fund_kpis`, `public_batch_leaderboard`)
     - Atomic Admin deletion RPC functions (`approve_deletion_request`, `reject_deletion_request`)
     - Strict Row-Level Security (RLS) policies on every table
     - The `receipts` Supabase Storage bucket (5 MB limit, JPEG/PNG/WebP only)
4. **Collect Your Supabase URLs & Keys**:
   - Click **Project Settings → API** to copy `Project URL`, `anon public` key, and `service_role` secret.
   - Click **Project Settings → Database → Connection string (URI)** to get `SUPABASE_DB_URL`.
5. **Bootstrap Your First Admin Account**:
   - Generate a bcrypt hash locally:
     ```bash
     python3 -c "import bcrypt; print(bcrypt.hashpw(b'YourStrongAdminPass123!', bcrypt.gensalt(12)).decode())"
     ```
   - Run this SQL in Supabase **SQL Editor**:
     ```sql
     INSERT INTO public.app_users (
       full_name, batch_code, mobile_number, email, password_hash,
       otp_channel, otp_verified, role, is_approved, approval_status
     )
     VALUES (
       'School Treasurer Admin',
       '2002-2003',
       '+919876543210',
       'treasurer@yourschool.org',
       '$2b$12$PASTE_YOUR_BCRYPT_HASH_HERE',
       'ADMIN_APPROVAL',
       TRUE,
       'ADMIN',
       TRUE,
       'APPROVED'
     );
     ```

---

## 4. Step 2 — Configure Server-Side Gemini Key (For Auto-UTR UPI Scanning) & Secrets

1. **Collect `GEMINI_API_KEY`**:
   - Go to [aistudio.google.com/apikey](https://aistudio.google.com/apikey) and create an API key.
   - Set `GEMINI_API_KEY` as a **server-side secret** in your hosting environment (AI Studio Secrets, Cloud Run, or root `.env`).
   - The Express server (`server.ts`) exposes `POST /api/extract-upi-receipt`, validates raster image type (`PNG`/`JPG`/`WebP`) and size (`<= 5 MB`), and calls Gemini Vision securely on the backend without exposing the key to the browser.
2. **Generate Cryptographic Secrets (for FastAPI OTP Backend)**:
   ```bash
   python3 -c "import secrets; print('JWT_SECRET=' + secrets.token_hex(32)); print('OTP_HMAC_SECRET=' + secrets.token_hex(32))"
   ```
   *(Alternative without Python: `openssl rand -hex 32`)*

---

## 5. Step 3 — Zero-Cost Authentication Configuration (₹0 Messaging Cost)

Normal alumni visitors never need to log in—only Committee Members and Admins authenticate. The portal supports two **₹0 cost** modes with no paid SMS or WhatsApp gateway required:

- **Mode A — Admin Approval Only (Default, Zero Extra Setup)**:
  - Committee volunteers register with Full Name, 10th Batch, `+91` Mobile Number, and Password (optional Email).
  - Accounts stay blocked (`is_approved = false`) until the Admin confirms their identity via a quick personal phone call or WhatsApp message (one-tap **Call** and **WhatsApp** buttons are built right into **Admin Approvals → Signups**) and clicks **Approve**.
  - For forgotten passwords without an email, volunteers tap **Ask Admin to Reset**, and Admins can reset via `POST /api/admin/users/{user_id}/reset-password` or the portal.
- **Mode B — Free Email OTP via Supabase (`EMAIL_OTP_PROVIDER=supabase`)**:
  - Uses Supabase's built-in Email Auth (`signInWithOtp` / `resetPasswordForEmail`) at **₹0 cost** on Supabase's free tier.
  - To enable: in your Supabase Dashboard go to **Authentication → Providers → Email** (enabled by default) and ensure `EMAIL_OTP_PROVIDER=supabase` is set on the backend (or use `EMAIL_OTP_PROVIDER=console` for local testing without sending emails).
  - Note: Even after free Email OTP verification, new Committee signups still remain inactive until an Admin clicks **Approve**.

---

## 6. Step 4 — Deploy Python FastAPI Backend on Render *(Optional Standalone Stack)*

1. Push this repository to GitHub.
2. Go to [dashboard.render.com](https://dashboard.render.com) → **New +** → **Web Service**.
3. Configure:
   - **Root Directory**: `backend`
   - **Runtime**: `Python 3` (`PYTHON_VERSION=3.11.9`)
   - **Build Command**: `pip install -r requirements.txt`
   - **Start Command**: `uvicorn main:app --host 0.0.0.0 --port $PORT`
4. Add Environment Variables: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `JWT_SECRET`, `OTP_HMAC_SECRET`, `EMAIL_OTP_PROVIDER=supabase`, `ALLOWED_ORIGINS`.
5. Verify `https://<your-render-service>.onrender.com/health` returns `{"status":"ok","service":"diamond-jubilee-fund-api"}` and copy the base URL as `VITE_API_BASE_URL`.

---

## 7. Step 5 — Deploy the Full-Stack Web App & PWA

### Option A: Full-Stack Node.js Server (Includes Auto-UTR Scanner)
1. Build the production bundle:
   ```bash
   npm install
   npm run build
   ```
2. Set environment variables (`GEMINI_API_KEY`, `APP_URL`, and optional `VITE_*` vars at build time) and start on Port `3000`:
   ```bash
   npm run start
   ```
   *(Runs `node server.ts`, serving the compiled `dist/` PWA and `/api/extract-upi-receipt` together.)*

### Option B: Static Frontend on Vercel (`frontend/`)
1. Import your GitHub repository in [vercel.com/new](https://vercel.com/new), set **Root Directory** to `frontend`, **Framework Preset** to `Vite`, **Build Command** to `npm run build`, and **Output Directory** to `dist`.
2. Add `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_API_BASE_URL`, then deploy and add the final Vercel URL to `ALLOWED_ORIGINS` on Render.

---

## 8. Step 6 — Enable Automated Daily Midnight IST Backups (GitHub Actions)

The workflow `.github/workflows/daily_backup.yml` runs every night at **00:00 IST (`18:30 UTC`)**, exports a PostgreSQL `.sql` dump and a dated `.xlsx` workbook, and commits them to `/backups`.

1. Open GitHub → **Settings → Secrets and variables → Actions** and add:
   - `SUPABASE_DB_URL`
   - `SUPABASE_URL`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `JWT_SECRET`
2. Under **Settings → Actions → General → Workflow permissions**, enable **Read and write permissions**.
3. Test via **Actions → Daily Diamond Jubilee Fund Backup (Midnight IST) → Run workflow**.

---

## 9. Step 7 — Local Development Quickstart

### Run Full-Stack App + UPI Auto-UTR Server Locally (Port 3000)
```bash
cp .env.example .env
# Add your GEMINI_API_KEY in .env (server-side only)
npm install
npm run dev
```
Open `http://localhost:3000` in Chrome or Safari.

### Run Optional Python FastAPI Backend Locally (Port 8000)
```bash
cd backend
cp .env.example .env
python3.11 -m venv .venv
source .venv/bin/activate   # Windows: .venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

---

## 10. Step 8 — First-Login Customization Checklist (For the Admin)

Once deployed, sign in with your Admin account and complete these steps in under 3 minutes:

1. Open **Admin Approvals → App Branding** (or **Admin Entry → School Name & Logo Customization**).
2. Set your **Application / Fund Name** (e.g., `St. Xavier's High School — Diamond Jubilee Fund (1966–2026)`) and **School Name / Venue / City** (e.g., `Main Campus, Pune • Dec 2026`).
3. Upload your **Custom School Logo** (`PNG`, `JPG`, or `WebP`, max 5 MB).
4. Set your **Fundraising Target Goal (₹)**, **Diamond Jubilee Event Date**, and **Committee Helpline** contact.
5. Enter the school's **Official UPI ID** (e.g., `schooljubilee@sbi`), **UPI Payee Name**, and **Bank Account / IFSC Details**.
6. Click **Save Branding & Fund Settings**—the live header, Overview target progress & countdown, scannable UPI QR modal, PNG receipts, and all Excel/PDF reports update immediately!
