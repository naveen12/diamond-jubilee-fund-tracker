# Usage Guide — School Diamond Jubilee Fund Management Portal

Welcome to the **School Diamond Jubilee Fund Management Web & Mobile PWA**. This guide explains how the application works, what each module does, how strict role-based visibility and maker–checker approvals protect the fund, and the essential **Do's and Don'ts** for Public Alumni, Committee Members, and Admins.

---

## 1. What This Application Does

Organizing a school Diamond Jubilee (60-year reunion) involves collecting hundreds of alumni contributions across 60 graduating batches (`1966–1967` to `2025–2026`) and managing event expenses transparently. This portal provides **real-time accountability with strict role-based privacy**:

- **Clean Public Overview (English & తెలుగు)**: Normal visitors (no login required) see only the **Overview** tab—live fund KPIs, fundraising target progress, event countdown, official UPI QR/bank details to donate, **Completed Works & Event Progress photo gallery**, interactive charts, **Donor Recognition Wall**, searchable batch leaderboard, and **10th Batch Captains directory**—with instant **English / Telugu (`EN | తెలుగు`)** switching.
- **Role-Based Privacy & Anonymous Donor Option**:
  - Public visitors see **masked phone numbers** (`98XXXX1234`) and **do not see** payment mode (`UPI` / `Cash` / `Bank Transfer`), UTR/Reference IDs, or uploaded UPI screenshots.
  - Contributors can opt into **Keep Anonymous**—public visitors see `"Anonymous Well-Wisher"` / `"అజ్ఞాత దాత (శ్రేయోభిలాషి)"` across Overview, Donor Wall, search, receipts, and exports while approved Committee & Admin retain the real alumnus name for verified accounting.
  - Approved **Committee Members** and **Admins** see full phone numbers, payment modes, UTR numbers, real names of anonymous donors (with an `"Anonymous Publicly"` badge), and attached UPI proofs.
- **Completed Works Visual Gallery**: Committee Members and Admins can upload 1–4 photos of completed campus works or event milestones along with a title, detailed work context, category, and completion date so public alumni immediately see visual proof of progress in View Mode.
- **Smart UPI Screenshot Auto-UTR Scanner**: When an alumnus shares a UPI payment screenshot, a Committee Member uploads it inside **Admin Entry** and the app automatically extracts the **UTR / Transaction Reference ID**, amount, payer name, and payment app, attaches the screenshot as proof, and checks for duplicate UTRs.
- **Instant Branded Receipts & WhatsApp Sharing**: Generate a downloadable PNG receipt card (with school logo, name, location, receipt number, and amount) and share it via WhatsApp in one tap, plus one-tap WhatsApp batch leaderboard sharing.
- **Maker–Checker Accountability & Audit Trail**: Committee Members can add and edit entries, but **cannot permanently delete** records—every deletion request requires a written reason and Admin approval. Every action is permanently recorded in a tamper-proof **Audit Trail**.
- **Admin Money Flow Reports**: Admins have a dedicated **Reports** tab to inspect inward and outward money flow, filter and check specific entries, and export exact selections to **Excel (`.xlsx`)** or **PDF**.
- **Installable Mobile App (PWA)**: Works seamlessly in mobile browsers and can be installed onto Android and iOS home screens.

---

## 2. User Roles & Permissions Matrix

