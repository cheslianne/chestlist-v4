# Design System

**Product:** Chestlist (`chestlist-v4` — Life & Finance OS)
**Status:** Approved Visual Specification — Stitch UI Kit + Fraunces titles + Poppins (`ADR-008`, `ADR-016`, `ADR-025`, `ADR-049`, `ADR-063`, `ADR-064`)
**Last Updated:** 2026-12-22

> **Visual Approval Gate — PASSED:** first approved in `ADR-025`, updated by `ADR-049` (4 themes, tactile kit), `ADR-063` (Fraunces titles, calmer layout; mockups approved Dec 22) and `ADR-064` (8 spaces in the sidebar). This document describes the current state.

---

## 1. Design Direction — Warm Matte Minimalism ("Anti-AI-Slop")

**Style:**
Warm, matte, tactile minimalism powered by the **4-theme Stitch UI Kit** — crisp rounded cards (`22px`), solid circular icon medallions, clear color-contrasting accent pairs, generous whitespace, with Fraunces serif titles over bold geometric `Poppins`.

**Mood:**
Grounded, expressive yet calm, modern, and deeply human — inspired by tactile stationery and bespoke craft tools, **never generic AI-generated SaaS templates**.

**Anti-"AI Slop" Guardrails (Mandatory for Every AI Coding Agent):**
- **NEVER** use neon purple/cyan/indigo gradients, glowing glassmorphic blobs, dark-navy SaaS cards, or animated gradient borders.
- **NEVER** sprinkle sparkle emojis (`✨`) or decorative AI badges on buttons and headings.
- **NEVER** add Global Quick Capture bars (`Cmd+K`) or cluttered icon rows that crowd the header (`ADR-025`).
- **USE** the exact **4 warm matte canvases** where Primary, Secondary, and Tertiary tones carry deliberate semantic hierarchy.
- **KEEP** density calm: generous card padding (`18–22px`), crisp hairline borders (`1px`), max 1 primary CTA per card, and clear visual contrast (`>= 4.5:1`).

---

## 2. Brand

- **Brand Name:** Chestlist
- **Logo:** `Crest`, the keepsake chest line icon embossed on a ceramic medallion with a brass rim, beside the `Chestlist` wordmark in Fraunces.
- **Brand Voice:** Clean, calm, encouraging **English only**: "On pace", "Getting tight", "Over budget". No Taglish in the app.
- **Truthful Copy:** Strict adherence to `SECURITY.md` §6 (no fake social proof, no bank-sync claims, `last4` max wallet digits, explicit non-medical disclaimer on Cycle/Sleep/AI coaching, zero background audio in Diary).

---

## 3. Color Palette — 4 Launch Themes + Warm Dark (WCAG 2.1 AA Hardened, ADR-049)

All themes are controlled via `[data-theme="<slug>"]` on `<html>` with **Warm Dark Mode** layered on top via `[data-mode="dark"]` (§3.4).

**Default Theme:** **`blush-espresso`** (*Blush & Espresso*). The 4 themes are selectable anytime in Settings and during Onboarding. Sand & Terracotta was retired (ADR-049): a stored `sand-terracotta` value still loads and shows as Blush & Espresso.

### 3.1 Theme Tokens (light)

