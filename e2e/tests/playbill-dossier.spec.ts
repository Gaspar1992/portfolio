import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { expectNoSemanticAriaViolations } from '../helpers/a11y-semantic-aria';
import { WCAG_22_TAGS } from '../helpers/a11y-state-matrix';

test.describe('Playbill Dossier & CV Preview', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('[data-testid="hero-section"]');
  });

  test('opens from Hero on CV Preview, syncs EN/ES editions, and switches to Recruiter Brief role focus', async ({
    page,
  }) => {
    const heroCvBtn = page.locator('[data-testid="hero-cv-link"]');
    await expect(heroCvBtn).toHaveRole('button');
    await expect(heroCvBtn).toHaveAttribute('aria-haspopup', 'dialog');
    await expect(heroCvBtn).not.toHaveAttribute('href');
    await expect(heroCvBtn).not.toHaveAttribute('aria-controls');

    await heroCvBtn.click();

    const dialog = page.locator('[data-testid="playbill-dossier-dialog"]');
    await expect(dialog).toBeVisible();
    await expect(heroCvBtn).toHaveAttribute('aria-controls', 'playbill-dossier-dialog');
    await expect(page.locator('[data-testid="playbill-panel-cv"]')).toBeVisible();
    await expect(page.locator('[data-testid="playbill-tab-cv"]')).toHaveAttribute(
      'aria-selected',
      'true'
    );
    await expect(page.locator('[data-testid="playbill-cv-featured-projects"]')).toBeVisible();

    // Toggle CV edition on CV Preview tab
    const cvTabDownload = page.locator('[data-testid="playbill-cv-tab-download"]');
    await expect(cvTabDownload).toHaveAttribute('href', /cv-gaspar-rodriguez\.pdf$/);
    await page.locator('[data-testid="playbill-cv-tab-edition-es"]').click();
    await expect(cvTabDownload).toHaveAttribute('href', /cv-gaspar-rodriguez-es\.pdf$/);

    // Switch to Recruiter Brief tab and verify edition stays synced
    await page.locator('[data-testid="playbill-tab-brief"]').click();
    await expect(page.locator('[data-testid="playbill-panel-brief"]')).toBeVisible();
    await expect(page.locator('[data-testid="playbill-tab-brief"]')).toHaveAttribute(
      'aria-selected',
      'true'
    );

    const briefDownload = page.locator('[data-testid="playbill-download-cv"]');
    await expect(briefDownload).toHaveAttribute('href', /cv-gaspar-rodriguez-es\.pdf$/);
    await page.locator('[data-testid="playbill-cv-edition-en"]').click();
    await expect(briefDownload).toHaveAttribute('href', /cv-gaspar-rodriguez\.pdf$/);

    const initialFocusText = await page
      .locator('[data-testid="playbill-brief-focus"]')
      .textContent();

    // Switch role focus to Staff Engineering
    await page.locator('[data-testid="playbill-role-staff-engineering"]').click();
    await expect(page.locator('[data-testid="playbill-role-staff-engineering"]')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    const staffFocusText = await page.locator('[data-testid="playbill-brief-focus"]').textContent();
    expect(staffFocusText).not.toBe(initialFocusText);

    // Switch role focus to AI & MCP Systems
    await page.locator('[data-testid="playbill-role-ai-mcp-systems"]').click();
    await expect(page.locator('[data-testid="playbill-brief-skills"]')).toContainText('AI');

    // Pressing Escape closes dialog and restores focus to Hero CV trigger
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(heroCvBtn).not.toHaveAttribute('aria-controls');
    await expect(heroCvBtn).toBeFocused();
  });

  test('opens from Desktop Nav, Contact, and Footer entry points', async ({ page }) => {
    const dialog = page.locator('[data-testid="playbill-dossier-dialog"]');

    // Desktop Nav opens CV Preview
    const navCvLink = page.locator('[data-testid="nav-cv-link"]');
    await navCvLink.click();
    await expect(dialog).toBeVisible();
    await expect(page.locator('[data-testid="playbill-panel-cv"]')).toBeVisible();
    await expect(page.locator('[data-testid="playbill-tab-cv"]')).toHaveAttribute(
      'aria-selected',
      'true'
    );
    await page.locator('[data-testid="playbill-close-btn"]').click();
    await expect(dialog).not.toBeVisible();

    // Switch to Classic mode to scroll directly to Contact and Footer
    const viewToggle = page.locator('.view-mode-toggle');
    if ((await viewToggle.getAttribute('aria-pressed')) === 'true') {
      await viewToggle.click();
    }

    // Contact Playbill button (scroll #contact into view to hydrate @defer) opens Recruiter Brief
    await page.locator('#contact').scrollIntoViewIfNeeded();
    const contactPlaybillBtn = page.locator('[data-testid="contact-playbill-btn"]');
    await expect(contactPlaybillBtn).toBeVisible();
    await contactPlaybillBtn.click();
    await expect(dialog).toBeVisible();
    await expect(page.locator('[data-testid="playbill-panel-brief"]')).toBeVisible();
    await expect(page.locator('[data-testid="playbill-tab-brief"]')).toHaveAttribute(
      'aria-selected',
      'true'
    );
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();

    // Footer Playbill button (scroll [data-testid="footer"] into view to hydrate @defer) opens Recruiter Brief
    const footerPlaybillBtn = page.locator('[data-testid="footer-playbill-btn"]');
    await expect(async () => {
      await page
        .locator('[data-testid="footer"]')
        .evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
      await expect(footerPlaybillBtn).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 10_000 });
    await footerPlaybillBtn.scrollIntoViewIfNeeded();
    await footerPlaybillBtn.click();
    await expect(dialog).toBeVisible();
    await expect(page.locator('[data-testid="playbill-panel-brief"]')).toBeVisible();
    await expect(page.locator('[data-testid="playbill-tab-brief"]')).toHaveAttribute(
      'aria-selected',
      'true'
    );
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
  });

  test('opens from mobile drawer and passes WCAG 2.2 AA axe checks in Sepia and Film Noir', async ({
    page,
  }) => {
    const dialog = page.locator('[data-testid="playbill-dossier-dialog"]');

    // Closed state semantic ARIA check
    await expectNoSemanticAriaViolations(page, 'playbill-closed-sepia');

    // Sepia axe + semantic ARIA check (CV Preview tab opens by default from Hero)
    await page.locator('[data-testid="hero-cv-link"]').click();
    await expect(dialog).toBeVisible();
    await expect(page.locator('[data-testid="playbill-panel-cv"]')).toBeVisible();
    await expect(page.locator('#playbill-tab-cv')).toHaveAttribute(
      'aria-controls',
      'playbill-panel-cv'
    );
    await expect(page.locator('#playbill-tab-brief')).not.toHaveAttribute('aria-controls');
    await expectNoSemanticAriaViolations(page, 'playbill-cv-sepia');
    const sepiaCvResults = await new AxeBuilder({ page })
      .include('[data-testid="playbill-dossier-dialog"]')
      .withTags(WCAG_22_TAGS)
      .analyze();
    expect(sepiaCvResults.violations).toEqual([]);

    // Recruiter Brief tab axe + semantic ARIA check in Sepia
    await page.locator('[data-testid="playbill-tab-brief"]').click();
    await expect(page.locator('[data-testid="playbill-panel-brief"]')).toBeVisible();
    await expect(page.locator('#playbill-tab-brief')).toHaveAttribute(
      'aria-controls',
      'playbill-panel-brief'
    );
    await expect(page.locator('#playbill-tab-cv')).not.toHaveAttribute('aria-controls');
    await expect(page.locator('nav.brief-links[aria-label]')).toBeVisible();
    await expectNoSemanticAriaViolations(page, 'playbill-brief-sepia');
    const sepiaResults = await new AxeBuilder({ page })
      .include('[data-testid="playbill-dossier-dialog"]')
      .withTags(WCAG_22_TAGS)
      .analyze();
    expect(sepiaResults.violations).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // Switch to Film Noir and run axe + semantic ARIA checks on CV and Brief tabs
    const themeToggle = page.locator('[data-testid="noir-toggle"]');
    await themeToggle.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'noir');
    await page.keyboard.press('1');

    const heroCvLink = page.locator('[data-testid="hero-cv-link"]');
    await expect(heroCvLink).toBeVisible();
    await heroCvLink.click();
    await expect(dialog).toBeVisible();
    await expect(page.locator('[data-testid="playbill-panel-cv"]')).toBeVisible();
    await expectNoSemanticAriaViolations(page, 'playbill-cv-noir');
    const noirResults = await new AxeBuilder({ page })
      .include('[data-testid="playbill-dossier-dialog"]')
      .withTags(WCAG_22_TAGS)
      .analyze();
    expect(noirResults.violations).toEqual([]);

    await page.locator('[data-testid="playbill-tab-brief"]').click();
    await expect(page.locator('[data-testid="playbill-panel-brief"]')).toBeVisible();
    await expectNoSemanticAriaViolations(page, 'playbill-brief-noir');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // Mobile drawer entry point opens CV Preview
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileToggle = page.locator('.mobile-menu-toggle');
    await mobileToggle.click();
    const drawerCvLink = page.locator('[data-testid="nav-drawer-cv-link"]');
    await expect(drawerCvLink).toBeVisible();
    await drawerCvLink.click();
    await expect(dialog).toBeVisible();
    await expect(page.locator('[data-testid="playbill-panel-cv"]')).toBeVisible();
    await expect(page.locator('[data-testid="playbill-tab-cv"]')).toHaveAttribute(
      'aria-selected',
      'true'
    );
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
  });

  test('opens CV Preview above the mobile fold and stacks metrics cleanly at 390x844 in EN and ES', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    for (const route of ['/', '/?lang=es']) {
      await page.goto(route);
      await page.waitForSelector('[data-testid="hero-section"]');

      const dialog = page.locator('[data-testid="playbill-dossier-dialog"]');
      const downloadBtn = page.locator('[data-testid="playbill-cv-tab-download"]');

      // Hero CV trigger opens CV Preview immediately with download CTA above the modal fold
      await page.locator('[data-testid="hero-cv-link"]').click();
      await expect(dialog).toBeVisible();
      await expect(page.locator('[data-testid="playbill-panel-cv"]')).toBeVisible();
      await expect(page.locator('[data-testid="playbill-tab-cv"]')).toHaveAttribute(
        'aria-selected',
        'true'
      );
      const heroDialogBox = await dialog.boundingBox();
      const heroDownloadBox = await downloadBtn.boundingBox();
      expect(heroDialogBox).not.toBeNull();
      expect(heroDownloadBox).not.toBeNull();
      if (heroDialogBox && heroDownloadBox) {
        expect(heroDownloadBox.y + heroDownloadBox.height).toBeLessThanOrEqual(
          heroDialogBox.y + heroDialogBox.height
        );
      }
      await page.keyboard.press('Escape');
      await expect(dialog).not.toBeVisible();

      // Mobile drawer CV trigger opens CV Preview immediately with download CTA above the modal fold
      await page.locator('.mobile-menu-toggle').click();
      const drawerCvLink = page.locator('[data-testid="nav-drawer-cv-link"]');
      await expect(drawerCvLink).toBeVisible();
      await drawerCvLink.click();

      await expect(dialog).toBeVisible();
      await expect(page.locator('[data-testid="playbill-panel-cv"]')).toBeVisible();
      await expect(page.locator('[data-testid="playbill-tab-cv"]')).toHaveAttribute(
        'aria-selected',
        'true'
      );

      const drawerDialogBox = await dialog.boundingBox();
      const drawerDownloadBox = await downloadBtn.boundingBox();
      expect(drawerDialogBox).not.toBeNull();
      expect(drawerDownloadBox).not.toBeNull();
      if (drawerDialogBox && drawerDownloadBox) {
        expect(drawerDownloadBox.y + drawerDownloadBox.height).toBeLessThanOrEqual(
          drawerDialogBox.y + drawerDialogBox.height
        );
      }

      const card = page.locator('.cv-folio-card');
      const metrics = page.locator('.cv-folio-metrics');
      await expect(card).toBeVisible();
      await expect(metrics).toBeVisible();

      const overflow = await page.evaluate(() => {
        const folioCard = document.querySelector<HTMLElement>('.cv-folio-card');
        const folioMetrics = document.querySelector<HTMLElement>('.cv-folio-metrics');
        return {
          cardScrollWidth: folioCard?.scrollWidth ?? -1,
          cardClientWidth: folioCard?.clientWidth ?? -1,
          metricsScrollWidth: folioMetrics?.scrollWidth ?? -1,
          metricsClientWidth: folioMetrics?.clientWidth ?? -1,
        };
      });

      expect(overflow.cardScrollWidth).toBeLessThanOrEqual(overflow.cardClientWidth);
      expect(overflow.metricsScrollWidth).toBeLessThanOrEqual(overflow.metricsClientWidth);

      const labels = page.locator('.cv-folio-metric-label');
      const labelCount = await labels.count();
      expect(labelCount).toBeGreaterThanOrEqual(3);

      const boxes: Array<{ left: number; right: number; top: number; bottom: number }> = [];
      for (let i = 0; i < labelCount; i++) {
        const box = await labels.nth(i).boundingBox();
        expect(box).not.toBeNull();
        if (box) {
          boxes.push({
            left: box.x,
            right: box.x + box.width,
            top: box.y,
            bottom: box.y + box.height,
          });
        }
      }

      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i];
          const b = boxes[j];
          const overlaps =
            a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
          expect(overlaps).toBe(false);
        }
      }

      await page.keyboard.press('Escape');
      await expect(dialog).not.toBeVisible();
    }
  });

  test('keeps modal header, close button, tabs, and opaque CV sticky bar pinned while scrolling on desktop and mobile', async ({
    page,
  }) => {
    const viewports = [
      { name: 'desktop', width: 1440, height: 900 },
      { name: 'mobile', width: 390, height: 844 },
    ] as const;

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');
      await page.waitForSelector('[data-testid="hero-section"]');

      if (vp.name === 'mobile') {
        await page.locator('.mobile-menu-toggle').click();
        const drawerCvLink = page.locator('[data-testid="nav-drawer-cv-link"]');
        await expect(drawerCvLink).toBeVisible();
        await drawerCvLink.click();
      } else {
        await page.locator('[data-testid="hero-cv-link"]').click();
      }

      const dialog = page.locator('[data-testid="playbill-dossier-dialog"]');
      await expect(dialog).toBeVisible();

      // Switch to CV Preview and scroll to bottom of .playbill-panel
      await page.locator('[data-testid="playbill-tab-cv"]').click();
      const cvPanel = page.locator('[data-testid="playbill-panel-cv"]');
      await expect(cvPanel).toBeVisible();

      const cvScrollCheck = await page.evaluate(() => {
        const dlg = document.querySelector<HTMLDialogElement>(
          '[data-testid="playbill-dossier-dialog"]'
        );
        const panel = document.querySelector<HTMLElement>('[data-testid="playbill-panel-cv"]');
        const header = dlg?.querySelector<HTMLElement>('.modal-header');
        const closeBtn = dlg?.querySelector<HTMLElement>('[data-testid="playbill-close-btn"]');
        const tabs = dlg?.querySelector<HTMLElement>('.playbill-tabs');
        const stickyBar = dlg?.querySelector<HTMLElement>('[data-testid="playbill-cv-sticky-bar"]');
        const enBtn = dlg?.querySelector<HTMLElement>('[data-testid="playbill-cv-tab-edition-en"]');
        const downloadBtn = dlg?.querySelector<HTMLElement>(
          '[data-testid="playbill-cv-tab-download"]'
        );

        if (
          !dlg ||
          !panel ||
          !header ||
          !closeBtn ||
          !tabs ||
          !stickyBar ||
          !enBtn ||
          !downloadBtn
        ) {
          return null;
        }

        panel.scrollTop = panel.scrollHeight;

        const dlgRect = dlg.getBoundingClientRect();
        const panelRect = panel.getBoundingClientRect();
        const headerRect = header.getBoundingClientRect();
        const closeRect = closeBtn.getBoundingClientRect();
        const tabsRect = tabs.getBoundingClientRect();
        const stickyRect = stickyBar.getBoundingClientRect();
        const enRect = enBtn.getBoundingClientRect();
        const dlRect = downloadBtn.getBoundingClientRect();
        const stickyBg = getComputedStyle(stickyBar).backgroundColor;

        return {
          dialogScrollTop: dlg.scrollTop,
          panelScrollTop: panel.scrollTop,
          panelScrollable: panel.scrollHeight > panel.clientHeight,
          dlgTop: dlgRect.top,
          dlgBottom: dlgRect.bottom,
          panelTop: panelRect.top,
          panelLeft: panelRect.left,
          panelRight: panelRect.right,
          headerTop: headerRect.top,
          headerBottom: headerRect.bottom,
          headerHeight: headerRect.height,
          closeTop: closeRect.top,
          closeBottom: closeRect.bottom,
          closeHeight: closeRect.height,
          tabsTop: tabsRect.top,
          tabsBottom: tabsRect.bottom,
          tabsHeight: tabsRect.height,
          stickyTop: stickyRect.top,
          stickyBottom: stickyRect.bottom,
          stickyLeft: stickyRect.left,
          stickyRight: stickyRect.right,
          stickyHeight: stickyRect.height,
          stickyBg,
          enTop: enRect.top,
          enHeight: enRect.height,
          dlTop: dlRect.top,
          dlHeight: dlRect.height,
        };
      });

      expect(cvScrollCheck).not.toBeNull();
      if (!cvScrollCheck) continue;

      expect(cvScrollCheck.dialogScrollTop).toBe(0);
      expect(cvScrollCheck.panelScrollable).toBe(true);
      expect(cvScrollCheck.panelScrollTop).toBeGreaterThan(0);

      // Header, close button, tabs, and sticky bar stay inside dialog bounds
      expect(cvScrollCheck.headerTop).toBeGreaterThanOrEqual(cvScrollCheck.dlgTop - 1);
      expect(cvScrollCheck.headerBottom).toBeLessThanOrEqual(cvScrollCheck.dlgBottom + 1);
      expect(cvScrollCheck.headerHeight).toBeGreaterThan(0);

      expect(cvScrollCheck.closeTop).toBeGreaterThanOrEqual(cvScrollCheck.dlgTop - 1);
      expect(cvScrollCheck.closeBottom).toBeLessThanOrEqual(cvScrollCheck.dlgBottom + 1);
      expect(cvScrollCheck.closeHeight).toBeGreaterThanOrEqual(44);

      expect(cvScrollCheck.tabsTop).toBeGreaterThanOrEqual(cvScrollCheck.headerBottom - 1);
      expect(cvScrollCheck.tabsBottom).toBeLessThanOrEqual(cvScrollCheck.dlgBottom + 1);
      expect(cvScrollCheck.tabsHeight).toBeGreaterThanOrEqual(44);

      expect(cvScrollCheck.stickyTop).toBeGreaterThanOrEqual(cvScrollCheck.panelTop - 1);
      expect(cvScrollCheck.stickyTop).toBeLessThanOrEqual(cvScrollCheck.panelTop + 2);
      expect(cvScrollCheck.stickyLeft).toBeLessThanOrEqual(cvScrollCheck.panelLeft + 1);
      expect(cvScrollCheck.stickyBg).toMatch(/^rgb\(/);

      // Touch targets >= 44px
      expect(cvScrollCheck.enHeight).toBeGreaterThanOrEqual(44);
      expect(cvScrollCheck.dlHeight).toBeGreaterThanOrEqual(44);

      // On mobile (<= 640px), edition toggle and download CTA share a single row
      if (vp.name === 'mobile') {
        expect(Math.abs(cvScrollCheck.enTop - cvScrollCheck.dlTop)).toBeLessThanOrEqual(4);
      }

      // Switching to Recruiter Brief resets scroll to top, and scrolling Brief keeps header & tabs pinned
      await page.locator('[data-testid="playbill-tab-brief"]').click();
      const briefPanel = page.locator('[data-testid="playbill-panel-brief"]');
      await expect(briefPanel).toBeVisible();

      const briefInitialScroll = await briefPanel.evaluate((el) => el.scrollTop);
      expect(briefInitialScroll).toBe(0);

      if (vp.name === 'mobile') {
        const briefScrollCheck = await page.evaluate(() => {
          const dlg = document.querySelector<HTMLDialogElement>(
            '[data-testid="playbill-dossier-dialog"]'
          );
          const panel = document.querySelector<HTMLElement>('[data-testid="playbill-panel-brief"]');
          const header = dlg?.querySelector<HTMLElement>('.modal-header');
          const closeBtn = dlg?.querySelector<HTMLElement>('[data-testid="playbill-close-btn"]');
          const tabs = dlg?.querySelector<HTMLElement>('.playbill-tabs');
          if (!dlg || !panel || !header || !closeBtn || !tabs) return null;

          panel.scrollTop = panel.scrollHeight;
          const dlgRect = dlg.getBoundingClientRect();
          const headerRect = header.getBoundingClientRect();
          const closeRect = closeBtn.getBoundingClientRect();
          const tabsRect = tabs.getBoundingClientRect();

          return {
            panelScrollTop: panel.scrollTop,
            dlgTop: dlgRect.top,
            headerTop: headerRect.top,
            closeTop: closeRect.top,
            tabsTop: tabsRect.top,
            headerHeight: headerRect.height,
            tabsHeight: tabsRect.height,
          };
        });

        expect(briefScrollCheck).not.toBeNull();
        if (briefScrollCheck) {
          expect(briefScrollCheck.panelScrollTop).toBeGreaterThan(0);
          expect(briefScrollCheck.headerTop).toBeGreaterThanOrEqual(briefScrollCheck.dlgTop - 1);
          expect(briefScrollCheck.closeTop).toBeGreaterThanOrEqual(briefScrollCheck.dlgTop - 1);
          expect(briefScrollCheck.headerHeight).toBeGreaterThan(0);
          expect(briefScrollCheck.tabsHeight).toBeGreaterThan(0);
        }
      }

      await page.keyboard.press('Escape');
      await expect(dialog).not.toBeVisible();
    }
  });

  test('omits aria-controls on all playbill triggers before mount and sets it once mounted across Cinema, Classic, Mobile, EN, and ES', async ({
    page,
  }) => {
    const playbillTriggerTestIds = [
      'nav-cv-link',
      'nav-drawer-cv-link',
      'hero-cv-link',
      'the-end-cv-link',
      'contact-playbill-btn',
      'footer-playbill-btn',
    ] as const;

    for (const locale of [
      { label: 'en', route: '/' },
      { label: 'es', route: '/?lang=es' },
    ]) {
      // 1. Desktop Cinema initial load
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(locale.route);
      await page.waitForSelector('[data-testid="hero-section"]');

      for (const testId of playbillTriggerTestIds) {
        const trigger = page.locator(`[data-testid="${testId}"]`);
        if ((await trigger.count()) > 0) {
          await expect(trigger).not.toHaveAttribute('aria-controls');
          await expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
        }
      }
      await expectNoSemanticAriaViolations(page, `playbill-initial-cinema-${locale.label}`);

      // 2. Desktop Classic with Contact and Footer hydrated
      const viewToggle = page.locator('.view-mode-toggle');
      if ((await viewToggle.getAttribute('aria-pressed')) === 'true') {
        await viewToggle.click();
      }
      await page.locator('#contact').scrollIntoViewIfNeeded();
      await expect(page.locator('[data-testid="contact-playbill-btn"]')).toBeVisible();
      const footerPlaybillBtn = page.locator('[data-testid="footer-playbill-btn"]');
      await expect(async () => {
        await page
          .locator('[data-testid="footer"]')
          .evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
        await expect(footerPlaybillBtn).toBeVisible({ timeout: 1000 });
      }).toPass({ timeout: 10_000 });
      await footerPlaybillBtn.scrollIntoViewIfNeeded();

      for (const testId of playbillTriggerTestIds) {
        const trigger = page.locator(`[data-testid="${testId}"]`);
        if ((await trigger.count()) > 0) {
          await expect(trigger).not.toHaveAttribute('aria-controls');
          await expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
        }
      }
      await expectNoSemanticAriaViolations(page, `playbill-initial-classic-${locale.label}`);

      // 3. Open playbill from Contact and verify aria-controls mounts cleanly
      await page.locator('[data-testid="contact-playbill-btn"]').click();
      const dialog = page.locator('#playbill-dossier-dialog');
      await expect(dialog).toBeVisible();

      for (const testId of [
        'nav-cv-link',
        'hero-cv-link',
        'contact-playbill-btn',
        'footer-playbill-btn',
      ]) {
        const trigger = page.locator(`[data-testid="${testId}"]`);
        if ((await trigger.count()) > 0) {
          await expect(trigger).toHaveAttribute('aria-controls', 'playbill-dossier-dialog');
        }
      }
      await expectNoSemanticAriaViolations(page, `playbill-open-classic-${locale.label}`);

      await page.keyboard.press('Escape');
      await expect(dialog).not.toBeVisible();

      // 4. Mobile initial load (fresh page so dialog is unmounted)
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(locale.route);
      await page.waitForSelector('[data-testid="hero-section"]');

      for (const testId of playbillTriggerTestIds) {
        const trigger = page.locator(`[data-testid="${testId}"]`);
        if ((await trigger.count()) > 0) {
          await expect(trigger).not.toHaveAttribute('aria-controls');
        }
      }
      await expectNoSemanticAriaViolations(page, `playbill-initial-mobile-${locale.label}`);
    }
  });
});