| Capability | Normal Visitor (No Login) | Committee Member (`COMMITTEE`, Approved) | Admin / Treasurer (`ADMIN`, Approved) |
| :--- | :---: | :---: | :---: |
| Navigation tabs visible | **Overview** (+ Committee Login) | Overview, Batches, Expenses, Ledger, Admin Entry | Overview, Batches, Expenses, Ledger, Entry, **Reports**, **Approvals** |
| View live KPIs, Target Goal, Countdown & UPI QR | Yes | Yes | Yes |
| Search by Name, Phone, Batch & Amount | Yes (masked phones) | Yes (+ full phone & UTR) | Yes (+ full phone & UTR) |
| View Payment Mode, UTR / Ref ID & UPI Proofs | **No (Hidden)** | **Yes** | **Yes** |
| View Expense Log, Committee Ledger & Bill Photos | No (Overview summary only) | Yes | Yes |
| Download Overview Excel (`.xlsx`) & PDF Reports | Yes (masked, no mode/UTR) | Yes (full details) | Yes (full details) |
| Log Contributions, Toggle "Keep Anonymous" & Auto-Scan UPI Screenshots | No | Yes | Yes |
| Post Completed Work Photos (with context & date) & Add Batch Captains | No | Yes | Yes |
| Log Expenses & Upload Vendor Bill Photos | No | Yes | Yes |
| Edit Contributions (including UTR & Anonymous flag) & Expenses | No | Yes | Yes |
| Request Entry Deletion (mandatory reason) | No | Yes | Yes |
| Direct Permanent Delete of entries, Work Updates & Batch Captains | No | **No** | **Yes** |
| **Reports Tab**: Inward / Outward Flow Custom Excel & PDF | No | No | **Yes** |
| Bulk Import Contributions via Excel / CSV | No | No | **Yes** |
| Approve / Reject Deletions & Committee Signups | No | No | **Yes** |
| View Tamper-Proof **Audit Trail** | No | No | **Yes** |
| Customize App Name, Location, Logo, Goal, Event Date, Helpline & UPI QR | No | No | **Yes** |

---

## 3. Module-by-Module Walkthrough

### Module 1: Fund Overview (Public & Staff Home Dashboard)
- **Top Header**: Shows the Admin-configured school logo/crest, application name, school/event location, **English / తెలుగు (`EN | తెలుగు`)** language toggle, **Install App** button (when supported), and **Export Excel** / **PDF Report** actions.
- **Hero KPI Summary (2×2 Grid)**:
  1. **Memberships (₹1,000/ea)**: Fixed-fee alumni memberships collected and paid count.
  2. **Event Donations**: Voluntary event donations total and contribution count.
  3. **Total Expenses**: Total outflows and count of logged bills (clickable to open Expense Log for Committee/Admin).
  4. **Net Balance in Hand**: Highlighted Royal Navy & Gold card showing `Memberships + Donations - Expenses`.
- **Fundraising Target, Event Countdown & Official UPI QR Card**:
  - Live progress bar toward the Admin-configured fundraising goal, days remaining until the Jubilee date, Committee Helpline contact, and a **Contribute via UPI QR** button that opens a scannable NPCI UPI QR code (with quick amount presets: `Any ₹`, `₹1,000`, `₹5,000`, `₹10,000`) plus bank NEFT/IMPS details.
- **Completed Works & Event Progress Gallery**:
  - Visual showcase of finished works (Campus Renovation, Stage & Pandal, Souvenirs & Kits, Student Welfare, General) with 1–4 photos, completion date, work context, and tap-to-zoom full-screen lightbox.
  - Approved Committee Members & Admins see a **Post Work Update** button right inside the gallery (as well as a **Work Photo** tab in **Admin Entry**) to upload new photos, context, and completion dates.
- **Fund Analytics (Chart.js)**:
  - **Top 10th Batches** horizontal bar chart (tap any bar to view that batch).
  - **Expense Breakdown** doughnut chart by spending category.
- **Donor Recognition Wall**:
  - Automatically celebrates major Jubilee supporters across **Diamond Patron (₹50,000+)**, **Gold Sponsor (₹25,000+)**, and **Silver Supporter (₹10,000+)** tiers with tier filter chips.
  - Respects the **Keep Anonymous** flag for public visitors while retaining full identity for Committee & Admin.
- **Universal Easy Search & Batch-Wise Leaderboard**:
  - Search instantly by **amount** (e.g., `25000` or `1,000`), **alumnus name**, **phone digits**, or **10th batch** (e.g., `2002-2003`)—plus **UTR/Reference ID** for Committee/Admin.
  - Displays matching individual contributions with a quick **Receipt** viewer alongside the filtered Batch Leaderboard.
  - Tap the green share icon on any batch card to share that batch's live rank and collection progress directly to WhatsApp.