| Token | Blush & Espresso | Pistachio Cream | Honeybee Amber | Sakura Blossom | Role |
|---|---|---|---|---|---|
| `--c-canvas` | `#F6EAEA` | `#EBF3E4` | `#F7EFE3` | `#F8E9EF` | Page behind everything |
| `--c-rail` | `#F0DFE1` | `#DFEBD5` | `#F0E3CF` | `#F2DCE5` | Linen sidebar and folio covers |
| `--c-card` | `#FFFBFA` | `#FBFEF7` | `#FFFCF6` | `#FFFAFC` | Porcelain cards |
| `--c-card-pure` | `#FFFDFC` | `#FDFFFB` | `#FFFEFB` | `#FFFDFE` | Keycaps, inputs, dialogs |
| `--c-soft` | `#EDDADC` | `#D9E7CE` | `#EEDFC9` | `#F0D8E1` | Carved wells and tracks |
| `--c-primary` | `#C4687A` | `#6F9A52` | `#CF7E2C` | `#D4668A` | Enamel accent for fills, never small text |
| `--c-primary-btn` | `#523230` | `#496936` | `#9E5413` | `#A33E5A` | Keycap button under light text |
| `--c-primary-ink` | `#96404F` | `#3F6029` | `#84430C` | `#93334F` | Small accent text and links |
| `--c-primary-soft` | `#FCE8ED` | `#E3F1D8` | `#FCE9D1` | `#FDE4ED` | Accent tint |
| `--c-secondary` | `#487761` | `#B6583D` | `#2B3D6E` | `#436C52` | Positive and money accent |
| `--c-secondary-ink` | `#35604C` | `#94432B` | `#2B3D6E` | `#345842` | Small positive text |
| `--c-secondary-soft` | `#E2F1E9` | `#FBE5DD` | `#E4E9F8` | `#E2F0E6` | Positive tint |
| `--c-tertiary` | `#2D1E20` | `#22301A` | `#2B2016` | `#321E27` | Ink: headings and body |
| `--c-muted` | `#66494D` | `#49593E` | `#63503D` | `#694C58` | Quiet text |
| `--c-alert` | `#A52F3C` | `#A93328` | `#AD3026` | `#A82F3C` | Over limit, deletes |

> **Contrast rule:** `--c-primary` is for fills, bars and medallions. Small text uses `--c-primary-ink` / `--c-secondary-ink`, which stay `>= 4.5:1` on canvas, rail, card, soft and tinted surfaces in light and Warm Dark. Button labels use `--c-on-primary` on `--c-primary-btn`. Light text on a user-picked swatch uses `inkSafeFill()` (`@chestlist/domain/colorContrast`).

### 3.2 Legacy v3 Theme Migration Mapping (`profiles.theme`)
Existing v3 profiles map seamlessly without breaking user accounts:
- `blush` → `blush-espresso`
- `sage` → `pistachio-cream`
- `sky` → `sand-terracotta` *(retired; shows as `blush-espresso`)*
- `lavender` → `sakura-blossom`

### 3.3 Semantic, Priority, Cycle, Sleep & Category Colors

- **Financial & Task Status:**
  - Safe / Income / Done / Restorative Sleep (`7–9h`): theme `--c-secondary` (or `#1E6F50` when secondary is warm)
  - Warning / Near (`80–99%`) / High Priority / Moderate Sleep: theme `--c-primary-btn` (`#9A4D06` fallback)
  - Danger / Expense / Over (`>= 100%`) / Overdue / Very High Priority: theme `--c-alert`
- **Menstrual Cycle Phase Accents (Soft, Non-Alarming):**
  - `Menstrual`: Theme Primary Soft / Rose (`#D98C9B`)
  - `Follicular`: Theme Secondary Soft / Sage (`#6EA37D`)
  - `Ovulatory`: Warm Honey (`#D99B52`)
  - `Luteal`: Calm Soft Neutral / Lavender (`#9B86D6`)
- **Book genre tags (`ADR-065`):** `.paper-tag`, a small paper tag with cut corners and a punched hole. Six pastel tokens (`--c-tag-rose`, `-lilac`, `-sky`, `-sage`, `-butter`, `-peach`) with deeper versions in Warm Dark; related genres share one. Unchosen tags are plain paper, chosen ones get the colour and a tick, so colour is never the only sign.
- **13 Finance Category Pastels (Always Paired with Dark `#2B211E` / `#3A2E33` Text):**
  `Food #F4B6A6`, `Social Life #F7C99B`, `Pets #D7E8BA`, `Transport #A9CDE8`, `Culture #BFE3E0`, `Household #E7D8C9`, `Apparel #B8DDB5`, `Beauty #FAD2E1`, `Health #F0A9C0`, `Education #C9B8EA`, `Bills #F2D48F`, `Gift #E8C5DF`, `Others #D3D3D8`.
- **10 Canonical Mood Pill Colors:**
  `Happy (#FEF3CF/#5A450F)`, `Calm (#D9F3E5/#134D31)`, `Excited (#FCE3D0/#5C3110)`, `Grateful (#F7DFE2/#531D28)`, `Inspired (#EAE3F7/#3D275E)`, `Tired (#EFECE6/#423C35)`, `Anxious (#D9E8FA/#153C66)`, `Sad (#E0E7FF/#2A3568)`, `Frustrated (#FEE2E2/#7F1D1D)`, `Yearning (#F2DCEB/#3A2E33)`.

