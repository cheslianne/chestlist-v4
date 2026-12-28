# Chestlist v4.0 — Complete User Acceptance Testing (UAT) Document

**Version:** `v4.0` (`cheslianne/chestlist-v4` on `main`)  
**Scope:** End-to-end UAT across all **8 Spaces**, 4 Warm Matte themes (Light & Warm Dark), tactile CSS & Motion effects, Dart 3 AOT Engine endpoints, AI features, RA 10173 security guards, and Desktop (`1440px`) + Mobile (`360–390px`) viewports.  
**Total Coverage:** **12 Batches · 96 Test Cases**

---

## 1. Pre-Flight Setup & Test Matrix

| Dimension | Target |
| :--- | :--- |
| **Desktop** | Chrome / Edge (`1440×900` or wider) |
| **Mobile** | Android Chrome / DevTools Device Mode (`360×800` and `390×844`, plus `115%` text zoom) |
| **Color Modes** | Warm Light Mode (default) + Warm Dark Mode (`[data-mode="dark"]`) |
| **Themes (4)** | `Blush & Espresso` *(default)*, `Pistachio Cream`, `Honeybee Amber`, `Sakura Blossom` |
| **Reduced Motion** | Verified with OS/DevTools `prefers-reduced-motion: reduce` enabled and disabled |
| **Account State** | Authenticated Supabase account (Demo Mode strictly `OFF` in production) |

**Status Legend:** `[ ]` Pending · `[✓]` Pass · `[✗]` Fail · `[–]` Optional / Deferred

---

## 2. Batch Sign-Off Summary

| Batch | Module / Space Covered | Cases | Status | Notes |
| :---: | :--- | :---: | :---: | :--- |
| **Batch 1** | Launch, Auth, 8-Space Shell, 4 Themes, Dark Mode & Discrete Mode | 9 | `[ ]` | |
| **Batch 2** | Space 1 — Overview, Vision Board, Check-in, Chesty & Sunday Reset | 10 | `[ ]` | |
| **Batch 3** | Space 2A — Planner (`Today` Time Grid, Routines, Tasks & `Calendar`) | 10 | `[ ]` | |
| **Batch 4** | Space 2B — Planner (`Habits`, `Goals` & `Meals` + Receipt Scan) | 10 | `[ ]` | |
| **Batch 5** | Space 3 — Energy & Cycle (`Dashboard`, `Intervals.icu`, `Mood` & `Trackers`) | 8 | `[ ]` | |
| **Batch 6** | Space 4A — Finances (`Budget`, `Categories` & `Cravings`) | 8 | `[ ]` | |
| **Batch 7** | Space 4B — Finances (`Savings` Deposit & Withdraw, `Debt` & `Wallet`) | 9 | `[ ]` | |
| **Batch 8** | Space 5A — Keepsakes (`Diary 🔒` PIN, Month Shelf, Vinyl & Music) | 9 | `[ ]` | |
| **Batch 9** | Space 5B — Keepsakes (`Bookshelf` 3D Flip Book & `Achievements`) | 6 | `[ ]` | |
| **Batch 10** | Spaces 6–8 — `Library`, `Learning` & `Bucket list` | 7 | `[ ]` | |
| **Batch 11** | Dart 3 Engine, Layered CSS/Motion & Phone Pass 2 Space Switcher | 5 | `[ ]` | |
| **Batch 12** | Accessibility Matrix, Security, Password Reset & Live Render Smoke | 5 | `[ ]` | |

---

## Key v4 & Dec 2026 Additions Covered in Batches 4, 7, 10, 11, 12

### Batch 4 Additions — Meals, Groceries & Receipt Scan (`ADR-063`)
- **UAT-4.8:** Plan `Breakfast`, `Lunch`, `Merienda`, `Dinner`, and `Midnight snack` in `Planner → Meals`; confirm Food expenses under matching subcategories auto-fill eaten slots with their peso amounts.
- **UAT-4.9:** Add priced grocery items, tick them bought, and log them as one `Food › Groceries` expense from a chosen manual wallet.
- **UAT-4.10:** Use **Scan a receipt** with a grocery photo; confirm editable items/total parse in memory, wallet selection logs one `Food › Groceries` expense, and zero photo is stored in Supabase Storage.

