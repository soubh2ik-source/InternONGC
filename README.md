<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/assets/ongc-logo-dark.svg" />
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/ongc-logo.svg" />
  <img src="docs/assets/ongc-logo.svg" alt="ONGC Production Monitoring System Logo" width="104" height="104" />
</picture>

# ONGC Oil & Gas Production Monitoring System

**Real-time SCADA-style telemetry console, analytics engine, operator authentication, and shift operations portal for offshore platforms and onshore GGS stations.**

<p>
  <a href="#tech-stack"><img src="https://img.shields.io/badge/Status-Active-0d151e?style=flat-square&logo=statuspage&logoColor=34d399" alt="Status Active" /></a>
  <a href="#run-locally"><img src="https://img.shields.io/badge/Localhost-Vite_6-0d151e?style=flat-square&logo=vite&logoColor=f4e4c8" alt="Vite 6" /></a>
  <a href="#database-schema-and-migrations"><img src="https://img.shields.io/badge/Database-Supabase_PostgreSQL-0d151e?style=flat-square&logo=supabase&logoColor=3ecf8e" alt="Supabase PostgreSQL" /></a>
  <a href="#license"><img src="https://img.shields.io/badge/License-MIT-0d151e?style=flat-square&logo=opensourceinitiative&logoColor=e46652" alt="MIT License" /></a>
</p>

<p>
  <a href="#overview">Overview</a> •
  <a href="#tech-stack">Tech Stack</a> •
  <a href="#key-features-and-pages">Features &amp; Pages</a> •
  <a href="#system-architecture">Architecture</a> •
  <a href="#database-schema-and-migrations">Database</a> •
  <a href="#authentication-gmail-otp-and-photo-sync">Auth &amp; OTP</a> •
  <a href="#project-structure">Structure</a> •
  <a href="#run-locally">Run Locally</a>
</p>

</div>

---

## Overview

The **ONGC Oil & Gas Production Monitoring System** is an industrial monitoring and shift-management web application modeled around ONGC operations (**Platform BH-N4**, **Platform BH-S2**, and **GGS Mehsana-02**). It unifies operator authentication, live production telemetry, wellhead choke tracking, equipment thermal/pressure envelopes, alarm acknowledgement, what-if analytics, and shift handover logging inside a responsive dark (**Obsidian**) and light (**Daylight**) console.

What distinguishes this portal from a static dashboard:
- **Deterministic domain math** isolated inside a framework-agnostic `core/engine/analytics.ts` module and verified with Node's native test runner.
- **Two-way Supabase synchronization** linking `user_present`, `operator_profiles`, `login_history`, `user_withphoto`, and relational operational tables with live Realtime subscriptions.
- **End-to-end operator identity flow** with unique Employee ID enforcement, **Gmail OTP password recovery/change** (via Supabase Auth + Custom SMTP), **Supabase Storage** profile photo sync, and an animated **FoldSend** remove interaction.

---

## Tech Stack

### Frontend

<p>
  <img src="https://img.shields.io/badge/React_19-0d151e?style=for-the-badge&logo=react&logoColor=61dafb" alt="React 19" />
  <img src="https://img.shields.io/badge/TypeScript_5.8-0d151e?style=for-the-badge&logo=typescript&logoColor=3178c6" alt="TypeScript 5.8" />
  <img src="https://img.shields.io/badge/Vite_6-0d151e?style=for-the-badge&logo=vite&logoColor=f4e4c8" alt="Vite 6" />
  <img src="https://img.shields.io/badge/Tailwind_CSS_4-0d151e?style=for-the-badge&logo=tailwindcss&logoColor=38bdf8" alt="Tailwind CSS 4" />
  <img src="https://img.shields.io/badge/React_Router_7-0d151e?style=for-the-badge&logo=reactrouter&logoColor=e46652" alt="React Router 7" />
  <img src="https://img.shields.io/badge/Motion-0d151e?style=for-the-badge&logo=framer&logoColor=f8fafc" alt="Motion" />
  <img src="https://img.shields.io/badge/Lucide_Icons-0d151e?style=for-the-badge&logo=lucide&logoColor=cbd5e1" alt="Lucide Icons" />
</p>