### 3.3.1 Category Medallions (`ADR-082`)

| Category | Token | Light | Warm Dark |
|---|---|---|---|
| Food (coral-rose) | `--cat-food` | `#F9CFC8` | `#6B3F3B` |
| Groceries (sage) | `--cat-groceries` | `#CFE5C9` | `#3E5539` |
| Transport (sky) | `--cat-transport` | `#CBE2F4` | `#35516A` |
| School (lilac) | `--cat-school` | `#DFD3F3` | `#50446C` |
| Load and bills (butter) | `--cat-bills` | `#FAE6AC` | `#62522A` |
| Personal care (peony) | `--cat-care` | `#F8CCDD` | `#6A3D52` |
| Fun (mint) | `--cat-fun` | `#C6E6E0` | `#33564F` |
| Health (apricot) | `--cat-health` | `#F8D9BF` | `#694833` |
| Other (oat) | `--cat-other` | `#E6DAD3` | `#50443F` |

Planner activities use `--hue-*` (`ADR-084`): Meals coral, School and Study lilac, Work denim, Skincare peony, Walk olive, Workout rose, Reading mint, Church butter, Chores cocoa, Errands sky, Self-care orchid, Family & friends tangerine, Money sage, General stone. They match the Finances chart pastels and are for fills only, never text.

### 3.4 Warm Dark Mode (Shipped — Phase D)
Warm dark variants for all 4 themes (never pure `#000000`) live under `[data-mode="dark"]`. Always build with CSS custom properties (`var(--c-*)`), never hardcoded light hexes.

| Token | Blush & Espresso | Pistachio Cream | Honeybee Amber | Sakura Blossom |
|---|---|---|---|---|
| `--c-canvas` | `#1B1416` | `#141A13` | `#1B1510` | `#1C1318` |
| `--c-rail` | `#23191C` | `#192017` | `#211A14` | `#22181D` |
| `--c-card` | `#2A1F22` | `#212B1F` | `#2B221A` | `#2C1F26` |
| `--c-card-pure` | `#32262A` | `#293526` | `#342A21` | `#35272F` |
| `--c-soft` | `#3B2D31` | `#324030` | `#40342A` | `#40303A` |
| `--c-primary` | `#F0A8B4` | `#A4CF85` | `#F2AA5A` | `#F294AF` |
| `--c-primary-btn` | `#9E525F` | `#55773E` | `#A35814` | `#AC4763` |
| `--c-primary-ink` | `#F0A8B4` | `#A4CF85` | `#F2AA5A` | `#F294AF` |
| `--c-primary-soft` | `#452A31` | `#2B3D25` | `#48321C` | `#4A2735` |
| `--c-secondary` | `#93C7AD` | `#E89578` | `#98B0EB` | `#8BC49E` |
| `--c-secondary-ink` | `#93C7AD` | `#E89578` | `#98B0EB` | `#8BC49E` |
| `--c-secondary-soft` | `#21382F` | `#43291F` | `#242E4B` | `#223829` |
| `--c-tertiary` | `#F8ECEC` | `#EFF6E9` | `#FAF0E4` | `#FAEDF3` |
| `--c-muted` | `#CBB3B6` | `#B5C6AA` | `#CDBAA5` | `#CFB5C1` |
| `--c-alert` | `#F58C90` | `#F18C7F` | `#F48B7C` | `#F78C98` |

- **Status tints:** use `--c-secondary-soft` / `--color-success` (on pace), `--c-warning-soft` / `--color-warning` (getting tight), `--c-alert-soft` / `--color-danger` (over). `--c-warning-soft` is `#FCEFD9` light and `#3A2A14` dark.
- **Legacy Tailwind tints:** in dark mode, `bg-emerald|green-50/100`, `bg-amber|yellow-50/100` and `bg-rose|red-50/100` (with any `/opacity`) map to those soft tokens, and `text-emerald|amber|rose-600…900` map to the matching ink, so light chips such as "On pace" stay readable. Prefer the tokens in new code.
- **Focus ring:** `2px` outline, offset `2px`; `--c-primary-btn` in light mode, the brighter `--c-primary` in dark mode.

