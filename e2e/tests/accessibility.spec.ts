import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import {
  filterBaselineAxeViolations,
  filterBaselineContrastFailures,
} from '../helpers/a11y-baseline';
import { expectNoSemanticAriaViolations } from '../helpers/a11y-semantic-aria';
import {
  A11Y_STATES,
  type AxeViolationNodeDiagnostic,
  applyA11yState,
  evaluateIncompleteContrast,
  evaluateInteractiveControlContrast,
  formatAxeViolationDiagnostics,
  formatContrastFailureDiagnostics,
  formatInteractiveContrastFailureDiagnostics,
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
    // Hydrate the deferred projects section so featured project card headings are verified too
    await page.goto('/#projects');
    const projectCard = page.locator('app-projects article.project-card');
    await expect(projectCard).toBeVisible();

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

    // Verify featured project card places h3 project title before h4 artifacts dossier and h4 ADR
    const cardHeadings = await projectCard.evaluate((card) =>
      Array.from(card.querySelectorAll('h1, h2, h3, h4, h5, h6')).map((el) => ({
        tag: el.tagName,
        testId: el.getAttribute('data-testid'),
        className: el.className,
      }))
    );

    const projectNameIndex = cardHeadings.findIndex((h) => h.testId === 'project-name');
    const artifactsTitleIndex = cardHeadings.findIndex((h) =>
      h.className.split(/\s+/).includes('artifacts-dossier-title')
    );
    const adrTitleIndex = cardHeadings.findIndex((h) =>
      h.className.split(/\s+/).includes('adr-title')
    );

    expect(projectNameIndex).toBe(0);
    expect(cardHeadings[projectNameIndex]?.tag).toBe('H3');
    expect(artifactsTitleIndex).toBeGreaterThan(projectNameIndex);
    expect(cardHeadings[artifactsTitleIndex]?.tag).toBe('H4');
    expect(adrTitleIndex).toBeGreaterThan(artifactsTitleIndex);
    expect(cardHeadings[adrTitleIndex]?.tag).toBe('H4');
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

  test('should not expose banner or contentinfo landmarks inside open modal dialogs', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    // Open Keyboard Shortcuts dialog and verify zero banner/contentinfo landmarks inside
    const keyboardToggle = page.locator('button.keyboard-toggle');
    await expect(keyboardToggle).toBeVisible();
    await keyboardToggle.click();

    const keyboardPanel = page.locator('#keyboard-panel');
    await expect(keyboardPanel).toBeVisible();
    await expect(keyboardPanel.getByRole('banner')).toHaveCount(0);
    await expect(keyboardPanel.getByRole('contentinfo')).toHaveCount(0);
    await expect(keyboardPanel.getByRole('heading', { level: 3 })).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(keyboardPanel).not.toBeVisible();

    // Open Playbill Dossier dialog, switch to CV Preview tab, and verify zero banner/contentinfo landmarks inside
    const heroCvBtn = page.locator('[data-testid="hero-cv-link"]');
    await expect(heroCvBtn).toBeVisible();
    await heroCvBtn.click();

    const playbillDialog = page.locator('#playbill-dossier-dialog');
    await expect(playbillDialog).toBeVisible();

    await page.locator('[data-testid="playbill-tab-cv"]').click();
    await expect(page.locator('[data-testid="playbill-panel-cv"]')).toBeVisible();

    await expect(playbillDialog.getByRole('banner')).toHaveCount(0);
    await expect(playbillDialog.getByRole('contentinfo')).toHaveCount(0);
    await expect(playbillDialog.getByRole('heading', { level: 3 })).toBeVisible();
    await expect(playbillDialog.getByRole('heading', { level: 4 })).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(playbillDialog).not.toBeVisible();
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

      await expectNoSemanticAriaViolations(page, state.name);
    });
  }

  test('evaluateIncompleteContrast skips aria-hidden decorative nodes but flags visible low-contrast regressions', async ({
    page,
  }) => {
    const classicSepiaState = A11Y_STATES.find((s) => s.name === 'classic-sepia-desktop');
    expect(classicSepiaState).toBeDefined();
    if (!classicSepiaState) return;

    await applyA11yState(page, classicSepiaState, { hydrateDeferredSections: false });

    await page.evaluate(() => {
      const host = document.createElement('div');
      host.id = 'a11y-contrast-regression-fixture';
      host.style.backgroundColor = 'rgb(245, 230, 211)';
      host.innerHTML = `
        <div aria-hidden="true">
          <span id="fixture-aria-hidden-descendant" style="color: rgb(154, 123, 45); font-size: 16px;">✦</span>
        </div>
        <span id="fixture-aria-hidden-self" aria-hidden="true" style="color: rgb(154, 123, 45); font-size: 16px;">✓</span>
        <p id="fixture-visible-normal-fail" style="color: rgb(154, 123, 45); font-size: 16px;">Low contrast body text</p>
        <p id="fixture-visible-large-pass" style="color: rgb(154, 123, 45); font-size: 24px;">Large text above 3:1</p>
        <p id="fixture-visible-large-fail" style="color: rgb(190, 170, 140); font-size: 24px;">Large text below 3:1</p>
      `;
      document.body.appendChild(host);
    });

    const failures = await evaluateIncompleteContrast(page, [
      '#fixture-aria-hidden-descendant',
      '#fixture-aria-hidden-self',
      '#fixture-visible-normal-fail',
      '#fixture-visible-large-pass',
      '#fixture-visible-large-fail',
    ]);

    expect(failures.map((f) => f.normalizedSelector)).toEqual([
      '#fixture-visible-normal-fail',
      '#fixture-visible-large-fail',
    ]);
    expect(failures[0]?.requiredRatio).toBe(4.5);
    expect(failures[1]?.requiredRatio).toBe(3.0);

    const diagnostics = formatContrastFailureDiagnostics(classicSepiaState.name, failures);
    expect(diagnostics).toContain('#fixture-visible-normal-fail');
    expect(diagnostics).toContain('#fixture-visible-large-fail');
    expect(diagnostics).not.toContain('#fixture-aria-hidden-descendant');
    expect(diagnostics).not.toContain('#fixture-aria-hidden-self');
  });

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

  test('axe-core WCAG 2.2 featured project blueprints, lightbox modal, and Spanish mode have zero label-content-name-mismatch violations', async ({
    page,
  }) => {
    const classicSepiaState = A11Y_STATES.find((s) => s.name === 'classic-sepia-desktop');
    expect(classicSepiaState).toBeDefined();
    if (!classicSepiaState) return;

    await applyA11yState(page, classicSepiaState);

    const assertNoLabelMismatch = async (selector: string, contextLabel: string) => {
      const results = await new AxeBuilder({ page })
        .include(selector)
        .withTags([...WCAG_22_TAGS])
        .analyze();

      const diagnostics: AxeViolationNodeDiagnostic[] = results.violations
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

      expect(diagnostics, formatAxeViolationDiagnostics(contextLabel, diagnostics)).toEqual([]);
    };

    const verifyProjectsInLocale = async (localeLabel: string) => {
      const projectsAnchor = page.locator('#projects');
      await projectsAnchor.scrollIntoViewIfNeeded();

      const projectsSection = page.locator('[data-testid="projects-section"]');
      await expect(projectsSection).toBeVisible();

      const tabs = projectsSection.locator('[data-testid="project-tab"]');
      await expect(tabs).toHaveCount(3);
      const tabCount = await tabs.count();

      for (let i = 0; i < tabCount; i++) {
        await tabs.nth(i).click();
        await expect(tabs.nth(i)).toHaveAttribute('aria-selected', 'true');
        await expect(projectsSection.locator('[data-testid="project-blueprint"]')).toBeVisible();
        await assertNoLabelMismatch('#projects', `${localeLabel} project tab ${i + 1}`);
      }

      // Open the expanded blueprint lightbox modal and verify zero label mismatches
      const expandBtn = projectsSection.locator('[data-testid="inspect-diagram-btn"]');
      await expandBtn.click();
      const lightbox = page.locator('[data-testid="diagram-lightbox"]');
      await expect(lightbox).toBeVisible();
      await expect(lightbox.locator('[data-testid="diagram-lightbox-blueprint"]')).toBeVisible();
      await assertNoLabelMismatch(
        '[data-testid="diagram-lightbox"]',
        `${localeLabel} blueprint lightbox modal`
      );

      await page.keyboard.press('Escape');
      await expect(lightbox).not.toBeVisible();
    };

    await verifyProjectsInLocale('en');

    // Switch to Spanish locale and re-verify all 3 featured projects and the lightbox modal
    const spanishBtn = page.locator('button[title="Cambiar idioma a español"] >> visible=true');
    await expect(spanishBtn).toBeVisible();
    await spanishBtn.click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');

    await verifyProjectsInLocale('es');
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
    await expect(toggleBtn).not.toHaveAttribute('aria-controls');

    const reelIndexTrigger = page.locator('button.screen-indicator');
    await expect(reelIndexTrigger).toBeVisible();
    await expect(reelIndexTrigger).not.toHaveAttribute('aria-controls');
    await expectNoSemanticAriaViolations(page, 'deferred-dialogs-closed');

    // Open Reel Index dialog and verify conditional aria-controls mounts cleanly
    await reelIndexTrigger.click();
    const reelIndexDialog = page.locator('#reel-index-dialog');
    await expect(reelIndexDialog).toBeVisible();
    await expect(reelIndexTrigger).toHaveAttribute('aria-controls', 'reel-index-dialog');
    await expectNoSemanticAriaViolations(page, 'reel-index-open');
    await page.keyboard.press('Escape');
    await expect(reelIndexDialog).not.toBeVisible();
    await expect(reelIndexTrigger).not.toHaveAttribute('aria-controls');

    const screenHint = page.locator('.screen-hint');
    await expect(screenHint).toContainText('KEYS 1-9 • K • ?');

    // Open shortcuts panel via floating toggle button
    await toggleBtn.click();
    const panel = page.locator('#keyboard-panel');
    await expect(panel).toBeVisible();
    await expect(toggleBtn).toHaveAttribute('aria-controls', 'keyboard-panel');
    await expectNoSemanticAriaViolations(page, 'keyboard-panel-open');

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

    for (const key of ['?', 'k', '2', '3', 'c', 't', 'p']) {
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

  test('WCAG 2.2 SC 4.1.2: #reelIndexTrigger binds aria-controls only when #reel-index-dialog is mounted and open across EN and ES', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    for (const locale of [
      { label: 'en', route: '/' },
      { label: 'es', route: '/?lang=es' },
    ]) {
      await page.goto(locale.route);
      await page.waitForSelector('app-hero');

      const reelIndexTrigger = page.locator('[data-testid="reel-index-trigger"]');
      await expect(reelIndexTrigger).toBeVisible();
      await expect(reelIndexTrigger).toHaveAttribute('aria-expanded', 'false');
      await expect(reelIndexTrigger).not.toHaveAttribute('aria-controls');
      await expect(page.locator('#reel-index-dialog')).toHaveCount(0);
      await expectNoSemanticAriaViolations(page, `reel-index-closed-${locale.label}`);

      await reelIndexTrigger.click();
      const reelIndexDialog = page.locator('#reel-index-dialog');
      await expect(reelIndexDialog).toBeVisible();
      await expect(reelIndexTrigger).toHaveAttribute('aria-expanded', 'true');
      await expect(reelIndexTrigger).toHaveAttribute('aria-controls', 'reel-index-dialog');
      await expectNoSemanticAriaViolations(page, `reel-index-open-${locale.label}`);

      await page.keyboard.press('Escape');
      await expect(reelIndexDialog).not.toBeVisible();
      await expect(reelIndexTrigger).toHaveAttribute('aria-expanded', 'false');
      await expect(reelIndexTrigger).not.toHaveAttribute('aria-controls');
      await expectNoSemanticAriaViolations(page, `reel-index-reclosed-${locale.label}`);
    }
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

  test('WCAG 2.2 SC 1.4.11: interactive control gold borders resolve to opaque tokens and pass 3:1 contrast across Classic, Cinema, Sepia, Noir, and prefers-contrast: more', async ({
    page,
  }) => {
    const SEPIA_GOLD = 'rgb(140, 110, 38)'; // #8c6e26
    const NOIR_GOLD = 'rgb(155, 132, 76)'; // #9b844c
    const SEPIA_HIGH_CONTRAST = 'rgb(90, 69, 0)'; // #5a4500
    const NOIR_HIGH_CONTRAST = 'rgb(224, 198, 132)'; // #e0c684
    const NOIR_DECORATIVE_TAG = 'rgba(201, 169, 98, 0.45)';

    const classicSepia = A11Y_STATES.find((s) => s.name === 'classic-sepia-desktop');
    const classicNoir = A11Y_STATES.find((s) => s.name === 'classic-noir-desktop');
    const cinemaSepia = A11Y_STATES.find((s) => s.name === 'cinema-sepia-desktop');
    const cinemaNoir = A11Y_STATES.find((s) => s.name === 'cinema-noir-desktop');
    expect(classicSepia && classicNoir && cinemaSepia && cinemaNoir).toBeTruthy();
    if (!classicSepia || !classicNoir || !cinemaSepia || !cinemaNoir) return;

    // 1. Classic Sepia desktop & mobile
    await applyA11yState(page, classicSepia);

    const projectsSection = page.locator('#projects');
    await projectsSection.scrollIntoViewIfNeeded();
    await expect(projectsSection.locator('.reel-tablist')).toBeVisible();

    const firstDisclosureToggle = projectsSection.locator('.disclosure-toggle').first();
    await firstDisclosureToggle.scrollIntoViewIfNeeded();
    await firstDisclosureToggle.click();
    await expect(firstDisclosureToggle).toHaveAttribute('aria-expanded', 'true');

    // Hydrate deferred footer before reading .footer-top-btn border color
    await expect(async () => {
      await page
        .locator('[data-testid="footer"]')
        .evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
      await expect(page.locator('app-footer .footer-top-btn')).toBeAttached({ timeout: 1000 });
    }).toPass({ timeout: 10_000 });
    await projectsSection.scrollIntoViewIfNeeded();

    const sepiaProjectsBorders = await page.evaluate(() => {
      const tablist = document.querySelector('#projects .reel-tablist');
      const secondTab = document.querySelector('#projects .reel-tab + .reel-tab');
      const expandBtn = document.querySelector('#projects .blueprint-expand-btn');
      const inactiveLayerBox = document.querySelector(
        '#projects .bp-layer:not(.is-active) .bp-layer-box'
      );
      const inactiveSubbox = document.querySelector(
        '#projects .bp-subnode:not(.is-layer-active) .bp-subbox'
      );
      const disclosurePanel = document.querySelector('#projects .disclosure-panel');
      const expandedToggle = document.querySelector(
        '#projects .disclosure-toggle[aria-expanded="true"]'
      );
      const footerTopBtn = document.querySelector('.footer-top-btn');
      const additionalSkillPills = Array.from(
        document.querySelectorAll('.skills-group-additional .skill-marquee')
      );

      return {
        tablist: tablist ? window.getComputedStyle(tablist).borderTopColor : null,
        tabDivider: secondTab ? window.getComputedStyle(secondTab).borderLeftColor : null,
        expandBtn: expandBtn ? window.getComputedStyle(expandBtn).borderTopColor : null,
        inactiveLayerBox: inactiveLayerBox
          ? window.getComputedStyle(inactiveLayerBox).stroke
          : null,
        inactiveSubbox: inactiveSubbox ? window.getComputedStyle(inactiveSubbox).stroke : null,
        disclosurePanel: disclosurePanel
          ? window.getComputedStyle(disclosurePanel).borderTopColor
          : null,
        expandedToggle: expandedToggle
          ? window.getComputedStyle(expandedToggle).borderBottomColor
          : null,
        footerTopBtn: footerTopBtn ? window.getComputedStyle(footerTopBtn).borderTopColor : null,
        additionalSkillCount: additionalSkillPills.length,
        additionalSkillBorders: additionalSkillPills.map(
          (el) => window.getComputedStyle(el).borderTopColor
        ),
      };
    });

    expect(sepiaProjectsBorders.tablist).toBe(SEPIA_GOLD);
    expect(sepiaProjectsBorders.tabDivider).toBe(SEPIA_GOLD);
    expect(sepiaProjectsBorders.expandBtn).toBe(SEPIA_GOLD);
    expect(sepiaProjectsBorders.inactiveLayerBox).toBe(SEPIA_GOLD);
    expect(sepiaProjectsBorders.inactiveSubbox).toBe(SEPIA_GOLD);
    expect(sepiaProjectsBorders.disclosurePanel).toBe(SEPIA_GOLD);
    expect(sepiaProjectsBorders.expandedToggle).toBe(SEPIA_GOLD);
    expect(sepiaProjectsBorders.footerTopBtn).toBe(SEPIA_GOLD);
    expect(sepiaProjectsBorders.additionalSkillCount).toBeGreaterThan(0);
    for (const borderColor of sepiaProjectsBorders.additionalSkillBorders) {
      expect(borderColor).toBe(SEPIA_GOLD);
    }

    // Open interactive blueprint node detail card to expose .blueprint-node-close
    const firstBlueprintSubnode = projectsSection.locator('.bp-subnode').first();
    await expect(firstBlueprintSubnode).toBeVisible();
    await firstBlueprintSubnode.click();
    const blueprintCloseBtn = projectsSection.locator('[data-testid="blueprint-node-close"]');
    await expect(blueprintCloseBtn).toBeVisible();
    const sepiaBlueprintCloseBorder = await blueprintCloseBtn.evaluate(
      (el) => window.getComputedStyle(el).borderTopColor
    );
    expect(sepiaBlueprintCloseBorder).toBe(SEPIA_GOLD);

    // Ensure deferred sections are hydrated before sweeping all visible interactive controls
    await page.locator('#experience').scrollIntoViewIfNeeded();
    await page.locator('#skills').scrollIntoViewIfNeeded();
    await page.locator('footer').scrollIntoViewIfNeeded();
    await projectsSection.scrollIntoViewIfNeeded();

    // Sweep all visible interactive buttons & links in Classic Sepia (default & prefers-contrast: more)
    const classicSepiaFailures = await evaluateInteractiveControlContrast(page);
    expect(
      classicSepiaFailures,
      formatInteractiveContrastFailureDiagnostics('classic-sepia-desktop', classicSepiaFailures)
    ).toEqual([]);

    await page.emulateMedia({ contrast: 'more' });
    await expect
      .poll(() => blueprintCloseBtn.evaluate((el) => window.getComputedStyle(el).borderTopColor))
      .toBe(SEPIA_HIGH_CONTRAST);
    const classicSepiaHighContrastFailures = await evaluateInteractiveControlContrast(page);
    expect(
      classicSepiaHighContrastFailures,
      formatInteractiveContrastFailureDiagnostics(
        'classic-sepia-desktop (prefers-contrast: more)',
        classicSepiaHighContrastFailures
      )
    ).toEqual([]);
    await page.emulateMedia({ contrast: 'no-preference' });

    // Open Skill Evidence Panel in Sepia and verify .evidence-close-btn
    const skillsSection = page.locator('#skills');
    await skillsSection.scrollIntoViewIfNeeded();
    const skillBtn = skillsSection.locator('.skill-marquee').first();
    await expect(skillBtn).toBeVisible();
    await skillBtn.click();
    const closeBtn = page.locator('[data-testid="evidence-close-btn"]');
    await expect(closeBtn).toBeVisible();
    const sepiaCloseBorder = await closeBtn.evaluate(
      (el) => window.getComputedStyle(el).borderTopColor
    );
    expect(sepiaCloseBorder).toBe(SEPIA_GOLD);

    // Check .mobile-reel-indicator in Sepia mobile viewport
    await page.setViewportSize({ width: 393, height: 851 });
    const mobileIndicator = page.locator('.mobile-reel-indicator');
    await expect(mobileIndicator).toBeVisible();
    const sepiaMobileBorder = await mobileIndicator.evaluate(
      (el) => window.getComputedStyle(el).borderTopColor
    );
    expect(sepiaMobileBorder).toBe(SEPIA_GOLD);

    // Check prefers-contrast: more in Sepia mobile
    await page.emulateMedia({ contrast: 'more' });
    await expect
      .poll(() => mobileIndicator.evaluate((el) => window.getComputedStyle(el).borderTopColor))
      .toBe(SEPIA_HIGH_CONTRAST);
    await page.emulateMedia({ contrast: 'no-preference' });

    // 2. Classic Film Noir desktop & mobile
    await applyA11yState(page, classicNoir);

    const experienceSection = page.locator('#experience');
    await experienceSection.scrollIntoViewIfNeeded();
    const expDisclosure = experienceSection.locator('.disclosure-toggle').first();
    await expDisclosure.scrollIntoViewIfNeeded();
    if ((await expDisclosure.getAttribute('aria-expanded')) !== 'true') {
      await expDisclosure.click();
    }
    await expect(expDisclosure).toHaveAttribute('aria-expanded', 'true');

    // Open blueprint node detail card in Film Noir as well
    await projectsSection.scrollIntoViewIfNeeded();
    await firstBlueprintSubnode.click();
    await expect(blueprintCloseBtn).toBeVisible();

    // Hydrate deferred footer before reading .footer-top-btn border color
    await expect(async () => {
      await page
        .locator('[data-testid="footer"]')
        .evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
      await expect(page.locator('app-footer .footer-top-btn')).toBeAttached({ timeout: 1000 });
    }).toPass({ timeout: 10_000 });
    await projectsSection.scrollIntoViewIfNeeded();

    const noirBorders = await page.evaluate(() => {
      const disclosurePanel = document.querySelector('#experience .disclosure-panel');
      const expandedToggle = document.querySelector(
        '#experience .disclosure-toggle[aria-expanded="true"]'
      );
      const skillToggles = Array.from(
        document.querySelectorAll('#experience button.tag-deco.tag-deco--toggle')
      );
      const experienceSkillBtns = Array.from(
        document.querySelectorAll('#experience button.tag-deco.experience-skill-btn')
      );
      const projectSkillBtns = Array.from(
        document.querySelectorAll('#projects button.tag-deco.project-skill-btn')
      );
      const projectStaticTags = Array.from(
        document.querySelectorAll('#projects li.tag-deco[data-testid="project-static-tag"]')
      );
      const blueprintClose = document.querySelector('#projects .blueprint-node-close');
      const footerTopBtn = document.querySelector('.footer-top-btn');
      const additionalSkillPills = Array.from(
        document.querySelectorAll('.skills-group-additional .skill-marquee')
      );

      return {
        disclosurePanel: disclosurePanel
          ? window.getComputedStyle(disclosurePanel).borderTopColor
          : null,
        expandedToggle: expandedToggle
          ? window.getComputedStyle(expandedToggle).borderBottomColor
          : null,
        skillToggleCount: skillToggles.length,
        skillToggleBorders: skillToggles.map((el) => window.getComputedStyle(el).borderTopColor),
        experienceSkillCount: experienceSkillBtns.length,
        experienceSkillBorders: experienceSkillBtns.map(
          (el) => window.getComputedStyle(el).borderTopColor
        ),
        projectSkillCount: projectSkillBtns.length,
        projectSkillBorders: projectSkillBtns.map(
          (el) => window.getComputedStyle(el).borderTopColor
        ),
        projectStaticCount: projectStaticTags.length,
        projectStaticBorders: projectStaticTags.map(
          (el) => window.getComputedStyle(el).borderTopColor
        ),
        blueprintClose: blueprintClose
          ? window.getComputedStyle(blueprintClose).borderTopColor
          : null,
        footerTopBtn: footerTopBtn ? window.getComputedStyle(footerTopBtn).borderTopColor : null,
        additionalSkillBorders: additionalSkillPills.map(
          (el) => window.getComputedStyle(el).borderTopColor
        ),
      };
    });

    expect(noirBorders.disclosurePanel).toBe(NOIR_GOLD);
    expect(noirBorders.expandedToggle).toBe(NOIR_GOLD);
    expect(noirBorders.blueprintClose).toBe(NOIR_GOLD);
    expect(noirBorders.footerTopBtn).toBe(NOIR_GOLD);
    expect(noirBorders.skillToggleCount).toBeGreaterThanOrEqual(6);
    for (const borderColor of noirBorders.skillToggleBorders) {
      expect(borderColor).toBe(NOIR_GOLD);
    }
    expect(noirBorders.experienceSkillCount).toBeGreaterThan(0);
    for (const borderColor of noirBorders.experienceSkillBorders) {
      expect(borderColor).toBe(NOIR_GOLD);
    }
    expect(noirBorders.projectSkillCount).toBeGreaterThan(0);
    for (const borderColor of noirBorders.projectSkillBorders) {
      expect(borderColor).toBe(NOIR_GOLD);
    }
    for (const borderColor of noirBorders.additionalSkillBorders) {
      expect(borderColor).toBe(NOIR_GOLD);
    }
    // Static non-interactive <li class="tag-deco"> elements retain their decorative Film Noir border
    const staticTagProbeBorder = await page.evaluate(() => {
      const existingStaticTags = Array.from(
        document.querySelectorAll('#projects li.tag-deco[data-testid="project-static-tag"]')
      );
      if (existingStaticTags.length > 0) {
        return existingStaticTags.map((el) => window.getComputedStyle(el).borderTopColor);
      }
      const list = document.querySelector('#projects .project-tags');
      if (!list) return [];
      const probe = document.createElement('li');
      probe.className = 'tag-deco';
      probe.textContent = 'Static Tag';
      list.appendChild(probe);
      const borderColor = window.getComputedStyle(probe).borderTopColor;
      probe.remove();
      return [borderColor];
    });
    expect(staticTagProbeBorder.length).toBeGreaterThan(0);
    for (const borderColor of staticTagProbeBorder) {
      expect(borderColor).toBe(NOIR_DECORATIVE_TAG);
    }

    // Ensure deferred sections are hydrated before sweeping all visible interactive controls
    await page.locator('#skills').scrollIntoViewIfNeeded();
    await page.locator('footer').scrollIntoViewIfNeeded();
    await projectsSection.scrollIntoViewIfNeeded();

    // Sweep all visible interactive buttons & links in Classic Noir (default & prefers-contrast: more)
    const classicNoirFailures = await evaluateInteractiveControlContrast(page);
    expect(
      classicNoirFailures,
      formatInteractiveContrastFailureDiagnostics('classic-noir-desktop', classicNoirFailures)
    ).toEqual([]);

    await page.emulateMedia({ contrast: 'more' });
    await expect
      .poll(() => blueprintCloseBtn.evaluate((el) => window.getComputedStyle(el).borderTopColor))
      .toBe(NOIR_HIGH_CONTRAST);
    const classicNoirHighContrastFailures = await evaluateInteractiveControlContrast(page);
    expect(
      classicNoirHighContrastFailures,
      formatInteractiveContrastFailureDiagnostics(
        'classic-noir-desktop (prefers-contrast: more)',
        classicNoirHighContrastFailures
      )
    ).toEqual([]);
    await page.emulateMedia({ contrast: 'no-preference' });

    // Check .mobile-reel-indicator in Noir mobile viewport
    await page.setViewportSize({ width: 393, height: 851 });
    const noirMobileBorder = await mobileIndicator.evaluate(
      (el) => window.getComputedStyle(el).borderTopColor
    );
    expect(noirMobileBorder).toBe(NOIR_GOLD);

    // Check prefers-contrast: more in Film Noir mobile
    await page.emulateMedia({ contrast: 'more' });
    await expect
      .poll(() => mobileIndicator.evaluate((el) => window.getComputedStyle(el).borderTopColor))
      .toBe(NOIR_HIGH_CONTRAST);
    await page.emulateMedia({ contrast: 'no-preference' });

    // 3. Desktop Cinema Sepia & Noir .effects-toggle + full visible control sweep
    for (const cinemaState of [cinemaSepia, cinemaNoir]) {
      await applyA11yState(page, cinemaState);
      const effectsToggle = page.locator('.effects-toggle');
      await expect(effectsToggle).toBeVisible();
      const effectsBorder = await effectsToggle.evaluate(
        (el) => window.getComputedStyle(el).borderTopColor
      );
      expect(effectsBorder).toBe(NOIR_GOLD);

      const cinemaFailures = await evaluateInteractiveControlContrast(page);
      expect(
        cinemaFailures,
        formatInteractiveContrastFailureDiagnostics(cinemaState.name, cinemaFailures)
      ).toEqual([]);

      await page.emulateMedia({ contrast: 'more' });
      const cinemaHighContrastFailures = await evaluateInteractiveControlContrast(page);
      expect(
        cinemaHighContrastFailures,
        formatInteractiveContrastFailureDiagnostics(
          `${cinemaState.name} (prefers-contrast: more)`,
          cinemaHighContrastFailures
        )
      ).toEqual([]);
      await page.emulateMedia({ contrast: 'no-preference' });
    }
  });

  test('WCAG 2.2 SC 1.4.11: open Playbill modal controls and hovered .keyboard-toggle icon meet contrast in Sepia and Film Noir', async ({
    page,
  }) => {
    const themeExpectations = [
      {
        stateName: 'classic-sepia-desktop' as const,
        borderControlGold: 'rgb(140, 110, 38)',
        borderControlGoldHighContrast: 'rgb(90, 69, 0)',
        restingToggleBg: 'rgb(10, 10, 12)',
        restingToggleIcon: 'rgb(201, 169, 98)',
        hoverToggleBg: 'rgb(116, 88, 20)',
        hoverToggleIcon: 'rgb(255, 248, 240)',
      },
      {
        stateName: 'classic-noir-desktop' as const,
        borderControlGold: 'rgb(155, 132, 76)',
        borderControlGoldHighContrast: 'rgb(224, 198, 132)',
        restingToggleBg: 'rgb(10, 10, 12)',
        restingToggleIcon: 'rgb(231, 210, 158)',
        hoverToggleBg: 'rgb(201, 169, 98)',
        hoverToggleIcon: 'rgb(10, 10, 12)',
      },
    ];

    const measureRgbContrast = (fgStr: string, bgStr: string): number => {
      const parse = (value: string) => {
        const match = value.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
        if (!match) {
          throw new Error(`Unexpected RGB color string: ${value}`);
        }
        return [Number(match[1]), Number(match[2]), Number(match[3])] as const;
      };
      const luminance = ([r, g, b]: readonly [number, number, number]) => {
        const toLinear = (c: number) => {
          const n = c / 255;
          return n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4;
        };
        return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
      };
      const l1 = luminance(parse(fgStr));
      const l2 = luminance(parse(bgStr));
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };

    for (const expected of themeExpectations) {
      const state = A11Y_STATES.find((s) => s.name === expected.stateName);
      expect(state).toBeDefined();
      if (!state) return;

      await applyA11yState(page, state);

      // 1. Verify resting and hovered .keyboard-toggle .toggle-icon contrast
      const keyboardToggle = page.locator('button.keyboard-toggle');
      const toggleIcon = keyboardToggle.locator('.toggle-icon');
      await expect(keyboardToggle).toBeVisible();

      const restingColors = await keyboardToggle.evaluate((btn) => {
        const icon = btn.querySelector('.toggle-icon');
        return {
          bg: window.getComputedStyle(btn).backgroundColor,
          iconColor: icon ? window.getComputedStyle(icon).color : '',
        };
      });
      expect(restingColors.bg).toBe(expected.restingToggleBg);
      expect(restingColors.iconColor).toBe(expected.restingToggleIcon);
      expect(measureRgbContrast(restingColors.iconColor, restingColors.bg)).toBeGreaterThanOrEqual(
        3.0
      );

      await keyboardToggle.hover();
      await expect
        .poll(() => keyboardToggle.evaluate((btn) => window.getComputedStyle(btn).backgroundColor))
        .toBe(expected.hoverToggleBg);
      const hoverIconColor = await toggleIcon.evaluate((el) => window.getComputedStyle(el).color);
      expect(hoverIconColor).toBe(expected.hoverToggleIcon);
      expect(measureRgbContrast(hoverIconColor, expected.hoverToggleBg)).toBeGreaterThanOrEqual(
        3.0
      );

      // Reset pointer hover before opening Playbill modal
      await page.mouse.move(0, 0);

      // 2. Open Playbill modal and sweep Recruiter Brief tab controls
      const heroCvLink = page.locator('[data-testid="hero-cv-link"]');
      await expect(heroCvLink).toBeVisible();
      await heroCvLink.click();

      const dialog = page.locator('[data-testid="playbill-dossier-dialog"]');
      await expect(dialog).toBeVisible();
      await expect(page.locator('[data-testid="playbill-panel-cv"]')).toBeVisible();
      await page.locator('[data-testid="playbill-tab-brief"]').click();
      await expect(page.locator('[data-testid="playbill-panel-brief"]')).toBeVisible();

      const briefDividerBorders = await dialog.evaluate((root) => ({
        roleDividers: Array.from(root.querySelectorAll('.playbill-role-btn:not(:first-child)')).map(
          (el) => window.getComputedStyle(el).borderLeftColor
        ),
        editionDividers: Array.from(root.querySelectorAll('.cv-edition-btn:not(:first-child)')).map(
          (el) => window.getComputedStyle(el).borderLeftColor
        ),
      }));
      expect(briefDividerBorders.roleDividers.length).toBeGreaterThan(0);
      expect(briefDividerBorders.editionDividers.length).toBeGreaterThan(0);
      for (const borderColor of [
        ...briefDividerBorders.roleDividers,
        ...briefDividerBorders.editionDividers,
      ]) {
        expect(borderColor).toBe(expected.borderControlGold);
      }

      const briefFailures = await evaluateInteractiveControlContrast(page);
      expect(
        briefFailures,
        formatInteractiveContrastFailureDiagnostics(`${state.name} playbill-brief`, briefFailures)
      ).toEqual([]);

      await page.emulateMedia({ contrast: 'more' });
      await expect
        .poll(() =>
          dialog
            .locator('.playbill-role-btn:not(:first-child)')
            .first()
            .evaluate((el) => window.getComputedStyle(el).borderLeftColor)
        )
        .toBe(expected.borderControlGoldHighContrast);
      const briefHighContrastFailures = await evaluateInteractiveControlContrast(page);
      expect(
        briefHighContrastFailures,
        formatInteractiveContrastFailureDiagnostics(
          `${state.name} playbill-brief (prefers-contrast: more)`,
          briefHighContrastFailures
        )
      ).toEqual([]);
      await page.emulateMedia({ contrast: 'no-preference' });

      // 3. Switch to CV Preview tab and sweep its controls as well
      await page.locator('[data-testid="playbill-tab-cv"]').click();
      await expect(page.locator('[data-testid="playbill-panel-cv"]')).toBeVisible();

      const cvEditionDividers = await dialog.evaluate((root) =>
        Array.from(root.querySelectorAll('.cv-edition-btn:not(:first-child)')).map(
          (el) => window.getComputedStyle(el).borderLeftColor
        )
      );
      expect(cvEditionDividers.length).toBeGreaterThan(0);
      for (const borderColor of cvEditionDividers) {
        expect(borderColor).toBe(expected.borderControlGold);
      }

      const cvFailures = await evaluateInteractiveControlContrast(page);
      expect(
        cvFailures,
        formatInteractiveContrastFailureDiagnostics(`${state.name} playbill-cv`, cvFailures)
      ).toEqual([]);

      await page.keyboard.press('Escape');
      await expect(dialog).not.toBeVisible();
    }
  });

  test('CSS Color 4 color(srgb ...) guard catches low-contrast color-mix() borders and text', async ({
    page,
  }) => {
    const classicSepia = A11Y_STATES.find((s) => s.name === 'classic-sepia-desktop');
    expect(classicSepia).toBeDefined();
    if (!classicSepia) return;

    await applyA11yState(page, classicSepia);

    await page.evaluate(() => {
      const host = document.createElement('div');
      host.id = 'a11y-color4-srgb-fixture';
      host.style.backgroundColor = 'rgb(255, 248, 240)';
      host.style.padding = '16px';
      host.innerHTML = `
        <button
          id="fixture-color-mix-border-fail"
          type="button"
          style="background: transparent; border: 0; border-left: 1px solid color-mix(in srgb, #9a7b2d, transparent 62%); padding: 8px 12px;"
        >Low-contrast Color 4 Divider</button>
        <button
          id="fixture-color-mix-border-pass"
          type="button"
          style="background: transparent; border: 0; border-left: 1px solid color-mix(in srgb, #8c6e26, transparent 0%); padding: 8px 12px;"
        >High-contrast Color 4 Divider</button>
        <p
          id="fixture-color-mix-text-fail"
          style="color: color-mix(in srgb, #9a7b2d, transparent 62%); font-size: 16px;"
        >Low-contrast Color 4 Text</p>
      `;
      document.body.appendChild(host);
    });

    const controlFailures = await evaluateInteractiveControlContrast(page);
    const fixtureControlFailures = controlFailures.filter((f) =>
      f.selector.includes('fixture-color-mix-border')
    );
    expect(fixtureControlFailures).toHaveLength(1);
    expect(fixtureControlFailures[0]?.selector).toContain('#fixture-color-mix-border-fail');
    expect(fixtureControlFailures[0]?.ratio).toBeLessThan(3.0);

    const textFailures = await evaluateIncompleteContrast(page, ['#fixture-color-mix-text-fail']);
    expect(textFailures).toHaveLength(1);
    expect(textFailures[0]?.normalizedSelector).toBe('#fixture-color-mix-text-fail');
    expect(textFailures[0]?.ratio).toBeLessThan(4.5);
  });

  test('WCAG 2.2 SC 2.4.3: clearing Contact inquiry context via keyboard keeps focus on #contact-title', async ({
    page,
  }) => {
    const classicSepia = A11Y_STATES.find((s) => s.name === 'classic-sepia-desktop');
    expect(classicSepia).toBeDefined();
    if (!classicSepia) return;

    await applyA11yState(page, classicSepia);

    const projectsAnchor = page.locator('#projects');
    await projectsAnchor.scrollIntoViewIfNeeded();
    const projectsSection = page.locator('[data-testid="projects-section"]');
    await expect(projectsSection).toBeVisible();

    const discussBtn = projectsSection.locator('[data-testid="project-discuss-btn"]').first();
    await discussBtn.scrollIntoViewIfNeeded();
    await expect(discussBtn).toBeVisible();
    await discussBtn.click();

    const inquiryBanner = page.locator('[data-testid="contact-inquiry-context"]');
    await expect(inquiryBanner).toBeVisible();

    const clearBtn = page.locator('.inquiry-clear-btn');
    await expect(clearBtn).toBeVisible();
    await clearBtn.focus();
    await expect(clearBtn).toBeFocused();

    await page.keyboard.press('Enter');

    await expect(inquiryBanner).toHaveCount(0);
    await expect(page.locator('#contact-title')).toBeFocused();
    await expect(page.locator('[data-testid="contact-brief-copy-status"]')).toContainText(
      'Architecture inquiry context cleared'
    );
  });

  test('WCAG 2.2 SC 1.4.4: .btn-deco action buttons wrap cleanly without clipping or horizontal overflow at 200% text size', async ({
    page,
  }) => {
    const configs = [
      { name: 'classic-desktop', mode: 'standard' as const, width: 1280, height: 800 },
      { name: 'cinema-desktop', mode: 'cinema' as const, width: 1280, height: 800 },
      { name: 'classic-tablet', mode: 'standard' as const, width: 768, height: 1024 },
      { name: 'classic-mobile', mode: 'standard' as const, width: 390, height: 844 },
    ];
    const locales = ['en', 'es'] as const;
    const sections = [
      { id: 'hero', component: 'app-hero' },
      { id: 'projects', component: 'app-projects' },
      { id: 'contact', component: 'app-contact' },
    ] as const;

    const auditVisibleActionButtons = async (sectionId: string, label: string) => {
      const result = await page.evaluate((targetSectionId) => {
        const sectionEl = document.getElementById(targetSectionId);
        const buttons = sectionEl
          ? Array.from(sectionEl.querySelectorAll<HTMLElement>('.btn-deco'))
          : [];

        const visibleButtons = buttons
          .filter((el) => {
            if (el.closest('[inert]')) return false;
            const style = window.getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden') return false;
            const rect = el.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
          })
          .map((el) => {
            const rect = el.getBoundingClientRect();
            return {
              testId: el.getAttribute('data-testid') ?? el.className,
              text: (el.textContent ?? '').trim().replace(/\s+/g, ' '),
              scrollWidth: el.scrollWidth,
              clientWidth: el.clientWidth,
              height: Math.round(rect.height * 10) / 10,
            };
          });

        return {
          docScrollWidth: document.documentElement.scrollWidth,
          docClientWidth: document.documentElement.clientWidth,
          visibleButtons,
        };
      }, sectionId);

      expect(
        result.visibleButtons.length,
        `[${label}] Expected at least one visible .btn-deco in #${sectionId}`
      ).toBeGreaterThan(0);

      for (const btn of result.visibleButtons) {
        expect(
          btn.scrollWidth,
          `[WCAG 2.2 SC 1.4.4][${label}] #${sectionId} .btn-deco (${btn.testId}: "${btn.text}") clipped horizontally (scrollWidth=${btn.scrollWidth} > clientWidth=${btn.clientWidth})`
        ).toBeLessThanOrEqual(btn.clientWidth);
        expect(
          btn.height,
          `[WCAG 2.2 SC 1.4.4][${label}] #${sectionId} .btn-deco (${btn.testId}) height ${btn.height}px is below 44px touch target`
        ).toBeGreaterThanOrEqual(44);
      }

      expect(
        result.docScrollWidth,
        `[WCAG 2.2 SC 1.4.4][${label}] Document overflowed horizontally at 200% text size on #${sectionId} (scrollWidth=${result.docScrollWidth} > clientWidth=${result.docClientWidth})`
      ).toBeLessThanOrEqual(result.docClientWidth);
    };

    for (const locale of locales) {
      for (const config of configs) {
        await applyA11yState(
          page,
          {
            name: config.mode === 'cinema' ? 'cinema-sepia-desktop' : 'classic-sepia-desktop',
            mode: config.mode,
            theme: 'sepia',
            viewport: { width: config.width, height: config.height },
          },
          { locale }
        );

        await page.evaluate(() => {
          document.documentElement.style.fontSize = '200%';
        });

        for (const section of sections) {
          if (config.mode === 'cinema') {
            if (section.id !== 'hero') {
              const navLink = page.locator(`nav a[href="#${section.id}"]`).first();
              await expect(navLink).toBeVisible();
              await navLink.click();
            }
            await expect(
              page.locator(`${section.component}:not([inert]) .btn-deco`).first()
            ).toBeVisible({
              timeout: 10000,
            });
          } else {
            await expect
              .poll(
                async () => {
                  await page.evaluate((id) => {
                    document.getElementById(id)?.scrollIntoView({ behavior: 'instant' });
                  }, section.id);
                  return page.locator(`#${section.id} .btn-deco`).first().isVisible();
                },
                { timeout: 10000 }
              )
              .toBe(true);
          }

          await auditVisibleActionButtons(section.id, `${config.name}-${locale}`);
        }
      }
    }
  });

  test('WCAG 2.2 SC 1.4.4: #skills .skill-marquee buttons wrap cleanly without clipping or horizontal overflow at 200% text size', async ({
    page,
  }) => {
    const configs = [
      { name: 'classic-desktop', mode: 'standard' as const, width: 1280, height: 800 },
      { name: 'cinema-desktop', mode: 'cinema' as const, width: 1280, height: 800 },
      { name: 'classic-tablet', mode: 'standard' as const, width: 768, height: 1024 },
      { name: 'classic-mobile', mode: 'standard' as const, width: 390, height: 844 },
    ];
    const locales = ['en', 'es'] as const;

    const navigateToSkills = async (mode: 'standard' | 'cinema') => {
      if (mode === 'cinema') {
        const navLink = page.locator('nav a[href="#skills"]').first();
        await expect(navLink).toBeVisible();
        await navLink.click();
        await expect(page.locator('app-skills:not([inert]) .skill-marquee').first()).toBeVisible({
          timeout: 10000,
        });
      } else {
        await expect
          .poll(
            async () => {
              await page.evaluate(() => {
                document.getElementById('skills')?.scrollIntoView({ behavior: 'instant' });
              });
              return page.locator('#skills .skill-marquee').first().isVisible();
            },
            { timeout: 10000 }
          )
          .toBe(true);
      }
    };

    const auditVisibleSkillMarquees = async (label: string, requireTouchTarget: boolean) => {
      const result = await page.evaluate(() => {
        const sectionEl = document.getElementById('skills');
        const buttons = sectionEl
          ? Array.from(sectionEl.querySelectorAll<HTMLElement>('.skill-marquee'))
          : [];

        const visibleButtons = buttons
          .filter((el) => {
            if (el.closest('[inert]')) return false;
            const style = window.getComputedStyle(el);
            if (style.display === 'none' || style.visibility === 'hidden') return false;
            const rect = el.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0;
          })
          .map((el) => {
            const rect = el.getBoundingClientRect();
            return {
              id: el.id || el.getAttribute('data-testid') || el.className,
              text: (el.textContent ?? '').trim().replace(/\s+/g, ' '),
              scrollWidth: el.scrollWidth,
              clientWidth: el.clientWidth,
              height: Math.round(rect.height * 10) / 10,
            };
          });

        return {
          docScrollWidth: document.documentElement.scrollWidth,
          docClientWidth: document.documentElement.clientWidth,
          visibleButtons,
        };
      });

      expect(
        result.visibleButtons.length,
        `[${label}] Expected visible .skill-marquee buttons in #skills`
      ).toBeGreaterThan(0);

      for (const btn of result.visibleButtons) {
        expect(
          btn.scrollWidth,
          `[WCAG 2.2 SC 1.4.4][${label}] #skills .skill-marquee (${btn.id}: "${btn.text}") clipped horizontally (scrollWidth=${btn.scrollWidth} > clientWidth=${btn.clientWidth})`
        ).toBeLessThanOrEqual(btn.clientWidth);

        if (requireTouchTarget) {
          expect(
            btn.height,
            `[WCAG 2.2 SC 1.4.4][${label}] #skills .skill-marquee (${btn.id}) height ${btn.height}px is below 44px touch target`
          ).toBeGreaterThanOrEqual(44);
        }
      }

      expect(
        result.docScrollWidth,
        `[WCAG 2.2 SC 1.4.4][${label}] Document overflowed horizontally at 200% text size on #skills (scrollWidth=${result.docScrollWidth} > clientWidth=${result.docClientWidth})`
      ).toBeLessThanOrEqual(result.docClientWidth);
    };

    for (const locale of locales) {
      for (const config of configs) {
        await applyA11yState(
          page,
          {
            name: config.mode === 'cinema' ? 'cinema-sepia-desktop' : 'classic-sepia-desktop',
            mode: config.mode,
            theme: 'sepia',
            viewport: { width: config.width, height: config.height },
          },
          { locale }
        );

        await navigateToSkills(config.mode);

        if (config.name === 'classic-desktop' && locale === 'en') {
          const headlinerTops = await page.evaluate(() =>
            Array.from(
              document.querySelectorAll<HTMLElement>(
                '#skills .skills-group-headliners .skill-marquee.headliner'
              )
            ).map((el) => Math.round(el.getBoundingClientRect().top))
          );
          expect(headlinerTops.length).toBe(3);
          expect(Math.max(...headlinerTops) - Math.min(...headlinerTops)).toBeLessThanOrEqual(2);
        }

        await page.evaluate(() => {
          document.documentElement.style.fontSize = '200%';
        });

        await auditVisibleSkillMarquees(`${config.name}-${locale}`, config.width <= 1024);
      }
    }
  });

  test('Production Credits colophon meets WCAG AA contrast and keyboard accessibility when expanded in Sepia and Film Noir', async ({
    page,
  }) => {
    const scenarios = [
      {
        name: 'classic-sepia-desktop' as const,
        mode: 'standard' as const,
        theme: 'sepia' as const,
      },
      {
        name: 'classic-noir-desktop' as const,
        mode: 'standard' as const,
        theme: 'noir' as const,
      },
      {
        name: 'cinema-sepia-desktop' as const,
        mode: 'cinema' as const,
        theme: 'sepia' as const,
      },
      {
        name: 'cinema-noir-desktop' as const,
        mode: 'cinema' as const,
        theme: 'noir' as const,
      },
    ];

    for (const scenario of scenarios) {
      await applyA11yState(page, {
        name: scenario.name,
        mode: scenario.mode,
        theme: scenario.theme,
        viewport: { width: 1280, height: 800 },
      });

      let containerSelector: string;
      if (scenario.mode === 'cinema') {
        const chapterButtons = page.locator('.screen-chapter-btn');
        await chapterButtons.last().click();
        await expect(page.locator('#the-end')).toBeVisible();
        containerSelector = '#the-end';
      } else {
        const footer = page.locator('[data-testid="footer"]');
        await expect(async () => {
          await footer.evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
          await expect(page.locator('app-footer')).toBeAttached({ timeout: 1000 });
        }).toPass({ timeout: 10_000 });
        await expect(footer).toBeVisible();
        containerSelector = '[data-testid="footer"]';
      }

      const details = page.locator(`${containerSelector} [data-testid="production-credits"]`);
      const summary = page.locator(
        `${containerSelector} [data-testid="production-credits-summary"]`
      );
      await expect(details).toBeVisible();
      await expect(details).not.toHaveAttribute('open', '');

      // Open via keyboard Enter key
      await summary.focus();
      await page.keyboard.press('Enter');
      await expect(details).toHaveAttribute('open', '');

      const repoLink = page.locator(
        `${containerSelector} [data-testid="production-credits-repo-link"]`
      );
      const llmsLink = page.locator(
        `${containerSelector} [data-testid="production-credits-llms-link"]`
      );
      await expect(repoLink).toBeVisible();
      await expect(llmsLink).toBeVisible();
      await expect(repoLink).toHaveAttribute('href', 'https://github.com/Gaspar1992/portfolio');
      await expect(llmsLink).toHaveAttribute('href', 'llms.txt');

      // Verify minimum 44px touch target height on summary and links
      const heights = await page.evaluate((sel) => {
        const root = document.querySelector(sel);
        const s = root?.querySelector('[data-testid="production-credits-summary"]');
        const r = root?.querySelector('[data-testid="production-credits-repo-link"]');
        const l = root?.querySelector('[data-testid="production-credits-llms-link"]');
        return {
          summary: s ? Math.round(s.getBoundingClientRect().height) : 0,
          repo: r ? Math.round(r.getBoundingClientRect().height) : 0,
          llms: l ? Math.round(l.getBoundingClientRect().height) : 0,
        };
      }, containerSelector);
      expect(heights.summary, `[${scenario.name}] summary height`).toBeGreaterThanOrEqual(44);
      expect(heights.repo, `[${scenario.name}] repo link height`).toBeGreaterThanOrEqual(44);
      expect(heights.llms, `[${scenario.name}] llms link height`).toBeGreaterThanOrEqual(44);

      const results = await new AxeBuilder({ page })
        .include(`${containerSelector} [data-testid="production-credits"]`)
        .withTags([...WCAG_22_TAGS])
        .analyze();

      expect(
        results.violations,
        `[${scenario.name}] Expected 0 axe WCAG AA violations in expanded Production Credits`
      ).toEqual([]);
    }
  });

  test('Cinema finale keeps .the-end-title unclipped and Production Credits links reachable across 1440x900 and 1280x800 in EN and ES', async ({
    page,
  }) => {
    const viewports = [
      { label: '1440x900', width: 1440, height: 900 },
      { label: '1280x800', width: 1280, height: 800 },
    ] as const;
    const locales = ['en', 'es'] as const;

    for (const viewport of viewports) {
      for (const locale of locales) {
        const scenarioLabel = `cinema-${viewport.label}-${locale}`;
        await applyA11yState(
          page,
          {
            name: 'cinema-sepia-desktop',
            mode: 'cinema',
            theme: 'sepia',
            viewport: { width: viewport.width, height: viewport.height },
          },
          { locale }
        );

        const chapterButtons = page.locator('.screen-chapter-btn');
        await chapterButtons.last().click();
        await expect(page.locator('#the-end')).toBeVisible();

        const details = page.locator('#the-end [data-testid="production-credits"]');
        const summary = page.locator('#the-end [data-testid="production-credits-summary"]');
        await expect(details).toBeVisible();
        await expect(details).not.toHaveAttribute('open', '');

        await summary.click();
        await expect(details).toHaveAttribute('open', '');

        const repoLink = page.locator('#the-end [data-testid="production-credits-repo-link"]');
        const llmsLink = page.locator('#the-end [data-testid="production-credits-llms-link"]');
        await expect(repoLink).toBeVisible();
        await expect(llmsLink).toBeVisible();

        // Wait for any smooth auto-scroll to settle and verify layout geometry
        await expect
          .poll(async () => {
            return page.evaluate(() => {
              const vp = document.querySelector('.cinema-screen-viewport');
              const title = document.querySelector('#the-end .the-end-title');
              const s = document.querySelector(
                '#the-end [data-testid="production-credits-summary"]'
              );
              const repo = document.querySelector(
                '#the-end [data-testid="production-credits-repo-link"]'
              );
              const llms = document.querySelector(
                '#the-end [data-testid="production-credits-llms-link"]'
              );
              if (!vp || !title || !s || !repo || !llms) {
                return null;
              }
              const vpRect = vp.getBoundingClientRect();
              const titleRect = title.getBoundingClientRect();
              const summaryRect = s.getBoundingClientRect();
              const repoRect = repo.getBoundingClientRect();
              const llmsRect = llms.getBoundingClientRect();
              return {
                titleTopOffset: Math.round(titleRect.top - vpRect.top),
                repoBottomOverflow: Math.round(repoRect.bottom - vpRect.bottom),
                llmsBottomOverflow: Math.round(llmsRect.bottom - vpRect.bottom),
                summaryHeight: Math.round(summaryRect.height),
                repoHeight: Math.round(repoRect.height),
                llmsHeight: Math.round(llmsRect.height),
              };
            });
          })
          .toEqual(
            expect.objectContaining({
              titleTopOffset: expect.any(Number),
              summaryHeight: expect.any(Number),
            })
          );

        const metrics = await page.evaluate(() => {
          const vp = document.querySelector('.cinema-screen-viewport')!;
          const title = document.querySelector('#the-end .the-end-title')!;
          const s = document.querySelector('#the-end [data-testid="production-credits-summary"]')!;
          const repo = document.querySelector(
            '#the-end [data-testid="production-credits-repo-link"]'
          )!;
          const llms = document.querySelector(
            '#the-end [data-testid="production-credits-llms-link"]'
          )!;
          const vpRect = vp.getBoundingClientRect();
          const titleRect = title.getBoundingClientRect();
          const summaryRect = s.getBoundingClientRect();
          const repoRect = repo.getBoundingClientRect();
          const llmsRect = llms.getBoundingClientRect();
          return {
            titleTopOffset: titleRect.top - vpRect.top,
            repoBottomOverflow: repoRect.bottom - vpRect.bottom,
            llmsBottomOverflow: llmsRect.bottom - vpRect.bottom,
            summaryHeight: Math.round(summaryRect.height),
            repoHeight: Math.round(repoRect.height),
            llmsHeight: Math.round(llmsRect.height),
          };
        });

        expect(
          metrics.titleTopOffset,
          `[${scenarioLabel}] .the-end-title should not be clipped above viewport top`
        ).toBeGreaterThanOrEqual(0);
        expect(
          metrics.repoBottomOverflow,
          `[${scenarioLabel}] repo link should stay inside cinema viewport`
        ).toBeLessThanOrEqual(1);
        expect(
          metrics.llmsBottomOverflow,
          `[${scenarioLabel}] llms.txt link should stay inside cinema viewport`
        ).toBeLessThanOrEqual(1);
        expect(metrics.summaryHeight, `[${scenarioLabel}] summary height`).toBeGreaterThanOrEqual(
          44
        );
        expect(metrics.repoHeight, `[${scenarioLabel}] repo link height`).toBeGreaterThanOrEqual(
          44
        );
        expect(metrics.llmsHeight, `[${scenarioLabel}] llms link height`).toBeGreaterThanOrEqual(
          44
        );
      }
    }
  });
});
