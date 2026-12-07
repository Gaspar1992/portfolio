# Portfolio

1930s Art Deco cinema-themed portfolio built as a zoneless Angular 22.3 SPA, with dual **Cinema Mode** (3D projection stage) and **Classic Mode** views.

## Development Server

```bash
pnpm start
```

Open `http://localhost:4200/`. The dev server reloads automatically on source changes.

## Building

```bash
# Development/local production build
pnpm run build

# GitHub Pages production build (--base-href /portfolio/)
pnpm run build:prod
```

## Testing & Quality

```bash
# Unit tests (Vitest)
pnpm test

# E2E tests (Playwright Chromium)
pnpm run test:e2e:ci

# Full E2E suite
pnpm run test:e2e

# Biome lint/format + HTML ESLint
pnpm run check
pnpm run lint:html
```

## Deploying to GitHub Pages

Automatic deployment runs via GitHub Actions on push to `main`:

1. **Enable GitHub Pages**: Repository Settings → Pages → Source: **GitHub Actions**.
2. **Data Sync**: Export LinkedIn data to `scripts/linkedin-export/` and run `pnpm run import:linkedin` to update `src/assets/data/profile.json`.
3. **Deploy**: Push to `main` or trigger the workflow manually from the Actions tab.

Live URL: `https://gaspar1992.github.io/portfolio/`