### 3.5 Tactile Materials & Elevation (`packages/design-system/layers/materials.css`, ADR-049, ADR-082)

Clean Skeuomorphism 80/20: the shell and cards stay warm-matte; real-object realism only on hero surfaces. One top light source. Every material is a `color-mix()` of the active theme's `--c-*` tokens, so all 4 themes and Warm Dark follow.

| Token / class | Use |
|---|---|
| `--sk-elevated`, `.sk-elevated` | 1px top highlight + tight contact shadow + soft ambient shadow |
| `--sk-raised` / `--sk-pressed`, `.sk-raised` | Tactile buttons that press down 1.5px on tap |
| `--sk-well-shadow`, `.sk-well` | Recessed wells (tracks, photo wells) |
| `.sk-paper` (+ `--ruled`, `--margin`, `--stacked`) | Paper with 3.5% inline-SVG grain, 28px baseline lines, red margin, stacked edge |
| `.sk-receipt` (inside `.sk-receipt-wrap`) | Receipt with torn zigzag bottom (the wrapper carries the shadow because masks clip it) |
| `.sk-sticky`, `.sk-cork`, `.sk-shelf` | Sticky note, corkboard, wooden ledge |
| `--sk-clay-base`, `--sk-light`, `--sk-leaf` | Clay icon mixing base, highlight and leaf tone (brighter base in dark) |
| `.sk-card`, `--sk-card-shadow` | Every card: soft and raised (ADR-050) |
| `.sk-press`, `--sk-card-lift` | Tappable tiles: lift on hover, press on tap |
| `.sk-btn`, `--sk-btn-shadow` / `--sk-btn-pressed` | Filled buttons with a 2px thickness that press down |
| `.sk-enamel` | Glossy enamel for fills, active steps and status pills |
| `.sk-enamel-fill` | Enamel progress fill in a `.sk-well` track; set `--fill` from 0 to 1 |
| `.sk-enamel-badge`, `.sk-medallion`, `.sk-folio-rail`, `.sk-btn-porcelain` | The same rules as `.at-badge`, `.at-medallion`, `.at-folio` and `.sk-raised`, named for the Svelte app (ADR-090) |
| `.sk-tab-active` | Raised porcelain pill behind the picked tab or space |
| `.sk-wallet-card` | Stitched leather card; set `--leather` to tint it |
| `.sk-lined-paper` | Ruled page with a margin line; text sits on the 28px lines |
| `.sk-key` (+ `--lg`, `--block`, `--pill`), `.sk-btn--danger` | Keycap size and label, paired with `.sk-btn` or `.sk-btn-porcelain` |
| `MoodSticker` + `public/moods/*.webp` | Her bunny sticker per check-in mood; decorative unless `label` is passed (ADR-060) |
| `.sk-spine` (+ `--empty`, `.sk-spine-plate`, `.sk-spine-label`) | Cloth book spine; set `--spine` to tint it; paper label for the name (ADR-058) |
| `.sk-lined`, `.sk-washi` | Ruled lines on a textarea that scroll with the text; washi tape strip |
| `.sk-vinyl`, `.sk-vinyl-sheen`, `.sk-sleeve`, `--sk-vinyl*`, `--sk-metal*` | Record, fixed sheen, cardboard sleeve, tonearm metal (`components/ui/Vinyl.tsx`) |
| `.sk-polaroid`, `.sk-photo-well`, `.sk-stamp` (inside `.sk-stamp-wrap`) | Polaroid cardstock, recessed photo, perforated stamp (wrapper carries the shadow) |
| `--phase-*` (+ `-bg`, `-ink`) | Cycle phase hue, tint and text for Menstrual / Follicular / Ovulatory / Luteal, with Warm Dark values (ADR-057) |

Classes live in `@layer components`, so Tailwind utilities can still override them.

---

## 4. Typography: Fraunces, Poppins and Patrick Hand