- **Batch Coordinators Directory (10th Batch Captains)**:
  - Searchable list of designated 10th-batch coordinators with batch badge, role label, and one-tap **Call** and **WhatsApp** buttons so alumni can reach their batch captain directly. Committee/Admin can add new batch captains inline, and Admins can remove outdated entries.

![Public Overview Dashboard — View Mode](docs/screenshots/01-public-overview-dashboard.jpg)

![Donor Recognition Wall & Batch Coordinators Directory](docs/screenshots/02-donor-wall-and-captains.jpg)

### Module 2: Batch Details
- Switch across all **60 standardized 10th-standard batches** (`1966–1967` to `2025–2026`).
- Shows the **Batch Rank**, **Goal Progress Bar**, split between Memberships and Donations, and one-tap **WhatsApp Share** + **Copy Summary** controls.
- Filter contributors by **All**, **Membership ₹1,000**, or **Event Donation**, and narrow further with the **Quick Search** bar.
- Tap **Receipt** on any contributor row to preview, download a branded PNG receipt, or share via WhatsApp (Payment Mode, UTR, and UPI screenshots are shown only to Committee/Admin).

![Batch Details & Official Contribution Receipt](docs/screenshots/03-batch-details-and-receipt.jpg)

### Module 3: Transparent Expense Log *(Committee & Admin)*
- Displays live **Total Spent**, a multi-field **Search Bar** (search by expense title, vendor, amount, paid by, or invoice number), and category chips (`Stage & Sound`, `Catering`, `Mementos & Printing`, `Guest Hospitality`, `Logistics`, `Misc`).
- Tap **View Receipt Bill** on any expense to inspect the uploaded vendor invoice photo and voucher details.

### Module 4: Committee Member Ledger *(Committee & Admin)*
- Shows a top role banner confirming **Committee Member** or **Admin** permissions.
- Includes a **Unified Search Bar** (name, phone, batch, amount, UTR, vendor, invoice) and quick filter chips (`All`, `Contributions`, `Expenses`, `UPI`, `Cash`, `Bank Transfer`).
- **Receipt & Proof**: Open the contribution receipt modal and view attached UPI screenshots.
- **Edit**: Correct alumnus name, batch, payment mode, **UTR / Reference ID**, vendor, category, or amount.
- **Request Delete (Committee)**: Requires a mandatory reason; flags the record as **Deletion Pending Admin Approval**.
- **Direct Delete (Admin)**: Immediately deletes erroneous entries after confirmation and logs the action to the Audit Trail.

### Module 5: Committee Admin Entry *(Committee & Admin)*
- **Log Inflow (Payment)**:
  - Choose **Batch Membership (Fixed ₹1,000)** or **Event Donation (Custom Amount)**.
  - **Smart UPI Screenshot Auto-UTR Scanner**: When Payment Mode is `UPI`, upload the donor's UPI screenshot (`JPG`, `PNG`, or `WebP`, max 5 MB). The server automatically extracts the **12-digit UTR / Reference ID**, amount, payer name, and payment app, fills the form, and saves the screenshot as proof.
  - **Live Duplicate Checks**: Displays immediate warning banners if the entered phone already has a ₹1,000 Membership or if the UTR/Reference ID already exists in the ledger.
  - **Keep Anonymous on Public Wall**: Optional checkbox to display the donor as `"Anonymous Well-Wisher"` to public visitors while preserving the real name for Committee & Admin records.
  - Saving opens the branded **Official Receipt Modal** for instant PNG download or WhatsApp sharing.
- **Log Outflow (Expense)**:
  - Record expense title, category, amount, vendor, paid by, invoice number, and attach a vendor bill photo (`JPG`, `PNG`, or `WebP`, max 5 MB).
