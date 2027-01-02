import { expect, type Page, test } from '@playwright/test';

interface ModalGeometryMetrics {
  dialogWidth: number;
  dialogHeight: number;
  dialogScrollWidth: number;
  dialogClientWidth: number;
  docScrollWidth: number;
  docClientWidth: number;
  headingWidth: number;
  headerHeight: number;
  bodyHeight: number;
  bodyVisibleHeight: number;
  closeWidth: number;
  closeHeight: number;
  closeAriaLabel: string;
  closeTextHidden: boolean;
  frameScrollHeight: number;
  frameClientHeight: number;
}

async function apply200PercentTextScale(page: Page): Promise<void> {
  await page.addStyleTag({
    content: 'html { font-size: 200% !important; }',
  });
}

async function measureModal(page: Page, dialogSelector: string): Promise<ModalGeometryMetrics> {
  const metrics = await page.evaluate((sel) => {
    const dialog = document.querySelector<HTMLDialogElement>(sel);
    if (!dialog) return null;

    const frame = dialog.querySelector<HTMLElement>('.modal-frame');
    const header = dialog.querySelector<HTMLElement>('.modal-header');
    const heading = dialog.querySelector<HTMLElement>('.modal-heading');
    const body = dialog.querySelector<HTMLElement>('.modal-body');
    const closeBtn = dialog.querySelector<HTMLButtonElement>('.modal-close');
    const closeText = closeBtn?.querySelector<HTMLElement>('.modal-close-text');

    if (!frame || !header || !heading || !body || !closeBtn) return null;

    const dialogRect = dialog.getBoundingClientRect();
    const headerRect = header.getBoundingClientRect();
    const headingRect = heading.getBoundingClientRect();
    const bodyRect = body.getBoundingClientRect();
    const closeRect = closeBtn.getBoundingClientRect();

    // Visible height of .modal-body clipped by the dialog's visible vertical bounds
    const visibleTop = Math.max(bodyRect.top, dialogRect.top);
    const visibleBottom = Math.min(bodyRect.bottom, dialogRect.bottom);
    const bodyVisibleHeight = Math.max(0, visibleBottom - visibleTop);

    return {
      dialogWidth: dialogRect.width,
      dialogHeight: dialogRect.height,
      dialogScrollWidth: dialog.scrollWidth,
      dialogClientWidth: dialog.clientWidth,
      docScrollWidth: document.documentElement.scrollWidth,
      docClientWidth: document.documentElement.clientWidth,
      headingWidth: headingRect.width,
      headerHeight: headerRect.height,
      bodyHeight: bodyRect.height,
      bodyVisibleHeight,
      closeWidth: closeRect.width,
      closeHeight: closeRect.height,
      closeAriaLabel: closeBtn.getAttribute('aria-label') ?? '',
      closeTextHidden: closeText ? getComputedStyle(closeText).display === 'none' : false,
      frameScrollHeight: frame.scrollHeight,
      frameClientHeight: frame.clientHeight,
    };
  }, dialogSelector);

  expect(metrics, `Expected modal metrics for ${dialogSelector}`).not.toBeNull();
  return metrics as ModalGeometryMetrics;
}

function assertModalAccessibleAt200Percent(
  metrics: ModalGeometryMetrics,
  viewport: { width: number; height: number },
  dialogName: string
): void {
  expect(
    metrics.headingWidth,
    `${dialogName} heading width at ${viewport.width}x${viewport.height}`
  ).toBeGreaterThan(180);

  expect(
    metrics.closeWidth,
    `${dialogName} close button width at ${viewport.width}x${viewport.height}`
  ).toBeGreaterThanOrEqual(44);
  expect(
    metrics.closeHeight,
    `${dialogName} close button height at ${viewport.width}x${viewport.height}`
  ).toBeGreaterThanOrEqual(44);
  expect(
    metrics.closeAriaLabel.trim().length,
    `${dialogName} close button aria-label`
  ).toBeGreaterThan(0);
  expect(
    metrics.closeTextHidden,
    `${dialogName} close button text should be compacted on narrow viewport`
  ).toBe(true);

  expect(
    metrics.dialogScrollWidth,
    `${dialogName} dialog horizontal overflow at ${viewport.width}x${viewport.height}`
  ).toBeLessThanOrEqual(metrics.dialogClientWidth + 1);
  expect(
    metrics.docScrollWidth,
    `${dialogName} document horizontal overflow at ${viewport.width}x${viewport.height}`
  ).toBeLessThanOrEqual(metrics.docClientWidth + 1);

  if (viewport.height >= 800) {
    const minRequiredBodyHeight = Math.min(200, metrics.dialogHeight / 2);
    expect(
      metrics.bodyVisibleHeight,
      `${dialogName} .modal-body visible height at ${viewport.width}x${viewport.height}`
    ).toBeGreaterThanOrEqual(minRequiredBodyHeight);
  } else {
    // On short viewports (e.g. 320x568), .modal-body must never collapse to 0px and .modal-frame can scroll
    expect(
      metrics.bodyHeight,
      `${dialogName} .modal-body height at ${viewport.width}x${viewport.height}`
    ).toBeGreaterThanOrEqual(150);
    expect(
      metrics.bodyVisibleHeight > 0 || metrics.frameScrollHeight > metrics.frameClientHeight,
      `${dialogName} must keep body visible or frame scrollable at ${viewport.width}x${viewport.height}`
    ).toBe(true);
  }
}

