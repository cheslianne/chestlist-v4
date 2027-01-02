# Chestlist v4

**A calm, warm matte minimalist Personal Finance & Life Operating System** built for Filipino students and young professionals — uniting integer-centavo PHP budgeting, Alkansya savings goals, debt reminders, and manual wallets with an energy- & cycle-aware planner, growing habit forest, 6-area life compass, PIN-locked AES-256-GCM diary, monthly photo bookshelf, library, learning tracker, and bucket list across **8 spaces**.

---

## Polyglot Architecture (`TypeScript` · `Dart 3` · `Modern CSS` · `PL/pgSQL`)

Chestlist v4 evolves the battle-tested v3 specification into a clean, multi-language architecture engineered to run inside a **single ₱0/month Render Docker container** while keeping `HttpOnly` Diary unlock cookies same-origin and sharing typed Dart models ready for a 2027 **Flutter** mobile app.

```mermaid
flowchart TD
    User["User (Desktop 1440 / Tablet 834 / Mobile 360)"]
    SPA["apps/web — React 19 + Layered CSS Design System + Motion v12\n(4 Warm Matte Themes · Light & Warm Dark · View Transitions · PWA)"]
    Hono["apps/api — Node 22 Hono v4 Gateway & Core (:3000)\n(Static SPA · JWT Auth · Diary PIN & AES-256-GCM · Atomic Finances · Planner · Bookshelf)"]
    Dart["services/dart-engine — Dart 3 AOT Server (127.0.0.1:4001 · ~25 MB RAM)\n(Parallel Book Search · Music Catalog · Google Calendar · Intervals.icu · Wrapped Analytics)"]
    DartPkg["packages/chestlist_dart\n(Shared Pure Dart Models · Flutter-Ready)"]
    Design["packages/design-system\n(Layered Modern CSS · @layer tokens/themes/materials/motion/components)"]
    Domain["packages/domain\n(Pure Zero-I/O Centavo, Date & Rule Math)"]
    Supa["Supabase PostgreSQL 15+ & Private Storage\n(Strict Per-User RLS · SECURITY INVOKER ACID RPCs · Expiring Signed URLs)"]

    User -->|"Same-Origin HTTPS + HttpOnly Cookie"| Hono
    Hono --> SPA
    SPA --> Design
    Hono --> Domain
    Hono -->|"Internal Loopback + Ephemeral Secret"| Dart
    Dart --> DartPkg
    Hono -->|"User-JWT RLS & Service Role"| Supa
```

---

## Technology Stack

| Layer | Technologies | Engineering Purpose |
|---|---|---|
| **Design System & Motion** | `packages/design-system/` — Pure Layered CSS (`@layer tokens, themes, materials, motion, layout, components`), `color-mix()`, View Transitions API, CSS Scroll-Driven Animations, `@starting-style` popovers/dialogs, `motion` v12 | 4 warm matte light + Warm Dark themes (`Blush & Espresso` default), tactile stationery surfaces (paper, Polaroid, cloth spines, vinyl, corkboard), WCAG 2.1 AA contrast, strict `prefers-reduced-motion` |
| **Web Client (`apps/web`)** | React 19, Vite 8, TypeScript, Tailwind CSS v4, TanStack Query, Hono RPC (`hc<AppType>`), Fraunces + Poppins + Patrick Hand, Radix UI, PWA | Responsive 8-space workspace with Desktop sidebar, Mobile 5-icon floating capsule dock + Header Space Switcher (`ADR-073`), Discrete Mode, EXIF-stripping WebP uploads |
| **Core Gateway (`apps/api`)** | Node.js 22, Hono v4, Zod 4, OpenAPI 3.1 + Scalar `/api/docs` | Same-origin BFF isolating secrets, JWT verification, scrypt + AES-256-GCM Diary vault, atomic Finance RPCs, AI Vision/categorization, and loopback proxy to Dart |
| **Integrations & Analytics (`services/dart-engine`)** | **Dart 3** (`shelf` + `shelf_router`, compiled via `dart compile exe` to a ~12 MB AOT binary) + `packages/chestlist_dart` | Parallel `Future.wait` external aggregators (Open Library + Hardcover Filipino book ranking, Deezer/iTunes/LRCLIB music catalog, Google Calendar sync, Intervals.icu watch sync) & Year-in-Numbers / Wrapped analytics |
| **Database & Storage** | Supabase PostgreSQL 15+, 36+ versioned SQL migrations, `SECURITY INVOKER` PL/pgSQL ACID RPCs, Private `memories` Bucket | Integer centavos (`BIGINT`), `auth.uid() = user_id` RLS on every user table, row-locked atomic ledger & overpayment-guarded debt payments (`FOR UPDATE`) |
| **Ops & Quality** | Multi-stage `Dockerfile`, `render.yaml`, GitHub Actions CI (`dart analyze`, `dart test`, AOT compile, Vitest, Playwright a11y matrix) | Single-container Render free-tier deployment (~110 MB total RAM), automated security & WCAG AA verification |

---

## The 8 Spaces