| Technology | Purpose |
| --- | --- |
| **React 19** | Component-based UI for live dashboards, forms, and interactive modals. |
| **TypeScript 5.8** | Strict shared type contracts across `frontend/`, `core/`, `database/`, and `tests/`. |
| **Vite 6** | Fast local dev server, HMR, path aliases (`@`, `@core`, `@db`), and production bundler. |
| **Tailwind CSS 4** | Token-driven styling powering Obsidian dark and Daylight light themes. |
| **React Router 7** | Protected client-side routing across public, monitoring, and management views. |
| **Motion** | Physics-based micro-interactions including the **FoldSend** animated delete badge. |
| **Lucide Icons** | Consistent vector iconography across navigation, alarms, and auth flows. |

### Backend and Real-Time Services (Active)

<p>
  <img src="https://img.shields.io/badge/Supabase_Auth-0d151e?style=for-the-badge&logo=supabase&logoColor=3ecf8e" alt="Supabase Auth" />
  <img src="https://img.shields.io/badge/PostgreSQL_RPC-0d151e?style=for-the-badge&logo=postgresql&logoColor=60a5fa" alt="PostgreSQL RPC" />
  <img src="https://img.shields.io/badge/Supabase_Realtime-0d151e?style=for-the-badge&logo=supabase&logoColor=34d399" alt="Supabase Realtime" />
  <img src="https://img.shields.io/badge/Gmail_SMTP_OTP-0d151e?style=for-the-badge&logo=gmail&logoColor=ea4335" alt="Gmail SMTP OTP" />
  <img src="https://img.shields.io/badge/Node.js-0d151e?style=for-the-badge&logo=nodedotjs&logoColor=5fa04e" alt="Node.js" />
</p>

| Service / Layer | Purpose |
| --- | --- |
| **Supabase Auth** | Handles sign-up, sign-in, recovery OTP verification (`verifyOtp`), and password updates (`updateUser`). |
| **Custom Gmail SMTP** | Dispatches one-time password recovery codes (`{{ .Token }}`) to users' registered Gmail addresses. |
| **PostgreSQL RPCs & Triggers** | Server-side `SECURITY DEFINER` functions enforcing relational mutations and two-way roster sync. |
| **Supabase Realtime** | Streams live inserts/updates/deletes across `wells`, `alarms`, `login_history`, and `user_present`. |
| **Vite Dev Middleware** | Mirrors auth audit records locally to `database/realtime_login_tracker.json` during development. |

### Recommended Dedicated Backend (Future Production Scale)

<p>
  <img src="https://img.shields.io/badge/FastAPI_(Recommended)-0d151e?style=for-the-badge&logo=fastapi&logoColor=009688" alt="FastAPI" />
  <img src="https://img.shields.io/badge/Python_3.12-0d151e?style=for-the-badge&logo=python&logoColor=3776ab" alt="Python" />
  <img src="https://img.shields.io/badge/MQTT_/_SCADA-0d151e?style=for-the-badge&logo=eclipsemosquitto&logoColor=3c5280" alt="MQTT" />
  <img src="https://img.shields.io/badge/WebSockets-0d151e?style=for-the-badge&logo=socketdotio&logoColor=f8fafc" alt="WebSockets" />
</p>

> **Why FastAPI?** When moving beyond simulated/browser telemetry to real industrial field sensors (RTU / PLC / SCADA feeds), a dedicated **Python + FastAPI** backend service provides high-speed async ingestion, sensor validation, anomaly detection pipelines, and direct server-side writes into TimescaleDB / PostgreSQL.

### Database and Storage

<p>
  <img src="https://img.shields.io/badge/PostgreSQL-0d151e?style=for-the-badge&logo=postgresql&logoColor=60a5fa" alt="PostgreSQL" />
  <img src="https://img.shields.io/badge/Supabase_Storage-0d151e?style=for-the-badge&logo=supabase&logoColor=3ecf8e" alt="Supabase Storage" />
  <img src="https://img.shields.io/badge/TimescaleDB_Ready-0d151e?style=for-the-badge&logo=timescale&logoColor=fdb515" alt="TimescaleDB" />
  <img src="https://img.shields.io/badge/Row_Level_Security-0d151e?style=for-the-badge&logo=supabase&logoColor=f4e4c8" alt="RLS" />
