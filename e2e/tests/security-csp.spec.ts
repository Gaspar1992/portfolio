import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, normalize, resolve } from 'node:path';
import { expect, test } from '@playwright/test';

/**
 * E2E Test: Production CSP & Referrer Policy Verification
 * Serves the production build (`dist/portfolio/browser`) and verifies that
 * Angular `autoCsp` and the referrer `<meta>` tag are present and enforced
 * without CSP violations or console errors.
 */

const REPO_ROOT = resolve(__dirname, '..', '..');
const DIST_DIR = join(REPO_ROOT, 'dist', 'portfolio', 'browser');

const MIME_TYPES: Record<string, string> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function detectBaseHref(indexHtmlPath: string): string {
  const html = readFileSync(indexHtmlPath, 'utf-8');
  const match = html.match(/<base\s+href="([^"]+)"/i);
  const href = match?.[1] ?? '/';
  return href.endsWith('/') ? href : `${href}/`;
}

function startStaticServer(
  rootDir: string,
  baseHref: string
): Promise<{ server: Server; url: string }> {
  return new Promise((resolvePromise, rejectPromise) => {
    const server = createServer((req, res) => {
      const requestUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
      let pathname = decodeURIComponent(requestUrl.pathname);

      if (baseHref !== '/' && pathname.startsWith(baseHref)) {
        pathname = pathname.slice(baseHref.length - 1);
      }

      if (pathname === '/' || pathname === '') {
        pathname = '/index.html';
      }

      const safePath = normalize(pathname).replace(/^(\.\.[/\\])+/, '');
      let filePath = join(rootDir, safePath);

      if (
        !filePath.startsWith(rootDir) ||
        !existsSync(filePath) ||
        statSync(filePath).isDirectory()
      ) {
        filePath = join(rootDir, 'index.html');
      }

      const ext = extname(filePath).toLowerCase();
      res.writeHead(200, {
        'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream',
      });
      res.end(readFileSync(filePath));
    });

    server.on('error', rejectPromise);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as AddressInfo;
      resolvePromise({
        server,
        url: `http://127.0.0.1:${port}${baseHref}`,
      });
    });
  });
}

interface CspViolation {
  blockedURI: string;
  effectiveDirective: string;
  violatedDirective: string;
}

test.describe('Production CSP and Referrer Policy', () => {
  let server: Server;
  let prodUrl: string;

  test.beforeAll(async () => {
    test.setTimeout(120_000);

    const indexHtmlPath = join(DIST_DIR, 'index.html');
    if (!existsSync(indexHtmlPath)) {
      execFileSync('pnpm', ['run', 'build'], {
        cwd: REPO_ROOT,
        stdio: 'pipe',
      });
    }

    const baseHref = detectBaseHref(indexHtmlPath);
    const started = await startStaticServer(DIST_DIR, baseHref);
    server = started.server;
    prodUrl = started.url;
  });

  test.afterAll(async () => {
    await new Promise<void>((resolveClose) => {
      if (server) {
        server.close(() => resolveClose());
      } else {
        resolveClose();
      }
    });
  });

  test('should enforce autoCsp and referrer meta tags with zero CSP violations', async ({
    page,
  }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    await page.addInitScript(() => {
      const violations: CspViolation[] = [];
      (window as unknown as { __cspViolations: CspViolation[] }).__cspViolations = violations;
      document.addEventListener('securitypolicyviolation', (event) => {
        violations.push({
          blockedURI: event.blockedURI,
          effectiveDirective: event.effectiveDirective,
          violatedDirective: event.violatedDirective,
        });
      });
    });

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    await page.goto(prodUrl, { waitUntil: 'networkidle' });

    const cspMeta = page.locator('meta[http-equiv="Content-Security-Policy"]');
    await expect(cspMeta).toHaveCount(1);
    const cspContent = (await cspMeta.getAttribute('content')) ?? '';

    expect(cspContent).toContain("script-src 'strict-dynamic'");
    expect(cspContent).toMatch(/'sha256-[A-Za-z0-9+/=]+'/);
    expect(cspContent).toContain("object-src 'none'");
    expect(cspContent).toContain("base-uri 'self'");

    const referrerMeta = page.locator('meta[name="referrer"]');
    await expect(referrerMeta).toHaveCount(1);
    await expect(referrerMeta).toHaveAttribute('content', 'strict-origin-when-cross-origin');

    // Verify core UI and deferred sections hydrate under CSP
    await expect(page.locator('[data-testid="hero-section"]')).toBeVisible();
    await expect(page.locator('h1')).toBeVisible();

    for (const sectionId of [
      'about',
      'experience',
      'skills',
      'projects',
      'education',
      'certifications',
      'contact',
    ]) {
      const anchor = page.locator(`#${sectionId}`);
      await anchor.evaluate((el) => el.scrollIntoView({ behavior: 'instant', block: 'start' }));
      await expect(page.locator(`[data-testid="${sectionId}-section"]`)).toBeVisible();
    }

    const violations = await page.evaluate(
      () => (window as unknown as { __cspViolations: CspViolation[] }).__cspViolations
    );
    const cspConsoleErrors = consoleErrors.filter((text) =>
      /content security policy|csp|refused to/i.test(text)
    );

    expect(violations).toEqual([]);
    expect(cspConsoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });

  test('should redirect from 404.html to the SPA without CSP errors', async ({ page }) => {
    const consoleErrors: string[] = [];
    const pageErrors: string[] = [];

    await page.addInitScript(() => {
      const violations: CspViolation[] = [];
      (window as unknown as { __cspViolations: CspViolation[] }).__cspViolations = violations;
      document.addEventListener('securitypolicyviolation', (event) => {
        violations.push({
          blockedURI: event.blockedURI,
          effectiveDirective: event.effectiveDirective,
          violatedDirective: event.violatedDirective,
        });
      });
    });

    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        consoleErrors.push(msg.text());
      }
    });
    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });

    const notFoundUrl = new URL('404.html', prodUrl).toString();
    await page.goto(notFoundUrl, { waitUntil: 'networkidle' });

    await expect(page.locator('[data-testid="hero-section"]')).toBeVisible();
    await expect(page.locator('meta[http-equiv="Content-Security-Policy"]')).toHaveCount(1);

    const violations = await page.evaluate(
      () => (window as unknown as { __cspViolations: CspViolation[] }).__cspViolations
    );
    const cspConsoleErrors = consoleErrors.filter((text) =>
      /content security policy|csp|refused to/i.test(text)
    );

    expect(violations).toEqual([]);
    expect(cspConsoleErrors).toEqual([]);
    expect(pageErrors).toEqual([]);
  });
});
