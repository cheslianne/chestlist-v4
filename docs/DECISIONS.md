# Architecture & Product Decisions (DECISIONS.md)

**Product:** Chestlist (`chestlist-v4` → Life + Finance OS Blueprint v4.0)
**Last Updated:** 2026-12-22

This log is the permanent record of every product and technical decision. Do not re-debate or silently contradict accepted decisions — propose a new superseding ADR if circumstances change.

---

## Part A — Foundational Product Decisions (Carried Forward from v1, C1–C17)

| ID | Status | Decision | Impact |
|---|---|---|---|
| **C1** | Accepted | Real backend authentication (email/password, Google/Apple OAuth, passkeys in Phase 6) | Supabase Auth + `profiles` |
| **C2** | Accepted | Zero fake social proof (no fabricated testimonials, ratings, user counts, or "Free forever" claims) and strictly truthful privacy & non-medical copy | Landing, Settings, Energy & Cycle, `SECURITY.md` §6 |
| **C3** | Accepted | Diary PIN is a **server-verified app lock** (strong hashing, attempt limits, escalating lockout) — never described as a "client-side encrypted vault" | `ADR-006`, `notes_security`, `SECURITY.md` |
| **C4** | Accepted | No bank syncing, no "coming soon" bank links, and no Open Finance wording. Users add accounts manually and Chestlist computes totals | Wallet UX, `accounts.connection_type` |
| **C5** | Accepted | Provider-agnostic music pipeline beyond Spotify alone (Deezer primary lookup + 30s preview, Spotify Search verifier + optional embed) | `API.md`, `ARCHITECTURE.md` |
| **C6** | Accepted | No background audio, lofi radio, vinyl static, or ambient chimes anywhere. Vinyl is strictly a visual for an attached diary song | `Diary` module, `AttachedSongPlayer` |
| **C7** | Accepted | Wallet supports `bank`, `ewallet`, `digital_bank`, and `cash_stash` accounts only — no transit, ticket, or loyalty passes | `accounts.type` |
| **C8** | Accepted | Single reward currency in Companion phase: **Stars** (XP and Petals permanently retired) | `companion`, `reward_events` |
| **C9** | Accepted | Two independent mascot systems: (a) daily checklist progress (computed, never stored) and (b) long-term Chesty level from Stars/streaks (stored) | `ChecklistMascot`, `companion` |
| **C10** | Refined | Weekly budget rollover uses Monday–Sunday (`Asia/Manila`); **Refined by ADR-014** designating **Sunday** as official Reset & Reflection Day with unaccomplished history | See `ADR-014` |
| **C11** | Accepted | Paste-to-import only (no on-device SMS reading). Strip OTP-like codes before parsing and reject OTP-only messages. Never store raw pasted text | `PasteImportModal`, `/api/v1/import/parse` |
| **C12** | Amended by ADR-063 | No receipt OCR / receipt scanner, except the grocery list scan in Planner › Meals | The photo is read in memory and never stored |
| **C13** | Superseded | Originally fixed 8 categories → **Superseded by ADR-002** (13 customizable default categories + subcategories + legacy alias mapping) | See `ADR-002` |
| **C14** | Accepted | Financial totals are always computed from real ledger records (Rule `R-36`) | Overview, Finances |
| **C15** | Accepted | Savings daily/weekly pace figures (Rule `R-12`) are always computed dynamically — never hardcoded copy like "₱120/day" | Savings views |
| **C16** | Accepted | Calm Reset archives active financial trackers, preserves diary/life history/settings/Stars, creates a server-side snapshot first, and offers explicit download | `/api/v1/reset/calm` |
| **C17** | Superseded | Raw v1 Stitch design tokens → **Superseded by ADR-008, ADR-016 & ADR-025** (Approved 5-Theme Stitch UI Kit + WCAG-AA hardening + Bold Poppins + 5-UI Architecture) | See `ADR-008`, `ADR-016`, `ADR-025` |
| **C18** | Superseded | Fastify + Prisma + Neon + Anthropic → **Superseded by ADR-001** (Supabase + Express + Gemini) | See `ADR-001` |

---

## Part B — Core v3 Hardening & Reconciliation ADRs (ADR-001 to ADR-012)

### ADR-001 — Standardize on Supabase + Express BFF + Gemini Stack
- **Status:** Accepted (Supersedes C18)
- **Decision:** Standardize on **React 19 + Vite 8 + Tailwind v4** frontend, **Express (TypeScript)** backend API/BFF for all server-only secrets (Gemini AI, Diary PIN/encryption, music adapters, SMS/CSV import, Huawei Health OAuth, signed storage URLs, scheduled jobs), **Supabase** (PostgreSQL + Auth + RLS + Storage), and **Google Gemini** (`@google/genai`: `gemini-3.1-flash-lite` primary + `gemini-4-hydrogen` hedged fallback, plus stronger Gemini model for deep weekly pattern analysis & Vision sleep screenshot extraction).

### ADR-002 — Expand to 13 Customizable Categories + Subcategories + Learned Rules
- **Status:** Accepted (Supersedes C13)
- **Decision:** Adopt v3's **13 Philippine-tailored default categories** + 60+ subcategories + custom user categories + per-user `learned_category_rules`, with legacy alias compatibility (`School → Education`, `Shopping → Apparel`, `Entertainment → Culture`).

### ADR-003 — Unify Category Limit Warning Threshold at 80% / 100%
- **Status:** Accepted
- **Decision:** Standardize everywhere (`CategoryLimitsGrid`, Notification Bell, API): `< 80%` `normal`, `80%–99%` `near` (`"Malapit na sa limit"`), `>= 100%` `over` (`"Lampas na"`).

### ADR-004 — Standardize on 10 Mood Tags (Including `Inspired` & `Yearning`)
- **Status:** Accepted
- **Decision:** Canonicalize all **10 moods** shared across Diary and Energy & Cycle (`Happy`, `Calm`, `Excited`, `Grateful`, `Inspired`, `Tired`, `Anxious`, `Sad`, `Frustrated`, `Yearning`). One-way privacy boundary enforced via `ADR-021`.

### ADR-005 — Default 6 Song Suggestions & Provider-Agnostic Server Pipeline
- **Status:** Accepted
- **Decision:** Default **6** songs per diary note (configurable 5–8; search up to 8) via server-side Gemini → Deezer (primary + 30s preview) → Spotify Search (verifier + optional embed). Retain local `MOCK_SONG_CATALOG` for dev/test only.

### ADR-006 — Server-Verified Diary PIN & Field-Level AES-256-GCM Encryption
- **Status:** Accepted (P0 Security Hardening)
- **Decision:** Replace client-side FNV-1a `hashPin` (`src/api.ts`) with server-only `notes_security` (Argon2id/scrypt, 5-attempt escalating lockout `60s/300s/900s`, 10-min sliding unlock token) and server-side AES-256-GCM encryption for `diary_entries.body_ciphertext` (and sensitive cycle notes) using `DIARY_ENCRYPTION_KEY`. Remove `notes_pin_hash` from `profiles` and `auth.users` metadata.

### ADR-007 — Unified `transactions` Ledger & Removal of `account_number`
- **Status:** Accepted
- **Decision:** Drop legacy unused `public.expenses` table and prohibited `accounts.account_number` column (`last4` max 4 digits only). All financial flows live in `transactions` with `deleted_at` soft deletes and unique partial index on `(user_id, external_ref)`.

### ADR-008 — WCAG-AA Hardened Theme Palette as Base Color Tokens
- **Status:** Accepted (Extended by ADR-016 & ADR-025)
- **Decision:** Retain WCAG 2.1 AA contrast (`>= 4.5:1` body/button text via `--c-primary-btn`, dark text on category pastels) across all 5 Stitch themes.

### ADR-009 — Mandatory Backing Account on Savings Goals & All 4 Account Types
- **Status:** Accepted
- **Decision:** Support `Bank`, `E-wallet`, `Digital bank`, and `Cash stash` everywhere; require `backing_account_id` on savings goals (`R-14`).

### ADR-010 — Honest Server-Backed Export Copy
- **Status:** Accepted
- **Decision:** Use truthful export wording (`"Download a personal backup copy of your Chestlist data anytime."`), never implying browser-only storage.

### ADR-011 — Restrict LocalStorage Fallback Strictly to Dev/Demo Mode
- **Status:** Accepted
- **Decision:** Disable `localStorage` auth and sensitive data caching in `NODE_ENV=production`; allow demo mode only when `import.meta.env.DEV && VITE_ENABLE_DEMO_MODE === 'true'`.

### ADR-012 — Decompose `src/api.ts` Monolith into Modular Domain & Service Layers
- **Status:** Accepted
- **Decision:** Split the 7,966-line `src/api.ts` into pure calculators (`src/domain/*`), focused client services (`src/services/*`), and modular Express routes/services (`server/`).

---

## Part C — Life + Finance OS Expansion ADRs (ADR-013 to ADR-025)

### ADR-013 — Vertical Sidebar Spaces + Horizontal Module Sub-Tabs & Separating Checklist from Diary
- **Date:** 2026-12-08
- **Status:** Partially Superseded by `ADR-025` *(Checklist separation from PIN-locked Diary retained; 8-space list, Quick-Capture, and Mobile "More" drawer superseded by streamlined 5-UI architecture in `ADR-025`)*
- **Decision (Retained Principle):** Keep daily Checklist + 5-state Mascot unlocked inside `Planner` and strictly separated from PIN-locked `Diary` (now housed inside `Keepsakes → Diary 🔒`). Use a collapsible Left Vertical Sidebar + Horizontal Module Sub-Tabs without copying third-party reference app names.