- **Titles (`.font-display`, ADR-063):** **Fraunces**, self-hosted, for page and card titles in every space.
- **Everything else:** **Poppins**, self-hosted. `400` and `500` for body copy and inputs, `600` and `700` for labels, tabs and buttons. No `800`.
- **Numbers:** Poppins has no aligned digits and no ₱ sign. `Chestlist Figures` (`packages/design-system/layers/fonts.css`, a digits and ₱ subset of Plus Jakarta Sans, OFL) comes first in the font stack and covers only those characters. Put `.tabular` on every `₱` amount, percentage, timer and streak so columns line up.
- **Handwriting (`.font-hand`, ADR-049):** **Patrick Hand** 400, self-hosted via `@fontsource/patrick-hand` (latin subset). Only for diary prose and notes the user wrote. Never for titles, labels, buttons, numbers or navigation.
- **No filler kickers:** no uppercase date kickers ("2026-12-17 · DAILY OVERVIEW") and no subtitles that list a page's features. Dates read as "Friday, December 18".
- **Scale:** `12px` (`kicker/badge/subtext`), `13.5px` (`body`), `15px` (`card-title`), `20px` (`section-title`), `24–28px` (`page-h1 / KPI`), `30–34px` (`hero-peso`).
- **Minimum size:** no text below `12px`. The one exception is the mobile dock labels at `11px` with tight tracking, so "Keepsakes" fits a `360px` phone. Where a word can't fit a narrow cell (the Sunday "Reset" tag in the week strip on phones), show a dot and keep the word for screen readers.

---

## 5. Spacing, Radius & Elevation

- **Spacing Base:** `4px` (`4, 8, 12, 16, 20, 24, 32, 48px`). Main workspace max width `1240px` beside the vertical sidebar.
- **Stitch Radius Tokens:**
  - Shell container: `28px`
  - Cards & Modals: `22px`
  - Nested inner cards & recessed rows: `14px`
  - Buttons and inputs: `12px`
  - Circular icon medallions, progress bars, pills & mobile dock: `9999px`
- **Elevation Discipline:** Matte layering (`--c-canvas` → `--c-card` → `--c-card-pure`) with `1px solid var(--c-border)` and whisper-soft warm shadows (`0 2px 10px -4px var(--c-shadow)`). Never use harsh black drop shadows or colored neon glows.

---

## 6. Navigation Architecture (`ADR-025`, extended by `ADR-064`)

The sidebar lists **8 spaces**. There is no Mobile "More" drawer and no Global Quick Capture (`Cmd+K`):

### Desktop (`>= 1024px`) — Collapsible Left Vertical Sidebar + Horizontal Sub-Tabs
- **Left Vertical Sidebar (`236px` expanded / `72px` collapsed):**
  - Top: `Crest` + `Chestlist` wordmark in Fraunces + collapse toggle. The rail is stitched linen (`.at-folio`) with a raised pill for the open space.
  - **8 Vertical Spaces** (with smooth gliding spring pill indicator):
    1. **`Overview`** — Unified Home (7-day interactive Week Strip, Sunday Reset modal, Energy & Cycle check-in + Daily Guidance, Top Priorities with inline add, Habit Tree 1-tap bloom, Money Pulse hover chart + Alkansya deposit & 3-track pulse).
    2. **`Planner`** → Horizontal Sub-Tabs: `Today` *(Unlocked Checklist + 5-State Companion + Hydration + compact optional Focus Timer in Phase D)* · `Calendar` *(Weekly/Monthly + toggleable Finance due dates + Phase D `.ics` timetable import)* · `Habits` *(Monthly interactive grid + 5-Stage Growing Habit Tree + Daily Forest + W/M/Y)* · `Goals` *(6 Areas of Life Compass + Word of the Year + Monthly/Yearly Goals)* · `Meals` *(weekly meals + grocery list)*.
    3. **`Energy & Cycle`** → Horizontal Sub-Tabs: `Dashboard` *(Sleep + Huawei Health screenshot OCR / MacroDroid / Cloud REST API + Energy Arc Scrubber + opt-in 4-phase Cycle strip)* · `Mood & Patterns` *(10 Moods & Weather with one-way Diary pre-fill + 14–60 day AI Patterns)*.
    4. **`Finances`** → Horizontal Sub-Tabs: `Budget` *(Weekly PHP centavos budget, Sunday 23:59 Manila cutoff, 80%/100% category alerts, Ledger + Record Expense)* · `Savings` *(Alkansya jars)* · `Debt & Wallet` *(Combined Obligations + Manual Wallets, `last4` max)*.
    5. **`Keepsakes`** → Horizontal Sub-Tabs: `Diary 🔒` *(Server PIN-locked AES-256-GCM Journal + spinning vinyl visual tag, zero background audio)* · `Bookshelf` *(Unlocked Phase E 3D Monthly Photo Bookshelf + calendar frames, up to 5 EXIF-stripped WebP photos/day)* · `Achievements`.
    6. **`Library`** — Books, pages per day, quotes and a yearly goal.
    7. **`Learning`** — Courses, modules and study time, as cards or a table.
    8. **`Bucket list`** — Things to do someday; done items become polaroids.
  - Bottom Footer: **Quick add** keycap, **Discrete Mode** eye toggle (`₱••••` & neutral `"Rest Day · Gentle"` cycle copy on Overview), Theme picker (4 themes), Notification Bell, and Profile/Settings menu.

