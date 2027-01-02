import { expect, type Page, test } from '@playwright/test';
import {
  getArchivedGeneratedProjects,
  getFeaturedGeneratedProjects,
} from '../helpers/profile-data';

const featuredGeneratedProjects = getFeaturedGeneratedProjects();
const expectedFeaturedProjectCount = featuredGeneratedProjects.length;
const expectedArchivedProjectCount = getArchivedGeneratedProjects().length;
const expectedFeaturedDecisions = featuredGeneratedProjects.flatMap(
  (project) => project.decisions ?? []
);
const expectedFeaturedEvidenceUrls = expectedFeaturedDecisions
  .map((decision) => decision.evidenceUrl)
  .filter((url): url is string => Boolean(url));

interface ContrastSample {
  readonly selector: string;
  readonly ratio: number;
  readonly foreground: string;
  readonly background: string;
}

async function measureContrast(
  page: Page,
  selectors: readonly string[]
): Promise<ContrastSample[]> {
  return page.evaluate((targetSelectors) => {
    interface Rgba {
      r: number;
      g: number;
      b: number;
      a: number;
    }

    function parseRgba(color: string): Rgba | null {
      const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
      if (!match) return null;
      return {
        r: Number(match[1]),
        g: Number(match[2]),
        b: Number(match[3]),
        a: match[4] === undefined ? 1 : Number(match[4]),
      };
    }

    function composite(fg: Rgba, bg: Rgba): Rgba {
      const alpha = fg.a;
      return {
        r: Math.round(fg.r * alpha + bg.r * (1 - alpha)),
        g: Math.round(fg.g * alpha + bg.g * (1 - alpha)),
        b: Math.round(fg.b * alpha + bg.b * (1 - alpha)),
        a: 1,
      };
    }

    function relativeLuminance(color: Rgba): number {
      const toLinear = (channel: number) => {
        const normalized = channel / 255;
        return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
      };
      return 0.2126 * toLinear(color.r) + 0.7152 * toLinear(color.g) + 0.0722 * toLinear(color.b);
    }

    function contrastRatio(c1: Rgba, c2: Rgba): number {
      const l1 = relativeLuminance(c1);
      const l2 = relativeLuminance(c2);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    }

    function resolveEffectiveBackground(el: Element): Rgba {
      const layers: Rgba[] = [];
      let current: Element | null = el;
      while (current) {
        const parsed = parseRgba(window.getComputedStyle(current).backgroundColor);
        if (parsed && parsed.a > 0) {
          layers.unshift(parsed);
          if (parsed.a >= 1) break;
        }
        current = current.parentElement;
      }

      let resolved: Rgba = { r: 255, g: 255, b: 255, a: 1 };
      for (const layer of layers) {
        resolved = composite(layer, resolved);
      }
      return resolved;
    }

    const samples: Array<{
      selector: string;
      ratio: number;
      foreground: string;
      background: string;
    }> = [];

    for (const selector of targetSelectors) {
      const el = document.querySelector(selector);
      if (!el) continue;
      const style = window.getComputedStyle(el);
      const fgRaw = parseRgba(style.color);
      if (!fgRaw) continue;
      const bg = resolveEffectiveBackground(el);
      const fg = composite(fgRaw, bg);
      samples.push({
        selector,
        ratio: Number(contrastRatio(fg, bg).toFixed(2)),
        foreground: `rgb(${fg.r}, ${fg.g}, ${fg.b})`,
        background: `rgb(${bg.r}, ${bg.g}, ${bg.b})`,
      });
    }

    return samples;
  }, selectors);
}

async function hydrateAllDeferredSections(page: Page): Promise<void> {
  const chapterButtons = page.locator('.screen-chapter-btn');
  const deferredSections = [
    { index: 1, selector: 'app-about' },
    { index: 2, selector: 'app-experience' },
    { index: 3, selector: 'app-projects' },
    { index: 4, selector: 'app-skills' },
    { index: 5, selector: 'app-education' },
    { index: 6, selector: 'app-certifications' },
    { index: 7, selector: 'app-contact' },
  ] as const;

  for (const { index, selector } of deferredSections) {
    await chapterButtons.nth(index).click();
    await expect(page.locator(selector)).toBeAttached();
  }
}

