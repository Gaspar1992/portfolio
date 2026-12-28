import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import {
  filterBaselineAxeViolations,
  filterBaselineContrastFailures,
} from '../helpers/a11y-baseline';
import {
  A11Y_STATES,
  type AxeViolationNodeDiagnostic,
  applyA11yState,
  evaluateIncompleteContrast,
  formatAxeViolationDiagnostics,
  formatContrastFailureDiagnostics,
  normalizeSelector,
  WCAG_22_TAGS,
} from '../helpers/a11y-state-matrix';

/**
 * E2E Accessibility Tests
 * Enforces WCAG 2.2 Level A & AA conformance via axe-core, computed contrast
 * checks, skip-link focus/activation checks, and full keyboard traversal across
 * Cinema, Classic, Sepia, Noir, desktop, and mobile states.
 */

test.describe('Accessibility E2E Tests', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('app-hero');
  });

  test('should have proper heading hierarchy', async ({ page }) => {
    // Check that h1 exists (only one per page)
    const h1Count = await page.locator('h1').count();
    expect(h1Count).toBeGreaterThanOrEqual(1);
    expect(h1Count).toBeLessThanOrEqual(2); // Allow for h1 in hero

    // Check that section titles use h2
    const h2Elements = page.locator('section h2');
    await expect(h2Elements.first()).toBeVisible();

    // Verify no heading level is skipped
    const headings = await page.locator('h1, h2, h3, h4, h5, h6').all();
    let previousLevel = 0;

    for (const heading of headings) {
      const tagName = await heading.evaluate((el) => el.tagName.toLowerCase());
      const currentLevel = parseInt(tagName.replace('h', ''), 10);

      // Headings should not skip levels (h1 -> h3 is bad)
      expect(currentLevel).toBeLessThanOrEqual(previousLevel + 1);
      previousLevel = currentLevel;
    }
  });

  test('should have ARIA landmarks', async ({ page }) => {
    // Check for main landmark
    const main = page.locator('main, [role="main"]');
    await expect(main).toHaveCount(1);

    // Check for hero presentation section
    const hero = page.locator('[data-testid="hero-section"]');
    await expect(hero).toBeVisible();

    // Check for navigation
    const navigation = page.locator('nav[aria-label="Main navigation"]');
    await expect(navigation).toBeVisible();

    // Footer is visible in Classic Mode (in Cinema Mode, #the-end slide replaces it)
    const toggle = page.locator('.view-mode-toggle');
    if (await toggle.isVisible().catch(() => false)) {
      const pressed = await toggle.getAttribute('aria-pressed');
      if (pressed === 'true') {
        await toggle.click();
      }
    }
    const footer = page.locator('[data-testid="footer"]');
    await expect(footer).toBeVisible();
  });

  test('should have alt text for images', async ({ page }) => {
    const images = await page.locator('img').all();

    for (const img of images) {
      const hasAlt = await img.evaluate((el) => {
        const alt = el.getAttribute('alt');
        // Alt can be empty for decorative images, but must exist
        return alt !== null;
      });
      expect(hasAlt).toBe(true);
    }
  });

  test('should have proper aria-labels on interactive elements', async ({ page }) => {
    // Check buttons have accessible names
    const buttons = await page.locator('button, a.btn-deco, a[role="button"]').all();

    for (const button of buttons) {
      const accessibleName = await button.evaluate((el) => {
        return el.getAttribute('aria-label') || el.textContent || el.getAttribute('title');
      });
      expect(accessibleName).toBeTruthy();
    }
  });

  test('should have proper list markup', async ({ page }) => {
    // Check that navigation uses proper list structure using data-testid
    const navLists = page.locator('nav ul, nav ol, [role="navigation"] ul');
    await expect(navLists.first()).toBeVisible();

    // Navigate to skills section to ensure it's loaded
    await page.goto('/#skills');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);

    // Check that skills use native ul/li elements
    const skillsList = page.locator('[data-testid="skills-list"]');
    await expect(skillsList).toBeVisible();

    // Navigate to contact section to ensure it's loaded
    await page.goto('/#contact');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);

    // Check that contact methods use native ul/li elements
    const contactList = page.locator('[data-testid="contact-methods"]');
    await expect(contactList).toBeVisible();

    // Check that list items are direct children of lists
    const listItems = page.locator('ul > li, ol > li');
    const count = await listItems.count();
    expect(count).toBeGreaterThan(0);
  });

  test('should have visible focus indicators', async ({ page }) => {
    // Tab to a link
    await page.keyboard.press('Tab');

    const focusedElement = page.locator(':focus');
    await expect(focusedElement).toBeVisible();

    // Check focus outline is visible (not 0 or none)
    const outline = await focusedElement.evaluate((el) => window.getComputedStyle(el).outline);

    // Focus outline should not be "0px none" or similar
    expect(outline).not.toMatch(/^0px\s+none/);
    expect(outline).not.toBe('none');
  });
});

