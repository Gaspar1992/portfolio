import { expect, test } from '@playwright/test';

/**
 * E2E Regression Tests: Art Deco Polish, Noir Assets, Mobile Skills,
 * Archive Descriptions, Reduced Motion, and Multi-Page Print Styles.
 */
test.describe('Visual Polish, Noir Assets, Motion & Print Regressions', () => {
  test('Experience .frame-card::before and ::after render symmetric diamonds without .card-deco::after collision', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/#experience');
    await page.waitForSelector('app-experience');

    const firstCard = page.locator('.frame-card').first();
    await firstCard.scrollIntoViewIfNeeded();
    await expect(firstCard).toBeVisible();

    const pseudoGeometry = await firstCard.evaluate((el) => {
      const before = window.getComputedStyle(el, '::before');
      const after = window.getComputedStyle(el, '::after');
      return {
        before: {
          width: Number.parseFloat(before.width),
          height: Number.parseFloat(before.height),
          left: before.left,
          right: before.right,
          backgroundImage: before.backgroundImage,
        },
        after: {
          width: Number.parseFloat(after.width),
          height: Number.parseFloat(after.height),
          left: after.left,
          right: after.right,
          backgroundImage: after.backgroundImage,
        },
      };
    });

    // Both diamonds should be ~0.7rem (11.2px) square, not a 3px-tall linear-gradient bar
    expect(pseudoGeometry.before.width).toBeGreaterThan(8);
    expect(pseudoGeometry.before.height).toBeGreaterThan(8);
    expect(Math.abs(pseudoGeometry.before.width - pseudoGeometry.before.height)).toBeLessThan(1);

    expect(pseudoGeometry.after.width).toBeGreaterThan(8);
    expect(pseudoGeometry.after.height).toBeGreaterThan(8);
    expect(Math.abs(pseudoGeometry.after.width - pseudoGeometry.after.height)).toBeLessThan(1);
    expect(pseudoGeometry.after.backgroundImage).toBe('none');
  });

  test('Film Noir renders native inline SVG blueprints for all 3 featured projects without .diagram-auto-noir and styles .diploma', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');
    await page.waitForSelector('[data-testid="projects-section"]', { state: 'attached' });
    await page.locator('a[href="#projects"]:not(.skip-link)').first().click();
    await page.waitForSelector('app-projects');

    // Switch to Film Noir and ensure Projects reel is active (hydration can shift Cinema scroll)
    await page.locator('.noir-toggle').click();
    await expect(page.locator('.film-container')).toHaveAttribute('data-theme', 'noir');
    await page.getByRole('button', { name: 'Go to Reel 04: Projects' }).click();
    await expect(page.locator('.screen-indicator')).toContainText('PROJECTS');

    const tabs = page.locator('[data-testid="project-tab"]');
    await expect(tabs).toHaveCount(3);

    const expectedVariants = ['worker-sandbox', 'nx-monorepo', 'agentic-mcp'] as const;

    for (let i = 0; i < expectedVariants.length; i++) {
      await tabs.nth(i).click();
      const preview = page.locator('[data-testid="project-preview"]');
      const blueprint = preview.locator('[data-testid="project-blueprint"]');
      const blueprintSvg = preview.locator('[data-testid="blueprint-svg"]');

      await expect(blueprint).toBeVisible();
      await expect(blueprint).toHaveAttribute('data-variant', expectedVariants[i]);
      await expect(blueprintSvg).toBeVisible();
      await expect(blueprintSvg).not.toHaveClass(/diagram-auto-noir/);
      await expect(preview.locator('.diagram-auto-noir')).toHaveCount(0);
      await expect(blueprint.locator('[data-testid="blueprint-layer"]')).toHaveCount(3);

      // Ensure the inline SVG blueprint renders with non-zero geometry
      await expect
        .poll(() =>
          blueprintSvg.evaluate((svg) => {
            const rect = svg.getBoundingClientRect();
            return Math.min(rect.width, rect.height);
          })
        )
        .toBeGreaterThan(0);
    }

    // Verify Education .diploma in Noir mode uses dark surface + gold parchment stripe
    await page.locator('a[href="#education"]:not(.skip-link)').first().click();
    await page.waitForSelector('app-education');
    const diploma = page.locator('.diploma').first();
    await diploma.scrollIntoViewIfNeeded();
    await expect(diploma).toBeVisible();

    const diplomaBg = await diploma.evaluate((el) => window.getComputedStyle(el).backgroundImage);
    expect(diplomaBg).toContain('repeating-linear-gradient');
    expect(diplomaBg).toContain('201, 169, 98');
  });

  test('Mobile Skills (390px) separates PREMIERE from dotted border and centers LEADING ROLES', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#skills');
    await page.waitForSelector('app-skills');

    const skillsSection = page.locator('[data-testid="skills-section"]');
    await skillsSection.scrollIntoViewIfNeeded();
    await expect(skillsSection).toBeVisible();

    const headlinerBtn = page.locator('.skill-marquee.headliner').first();
    await expect(headlinerBtn).toBeVisible();

    const headlinerMetrics = await headlinerBtn.evaluate((el) => {
      const style = window.getComputedStyle(el);
      const after = window.getComputedStyle(el, '::after');
      const meta = el.querySelector('.skill-meta');
      const btnRect = el.getBoundingClientRect();
      const metaRect = meta?.getBoundingClientRect();
      return {
        paddingBottom: Number.parseFloat(style.paddingBottom),
        afterBottom: Number.parseFloat(after.bottom),
        afterPaddingLeft: Number.parseFloat(after.paddingLeft),
        afterHeight: Number.parseFloat(after.height),
        metaBottomGap: metaRect ? btnRect.bottom - metaRect.bottom : 0,
      };
    });

    // PREMIERE sits at 0.65rem (~10.4px) above the bottom edge, clear of the 4px dotted border
    expect(headlinerMetrics.afterBottom).toBeGreaterThanOrEqual(9);
    expect(headlinerMetrics.afterPaddingLeft).toBeGreaterThan(0);
    // Padding bottom is 2.4rem (~38.4px), keeping .skill-meta above PREMIERE
    expect(headlinerMetrics.paddingBottom).toBeGreaterThanOrEqual(36);
    expect(headlinerMetrics.metaBottomGap).toBeGreaterThan(
      headlinerMetrics.afterBottom + headlinerMetrics.afterHeight
    );

    // LEADING ROLES subtitle uses reduced 0.22em letter-spacing and centered text at 390px
    const subtitleStyles = await page
      .locator('.skills-group-headliners .skills-subtitle')
      .evaluate((el) => {
        const sub = window.getComputedStyle(el);
        const textEl = el.querySelector('.subtitle-text');
        const textStyle = textEl ? window.getComputedStyle(textEl) : null;
        return {
          letterSpacing: Number.parseFloat(sub.letterSpacing),
          fontSize: Number.parseFloat(sub.fontSize),
          textAlign: textStyle?.textAlign,
        };
      });

    expect(subtitleStyles.textAlign).toBe('center');
    // 0.22em at 0.9rem (~14.4px) is ~3.17px (previously 0.45em was ~6.48px)
    expect(subtitleStyles.letterSpacing / subtitleStyles.fontSize).toBeLessThan(0.3);
  });

  test('Projects archive descriptions render unclipped without mid-word line-clamp truncation', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/#projects');
    await page.waitForSelector('app-projects');

    const archiveToggle = page.locator('[data-testid="projects-archive-toggle"]');
    await archiveToggle.scrollIntoViewIfNeeded();
    await archiveToggle.click();

    const descriptions = page.locator('[data-testid="archive-project-description"]');
    await expect(descriptions).toHaveCount(3);

    const clippingResults = await descriptions.evaluateAll((els) =>
      els.map((el) => ({
        scrollHeight: el.scrollHeight,
        clientHeight: el.clientHeight,
        overflow: window.getComputedStyle(el).overflow,
      }))
    );

    for (const item of clippingResults) {
      expect(item.overflow).not.toBe('hidden');
      expect(item.scrollHeight).toBeLessThanOrEqual(item.clientHeight + 1);
    }
  });

  test('prefers-reduced-motion zeroes global transitions while preserving expanded chevron rotation', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/#projects');
    await page.waitForSelector('app-projects');

    const motionStyles = await page.evaluate(() => {
      const btn = document.querySelector('.btn-deco') ?? document.querySelector('button');
      const section = document.querySelector('section');
      const html = document.documentElement;
      return {
        scrollBehavior: window.getComputedStyle(html).scrollBehavior,
        btnTransitionDuration: btn ? window.getComputedStyle(btn).transitionDuration : null,
        sectionTransitionDuration: section
          ? window.getComputedStyle(section).transitionDuration
          : null,
      };
    });

    expect(motionStyles.scrollBehavior).toBe('auto');
    expect(Number.parseFloat(motionStyles.btnTransitionDuration ?? '1')).toBeCloseTo(0.00001, 6);
    expect(Number.parseFloat(motionStyles.sectionTransitionDuration ?? '1')).toBeCloseTo(
      0.00001,
      6
    );

    // Expand archive and confirm chevron stays rotated 180deg under reduced motion
    const archiveToggle = page.locator('[data-testid="projects-archive-toggle"]');
    await archiveToggle.scrollIntoViewIfNeeded();
    await archiveToggle.click();

    await expect
      .poll(() =>
        page
          .locator('[data-testid="projects-archive-toggle"] .disclosure-chevron.expanded')
          .evaluate((el) => window.getComputedStyle(el).transform)
      )
      .toContain('matrix(-1,');
  });

  test('Print media emulation renders multi-page flow and hides chrome in both Cinema and Classic modes', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');
    await page.waitForSelector('app-hero');

    // Hydrate sections so full document height is measurable
    for (const hash of ['about', 'experience', 'skills', 'education', 'projects']) {
      await page.locator(`a[href="#${hash}"]:not(.skip-link)`).first().click();
      await page.waitForSelector(`app-${hash}`);
    }

    // Verify Cinema Mode print emulation
    await expect(page.locator('.film-container')).toHaveAttribute('data-view-mode', 'cinema');
    await page.emulateMedia({ media: 'print' });

    const cinemaPrintState = await page.evaluate(() => {
      const container = document.querySelector('.film-container.snap-container');
      const frame = document.querySelector('.cinema-screen-frame');
      const viewport = document.querySelector('.cinema-screen-viewport');
      const nav = document.querySelector('app-navigation');
      const stageEnv = document.querySelector('.cinema-stage-environment');
      return {
        containerPosition: container ? window.getComputedStyle(container).position : null,
        containerOverflowY: container ? window.getComputedStyle(container).overflowY : null,
        frameTransform: frame ? window.getComputedStyle(frame).transform : null,
        frameOverflow: frame ? window.getComputedStyle(frame).overflow : null,
        viewportOverflow: viewport ? window.getComputedStyle(viewport).overflow : null,
        navDisplay: nav ? window.getComputedStyle(nav).display : null,
        stageEnvDisplay: stageEnv ? window.getComputedStyle(stageEnv).display : null,
        documentScrollHeight: document.documentElement.scrollHeight,
      };
    });

    expect(cinemaPrintState.containerPosition).toBe('static');
    expect(cinemaPrintState.containerOverflowY).toBe('visible');
    expect(cinemaPrintState.frameTransform).toBe('none');
    expect(cinemaPrintState.frameOverflow).toBe('visible');
    expect(cinemaPrintState.viewportOverflow).toBe('visible');
    expect(cinemaPrintState.navDisplay).toBe('none');
    expect(cinemaPrintState.stageEnvDisplay).toBe('none');
    expect(cinemaPrintState.documentScrollHeight).toBeGreaterThan(1800);

    // Switch back to screen, toggle to Classic Mode, then emulate print again
    await page.emulateMedia({ media: 'screen' });
    await page.locator('.view-mode-toggle').click();
    await expect(page.locator('.film-container')).toHaveAttribute('data-view-mode', 'standard');

    await page.emulateMedia({ media: 'print' });
    const classicPrintState = await page.evaluate(() => {
      const container = document.querySelector('.film-container.snap-container');
      const nav = document.querySelector('app-navigation');
      return {
        containerOverflowY: container ? window.getComputedStyle(container).overflowY : null,
        navDisplay: nav ? window.getComputedStyle(nav).display : null,
        documentScrollHeight: document.documentElement.scrollHeight,
      };
    });

    expect(classicPrintState.containerOverflowY).toBe('visible');
    expect(classicPrintState.navDisplay).toBe('none');
    expect(classicPrintState.documentScrollHeight).toBeGreaterThan(1800);
  });
});
