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
2. **Data Sync**: Export LinkedIn data to `scripts/linkedin-export/` and run `pnpm run import:linkedin` to update `src/assets/data/profile.synced.json` (curated overrides live in `src/assets/data/profile.editorial.json`).
3. **Deploy**: Push to `main` or trigger the workflow manually from the Actions tab.

Live URL: `https://gaspar1992.github.io/portfolio/`

## Automatic LinkedIn Sync (Pluggable Providers & Fallback)

A monthly GitHub Actions workflow (`.github/workflows/sync-linkedin.yml`) runs on the 1st of every month at `06:00 UTC` (or manually via `workflow_dispatch`) to sync public profile changes into `src/assets/data/profile.synced.json` and open a Pull Request for review:

1. **Default provider (`apify`)**: Add the repository secret `APIFY_TOKEN` in **Settings → Secrets and variables → Actions**, and optionally set `APIFY_ACTOR_ID` (defaults to `dev_fusion~linkedin-profile-scraper`) and `LINKEDIN_PROFILE_URL`.
2. **Alternative API provider (`http-json`)**: Set repository variable `LINKEDIN_SYNC_PROVIDER=http-json` and `LINKEDIN_PROVIDER_URL` (plus optional `LINKEDIN_PROVIDER_TOKEN` secret, `LINKEDIN_PROVIDER_METHOD`, and `LINKEDIN_PROVIDER_AUTH_HEADER`). `APIFY_TOKEN` is not required.
3. **CI fallback dispatch (`linkedin-export` / `json-payload`)**: Trigger **Sync LinkedIn Profile** via `workflow_dispatch`, choose `provider=linkedin-export` or `provider=json-payload`, and pass your official LinkedIn export map or profile JSON in `payload_json`.
4. You can also run locally:
   - `APIFY_TOKEN=apify_api_xxx pnpm run sync:linkedin`
   - `LINKEDIN_SYNC_PROVIDER=http-json LINKEDIN_PROVIDER_URL=https://... pnpm run sync:linkedin`
   - `LINKEDIN_SYNC_PROVIDER=linkedin-export LINKEDIN_EXPORT_DIR=scripts/linkedin-export pnpm run sync:linkedin`