test.describe('Shared Modal Dialog at 200% Text Size (WCAG 2.2 SC 1.4.4)', () => {
  const viewports = [
    { name: '390x844', width: 390, height: 844 },
    { name: '320x568', width: 320, height: 568 },
  ] as const;

  const locales = [
    { code: 'en', route: '/' },
    { code: 'es', route: '/?lang=es' },
  ] as const;

  for (const vp of viewports) {
    for (const locale of locales) {
      test(`Playbill Dossier remains readable and interactive at 200% text size on ${vp.name} (${locale.code})`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto(locale.route);
        await page.waitForSelector('[data-testid="hero-section"]');
        await apply200PercentTextScale(page);

        const heroCvBtn = page.locator('[data-testid="hero-cv-link"]');
        await heroCvBtn.scrollIntoViewIfNeeded();
        await heroCvBtn.click();

        const dialog = page.locator('[data-testid="playbill-dossier-dialog"]');
        await expect(dialog).toBeVisible();

        const metrics = await measureModal(page, '[data-testid="playbill-dossier-dialog"]');
        assertModalAccessibleAt200Percent(metrics, vp, `Playbill (${locale.code})`);

        // Verify close button receives initial focus and displays a visible focus ring on keyboard focus
        const closeBtn = dialog.locator('[data-testid="playbill-close-btn"]');
        await expect(closeBtn).toBeFocused();
        await page.keyboard.press('Tab');
        await page.keyboard.press('Shift+Tab');
        await expect(closeBtn).toBeFocused();
        const outlineStyle = await closeBtn.evaluate((el) => getComputedStyle(el).outlineStyle);
        expect(outlineStyle).not.toBe('none');

        // Verify switching between Recruiter Brief and CV Preview tabs works without pointer interception
        const briefTab = page.locator('#playbill-tab-brief');
        const cvTab = page.locator('#playbill-tab-cv');
        await briefTab.scrollIntoViewIfNeeded();
        await briefTab.click();
        await expect(page.locator('[data-testid="playbill-panel-brief"]')).toBeVisible();

        await cvTab.scrollIntoViewIfNeeded();
        await cvTab.click();
        await expect(cvTab).toHaveAttribute('aria-selected', 'true');
        const cvPanel = page.locator('[data-testid="playbill-panel-cv"]');
        await expect(cvPanel).toBeVisible();

        const panelHeight = await cvPanel.evaluate((el) => el.getBoundingClientRect().height);
        expect(panelHeight).toBeGreaterThan(100);

        await page.keyboard.press('Escape');
        await expect(dialog).not.toBeVisible();
      });

      test(`WebMCP Inspector and Project Lightbox remain readable at 200% text size on ${vp.name} (${locale.code})`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto(`${locale.route}#projects`);
        await page.waitForSelector('[data-testid="projects-section"]');
        await apply200PercentTextScale(page);

        // 1. Project Lightbox
        const projectsSection = page.locator('[data-testid="projects-section"]');
        const inspectDiagramBtn = projectsSection.locator('[data-testid="inspect-diagram-btn"]');
        await inspectDiagramBtn.scrollIntoViewIfNeeded();
        await inspectDiagramBtn.click();

        const lightbox = page.locator('[data-testid="diagram-lightbox"]');
        await expect(lightbox).toBeVisible();
        const lightboxMetrics = await measureModal(page, '[data-testid="diagram-lightbox"]');
        assertModalAccessibleAt200Percent(lightboxMetrics, vp, `Project Lightbox (${locale.code})`);
        await page.keyboard.press('Escape');
        await expect(lightbox).not.toBeVisible();

        // 2. WebMCP Inspector
        const aiProjectTab = page.locator('#project-tab-proj-ai-systems-mcps');
        await aiProjectTab.evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await aiProjectTab.click();
        const webMcpBtn = page.locator('[data-testid="project-inspect-webmcp-btn"]');
        await expect(webMcpBtn).toBeVisible();
        await webMcpBtn.focus();
        await page.keyboard.press('Enter');

        const webMcpDialog = page.locator('[data-testid="webmcp-inspector-dialog"]');
        await expect(webMcpDialog).toBeVisible();
        const webMcpMetrics = await measureModal(page, '[data-testid="webmcp-inspector-dialog"]');
        assertModalAccessibleAt200Percent(webMcpMetrics, vp, `WebMCP Inspector (${locale.code})`);
        await page.keyboard.press('Escape');
        await expect(webMcpDialog).not.toBeVisible();
      });
    }
  }

  test('docked-right Keyboard Shortcuts modal remains readable at 200% text size on 320x568 and 390x844', async ({
    page,
  }) => {
    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/?lang=es');
      await page.waitForSelector('[data-testid="hero-section"]');
      await apply200PercentTextScale(page);

      await page.keyboard.press('?');
      const shortcutsDialog = page.locator('dialog#keyboard-panel');
      await expect(shortcutsDialog).toBeVisible();

      const metrics = await measureModal(page, 'dialog#keyboard-panel');
      assertModalAccessibleAt200Percent(metrics, vp, 'Keyboard Shortcuts (es)');

      await page.keyboard.press('Escape');
      await expect(shortcutsDialog).not.toBeVisible();
    }
  });
});
