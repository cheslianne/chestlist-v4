# DESIGN.md: Chestlist Boutique Tactile Atelier

Portable visual specification for Chestlist (`chestlist-v4`). The detailed spec is in `docs/DESIGN_SYSTEM.md` and `docs/UX_FLOWS.md`; the decision is `ADR-082`.

## 1. Direction

Cute, warm and formal. 80% is clear structure: tables, grids and lists on porcelain cards. 20% is physical craft, used only where it means something. One light shines from the top, so every raised part has a bright top rim, a darker bottom lip and a warm shadow.

- **Boutique stationery:** porcelain cards (`.sk-card`), keycap buttons (`.sk-btn`), porcelain buttons (`.sk-raised`) and carved wells (`.sk-well`) for tabs, inputs and tracks.
- **Clay and enamel:** glossy fills (`.sk-enamel`), `ClayMedallion` icons, `EnamelStamp` ticks, `EnamelBadge` statuses.
- **Leather folio:** the stitched linen sidebar (`.at-folio`), the ceramic and brass `Crest`, the tear-off `DateBlock`, receipts, bookshelf, polaroids and vinyl.
- **Never:** neon or purple gradients, glass blobs, sparkle emoji in headings or buttons, pure `#000000`, all-caps eyebrows, middle dots between facts, a card inside a card, or ring-binder pages.

## 2. Color

Themes apply through `[data-theme]` on `<html>`, and Warm Dark adds `[data-mode="dark"]`. The default is `blush-espresso`. Values live in `packages/design-system/layers/themes.css`.

### Light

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

### Warm Dark

| Token | Blush & Espresso | Pistachio Cream | Honeybee Amber | Sakura Blossom |
|---|---|---|---|---|
| `--c-canvas` | `#1B1416` | `#141A13` | `#1B1510` | `#1C1318` |
| `--c-rail` | `#21181B` | `#192017` | `#211A14` | `#22181D` |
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

### Category medallions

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

Components use `var(--c-*)` and `var(--cat-*)` only. Accent text uses the `-ink` tokens. Every text color keeps at least `4.5:1` on the surface it sits on.

## 3. Typography

- **Fraunces** (`.font-display`): page and card titles.
- **Poppins:** `400` and `500` for body, `600` and `700` for labels and buttons.
- **Chestlist Figures:** Poppins has no aligned digits and no ₱ sign, so digits and ₱ come from a small self-hosted subset of Plus Jakarta Sans (OFL). Put `.tabular` on every amount, percentage, timer and streak.
- **Patrick Hand** (`.font-hand`): diary text and notes the user wrote. Never for labels, titles, buttons or numbers.

## 4. Spacing and radii

- `4px` grid, workspace width `1240px`.
- Shell `28px`, cards and dialogs `22px`, rows and tiles `14px`, buttons and inputs `12px`, medallions and tracks round.

## 5. Navigation and parts

- **8 spaces** (`ADR-064`): Overview, Planner, Energy & Cycle, Finances, Keepsakes, Library, Learning, Bucket list.
- **Laptop:** folio sidebar with clay medallions and a raised active pill. Quick add sits at its foot.
- **Phone:** compact header with the space switcher, and the floating five-icon dock (`ADR-073`). No "More" drawer.
- **Icons:** `ClayIcon` and `ClayMedallion` for spaces, categories and card headers. Lucide at `1.75px` for small controls only. Chesty stays on Overview and in Diary moods.
- **Wallet:** the stacked account cards keep their look.
- **Discrete Mode** (`ADR-023`) still hides amounts and cycle labels.

## 6. Motion and access

- Keycaps sink `2px`, stamps pop, pills glide in their wells, tappable cards lift `2px`, the record spins only while a song plays, and themes change with a view transition.
- `prefers-reduced-motion` stops all of it.
- Controls are at least `44×44px` on touch screens, focus is always visible, and WCAG 2.1 AA applies in all 8 palettes.