### ADR-014 — Sunday as Official Reset Day + Weekly Unaccomplished History & Timing Safety
- **Date:** 2026-12-08
- **Status:** Accepted (Refines C10)
- **Decision:**
  1. **Sunday** is Chestlist's dedicated **Reset & Reflection Day** (`Asia/Manila` default).
  2. **Timing Safety:** Users can run their **Sunday Reset Ritual** anytime on Sunday (reviewing Mon–Sun spending so far, triaging unaccomplished tasks, setting next week's budget & focus), while the actual Finance week cutoff strictly finalizes at **Sunday 23:59:59 → Monday 00:00 `Asia/Manila`** so Sunday evening expenses still land in the ending week cleanly.
  3. Every closed week writes an immutable `weekly_reviews` snapshot preserving completed counts AND **unaccomplished tasks** with explicit triage (`Move to next week`, `Return to Inbox`, or `Archive / Let go`), habit summary, sleep/energy summary, and Finance recap (`R-9`).

### ADR-015 — Original Chestlist Planner & Compact Optional Focus Timer (Inspired by, Never Copied from References)
- **Date:** 2026-12-08 *(Updated 2026-12-09)*
- **Status:** Accepted
- **Decision:** Build an original Chestlist Planner inside the consolidated `Planner` space (`Today · Calendar · Habits · Goals`):
  - **Phase B (Core Planner):** `Today` (custom time blocks, Top 3 Priorities, 4 priority tiers, Hydration cups, Daily Affirmation, End-of-Day notes, unlocked Checklist + 5-state Companion), `Calendar` (Weekly/Monthly + quiet Finances due-date markers + Tasks/Projects queues).
  - **Phase C (`Habits` & `Goals` tabs inside `Planner`):** 12 monthly habit grids + 5-stage Growing Habit Tree + Daily Forest + Yearly breakdown, plus 6 Areas of Life Compass, Goals & Sub-Goals, and Word of the Year.
  - **Phase D (Focus & Calm Review):** Keep a **compact optional Focus Timer** (`Start / Pause / Reset`, tucked cleanly inside `Planner → Today`, never cluttering `Overview`) plus non-judgmental Planned vs. Actual reflection and `.ics` timetable import.

### ADR-016 — Warm Matte Minimalist Aesthetic ("Anti-AI-Slop") + Visual Approval Gate
- **Date:** 2026-12-08 *(Gate Passed 2026-12-09)*
- **Status:** Accepted — Visual Approval Gate **PASSED** (Final Visual Spec Locked in `ADR-025` & `DESIGN_SYSTEM.md`)
- **Decision:** Enforce strict Anti-AI-Slop rules (warm matte canvases, crisp `1px` hairline borders, high-contrast curated color accents, zero neon gradients/glow blobs/sparkle-spam). Interactive HTML prototypes were reviewed and iterated with the user until the 5-UI Stitch UI Kit prototype (`chestlist_v4_stitch_5ui.html`) received full approval.

### ADR-017 — Unlocked Bookshelf & Monthly Photo Calendar (Up to 5 WebP Photos/Day)
- **Date:** 2026-12-08
- **Status:** Accepted (Phase E — Housed in `Keepsakes → Bookshelf`)
- **Decision:** Unlocked sub-tab beside PIN-locked Diary inside `Keepsakes` (private per-user via Auth + Storage RLS); up to **5 photos/day** compressed client-side to **WebP** (`max 1440px`, `<= 500 KB` stored + `320px` thumbnail, EXIF GPS stripped) served via short-lived signed URLs from private `memories` bucket.

### ADR-018 — 3-Tier Huawei Smartwatch (Android + Huawei Health) Sync + Gemini Pattern Coach
- **Date:** 2026-12-08
- **Status:** Accepted
- **Context:** The user wears a Huawei smartwatch paired with an **Android phone** running the **Huawei Health app** (installed via AppGallery/APK). Huawei Health on non-Huawei Android does not natively write to Google Health Connect, while Huawei Health Kit provides a Cloud REST API (`health-api.cloud.huawei.com`) once Cloud Data Sharing is enabled in Huawei Health (`Settings → Privacy Management → Data Sharing and Authorization → Huawei Health Kit`).
- **Decision:** Implement a 3-tier progressive path optimized for Android + Huawei Health:
  1. **Tier 1 (Phase B — Day 1, Zero Wait):** Manual morning check-in **plus** `"Import Huawei Health Screenshot"` via **Gemini Vision** (`POST /api/v1/energy-cycle/import-huawei-screenshot`) extracting total sleep, deep/light/REM stages, bedtime/wake-up, and sleep score instantly (screenshot processed in RAM and discarded immediately).
  2. **Tier 2 (Phase D — Android Automation):** Token-authenticated personal webhook (`POST /api/v1/energy-cycle/health-sync`) supporting **MacroDroid / Tasker** routines on Android.
  3. **Tier 3 (Phase F — Direct Cloud OAuth):** Official **Huawei Health Kit Cloud REST API** OAuth 2.0 on Express backend (fast-tracked via Huawei AppGallery Connect **Developer Sandbox/Personal Mode** for personal + close-friends use, with encrypted tokens in server-only `health_integrations`).
  4. **Gemini Pattern Engine:** Deterministic capacity rules + Gemini Day Coach & 14–60 day pattern insights — always user-confirmed and non-medical.

### ADR-019 — Defer Detailed Workout & Meal Calorie Logs
- **Date:** 2026-12-08
- **Status:** Accepted
- **Decision:** Keep lightweight Hydration cups in `Planner → Today`; defer detailed workout sets/weight/reps and meal calorie logging to `ROADMAP.md` → `DEFERRED`.
- **Amendment (2026-12-17):** Promoted for the January 1 build: a quick workout log ("Move my body": slide to complete, type, minutes) and a **meal tag** on Food expenses (breakfast / lunch / dinner / snack) so Wrapped can count meals. Calorie logging stays out. Lifting sets/reps/kg and the full meal planner with grocery list are planned for January–February (ROADMAP).

### ADR-020 — Treat Menstrual Cycle & Biometric Sleep Data as RA 10173 Sensitive Personal Information
- **Date:** 2026-12-08
- **Status:** Accepted
- **Decision:** Classify `cycle_logs`, `daily_energy_logs` (biometrics), and `health_integrations` as RA 10173 Sensitive Personal Information (SPI): explicit opt-in consent, strict RLS, encrypted cycle notes & OAuth tokens, zero biometric values in logs, export/delete portability, and prominent non-medical disclaimer.

### ADR-021 — One-Way Mood Privacy Boundary (`Energy & Cycle` → `Keepsakes → Diary`)
- **Date:** 2026-12-09
- **Status:** Accepted
- **Decision:** Daily mood logged in unlocked `Energy & Cycle` may gently pre-fill a suggestion when composing a `Diary` entry for that day, whereas PIN-locked `Diary` entries and private diary moods **NEVER** leak out to `Energy & Cycle`, `Overview`, or any unlocked view.

### ADR-022 — Quiet Cross-Space Connections & Lightweight `.ics` Calendar Import
- **Date:** 2026-12-09
- **Status:** Accepted
- **Decision:**
  1. Allow optional, toggleable soft markers inside `Planner → Calendar` surfacing **Debt due dates** and **Savings goal deadlines** from `Finances` (read-only links — zero double entry).
  2. Support lightweight, one-time/re-importable **`.ics` timetable upload** (`Phase D`) to import school/work recurring schedules into `Planner` without building heavy 2-way Google Calendar OAuth sync.

### ADR-023 — Discrete Mode for Public & School Screens (Quick Capture Removed)
- **Date:** 2026-12-09
- **Status:** Accepted
- **Decision:** Provide a one-click **Discrete Mode** eye toggle in the sidebar footer (and mobile header), persisted in profile preference: masks exact `₱` monetary figures (`₱••••`) across `Overview` & `Finances` summaries AND replaces explicit cycle phase labels (`"Menstrual · Day 2"`) on `Overview` with neutral capacity copy (`"Rest day · Gentle pace"`), keeping full details safely inside `Energy & Cycle`. Global Quick Capture (`Cmd+K`) is explicitly **removed** per user direction (`ADR-025`).

### ADR-024 — Personal-First + Close-Friends Rollout Model (`chestlist-v4`)
- **Date:** 2026-12-09
- **Status:** Accepted
- **Decision:** Target `chestlist-v4` as the single active repository for **personal use first, expanding optionally to close friends (`1–20` users)**. Keep hosting lean (`$0–$5/month` target) and use Huawei Developer Sandbox/Personal Mode to accelerate Huawei Health Kit testing, while retaining production-grade multi-tenant RLS, encryption, and configurable soft AI/Storage quotas so public expansion later requires zero re-architecture.

### ADR-025 — Approved Stitch UI Kit Design System, 5-UI Consolidated Architecture, Bold Poppins & Light-First Rollout
- **Date:** 2026-12-09
- **Status:** Accepted (Supersedes `ADR-013` 8-space nav & Quick Capture; Resolves `ADR-016` Visual Approval Gate). **Amended by ADR-049 (2026-12-18):** 4 themes instead of 5 (Sand & Terracotta retired, Blush & Espresso default).
- **Context:** After evaluating interactive layout prototypes and user-provided Stitch UI Kit screens, the user approved consolidating Chestlist to **5 clean, zero-overflow UIs** styled with the exact **5-Theme Stitch UI Kit**, **ExtraBold/Bold Poppins**, and tactile micro-interactions.
- **Decision:**
  1. **5 Cohesive UI Spaces (Zero Mobile "More" Drawer):**
     - `Overview` (Unified Home + Week Strip + Sunday Reset + Energy/Cycle Glance + Top Priorities + Habit Tree + Money Pulse)
     - `Planner` (`Today` · `Calendar` · `Habits` · `Goals`)
     - `Energy & Cycle` (`Dashboard` · `Mood & Patterns`)
     - `Finances` (`Budget` · `Savings` · `Debt & Wallet`)
     - `Keepsakes` (`Diary 🔒` · `Bookshelf`)
     - Desktop uses the collapsible vertical sidebar + horizontal sub-tabs; Mobile uses the **Stitch Floating 5-Icon Capsule Dock** with direct 1-tap access to all 5 spaces.
  2. **Explicit Removals:** Remove Global Quick Capture (`Cmd+K` bar/modal), Mobile "More" overflow drawer, separate top-level `Habits` / `Compass` / `Diary` / `Bookshelf` sidebar tabs, separate Vision Board tab (Word of the Year & focus live in `Planner → Goals`, visual memories in `Keepsakes → Bookshelf`), and Overview Focus Timer.
  3. **5 Exact Stitch Light Themes (`Sand & Terracotta` Default):** Ship `sand-terracotta` (default), `blush-espresso`, `pistachio-cream`, `honeybee-amber`, and `sakura-blossom` in Phases A–C with WCAG 2.1 AA small-text hardening (`--c-primary-btn`). Defer **Warm Dark Mode** to **Phase D**.
  4. **Bold/ExtraBold Poppins Across All Themes:** Bundle `@fontsource/poppins` (`500, 600, 700, 800`) uniformly across all 5 themes (`600` body, `700` controls, `800` headings/wordmark/KPI numbers with `tabular-nums lining-nums`).
  5. **UI & Motion Library Stack:** Use **`shadcn/ui`** (Radix UI accessible primitives) + **`Animate UI`** (open-source copy-paste animated components & icons powered by our existing `motion` `^12.23.24` dependency) + `lucide-react` inside Stitch circular medallions. Skip GSAP (redundant) and UI Lora (freemium/React Native).
  6. **Compact Optional Focus Timer:** Retain a minimal, unobtrusive Focus Timer (`Start / Pause / Reset`) tucked inside `Planner → Today` (Phase D).

- **Amendment (2026-12-17):** New features (Routines, Meals, Reset, Your year, Bucket list, Library, Learning, Workouts) are **tabs inside the 5 spaces**, never new top-level spaces or sidebar items.

### ADR-026 — Instagram-Style Song Suggestions, Spotify Listening Taste & Backup AI Provider
- **Date:** 2026-12-12
- **Status:** Accepted (Supersedes the "Spotify user-library OAuth linking" item on the `ROADMAP.md` anti-roadmap)
- **Context:** The user wants diary song suggestions as accurate and quick as Instagram Stories' music sticker, without being tied to one AI provider. Spotify still lets Development Mode apps read a user's top items and recent plays (Premium account required, up to 5 authorized users, which fits `ADR-024`), but no longer gives small apps its own recommendations or related-artists endpoints.
- **Decision:**
  1. **Instagram-style panel:** `For you` (matched to the diary entry) and `Trending in PH` (Apple Music Top Songs, Philippines) tabs; an instant list on open (last verified picks for that mood + curated real songs), replaced by the AI's picks when ready; full-song Spotify clips start at the chorus detected from synced lyrics.
  2. **Ranking, not training:** AI proposes 12 songs; anything iTunes/Deezer cannot find is dropped; the rest are ranked by AI fit + optional Last.fm listening data + a small trending boost + the user's likes, attached songs, skips, dislikes and Spotify top artists. Max 2 songs per artist. Skips are recorded only when the user picks a different song, not on closing the panel.
  3. **Spotify listening taste (read-only):** add `user-top-read` and `user-read-recently-played` scopes. The browser fetches top artists, top tracks and recent plays at most every 12 hours and stores names only. They are sent per request as a taste hint, never stored server-side, and never outrank a clearly better match for the entry.
  4. **Backup AI provider:** any OpenAI-compatible API (`FALLBACK_LLM_*`) takes over when Gemini is missing or out of quota. Raw diary text is only ever sent to Gemini; the backup receives mood, themes and the short summary.
- **Consequences:** Existing Spotify connections must reconnect once to grant the new read scopes (the song panel explains how). Public launch beyond 5 Spotify users would require Spotify extended quota; without it, Spotify taste simply stays off for those users.

### ADR-027 — Walking Streak from Huawei Health; Strava Not Adopted
- **Date:** 2026-12-13
- **Status:** Accepted (Narrows `ADR-019`: recorded walks/runs are summarized, detailed sets/reps and meals stay deferred)
- **Context:** The user wants a 🔥 streak on Overview for her fitness journey ("did I walk today?") and considered the Strava API. Since June 2026 Strava requires developers to hold a paid Strava subscription, and its API Agreement (Nov 2024) bans using Strava data in AI models, which would keep it out of the Gemini Day Coach and Patterns. Strava also only sees workouts started on purpose, while the user's Huawei watch counts steps all day. The real Huawei "Request your data" export is a password-protected (WinZip AES) ZIP of ~60 JSON files (~200 MB) whose field names the original JSON importer did not recognize.
- **Decision:**
  1. **Source:** daily steps from Huawei (export backfill + existing Phase F Health Kit sync); recorded workouts from the export's Motion path data. No Strava integration at ₱0 budget.
  2. **Streak rule:** a day counts when steps reach the personal daily goal (default 5,000, range 1,000–50,000) **or** any workout was recorded. Today never breaks the streak while it is in progress (`streakAtRisk`). Measured against today in `Asia/Manila`. Pure math in `src/domain/fitness.ts`.
  3. **On-device export reading:** the browser opens the ZIP with the user's password (`@zip.js/zip.js`, lazy-loaded), skips unused files (e.g. 50 MB of raw heart rate), and uploads only a ~70 KB `chestlist-huawei-summary` (`src/domain/huaweiExport.ts`). Raw files and the password never reach the server.
  4. **Storage:** daily steps stay in `daily_energy_logs.steps`; workouts in new server-only `fitness_activities` (no GPS); goal in `fitness_settings`.
- **Consequences:** Strava can be added later as an extra activity source if the user subscribes; streak logic would not change. Health Service Kit cloud sync brings steps, sleep and recorded workouts (scope `activityrecord.read`) and catches up on missed days, so export imports are only needed for history before the connection.

### ADR-028 — Read-Only Google Calendar via Secret iCal Link
- **Date:** 2026-12-14
- **Status:** Accepted (Extends `ADR-022`: still no Google OAuth or two-way sync)
- **Context:** The user wants her Google Calendar in Planner. Google Calendar API OAuth for a personal app in "Testing" status expires its authorizations after 7 days, and publishing needs sensitive-scope verification. Google also offers each calendar a private "Secret address in iCal format".
- **Decision:**
  1. **One-way, read-only:** Google → Chestlist only, using the secret iCal link. Events show on `Planner → Calendar` (week & month) and `Planner → Today` with a Google tag; they are edited in Google, never by Chestlist.
  2. **Live feed reader** (`src/domain/icsFeed.ts`): time zones (incl. DST), all-day & multi-day, DAILY/WEEKLY/MONTHLY/YEARLY repeats with INTERVAL/COUNT/UNTIL/BYDAY/BYMONTHDAY, EXDATE, RECURRENCE-ID overrides, cancellations; window 60 days back to 180 days ahead.
  3. **Security:** the link is a credential → stored AES-256-GCM encrypted with the events in server-only `calendar_feeds`; never returned by the API; fetched only from `https://calendar.google.com/calendar/ical/...` with redirects refused (no SSRF).
  4. **Refresh:** the Planner refreshes the feed when older than 30 minutes (waits up to 5 s, otherwise shows saved events); failures keep saved events and show a friendly error.
- **Consequences:** Changes in Google appear within ~30 minutes. Chestlist time blocks do not appear in Google. If the user resets the secret address in Google, she pastes the new one.
- **Superseded in part by ADR-029:** the iCal export leaves out birthday events and only covers one calendar, so Google sign-in is now the preferred connection; the link stays as a fallback.

### ADR-029 — Google Calendar via Google Sign-In (Read-Only Calendar API)
- **Status:** Accepted (2026-12-14)
- **Context:** The user wants Planner to show everything Google Calendar shows: events, birthdays and holidays. A test showed the secret iCal feed omits birthdays (Google stores them as `eventType: "birthday"`), and subscribed calendars such as *Holidays in the Philippines* each need their own link. The Calendar API returns every event type by default and lists every calendar the user has ticked.
- **Decision:**
  1. **Google sign-in (OAuth 2.0, offline access)** with only `calendar.calendarlist.readonly` and `calendar.events.readonly`. If the user unticks either box, the grant is revoked and she is asked to try again.
  2. **OAuth app published "In production" but unverified:** personal use only (one user, far below the 100-user cap). Production status avoids the 7-day expiry of Testing-status authorizations; the one-time "Google hasn't verified this app" screen is accepted.
  3. **Sync:** every calendar ticked (`selected`) in Google Calendar, primary first, up to 25 calendars, `singleEvents=true`, window 60 days back to ~13 months ahead; per-day events carry `calendarName`, Google's calendar `color` and `kind` (`birthday` | `event`). Duplicates across calendars are dropped. One failing calendar does not hide the others.
  4. **Security:** the refresh token is the credential → AES-256-GCM in `calendar_feeds.url_ciphertext` (`provider = 'google_api'`), never returned by the API, sent only to `oauth2.googleapis.com`. OAuth `state` is HMAC-signed, expires in 10 minutes and is bound to the `google_calendar` purpose. Disconnecting (or switching to a link) revokes the token at Google. Logs show counts only.
  5. **Expired access:** a `401`/`invalid_grant` keeps saved events, sets `needsReconnect`, and the card shows "Reconnect with Google".
- **Consequences:** Birthdays, holidays and shared calendars appear with Google's colours, refreshed every 30 minutes. Requires `GOOGLE_CALENDAR_CLIENT_ID` and `GOOGLE_CALENDAR_CLIENT_SECRET` on Render; without them the card falls back to the iCal link.


### ADR-030 — Daily Check-ins, Year Grids and the Wrapped Data Model
- **Status:** Accepted (2026-12-14)
- **Context:** The user wants bullet-journal style trackers inside Chestlist, feeding a Spotify-Wrapped style year review (plan: project doc `TRACKERS_AND_WRAPPED.md`).
- **Decision:**
  1. **Two check-ins a day.** Morning: sleep quality 1–5, energy 1–5, top 1–3 priorities. Night: up to 3 of 11 moods ticked by colour (Excited, Happy, Productive, Normal, Yearning / sad, Stressed, Nervous, Annoyed, Bored, Tired, Unwell), crying (count), one daily positive, water, Planner daily habits (ticked live, with Add habit; no separate habit list), book you're reading, priorities done, screen time (typed from Digital Wellbeing), moments (friends, new place, fast food / milk tea).
  2. **Storage:** one `daily_checkins` row per user per Manila day; structured answers as plain columns for grids and Wrapped stats, free text AES-256-GCM encrypted (`private_ciphertext`). Server-only table. The year endpoint never returns free text.
  3. **One streak:** finishing tonight's night check-in for the first time runs Chesty's existing calm daily check-in (+5 ★, shared streak). Editing past days never pays Stars; future days are rejected.
  4. **Year grids** live in Energy & Cycle → Trackers (one grid per Planner daily habit) (the app keeps exactly 5 spaces, ADR-025). Sleep hours and steps come from Huawei automatically.
  5. **Mood visuals:** colour tiles in Chestlist's own palette; original mood characters may come with the UI/UX redesign.
- **Consequences:** Wrapped, insights and mini-Wrapped (later steps) read from this table plus existing energy, fitness and money data. Song of the day was dropped (2026-12-14): Wrapped's soundtrack comes from songs saved on diary entries.

### ADR-031 — Focus Labels, Achievements and Cravings vs Buys
- **Status:** Accepted (2026-12-14)
- **Decision:**
  1. **Focus timer labels:** every focus session can be tagged **Studies, Work or Learning** (`focus_sessions.category`, null for older sessions). "Forgot the timer? Add time" logs minutes by hand. Trackers get Studies / Work / Learning hours grids; the separate "Studied" tick was dropped.
  2. **Achievements** (Keepsakes → Achievements): title, type (certificate, course, milestone, award, other), date (not in the future), optional https-only proof link, optional encrypted note. Delete asks for confirmation.
  3. **Cravings vs buys** (Finances → Cravings): log a wanted item + price; later mark **resisted** or **bought** (undo allowed). Year totals feed Wrapped. "Bought" does not create an expense automatically; the toast reminds to log it.
  4. **One water count:** the check-in's water is the Planner's Hydration Tracker (`daily_plans.hydration_cups`); saving either updates the same number, and the water grid reads both.
  5. All new tables are server-only (RLS on, no browser grants).

### ADR-032 — Letter to Future Me; Yearly Goals Reuse Planner Goals
- **Status:** Accepted (2026-12-14)
- **Decision:**
  1. **Yearly goals** are the existing Planner → Goals (LifeGoal with sub-goals + Vision board); no second goals list. Wrapped reads goals hit from there.
  2. **Letter to future me:** one per year (`future_letters`, AES-256-GCM). Written during its year (or from December of the year before), replaced freely while sealed, and **the server never returns the text before December 1** of that year (Asia/Manila). From December 1 it is read-only.
  3. **New Year card** on Overview from December 26 to January 14 while the letter isn't written: "Set my goals" (opens Planner → Goals at that year) + the letter, with a confirm step before sealing.
- **Platform (2026-12-14):** after features are done, the phone UI will be rebuilt in **React Native (Expo)**, reusing the Express API, Supabase and `src/domain` rules (option B).

### ADR-033 — Groq Is the Main AI for Diary Features
- **Status:** Accepted (2026-12-14)
- **Context:** Gemini's free quota on the main model runs out, so song picks fell to the lite model, which misread entries (love songs for an OJT relief entry).
- **Decision:**
  1. **Groq first** for diary mood reading and song picks (`GROQ_API_KEY`; models `openai/gpt-oss-120b`, then `llama-3.3-70b-versatile`; override with `GROQ_MODELS`). The Groq account has **Zero Data Retention** on and does not train on inputs, so it may read the diary text.
  2. **Gemini second**, unchanged (main model, then lite).
  3. The generic OpenAI-compatible backup (`FALLBACK_LLM_*`) keeps the old privacy rule: mood, themes and summary only, never the diary text. Then hand-picked real songs.
  4. Groq reuses the existing OpenAI-compatible client (`server/services/llmFallback.ts`); `reasoning_effort: "low"` is sent only to gpt-oss models.
- **Also (song fit, same day):** trending songs no longer appear in or boost "For you" (`TRENDING_BONUS = 0`); the prompt first works out what the entry is about and allows love songs only for romance. `trust proxy` is set so rate limiting sees real client IPs behind Render.

### ADR-034 — One Answer, Many Places (Check-in Merges)
- **Status:** Accepted (2026-12-14)
- **Context:** The feature audit found the same question asked in two places. Rules live in `src/domain/sharedDay.ts`; the check-in route applies them, and no database change was needed.
- **Decision:**
  1. **Energy:** saving check-in energy (1–5) also sets the Overview "How charged" level (1 Rest, 2 → 30%, 3 → 50%, 4–5 → 100%). The check-in shows the Overview level when it was changed later; the 1–5 value is kept when it agrees.
  2. **Mood:** the night check-in tiles are the only place to log mood. The Energy & Cycle mood picker is removed; Mood & Patterns counts check-in moods, and an older picker mood only counts for days without check-in moods (history kept). Weather and the short note stay.
  3. **Top 3:** check-in priorities are the Planner tasks starred Top 3 for that day. New priorities create starred tasks, ticking done completes them, and removed ones are unstarred (never deleted).
  4. **Evening:** "One good thing" fills the Planner End-of-Day win unless the win holds something written in Planner; an empty good thing shows the Planner win. Gratitude stays in Planner.
  5. **Say Hi:** from 5 PM (Manila) on today's Overview, Chesty's button reads "Night check-in (+5 ★)" and opens the night check-in, which already pays the shared streak.
  6. **Goals:** the Big Vision list is removed from "Word of the Year & Yearly Focus"; Life Compass → Ideal Vision is the one place for it. Both tables were empty, so nothing was moved.

### ADR-035 — Diary Month Shelf
- **Status:** Accepted (2026-12-14)
- **Decision:** the unlocked diary opens to a shelf of 12 month books for a year (January to December, current month ringed), each with its entry count and a strip of up to 12 mood colours. A year switcher lists every year with entries. Opening a book shows a Monday-first calendar with mood dots (tap a day to open its first entry) and that month's entries, newest first. Search or a mood filter shows matching entries from all years. "Write a new entry" stays above the shelf. PIN, encryption and the editor are unchanged. Rules live in `src/domain/diaryShelf.ts`.

### ADR-036 — Groq for Plan My Day, Patterns and Sleep Screenshots; Tier 2 Card Removed
- **Status:** Accepted (2026-12-14)
- **Decision:**
  1. Plan My Day and pattern insights ask Groq first (same text models as ADR-033), then Gemini, then the deterministic plan. Only aggregated numbers are sent.
  2. Huawei sleep screenshots are read by Groq's vision model (`GROQ_VISION_MODEL`, default `qwen/qwen3.8-27b`, `reasoning_format: hidden`, JSON mode), then Gemini. Images stay in memory and are never stored; the generic backup provider never receives them.
  3. Bedtime + wake-up fill in the sleep hours (`sleepMinutesBetween`, crosses midnight, 15 min–18 h).
  4. The Tier 2 "Android Auto-Sync" card is removed from Energy & Cycle: Huawei Health on non-Huawei Android shares no data that MacroDroid/Tasker could read. The webhook endpoint stays but is unused. Automatic sync goes through Health Service Kit (Tier 3) once Huawei approves the developer application.
  5. "Log moods in the night check-in" opens Overview on the night part (one-time session flag).

### ADR-037 — Installable Web App, Shortcuts and Offline Check-ins
- **Status:** Accepted (2026-12-14)
- **Context:** Chestlist must work like an app on an Android phone by January 1 without a native build (the React Native app moves to 2027).
- **Decision:**
  1. `public/manifest.webmanifest` (standalone, terracotta theme, 192/512/maskable icons) and three home-screen shortcuts: `/?open=expense` (Finances → Budget, focuses the amount), `/?open=checkin`, `/?open=diary`.
  2. A hand-written service worker (`public/sw.js`, registered in production only) caches **only the app's own files**: hashed `/assets` cache-first (max 80), pages network-first with the saved shell as the offline fallback, small public files stale-while-revalidate. It never caches `/api`, auth, integrations or any personal data. `sw.js` and the manifest are served `Cache-Control: no-cache`; CSP adds `worker-src` and `manifest-src 'self'`.
  3. **Offline check-ins — a narrow exception to ADR-011.** The last 3 days of check-ins are kept on the device (`chestlist_checkin_offline_v1`) so the card opens offline; saves made offline are applied locally (`applyCheckinPatch`, shared with demo mode) and queued, then sent in order when back online or on the next app start. A queued save is dropped only when the server answers 400/409/422; offline, signed-out or 5xx keep it. The key is removed on log out. Diary and money data never go offline. Privacy Policy updated.
  4. An "Install Chestlist" banner appears only when the browser offers installing, and can be hidden for good.

### ADR-038 — Phone Audio and the Quick Actions Button
- **Status:** Accepted (2026-12-14)
- **Context:** On an Android phone (Android Chrome, installed app) songs "played" with no sound, and the launcher shows no app shortcuts on long-press.
- **Decision:**
  1. Spotify's Web Playback SDK is used only where it can make sound: `canStreamSpotifyHere()` is false on phones (User-Agent Client Hints `mobile`, else the user agent). Android Chrome often fails its copy-protection (EME) step and reports playing while silent. On phones with Spotify Premium, full songs and picked parts play **in the person's Spotify app through Spotify Connect** (`/me/player/devices` → active device, else a smartphone; `PUT /me/player/play` with `position_ms`; progress polled every ~1.5 s and smoothed; pause/seek through the Web API). The phone app often ignores `position_ms` and starts at 0:00 when it isn't the active player, so Chestlist (a) first transfers playback to it with `play: false` and waits 0.6 s, (b) where the device `supports_volume`, sets the volume to 0 before play, (c) checks the position every ~0.35 s (up to 8 times), seeking to the part while still muted, and (d) restores the saved volume once it is within 2 s of the part, or after the checks run out, on pause, on end and on error. Existing scopes already cover this. If no Spotify app is reachable, the player asks to open Spotify once. Without Premium, phones play the 30-second preview.
  2. The saved-song player no longer runs a pretend timer when there is no audio: the play button is disabled and reads "No preview · tap Open full".
  3. An expired saved preview link is refreshed once (`fetchSongPreview`) and playback resumes; only a second failure marks it unavailable.
  4. A floating "+" button (above the mobile dock, bottom-right on desktop) offers Add expense, Daily check-in and Write diary, sharing `runQuickAction` with the `?open=` shortcuts. It closes on Escape or a tap outside and moves focus to the first action.

### ADR-039 — Push Reminders
- **Status:** Accepted (2026-12-14)
- **Decision:** Web Push notifications through the installed app's service worker, so reminders arrive with Chestlist closed.
  1. **What and when** (`src/domain/reminders.ts`, pure, Manila time; her choices): morning check-in 08:00 and night 21:00, only if that part isn't done (up to 2 h late, never past midnight); water every 2 h 09:00–19:00, skipped when on track (cups ≥ the share of the goal due by that slot); bills and debts 3 days before by default (options: 1 day, due date), with the amount left, 09:00–21:00 only; Sunday summary 19:00 (spent vs weekly budget, check-in streak, steps). Each reminder has a key (e.g. `water:2026-12-15:11`) and is sent once (`reminder_log`, kept 40 days).
  2. **Timer:** pg_cron calls `POST /api/v1/reminders/run` every 5 minutes with `X-Cron-Token`, read at run time from the server-only `app_secrets` table (generated in the migration). The token never appears in code, env vars or chat.
  3. **Keys:** the VAPID key pair is generated by the server on first use and stored AES-256-GCM encrypted in `app_secrets`. No new env vars.
  4. **Devices:** `push_subscriptions` stores each device's subscription encrypted, with a SHA-256 endpoint hash for uniqueness. Devices the push service reports gone (404/410), or that fail 10 times in a row, are removed.
  5. **Screen:** Settings menu → Reminders: turn on or off for this phone (permission asked on tap), switches and times, bill timing chips, and "Send a test". Tapping a notification opens the right screen (`/?open=checkin|water|debts|sunday-reset`).
  6. Logs record counts only. Privacy Policy updated.

### ADR-040 — First-Use Setup
- **Status:** Accepted (2026-12-14)
- **Decision:** A 5-step welcome that opens once, the first time an account uses Chestlist: (1) the name Chestlist calls you, (2) weekly budget in pesos (optional; shows the daily amount), (3) daily water goal, 1–20 glasses, (4) reminders: a summary of the current times plus "Turn on for this phone" and "Send a test" (ADR-039), (5) a summary and "Start using Chestlist".
  1. Each step saves when you tap Next. Budget and reminders can be left for later; "Skip setup" ends it at any step. Either way `profiles.setup_completed_at` is set, so it never opens by itself again. Menu → **Setup guide** opens it again.
  2. **Water goal** (`profiles.water_goal_cups`, default 8, check 1–20): new days start with it (server `getDailyPlan` reads it when a day has no row yet); setup also updates today. Days already saved keep their own target.
  4. **Year steps (added the same day):** after water come Word of the year plus a one-sentence focus (`vision_board_years`), goals for the year with a part of life (`life_goals`), daily habits from 8 suggestions or typed (`habits`; one added in setup can be removed by tapping it again; existing ones show as already tracked), and the sealed letter to future me (the existing card, ADR-032). The year is next year during December (`planningYear`), so setup on Dec 31 plans 2027. Nine steps in all; each can be skipped.
  3. Rules in `src/domain/firstUse.ts` (name cleanup, peso parsing, water range, clock and reminder summary text). Migration `20261214000900_first_use_setup.sql` adds the two columns; `profiles` keeps its existing row-level security.

### ADR-041 — Habit Pick Days
- **Status:** Accepted (2026-12-14)
- **Decision:** A daily habit can be due only on chosen weekdays (for example "Went to church" and "Meal prep" on Sundays). `habits.days_of_week smallint[]` (0 = Sunday … 6 = Saturday; null = every day; check 1–7 values within 0–6). Migration `20261214001000_habit_days.sql`.
  1. **Rules** (`src/domain/habits.ts`): `isHabitDueOn`, `normalizeDaysOfWeek` (none or all seven = every day), `describeHabitDays` ("Sundays", "Weekdays", "Mon, Wed and Fri"), `computeScheduledStreaks` (a streak is a run of due days done; other days are skipped, not misses; today stays open until it ends).
  2. **Counting:** month goal = due days in the month; daily forest, weekly bars, today and last-7 rings count only habits due that day. A tick on a non-due day (e.g. a Saturday anticipated Mass) still counts as done.
  3. **Screens:** Habits add and edit forms show seven day toggles for daily habits; with days picked, the weekly goal follows the number of days. The grid shows a small dot on days a habit is not due, and its subtitle reads the days ("Sundays · 1/4"). The night check-in and Home's today list show only habits due today.
  4. Non-daily habits never keep days; the server clears them.

### ADR-042 — Cravings Linked to Expenses
- **Status:** Accepted (2026-12-15)
- **Decision:** Expenses are the source of truth for what was bought. Any expense under the built-in Food › Cravings subcategory counts as Bought in the Cravings tab (totals and the "Decided this year" list, marked "From expenses"); editing or deleting the expense updates Cravings.
  1. **No double counting** (`combineCravingsWithExpenses`, pure): a craving marked Bought and an expense with the same name (case and spaces ignored) and amount, within 14 days, are one purchase. Each expense matches at most one craving.
  2. **Bought button:** on a waiting craving it opens "Log ₱X as an expense under Food › Cravings?" with Paid via, **Log expense** (logs the expense first, then marks the craving Bought, so a failed log leaves it waiting), **Just mark bought**, or Cancel.
  3. No database change; computed on the device from the loaded expenses.

### ADR-043 — Render-Safe Phased Full-Stack TypeScript Modernization (Compiled Server, Strict Core, PL/pgSQL RPCs, & Hono/Monorepo Architecture)
- **Date:** 2026-12-14 *(Updated 2026-12-15)*
- **Status:** Accepted (Extends `ADR-001` & `ADR-012`)
- **Context:** Chestlist (`chestlist-v4`) is deployed live on **Render** as a single same-origin service (`npm ci && npm run build` → `npm start`). Auditing the stack surfaced four concrete gaps: uncompiled production execution (`node server.ts`), disabled `strict` mode in `tsconfig.json`, client-side Finance mutations in `src/api.ts` lacking atomic SQL transactions, and third-party tooling scripts skewing GitHub's language bar with Python/Shell.
- **Decision:** Keep full-stack TypeScript (no polyglot rewrite overhead) and execute modernization in Render-safe, zero-downtime phases:
  1. **Phase 1 (Implemented):** Compiled ESM server bundling, multi-stage `Dockerfile` + `render.yaml` Blueprint, `tsconfig.strict.json`, `/api/health/ready` + `/api/openapi.json`, atomic `SECURITY INVOKER` PL/pgSQL Finance RPCs (`20261215000200_atomic_finance_rpcs.sql`), `.gitattributes`, `docs/CONTRIBUTING.md`, `DESIGN.md`, and root `README.md`.
  2. **Phase 2A (Implemented):** Converted repository into an `npm workspaces` monorepo (`packages/domain`, `apps/api`, `apps/web`) while preserving Render's root `npm ci && npm run build` / `npm start` (`node apps/api/dist/server.mjs`) contract; introduced **Hono** (`apps/api/src/hono/`) owning `/api/health`, hardened `/api/health/ready` (requiring 2xx authenticated PostgREST response), `/api/openapi.json`, Scalar `/api/docs`, and typed `/api/v1/finances/*` backed by user-JWT `SupabaseFinanceStore` (invoking hardened PL/pgSQL RPCs with transfer credits, lowercase category keys, durable `transaction_id`, and idempotent replays) + `InMemoryFinanceStore`; wired **TanStack Query** (`QueryClientProvider`, `useFinances.ts`) and end-to-end typed Hono RPC (`hc<AppType>` via type-only `@chestlist/api/rpc`) in `apps/web`; bridged remaining Express routers via `@hono/node-server` (`getRequestListener`) for zero-regression incremental migration.
  3. **Phase 2B (Implemented):** Migrated 6 additional Express routers (`companion`, `extras`, `reminders`, `habits`, `compass`, `checkins`) onto native **Hono v4** with shared JWT auth, Zod v4 validation, and a `64 KB` Hono `bodyLimit` guard, retiring 7 legacy Express files (`companion.ts`, `extras.ts`, `reminders.ts`, `habits.ts`, `compass.ts`, `checkins.ts`, `health.ts`); wired live Finance mutations in `apps/web/src/api.ts` through typed Hono `/api/v1/finances/*` RPCs (`financeRpcBridge.ts` with `501 RPC_NOT_DEPLOYED` pre-migration fallback) + TanStack Query cache warming/invalidation/logout wipe in `App.tsx`; upgraded `companion`, `extras`, and `reminders` web services to `hc<AppType>` RPC; extracted pure `debtChannels.ts` and `smsParser.ts` from `apps/web/src/api.ts` into `@chestlist/domain`.
  4. **Phase 2C (Implemented):** Ported all remaining 7 Express routers (`notes`, `bookshelf`, `spotifyAuth`, `huawei`, `planner`, `energyCycle`, `ai`) onto native **Hono v4**, replaced `helmet`, `cors`, `cookie-parser`, and `express-rate-limit` with native Hono middleware (`hono/security.ts`, `hono/rateLimit.ts`, `hono/notesUnlock.ts`, adaptive `64 KB / 1.5 MB / 5 MB` body limits), rewrote `apps/api/src/server.ts` on native Node 22 HTTP + Hono, deleted all 11 retired Express route/middleware files, and uninstalled `express` (66 packages removed). Optional Phase 3 follow-up: decompose remaining legacy client queries in `apps/web/src/api.ts` into modular TanStack Query hooks and enable full-repo `strict: true` across legacy React views.

### ADR-044 — Spaces and Sub-Tabs in the URL
- **Status:** Accepted (2026-12-15)
- **Context:** Navigation lived only in React state, so the address stayed `/`: refresh went back to Overview, pages couldn't be bookmarked, and the browser Back button left the app.
- **Decision:** Each space and sub-tab has a path, kept in step with the app state without a router library.
  1. **Paths** (`apps/web/src/lib/spaceRoutes.ts`, pure, unit-tested): Overview is `/`; other spaces are `/<space>/<sub-tab>` using the existing ids (`/planner/calendar`, `/energy-cycle/trackers`, `/finances/debt-wallet`, `/keepsakes/bookshelf`). A missing or unknown sub-tab opens the space's first tab; an unknown path opens Overview.
  2. **Sync** (`apps/web/src/hooks/useSpaceRoute.ts`): the starting space and sub-tab are read from the path when the app state is created. Every change after that adds a history entry (`pushState`, keeping `?query` and `#hash`); Back/Forward (`popstate`) open the space in the address bar. The page title follows the space ("Finances · Chestlist").
  3. Signing in keeps the space in the address (a bookmarked `/finances/budget` opens Finances); logging out returns to `/`.
  4. The server already returns `index.html` for unknown paths, and the service worker serves the cached shell for any navigation, so refresh and offline work on every path. Spaces don't collide with the static pages (`/privacy`, `/terms`, `/offline`).
  5. The `?open=`, `?huawei=` and `?calendar=` handlers are unchanged; the space they open is written to the path.

### ADR-045 — Automatic Daily Affirmation and Yearly Water Total
- **Status:** Accepted (2026-12-16)
- **Context:** The Daily Affirmation sticky note stayed empty unless she wrote one each day. The water year view showed only an average, so Wrapped had no "glasses this year" number, and a check-in water entry could hide a higher hydration-tracker count for the same day.
- **Decision:**
  1. **Affirmations** (`packages/domain/src/affirmations.ts`, pure): 112 original first-person lines in nine themes (blessed, abundance, money, study, body, self-love, faith, calm, people). `getAffirmationForDate` steps through the whole list by date (same line all day, no repeat until every line is used); `resolveDailyAffirmation` shows her saved note first, otherwise the automatic one.
  2. **Sticky note:** shows today's automatic line labelled "Today's affirmation". **New one** saves the next line for that day; **Edit** saves her own; saving an empty note returns to the automatic one. No database change: `daily_plans.affirmation` is only written when she picks or writes one.
  3. **Water total** (`waterTotals`, pure): adds every glass logged in the year (days with no entry skipped); the year summary reads "N glasses in total · average X a day", ready for Wrapped. The year route counts the higher of the check-in water and the hydration-tracker cups for each day.

- **Amendment (2026-12-17):** the automatic line changes at 7:00 AM Manila time instead of midnight (`affirmationDayFor`, `msUntilAffirmationReset`).

### ADR-046 — One Task List, Overdue List, and Diary Written/Edited Times
- **Status:** Accepted (2026-12-16)
- **Context:** Planner showed two to-do lists: Top 3 & Scheduled Tasks (`tasks`) and the Unlocked Checklist (`checklist_items`). A task in one never appeared in the other, Chesty only counted the checklist, Top 3 showed starred tasks from every day (5 stars under "Star up to 3"), and done checklist items kept a red "Overdue" badge. Diary entries showed only the day, not when they were written or edited.
- **Decision:**
  1. **One list** (`packages/domain/src/taskList.ts`, pure): `tasks` is the only task list. A task's day is `scheduled_date`, else `due_date`. `splitTaskList` returns the chosen day's tasks (starred, then open by priority, then done) and the **Overdue** list (unfinished tasks from days before the real Manila today, newest day first; a past day being viewed is not repeated). The Planner card "Tasks & Top 3" adds a category picker, category chips and filters; rows are `TaskRow` (checkbox, star, edit title/priority/category/minutes/date, delete; overdue rows add "Dec 15 · 1 day ago" and Move to today).
  2. **Top 3 limit:** `canStarTask` allows at most 3 stars per day. A 4th star is blocked with a note; adding a task with Top 3 ticked on a full day adds it unstarred; moving a starred task onto a full day unstars it.
  3. **Chesty** counts the chosen day's tasks only (`dayTaskProgress`); the Overdue list has its own count. The Planner "Unlocked Checklist" card becomes "Daily Companion"; Home's strip reads "Today's tasks" and opens Planner. Chesty's progress bar now uses theme tokens (it was invisible below 100%).
  4. **Diary times** (`packages/domain/src/diaryTimes.ts`, pure): "Written Dec 16, 2026, 9:40 PM" from `created_at`, plus "· Edited …" from `updated_at` when it is at least 2 minutes later (so the mood reading right after saving doesn't count), in Manila time, on each entry card and in the editor. Automatic only; no new column.
  5. Existing `checklist_items` rows are copied into `tasks` once (category, status, due date kept); the old table is left in place as a backup.

### ADR-047 — Huawei Health Kit: movement, goals and period import
- **Status:** Accepted (2026-12-17); scopes, separate goals request and period import superseded by ADR-068
- **Context:** Chestlist applied for 13 read-only Health Kit scopes (step, distance, calories, medium/high intensity, active hours, daily activity summary, exercise goals, sport achievement, activity record, heart rate, stress, sleep, reproductive). The existing sync read only steps, sleep, resting heart rate, stress and workouts.
- **Decision:**
  1. **Pure readers** (`packages/domain/src/huaweiMovement.ts`): `parseHuaweiMovementDays` (daily activity summary via `sampleSet:dailyPolymerize`, distance and calories via `polymerize`), `parseHuaweiGoals` (`sampleConfigs?type=9002`, ids 900200006–9), `parseHuaweiPeriods` (`healthRecords`, `com.huawei.health.record.menstrual_cycle`, status 1 = period day), `mergeHuaweiPeriods` (manual periods always win), `movementRings`, `movementYearTotals` (Wrapped: total steps and km, walking vs running km, goal days, best step day, longest walk). Every reader is defensive; exact payloads are verified once test rights are granted.
  2. **Sync:** each new request is optional (a refused scope never stops steps and sleep). Periods are imported only when cycle tracking is on with consent; a re-dated Huawei period replaces its own earlier import. Logs record counts only.
  3. **Storage:** server-only `daily_movement` (RLS on, no client grants) and `cycle_logs.source` (`manual` / `huawei_api`).
  4. **UI:** Energy & Cycle "Today's movement" card (engraved rings for steps, active calories, active minutes against her own Huawei goals; distance, active hours, walking/running km; year so far). Imported periods show "From Huawei Health".
  5. **Scopes:** distance, calories and reproductive read scopes are requested now; active hours, intensity, summary, goals and achievement scope URLs are added once confirmed from the Health Kit console.
- **Open:** Sport Achievement has no documented cloud REST endpoint; it is not built until test rights show whether it is readable from a web app.

### ADR-048 — Shared activity categories
- **Status:** Accepted (2026-12-17)
- **Context:** Wrapped should say "Skincare done 234 times", but tasks had two fixed categories, habits only a life area, and time blocks none.
- **Decision:** One per-user list, `activity_categories` (name, colour key, optional life area, archived), seeded with 14 defaults including her existing "General" and "School Activity". Tasks, habits (`habits.category`) and time blocks (`time_blocks.category`) store the category **by name**; renaming a category updates every row, so counts never split. Life areas stay separate for the Life Balance wheel; picking a category pre-fills its life area. `countCompletionsByCategory` (pure) counts done tasks, completed habit days and done time blocks per category in Manila days; a done block linked to a done task counts once. Colours are theme-token pairs (clay, sage, sky, butter, stone).

### ADR-049 — Redesign foundation: 4 themes, tactile kit, clay icons, motion
- **Status:** Accepted (2026-12-18)
- **Context:** The mockup review settled the look: cutesy, minimalist, realistic, not AI-looking. Her picks retired Sand & Terracotta, chose a handwriting font, and added references for a capsule timeline, habit rows, installment cups, a Screen Time style chart, a step gauge and clay icons.
- **Decision:**
  1. **Themes:** launch with Blush & Espresso (default), Pistachio Cream, Honeybee Amber and Sakura Blossom, each with Warm Dark. `sand-terracotta` stays a valid stored value (no migration) and `normalizeThemeName` maps it to Blush & Espresso. Amends ADR-025 (5 themes → 4).
  2. **Materials:** `styles/tactile.css` holds the single-top-light shadows and paper, receipt, sticky, cork and wood materials, all mixed from `--c-*`.
  3. **Handwriting:** Patrick Hand (self-hosted), only for her own words.
  4. **Shared pieces** in `components/ui/`: paper, receipt, sticky, pushpin, shelf, check button, animated bar chart, half gauge, segment ring, clay icons. Space-specific motion (capsule timeline, wallet card swap, installment cups, Chesty's progress slider) is built with each space on its own day.
  5. **Icons:** hand-drawn clay SVGs for content, Lucide line icons for controls; no emoji in UI chrome.
  6. **Motion:** shared presets; every animation honours reduce-motion.
  7. **Shell:** `<main>` gets `.fab-safe` bottom room; the + hides while scrolling down; feature-list subtitles and uppercase date kickers are removed.
- **Rejected:** frosted-glass dark dashboards (fail contrast and the matte look); full illustrated scenes behind content (too heavy for 80/20); 3D-rendered icon images (large files, can't follow the theme).

### ADR-050 — Overview redesign, soft raised cards, Fluent 3D icons
- **Status:** Accepted (2026-12-18)
- **Context:** After the foundation (ADR-049) she found the app flat, too long to scroll on her phone, and its actions hard to find. She chose: every card soft and raised, a mix of real 3D icons and clay icons, and Overview redone first.
- **Decision:**
  1. **Soft raised everywhere:** `StitchCard` and `.chest-card` use `.sk-card` (lit top edge, faint lower lip, contact + ambient shadow). Filled buttons use `.sk-btn` and press down 2px; outlined buttons are `.sk-raised`. Tabs sit in a recessed well with a raised active pill. Tappable tiles use `.sk-press` (lift on hover, press on tap).
  2. **3D icons:** 41 Microsoft Fluent Emoji 3D images (MIT, `apps/web/public/icons3d/LICENSE.txt`), resized to 160px WebP (about 280 KB in total), self-hosted, cached by the service worker, shown through `Icon3D`. Used for tiles, the phone dock and sidebar (each space's icon hops when it becomes active), and empty states. Clay icons (`ClayIcon`, now with puffy radial shading) stay for small activity chips because they follow the theme.
  3. **Overview layout (phone order):** date and greeting with a Reset button → week strip (raised days, dots for open tasks, ring on today) → **Your day** capsule timeline → money tile + 2×2 tiles (Habits ring, Water, Steps gauge, Sleep) → daily check-in → Chesty → "More for today" fold (affirmation, energy & cycle, Discrete note). On laptop: day + check-in on the left, tiles + Chesty + fold on the right.
  4. **Your day** (`packages/domain/src/dayTimeline.ts`, pure): blocks sorted by start; past / now / next / later from the Manila clock; capsules as tall as the block is long; the current one fills as time passes and shows minutes remaining; gaps of 30 minutes or more read "A 1 hour break."; each block and task has a round check button (a block linked to a task checks the task); then "Anytime today", "From earlier days" (3 shown) and an add row.
  5. **Chesty** is one compact card: his face rides the progress bar to the next stage, Say hi, Closet.
  6. **Energy quick-set** leaves Overview; energy is set in the morning check-in (shared answers, ADR-034).
  7. **Motion:** cards and rows rise in one after another, numbers count up (`useCountUp`), bars, ring, gauge and capsules draw in, check marks draw, buttons press; all still under reduce-motion.
- **Unchanged:** every Overview feature (New Year card, Sunday Reset, check-in, closet, deposit, debt reminder, affirmation, cycle status with Discrete Mode).

### ADR-051 — Vision board photo on Overview
- **Status:** Accepted (2026-12-18)
- **Context:** Her vision board is a physical corkboard; she wants a photo of it at the top of Overview, shown whole, with "Change vision".
- **Decision:** `vision_board_years.board_photo_key` (migration `20261218000200`, applied; key format checked in the database). The image is a client-compressed WebP of at most 500 KB in the existing private `memories` bucket under `<user_id>/vision/<year>-<uuid>.webp`, so that bucket's per-user folder policies apply. `POST /api/v1/vision/:year/photo/upload-url` returns a private signed upload link; `PUT /api/v1/vision/:year/photo` checks the key is in her own folder for that year, that the object exists, then saves it and deletes the previous photo. Reads return a 1-hour signed link (`boardPhotoUrl`). Overview shows a wooden frame with the cork as the empty state; phones get a short strip that opens the full photo.

### ADR-052 — Finances redesign (laptop first)
- **Status:** Accepted (2026-12-18)
- **Decision:**
  1. **Budget:** `BudgetHero` (allowance summary with count-up, raised bar, safe daily amount, days left) beside a receipt that prints out of a slot with the week's latest expenses and the total. `SpendingWeekChart` (Mon–Sun, opens on the whole week in colour, tap a day to split it into categories, dashed average, safe daily band). The allowance editor shows only while editing.
  2. **Savings:** each goal is an alkansya on a wooden shelf: glass jar, bamboo (new `container_skin` value; the column is free text, so no migration) or glass piggy, filling with ₱20/₱10/₱5/₱1 coins; coins a deposit adds fall in; a full jar gets a ribbon. Older 'treasure chest' and 'tin can' goals show as a glass jar.
  3. **Debts:** installment cups (one filled per payment logged, empty ones for an estimate of payments left at her average, labelled as an estimate) and a paid ring; settled debts get a PAID stamp.
  4. **Wallet:** cards have a sheen and a gold chip; in stack view the card she taps slides to the front.
  5. Hard-coded whites, greys and hex colours in these views are replaced with theme tokens; coin and bamboo colours live in `styles/tactile.css`.

### ADR-053 — 3D bars, savings growth line, exact debt installments, wallet layout
- **Status:** Accepted (2026-12-18)
- **Decision:**
  1. **3D bars:** `AnimatedBarChart` takes `depth3d`; each bar is a block with a lit top face and a shaded right side (same single top light). Used by Budget › Daily spending.
  2. **Line chart:** `AnimatedLineChart` (line draws in, area fades up, points pop in, dashed pace line, hover/tap read-out, screen-reader list). Placed in Savings as "Savings growth": the weekly running total of deposits over 12 weeks (`savingsGrowth`, pure, integer centavos) against an even pace from each goal's start to its deadline, with "Added in the last 7 days" and "Ahead of / Behind pace". A line fits here because it shows growth over time; daily spending stays as bars because days are separate amounts.
  3. **Debt installments:** optional `debts.installment_count` (1–120, migration `20261218000300`, applied). When set, cups are exact: one cup per installment, filled for each full installment's worth paid; otherwise they estimate at her average payment and say "(estimate)".
  4. **Wallet on laptop:** card stack on the left, totals and the weekly prompt on the right.
  5. **Debts and Wallet copy:** uppercase labels removed; "Obligations" reads "Your debts"; the Wallet subtitle states the manual-accounts promise.

### ADR-054 — Overview "2026 in numbers" and laptop balance
- **Status:** Accepted (2026-12-18)
- **Decision:**
  1. Overview has a **Today / {year} in numbers** switch (tabs, sliding pill). The year view is built from existing data only (no new route, no migration): the check-in year (`/api/v1/checkins/year`), goals and word of the year (`/api/v1/compass/goals`), Planner tasks, and the alkansya total. Diary text is never read; nothing here counts diary entries.
  2. Pure helpers in `packages/domain/src/yearInNumbers.ts`: `yearNumbers` (days checked in, tasks done by Manila completion day, habit check-offs, water, steps, best step day), `tasksThisWeek`, `habitTicksByWeek`, `energyByMonth`, `yearHeat` (0–4 per day).
  3. Layout: word of the year on ruled paper (handwriting), six count-up tiles with 3D icons, tasks this week as 3D bars (done / still open), habit check-offs over 16 weeks as a line, life balance ring and goals by area, energy by month as 3D bars, and a day-by-day grid that fills in column by column. Everything animates in each time the tab opens; reduce-motion keeps it still.
  4. Laptop Today view: "More for today" moves under the check-in so both columns end evenly. Side-by-side overlapping blocks belong to Planner's time grid (Dec 21–22), where her reference comes from.

### ADR-055 — Planner redesign (laptop first)
- **Status:** Accepted (2026-12-18)
- **Decision:**
  1. **Today › Time blocks** opens as a **Grid**: an hour rail (at least 7 AM–9 PM, wider for early or late blocks), blocks placed by time, overlapping blocks side by side (`layoutTimeGrid`, pure greedy lanes), Google events dashed, and a red "now" line that moves on today. Tapping a block opens its editor in **List** view, which keeps the existing edit, done and delete controls.
  2. **Today at a glance:** four tinted tiles with 3D icons and big counts: tasks done, Top 3 done, planned time, water.
  3. **Habits › Your habits:** one row per daily habit with its icon, an amber streak line (or its schedule when there's no streak), and the last 5 days as squares (done) or dots (not done); tap a day to tick it.
  4. **Habits › Yearly overview:** "Habit completion by month" as an animated line.
  5. `AnimatedLineChart` now draws at its real width so labels stay 12px on wide cards.
- **Routines:** built after her approval as ADR-056.

### ADR-056 — Planner routines
- **Status:** Accepted (2026-12-18)
- **Context:** She wanted the mockup's morning and night routines as real lists, shown as tiles with counts like her lists-app reference.
- **Decision:** Three tables in migration `20261218000400_routines.sql` (applied), each with RLS and an owner-only policy in the same migration: `routines` (name, icon key, order), `routine_items` (title, order; cascade with the routine) and `routine_item_checks` (one row per item per ticked day). On first load she gets two empty routines, "Morning routine" and "Night routine"; no steps are invented. API under `/api/v1/planner/routines` and `/api/v1/planner/routine-items/:id` (list for a date, create/rename/delete routines, add/remove steps, tick per day); every store call is scoped to her user id, and another person's ids return 404. Planner › Today shows tinted tiles with a 3D icon and "done/total"; tapping a tile opens its checklist with raised check buttons, add step, rename and delete (with a confirm). Ticks are optimistic and roll back with a toast if saving fails.

### ADR-057 — Energy & Cycle redesign
- **Status:** Accepted (2026-12-18)
- **Context:** Energy & Cycle still looked flat after the other spaces got the tactile pass (ADR-050); she approved a laptop-first plan with a sleep dial, a battery, 3D stats, a cycle month calendar and mood faces.
- **Decision:** Energy is a four-cell matte battery over a radio group (`EnergyPieces.tsx`). Sleep gets a 24-hour dial with engraved hour ticks and an arc from bedtime (moon) to wake-up (sun) that follows the form as she types. A new "Your stats" card shows one 3D bar chart for Sleep / Energy / Steps over a week or a month, with a target band (7–9 h or the step goal), the dashed average, tap-to-read and Average / Best / Days-on-target tiles (`YourStatsCard.tsx`). Walking Streak uses `HalfGauge` for today's steps, 3D fire and trophy counters and a row of seven flames lit on goal days; the movement rings draw in. The cycle phase map is a month calendar (`CycleCalendar.tsx`) built on the client with the pure `buildCycleCalendarMap`, so ‹ › pages months without a request; logged days carry a drop, predicted days a dashed edge, and a tapped day shows its phase with "Period started this day", which fills the log form. Discrete Mode hides phase names and colors. Phase colors are tokens (`--phase-*`) instead of hexes. Mood & Patterns shows "Your moods this month" with original pastel clay mood faces (blush cheeks, shiny eyes, small extras like a sweat drop or "z"; features use `--sk-face-ink` so they stay dark in Warm Dark) and a count per mood (`MoodPieces.tsx`), and Personal Rhythm Patterns adds a 30-day sleep line with a dashed 7-hour guide.
- **API:** `GET /api/v1/energy-cycle/dashboard` adds optional `moodsByDate` (night check-in mood labels by date, last 30 days). No database change. Moods come only from the check-in; Diary text and moods still never reach this space (ADR-021).

### ADR-058 — Keepsakes redesign
- **Status:** Accepted (2026-12-18)
- **Context:** Keepsakes was the last space still in the older flat style. On an Android phone, the Diary PIN screen also opened Android's own number keyboard on top of the on-screen keypad.
- **Decision:**
  1. **PIN keypad:** no hidden text field. A page-wide key listener handles a laptop keyboard (0–9, Backspace, Esc), and a page-wide paste listener handles a pasted PIN, so a phone has nothing to open its keyboard for. Raised keys stagger in and press down; dots pop in; on a wrong PIN the row shakes, the dots turn red and the lock wiggles; on success the dots turn green in turn and the lock pops open. Reduce motion skips the entrance and the shake.
  2. **Diary:** the editor is grainy stacked paper with a red margin line, washi tape and ruled lines that live on the textarea (`.sk-lined`, so they scroll with the text) under the Patrick Hand font. The month tiles are cloth spines on a wooden ledge (`.sk-spine`, paper label plate, mood bands, entry count, ribbon on the current month). Weekly mood card, entry cards (now keyboard-reachable) and "Write a new entry" (now a real button) use the tactile card. Diary content still never leaves Keepsakes (ADR-021).
  3. **Song on an entry:** `components/ui/Vinyl.tsx`, a record that slides out of a cardboard sleeve, spins while playing, keeps a still sheen and gets a tonearm swing (visual only, C6). Lyrics are never added by the app.
  4. **Bookshelf:** her own spine colors and patterns become cloth spines on a wooden shelf; the open book lifts and tilts. Stats in sentence case. Flip Book is a two-page book (`views/keepsakes/FlipBook.tsx`): a contents page and a right page that turns in 3D around the spine with a gutter shadow (fade under reduce motion; arrow keys turn pages). Instant Print is a Polaroid (square photo well, thick chin, handwritten caption); Postage Stamp has masked perforated edges and a round postmark with the date. Calendar days with a photo show the same tiny frame.
  5. **Achievements:** a trophy shelf per year, one 3D object per kind (certificate, course, milestone, award, other) standing on the wood with a paper tag hanging below; tapping one scrolls to and highlights its card.
- **Tokens:** `.sk-spine`, `.sk-spine-plate`, `.sk-lined`, `.sk-washi`, `.sk-vinyl`, `.sk-sleeve`, `.sk-polaroid`, `.sk-photo-well`, `.sk-stamp`, `--sk-vinyl*`, `--sk-metal*`, `--sk-sleeve`. No database or API change.

### ADR-059 — Per-account daily AI limit
- **Status:** Accepted (2026-12-18)
- **Context:** Sign-ups stay open for now, so any account could use up the shared free Gemini quota. Usage must be counted per signed-in account, not per device or network. The user is the only user, so photos get no account-wide cap.
- **Decision:** Table `usage_counters` (account, Manila day, kind) in migration `20261218000500_usage_counters.sql`, RLS on with no client policies; function `consume_usage` counts and checks in one atomic step and only the service role may run it. Every route that calls the model (`/api/categorize-expense`, `/api/analyze-note`, `/api/recommend-songs`, Energy & Cycle `import-huawei-screenshot`, `day-plan`, `patterns`) runs auth → daily count (`createAiDailyQuota`, 100 a day per account) → the per-minute limiter. Song search, trending, previews and lyrics do not count. At the limit: 429 `AI_DAILY_LIMIT`, "You've used today's AI helps. They come back at midnight." If the counter store is unreachable the request is allowed so a database hiccup never blocks her; the per-minute limit still applies. Photos keep the 5-per-day limit and no account-wide cap.

### ADR-060 — Her bunny mood stickers
- **Status:** Accepted (2026-12-19)
- **Context:** ADR-030 planned original mood characters; ADR-057 used drawn placeholder faces until hers arrived. On Dec 19 The user supplied a sheet of 11 bunny stickers, one per check-in mood.
- **Decision:** Each sticker is cut from her sheet with a transparent background into `apps/web/public/moods/<emotion key>.webp` (256×256, about 14 KB each). `components/ui/MoodSticker.tsx` shows them everywhere a mood appears: the night check-in picker (tile tints with the mood color when ticked, the bunny hops, a check badge pops in), the saved-mood summary on Overview, the Energy & Cycle mood chips and the mood month calendar. Year in pixels keeps plain colors. The placeholder faces and the `--sk-face-ink` token are removed.

### ADR-061 — Phone pass and pastel trackers
- **Status:** Accepted (2026-12-19)
- **Context:** On an Android phone (360 CSS px), every space felt cramped and covered: the floating + sat on content, the bottom bar covered the last rows, the top bar and space titles took a third of the screen, tabs were cut off, and the locked Diary pushed its keypad under the bar. She also asked for cutesy pastel colours in place of the strong tracker colours.
- **Decision:**
  1. **Shell:** on phones the quick-add + lives inside the bottom bar as a raised round button (`QuickActionsButton placement="dock"`, menu opens upward); laptops keep the floating +. The top bar (slimmer, 36 px buttons) and the bottom bar both slide away while scrolling down and return on scroll up, at the top and bottom, or when a control inside them has visible keyboard focus. Under 400 px the bottom bar names only the current space (every button keeps its accessible name); under 340 px the top bar shows the logo only. Page bottom padding drops from 168 px to 96 px.
  2. **Space headers:** phones hide the medallion and use a 22 px title; tab bars use the full width, hide the scrollbar, fade the edge that has more tabs and scroll the chosen tab into view.
  3. **Per space:** Overview's empty vision board is a one-row strip and a saved photo is a 112 px "Tap to open" strip; the greeting is 22 px. Energy & Cycle shows the short disclaimer "Not medical advice, diagnosis, or contraception." on phones (full text from `sm` up) and drops all-caps labels. The locked Diary hides its intro on phones so the whole keypad fits; the unlocked header is compact and is now an `h2`. Bookshelf stats are one row of four. Year in pixels drops all-caps group labels.
  4. **Pastels:** all tracker colours in `packages/domain/src/checkins.ts` (moods, sleep, steps, water, focus, screen time, moments) are soft pastel scales; pixels get a faint inner outline so light pastels still show on cream; a ticked mood tile tints at 55%.
- **Checks:** no horizontal overflow at 360 px, normal and at 115% zoom (large Android text), light and dark.

### ADR-062 — Web completion fixes and savings withdraw
- **Status:** Accepted (2026-12-22)
- **Context:** The Dec 19 laptop pass found pop-ups that screen readers didn't treat as dialogs, saved messages that weren't read aloud, tasks and goals deleted on the first click, arrow-only and repeated button names, leftover all-caps labels, an empty gap under the Energy battery, and no way to take money out of a savings goal. The user approved all of it on Dec 19; the work was redone on Dec 22 because the first attempt was never saved.
- **Decision:**
  1. **Pop-ups:** hand-built pop-ups call `useDialogA11y(open, onClose)` (`apps/web/src/hooks/useDialogA11y.ts`) and put its ref on the panel: `role="dialog"` + `aria-modal`, named by their heading, focus moves in and is kept there, Esc closes, field labels are linked to their fields, and focus returns to the opener. Their panels use `--c-card-pure` instead of `bg-white`, so they follow the theme and Warm Dark.
  2. **Saved messages:** `SavedToast` keeps a polite live region mounted so each message is read aloud; the tick uses the theme's button colour.
  3. **Deleting:** tasks, time blocks, projects, life goals and compass items use `ConfirmDeleteButton` ("Remove?" with "Yes, remove" and "Keep"), matching Achievements.
  4. **Names and labels:** year arrows in Habits and Goals, each goal's Deposit and Details, and each craving's Resisted and Bought name their item; all-caps label styling is removed app-wide; the Energy battery is centred in its card.
  5. **Savings withdraw:** `goal_deposits.kind` (`deposit` / `withdrawal`, amounts stay positive) and `record_goal_withdrawal_atomic` (migration `20261222000100_goal_withdrawals.sql`): refuses more than the goal has saved (`INSUFFICIENT_SAVINGS`), moves the money from the backing account to the chosen account when they differ, reopens a completed goal that drops below target, and replays safely on `Idempotency-Key`. `record_goal_deposit_atomic` is redefined only so its totals subtract withdrawals. `POST /api/v1/finances/goals/:id/withdrawals`. The web maps withdrawals to negative amounts, so every existing sum (saved total, growth line) subtracts them. A real account withdraws only through the RPC; there is no direct-table fallback, so the balance check always runs in one transaction.
- **Rollout:** the migration must be applied to the live database (with the user's go-ahead) before Withdraw works there; until then the app says it isn't switched on yet and changes nothing.

### ADR-063 — Calm redesign, first pass, and Meals
- **Status:** Accepted (2026-12-22)
- **Context:** The user said the app still looked AI-made and the layout felt off. She approved clickable mockups on Dec 22 (vision board on top, daily check-in right under the greeting, app palette kept), left the font and typography details open, and asked for Meals: a plan for breakfast, lunch and dinner that fills itself from what she logs as Food expenses, with a grocery list.
- **Decision:**
  1. **Type:** page and card titles use the Fraunces serif (`@fontsource/fraunces`, `.font-display`); body text stays Poppins. Palette unchanged (Blush & Espresso and the other themes).
  2. **Overview:** the daily check-in moves above the week strip and the day; the greeting follows Manila time; ticked "Anytime today" tasks fold into "Done (n)"; the Top 3 inputs set `autoComplete="off"`; the water glass no longer loops a wave and only ripples once per added cup.
  3. **Sunday Reset:** a dark "Your week, wrapped" card (tasks done of total, top category, spent vs budget, average sleep, habits %, top mood sticker) replaces the three summary tiles.
  4. **Planner grid:** a block moves by dragging (mouse or pen) or by ↑ ↓ on the focused block, in 15-minute steps, kept inside the day and the same length; a plain click still opens the editor. Touch keeps tap-to-edit so scrolling isn't hijacked.
  5. **Your year:** "Your year by month" shows 12 boxes shaded by the share of that month's goals (`life_goals.month`) achieved, with "done/total" written on each (`monthGoalBoxes`).
  6. **Meals:** `meal_plans` (one row per day and slot, unique) and `grocery_items`, owner-only RLS (migration `20261222000200_meals.sql`). Eaten meals are not stored: the Meals tab reads Food expenses whose subcategory is Breakfast, Lunch, Merienda, Dinner or Midnight snack, so nothing is typed twice. Slots: breakfast, lunch, merienda, dinner, midnight_snack. Ticked groceries with prices log as one Food › Groceries expense, then leave the list.
  7. **Proof photos:** an Achievement can carry a photo as well as a link: `achievements.proof_photo_key` (migration `20261222000300_achievement_proof_photos.sql`), a WebP under 500 KB in the private `memories` bucket at `<userId>/achievements/<achievementId>-<uuid>.webp`; the server checks the key is hers and the object exists, hands out one-hour links, and removes the old photo when it is replaced or the achievement is deleted.
  8. **Meal slots** also include Merienda and Midnight snack; a built-in Food › Midnight snack subcategory is added with the meals migration.
  9. **Life Compass** area boxes use a pastel wash of each area colour; **routine cards** get a visible Edit button; the **morning check-in summary** shows sleep and energy as five dots and priorities as a numbered list; the **daily affirmation** sits beside Your day.
  10. **Routine suggestions:** an open routine offers "Suggested steps" it doesn't have yet (`routineSuggestions.ts`). Morning: water, a 4 AM walk, vitamins, skincare, Study, Top 3. Night: log expenses, pack the bag, skincare, "Read a book: N pages" (she sets N, 1–200), phone away, night check-in. Vitamins sit in the morning routine so the reminder rides on a habit she already ticks.
  11. **Habits:** "Your habits" and the month grid are one card with a "This week / Whole month" switch; other months always show the grid.
  12. **Projects serve goals:** "Project Manager" is renamed Projects (short pushes with tasks and a deadline). `projects.goal_id` (migration `20261222000400_project_goal_link.sql`, `on delete set null`) links a project to one of her own goals (the server checks the goal is hers); each goal lists its projects with tasks done.
  13. **Receipt scan:** Grocery list › "Scan a receipt". The photo is shrunk to WebP on her device, then `POST /api/v1/planner/groceries/scan-receipt` reads it in memory (magic-byte checked, 3 MB cap, never stored), Groq vision first (Zero Data Retention, as for the Huawei sleep screenshot, ADR-036) and Gemini as the backup. It counts as one AI help (ADR-059). Nothing is logged by the server: she edits the lines, picks the wallet that paid, and the app logs one Food › Groceries expense from that wallet, with the items in the note. Groq was picked over Gemini-first for privacy; Gemini still gets a second look when Groq can't read it.
- **Rollout:** the meals, proof photo and project goal migrations must be applied to the live database (with the user's go-ahead) before the Meals tab can save plans or groceries there; logged meals from expenses show either way; without the photo migration, adding a proof photo fails and the achievement still saves.

### ADR-064 — Library, Learning and Bucket list
- **Status:** Accepted (2026-12-22)
- **Context:** These were planned for January 2027. On Dec 22 The user asked for all three now.
- **Decision:**
  1. **Where:** Library, Learning and Bucket list are spaces of their own in the left sidebar (`/library`, `/learning`, `/bucket-list`), as The user asked, not tabs inside Keepsakes or Planner. The phone dock keeps its five spaces for now (`DOCK_SPACES`); how phones reach the three new ones is part of the phone pass.
  2. **Library:** `books`, `reading_logs` (pages per book per day, unique by book and day), `book_quotes`, `reading_goals` (books per year). Moving the bookmark with − / + (hold to keep stepping) or by typing saves the page; the server adds the pages gained to that day's log, or takes them back if she steps back, so reading days, pages this year and the streak come from one table. Reaching the last page finishes the book with that day's date. Book spines take one of the app's own colours, picked from the title.
  3. **Learning:** `courses` (link must be https), `course_modules` (tick to finish, `done_on` set), `learning_logs` (minutes per course per day, "Studied today? +15m / +30m / +1h"). Cards or a GitHub-Projects-style table sortable by every column.
  4. **Bucket list:** `bucket_items` with a category, target year, optional cost and optional link to one of her own savings jars (`savings_goal_id`, the server checks ownership; deleting the jar unlinks). Ticking one off records the day; done items show as polaroids, and she can add a photo (WebP under 500 KB in the private `memories` bucket at `<userId>/bucket/<itemId>-<uuid>.webp`, one-hour links, same rules as achievement proof photos).
  5. **Security:** every table has owner-only RLS in the same migration; the API filters by user_id, checks parent ownership before adding a quote, module or study log, and checks the photo key is in her own folder.
- **Rollout:** migration `20261222000500_library_learning_bucket.sql` must be applied to the live database (with the user's go-ahead) before the three tabs can save anything.

### ADR-065 — Book search, genres, covers and one-line reviews
- **Status:** Accepted (2026-12-22)
- **Context:** The user typed a book in the Library and expected results; the form only saved what was typed. She also asked for genre tags. Reading EPUBs inside the app was considered and declined.
- **Decision:**
  1. **Search:** the title field looks books up in Open Library (free, no key) through our server at `GET /api/v1/library/search`. Only the typed words are sent. Answers are kept in memory for a day, identical searches share one call, and calls are spaced 1.1 s apart. If it fails, the book can still be typed in.
  2. **Genres:** a fixed list of 17 (`packages/domain/src/books.ts`), up to 5 per book. Open Library's free-text subjects are matched to that list and at most 3 are suggested; she can change them. The database refuses any other value.
  3. **Covers:** only Open Library's cover number is saved. The browser loads the picture from `covers.openlibrary.org` without a referrer; without one, the plain coloured book shows.
  4. **Reviews:** finishing a book asks for a rating and one sentence (up to 300 characters), which can be skipped and edited later.
  5. **Finish estimate:** shown after 3 reading days in the last 14, from the middle day's pages and how often she reads. Same-title, same-author books are pointed out before adding again.
  6. **Descriptions:** a book picked from the search keeps its Open Library work key (`work_key`, checked against one fixed shape). The preview asks our server, which fetches the description, strips links and markup, and keeps it in memory for a day. The text is shown as Open Library's and is never saved. A book picked from the search before work keys existed (it has a cover but no key) is looked up once by title and author, matched by cover number or by same title and author, and then remembers its key.
  7. **List or Bookshelf:** a switch at the top of Library, remembered in the browser. The bookshelf shows every shelf as covers standing on wooden planks, with a ribbon that hangs lower the further she has read. Pressing a book opens the preview, which carries the page counter, quotes and shelf menu, so nothing needs the list view.
- **Rollout:** migrations `20261222000600_book_genres_cover_review.sql` and `20261222000700_book_work_key.sql` (add columns only) must be applied to the live database before the code is deployed.

### ADR-066 — Hardcover as a second book catalogue
- **Status:** Accepted (2026-12-22)
- **Context:** Open Library has few Filipino and Wattpad-born books; *Mapapansin Kaya?* by Jonaxx had no match. Hardcover has it, along with many other Jonaxx titles, Bob Ong and Lualhati Bautista.
- **Decision:**
  1. With `HARDCOVER_API_TOKEN` set, the search asks Open Library and Hardcover together and shows one list: the same book once, each side filling the other's gaps, real matches first. Without the token, or when one side is down, the other still works.
  2. The token stays on the server and needs only `read:catalog`. Failures log the status only.
  3. A book keeps its Hardcover number and cover address. Covers may only point at Hardcover's own picture hosts, checked in the API and the database. Descriptions come from Open Library first, then Hardcover, and are not saved.
  4. Piracy sites such as Z-Library are not connected.
  5. **Order:** books with every typed word come first; among those, Filipino books, then exact titles. A book counts as Filipino when either catalogue has a Tagalog edition, or its author is on a short list in `packages/domain/src/books.ts`, because many Filipino books have English titles and no language set. Adding an author to that list is a one-line change.
- **Limits:** Hardcover's API is in beta and may change; its tokens expire and must then be replaced in Render.
- **Rollout:** migration `20261222000800_book_hardcover.sql` (adds columns only) before the code is deployed.

### ADR-067 — Account safety before daily use
- **Status:** Accepted (2026-12-22)
- **Context:** A read-only security check before January 1 found no way for a stranger to read her data, and a few gaps worth closing. The user approved closing sign-ups and a 12-character minimum.
- **Decision:**
  1. **New accounts are closed** in Supabase (Authentication → Sign In / Providers). The app hides the sign-up buttons unless `VITE_SIGNUPS_OPEN="true"`. To reopen, change both.
  2. **Passwords** need 12 characters, a letter and a number (`packages/domain/src/password.ts`; the length is also set in Supabase). "Set a new password" opens from the "Forgot password" email and from Settings, where the current password is asked first. Saving one logs out other devices. An expired email link says so on the login page.
  3. **Spotify sign-in** is tied to the browser that started it with a 10-minute `HttpOnly` cookie. Knowing the handoff id is not enough to finish or collect a sign-in. Local development skips the last check because the popup and the app use different hosts.
  4. **Logging out** removes the browser's copy of money and settings, unsent check-ins, song picks and the Spotify login (`apps/web/src/lib/clearDeviceData.ts`). All of it is also in the account, except the Spotify login and check-ins not yet sent.
  5. **PIN tries** for one account run one at a time, so guesses sent together still count toward the lockout. This lives in memory and assumes one server.
  6. **Reminders** may only be sent to the browsers' own notification services.
  7. **API docs** load one fixed version of the Scalar script with a checksum. When updating it, update both.

### ADR-068 — Huawei Health Kit: activity data only
- **Status:** Accepted (2026-12-24)
- **Context:** Huawei rejected the Dec 17 application: individual developers cannot apply for health data. Its Open Data Overview limits heart rate, stress, sleep and reproductive data to company accounts. Huawei also answers 403 for any time before the user connected, so the old catch-up would have failed even after approval.
- **Decision:**
  1. **Five read-only scopes:** step, distance, calories, daily activity summary, activity record. The summary already holds active minutes, active hours and all goals, so the intensity, active hours and goals scopes are not requested. Sport achievement is dropped.
  2. **Sync reads steps, daily totals and workouts only.** The sleep, resting heart rate, stress, separate goals and period requests are removed. A sync never asks for a time before `health_integrations.created_at`, which each new sign-in resets; whole-day totals start the day after.
  3. **Sleep, resting heart rate and stress** keep coming from the export ZIP, the sleep screenshot and the check-in; period dates from the cycle log.
  4. **Privacy page** lists only these scopes, and now says a copy of money data stays in the browser while logged in.
- **Revisit** only with a verified Huawei company account.

### ADR-069 — Huawei watch data through Intervals.icu
- **Status:** Accepted (2026-12-24)
- **Context:** Huawei gives sleep and resting heart rate only to company accounts (ADR-068). Intervals.icu has that access, is free, and gives each user a personal API key. Dec 15 in Intervals.icu matched the Huawei screenshot already in Chestlist (3h 23m, score 60).
- **Decision:**
  1. **Server-side read** of `wellness` and `activities` with `INTERVALS_API_KEY`, only for the account in `INTERVALS_USER_EMAIL`. Without both, the feature is off and its card is hidden.
  2. **Merging** (`mergeWatchDay`): sleep she typed, screenshot sleep and export sleep (it has a bedtime) stay. Steps only go up. Unchanged days are not written. Workouts within 2 minutes of a saved one are the same workout.
  3. **`daily_movement` is not written:** Intervals.icu has no active minutes or calories for the day, and the card would show false zeros.
  4. **No migration.** Rows use the existing `huawei_api` source; the sync time lives in memory.
- **Not included:** period dates, until a real one is seen in Intervals.icu. Bedtime, wake time, sleep stages and stress are not offered there; they come from the export ZIP, screenshot or check-in.
- **Limits:** one person. More users would need Intervals.icu OAuth and stored tokens.


---

## Part D — Chestlist v4 Polyglot, Design System & Clean Repository ADRs (ADR-070 to ADR-078)

### ADR-070 — Clean Public Portfolio Repository (`chestlist-v4`), Strict Sanitization & Branch Hygiene
- **Date:** 2026-12-28
- **Status:** Accepted
- **Context:** `chestlist-v3` accumulated many development branches and private project-specific references. For the January 1, 2027 launch and public portfolio showcase, a clean public repository is needed.
- **Decision:**
  1. Create public repository `cheslianne/chestlist-v4` with only two permanent branches: `main` (production) and `dev` (integration). All feature, fix, and documentation work runs on short-lived `feat/*`, `fix/*`, and `docs/*` branches that squash-merge and delete immediately after merge.
  2. Enforce strict public sanitization: zero secrets, zero real Supabase project ref IDs, zero personal emails/names/device models, and safe placeholders in `.env.example` and `render.yaml` (`sync: false`). CI automatically fails if sensitive patterns appear.
  3. Keep `chestlist-v3` intact as a Render fallback until `chestlist-v4` passes full verification and switches over cleanly before January 1.

### ADR-071 — Dart 3 AOT Integrations & Analytics Engine Inside Single Render Container
- **Date:** 2026-12-28
- **Status:** Accepted (Amends `ADR-043` TypeScript-only constraint & `ADR-032` 2027 mobile path)
- **Context:** The owner wants a genuinely modern polyglot stack rather than TypeScript-only while preserving the ₱0/month Render Free Tier (`512 MB` RAM), same-origin `HttpOnly` Diary cookies, and zero regression on all 8 live spaces before January 1.
- **Decision:**
  1. Introduce **`packages/chestlist_dart`** (shared pure Dart 3 models, Filipino-first book ranking, Intervals.icu watch-day merging, and Year-in-Numbers/Wrapped analytics calculators) and **`services/dart-engine`** (`shelf` + `shelf_router`, compiled via `dart compile exe` to a ~12 MB standalone Linux AOT binary using ~25 MB RAM).
  2. Run `services/dart-engine` on internal loopback (`127.0.0.1:4001`, never exposed publicly) inside the same multi-stage Docker container as `apps/api` (Node 22 Hono v4 on `:3000`), authenticated by an ephemeral per-boot `X-Internal-Token` generated in `docker/entrypoint.sh`. Total container footprint stays ~110 MB RAM.
  3. Delegate parallel external aggregators and analytics to Dart (`Future.wait` concurrency): Open Library + Hardcover book search & descriptions, Deezer/iTunes/LRCLIB/Apple Music catalog lookups, Intervals.icu watch sync, parallel Google Calendar fetching, and Year-in-Numbers / 2027 Wrapped summary aggregation. Hono retains JWT auth, Diary PIN/AES-256-GCM, atomic Supabase Finance RPCs, and AI routes.
  4. Align the planned 2027 native mobile app with **Flutter (Dart)** so it can import `packages/chestlist_dart` directly.

### ADR-072 — First-Class Layered Modern CSS Design System & Tactile Motion Architecture
- **Date:** 2026-12-28
- **Status:** Accepted (Extends `ADR-049`–`ADR-063`)
- **Context:** Inline utility classes alone hid styling craft inside `.tsx` files and made cross-surface motion harder to govern consistently.
- **Decision:**
  1. Extract a first-class CSS design system package (`packages/design-system/`) organized by explicit Cascade Layers: `@layer reset, tokens, themes, materials, motion, layout, components, utilities;`.
  2. Preserve all 4 approved warm matte themes (`blush-espresso` default, `pistachio-cream`, `honeybee-amber`, `sakura-blossom`) and their Warm Dark variants with `color-scheme` + `accent-color` + `scrollbar-color` (never transitioning `scrollbar-color`) and `color-mix()` tactile stationery materials.
  3. Add progressive-enhancement modern CSS motion primitives alongside `motion` v12 springs:
     - Directional **View Transitions API** (`startViewTransition` with feature detection & `:active-view-transition-type()`).
     - **CSS Scroll-Driven Animations** guarded by `@media (prefers-reduced-motion: no-preference)` and `@supports ((animation-timeline: view()) and (animation-range: entry))`.
     - Top-layer **`@starting-style`** + separate `transition-behavior: allow-discrete` + `overlay` dialog/popover animations with graceful `data-closing` exit fallback.
  4. Enforce WCAG 2.1 AA contrast (`>= 4.5:1`), Anti-AI-Slop rules, and opt-in motion (`prefers-reduced-motion: no-preference`).

### ADR-073 — Phone Pass 2 (Mobile Header Space Switcher), 100/day AI Cap & 8-Space UAT Sync
- **Date:** 2026-12-28
- **Status:** Accepted (Resolves open mobile path from `ADR-064` & config drift in `ENVIRONMENT.md`)
- **Context:** `ADR-064` added `Library`, `Learning`, and `Bucket list` to the desktop sidebar while keeping the mobile capsule dock at 5 icons (`Overview`, `Planner`, `Energy`, `Finances`, `Keepsakes`) with no "More" drawer. Additionally, `docs/ENVIRONMENT.md` listed `AI_DAILY_CALL_CAP` as `50` instead of `100` (`ADR-059`), and `docs/UAT.md` still covered only 5 spaces.
- **Decision:**
  1. **Mobile Header Space Switcher:** Keep the 5-icon floating capsule dock clean (zero "More" drawer). On mobile (`< 768px`), tapping the compact header space-title pill opens an accessible top-layer tactile popover (`[popover]` / `@starting-style`) listing all 8 spaces so `Library`, `Learning`, and `Bucket list` are 1 tap away from anywhere, complemented by quick cards on `Overview`.
  2. Standardize `AI_DAILY_CALL_CAP` default to **`100`** per account per `Asia/Manila` day everywhere (`ENVIRONMENT.md`, `.env.example`, `render.yaml`, `ADR-059`).
  3. Update `docs/UAT.md` to cover all 8 spaces, 4 themes + Warm Dark, Meals + receipt scan, savings withdrawal, Intervals.icu, Dart 3 Engine, and Phone Pass 2. Keep Fluent 3D + clay + bunny stickers for Jan 1; defer the Bookshelf photo analyzer to Jan 2027.

### ADR-074 — 44px Touch Controls by Input Type, Not Screen Width
- **Date:** 2026-12-29
- **Status:** Accepted (Extends `ADR-073`)
- **Context:** The `44×44px` rule only held on the capsule dock and a few primary buttons. On a 390px phone, all 103 controls on Habits and 63 of 71 on Budget were smaller, and the selected last sub-tab (Meals, Cravings) was cut off.
- **Decision:**
  1. One base-layer rule under `@media (pointer: coarse)` in `apps/web/src/index.css` gives every button, select and text field a `44px` minimum height, and every button a `44px` minimum width. Laptops with a mouse keep the compact sizes.
  2. Utilities still win, so a smaller `min-h-*` or `min-w-*` needs `pointer-coarse:min-h-11` or `pointer-coarse:min-w-11` beside it.
  3. Exceptions: `data-dense` for grids that cannot fit (year in pixels, which has a date field instead, and chart bars, which are tall); switches keep their drawn size with an invisible taller tap area; the seven weekday buttons share one row at full height and at least `36px` wide.
  4. `.chest-input` text is `16px` on touch screens, so phones do not zoom the page when a field is focused.
  5. The phone header's dark mode button moves into its settings menu as a "Dark mode" row, because five 44px buttons and the space switcher do not fit in 360px.
  6. `tests/e2e/touch-targets.spec.ts` checks all 19 routes for small controls, controls past the screen edge, and a cut-off selected tab.

### ADR-075 — Phone Pages Put the Main Action First and Fold Long Forms
- **Date:** 2026-12-29
- **Status:** Accepted (Amends the phone order in `ADR-050` and `ADR-051`; laptop layouts are unchanged)
- **Context:** On a 390px phone, Budget was 7 screens long and Planner Today almost 6, with tasks starting below the first screen.
- **Decision:**
  1. `PhoneFold` (`apps/web/src/components/ui/PhoneFold.tsx`) folds a form or a detail section behind one button below `640px` and always shows it above that. The content stays mounted, so a half-filled form survives closing.
  2. **Overview:** greeting, check-in, week strip and Your day come first; the vision board sits further down.
  3. **Planner Today:** the four counts share one row, then tasks, time blocks, routines, affirmation and the rest. Time blocks open as a list on phones; Grid is one tap away.
  4. **Budget:** Add expense follows the summary. Recent expenses show the latest two days, and limits show those at 80% or more, each with a button for the rest. A search or filter always shows every match.
  5. Habits, goals, reflections and projects fold their add forms the same way.

### ADR-076 — One Consistent Look: Clay Category Icons, Theme Tokens Only, Fraunces Titles
- **Date:** 2026-12-29
- **Status:** Accepted (Extends `ADR-049`, `ADR-072`)
- **Context:** Category emoji looked different on every phone, Finance and Diary still used fixed white, rose, amber and green Tailwind colours, and card titles mixed Poppins and Fraunces.
- **Decision:**
  1. `CategoryIcon` draws a category's saved emoji as a clay icon. The emoji stays in the database as the key, so no data changes. An emoji the person typed themselves shows as typed. Menus list the category name alone, because a native `<option>` cannot hold a drawing.
  2. Status and surface colours use tokens: `--c-card-pure`, `--c-soft`, `--c-alert(-soft)`, `--c-warning-soft`, `--c-sticky-*` and `--c-secondary(-soft|-ink)`. Fixed colours stay only for modal backdrops, switch knobs, chart and category pastels, and brand marks.
  3. Page, card and dialog titles use `font-display` (Fraunces). Row titles, labels and numbers stay in Poppins.

### ADR-077 — Pinned Empty States, Cloth Spines and a Tear-Off Calendar Header
- **Date:** 2026-12-29
- **Status:** Accepted (Extends `ADR-058`, `ADR-064`, `ADR-072`)
- **Context:** Learning was blank until a course existed, Library and Bucket list showed one grey line, months without photos stood as grey books, and the Planner calendar had a plain text header.
- **Decision:**
  1. `EmptyState` is the shared card for a list with nothing in it: a pinned sheet with one 3D icon, a title, one sentence and at most one button. When a page is empty, its add button sits on that card instead of appearing twice.
  2. Months with no entries are pale cloth. `emptyCloth()` picks a theme tone and `.sk-spine--empty` mixes 32% of it into the card color, so the label stays readable in every theme.
  3. The calendar's week and month navigation sits in `.sk-calendar-head`: a theme-colored strip with two pushpins and a perforated edge.

### ADR-078 — Plain Dates and Wording, One File per Space
- **Date:** 2026-12-29
- **Status:** Accepted (Extends `ADR-037`, `ADR-044`)
- **Context:** Screens printed stored values such as `2026-12-16` and `17:00`, and labels such as "Tier 3 Cloud OAuth" and "EXIF stripped". Every visit also downloaded the whole app as one 2.1 MB script.
- **Decision:**
  1. Show dates with `friendlyDate()` ("Wednesday, December 16", or "Wed, Dec 16" in tight rows) and times with `friendlyTime()` ("5:00 PM"), both in `@chestlist/domain/dates`. The year shows only when it is not this year. Stored values stay `YYYY-MM-DD` and `HH:MM`.
  2. Labels say what something does for the person, not how it is built.
  3. `layout/spaces.tsx` loads each space, and each signed-out page, as its own file. The space in the address bar starts loading at once, and the rest follow in the background three seconds later.
  4. The background step also passes every loaded file through the service worker, so all spaces still open offline (`ADR-037`).
  5. `SpaceBoundary` shows a Reload button when a page file cannot load, for example after an update.

### ADR-079 — Planner and Budget Workspace: One Lead Panel, One Week, One Budget Status
- **Date:** 2026-12-29
- **Status:** Accepted (Extends `ADR-046`, `ADR-050`, `ADR-051`, `ADR-072`; amends the Planner Today counts in `ADR-075`)
- **Context:** Every Budget and Planner block was the same white card, so nothing led. Planner opened on four coloured count tiles, the same week looked different on three pages, and Overview and Budget could name the same week's spending differently.
- **Decision:**
  1. Each page has one `.chest-panel-lead`: what is left this week on Budget, the day's tasks on Planner Today. Everything else sits quieter.
  2. `WeekStrip` is the one way to pick a day. Overview and Planner share it, and Budget draws its daily bars on the same seven days.
  3. `budgetPace()` in `@chestlist/domain/budget` gives one status everywhere: over budget, getting tight (80%), spending fast (above an even week), or on pace. Budget marks the even pace on its allowance bar.
  4. Lists are rows with dividers, not cards inside cards. Expenses are a real table on laptops, grouped by day.
  5. `StitchSegmented` switches how a section is shown (Grid or List, Week or Month). `StitchAnimatedTabs` stays for page sections.
  6. Short forms and delete questions open in `StitchDialog` and `ConfirmDialog`: a bottom sheet on phones, focus starts on Cancel for a delete, and closing gives focus back to the button that opened it.
  7. Motion answers an action or shows an amount: bars grow once, the pill slides, sheets rise. `prefers-reduced-motion` turns all of it off.
  8. New styles live in `packages/design-system/layers/workspace-v4.css` and use `--c-*` tokens only.

### ADR-080 — Habits, Goals, Meals, Savings, Debt & Wallet and Cravings Join the Workspace Style
- **Date:** 2026-12-29
- **Status:** Accepted (Extends `ADR-079`; replaces the Weekly · Monthly · Yearly habits tab and the Goals area filter chips)
- **Context:** The six remaining Planner and Finances pages still opened on forms and rows of equal cards, and most forms sat open on the page.
- **Decision:**
  1. Each page opens on one `.chest-panel-lead`: today's habits, the word of the year with goals reached, this week's meals, total saved, what is still owed, and money kept by resisting cravings.
  2. Add and edit forms open in `FormDialog`, with `FormDialogActions` and `ErrorNote`. Deleting always asks through `ConfirmDialog` or `ConfirmDeleteButton`. The one-line craving, grocery and goal step fields stay on the page.
  3. Weekly, monthly and yearly habits are one card under the daily check-in. The year view is a line chart with a card for each month.
  4. The six life areas show their progress and filter the goals. Pressing the same area again shows every goal.
  5. History lists use `.chest-ledger`. On phones the hidden columns move under the row name, so nothing is lost.
  6. `--color-on-danger` is the text colour on a filled red button, because the dark-mode red is too pale for white text.

### ADR-081 — Open Notebook Look
- **Date:** 2026-12-29
- **Status:** Superseded by `ADR-082`
- **Context:** After `ADR-079` and `ADR-080`, v4 still read as v3: rounded white cards on a pale page with pill tabs. Of three directions, the open notebook was chosen.
- **Decision:**
  1. A space is a ring notebook on a coloured desk (`--nb-desk`, one per theme). Its sections are paper tabs. Laptops show two facing pages, phones one.
  2. On a notebook page, ruled lines, titles and space separate things. Cards are for real objects only, such as the affirmation sticky note and the wallet cards.
  3. Patrick Hand is for the user's own words (tasks, expenses, notes) and the affirmation. Everything else keeps Poppins and Fraunces.
  4. The stacked account cards in Debt & Wallet keep their look when that page is redrawn.
  5. `--c-muted` is darker in the light themes, so quiet text passes WCAG AA on the desk.
  6. Styles live in `packages/design-system/layers/notebook.css`. Budget and Planner Today come first, then the other tabs and spaces.

---

### ADR-082 — Boutique Tactile Atelier
- **Date:** 2027-01-02
- **Status:** Accepted (Supersedes `ADR-081`; extends `ADR-049`, `ADR-072`, `ADR-073`, `ADR-079`, `ADR-080`; retires the 3D image icons of `ADR-050`)
- **Context:** The ring notebook read as a school binder, and the grey-beige palettes looked flat.
- **Decision:**
  1. One look in every space and on the signed-out pages: porcelain cards, keycap buttons, carved wells, clay and enamel details, and a few leather folio props. 80% structure, 20% craft, one light from the top.
  2. The ring notebook, its paper tabs, `notebook.css` and the `Notebook` parts are removed.
  3. The 4 themes have stronger canvases, rails and accents in light and Warm Dark. Categories have their own pastel medallion tokens (`--cat-*`).
  4. `ClayIcon` is the only illustrated icon set. Lucide is for small controls. The 41 WebP icons are removed.
  5. Poppins stays. Digits and ₱ come from `Chestlist Figures`, a self-hosted subset of Plus Jakarta Sans (OFL), because Poppins has neither aligned digits nor a ₱ sign.
  6. Quick add moves from a floating button into the sidebar on laptops. The phone dock and header keep `ADR-073`.
  7. Signed-out pages have addresses: `/login` and `/signup`. "Keep me signed in" starts unticked.
  8. On laptops the vision board stays on top once it has a photo. Without one it waits below the day.
- **Consequences:** Look only. No change to peso math, the API, the Dart service, the database or the Diary lock. New parts live in `packages/design-system/layers/atelier.css`.

### ADR-083 — Time Plan Blocks Are Tasks, and Tasks Can Be Arranged
- **Date:** 2027-01-02
- **Status:** Accepted (extends `ADR-046`, `ADR-055`, `ADR-079`)
- **Context:** The time plan and the task list were saved apart, so a planned block never reached the list, and the list order could not be changed.
- **Decision:**
  1. A block added in the time plan also creates a linked task (`time_blocks.task_id`). Imported and Energy Coach blocks do not, and can be added one by one.
  2. Edits on one side copy only the fields that changed. An unfinished block follows its task to a new day. A task with several blocks is done when all of them are. Deleting one side keeps the other.
  3. A star means at least High. The order is starred, Urgent, High, Medium, Low, then done, with her own order (`tasks.sort_order`) inside each. `0` means not placed yet and goes last.
  4. A task moved among another priority takes that priority. Stars are arranged only among themselves.
  5. The Calendar shows top priority plans only (High, Urgent or starred), and a linked block and task show once. Google events, imported timetables and money dates always show.
- **Consequences:** No migration: both columns already existed. Rules live in `packages/domain/src/taskList.ts` and `taskBlocks.ts`, and the API applies them in `services/taskBlockLink.ts`.

### ADR-084 — Planner Colors Follow the Category
- **Date:** 2027-01-02
- **Status:** Accepted (Extends `ADR-048`, `ADR-082`)
- **Context:** Time blocks were colored by priority, so a day of Medium blocks was one green column. Stronger chart colors were tried for Finances and turned down as too bright.
- **Decision:**
  1. Time blocks, the calendar and category chips are colored by category. A General, custom or untagged block takes its color from its words.
  2. The colors are the soft pastels the Finances charts already use, so Meals and Food share one. Finances itself does not change.
  3. Urgent and High show as a small label on the block. The stored block color is no longer drawn.
  4. Names and labels always sit beside the color.
- **Consequences:** Look only. Old blocks change color without a migration. `activityHue()` in `@chestlist/domain/activityHues` decides, `--hue-*` in `themes.css` holds the values.

### ADR-085 — Clearer Numbers, Faster Logging
- **Date:** 2027-01-02
- **Status:** Accepted (Extends `ADR-038`, `ADR-047`, `ADR-075`, `ADR-082`)
- **Context:** A review of every page found pictures that did not match their number, two step goals side by side, and extra scrolling before the everyday forms on phones.
- **Decision:**
  1. The energy battery fills to the level's share (`batteryCellFill()`). Rest keeps a 10% sliver so it never looks unset.
  2. The daily step goal set in Chestlist wins over the Huawei goal for the steps ring and goal days. Calories and active minutes keep their Huawei goals.
  3. In Discrete Mode, amounts inside sentences are masked too (`maskPesos()`).
  4. The last account used is kept on the device by id and cleared on logout.
  5. A new expense is confirmed by one message with Undo and Change category. It stays 10 seconds.
  6. Quick add has four actions: expense, task, check-in, diary.
  7. Below `lg`, the Diary paper comes before the list. Optional tools sit under the writing lines at every size.
- **Consequences:** No migration. Past goal days in Year in numbers are counted again against the Chestlist goal.

### ADR-086 — Shorter Pages, One Place per Number
- **Date:** 2027-01-02
- **Status:** Accepted (Extends `ADR-036`, `ADR-057`, `ADR-075`, `ADR-082`; retires the Overview glance row of `ADR-072`)
- **Context:** Overview showed money left twice and habits three times, the Energy dashboard was over 4,300px tall on a phone, and a mood could only be logged on another page.
- **Decision:**
  1. Overview loses the glance row and the Habits tile. Habits live in Habits today, money in Left this week. On phones the affirmation follows the tiles.
  2. Moods can be logged in Mood & Patterns. Each tap saves the day's check-in as an edit, so stars and the night check-in still need the night card.
  3. Below `sm`, Your stats, Walking streak and Today's movement share one switch, and Cycle and watch sync fold. Wider screens show them all.
  4. Trackers are picked from one grouped list.
  5. The Calendar has one Open tasks list with All, Today, Yesterday, Overdue and No date, each sorted by priority.
- **Consequences:** No migration and no API change.

### ADR-087 — One Action Color, Pill Bars, Distinct Icons
- **Date:** 2027-01-02
- **Status:** Accepted (Extends `ADR-049`, `ADR-060`, `ADR-082`; replaces the block bars of `ADR-053`, the trophy cards of `ADR-058` and the hidden dock names of `ADR-061`)
- **Context:** Brown and green filled buttons competed on the same page, two spaces and two categories shared an icon, and block bars sat beside the pill bars of Finances.
- **Decision:**
  1. `primary` is the only filled action color. Everything else is `outlined` or `ghost`. `secondary` (green) is only for putting money into savings. Selected chips follow `primary`.
  2. `AnimatedBarChart` always draws pill bars on a faint track. `depth3d` is gone.
  3. Library uses the `library` clay icon, and Groceries uses `cart` unless the person picked another icon.
  4. The phone dock names all five spaces at every width, with tighter letters under 400px.
  5. Achievements shows one detail card per year, under the shelf, for the item picked there. The newest is open first.
  6. Diary moods map to the check-in stickers (`DIARY_MOOD_STICKERS`). Grateful shares Happy's sticker, and Yearning uses Stressed's.
- **Consequences:** No migration. Green still marks positive states such as done, on pace and income.

### ADR-088 — Monthly Spending
- **Date:** 2027-01-02
- **Status:** Accepted (Extends `ADR-079`)
- **Context:** Budget only had weekly totals, so there was no way to see where a month went.
- **Decision:**
  1. Budget gets a By month dialog beside Past weeks: the month's total, and each category with a bar and the difference from the month before.
  2. A running month is compared with the same days of the month before, because a whole month against two days says nothing. Finished months are compared whole.
  3. More or less is written in words and is not colored good or bad. The weekly allowance stays the only budget.
- **Consequences:** No migration and no API change. `compareMonthSpending()` in `@chestlist/domain/budget` does the math from expenses already loaded.

### ADR-089 — Reuse Meals
- **Date:** 2027-01-02
- **Status:** Accepted (Extends `ADR-063`)
- **Context:** Every week of Meals starts with 35 empty boxes that had to be typed one by one.
- **Decision:**
  1. Copy last week repeats each meal on the same weekday, planned or eaten. It fills only empty boxes from today on, never replaces one, and has Undo.
  2. Planning a meal lists Your usual: the titles logged most often under that meal. Tapping one saves it.
  3. Favorites are counted from logged expenses, not starred, so there is nothing to keep up to date.
- **Consequences:** No migration and no API change. Meals are saved through the existing endpoint, five at a time.

### ADR-090 — Phased Move to Svelte 5, Dart 3 and PL/pgSQL
- **Date:** 2027-01-02
- **Status:** Accepted (Extends `ADR-070`, `ADR-071`, `ADR-072`, `ADR-073` and `ADR-082`. Replaces the React and TypeScript parts of `ADR-043` as each phase ships)
- **Context:** Chestlist runs on React and TypeScript in the browser, Hono and TypeScript on the server, and Dart for analytics. The same rules are written in two languages, and the React app carries a utility framework beside the CSS design system. `ADR-082` already retired the spiral-ring notebook of `ADR-081` for the Boutique Tactile Atelier look (80% clean, 20% skeuomorphic), so the new client starts from that look.
- **Decision:**
  1. TypeScript is phased out. New code is written in Svelte 5 with JavaScript (`.svelte`, `.js`), Dart 3, layered CSS or PL/pgSQL. `apps/web-svelte` has no `.ts` or `.tsx` files, and a test checks it.
  2. The move has phases, and each one ships on its own:
     - **Phase 1:** `apps/web-svelte` with the shared UI parts, the app shell, and the landing, login and sign-up pages.
     - **Phase 2:** the 8 spaces move. Overview, Finances, Planner and first-use setup are Phase 2A; Energy & Cycle, Keepsakes, Library, Learning and Bucket list are Phase 2B.
     - **Phase 3:** API routes and the calculators in `packages/domain` move to the Dart AOT service. Rules that must be atomic move to PL/pgSQL with row-level security.
     - **Phase 4:** the live site switches to the new client and server, then `apps/web`, `apps/api` and `packages/domain` are removed.
  3. Until Phase 4 the React app and Hono server stay live. The Render build, start command and health checks do not change, and the Svelte app is not part of the deployed bundle.
  4. Both clients use the same addresses, accounts, tables and design system. Material classes have one rule each: the `.sk-*` names added here share it with the `.at-*` names the React app uses.
  5. The Svelte app has no utility framework. Its own CSS holds layout only.
- **Consequences:** No migration and no API change. Two clients exist for a while, so a change to login, themes or addresses has to be made in both. A new account gets its profile, first account and first jar from whichever app opens it first (`ADR-091`). "Keep me signed in" works in the Svelte app: unticked, the login ends with the tab.

### ADR-091 — Svelte Spaces Share the Calculators and Read Money Directly
- **Date:** 2027-01-02
- **Status:** Accepted (Extends `ADR-090`)
- **Context:** Phase 2A moves Overview, Finances and Planner to `apps/web-svelte`. Both apps must show the same peso for the same account until Phase 4, and `GET /api/v1/finances/snapshot` returns the newest 500 transactions, too few to add up an older account.
- **Decision:**
  1. The Svelte app imports the calculators from `@chestlist/domain/<file>` instead of copying them. It still has no `.ts` or `.tsx` files of its own, and the imports go away when the calculators move to Dart in Phase 3.
  2. Money is read from the Supabase tables under row-level security, 1,000 rows at a time until the last one. Deposits, withdrawals and debt payments are saved through `/api/v1/finances/*`, so they stay atomic.
  3. Requests live in `src/lib/api/` and shared state in `src/lib/stores/`, one file per domain.
  4. First-use setup creates only what is missing, so opening the account again does not make a second jar.
  5. Without a remembered account, a payment starts on the first account that is not the Alkansya jar.
  6. Each space loads when it is opened, so the login page does not download Planner.
- **Consequences:** No migration and no API change. Logging out clears the loaded data, the focus timer and the last-used account.

### ADR-092 — Planner Notes Go Where They Belong
- **Date:** 2027-01-02
- **Status:** Accepted (Extends `ADR-046` and `ADR-034`)
- **Context:** Notes and end of day saved four entries, but they stayed in their boxes as if unsaved. First thing tomorrow was shown nowhere the next day, and earlier notes could only be found by opening each date.
- **Decision:**
  1. Saved entries read as text with Edit. Only changed entries are sent, so a win from the night check-in is never overwritten.
  2. First thing tomorrow becomes a High task on the next day. The same text never makes a second task, rewording renames the open one, and clearing it leaves the task alone. Entries saved earlier offer Add to tasks.
  3. Notes, wins and gratitude from the 30 days before are listed under the card, and a date opens that day.
- **Consequences:** No migration. `GET /planner/dashboard` adds `pastDayNotes`. The task is matched by its title, so a task renamed in the list is no longer linked to the note.

### ADR-093 — The Dart API Asks the Database as the Signed-In Person
- **Date:** 2027-01-02
- **Status:** Accepted (Phase 3A of `ADR-090`. Extends `ADR-071`. Changes the server-only storage of `ADR-027`, `ADR-030`, `ADR-039` and `ADR-047`)
- **Context:** `services/dart-engine` takes over the API from `apps/api`. The Node stores use the service role for most tables, which skips row-level security, so only the code keeps people apart. Check-ins, workouts, the step goal, movement and reminder settings had no policies at all, so a person's own token could not reach them.
- **Decision:**
  1. The Dart API checks the bearer token with Supabase Auth, then sends that same token to PostgREST, RPCs and Storage. PostgreSQL decides which rows it reaches.
  2. Migration `20270102000100_owner_rls_for_dart_api.sql` lets each person read and write their own rows in `daily_checkins`, `fitness_activities`, `fitness_settings`, `daily_movement` and `reminder_settings`. Written check-in answers stay encrypted.
  3. The service role is used only for tables people may not reach (`health_integrations`, `health_sync_tokens`, `calendar_feeds`, `app_secrets`, `usage_counters`, `push_subscriptions`, `reminder_log`), for stars and unlocked items, which people may read but not write, and for calls with no signed-in person: the reminder job, the health-sync webhook and sign-in callbacks.
  4. Calculators in `packages/chestlist_dart` and answers of the Dart routes are compared with the TypeScript ones from recorded cases. Both sides stay in step until Phase 4.
  5. `apps/api` still answers all public traffic. The Dart API runs beside it on loopback, and Phase 3B ports the remaining routes.
- **Consequences:** One migration, to apply before the Dart API takes traffic; `apps/api` works with or without it. A signed-in person can now also reach their own rows in those five tables straight through Supabase, without the API's checks. The finance snapshot holds the full history instead of the newest 500 transactions. An unknown address answers in JSON, and malformed JSON sent to Finances gives 400 instead of 500. A sign-in link for Google or Huawei must finish on the server that started it.

### ADR-094 — The Dart API Keeps the Diary Format and the Server-Only Tables
- **Date:** 2027-01-02
- **Status:** Accepted (Phase 3B of `ADR-090`. Extends `ADR-006`, `ADR-036`, `ADR-067` and `ADR-093`)
- **Context:** The remaining routes hold the most private data: the diary, its PIN, letters, and the text sent to AI services. People must keep their PIN and entries when the site moves to Dart, and Phase 4 may have to be undone.
- **Decision:**
  1. The Dart API reads and writes the formats of `apps/api`: `aes256gcm:v1` text, `scrypt:v1` PIN hashes, and hashed unlock sessions. Either server can open what the other saved, so no data is converted.
  2. No new table opens to the person's own token. `memory_*`, `books`, `reading_*`, `book_quotes`, `course*`, `learning_logs`, `bucket_items` and the `memories` bucket already have owner policies. `diary_entries`, `notes_security`, `notes_unlock_sessions`, `achievements`, `cravings` and `future_letters` stay server-only, because direct access would skip the PIN, the encryption or the opening day of a letter.
  3. PIN tries of one account wait for each other, so guesses sent at once are all counted. A locked diary answers `423`, never an empty list.
  4. Diary text goes to Groq, then Gemini, never to the backup provider. Photos are checked by their first bytes, limited to 3 MB, and kept in memory only.
  5. The Spotify sign-in works in the browser that started it, and its result can be read once.
  6. Logs name the kind of failure, never what a provider or person wrote.
- **Consequences:** No migration. `schema.sql` now lets `transactions.direction` be empty, as migration `20261215000200` already needs. PIN tries and the Spotify sign-in are kept in the memory of one server, as before, so Chestlist still runs as one instance. The generated API reference (`/api/docs`, `/api/openapi.json`) is not in Dart; `docs/API.md` is the reference after Phase 4.
