# Portfolio Modernization (2026)

Goal: Fix stability bugs, optimize performance and GPU-composited animations, update Angular 22.3+ & tooling, and align CI/docs to pnpm.
Branch: `feat/portfolio-modernization` | Baseline: `4e44251`

## Specs

- **S1 (Navigation & Listeners)**: Fix `KeyboardNavigationService.navigateToSection()` so Classic mode and `< 1024px` viewports do not call `scrollTo` on a `display: contents` `.cinema-screen-viewport`. Fix `scroll` listener leak (`capture: true` on `removeEventListener`), remove legacy `NgZone`, throttle scroll handler with `rAF`, clean up `setTimeout`s, and replace `KeyboardShortcutsComponent` window `keydown` listener with `host` binding.
- **S2 (Bootstrap & App Lifecycle)**: Remove sequential `await import(...)` waterfall and `@angular/compiler` check in `src/main.ts`; guard `sessionStorage` redirect with `try/catch` and same-origin check. Replace `App.ngOnInit` `loadProfile()` call with `effect()` reacting to `profile()` so `profile.json` is loaded once.
- **S3 (ARIA, Landmarks & Code Debt)**: Move `<app-navigation>` before `<main>` on the outer `.film-container` `<div>`, conditionally mount `.cinema-stage-environment` for cinema mode only, remove non-standard `role="text"`, fix Spanish `aria-label` in `ProjectsComponent`, remove duplicate `ProfileService` in `ExperienceComponent`, add `try/catch` to clipboard copy, convert repeated template calls to `computed()`, remove dead CSS (`_mixins.scss`, `.section-placeholder`, `.film-burn-edge`), and add pipe unit tests.
- **S4 (Deps, Lighthouse & E2E)**: Remove unused packages (`@angular/forms`, `@angular/router`, `@angular-helpers/core`, `prettier`, and `rxjs` if not required as peer), point `lighthouserc.js` at `staticDistDir: './dist/portfolio/browser'`, use `pnpm` across scripts and `playwright.config.ts`, and align E2E tests with Cinema/Classic modes (verifying navigation in both).
- **S5 (GPU-Composited Cinema & Film Overlays)**: Eliminate 800%x800% non-composited repaints in `_cinema-stage.scss` (`beam-dust-drift` `background-position` -> `transform: translate3d`, `beam-breath` `filter` -> `opacity`, remove 8.3Hz `beam-shutter`), remove static `filter: blur()` on radial gradients, replace `mix-blend-mode: color-dodge` + scale flicker on `.cinema-screen-viewport::before`, use `scroll-snap-type: y proximity`, consolidate static overlays into `.film-atmosphere`, remove 10Hz `.projector-flicker`, optimize `.film-grain` (`numOctaves='2'`, `inset: -4%`), replace layout-triggering `inset-*` transitions and `transition: all`, and opt into motion via `@media (prefers-reduced-motion: no-preference)`.
- **S6 (View Transitions, Motion Control, Picture & Containment)**: Wrap mode switch in `document.startViewTransition()` when supported and reduced-motion is not active. Add `effectsPaused` signal + `toggleEffects()` button in nav for Cinema mode (WCAG 2.2.2). Use responsive `<picture>` (`srcset` + `sizes`) in `AboutComponent` and exclude `profile-photo-original.jpg` from `dist/`. Add `content-visibility: auto` in standard mode and tighten `angular.json` initial bundle budget (`250kB` warn / `400kB` error).
- **S7 (Dependencies)**: Update Angular 22.3.x, `@angular-eslint`, Biome, Playwright, ESLint, Lighthouse, and compatible dev tooling after verifying peer dependencies (no incompatible TypeScript/Vitest major bumps).
- **S8 (CI & Docs)**: Clean `.github/workflows/deploy.yml` (use `build:prod`, remove dead GH Pages `_headers`/`compress-assets` steps, keep `.nojekyll`), add Chromium E2E job to `.github/workflows/tests.yml`, fix `compress-assets.mjs` `pipeline` await if kept, and align `README.md`, `E2E_TESTS.md`, and `LIGHTHOUSE_SETUP.md` to `pnpm`.

## Tasks

| ID  | Task                                                                            | Specs      | Route  | Status      | Commit    |
| --- | ------------------------------------------------------------------------------- | ---------- | ------ | ----------- | --------- |
| T1  | Fix navigation, memory leaks, bootstrap waterfall, and ARIA/code debt           | S1, S2, S3 | inline | done        | `88bf8c6` |
| T2  | Remove unused deps, fix Lighthouse CI target, and align E2E tests               | S4         | inline | done        | `e9e38a7` |
| T3  | Overhaul Cinema Stage & film overlays for 60fps GPU-composited motion           | S5         | inline | done        | `a69a97d` |
| T4  | Add View Transitions, motion pause control, responsive picture, and containment | S6         | inline | done        | `97cf59a` |
| T5  | Update Angular 22.3 and compatible dev tooling dependencies                     | S7         | inline | done        | `e3c3f10` |
| T6  | Clean GitHub Pages deploy, add E2E to CI, and align docs to pnpm                | S8         | inline | done        | `85438ff` |

## Log

- **L1**: `Hazme un estudio sobre el estado actual de este repo y que trabajos o mejoras tiene pendientes. Tenemos que acctualizarlo y mejorar si puede ser tanto la performance como la calidad de las animaciones`
- **L2**: `Los 3 bloques`
