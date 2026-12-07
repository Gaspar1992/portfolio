# Lighthouse Quality Verification Setup

This project uses Lighthouse and Lighthouse CI (`@lhci/cli`) to verify Performance, Accessibility, Best Practices, and SEO against the production build.

## Available Scripts

### Local Development

- `pnpm run lighthouse:desktop` - Run Lighthouse analysis on desktop view (`http://localhost:4200`)
- `pnpm run lighthouse:mobile` - Run Lighthouse analysis on mobile view (`http://localhost:4200`)
- `pnpm run lighthouse` - Run Lighthouse CI analysis

### Quality Assurance

- `pnpm run quality:check` - Run linting (`lint:all`) and unit tests (`test`)
- `pnpm run deploy:check` - Complete quality check (`lint:all` + `test` + `lighthouse:ci`)

### CI/CD Integration

- `pnpm run lighthouse:ci` - Build production bundle (`pnpm run build`) and run `lhci autorun` against `./dist/portfolio/browser`

## Configuration Files

### `lighthouse.config.js`

Custom Lighthouse configuration for manual testing:

- Focuses on Performance, Accessibility, Best Practices, and SEO
- Desktop-first approach
- Excludes PWA category

### `lighthouserc.js`

Lighthouse CI configuration for automated testing:

- Audits static production build via `staticDistDir: './dist/portfolio/browser'`
- 3 runs for consistency
- Quality thresholds:
  - Performance: 85+ (warning)
  - Accessibility: 90+ (error)
  - Best Practices: 90+ (warning)
  - SEO: 90+ (warning)

## Usage Examples

### Quick Quality Check

```bash
pnpm run quality:check
```

### Full Check with Lighthouse CI

```bash
pnpm run deploy:check
```

### Manual Testing

```bash
# Start the dev server
pnpm start

# In another terminal, run Lighthouse
pnpm run lighthouse:desktop
```

Open `lighthouse-report.html` in your browser to view detailed results.
