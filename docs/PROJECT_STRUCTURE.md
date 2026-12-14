# ONGC Oil & Gas Production Monitoring System — Project Structure

This repository separates UI presentation, domain logic, tests, standalone tooling, and documentation into distinct top-level directories for straightforward review and long-term maintenance.

## Directory Map

| Path | Responsibility | Notes |
| --- | --- | --- |
| `frontend/` | Vite web application (`index.html`, static assets, React UI) | Configured as Vite `root` with `public/` served at `/`. |
| `frontend/src/pages/public/` | Entry & authentication views (`LandingPage.tsx`, `LoginPage.tsx`) | Public overview Hero and operator sign-in flow. |
| `frontend/src/pages/monitoring/` | Operational telemetry views (`DashboardPage.tsx`, `AnalyticsPage.tsx`, `WellsPage.tsx`, `EquipmentPage.tsx`, `AlarmsPage.tsx`, `TopologyPage.tsx`) | Live KPI tracking, wellhead status, equipment envelopes, alarms, and analytics engine integration. |
| `frontend/src/pages/management/` | Reporting & configuration views (`ReportsPage.tsx`, `SettingsPage.tsx`) | Shift handover reports, unit systems, and alert thresholds. |
| `frontend/src/components/layout/` | Application chrome (`AppShell.tsx`) | Persistent top navigation, search, alerts badge, theme switch, and footer. |
| `frontend/src/components/brand/` | Brand identity primitives (`OngcBrandMark.tsx`) | Vector emblem logo, background wave contours, and section eyebrows. |
| `frontend/src/components/effects/` | Visual & motion components (`GradientText.tsx`, `HeroKineticText.tsx`, `HeroWaterSurface.tsx`, `ScrollChoreography.tsx`) | Kinetic typography, multi-variant gradient fill, canvas water ripples, and scroll choreography. |
| `frontend/src/components/ui/` | Reusable display primitives (`StatusBadge.tsx`) | Standardized health and alarm severity badges. |
| `frontend/src/context/` | React state bridge (`TelemetryContext.tsx`) | Connects pure `core/` analytics & seed data with UI state. |
| `frontend/src/styles/` | Stylesheets (`index.css`, `GradientText.css`) | Design tokens, Tailwind v4 utilities, and CSS keyframes. |
| `frontend/public/images/` | Static imagery (`/images/*.jpg`) | Offshore platform, plant, refinery, energy, and crew imagery. |
| `core/engine/` | Deterministic business calculations (`analytics.ts`) | Framework-agnostic production variance, % improvement, what-if projection, thermal margins, and CSV parsing. |
| `core/data/` | Initial seed telemetry (`ongcSeed.ts`) | Wells, installations, equipment, alarms, and time series datasets. |
| `core/types/` | Shared domain contracts (`monitoring.ts`) | TypeScript interfaces shared across `core/`, `frontend/`, and `tests/`. |
| `tests/` | Automated test suites (`analytics.test.ts`) | Runs directly with Node (`--experimental-strip-types`). |
| `tools/scroll-scrub/` | Standalone scroll-scrub utility (`index.html`, `scrub-engine.js`) | Companion scroll-scrub reference outside the main React bundle. |
| `docs/` | Architecture & review guides (`PROJECT_STRUCTURE.md`) | Repository organization overview. |

## Import Aliases

- `@/*` resolves to `frontend/src/*`
- `@core/*` resolves to `core/*`

*(Configured identically in `tsconfig.json` and `vite.config.ts`; `core/` and `tests/` use standard relative `.ts` imports so Node's native test runner executes without a custom loader.)*

## Commands (Run from Repository Root)

- `npm run dev` — Start local Vite development server
- `npm run build` — Run TypeScript check (`tsc -b`) and build production bundle to `dist/`
- `npm run preview` — Preview built bundle in `dist/`
- `npm run test:engine` — Execute engine unit tests in `tests/analytics.test.ts`