- **Work Photo (Completed Work Updates)**:
  - Upload 1–4 photos (`JPG`, `PNG`, `WebP`) of completed campus or Jubilee preparation works along with title, category, completion date, and detailed work context—published immediately to the Overview gallery.
- **Bulk Excel / CSV Import *(Admin Only)***:
  - Download a ready-to-fill `.xlsx` template, upload a spreadsheet of contributions, preview parsed rows with automatic duplicate Membership/UTR flagging, and import valid entries in one click.
- **App Branding, Target Goal & Official UPI QR *(Admin Only)***:
  - Configure Application Name, School/Event Location, Custom School Logo, Fundraising Target Goal, Event Date, Committee Helpline, Official UPI ID, Payee Name, and Bank Details.

![Committee Admin Entry & UPI Auto-UTR Scanner](docs/screenshots/04-committee-admin-entry.jpg)

### Module 6: Money Flow Reports *(Admin Only)*
- Exclusive **Reports** tab in the desktop sidebar and mobile bottom navigation for Admins.
- **Select Flow Direction**: Switch between **Inward + Outward**, **Inward Only**, or **Outward Only**.
- **Granular Filters**: Filter by search query (name, phone, batch, amount, UTR, vendor, invoice), Inward Type (`Membership` / `Donation`), Payment Mode (`UPI` / `Cash` / `Bank Transfer`), 10th Batch, Expense Category, and optional inclusion of pending-deletion rows.
- **Live Cash Flow Summary**: Real-time **Selected Inward**, **Selected Outward**, and **Net Flow** cards update dynamically as you filter or check/uncheck individual rows.
- **Selection-Based Export**: Use checkboxes (`Select All Filtered` / `Deselect All` / per-row toggle) and export the exact selected transactions to:
  - **Excel (`.xlsx`)**: Multi-sheet workbook (`Flow Summary`, `Cash Flow Ledger`, `Inward Flow`, `Outward Flow`).
  - **PDF**: Executive Royal Navy & Gold Cash Flow Statement with summary cards and paginated transaction ledger.

![Admin Money Flow Reports Dashboard](docs/screenshots/05-admin-money-flow-reports.jpg)

### Module 7: Admin Approvals *(Admin Only)*
- **Deletes Tab**: Approve (permanently deletes the entry) or Reject (restores the entry) Committee deletion requests.
- **Signups Tab**: Review new Committee Member registrations with their email (if provided) and verification badge (**Verify via Call / WA** for Admin Approval Only, or **Email OTP Verified** for Free Supabase Email OTP). Use the one-tap **Call** or **WhatsApp** quick-verify buttons right on the signup card before clicking **Approve as Committee** or **Decline**.
- **App Branding Tab**: Edit all branding, fundraising target, countdown date, helpline, and official UPI QR/bank settings.
- **Audit Trail Tab**: Immutable, tamper-proof log of every create, edit, delete, deletion request, approval, signup decision, bulk import, and branding update—searchable and filterable by entity type (`Contributions`, `Expenses`, `Signups`, `Branding`).

### Module 8: Portal Access (₹0 Zero-Cost Auth)
- **Normal Alumni Visitors Do Not Need an Account**: Public alumni can browse the **Overview** dashboard directly without logging in.
- **Sign In**: Approved Committee Members and Admins sign in via Google Sign-In or registered `+91` mobile number + password.
- **Register (Committee — ₹0 Messaging Cost)**: Register with Full Name, 10th Batch, `+91` Mobile, Password (min 8 chars), and choose between two zero-cost verification modes:
  1. **Admin Approval Only (No OTP — Default)**: No SMS or WhatsApp fees. Submit directly; the account stays inactive (`is_approved = false`) until an Admin verifies you over a quick phone call or WhatsApp message and clicks **Approve**.
  2. **Free Email OTP (via Supabase)**: Optional zero-cost 6-digit email verification powered by Supabase's free built-in Auth tier. Accounts still require Admin approval before gaining Committee write access.