### Batch 7 Additions — Savings Withdrawal & Exact Installments (`ADR-053`, `ADR-062`)
- **UAT-7.8:** On a Savings goal, tap **Take money out**, enter an amount exceeding the goal balance → rejected with `INSUFFICIENT_SAVINGS`; enter a valid amount, pick destination account, confirm → goal balance decreases atomically, destination account updates, and a completed goal reopens if now below target.
- **UAT-7.9:** Create a Debt with `installmentCount = 6`; verify 6 exact installment cups render and overpayment beyond remaining balance is rejected (`R-17`).

### Batch 10 — Library, Learning & Bucket list (`ADR-064`, `ADR-065`, `ADR-066`)
- **UAT-10.1:** Search a Filipino book title in `Library` (e.g. via Open Library + Hardcover via Dart Engine) → Filipino titles rank first, duplicates merge, covers & suggested genres appear.
- **UAT-10.2:** Switch `Library` between **List** and **Bookshelf** views; tap a cover to view its description, quotes, and bookmark stepper; advance pages and verify daily reading log + streak increment.
- **UAT-10.3:** Reach the last page of a book → marks finished and prompts for optional rating + one-sentence review.
- **UAT-10.4:** In `Learning`, add a course (`https://` enforced), add & tick modules, log `+15m / +30m / +1h`, and toggle between **Cards** and **Sortable Table**.
- **UAT-10.5:** In `Bucket list`, add an item linked to a Savings Jar; tick it done, upload a compressed WebP photo (`<= 500 KB`), and verify it renders as a Polaroid with EXIF stripped.
- **UAT-10.6:** Delete a linked Savings Jar → verify the bucket list item unlinks cleanly without crashing.
- **UAT-10.7:** Verify all 3 spaces enforce owner-only RLS (second test user cannot read or mutate items).

### Batch 11 — Dart 3 Engine, Modern CSS/Motion & Phone Pass 2 (`ADR-071`, `ADR-072`, `ADR-073`)
- **UAT-11.1:** `GET /api/health/ready` verifies Supabase + encryption config + loopback Dart 3 AOT engine (`127.0.0.1:4001/health`) return `200 ready`.
- **UAT-11.2:** Verify `services/dart-engine` rejects unauthenticated loopback calls missing `X-Internal-Token` with `401`.
- **UAT-11.3:** Switch between spaces and themes: verify smooth directional View Transitions (when supported), scroll-driven card reveals, and `@starting-style` popover/dialog transitions; enable `prefers-reduced-motion: reduce` and confirm all spatial motion stops cleanly while color/focus feedback remains intact.
- **UAT-11.4:** On a `360px` mobile viewport, verify the 5-icon floating capsule dock stays clean (zero "More" drawer) and tapping the **Mobile Header Space Switcher** opens all 8 spaces cleanly (`Library`, `Learning`, `Bucket list` reachable in 1 tap with zero horizontal overflow at `115%` text zoom).
- **UAT-11.5:** Verify `Intervals.icu` watch sync (`ADR-069`) merges steps/sleep/workouts without overwriting manually typed sleep or bedtime data.

### Batch 12 — Accessibility, Security & Live Render Cutover (`ADR-067`, `ADR-070`)
- **UAT-12.1:** Run `npm run test:e2e:all-tabs` across all 19 routes × 4 themes × Light/Warm Dark × Phone/Laptop → zero critical/serious WCAG 2.1 AA axe violations.
- **UAT-12.2:** Confirm sign-up buttons are hidden (`VITE_SIGNUPS_OPEN=false`), password reset requires 12+ chars with letter & number, and sign-out wipes local caches & Spotify session.
- **UAT-12.3:** Confirm `GET /api/v1/notes` without unlock cookie returns `423 NOTES_LOCKED`, and wrong PINs enforce 5-attempt escalating lockout.
- **UAT-12.4:** Confirm container memory stays well below Render's `512 MB` limit (~110 MB combined Node + Dart AOT) and `keep-render-awake` `pg_cron` succeeds.
- **UAT-12.5:** Verify public repository `cheslianne/chestlist-v4` contains zero secrets, zero real Supabase project ref IDs, and only `main` + `dev` permanent branches.