### Tablet (`768px–1023px`) & Mobile (`< 768px`)
- **Tablet:** Auto-collapsed icon sidebar (`72px`) + horizontal sub-tabs.
- **Mobile (`< 768px`):** Compact top header (Space title + Discrete eye + Bell/Profile), horizontally scrollable sub-tabs, and the **Stitch Floating 5-Icon Capsule Dock** pinned cleanly at the bottom (`Overview`, `Planner`, `Energy`, `Finances`, `Keepsakes`; `11px` labels, §4) — **zero "More" drawer needed**. `Library`, `Learning` and `Bucket list` have no dock entry yet (`ADR-064`).

---

## 7. Stitch Component Kit (`shadcn/ui` + `Animate UI` + `motion` v12)

- **Primitive & Motion Stack (`ADR-025`):**
  - **`shadcn/ui`** (Radix UI accessible primitives: Dialog, Tabs, Select, Switch, Tooltip, Popover) styled strictly with Chestlist's `--c-*` Stitch tokens.
  - **`Animate UI`** (`animate-ui.com`, open-source copy-paste animated React primitives & Lucide icons powered by our existing `motion` `^12.23.24` dependency — smooth gliding active tab/sidebar pills, tactile checkboxes, animated number counters, subtle spring popovers).
- **Atelier parts (`ADR-082`, `packages/design-system/layers/atelier.css`):**
  - `SpacePage`, `SpaceHeader`: a space's clay medallion, title and tabs.
  - `ClayMedallion`, `CategoryMedallion`: a clay icon on a ceramic disc, tinted by theme or by category.
  - `EnamelBadge`: status with an icon. `EnamelStamp`: ticks a habit or task, with a spring press.
  - `DateBlock`: tear-off desk calendar date. `Crest`: the brand medal.
  - `.at-gauge`: recessed pace gauge with a brass pin for today. `.at-tumbler`: water. `.at-battery`: energy, each cell filled by `--fill` so the picture equals the level.
  - `.at-card`, `.at-rule`, `.at-note`: card padding, a hairline under a heading, a stitched note.
  - The stacked account cards in Debt & Wallet keep their own look.
- **Workspace parts (`ADR-079`, `packages/design-system/layers/workspace-v4.css`):**
  - `.chest-panel-lead`: the one leading panel on a page. Never two.
  - `SpaceHeader`: space title and its tabs. `.chest-section-title`: every section heading.
  - `WeekStrip`: picks a day, with dots for open tasks.
  - `StitchSegmented`: switches how one section is shown.
  - `.chest-ledger`: table rows grouped by day. `.chest-meter`: thin share or progress bar. `.chest-icon-action`: quiet row button.
  - `ConfirmDialog`: asks once before a delete, and names what is deleted.
  - `FormDialog`, `FormDialogActions`, `ErrorNote` (`ADR-080`): one add or edit form, its buttons, and what went wrong.
  - `--color-on-danger`: text on a filled red button, in light and dark.
