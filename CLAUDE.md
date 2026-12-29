# CLAUDE.md — Chestlist (`chestlist-v4`)

Auto-loaded instructions for AI coding agents working in `chestlist-v4`.

## Polyglot Monorepo Workspaces

- `packages/design-system`: First-class layered Modern CSS Design System (`@layer tokens, themes, materials, motion, layout, components`), 4 Light + 4 Warm Dark palettes, tactile stationery surfaces, native View Transitions, CSS Scroll-Driven Animations, and `@starting-style` popovers/dialogs (`ADR-072`).
- `packages/chestlist_dart`: Pure Dart 3 shared models, Filipino-first book ranking, watch-data merge rules, and Year-in-Numbers / Wrapped analytics math (shared between `services/dart-engine` and the planned 2027 Flutter app, `ADR-071`).
- `services/dart-engine`: Dart 3 (`shelf` + `shelf_router`) AOT service compiled via `dart compile exe`, running on internal loopback (`127.0.0.1:4001`, ~25 MB RAM) inside the single Render Docker container (`ADR-071`).
- `packages/domain` (`@chestlist/domain`): 100% pure zero-I/O TypeScript calculators, canonical types, and shared Zod API contracts (`strict: true`).
- `apps/api` (`@chestlist/api`): Node 22 Hono v4 gateway and core API (`/api/health`, `/api/health/ready`, `/api/openapi.json`, `/api/docs`, `/api/v1/*`, plus loopback proxy to `services/dart-engine`).
- `apps/web` (`@chestlist/web`): React 19 + Vite 8 + Tailwind v4 + `packages/design-system` + Motion v12 + TanStack Query + typed Hono RPC (`hc<AppType>`).

## Canonical Sources of Truth

Read the relevant docs before making non-trivial changes; never silently contradict accepted ADRs:
- **Operating Rules & Ground Rules:** `docs/AGENTS.md`
- **Design System Contract:** `DESIGN.md` and `docs/DESIGN_SYSTEM.md`
- **Product, UX & Decisions:** `docs/PRD.md`, `docs/UX_FLOWS.md`, `docs/DECISIONS.md` (`ADR-001`–`ADR-083`), `docs/ROADMAP.md`
- **Engineering, Schema & Security:** `docs/ARCHITECTURE.md`, `docs/API.md`, `docs/DATABASE.md`, `docs/SECURITY.md`, `docs/DEPLOYMENT.md`

## Non-Negotiable Architecture, Public-Repo & Deployment Guardrails

1. **Public Portfolio Repo Hygiene (`ADR-070`):** Never commit real secrets, Supabase project ref IDs, personal emails, private URLs, or personal fixtures. Keep only `main` and `dev` permanent; delete merged `feat/*` / `fix/*` branches.
2. **Protect Single-Container Render Deployment (`ADR-071`):** Keep the multi-stage `Dockerfile` and `docker/entrypoint.sh` booting both `dart-engine` (`127.0.0.1:4001`, ephemeral `X-Internal-Token`) and Node Hono (`:3000`) on one same-origin service (required for `HttpOnly` Diary unlock cookies). Keep `GET /api/health` and `GET /api/health/ready` healthy.
3. **Integer Centavos Only (`R-1`–`R-5`):** Never store or sum floating-point PHP currency. Keep pure domain math inside `packages/domain/src/` and `packages/chestlist_dart/lib/`.
4. **Strict Security & RA 10173 SPI Boundaries (`ADR-006`, `ADR-020`, `ADR-021`):** Never expose server secrets to `apps/web/`. Enable PostgreSQL RLS in the same migration as every new table. Never leak PIN-locked Diary text or moods to unlocked spaces.
5. **Locked Navigation & Tactile Design (`ADR-025`, `ADR-049`, `ADR-063`, `ADR-064`, `ADR-072`, `ADR-073`):** 8 spaces (`Overview`, `Planner`, `Energy & Cycle`, `Finances`, `Keepsakes`, `Library`, `Learning`, `Bucket list`); mobile keeps the 5-icon floating capsule dock + compact Mobile Header Space Switcher popover (`ADR-073`, zero "More" drawer, zero Global Quick Capture `Cmd+K`). 4 themes (`blush-espresso` default) in Light & Warm Dark. Fraunces titles, Poppins text, Patrick Hand for user writing, English-only copy, strict `prefers-reduced-motion` and WCAG 2.1 AA contrast.

## Required Verification Before Finishing

```bash
# Dart 3 workspace
(cd packages/chestlist_dart && dart analyze --fatal-infos && dart test)
(cd services/dart-engine && dart analyze --fatal-infos && dart test && dart compile exe bin/server.dart -o build/dart-engine)

# TypeScript monorepo (once apps/ lands)
npm run typecheck
npm run typecheck:strict
npm run lint
npm run test
npm run test:integration
npm run build
```

Update affected files under `docs/` and `docs/CHANGELOG.md` in the same PR (see `docs/AGENTS.md` §6).