test.describe('WCAG 2.2 Multi-State Accessibility Gates', () => {
  for (const state of A11Y_STATES) {
    test(`axe-core WCAG 2.2 A/AA and computed contrast gate [${state.name}]`, async ({ page }) => {
      await applyA11yState(page, state);

      const results = await new AxeBuilder({ page }).withTags([...WCAG_22_TAGS]).analyze();

      const violationDiagnostics: AxeViolationNodeDiagnostic[] = results.violations.flatMap(
        (violation) =>
          violation.nodes.map((node) => {
            const rawSelector = node.target.map((part) => String(part)).join(' ');
            return {
              ruleId: violation.id,
              impact: violation.impact ?? 'unknown',
              wcagTags: violation.tags.filter((tag) => tag.startsWith('wcag')),
              selector: rawSelector,
              normalizedSelector: normalizeSelector(rawSelector),
              failureSummary: (node.failureSummary ?? violation.help).replace(/\s+/g, ' ').trim(),
            };
          })
      );

      const unexpectedViolations = filterBaselineAxeViolations(state.name, violationDiagnostics);
      expect(
        unexpectedViolations,
        formatAxeViolationDiagnostics(state.name, unexpectedViolations)
      ).toEqual([]);

      // WCAG 2.2 SC 1.4.3: verify axe-core color-contrast violations and evaluate
      // computed foreground/background contrast for `incomplete` pseudo-element nodes.
      const contrastRuleViolations = violationDiagnostics.filter(
        (v) => v.ruleId === 'color-contrast'
      );
      expect(
        contrastRuleViolations,
        formatAxeViolationDiagnostics(state.name, contrastRuleViolations)
      ).toEqual([]);

      const incompleteContrastSelectors = (
        results.incomplete.find((rule) => rule.id === 'color-contrast')?.nodes ?? []
      )
        .map((node) => String(node.target[0] ?? ''))
        .filter((selector) => selector.length > 0);

      const computedContrastFailures = await evaluateIncompleteContrast(
        page,
        incompleteContrastSelectors
      );
      const unexpectedContrastFailures = filterBaselineContrastFailures(
        state.name,
        computedContrastFailures
      );

      expect(
        unexpectedContrastFailures,
        formatContrastFailureDiagnostics(state.name, unexpectedContrastFailures)
      ).toEqual([]);
    });
  }

  test('axe-core WCAG 2.2 expanded Experience toggles have zero label-content-name-mismatch violations', async ({
    page,
  }) => {
    const classicSepiaState = A11Y_STATES.find((s) => s.name === 'classic-sepia-desktop');
    expect(classicSepiaState).toBeDefined();
    if (!classicSepiaState) return;

    await applyA11yState(page, classicSepiaState);

    const experienceSection = page.locator('#experience');
    await experienceSection.scrollIntoViewIfNeeded();
    await expect(experienceSection).toBeVisible();

    const toggles = experienceSection.locator('[data-testid="experience-skills-toggle"]');
    await expect(toggles.first()).toBeVisible();
    const toggleCount = await toggles.count();
    expect(toggleCount).toBeGreaterThan(0);

    for (let i = 0; i < toggleCount; i++) {
      const toggle = toggles.nth(i);
      await toggle.scrollIntoViewIfNeeded();
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await expect(toggle).toHaveText('SHOW LESS');
    }

    const results = await new AxeBuilder({ page })
      .include('#experience')
      .withTags([...WCAG_22_TAGS])
      .analyze();

    const labelMismatchDiagnostics: AxeViolationNodeDiagnostic[] = results.violations
      .filter((violation) => violation.id === 'label-content-name-mismatch')
      .flatMap((violation) =>
        violation.nodes.map((node) => {
          const rawSelector = node.target.map((part) => String(part)).join(' ');
          return {
            ruleId: violation.id,
            impact: violation.impact ?? 'unknown',
            wcagTags: violation.tags.filter((tag) => tag.startsWith('wcag')),
            selector: rawSelector,
            normalizedSelector: normalizeSelector(rawSelector),
            failureSummary: (node.failureSummary ?? violation.help).replace(/\s+/g, ' ').trim(),
          };
        })
      );

    expect(
      labelMismatchDiagnostics,
      formatAxeViolationDiagnostics(classicSepiaState.name, labelMismatchDiagnostics)
    ).toEqual([]);
  });

  for (const state of A11Y_STATES.filter(
    (s) => s.name === 'cinema-sepia-desktop' || s.name === 'classic-sepia-desktop'
  )) {
    test(`skip link becomes visible on Tab focus and transfers focus to <main> [${state.name}]`, async ({
      page,
    }) => {
      await applyA11yState(page, state);

      const skipLink = page.locator('a.skip-link');
      await expect(skipLink).toHaveCount(1);

      // Focus the skip link via keyboard Tab
      await page.keyboard.press('Tab');
      await expect(skipLink).toBeFocused();

      // Wait for CSS transform transition to place the skip link inside visible viewport bounds
      await expect
        .poll(
          async () => {
            const metrics = await skipLink.evaluate((el) => {
              const rect = el.getBoundingClientRect();
              const inViewport =
                rect.width > 0 &&
                rect.height > 0 &&
                rect.top >= 0 &&
                rect.left >= 0 &&
                rect.bottom <= window.innerHeight &&
                rect.right <= window.innerWidth;
              return {
                inViewport,
                top: Math.round(rect.top),
                left: Math.round(rect.left),
                bottom: Math.round(rect.bottom),
                right: Math.round(rect.right),
                width: Math.round(rect.width),
                height: Math.round(rect.height),
                vw: window.innerWidth,
                vh: window.innerHeight,
              };
            });
            return metrics.inViewport ? 'in-viewport' : JSON.stringify(metrics);
          },
          {
            message: `[WCAG 2.2 SC 2.4.1] Skip link (a.skip-link) must be inside visible viewport on Tab focus in state "${state.name}"`,
            timeout: 5000,
          }
        )
        .toBe('in-viewport');

      // Activate skip link and verify focus moves to <main> landmark
      await page.keyboard.press('Enter');
      const activeTarget = await page.evaluate(() => {
        const el = document.activeElement;
        return {
          tagName: el?.tagName.toLowerCase() ?? null,
          id: el?.id ?? null,
          role: el?.getAttribute('role') ?? null,
        };
      });

      expect(
        activeTarget.tagName === 'main' || activeTarget.role === 'main',
        `[WCAG 2.2 SC 2.4.1] Activating a.skip-link in state "${state.name}" moved focus to <${activeTarget.tagName}#${activeTarget.id}> instead of <main>`
      ).toBe(true);
    });

    test(`full keyboard Tab traversal keeps every focused stop inside viewport with no focus traps [${state.name}]`, async ({
      page,
    }) => {
      await applyA11yState(page, state);

      // Disable smooth scrolling and CSS transitions so bounding rects reflect settled focus position
      await page.addStyleTag({
        content:
          'html, body, * { scroll-behavior: auto !important; transition-duration: 0s !important; }',
      });

      const visitedKeys = new Set<string>();
      const offscreenStops: string[] = [];
      let previousKey: string | null = null;
      let focusTrapDiagnostic: string | null = null;
      const safetyLimit = 200;

      for (let step = 1; step <= safetyLimit; step++) {
        await page.keyboard.press('Tab');

        const stop = await page.evaluate(() => {
          const el = document.activeElement;
          if (!el || el === document.body || el === document.documentElement) {
            return null;
          }

          const rect = el.getBoundingClientRect();
          const tag = el.tagName.toLowerCase();
          const idPart = el.id ? `#${el.id}` : '';
          const classPart =
            typeof el.className === 'string' && el.className.trim().length > 0
              ? `.${el.className.trim().split(/\s+/).join('.')}`
              : '';
          const hrefPart = el.getAttribute('href') ? `[href="${el.getAttribute('href')}"]` : '';
          const labelPart = el.getAttribute('aria-label')
            ? `[aria-label="${el.getAttribute('aria-label')}"]`
            : '';
          const selector = `${tag}${idPart}${classPart}${hrefPart}${labelPart}`;
          const uniqueKey = `${selector}::${(el.textContent ?? '').trim().slice(0, 30)}`;

          const inViewport =
            rect.width > 0 &&
            rect.height > 0 &&
            rect.bottom > 0 &&
            rect.top < window.innerHeight &&
            rect.right > 0 &&
            rect.left < window.innerWidth;

          return {
            selector,
            uniqueKey,
            inViewport,
            rect: {
              top: Math.round(rect.top),
              bottom: Math.round(rect.bottom),
              left: Math.round(rect.left),
              right: Math.round(rect.right),
              width: Math.round(rect.width),
              height: Math.round(rect.height),
            },
            viewport: {
              width: window.innerWidth,
              height: window.innerHeight,
            },
          };
        });

        // Focus exited document to browser chrome — traversal complete
        if (!stop) {
          break;
        }

        // Consecutive identical focus target indicates a keyboard focus trap (WCAG 2.2 SC 2.1.2 / 2.4.3)
        if (stop.uniqueKey === previousKey) {
          focusTrapDiagnostic = `[WCAG 2.2 SC 2.4.3] Keyboard focus trap detected at Tab step ${step} in state "${state.name}" on selector="${stop.selector}"`;
          break;
        }
        previousKey = stop.uniqueKey;

        // Cycled back to an already-visited element — full traversal complete
        if (visitedKeys.has(stop.uniqueKey)) {
          break;
        }
        visitedKeys.add(stop.uniqueKey);

        if (!stop.inViewport) {
          offscreenStops.push(
            `  - [WCAG 2.2 SC 2.4.3] Tab step ${step} selector="${stop.selector}" rect=(top:${stop.rect.top}, bottom:${stop.rect.bottom}, left:${stop.rect.left}, right:${stop.rect.right}, ${stop.rect.width}x${stop.rect.height}) outside viewport ${stop.viewport.width}x${stop.viewport.height}`
          );
        }
      }

      expect(focusTrapDiagnostic).toBeNull();
      expect(visitedKeys.size).toBeGreaterThan(0);
      expect(
        visitedKeys.size,
        `[WCAG 2.2 SC 2.4.3] Tab traversal exceeded safety limit (${safetyLimit}) without cycling in state "${state.name}"`
      ).toBeLessThan(safetyLimit);
      expect(
        offscreenStops,
        `Off-screen keyboard Tab stops detected in state "${state.name}":\n${offscreenStops.join('\n')}`
      ).toEqual([]);
    });
  }

  test('WCAG 2.2 SC 2.1.4: single-character shortcuts opt-out toggle suppresses keys, persists across reload, and remains reachable on narrow viewports', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForSelector('app-hero');

    const toggleBtn = page.locator('button.keyboard-toggle');
    await expect(toggleBtn).toBeVisible();

    const screenHint = page.locator('.screen-hint');
    await expect(screenHint).toContainText('KEYS 1-9 • ?');

    // Open shortcuts panel via floating toggle button
    await toggleBtn.click();
    const panel = page.locator('#keyboard-panel');
    await expect(panel).toBeVisible();

    const switchBtn = panel.locator('button.shortcuts-switch');
    await expect(switchBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(switchBtn).toContainText('ON');

    // Run axe-core WCAG 2.2 A/AA check on open dialog (enabled state)
    const enabledAxe = await new AxeBuilder({ page })
      .include('#keyboard-panel')
      .withTags([...WCAG_22_TAGS])
      .analyze();
    expect(enabledAxe.violations).toEqual([]);

    // Disable single-character shortcuts
    await switchBtn.click();
    await expect(switchBtn).toHaveAttribute('aria-pressed', 'false');
    await expect(switchBtn).toContainText('OFF');
    await expect(screenHint).toContainText('SHORTCUTS OFF');
    await expect(screenHint).not.toContainText('KEYS 1-9');
    await expect(screenHint).not.toContainText('?');

    // Run axe-core WCAG 2.2 A/AA check on open dialog (disabled state)
    const disabledAxe = await new AxeBuilder({ page })
      .include('#keyboard-panel')
      .withTags([...WCAG_22_TAGS])
      .analyze();
    expect(disabledAxe.violations).toEqual([]);

    // Escape still closes the dialog and restores focus to toggleBtn
    await page.keyboard.press('Escape');
    await expect(panel).not.toBeVisible();
    await expect(toggleBtn).toBeFocused();

    // Verify ?, 1-9, c, t, p no longer trigger actions
    const container = page.locator('.film-container');
    await expect(container).toHaveAttribute('data-view-mode', 'cinema');
    await expect(container).toHaveAttribute('data-theme', 'sepia');
    await expect(container).toHaveAttribute('data-effects-paused', 'false');

    for (const key of ['?', '2', '3', 'c', 't', 'p']) {
      await page.keyboard.press(key);
    }

    await expect(panel).not.toBeVisible();
    await expect(container).toHaveAttribute('data-view-mode', 'cinema');
    await expect(container).toHaveAttribute('data-theme', 'sepia');
    await expect(container).toHaveAttribute('data-effects-paused', 'false');
    await expect(page.locator('.screen-indicator')).toContainText('REEL 01');

    // Non-printable End / ArrowUp / Home still navigate sections
    await page.keyboard.press('End');
    await expect(page.locator('.screen-indicator')).toContainText('REEL 09');
    await page.keyboard.press('ArrowUp');
    await expect(page.locator('.screen-indicator')).toContainText('REEL 08');
    await page.keyboard.press('Home');
    await expect(page.locator('.screen-indicator')).toContainText('REEL 01');

    // Reload preserves disabled preference in localStorage, header hint, and dialog switch
    await page.reload();
    await page.waitForSelector('app-hero');
    await expect(page.locator('button.keyboard-toggle')).toBeVisible();
    await expect(page.locator('.screen-hint')).toContainText('SHORTCUTS OFF');

    await page.keyboard.press('t');
    await expect(page.locator('.film-container')).toHaveAttribute('data-theme', 'sepia');

    // Narrow mobile viewport (<= 768px) hides the floating toggle so it never overlaps mobile CTAs
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileToggle = page.locator('button.keyboard-toggle');
    await expect(mobileToggle).toBeHidden();
  });

  test('cinema finale slide #the-end drops inert when active and allows keyboard focus and activation of .btn-rewind', async ({
    page,
  }) => {
    const desktopCinemaState = A11Y_STATES.find((s) => s.name === 'cinema-sepia-desktop');
    expect(desktopCinemaState).toBeDefined();
    if (!desktopCinemaState) return;

    await applyA11yState(page, {
      ...desktopCinemaState,
      viewport: { width: 1440, height: 900 },
    });

    const theEndSlide = page.locator('#the-end');
    const rewindBtn = page.locator('#the-end .btn-rewind');
    const indicator = page.locator('.screen-indicator');

    await expect(theEndSlide).toHaveCount(1);
    await expect(theEndSlide).toHaveAttribute('inert', '');

    // Scroll to the bottom of the cinema viewport so #the-end becomes active via IntersectionObserver
    await page.locator('.cinema-screen-viewport').evaluate((el) => {
      el.scrollTo({ top: el.scrollHeight, behavior: 'instant' });
    });

    await expect(theEndSlide).not.toHaveAttribute('inert', '');
    await expect(indicator).toContainText('THE END');
    await expect(rewindBtn).toBeVisible();

    // Verify .btn-rewind accepts keyboard focus and activation
    await rewindBtn.focus();
    await expect(rewindBtn).toBeFocused();

    await page.keyboard.press('Enter');

    await expect(theEndSlide).toHaveAttribute('inert', '');
    await expect(indicator).toContainText('REEL 01 / 09');
    await expect(indicator).toContainText('HOME');

    // Verify keyboard ArrowDown from Contact reaches #the-end and ArrowUp returns to Contact
    await page.keyboard.press('8');
    await expect(indicator).toContainText('REEL 08 / 09');
    await expect(indicator).toContainText('CONTACT');
    await expect(theEndSlide).toHaveAttribute('inert', '');

    await page.keyboard.press('ArrowDown');
    await expect(theEndSlide).not.toHaveAttribute('inert', '');
    await expect(indicator).toContainText('REEL 09 / 09');
    await expect(indicator).toContainText('THE END');

    await page.keyboard.press('ArrowUp');
    await expect(theEndSlide).toHaveAttribute('inert', '');
    await expect(indicator).toContainText('CONTACT');
  });

  for (const state of A11Y_STATES.filter(
    (s) => s.name === 'cinema-sepia-desktop' || s.name === 'cinema-noir-desktop'
  )) {
    test(`cinema reel header preserves diamond contrast and wraps cleanly at 200% text size [${state.name}]`, async ({
      page,
    }) => {
      await applyA11yState(page, state);

      const header = page.locator('.cinema-screen-header');
      await expect(header).toBeVisible();

      // WCAG 2.2 SC 1.4.11: verify inactive .chapter-diamond borders achieve >= 3:1 contrast against #14110e
      const diamondAudit = await page.evaluate(() => {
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
            return normalized <= 0.04045
              ? normalized / 12.92
              : ((normalized + 0.055) / 1.055) ** 2.4;
          };
          return (
            0.2126 * toLinear(color.r) + 0.7152 * toLinear(color.g) + 0.0722 * toLinear(color.b)
          );
        }

        function contrastRatio(c1: Rgba, c2: Rgba): number {
          const l1 = relativeLuminance(c1);
          const l2 = relativeLuminance(c2);
          return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
        }

        const headerEl = document.querySelector('.cinema-screen-header');
        const bg = headerEl ? parseRgba(window.getComputedStyle(headerEl).backgroundColor) : null;
        const inactiveDiamonds = Array.from(
          document.querySelectorAll('.screen-chapter-btn:not(.active) .chapter-diamond')
        );

        const ratios = inactiveDiamonds.map((el) => {
          const style = window.getComputedStyle(el);
          const borderRaw = parseRgba(style.borderTopColor);
          const opacity = Number.parseFloat(style.opacity || '1');
          if (!bg || !borderRaw) {
            return { ratio: 0, borderColor: style.borderTopColor, opacity };
          }
          const effectiveBorder = composite({ ...borderRaw, a: borderRaw.a * opacity }, bg);
          return {
            ratio: Number(contrastRatio(effectiveBorder, bg).toFixed(2)),
            borderColor: style.borderTopColor,
            opacity,
          };
        });

        return {
          background: bg ? `rgb(${bg.r}, ${bg.g}, ${bg.b})` : null,
          count: inactiveDiamonds.length,
          ratios,
        };
      });

      expect(diamondAudit.background).toBe('rgb(20, 17, 14)');
      expect(diamondAudit.count).toBeGreaterThanOrEqual(7);
      for (const entry of diamondAudit.ratios) {
        expect(
          entry.ratio,
          `[WCAG 2.2 SC 1.4.11] Inactive .chapter-diamond contrast ${entry.ratio}:1 is below 3:1 (border=${entry.borderColor}, opacity=${entry.opacity}, bg=${diamondAudit.background})`
        ).toBeGreaterThanOrEqual(3);
      }

      // WCAG 2.2 SC 1.4.4: verify zero overlap and zero horizontal overflow at 200% root font size
      await page.evaluate(() => {
        document.documentElement.style.fontSize = '200%';
      });

      for (const width of [state.viewport.width, 1024]) {
        await page.setViewportSize({ width, height: state.viewport.height });

        const layoutAudit = await page.evaluate(() => {
          const headerEl = document.querySelector('.cinema-screen-header') as HTMLElement | null;
          const indicator = headerEl?.querySelector('.screen-indicator') as HTMLElement | null;
          const chapters = headerEl?.querySelector('.screen-chapters') as HTMLElement | null;
          const hint = headerEl?.querySelector('.screen-hint') as HTMLElement | null;

          if (!headerEl || !indicator || !chapters || !hint) {
            return null;
          }

          const toBox = (el: HTMLElement) => {
            const r = el.getBoundingClientRect();
            return {
              left: r.left,
              right: r.right,
              top: r.top,
              bottom: r.bottom,
              width: r.width,
              height: r.height,
            };
          };

          const overlaps = (a: ReturnType<typeof toBox>, b: ReturnType<typeof toBox>): boolean => {
            const epsilon = 0.5;
            return (
              a.left < b.right - epsilon &&
              a.right > b.left + epsilon &&
              a.top < b.bottom - epsilon &&
              a.bottom > b.top + epsilon
            );
          };

          const headerBox = toBox(headerEl);
          const indicatorBox = toBox(indicator);
          const chaptersBox = toBox(chapters);
          const hintBox = toBox(hint);

          const pairs: Array<[string, ReturnType<typeof toBox>, string, ReturnType<typeof toBox>]> =
            [
              ['.screen-indicator', indicatorBox, '.screen-chapters', chaptersBox],
              ['.screen-indicator', indicatorBox, '.screen-hint', hintBox],
              ['.screen-chapters', chaptersBox, '.screen-hint', hintBox],
            ];

          const overlappingPairs = pairs
            .filter(([, a, , b]) => overlaps(a, b))
            .map(([nameA, , nameB]) => `${nameA} overlaps ${nameB}`);

          return {
            scrollWidth: headerEl.scrollWidth,
            clientWidth: headerEl.clientWidth,
            headerBox,
            indicatorBox,
            chaptersBox,
            hintBox,
            overlappingPairs,
          };
        });

        expect(layoutAudit).not.toBeNull();
        if (!layoutAudit) {
          throw new Error(`.cinema-screen-header layout audit returned null at ${width}px`);
        }
        expect(
          layoutAudit.scrollWidth,
          `[WCAG 2.2 SC 1.4.4] .cinema-screen-header overflowed horizontally at ${width}px (scrollWidth=${layoutAudit.scrollWidth}, clientWidth=${layoutAudit.clientWidth})`
        ).toBeLessThanOrEqual(layoutAudit.clientWidth);
        expect(
          layoutAudit.overlappingPairs,
          `[WCAG 2.2 SC 1.4.4] .cinema-screen-header children overlapped at ${width}px: ${layoutAudit.overlappingPairs.join(', ')}`
        ).toEqual([]);
      }
    });
  }
});