- **Empty lists (`ADR-077`):** Use `EmptyState`, with one button at most. Never leave a page or list blank.
- **Category icons (`ADR-076`):** `CategoryIcon` draws a category's saved emoji as a clay icon. Never print the emoji itself in the interface.
- **Stitch Circular Icon Medallions (`32–44px`):** Solid circular icon badges in 4 semantic tones (`Primary`, `Secondary`, `Tertiary`, `Alert`) anchoring card headers and key callouts.
- **4 Stitch Button Variants:**
  - `Primary`: `--c-primary-btn` keycap, `--c-on-primary` label (max 1 per card). It sinks `2px` when pressed.
  - `Secondary`: `--c-secondary` fill, white Bold text (putting money into savings only, ADR-087).
  - `Inverted`: `--c-tertiary` dark espresso/pine fill, white Bold text (high-emphasis dark utility actions like `"Apply"` or `"Settle"`).
  - `Outlined`: transparent/`--c-card-pure` fill with `1.5px solid var(--c-border-strong)`, `--c-tertiary` Bold text.
- **Stitch 3-Track Thin Progress Bars:** `6px` rounded pill tracks (`--c-soft` track, animated `--c-primary` / `--c-secondary` / `--c-alert` fill) with numeric labels beside every bar.
- **Recessed Inline Inputs:** `--c-soft` / `--c-card-pure` rounded (`12px`) inputs with `1.5px` border and `:focus-visible` `2px` `--c-primary-btn` outline.
- **Compact Optional Focus Timer (`Planner → Today` — Phase D):** Small horizontal card (`Start` / `Pause` / `Reset` + `25:00` tabular readout) tucked neatly below Hydration inside `Planner → Today` — never crowding `Overview`.
- **Tactile kit (`apps/web/src/components/ui/`, ADR-049):**
  - `TactilePaper`, `TactileReceipt`, `TactileSticky`, `TactilePushpin`, `TactileShelf`.
  - `TactileCheckButton`: raised square or round check that presses down, fills with `--c-secondary` and draws its check mark; `aria-pressed` + a label naming the task.
  - `AnimatedBarChart`: bars grow with a stagger, dashed **avg** line slides in, optional target band; the selected bar shows its category segments and the others stay muted; each bar is a button named for screen readers ("Monday: ₱120"); optional legend with totals.
  - `HalfGauge`: half-circle gauge with engraved ticks; arc draws in and the pointer sweeps to the value (steps, goals).
  - `SegmentRing`: ring split per habit with rounded segments that draw in one after another, icons on each segment, score in the middle; a 0% habit shows only its track.
  - Dev-only gallery: `apps/web/ui-kit.html` (`?theme=…&mode=dark`), not part of the production build.
- **Growing Habit Tree, Daily Companion & Alkansya Jars:** Original minimalist vector illustrations styled cleanly with active Stitch theme variables (`--c-primary`, `--c-secondary`, `--c-tertiary`).

---

## 8. Icons, Motion & Accessibility

- **Icons:** two families (ADR-049, ADR-082).
  - **Clay icons** (`ClayIcon`, 30 hand-drawn SVGs): soft rounded matte shapes, one top highlight, one contact shadow, tinted from the theme (`primary`, `secondary`, `water`, `butter`, `rose`, `leaf`). Used for categories, list tiles, habits, empty states. Replaces emoji in the UI, since emoji look different on every phone.
  - **Line icons** (`lucide-react`, `1.75px` stroke) stay for small controls: back, close, search, edit, menu.
  - No bank logos or copyrighted characters.
- **Motion:** presets in `apps/web/src/lib/motion.ts` (`springSoft`, `springPop`, `easeSoft`, `stagger`, `drawIn`); CSS easings `--ease-soft`, `--ease-bounce`. Bars grow, rings and gauges draw in, check marks draw. `<MotionConfig reducedMotion="user">` wraps the app and the CSS `prefers-reduced-motion` rule stops transitions, so everything is still when the phone asks for less motion.
- **Accessibility (WCAG 2.1 AA Mandatory):**
  - `>= 4.5:1` text contrast across all **4 themes** and their Warm Dark variants, including status chips (§3.4).
  - Full keyboard navigation (`Tab`, `Escape`, `ArrowLeft`/`ArrowRight` on sub-tabs and Energy selector).
  - Minimum `44×44px` for every control on touch screens (`pointer: coarse`, `ADR-074`), with `16px` field text. Mouse screens keep compact sizes. Opt out only with `data-dense`, for grids that cannot fit.
  - Native `<dialog>` / Radix Dialog focus trapping, `aria-label` on all icon buttons, `role="status"` live toasts, and text + icon pairing (never color-only meaning).