test.describe('Print Media & PDF Output Regression Tests', () => {
  for (const theme of ['noir', 'sepia'] as const) {
    test(`should render readable hero contrast and hide modals and screen controls in print media (${theme} + cinema)`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.addInitScript((selectedTheme) => {
        window.localStorage.setItem('portfolio_view_mode', 'cinema');
        window.localStorage.setItem('portfolio_theme', selectedTheme);
      }, theme);

      await page.goto('/');
      await page.waitForSelector('.cinema-screen-header');

      const container = page.locator('.film-container');
      await expect(container).toHaveAttribute('data-view-mode', 'cinema');
      await expect(container).toHaveAttribute('data-theme', theme);

      // Verify cinema-stage stylesheet link is scoped to screen media
      const cinemaLinkMedia = await page
        .locator('link[data-cinema-stage]')
        .first()
        .getAttribute('media');
      expect(cinemaLinkMedia).toMatch(/\bscreen\b/);

      // Hydrate all deferred sections so every section copy-link and skill headliner is in the DOM
      await hydrateAllDeferredSections(page);

      // Navigate back to Projects (reel 4, index 3) and open the architecture diagram dialog
      await page.locator('.screen-chapter-btn').nth(3).click();
      await expect(page.locator('app-projects')).toBeVisible();

      const inspectBtn = page.locator('[data-testid="inspect-diagram-btn"]');
      await inspectBtn.click();

      const dialog = page.locator('dialog.art-deco-modal[data-testid="diagram-lightbox"]');
      await expect(dialog).toBeVisible();
      await expect(dialog).toHaveAttribute('open', '');

      // Emulate print media while the modal dialog is open
      await page.emulateMedia({ media: 'print' });

      // 1. Hero containers must have light/transparent background with no dark gradient
      const heroBackgrounds = await page.evaluate(() => {
        const heroSection = document.querySelector('app-hero .hero-section');
        const heroContent = document.querySelector('app-hero .hero-content');
        return {
          sectionBg: heroSection ? window.getComputedStyle(heroSection).backgroundColor : null,
          sectionBgImage: heroSection ? window.getComputedStyle(heroSection).backgroundImage : null,
          contentBg: heroContent ? window.getComputedStyle(heroContent).backgroundColor : null,
          contentBgImage: heroContent ? window.getComputedStyle(heroContent).backgroundImage : null,
        };
      });

      const lightOrTransparent = /^(rgb\(255,\s*255,\s*255\)|rgba\(0,\s*0,\s*0,\s*0\))$/;
      expect(heroBackgrounds.sectionBg).toMatch(lightOrTransparent);
      expect(heroBackgrounds.sectionBgImage).toBe('none');
      expect(heroBackgrounds.contentBg).toMatch(lightOrTransparent);
      expect(heroBackgrounds.contentBgImage).toBe('none');

      // 2. Hero typography must achieve >= 4.5:1 contrast on the light print paper
      const heroContrast = await measureContrast(page, [
        'app-hero .hero-title',
        'app-hero .hero-subtitle',
        'app-hero .hero-value-proposition',
        'app-hero .hero-location',
      ]);
      expect(heroContrast.length).toBe(4);
      for (const sample of heroContrast) {
        expect(
          sample.ratio,
          `Expected ${sample.selector} to have >= 4.5:1 contrast in ${theme} print (fg=${sample.foreground}, bg=${sample.background})`
        ).toBeGreaterThanOrEqual(4.5);
      }

      // 3. Dark Noir/Sepia accents must print with light background and readable dark ink
      const accentContrast = await measureContrast(page, ['.skill-marquee.headliner .skill-name']);
      expect(accentContrast.length).toBe(1);
      expect(accentContrast[0].background).toBe('rgb(255, 255, 255)');
      expect(accentContrast[0].ratio).toBeGreaterThanOrEqual(4.5);

      // 4. Open modal dialog must be completely hidden in print media
      await expect(dialog).not.toBeVisible();
      const modalDisplay = await page.evaluate(() => {
        const host = document.querySelector('app-modal-dialog');
        const dlg = document.querySelector('dialog.art-deco-modal[data-testid="diagram-lightbox"]');
        return {
          hostDisplay: host ? window.getComputedStyle(host).display : null,
          dialogDisplay: dlg ? window.getComputedStyle(dlg).display : null,
        };
      });
      expect(modalDisplay.hostDisplay).toBe('none');
      expect(modalDisplay.dialogDisplay).toBe('none');

      // 5. All 7 section copy-link controls, scroll indicators, cinema scroll cues, and hero actions must compute to display: none
      const hiddenControls = await page.evaluate(() => {
        const copyLinks = Array.from(document.querySelectorAll('app-section-copy-link'));
        const scrollIndicators = Array.from(document.querySelectorAll('.scroll-indicator'));
        const cinemaScrollCues = Array.from(document.querySelectorAll('.cinema-scroll-cue'));
        const heroActions = Array.from(document.querySelectorAll('.hero-actions'));

        return {
          copyLinkCount: copyLinks.length,
          copyLinkDisplays: copyLinks.map((el) => window.getComputedStyle(el).display),
          scrollIndicatorCount: scrollIndicators.length,
          scrollIndicatorDisplays: scrollIndicators.map(
            (el) => window.getComputedStyle(el).display
          ),
          cinemaScrollCueCount: cinemaScrollCues.length,
          cinemaScrollCueDisplays: cinemaScrollCues.map(
            (el) => window.getComputedStyle(el).display
          ),
          heroActionsCount: heroActions.length,
          heroActionsDisplays: heroActions.map((el) => window.getComputedStyle(el).display),
        };
      });

      expect(hiddenControls.copyLinkCount).toBeGreaterThanOrEqual(7);
      expect(hiddenControls.copyLinkDisplays.every((d) => d === 'none')).toBe(true);
      expect(hiddenControls.scrollIndicatorCount).toBeGreaterThan(0);
      expect(hiddenControls.scrollIndicatorDisplays.every((d) => d === 'none')).toBe(true);
      expect(hiddenControls.cinemaScrollCueCount).toBeGreaterThan(0);
      expect(hiddenControls.cinemaScrollCueDisplays.every((d) => d === 'none')).toBe(true);
      expect(hiddenControls.heroActionsCount).toBe(1);
      expect(hiddenControls.heroActionsDisplays).toEqual(['none']);

      // 6. All featured ADRs expand in print across both noir and sepia themes and ADR chrome stays hidden
      await expect(
        page.locator('[data-testid="project-adr-panel"] [data-testid="adr-body"]')
      ).toHaveCount(expectedFeaturedDecisions.length);

      const adrChromeHidden = await page.evaluate(() => {
        const selectors = [
          '.adr-tablist',
          '.adr-counter',
          '.adr-layer-badge',
          '.adr-evidence-link',
        ];
        const visible: Array<{ selector: string; display: string }> = [];
        for (const selector of selectors) {
          for (const el of Array.from(document.querySelectorAll(selector))) {
            const display = window.getComputedStyle(el).display;
            if (display !== 'none') {
              visible.push({ selector, display });
            }
          }
        }
        return visible;
      });
      expect(adrChromeHidden).toEqual([]);

      // 7. Restoring screen media preserves screen Cinema stage and open modal
      await page.emulateMedia({ media: 'screen' });
      await expect(page.locator('.cinema-screen-header')).toBeVisible();
      await expect(dialog).toBeVisible();
    });
  }

  for (const mode of ['standard', 'cinema'] as const) {
    test(`should hydrate all 7 deferred sections, render all 6 projects, hide audited controls on beforeprint without scrolling, and restore on afterprint (${mode})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.addInitScript((selectedMode) => {
        window.localStorage.setItem('portfolio_view_mode', selectedMode);
        window.localStorage.setItem('portfolio_theme', 'sepia');
      }, mode);

      await page.goto('/');
      await expect(page.locator('app-hero')).toBeVisible();

      // Emulate print media and dispatch beforeprint without scrolling
      await page.emulateMedia({ media: 'print' });
      await page.evaluate(() => {
        window.dispatchEvent(new Event('beforeprint'));
      });

      // 1. All 7 deferred sections and footer hydrate and 0 .section-placeholder nodes remain
      const deferredSelectors = [
        'app-about',
        'app-experience',
        'app-projects',
        'app-skills',
        'app-education',
        'app-certifications',
        'app-contact',
        'app-footer',
      ] as const;

      for (const selector of deferredSelectors) {
        await expect(page.locator(selector)).toBeAttached({ timeout: 10_000 });
      }
      await expect(page.locator('.section-placeholder')).toHaveCount(0);

      // 2. Projects renders all featured projects + archived Systems Foundations Vault productions
      expect(expectedFeaturedProjectCount).toBeGreaterThanOrEqual(3);
      expect(expectedArchivedProjectCount).toBeGreaterThanOrEqual(3);
      await expect(page.locator('[data-testid="project-card"]')).toHaveCount(
        expectedFeaturedProjectCount
      );
      await expect(page.locator('app-project-archive-grid')).toBeAttached();
      await expect(page.locator('[data-testid="archive-project-card"]')).toHaveCount(
        expectedArchivedProjectCount
      );

      // 3. None of the audited interactive controls are visible in @media print
      const auditedHiddenSelectors = [
        '.reel-tablist',
        '.adr-tablist',
        '.adr-counter',
        '.adr-layer-badge',
        '.adr-evidence-link',
        '.project-links',
        '.project-skill-btn',
        '.contact-topic-chips',
        '.contact-inquiry-banner',
        '.contact-recruiter-bar',
        '.contact-actions-bar',
        '.footer-actions',
        '.disclosure-toggle',
        '.tag-deco--toggle',
        '.tag-arrow',
        '.hero-proof-arrow',
        '.manifesto-pillar-link',
        '.about-collaboration-cta',
        '.chip-arrow',
        '.blueprint-footer',
        '.bp-hint',
        '.summary-chevron',
      ] as const;

      const visibleInteractiveControls = await page.evaluate((selectors) => {
        const visible: Array<{ selector: string; display: string }> = [];
        for (const selector of selectors) {
          for (const el of Array.from(document.querySelectorAll(selector))) {
            const style = window.getComputedStyle(el);
            if (style.display !== 'none') {
              visible.push({ selector, display: style.display });
            }
          }
        }
        return visible;
      }, auditedHiddenSelectors);

      expect(visibleInteractiveControls).toEqual([]);

      // 4. All 3 featured project diagrams render active blueprint pins with dark #111111 borders and legible pin numbers
      const blueprintPinAudit = await page.evaluate(() => {
        const activeLayers = Array.from(
          document.querySelectorAll('app-project-blueprint .bp-layer.is-active')
        );
        const activePins = activeLayers.map((layer) => {
          const circle = layer.querySelector('.bp-pin-circle');
          const text = layer.querySelector('.bp-pin-text');
          return {
            fill: circle ? window.getComputedStyle(circle).fill : null,
            stroke: circle ? window.getComputedStyle(circle).stroke : null,
            textFill: text ? window.getComputedStyle(text).fill : null,
            label: text?.textContent?.trim() ?? null,
          };
        });
        const inactivePins = Array.from(
          document.querySelectorAll('app-project-blueprint .bp-layer:not(.is-active)')
        ).map((layer) => {
          const circle = layer.querySelector('.bp-pin-circle');
          const text = layer.querySelector('.bp-pin-text');
          return {
            fill: circle ? window.getComputedStyle(circle).fill : null,
            textFill: text ? window.getComputedStyle(text).fill : null,
          };
        });
        return { activePins, inactivePins };
      });

      expect(blueprintPinAudit.activePins).toHaveLength(3);
      for (const pin of blueprintPinAudit.activePins) {
        expect(pin.fill).toBe('rgb(255, 255, 255)');
        expect(pin.stroke).toBe('rgb(17, 17, 17)');
        expect(pin.textFill).toBe('rgb(17, 17, 17)');
        expect(pin.label).toBeTruthy();
      }
      expect(blueprintPinAudit.inactivePins.length).toBeGreaterThanOrEqual(6);
      for (const pin of blueprintPinAudit.inactivePins) {
        expect(pin.fill).toBe('rgb(17, 17, 17)');
        expect(pin.textFill).toBe('rgb(255, 255, 255)');
      }

      // 5. Production Credits expands automatically in print with visible credit rows
      const footerCredits = page.locator(
        '[data-testid="footer"] [data-testid="production-credits"]'
      );
      await expect(footerCredits).toHaveAttribute('open', '');
      await expect(
        page.locator('[data-testid="footer"] [data-testid="production-credits-panel"]')
      ).toBeVisible();

      // 6. Contact prints canonical LinkedIn and GitHub URLs in plain text
      const printContactLinks = page.locator('[data-testid="contact-print-links"]');
      await expect(printContactLinks).toBeVisible();
      await expect(printContactLinks).toContainText('https://linkedin.com/in/grodriguez1992');
      await expect(printContactLinks).toContainText('https://github.com/Gaspar1992');

      // 7. All 9 ADRs across the 3 featured projects expand without tabpanel ARIA bindings and print plain-text evidence URLs
      const printedAdrBodies = page.locator(
        '[data-testid="project-adr-panel"] [data-testid="adr-body"]'
      );
      expect(expectedFeaturedDecisions.length).toBeGreaterThanOrEqual(9);
      await expect(printedAdrBodies).toHaveCount(expectedFeaturedDecisions.length);

      const adrAudit = await page.evaluate(() => {
        const bodies = Array.from(
          document.querySelectorAll('[data-testid="project-adr-panel"] [data-testid="adr-body"]')
        );
        return bodies.map((body) => ({
          title: body.querySelector('[data-testid="adr-title"]')?.textContent?.trim() ?? '',
          role: body.getAttribute('role'),
          ariaLabelledby: body.getAttribute('aria-labelledby'),
        }));
      });
      expect(adrAudit.map((entry) => entry.title)).toEqual(
        expectedFeaturedDecisions.map((decision) => `${decision.code} · ${decision.title}`)
      );
      for (const entry of adrAudit) {
        expect(entry.role).toBeNull();
        expect(entry.ariaLabelledby).toBeNull();
      }

      const printEvidenceUrls = page.locator(
        '[data-testid="project-adr-panel"] [data-testid="adr-evidence-print-url"]'
      );
      expect(expectedFeaturedEvidenceUrls.length).toBeGreaterThan(0);
      await expect(printEvidenceUrls).toHaveCount(expectedFeaturedEvidenceUrls.length);
      for (let i = 0; i < expectedFeaturedEvidenceUrls.length; i++) {
        await expect(printEvidenceUrls.nth(i)).toBeVisible();
        await expect(printEvidenceUrls.nth(i)).toHaveText(expectedFeaturedEvidenceUrls[i]);
      }

      // 8. Static technology tags remain visible in Projects
      const staticProjectTagsCount = await page
        .locator('[data-testid="project-static-tag"]')
        .count();
      expect(staticProjectTagsCount).toBeGreaterThan(0);

      // 9. After emitting afterprint and returning to screen media, Projects restores single tabpanel, single ADR + visible tablist,
      // collapsed archive, Production Credits restores collapsed state, and Contact/ADR hide .print-only links
      await page.evaluate(() => {
        window.dispatchEvent(new Event('afterprint'));
      });
      await page.emulateMedia({ media: 'screen' });

      await expect(page.locator('[role="tabpanel"][data-testid="project-card"]')).toHaveCount(1);
      await expect(printedAdrBodies).toHaveCount(1);
      await expect(
        page.locator('[data-testid="project-adr-panel"] [data-testid="adr-tablist"]')
      ).toBeVisible();
      const screenPrintEvidenceCount = await printEvidenceUrls.count();
      for (let i = 0; i < screenPrintEvidenceCount; i++) {
        await expect(printEvidenceUrls.nth(i)).not.toBeVisible();
      }
      await expect(page.locator('app-project-archive-grid')).toHaveCount(0);
      await expect(footerCredits).not.toHaveAttribute('open', '');
      await expect(printContactLinks).not.toBeVisible();
    });

    test(`should produce a complete multi-page cold page.pdf() after idle hydration without scrolling (${mode})`, async ({
      page,
    }) => {
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.addInitScript((selectedMode) => {
        window.localStorage.setItem('portfolio_view_mode', selectedMode);
        window.localStorage.setItem('portfolio_theme', 'sepia');
      }, mode);

      await page.goto('/');
      await expect(page.locator('app-hero')).toBeVisible();

      // Wait only for idle hydration readiness — do NOT scroll or dispatch beforeprint
      const deferredSelectors = [
        'app-about',
        'app-experience',
        'app-projects',
        'app-skills',
        'app-education',
        'app-certifications',
        'app-contact',
        'app-footer',
      ] as const;

      for (const selector of deferredSelectors) {
        await expect(page.locator(selector)).toBeAttached({ timeout: 10_000 });
      }
      await expect(page.locator('.section-placeholder')).toHaveCount(0);
      await expect(page.locator('[data-testid="project-card"]')).toHaveCount(1);

      // Allow browser idle callbacks (including nested archive grid @defer on idle) to settle
      await page.evaluate(
        () =>
          new Promise<void>((resolve) => {
            const idleWindow = window as Window & {
              requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => void;
            };
            if (typeof idleWindow.requestIdleCallback === 'function') {
              idleWindow.requestIdleCallback(() => resolve(), { timeout: 2000 });
            } else {
              window.setTimeout(resolve, 250);
            }
          })
      );

      // Screen defaults remain intact before printing
      const footerCredits = page.locator(
        '[data-testid="footer"] [data-testid="production-credits"]'
      );
      await expect(page.locator('[role="tabpanel"][data-testid="project-card"]')).toHaveCount(1);
      await expect(page.locator('[data-testid="projects-archive-toggle"]')).toHaveAttribute(
        'aria-expanded',
        'false'
      );
      await expect(page.locator('app-project-archive-grid')).toHaveCount(0);
      await expect(footerCredits).not.toHaveAttribute('open', '');

      // Real cold-load PDF generation without scrolling
      const pdfBuffer = await page.pdf({ format: 'A4', printBackground: true });
      const pdfText = pdfBuffer.toString('latin1');
      const pageCount = (pdfText.match(/\/Type\s*\/Page\b/g) ?? []).length;

      expect(pageCount).toBeGreaterThanOrEqual(6);
      expect(pdfBuffer.byteLength).toBeGreaterThan(200_000);

      // Synchronous 0ms verification inside beforeprint and afterprint (zero async waits)
      const syncAudit = await page.evaluate(() => {
        window.dispatchEvent(new Event('beforeprint'));
        const before = {
          placeholders: document.querySelectorAll('.section-placeholder').length,
          featuredCards: document.querySelectorAll('[data-testid="project-card"]').length,
          archiveGrids: document.querySelectorAll('app-project-archive-grid').length,
          archiveCards: document.querySelectorAll('[data-testid="archive-project-card"]').length,
          footerAttached: Boolean(document.querySelector('app-footer')),
          creditsOpen: Boolean(
            document
              .querySelector('[data-testid="footer"] [data-testid="production-credits"]')
              ?.hasAttribute('open')
          ),
        };

        window.dispatchEvent(new Event('afterprint'));
        const after = {
          tabpanelCards: document.querySelectorAll('[role="tabpanel"][data-testid="project-card"]')
            .length,
          archiveGrids: document.querySelectorAll('app-project-archive-grid').length,
          creditsOpen: Boolean(
            document
              .querySelector('[data-testid="footer"] [data-testid="production-credits"]')
              ?.hasAttribute('open')
          ),
        };

        return { before, after };
      });

      expect(syncAudit.before).toEqual({
        placeholders: 0,
        featuredCards: expectedFeaturedProjectCount,
        archiveGrids: 1,
        archiveCards: expectedArchivedProjectCount,
        footerAttached: true,
        creditsOpen: true,
      });

      expect(syncAudit.after).toEqual({
        tabpanelCards: 1,
        archiveGrids: 0,
        creditsOpen: false,
      });
    });
  }
});