</p>

| Component | Purpose |
| --- | --- |
| **PostgreSQL (Supabase)** | Primary relational store with foreign keys linking installations, wells, equipment, alarms, and operators. |
| **TimescaleDB-Ready Schema** | Time-series `telemetry_readings` structure optimized for interval rollups and trend charts. |
| **Supabase Storage (`operator-photos`)** | Stores compressed `256×256` JPEG operator portraits at `<EMPLOYEE_ID>.jpg` with clean public URLs in `user_present.photo_url`. |
| **Live SQL Views** | `user_withphoto` and `v_database_relationships` expose joined data without duplicating tables. |

---

## Key Features and Pages

| Route | Page | Purpose |
| --- | --- | --- |
| `/login` | **Operator Access Portal** | Entry gate supporting Sign In, Sign Up, unique Employee ID validation, portrait frame upload/removal (**FoldSend**), **Forgot Password?** & **Change Password** via Gmail OTP, **Liquid Glass** error popup, and **Two-Stage Dynamic Morph** success toast. |
| `/login-history` | **Live Login History** | Real-time audit stream of `SIGN_UP`, `SIGN_IN`, `LOG_OUT`, and `PASSWORD_CHANGE` events (masked SHA-256 fingerprints only). |
| `/` | **Overview Landing** | Authenticated hero overview featuring canvas water ripples, kinetic typography, and quick jump to operational views. |
| `/dashboard` | **Operations Dashboard** | Live oil/gas/pressure KPIs, installation filter, trend series, and real-time refresh controls. |
| `/analytics` | **Production Analytics** | Deterministic variance calculations, CSV upload parsing, and interactive What-If recovery sliders. |
| `/wells` | **Wells Console** | Individual wellhead pressure, water cut, lift type, choke adjustments, and well-test logging. |
| `/equipment` | **Equipment Health** | Compressor/pump envelopes, temperature & vibration telemetry, status toggles, and maintenance notes. |
| `/alarms` | **Alarms & Events** | Active/acknowledged alarms with severity badges, operator notes, and clear workflows. |
| `/topology` | **Asset Topology** | Visual installation-to-well-to-equipment relationship view. |
| `/reports` | **Shift Handovers** | Shift handover logs, pending actions, and sign-off tracking. |
| `/settings` | **System Settings** | Obsidian/Daylight theme switch, unit systems (`bar`/`psi`, `°C`/`°F`, flow), polling interval, alert thresholds, and fault injection simulator. |

---

## System Architecture

```mermaid
flowchart LR
  UI["React 19 + Vite UI\n(frontend/src)"] --> CTX["TelemetryContext\n(State Bridge)"]
  CTX --> CORE["Deterministic Engine\n(core/engine/analytics.ts)"]
  CTX --> DB["Supabase Client & RPCs\n(database/supabaseDatabase.ts)"]
  DB --> PG["PostgreSQL + Realtime\n(user_present, wells, alarms, login_history)"]
  DB --> AUTH["Supabase Auth + Gmail SMTP\n(6-digit OTP Recovery)"]
  DB --> STG["Supabase Storage\n(operator-photos bucket)"]
  PG --> VIEW["Live SQL Views\n(user_withphoto, v_database_relationships)"]
```

---

## Database Schema and Migrations

All incremental SQL scripts live in [`database/`](database/) and are safe to execute in **Supabase Dashboard → SQL Editor**:

| Migration File | What It Sets Up |
| --- | --- |
| [`database/relational_schema_migration.sql`](database/relational_schema_migration.sql) | Enforces foreign keys across `installations`, `wells`, `equipment_units`, `alarms`, `operator_profiles`, `user_preferences`, and `login_credentials`, plus `v_database_relationships`. |
| [`database/login_history_migration.sql`](database/login_history_migration.sql) | Creates `public.login_history`, `v_page02_login_history`, and `rpc_page02_record_login_history()` with Realtime publication. |
| [`database/user_present_migration.sql`](database/user_present_migration.sql) | Creates editable company roster `public.user_present`, `v_current_working_users`, and automatic presence triggers. |
| [`database/user_present_sync_migration.sql`](database/user_present_sync_migration.sql) | Adds two-way reverse sync so edits/deletions in `user_present` propagate cleanly to `operator_profiles` and `login_credentials`. |
| [`database/password_change_otp_migration.sql`](database/password_change_otp_migration.sql) | Adds `'PASSWORD_CHANGE'` event type support and `rpc_page02_record_password_change()` without affecting presence status. |
| [`database/user_withphoto_migration.sql`](database/user_withphoto_migration.sql) | Adds `photo_url` and `photo_updated_at` to `user_present`, creates the public `operator-photos` Storage bucket with scoped policies, adds `rpc_update_user_present_photo()`, and exposes the live `public.user_withphoto` view. |

---

## Authentication, Gmail OTP, and Photo Sync

1. **Operator Sign-Up & Sign-In**
   - Unauthenticated visitors are routed to `/login`.
   - Enforces strict 1-to-1 uniqueness across **Employee ID**, **Email ID**, and **Operator Name** against `public.user_present` (deleted employees free up their ID immediately).
   - Sign-in validates password credentials and displays a red **Liquid Glass** error popup on mismatch.

2. **Gmail OTP Password Reset & Change**
   - **`Forgot Password?`** (on Sign In) resolves the operator's sign-up Gmail from their Employee ID, automatically sends a recovery OTP via **Supabase Auth + Custom Gmail SMTP**, and opens the monochrome **standard black** 6-digit OTP reset modal directly on the OTP entry step (auto-expands to 8 digits if pasted).
   - **`Change Password`** (on **Identity Verified in Portal**) offers the same OTP verification flow locked to the signed-in user's Gmail.
   - Successful updates sync both **Supabase Auth** (`updateUser`) and the local credential hash while writing a masked `PASSWORD_CHANGE` audit entry to `login_history`.

3. **Operator Photo Sync (`operator-photos` → `user_present` → `user_withphoto`)**
   - Photos are resized client-side to `256×256` JPEG and uploaded to `operator-photos/<EMPLOYEE_ID>.jpg` (`upsert: true`).
   - Replacing a photo updates `photo_url` with a fresh `?v=<timestamp>` URL and stamps `photo_updated_at` directly on that user's row in `public.user_present`.
   - Removing a photo runs the **1.7s FoldSend** trash-lid & flight animation (dissolving the portrait during flight), deletes the file from Storage, and resets `photo_url` to `NULL`.
   - Pre-existing browser `localStorage` photos automatically backfill into Supabase Storage when `/login` loads.

---

## Project Structure

```text
InternONGC/
├── frontend/
│   ├── public/images/                 # Offshore platform, refinery, and login visuals
│   └── src/
│       ├── App.tsx                    # Protected routing & AuthMorphToastHost
│       ├── context/TelemetryContext.tsx
│       ├── pages/
│       │   ├── public/                # LandingPage.tsx, LoginPage.tsx
│       │   ├── monitoring/            # Dashboard, Analytics, Wells, Equipment, Alarms, Topology
│       │   └── management/            # ReportsPage.tsx, SettingsPage.tsx
│       ├── components/
│       │   ├── auth/                  # ChangePasswordOtpDialog.tsx
│       │   ├── brand/                 # OngcBrandMark.tsx
│       │   ├── effects/               # FoldSend, LiquidGlassErrorPopup, AuthMorphToast, HeroWaterSurface
│       │   ├── layout/                # AppShell.tsx
│       │   └── ui/                    # StatusBadge.tsx
│       └── styles/                    # index.css (Obsidian & Daylight tokens)
├── core/
│   ├── data/ongcSeed.ts               # Seed telemetry datasets
│   ├── engine/analytics.ts            # Pure production, deferral, and CSV analytics
│   └── types/monitoring.ts            # Shared domain interfaces
├── database/
│   ├── supabaseDatabase.ts            # Typed Supabase queries, Auth, Storage, Realtime
│   ├── LoginHistoryPage.tsx           # Real-time audit stream page
│   ├── LoginCredentialsPage.tsx       # Credential overview component
│   ├── realtime_login_tracker.json    # Dev-only synced masked auth log
│   └── *.sql                          # Incremental Supabase migrations
├── docs/
│   ├── assets/                        # Transparent ONGC emblem SVGs (light & dark)
│   ├── PROJECT_STRUCTURE.md           # Repository organization notes
│   └── ONGC_Production_Monitoring_Presentation.pptx
├── tests/analytics.test.ts            # Unit tests for core analytics engine
├── tools/scroll-scrub/                # Standalone scroll-scrub utility
├── .env.example                       # Environment template (copy to .env.local)
└── vite.config.ts                     # Vite root, aliases, and dev tracker middleware
```

