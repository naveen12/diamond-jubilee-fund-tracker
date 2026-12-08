# School Diamond Jubilee Fund Management Portal (1966–2026)

A mobile-first, installable Progressive Web App (PWA) for transparent school Diamond Jubilee fundraising, batch-wise contribution tracking (`1966–1967` to `2025–2026`), completed-work visual progress, maker–checker committee approvals, and executive Excel/PDF reporting — with **English & తెలుగు (`EN | తెలుగు`)** support and **₹0 messaging cost** authentication.

- **[Full Usage Guide & Roles Matrix → `USAGE_README.md`](./USAGE_README.md)**
- **[Cloud Setup & Deployment Guide → `SETUP_README.md`](./SETUP_README.md)**

---

## UI Screenshots & Views Overview

Each view is tailored by role so public alumni enjoy a clean, privacy-safe dashboard while Committee Members and Admins have dedicated accounting and reporting workflows.

### 1. Public Overview Dashboard *(View Mode — No Login Required)*
Live KPI cards (Memberships, Event Donations, Total Expenses, Net Balance in Hand), fundraising goal progress bar with event countdown, `EN | తెలుగు` switcher, official UPI QR donation button, and the **Completed Works & Event Progress** visual photo gallery.

![Public Overview Dashboard](docs/screenshots/01-public-overview-dashboard.jpg)

---

### 2. Donor Recognition Wall & 10th Batch Captains Directory *(View Mode)*
Automatic sponsorship tiers (**Diamond Patron ₹50,000+**, **Gold Sponsor ₹25,000+**, **Silver Supporter ₹10,000+**) with **Anonymous Well-Wisher** privacy support, plus a searchable **Batch Coordinators** directory featuring one-tap **Call** and **WhatsApp** actions.

![Donor Recognition Wall and Batch Coordinators](docs/screenshots/02-donor-wall-and-captains.jpg)

---

### 3. Batch Details & Instant Official PNG Receipt *(View Mode & Staff)*
Drill down into any of the 60 graduating 10th-standard batches with masked phone privacy for visitors, verified contribution status, and one-tap downloadable **PNG Contribution Receipts** & WhatsApp sharing.

![Batch Details and Official Contribution Receipt](docs/screenshots/03-batch-details-and-receipt.jpg)

---

### 4. Committee Admin Entry *(Committee Members & Admins Only)*
Three focused tabs — **Log Inflow**, **Log Outflow**, and **Work Photo** — featuring automatic **UPI Screenshot UTR & Amount extraction**, live duplicate Membership/UTR checks, and a **Keep Anonymous** toggle.

![Committee Admin Entry with UPI Auto-UTR Scanner](docs/screenshots/04-committee-admin-entry.jpg)

---

### 5. Admin Money Flow Reports *(Admins Only)*
Filter inward and outward cash flows by direction, payment mode, batch, or category, select exact entries with checkboxes, and export custom **Excel (`.xlsx`)** workbooks or **PDF** financial statements.

![Admin Money Flow Reports Dashboard](docs/screenshots/05-admin-money-flow-reports.jpg)

---

## Quick Start

```bash
cp .env.example .env
npm install
npm run dev
```

For full cloud database, Firebase/Supabase rules, zero-cost auth, and automated midnight IST backup setup, see [`SETUP_README.md`](./SETUP_README.md).