| Space | Sub-Tabs / Modules | Highlights |
|---|---|---|
| **Overview** | Unified Home + Year in Numbers | Vision board corkframe, Morning/Night daily check-in, 7-day Week Strip, **Sunday Reset** with immutable unaccomplished task history, Your Day capsule timeline, Money Pulse, **Chesty Companion**, and **Discrete Mode** (`₱••••`). |
| **Planner** | `Today` · `Calendar` · `Habits` · `Goals` · `Meals` | Draggable 15-min Time Grid, Routines, Hydration Glass, Affirmation sticky note, optional Focus Timer, Google Calendar + `.ics` import, 12-month Habit Grid + 5-Stage Growing Tree, 6-Area Life Compass, and Meals + grocery receipt scan. |
| **Energy & Cycle** | `Dashboard` · `Mood & Patterns` · `Trackers` | 24-hour Sleep dial + 4-cell Energy battery, opt-in Menstrual Cycle calendar (RA 10173 SPI, non-medical), Watch sync (Screenshot OCR / Export ZIP / Huawei OAuth / Intervals.icu), 11 bunny mood stickers, and Year in Pixels. |
| **Finances** | `Budget` · `Savings` · `Debt & Wallet` · `Cravings` | Weekly PHP integer-centavo (`BIGINT`) budget (`Asia/Manila` Sunday 23:59 cutoff), 13 customizable categories + learned rules, Alkansya jars with coin drops & atomic withdrawals, Debt installment cups, manual wallets (`last4` max), and Cravings linked to expenses. |
| **Keepsakes** | `Diary 🔒` · `Bookshelf` · `Achievements` | Server PIN-locked AES-256-GCM Diary (scrypt, 5-attempt escalating lockout, 10m sliding `HttpOnly` cookie, one-way mood isolation, spinning vinyl song suggestions), unlocked 3D Flip Book Photo Bookshelf (<=5 EXIF-stripped WebP/day), and Achievements trophy shelf. |
| **Library** | List & Bookshelf views | Open Library + Hardcover Filipino-first book search, covers, genre tags, page-by-day reading logs, quotes, and yearly reading goal. |
| **Learning** | Cards & Sortable Table | Courses, tickable modules, and quick study-minute logging (`+15m / +30m / +1h`). |
| **Bucket list** | Active & Done Polaroids | Life goals by category & target year, optional Savings Jar link, and Polaroid photo proof on completion. |

---

## Security & Privacy (RA 10173 Aligned)

- **Zero Bank Logins or OTP Storage:** Accounts are added manually (`last4` max); totals derive strictly from ledger records (`R-36`).
- **Defense-in-Depth Isolation:** PostgreSQL RLS on every `public.*` table + verified JWT auth on every protected API endpoint.
- **Server-Only Diary Vault (`ADR-006`):** scrypt PIN hashing, 5-attempt escalating lockout (`60s` → `300s` → `900s`), 10-minute sliding `HttpOnly` unlock cookies, and field-level AES-256-GCM encryption.
- **One-Way Privacy & SPI (`ADR-020`, `ADR-021`):** Opt-in cycle & sleep biometrics, RAM-only image processing (screenshots/receipts never stored), and strict one-way diary isolation.
- **Loopback Engine Isolation (`ADR-071`):** `services/dart-engine` listens strictly on `127.0.0.1:4001` with an ephemeral per-boot `X-Internal-Token` — never exposed publicly.

---

## Repository Structure & Branching Workflow (`ADR-070`)

```text
chestlist-v4/
├── packages/
│   ├── design-system/   # Layered Modern CSS (@layer tokens, themes, materials, motion, layout, components)
│   ├── chestlist_dart/  # Pure Dart 3 domain models & calculators (shared with 2027 Flutter app)
│   └── domain/          # Pure zero-I/O TypeScript calculators & Zod contracts
├── services/
│   └── dart-engine/     # Dart 3 (shelf + shelf_router) AOT integrations & analytics engine
├── apps/
│   ├── api/             # Node 22 Hono v4 gateway & core API
│   ├── web/             # React 19 + Vite 8 + Tailwind v4 + Motion v12 SPA
│   └── web-svelte/      # Svelte 5 client in plain JavaScript, replacing apps/web in phases (ADR-090)
├── supabase/migrations/ # Sequential PostgreSQL migrations with RLS & ACID RPCs
├── docker/              # Dual-process container supervisor entrypoint
└── docs/                # Canonical specs, ADRs (ADR-001 through ADR-090), and UAT matrix
```

**Clean Branching Policy:** Only `main` (production) and `dev` (integration) are permanent branches. All changes land via short-lived `feat/*`, `fix/*`, or `docs/*` branches that squash-merge into `dev` and auto-delete immediately.

---

## Local Development & Verification

### Dart 3 Engine & Shared Package
```bash
cd packages/chestlist_dart && dart pub get && dart analyze && dart test
cd services/dart-engine && dart pub get && dart analyze && dart test
dart run bin/server.dart
```

### Full Stack (Docker — Mirrors Render Production)
```bash
cp .env.example .env.local
docker build -t chestlist-v4 .
docker run -p 3000:3000 --env-file .env.local chestlist-v4
```

### Documentation Index
- **Architecture & Decisions:** [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/DECISIONS.md`](docs/DECISIONS.md), [`docs/ROADMAP.md`](docs/ROADMAP.md)
- **Design System & UX:** [`DESIGN.md`](DESIGN.md), [`docs/DESIGN_SYSTEM.md`](docs/DESIGN_SYSTEM.md), [`docs/UX_FLOWS.md`](docs/UX_FLOWS.md)
- **Contracts, Security & Testing:** [`docs/API.md`](docs/API.md), [`docs/DATABASE.md`](docs/DATABASE.md), [`docs/SECURITY.md`](docs/SECURITY.md), [`docs/TESTING.md`](docs/TESTING.md), [`docs/UAT.md`](docs/UAT.md)