Import aliases (configured in `tsconfig.json` and `vite.config.ts`):
- `@/*` → `frontend/src/*`
- `@core/*` → `core/*`
- `@db/*` → `database/*`

---

## Run Locally

### Prerequisites
- **Node.js 22+** (recommended for `node --experimental-strip-types` test execution)
- **npm** (bundled with Node.js)
- **Git**
- *(Optional)* A **Supabase** project for live cloud sync, Auth, OTP email, and Storage. The app still runs in local/simulated mode without `.env.local`.

### 1. Clone the repository

```powershell
git clone https://github.com/soubh2ik-source/InternONGC.git
cd InternONGC
```

### 2. Install dependencies

```powershell
npm install
```

### 3. Configure environment variables

Copy [`.env.example`](.env.example) to `.env.local` in the project root:

```powershell
Copy-Item .env.example .env.local
```

*(macOS / Linux: `cp .env.example .env.local`)*

Open `.env.local` and fill in your **public** Supabase values:

```env
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-publishable-or-anon-key
```

> Never commit `.env` or `.env.local`, and never put a Supabase `service_role` key or SMTP password inside frontend env files.

### 4. *(Optional)* Enable Supabase database, photos & Gmail OTP

1. Run the SQL migrations listed in [Database Schema and Migrations](#database-schema-and-migrations) inside **Supabase → SQL Editor**.
2. To enable real Gmail OTP emails, go to **Supabase → Authentication → Emails → SMTP Settings**, enable **Custom SMTP** with `smtp.gmail.com` (`587` or `465`), your real sender Gmail, and its **16-character Google App Password** (requires 2-Step Verification).
3. In **Authentication → Emails → Templates → Reset Password**, include `{{ .Token }}` in the email body so Gmail delivers the OTP code.

### 5. Start the localhost dev server

```powershell
npm run dev
```

Open **`http://localhost:5173`** in your browser. Unauthenticated sessions automatically redirect to **`http://localhost:5173/login`**.

---

## Scripts and Testing

Run all commands from the repository root:

| Command | Action |
| --- | --- |
| `npm run dev` | Starts the Vite dev server on `http://localhost:5173` with HMR. |
| `npm run test:engine` | Runs deterministic engine unit tests in `tests/analytics.test.ts`. |
| `npm run build` | Runs TypeScript check (`tsc -b`) and builds the production bundle into `dist/`. |
| `npm run preview` | Serves the compiled production build locally for final checks. |

---

## Presentation and Docs

- **Project Deck:** [`docs/ONGC_Production_Monitoring_Presentation.pptx`](docs/ONGC_Production_Monitoring_Presentation.pptx) — 16-slide project presentation matching the portal's visual design.
- **Structure Guide:** [`docs/PROJECT_STRUCTURE.md`](docs/PROJECT_STRUCTURE.md) — module boundaries and import aliases.

---

## Security Notes

- Plaintext passwords are **never** stored in application state, `login_history`, or `realtime_login_tracker.json` — only masked lengths and SHA-256 verification fingerprints.
- SMTP credentials (Gmail App Passwords) reside strictly inside Supabase's encrypted server-side settings, never in source code or `.env` files.
- `.env` and `.env.*` (except `.env.example`) are excluded via [`.gitignore`](.gitignore).
- Before moving to full production SCADA deployment, tighten prototype RLS policies to authenticated-only scopes (`auth.uid()`) and route telemetry ingestion through a dedicated server backend.

---

## License

This project is licensed under the **MIT License** — see [`LICENSE`](LICENSE) for details. Copyright © 2026 Soubhik Dutta.
