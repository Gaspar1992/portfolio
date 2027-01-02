import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, test } from '@playwright/test';
import { expectNoSemanticAriaViolations } from '../helpers/a11y-semantic-aria';
import { WCAG_22_TAGS } from '../helpers/a11y-state-matrix';

async function switchToClassicMode(page: Page): Promise<void> {
  const viewToggle = page.locator('.view-mode-toggle');
  if (
    (await viewToggle.isVisible()) &&
    (await viewToggle.getAttribute('aria-pressed')) === 'true'
  ) {
    await viewToggle.click();
    await expect(viewToggle).toHaveAttribute('aria-pressed', 'false');
  }
}

async function hydrateFooterCreditsSummary(page: Page) {
  const footer = page.locator('[data-testid="footer"]');
  const summary = page.locator('footer [data-testid="production-credits-summary"]');
  await expect(async () => {
    await footer.evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
    await expect(summary).toBeVisible({ timeout: 1000 });
  }).toPass({ timeout: 10_000 });
  await summary.scrollIntoViewIfNeeded();
  return summary;
}

test.describe('WebMCP Live Tool Inspector Modal', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('[data-testid="hero-section"]');
  });

  test('defers modal chunk until user interaction, opens from AI Systems & MCPs project card, runs all 6 tools, and copies JSON', async ({
    page,
  }) => {
    await switchToClassicMode(page);

    // Before interaction, the inspector modal is not in the DOM and no inspector JS chunk is loaded
    await expect(page.locator('app-web-mcp-inspector-modal')).toHaveCount(0);
    await expect(page.locator('[data-testid="webmcp-inspector-dialog"]')).toHaveCount(0);
    const loadedBefore = await page.evaluate(() =>
      performance
        .getEntriesByType('resource')
        .map((entry) => entry.name)
        .filter((name) => name.includes('web-mcp-inspector') && !name.includes('/@ng/component'))
    );
    expect(loadedBefore).toEqual([]);

    // Scroll to #projects, select AI Systems & MCPs (proj-ai-systems-mcps), and open the inspector
    await page.locator('#projects').scrollIntoViewIfNeeded();
    const aiProjectTab = page.locator('#project-tab-proj-ai-systems-mcps');
    await expect(aiProjectTab).toBeVisible();
    await aiProjectTab.click();
    const projectBtn = page.locator('[data-testid="project-inspect-webmcp-btn"]');
    await expect(projectBtn).toBeVisible();
    await expect(projectBtn).toHaveAttribute('aria-haspopup', 'dialog');
    await projectBtn.click();

    const dialog = page.locator('[data-testid="webmcp-inspector-dialog"]');
    await expect(dialog).toBeVisible();
    await expect(page.locator('[data-testid="webmcp-env-status"]')).toBeVisible();

    // All 6 WebMCP tools are listed
    const toolButtons = dialog.locator('button[data-testid^="webmcp-tool-"]');
    await expect(toolButtons).toHaveCount(6);

    // Opening from AI Systems & MCPs card prefills slugOrId and featured=all and returns that project first
    await expect(page.locator('[data-testid="webmcp-selected-tool"]')).toHaveText('get_projects');
    const featuredSelect = page.locator('[data-testid="webmcp-param-featured"]');
    const slugInput = page.locator('[data-testid="webmcp-param-slugOrId"]');
    await expect(featuredSelect).toHaveValue('all');
    await expect(slugInput).toHaveValue('ai-systems-mcps');
    const jsonOutput = page.locator('[data-testid="webmcp-json-output"]');
    await expect(jsonOutput).toContainText('"items"');
    await expect(jsonOutput).toContainText('proj-ai-systems-mcps');

    // Clear slugOrId and filter by Archive (featured=false) to return the 3 archived projects
    await slugInput.fill('');
    await featuredSelect.selectOption('false');
    await page.locator('[data-testid="webmcp-run-btn"]').click();
    await expect(jsonOutput).toContainText('"count": 3');

    // Switch to All (omits featured) to return all 6 projects
    await featuredSelect.selectOption('all');
    await page.locator('[data-testid="webmcp-run-btn"]').click();
    await expect(jsonOutput).toContainText('"count": 6');
    await expect(jsonOutput).toContainText('proj-ai-systems-mcps');

    // Mock clipboard writeText and verify Copy JSON updates button label and aria-live region
    await page.evaluate(() => {
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: {
          writeText: async () => undefined,
        },
      });
    });
    const copyBtn = page.locator('[data-testid="webmcp-copy-json-btn"]');
    await copyBtn.click();
    await expect(copyBtn).toContainText('Copied');
    await expect(page.locator('[data-testid="webmcp-live-status"]')).toContainText('copied');

    // Switching to remaining read-only tools auto-runs them without an extra Run click
    const readOnlyTools: Array<{ name: string; expectedKey: string }> = [
      { name: 'get_profile_summary', expectedKey: '"fullName"' },
      { name: 'get_experience', expectedKey: '"items"' },
      { name: 'get_skills', expectedKey: '"skills"' },
      { name: 'get_contact_channels', expectedKey: '"portfolioUrl"' },
    ];

    for (const tool of readOnlyTools) {
      await page.locator(`[data-testid="webmcp-tool-${tool.name}"]`).click();
      await expect(page.locator('[data-testid="webmcp-selected-tool"]')).toHaveText(tool.name);
      await expect(jsonOutput).toContainText(tool.expectedKey);
    }

    // Returning to get_projects restores cached output immediately
    await page.locator('[data-testid="webmcp-tool-get_projects"]').click();
    await expect(jsonOutput).toContainText('"count": 6');

    // Interactive prepare_contact_inquiry does not auto-run and shows guided empty-state prompt
    await page.locator('[data-testid="webmcp-tool-prepare_contact_inquiry"]').click();
    await expect(
      page.locator('[data-testid="webmcp-badge-prepare_contact_inquiry"]')
    ).toContainText('Interactive');
    await expect(page.locator('[data-testid="webmcp-json-empty"]')).toBeVisible();
    const navCheckbox = page.locator('[data-testid="webmcp-param-navigateToContact"]');
    await expect(navCheckbox).not.toBeChecked();

    await page.locator('[data-testid="webmcp-param-topic"]').selectOption('ai');
    await page.locator('[data-testid="webmcp-run-btn"]').click();
    await expect(jsonOutput).toContainText('"topic": "ai"');
    await expect(jsonOutput).toContainText('"subject":');
    await expect(dialog).toBeVisible();
    await expect(page).not.toHaveURL(/#contact$/);

    // Explicit Go to #contact action closes modal and navigates to #contact
    const goContactBtn = page.locator('[data-testid="webmcp-go-contact-btn"]');
    await expect(goContactBtn).toBeVisible();
    await goContactBtn.click();
    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/#contact$/);
  });

  test('opens from Footer Production Credits with updated 6-tool count, closes on Escape, and restores focus', async ({
    page,
  }) => {
    await switchToClassicMode(page);

    const summary = await hydrateFooterCreditsSummary(page);
    await summary.click();
    await expect(page.locator('footer [data-testid="production-credit-agent"]')).toContainText(
      '6 WebMCP Tools'
    );

    const footerTrigger = page.locator('footer [data-testid="production-credits-webmcp-btn"]');
    await expect(footerTrigger).toBeVisible();
    await footerTrigger.click();
    const dialog = page.locator('[data-testid="webmcp-inspector-dialog"]');
    await expect(dialog).toBeVisible();

    // Escape closes dialog and restores focus to the footer trigger
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(footerTrigger).toBeFocused();
  });

  test('passes WCAG 2.2 AA axe-core, semantic ARIA, and 44px touch target checks in Sepia & Film Noir, EN & ES', async ({
    page,
  }) => {
    await switchToClassicMode(page);

    // 1. Sepia + EN
    const summary = await hydrateFooterCreditsSummary(page);
    await summary.click();

    const footerTrigger = page.locator('footer [data-testid="production-credits-webmcp-btn"]');
    await expect(footerTrigger).toBeVisible();
    await footerTrigger.click();

    const dialog = page.locator('[data-testid="webmcp-inspector-dialog"]');
    await expect(dialog).toBeVisible();

    // Verify 44px minimum touch target on interactive buttons inside modal
    const targetAudit = await page.evaluate(() => {
      const modal = document.querySelector('[data-testid="webmcp-inspector-dialog"]');
      if (!modal) return [];
      const buttons = Array.from(modal.querySelectorAll('button'));
      return buttons
        .map((btn) => {
          const rect = btn.getBoundingClientRect();
          return {
            testId: btn.getAttribute('data-testid') ?? btn.textContent?.trim(),
            height: Math.round(rect.height),
            width: Math.round(rect.width),
          };
        })
        .filter((item) => item.height < 44 || item.width < 44);
    });
    expect(targetAudit).toEqual([]);

    await expectNoSemanticAriaViolations(page, 'webmcp-sepia-en');
    const sepiaEnAxe = await new AxeBuilder({ page })
      .include('[data-testid="webmcp-inspector-dialog"]')
      .withTags(WCAG_22_TAGS)
      .analyze();
    expect(sepiaEnAxe.violations).toEqual([]);

    // Also audit when interactive tool is selected in Sepia
    await page.locator('[data-testid="webmcp-tool-prepare_contact_inquiry"]').click();
    const sepiaInteractiveAxe = await new AxeBuilder({ page })
      .include('[data-testid="webmcp-inspector-dialog"]')
      .withTags(WCAG_22_TAGS)
      .analyze();
    expect(sepiaInteractiveAxe.violations).toEqual([]);

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // 2. Film Noir + EN
    await page.locator('[data-testid="noir-toggle"]').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'noir');
    await footerTrigger.click();
    await expect(dialog).toBeVisible();

    await expectNoSemanticAriaViolations(page, 'webmcp-noir-en');
    const noirEnAxe = await new AxeBuilder({ page })
      .include('[data-testid="webmcp-inspector-dialog"]')
      .withTags(WCAG_22_TAGS)
      .analyze();
    expect(noirEnAxe.violations).toEqual([]);

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // 3. Spanish locale (ES) + mobile viewport without horizontal overflow
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/?lang=es');
    await page.waitForSelector('[data-testid="hero-section"]');
    await switchToClassicMode(page);

    const esSummary = await hydrateFooterCreditsSummary(page);
    await esSummary.click();
    await expect(page.locator('footer [data-testid="production-credit-agent"]')).toContainText(
      '6 herramientas WebMCP'
    );

    const esFooterTrigger = page.locator('footer [data-testid="production-credits-webmcp-btn"]');
    await expect(esFooterTrigger).toBeVisible();
    await esFooterTrigger.click();
    await expect(dialog).toBeVisible();
    await expect(page.locator('#webmcp-inspector-title')).toContainText('6 Herramientas de Agente');

    const hasHorizontalOverflow = await page.evaluate(() => {
      const el = document.querySelector('[data-testid="webmcp-inspector-dialog"]');
      if (!el) return true;
      return el.scrollWidth > el.clientWidth + 2;
    });
    expect(hasHorizontalOverflow).toBe(false);

    await expectNoSemanticAriaViolations(page, 'webmcp-mobile-es');
    const esAxe = await new AxeBuilder({ page })
      .include('[data-testid="webmcp-inspector-dialog"]')
      .withTags(WCAG_22_TAGS)
      .analyze();
    expect(esAxe.violations).toEqual([]);
  });

  test('hides interactive WebMCP inspector triggers in print media', async ({ page }) => {
    await switchToClassicMode(page);
    await page.locator('#projects').scrollIntoViewIfNeeded();
    await page.locator('#project-tab-proj-ai-systems-mcps').click();
    await expect(page.locator('[data-testid="project-inspect-webmcp-btn"]')).toBeVisible();

    const summary = await hydrateFooterCreditsSummary(page);
    await summary.click();
    await expect(
      page.locator('footer [data-testid="production-credits-webmcp-btn"]')
    ).toBeVisible();

    await page.emulateMedia({ media: 'print' });

    const creditsBtnDisplay = await page
      .locator('footer [data-testid="production-credits-webmcp-btn"]')
      .evaluate((el) => getComputedStyle(el).display);
    expect(creditsBtnDisplay).toBe('none');

    // .project-links container is hidden in print media
    await expect(page.locator('[data-testid="project-inspect-webmcp-btn"]')).toBeHidden();
  });

  test('renders compact horizontal tool strip on mobile keeping Run Tool and JSON output above the fold, and preserves 2-column desktop layout', async ({
    page,
  }) => {
    const mobileViewports = [
      { width: 375, height: 667, mode: 'classic' as const, requireJsonTopVisible: false },
      { width: 390, height: 844, mode: 'classic' as const, requireJsonTopVisible: true },
      { width: 390, height: 844, mode: 'cinema' as const, requireJsonTopVisible: true },
      { width: 430, height: 932, mode: 'classic' as const, requireJsonTopVisible: true },
    ];

    for (const vp of mobileViewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');
      await page.waitForSelector('[data-testid="hero-section"]');

      if (vp.mode === 'classic') {
        await switchToClassicMode(page);
      }

      const summary = await hydrateFooterCreditsSummary(page);
      await summary.click();

      const footerTrigger = page.locator('footer [data-testid="production-credits-webmcp-btn"]');
      await expect(footerTrigger).toBeVisible();
      await footerTrigger.click();

      const dialog = page.locator('[data-testid="webmcp-inspector-dialog"]');
      await expect(dialog).toBeVisible();
      await expect(page.locator('[data-testid="webmcp-json-output"]')).toContainText('"items"');

      const layoutMetrics = await page.evaluate(() => {
        const modal = document.querySelector('[data-testid="webmcp-inspector-dialog"]');
        const body = modal?.querySelector('.modal-body');
        const toolList = modal?.querySelector('[data-testid="webmcp-tool-list"]');
        const runBtn = modal?.querySelector('[data-testid="webmcp-run-btn"]');
        const jsonOutput = modal?.querySelector('[data-testid="webmcp-json-output"]');
        if (!modal || !body || !toolList || !runBtn || !jsonOutput) {
          return null;
        }

        const bodyRect = body.getBoundingClientRect();
        const runRect = runBtn.getBoundingClientRect();
        const jsonRect = jsonOutput.getBoundingClientRect();
        const chips = Array.from(toolList.querySelectorAll('button.wm-item'));
        const chipRects = chips.map((c) => c.getBoundingClientRect());
        const summariesVisible = Array.from(toolList.querySelectorAll('.wm-sum')).some(
          (el) => getComputedStyle(el).display !== 'none'
        );

        return {
          dialogHorizontalOverflow: modal.scrollWidth > modal.clientWidth + 2,
          toolListFlexDir: getComputedStyle(toolList).flexDirection,
          toolListScrollable: toolList.scrollWidth > toolList.clientWidth,
          summariesVisible,
          minChipHeight: Math.min(...chipRects.map((r) => Math.round(r.height))),
          allChipsSingleRow: chipRects.every((r) => Math.abs(r.top - chipRects[0].top) <= 2),
          runBtnFullyAboveFold:
            runRect.top >= bodyRect.top - 1 && runRect.bottom <= bodyRect.bottom + 1,
          jsonTopAboveFold: jsonRect.top < bodyRect.bottom - 8,
        };
      });

      expect(layoutMetrics).not.toBeNull();
      expect(layoutMetrics?.dialogHorizontalOverflow).toBe(false);
      expect(layoutMetrics?.toolListFlexDir).toBe('row');
      expect(layoutMetrics?.toolListScrollable).toBe(true);
      expect(layoutMetrics?.summariesVisible).toBe(false);
      expect(layoutMetrics?.minChipHeight).toBeGreaterThanOrEqual(44);
      expect(layoutMetrics?.allChipsSingleRow).toBe(true);
      expect(layoutMetrics?.runBtnFullyAboveFold).toBe(true);
      if (vp.requireJsonTopVisible) {
        expect(layoutMetrics?.jsonTopAboveFold).toBe(true);
      }

      // On 390x844 Classic, test one-tap read-only auto-run and interactive non-auto-run
      if (vp.width === 390 && vp.mode === 'classic') {
        await page.locator('[data-testid="webmcp-tool-get_skills"]').click();
        await expect(page.locator('[data-testid="webmcp-selected-tool"]')).toHaveText('get_skills');
        await expect(page.locator('[data-testid="webmcp-json-output"]')).toContainText('"skills"');

        const runStillVisible = await page.evaluate(() => {
          const body = document.querySelector(
            '[data-testid="webmcp-inspector-dialog"] .modal-body'
          );
          const runBtn = document.querySelector('[data-testid="webmcp-run-btn"]');
          if (!body || !runBtn) return false;
          const bodyRect = body.getBoundingClientRect();
          const runRect = runBtn.getBoundingClientRect();
          return runRect.bottom <= bodyRect.bottom + 1;
        });
        expect(runStillVisible).toBe(true);

        // Tap interactive tool: displays safe note and inputs above fold, does not auto-execute or close modal
        await page.locator('[data-testid="webmcp-tool-prepare_contact_inquiry"]').click();
        await expect(page.locator('[data-testid="webmcp-selected-tool"]')).toHaveText(
          'prepare_contact_inquiry'
        );
        await expect(page.locator('[data-testid="webmcp-interactive-note"]')).toBeVisible();
        await expect(page.locator('[data-testid="webmcp-param-topic"]')).toBeVisible();
        await expect(page.locator('[data-testid="webmcp-json-output"]')).toContainText(
          'Configure the parameters above and select Run Tool'
        );
        await expect(dialog).toBeVisible();
      }
    }

    // Desktop 1440x900 preserves 2-column layout with full vertical cards and zero horizontal scrollbar on tool list
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.waitForSelector('[data-testid="hero-section"]');
    await switchToClassicMode(page);

    const desktopSummary = await hydrateFooterCreditsSummary(page);
    await desktopSummary.click();
    await page.locator('footer [data-testid="production-credits-webmcp-btn"]').click();
    await expect(page.locator('[data-testid="webmcp-inspector-dialog"]')).toBeVisible();
    await expect(page.locator('[data-testid="webmcp-tool-list"]')).toBeVisible();

    const desktopMetrics = await page.evaluate(() => {
      const modal = document.querySelector('[data-testid="webmcp-inspector-dialog"]');
      const grid = modal?.querySelector('.wm-grid');
      const toolList = modal?.querySelector('[data-testid="webmcp-tool-list"]');
      const panel = modal?.querySelector('[data-testid="webmcp-execution-panel"]');
      if (!grid || !toolList || !panel) return null;

      const listRect = toolList.getBoundingClientRect();
      const panelRect = panel.getBoundingClientRect();
      const summariesVisible = Array.from(toolList.querySelectorAll('.wm-sum')).every(
        (el) => getComputedStyle(el).display !== 'none'
      );

      return {
        isTwoColumn: panelRect.left >= listRect.right - 2,
        toolListFlexDir: getComputedStyle(toolList).flexDirection,
        toolListHasHorizontalScroll: toolList.scrollWidth > toolList.clientWidth + 1,
        summariesVisible,
      };
    });

    expect(desktopMetrics).toEqual({
      isTwoColumn: true,
      toolListFlexDir: 'column',
      toolListHasHorizontalScroll: false,
      summariesVisible: true,
    });
  });

  test('moves focus into #contact instead of BODY after prepare_contact_inquiry navigation in Classic and Cinema modes', async ({
    page,
  }) => {
    const assertFocusInsideContact = async () => {
      await expect
        .poll(() =>
          page.evaluate(() => {
            const active = document.activeElement;
            const contact = document.getElementById('contact');
            return {
              tag: active?.tagName ?? null,
              insideContact: Boolean(active && contact && contact.contains(active)),
            };
          })
        )
        .toEqual(expect.objectContaining({ insideContact: true }));
    };

    // 1. Classic mode: prepare_contact_inquiry with navigateToContact checked
    await switchToClassicMode(page);
    await page.locator('#projects').scrollIntoViewIfNeeded();
    await page.locator('#project-tab-proj-ai-systems-mcps').click();
    await page.locator('[data-testid="project-inspect-webmcp-btn"]').click();

    const dialog = page.locator('[data-testid="webmcp-inspector-dialog"]');
    await expect(dialog).toBeVisible();
    await page.locator('[data-testid="webmcp-tool-prepare_contact_inquiry"]').click();
    await page.locator('[data-testid="webmcp-param-topic"]').selectOption('ai');
    await page.locator('[data-testid="webmcp-param-navigateToContact"]').check();
    await page.locator('[data-testid="webmcp-run-btn"]').click();

    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/#contact\?topic=ai$/);
    await assertFocusInsideContact();

    // 2. Cinema mode: Go to #contact and prepare_contact_inquiry with navigateToContact checked
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/#projects');
    await page.waitForSelector('[data-testid="projects-section"]');
    const viewToggle = page.locator('.view-mode-toggle');
    if ((await viewToggle.getAttribute('aria-pressed')) !== 'true') {
      await viewToggle.click();
      await expect(viewToggle).toHaveAttribute('aria-pressed', 'true');
    }

    await page.locator('#project-tab-proj-ai-systems-mcps').click();
    await page.locator('[data-testid="project-inspect-webmcp-btn"]').click();
    await expect(dialog).toBeVisible();
    await page.locator('[data-testid="webmcp-tool-prepare_contact_inquiry"]').click();
    await page.locator('[data-testid="webmcp-param-navigateToContact"]').check();
    await page.locator('[data-testid="webmcp-run-btn"]').click();

    await expect(dialog).toBeHidden();
    await expect(page).toHaveURL(/#contact$/);
    await assertFocusInsideContact();
  });
});