- **Forgot Password (₹0 Cost)**: Reset a forgotten password either via **Free Email OTP** (if an email is linked to the account) or via **Ask Admin to Reset** (one-tap helpline WhatsApp message so the Admin can verify and reset your password with zero SMS cost).

---

## 4. Installing on Mobile (Android & iOS PWA)

- **Android (Chrome / Edge)**: Open the portal URL and tap **Install App** in the header (or browser menu → **Install app**).
- **iPhone / iPad (Safari)**: Tap **Install App** for guided instructions, or tap Safari's **Share** icon → **Add to Home Screen** → **Add**.
- **Offline Indicator**: Cached views stay readable offline and display an automatic offline status banner when connectivity drops.

---

## 5. Do's and Don'ts

### Do's (Best Practices)
- **DO configure Branding, Target Goal & Official UPI ID first**: As Admin, set your School Name, Location, Logo, Event Date, Helpline, and official UPI ID immediately so receipts, QR codes, and reports show accurate school details.
- **DO use the UPI Screenshot Scanner**: Upload donors' UPI payment screenshots whenever they pay via GPay/PhonePe/Paytm/BHIM so UTR numbers are captured accurately without typing mistakes and proof stays attached.
- **DO watch for live duplicate banners**: If a red duplicate UTR or Membership warning appears, verify in **Committee Ledger** before saving to keep totals clean.
- **DO use the Admin Reports tab for treasurer reconciliations**: Filter by `UPI` vs `Cash` vs `Bank Transfer` or by specific batch/category and export Excel/PDF statements for committee meetings.
- **DO upload clear vendor bill photos** (`JPG`, `PNG`, `WebP`, under 5 MB) for every logged expense.
- **DO review the Audit Trail regularly** to verify all ledger edits, bulk imports, and approvals.

### Don'ts (What to Avoid)
- **DON'T share Admin credentials**: Give every volunteer their own Committee Member account so the Audit Trail accurately records who performed each action.
- **DON'T log voluntary donations as Memberships**: Memberships are fixed at `₹1,000` per alumnus; additional amounts belong under **Event Donations**.
- **DON'T upload personal identity documents** (Aadhaar, PAN, private bank statements) in receipt or proof uploaders.
- **DON'T bypass duplicate warnings** unless you have verified the second entry is genuinely a separate transaction.
- **DON'T upload SVG images or files over 5 MB**: Use standard `PNG`, `JPG`, or `WebP` images.

---

## 6. Quick Troubleshooting

| Issue | Likely Cause & Fix |
| :--- | :--- |
| **Normal visitor cannot see Admin Entry, Expenses, Reports, or Payment Mode** | By design, public visitors only see the **Overview** tab (and batch totals with masked phones). Sign in via **Committee Login** as an approved Committee Member or Admin to view payment modes, UTRs, and staff tabs. |
| **Committee Member cannot see Reports or Admin Approvals** | **Reports**, **Admin Approvals**, **Audit Trail**, **Bulk Import**, and **App Branding** are Admin-only tabs. |
| **UPI Screenshot Scan did not extract the UTR** | Ensure the screenshot clearly shows the 12-digit UTR / UPI Transaction ID and is a `JPG`, `PNG`, or `WebP` under 5 MB. You can always type or edit the UTR manually before saving. |
| **"Your Committee registration is awaiting Admin approval"** | Your account was created, but an Admin still needs to click **Approve as Committee** under **Admin Approvals → Signups**. |
| **Receipt photo or logo upload rejected** | Confirm the file is `JPG`, `PNG`, or `WebP` and smaller than `5 MB`. |
| **Email OTP not received** | Check your email Spam/Promotions folder and verify the email address is correct. If Supabase free Email OTP rate-limits are reached or you prefer not to use email, switch to **Admin Approval Only (No OTP)** for registration or use **Ask Admin to Reset** on the Forgot Password screen. |