test.describe('Spanish (lang="es") WCAG 2.2 Accessibility Parity', () => {
  const collectLabelMismatchDiagnostics = (
    results: Awaited<ReturnType<AxeBuilder['analyze']>>
  ): AxeViolationNodeDiagnostic[] =>
    results.violations
      .filter((violation) => violation.id === 'label-content-name-mismatch')
      .flatMap((violation) =>
        violation.nodes.map((node) => {
          const rawSelector = node.target.map((part) => String(part)).join(' ');
          return {
            ruleId: violation.id,
            impact: violation.impact ?? 'unknown',
            wcagTags: violation.tags.filter((tag) => tag.startsWith('wcag')),
            selector: rawSelector,
            normalizedSelector: normalizeSelector(rawSelector),
            failureSummary: (node.failureSummary ?? violation.help).replace(/\s+/g, ' ').trim(),
          };
        })
      );

  test('Spanish Classic mode has zero label-content-name-mismatch on hero, about, nav, and collapsed/expanded Experience toggles', async ({
    page,
  }) => {
    const classicSepiaState = A11Y_STATES.find((s) => s.name === 'classic-sepia-desktop');
    expect(classicSepiaState).toBeDefined();
    if (!classicSepiaState) return;

    await applyA11yState(page, classicSepiaState, { locale: 'es' });

    // Hero localized accessible names
    await expect(page.locator('[data-testid="hero-proof-strip"]')).toHaveAttribute(
      'aria-label',
      'Hitos profesionales'
    );
    const scrollBtn = page.locator('[data-testid="hero-scroll-button"]');
    await expect(scrollBtn).toBeVisible();
    await expect(scrollBtn).toContainText('DESPLAZAR');
    await expect(scrollBtn).toContainText('a la sección Sobre mí');

    // Navigation toggles localized in Classic mode
    const viewToggle = page.locator('.view-mode-toggle');
    await expect(viewToggle.locator('.view-mode-label')).toHaveText('Clásico');
    await expect(viewToggle).toHaveAttribute('title', 'Cambiar a modo cine');

    const noirToggle = page.locator('.noir-toggle');
    await expect(noirToggle.locator('.view-mode-label')).toHaveText('Sepia');
    await expect(noirToggle.locator('span[lang="en"]')).toHaveText('Film Noir');

    // Hydrate About and inspect localized skill button aria-label
    const aboutSection = page.locator('#about');
    await aboutSection.scrollIntoViewIfNeeded();
    await expect(aboutSection).toBeVisible();
    const firstAboutSkill = aboutSection.locator('[data-testid="about-skill-tag"]').first();
    await expect(firstAboutSkill).toBeVisible();
    const aboutSkillAria = await firstAboutSkill.getAttribute('aria-label');
    expect(aboutSkillAria).toContain('Ver evidencia en Habilidades Técnicas');

    // Hydrate Experience and verify collapsed toggles
    const experienceSection = page.locator('#experience');
    await experienceSection.scrollIntoViewIfNeeded();
    await expect(experienceSection).toBeVisible();
    const toggles = experienceSection.locator('[data-testid="experience-skills-toggle"]');
    await expect(toggles.first()).toBeVisible();
    const toggleCount = await toggles.count();
    expect(toggleCount).toBeGreaterThan(0);

    // Run axe-core WCAG 2.2 on Hero, About, and collapsed Experience
    const collapsedResults = await new AxeBuilder({ page })
      .include('nav.main-nav')
      .include('#hero')
      .include('#about')
      .include('#experience')
      .withTags([...WCAG_22_TAGS])
      .analyze();
    const collapsedMismatches = collectLabelMismatchDiagnostics(collapsedResults);
    expect(
      collapsedMismatches,
      formatAxeViolationDiagnostics(classicSepiaState.name, collapsedMismatches)
    ).toEqual([]);

    // Expand all Experience skill toggles and re-run axe-core
    for (let i = 0; i < toggleCount; i++) {
      const toggle = toggles.nth(i);
      await toggle.scrollIntoViewIfNeeded();
      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-expanded', 'true');
      await expect(toggle).toHaveText('VER MENOS');
      const expandedAria = await toggle.getAttribute('aria-label');
      expect(expandedAria?.startsWith('Ver menos tecnologías de ')).toBe(true);
    }

    const expandedResults = await new AxeBuilder({ page })
      .include('#experience')
      .withTags([...WCAG_22_TAGS])
      .analyze();
    const expandedMismatches = collectLabelMismatchDiagnostics(expandedResults);
    expect(
      expandedMismatches,
      formatAxeViolationDiagnostics(classicSepiaState.name, expandedMismatches)
    ).toEqual([]);
  });

  test('Spanish Cinema mode localizes effects toggle, finale LinkedIn link, keyboard shortcuts modal, and header layout at 1024px', async ({
    page,
  }) => {
    const cinemaSepiaState = A11Y_STATES.find((s) => s.name === 'cinema-sepia-desktop');
    expect(cinemaSepiaState).toBeDefined();
    if (!cinemaSepiaState) return;

    await applyA11yState(page, cinemaSepiaState, { locale: 'es' });

    // Header controls localized in Spanish Cinema mode
    const effectsToggle = page.locator('.effects-toggle');
    await expect(effectsToggle).toHaveAttribute('aria-label', 'Pausar efectos ambientales');
    await effectsToggle.click();
    await expect(effectsToggle).toHaveAttribute('aria-label', 'Reanudar efectos ambientales');

    const viewToggle = page.locator('.view-mode-toggle');
    await expect(viewToggle.locator('.view-mode-label')).toHaveText('Cine');

    // Toggle Noir theme and confirm lang="en" on Noir label in Spanish
    const noirToggle = page.locator('.noir-toggle');
    await noirToggle.click();
    await expect(noirToggle.locator('.view-mode-label')).toHaveText('Noir');
    await expect(noirToggle.locator('.view-mode-label')).toHaveAttribute('lang', 'en');
    await noirToggle.click();

    // Open keyboard shortcuts modal and verify Spanish close button + zero axe violations
    await page.locator('button.keyboard-toggle').click();
    const panel = page.locator('#keyboard-panel');
    await expect(panel).toBeVisible();
    const shortcutsClose = panel.locator('button.modal-close');
    await expect(shortcutsClose).toHaveText('Cerrar ×');
    await expect(shortcutsClose).toHaveAttribute('aria-label', 'Cerrar atajos de teclado');

    const modalResults = await new AxeBuilder({ page })
      .include('#keyboard-panel')
      .withTags([...WCAG_22_TAGS])
      .analyze();
    expect(modalResults.violations).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(panel).not.toBeVisible();

    // Navigate to Cinema finale slide (#the-end) and verify localized LinkedIn link with lang="en"
    await page.locator('.screen-chapter-btn').last().click();
    const theEndLinkedIn = page.locator('[data-testid="the-end-linkedin-link"]');
    await expect(theEndLinkedIn).toBeVisible();
    await expect(theEndLinkedIn.locator('span[lang="en"]')).toHaveText('LinkedIn');
    await expect(theEndLinkedIn.locator('.sr-only')).toHaveText('(perfil)');

    // Check responsive header does not overflow horizontally at 1024px in Spanish
    await page.setViewportSize({ width: 1024, height: 800 });
    const navOverflow = await page.evaluate(() => {
      const nav = document.querySelector('nav.main-nav') as HTMLElement | null;
      return nav ? nav.scrollWidth - nav.clientWidth : 0;
    });
    expect(navOverflow).toBeLessThanOrEqual(0);
  });

  test('Spanish diagram lightbox and blueprint controls localize labels and pass axe-core', async ({
    page,
  }) => {
    const classicSepiaState = A11Y_STATES.find((s) => s.name === 'classic-sepia-desktop');
    expect(classicSepiaState).toBeDefined();
    if (!classicSepiaState) return;

    await applyA11yState(page, classicSepiaState, { locale: 'es' });

    const projectsSection = page.locator('#projects');
    await projectsSection.scrollIntoViewIfNeeded();
    await expect(projectsSection).toBeVisible();

    const blueprintSvg = projectsSection.locator('[data-testid="blueprint-svg"]').first();
    await expect(blueprintSvg).toBeVisible();
    const svgAria = await blueprintSvg.getAttribute('aria-label');
    expect(svgAria).toContain('plano interactivo de arquitectura');
    await expect(blueprintSvg.locator('.bp-hint')).toContainText(
      'SELECCIONA CUALQUIER CAPA CON CLIC O TECLAS DE FLECHA'
    );

    const expandBtn = projectsSection.locator('[data-testid="inspect-diagram-btn"]').first();
    await expect(expandBtn).toContainText('Ampliar plano');
    await expandBtn.click();

    const lightbox = page.locator('[data-testid="diagram-lightbox"]');
    await expect(lightbox).toBeVisible();
    const closeBtn = lightbox.locator('[data-testid="diagram-lightbox-close"]');
    await expect(closeBtn).toHaveText('Cerrar ×');
    await expect(closeBtn).toHaveAttribute('aria-label', 'Cerrar visor de diagrama');
    await expect(lightbox.locator('[data-testid="lightbox-discuss-btn"]')).toContainText(
      'Hablar sobre esta Arquitectura'
    );
    await expect(lightbox.locator('#diagram-lightbox-caption')).toContainText(
      'Selecciona cualquier capa de arquitectura'
    );

    const lightboxResults = await new AxeBuilder({ page })
      .include('[data-testid="diagram-lightbox"]')
      .exclude('g[data-testid="blueprint-layer"]')
      .withTags([...WCAG_22_TAGS])
      .analyze();
    const lightboxMismatches = collectLabelMismatchDiagnostics(lightboxResults);
    expect(
      lightboxMismatches,
      formatAxeViolationDiagnostics(classicSepiaState.name, lightboxMismatches)
    ).toEqual([]);
  });

  test('Spanish mobile menu localizes scrim label, fits 390px viewport, and passes axe-core', async ({
    page,
  }) => {
    const mobileState = A11Y_STATES.find((s) => s.name === 'mobile-cinema-sepia');
    expect(mobileState).toBeDefined();
    if (!mobileState) return;

    await applyA11yState(
      page,
      { ...mobileState, viewport: { width: 390, height: 844 } },
      { locale: 'es' }
    );

    await page.locator('.mobile-menu-toggle').click();
    const scrim = page.locator('[data-testid="mobile-nav-scrim"]');
    await expect(scrim).toBeVisible();
    await expect(scrim).toHaveAttribute('aria-label', 'Cerrar menú de navegación');

    const navOverflow = await page.evaluate(() => {
      const nav = document.querySelector('nav.main-nav') as HTMLElement | null;
      return nav ? nav.scrollWidth - nav.clientWidth : 0;
    });
    expect(navOverflow).toBeLessThanOrEqual(0);

    const mobileNavResults = await new AxeBuilder({ page })
      .include('nav.main-nav')
      .withTags([...WCAG_22_TAGS])
      .analyze();
    const mobileMismatches = collectLabelMismatchDiagnostics(mobileNavResults);
    expect(
      mobileMismatches,
      formatAxeViolationDiagnostics(mobileState.name, mobileMismatches)
    ).toEqual([]);
  });
});
