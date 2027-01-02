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

  test('About separates .corner-deco and .card-deco without ::after collision, renders fine-line .pattern-deco, and grades .portrait-image by theme', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForSelector('app-hero');

    // Switch to Classic Mode to inspect full background pattern and About section
    const viewToggle = page.locator('.view-mode-toggle');
    if ((await viewToggle.getAttribute('aria-pressed')) === 'true') {
      await viewToggle.click();
    }
    await expect(page.locator('.film-container')).toHaveAttribute('data-view-mode', 'standard');

    // Verify .pattern-deco::before uses repeating-linear-gradient instead of the 40x40 checkerboard
    const patternBg = await page.locator('.film-container.pattern-deco').evaluate((el) => {
      const before = window.getComputedStyle(el, '::before');
      return {
        backgroundImage: before.backgroundImage,
        backgroundSize: before.backgroundSize,
        pointerEvents: before.pointerEvents,
      };
    });
    expect(patternBg.backgroundImage).toContain('repeating-linear-gradient');
    expect(patternBg.backgroundSize).not.toBe('40px 40px');
    expect(patternBg.pointerEvents).toBe('none');

    // Navigate to About section and verify .about-shell::after and .about-card::after do not collide
    await page.locator('[data-testid="hero-scroll-button"]').click();
    await page.waitForSelector('app-about');

    const aboutShell = page.locator('.about-shell');
    const aboutCard = page.locator('.about-card');
    await expect(aboutShell).toBeVisible();
    await expect(aboutCard).toBeVisible();

    const aboutPseudos = await page.evaluate(() => {
      const shell = document.querySelector('.about-shell');
      const card = document.querySelector('.about-card');
      const shellAfter = shell ? window.getComputedStyle(shell, '::after') : null;
      const cardAfter = card ? window.getComputedStyle(card, '::after') : null;
      return {
        shellHasCardClass: shell?.classList.contains('card-deco') ?? true,
        cardHasCornerClass: card?.classList.contains('corner-deco') ?? true,
        shellAfterWidth: shellAfter ? Number.parseFloat(shellAfter.width) : 0,
        shellAfterHeight: shellAfter ? Number.parseFloat(shellAfter.height) : 0,
        shellAfterBg: shellAfter?.backgroundImage ?? '',
        cardAfterHeight: cardAfter ? Number.parseFloat(cardAfter.height) : 0,
        cardAfterBg: cardAfter?.backgroundImage ?? '',
      };
    });

    expect(aboutPseudos.shellHasCardClass).toBe(false);
    expect(aboutPseudos.cardHasCornerClass).toBe(false);
    expect(aboutPseudos.shellAfterWidth).toBeCloseTo(30, 0);
    expect(aboutPseudos.shellAfterHeight).toBeCloseTo(30, 0);
    expect(aboutPseudos.shellAfterBg).toBe('none');
    expect(aboutPseudos.cardAfterHeight).toBeCloseTo(3, 0);
    expect(aboutPseudos.cardAfterBg).toContain('linear-gradient');

    // Verify portrait grading in Sepia, hover reset to none, and Noir monochrome grading
    const portraitFrame = page.locator('.portrait-frame');
    const portraitImg = page.locator('[data-testid="about-portrait-image"]');
    await portraitFrame.scrollIntoViewIfNeeded();
    await expect(portraitImg).toBeVisible();

    const sepiaFilter = await portraitImg.evaluate((el) => window.getComputedStyle(el).filter);
    expect(sepiaFilter).toContain('sepia');

    // Wait for smooth scroll to settle so hover lands on the stationary portrait frame
    await page.waitForTimeout(500);
    await portraitFrame.hover();
    await expect
      .poll(() => portraitImg.evaluate((el) => window.getComputedStyle(el).filter))
      .toBe('none');

    // Move mouse away and switch to Film Noir
    await page.mouse.move(0, 0);
    await page.locator('.noir-toggle').click();
    await expect(page.locator('.film-container')).toHaveAttribute('data-theme', 'noir');

    await expect
      .poll(() => portraitImg.evaluate((el) => window.getComputedStyle(el).filter))
      .toContain('grayscale');

    await portraitFrame.hover();
    await expect
      .poll(() => portraitImg.evaluate((el) => window.getComputedStyle(el).filter))
      .toBe('none');
  });

  test('Corner brackets stack above cards on About/Contact and heading underlines align with dividers across all sections', async ({
    page,
  }) => {
    const sections = [
      'about',
      'experience',
      'projects',
      'skills',
      'education',
      'certifications',
      'contact',
    ] as const;

    const viewports = [
      { name: 'desktop', width: 1440, height: 900 },
      { name: 'mobile', width: 390, height: 844 },
    ] as const;

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');
      await page.waitForSelector('app-hero');

      // Ensure Classic mode so all seven sections can be scrolled and measured in flow
      const viewToggle = page.locator('.view-mode-toggle');
      if (
        (await viewToggle.isVisible()) &&
        (await viewToggle.getAttribute('aria-pressed')) === 'true'
      ) {
        await viewToggle.click();
      }
      await expect(page.locator('.film-container')).toHaveAttribute('data-view-mode', 'standard');

      // Hydrate all deferred sections by scrolling each section into view
      for (const sectionId of sections) {
        await expect
          .poll(
            async () => {
              await page.evaluate((id) => {
                document.getElementById(id)?.scrollIntoView({ behavior: 'instant' });
              }, sectionId);
              return page.locator(`app-${sectionId}`).count();
            },
            { timeout: 15000 }
          )
          .toBe(1);
        await expect(page.locator(`app-${sectionId}`)).toBeVisible();
      }

      // Verify .corner-deco stacking on #about and #contact
      for (const cornerSectionId of ['about', 'contact'] as const) {
        const cornerShell = page.locator(`#${cornerSectionId} .corner-deco`);
        await expect(cornerShell).toBeVisible();

        const bracketStyles = await cornerShell.evaluate((el) => {
          const shell = window.getComputedStyle(el);
          const before = window.getComputedStyle(el, '::before');
          const after = window.getComputedStyle(el, '::after');
          return {
            isolation: shell.isolation,
            beforeZIndex: before.zIndex,
            beforePointerEvents: before.pointerEvents,
            afterZIndex: after.zIndex,
            afterPointerEvents: after.pointerEvents,
          };
        });

        expect(bracketStyles.isolation, `${vp.name} #${cornerSectionId} isolation`).toBe('isolate');
        expect(bracketStyles.beforeZIndex, `${vp.name} #${cornerSectionId} ::before zIndex`).toBe(
          '1'
        );
        expect(
          bracketStyles.beforePointerEvents,
          `${vp.name} #${cornerSectionId} ::before pointerEvents`
        ).toBe('none');
        expect(bracketStyles.afterZIndex, `${vp.name} #${cornerSectionId} ::after zIndex`).toBe(
          '1'
        );
        expect(
          bracketStyles.afterPointerEvents,
          `${vp.name} #${cornerSectionId} ::after pointerEvents`
        ).toBe('none');
      }

      // Verify .section-heading-row::after aligns within 1px of .divider-deco across all 7 sections
      for (const sectionId of sections) {
        const headingRow = page.locator(`#${sectionId} .section-heading-row`);
        const divider = page.locator(`#${sectionId} .divider-deco`).first();
        await expect(headingRow).toBeVisible();
        await expect(divider).toBeVisible();

        const alignment = await page.evaluate((id) => {
          const section = document.getElementById(id);
          const row = section?.querySelector('.section-heading-row');
          const h2 = row?.querySelector('h2');
          const div = section?.querySelector('.divider-deco');
          if (!row || !h2 || !div) {
            return null;
          }

          const rowRect = row.getBoundingClientRect();
          const divRect = div.getBoundingClientRect();
          const rowAfter = window.getComputedStyle(row, '::after');
          const h2After = window.getComputedStyle(h2, '::after');
          const afterWidth = Number.parseFloat(rowAfter.width);
          const afterHeight = Number.parseFloat(rowAfter.height);
          const afterLeft = Number.parseFloat(rowAfter.left);
          const translateX =
            rowAfter.transform && rowAfter.transform !== 'none'
              ? new DOMMatrix(rowAfter.transform).m41
              : 0;
          const afterCenterX = rowRect.left + afterLeft + translateX + afterWidth / 2;
          const dividerCenterX = divRect.left + divRect.width / 2;

          return {
            h2AfterContent: h2After.content,
            rowAfterContent: rowAfter.content,
            afterWidth,
            afterHeight,
            offsetPx: Math.abs(afterCenterX - dividerCenterX),
          };
        }, sectionId);

        expect(alignment, `${vp.name} #${sectionId} alignment metrics`).not.toBeNull();
        expect(alignment?.h2AfterContent, `${vp.name} #${sectionId} h2::after content`).toBe(
          'none'
        );
        expect(
          alignment?.rowAfterContent,
          `${vp.name} #${sectionId} .section-heading-row::after content`
        ).not.toBe('none');
        expect(alignment?.afterWidth ?? 0, `${vp.name} #${sectionId} underline width`).toBeCloseTo(
          60,
          0
        );
        expect(
          alignment?.afterHeight ?? 0,
          `${vp.name} #${sectionId} underline height`
        ).toBeCloseTo(2, 0);
        expect(
          alignment?.offsetPx ?? Number.POSITIVE_INFINITY,
          `${vp.name} #${sectionId} underline offset from .divider-deco`
        ).toBeLessThanOrEqual(1);
      }
    }
  });

  test('Classic Mode sizes app-contact.cinema-slide naturally without blank gap above footer across viewports', async ({
    page,
  }) => {
    const viewports = [
      { name: 'desktop', width: 1440, height: 900 },
      { name: 'tablet', width: 768, height: 1024 },
      { name: 'mobile', width: 390, height: 844 },
    ] as const;

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/#contact');

      const viewToggle = page.locator('.view-mode-toggle');
      if (
        (await viewToggle.isVisible()) &&
        (await viewToggle.getAttribute('aria-pressed')) === 'true'
      ) {
        await viewToggle.click();
      }

      await expect(page.locator('.film-container')).toHaveAttribute('data-view-mode', 'standard');
      await page.waitForSelector('app-contact');

      const contactSection = page.locator('#contact');
      await contactSection.scrollIntoViewIfNeeded();
      await expect(contactSection).toBeVisible();

      const footer = page.locator('[data-testid="footer"]');
      await expect(async () => {
        await footer.evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
        await expect(page.locator('app-footer')).toBeAttached({ timeout: 1000 });
      }).toPass({ timeout: 10_000 });
      await expect(footer).toBeVisible();

      const metrics = await page.evaluate(() => {
        const host = document.querySelector<HTMLElement>('app-contact.cinema-slide');
        const section = document.querySelector<HTMLElement>('#contact');
        const footerEl = document.querySelector<HTMLElement>('[data-testid="footer"]');
        if (!host || !section || !footerEl) return null;

        const hostStyle = window.getComputedStyle(host);
        const sectionStyle = window.getComputedStyle(section);
        const footerStyle = window.getComputedStyle(footerEl);
        const hostRect = host.getBoundingClientRect();
        const sectionRect = section.getBoundingClientRect();
        const footerRect = footerEl.getBoundingClientRect();

        return {
          hostDisplay: hostStyle.display,
          hostMinHeight: hostStyle.minHeight,
          sectionMinHeight: sectionStyle.minHeight,
          hostHeight: hostRect.height,
          sectionHeight: sectionRect.height,
          footerMarginTop: Number.parseFloat(footerStyle.marginTop),
          footerGap: footerRect.top - sectionRect.bottom,
        };
      });

      expect(metrics, `${vp.name}: contact and footer elements should exist`).not.toBeNull();
      expect(metrics?.hostDisplay, `${vp.name}: host remains a block container`).toBe('block');
      expect(
        Math.abs((metrics?.hostHeight ?? 0) - (metrics?.sectionHeight ?? 0)),
        `${vp.name}: app-contact host height should match #contact height`
      ).toBeLessThanOrEqual(2);
      expect(
        metrics?.hostMinHeight === 'auto' ||
          Number.parseFloat(metrics?.hostMinHeight ?? 'NaN') === 0,
        `${vp.name}: app-contact host should not retain a min-height viewport floor (got ${metrics?.hostMinHeight})`
      ).toBe(true);
      expect(
        metrics?.sectionMinHeight === 'auto' ||
          Number.parseFloat(metrics?.sectionMinHeight ?? 'NaN') === 0,
        `${vp.name}: #contact section should not retain a min-height viewport floor (got ${metrics?.sectionMinHeight})`
      ).toBe(true);
      expect(
        metrics?.footerGap ?? Number.POSITIVE_INFINITY,
        `${vp.name}: no blank gap beyond footer margin-top between #contact and footer`
      ).toBeGreaterThanOrEqual(-1);
      expect(
        metrics?.footerGap ?? Number.POSITIVE_INFINITY,
        `${vp.name}: no blank gap beyond footer margin-top between #contact and footer`
      ).toBeLessThanOrEqual((metrics?.footerMarginTop ?? 32) + 4);

      const footerControl = footer.locator('[data-testid="footer-back-to-top"]');
      await footerControl.focus();
      await expect(footerControl).toBeFocused();
      await expect(footerControl).toBeInViewport();
    }
  });

  test('Desktop Cinema Mode Reel 08 fills projected stage height and keeps footer links hidden', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.waitForSelector('.cinema-screen-header');
    await expect(page.locator('.film-container')).toHaveAttribute('data-view-mode', 'cinema');

    await page.keyboard.press('8');
    await expect(page.locator('.screen-indicator')).toContainText(/REEL 08 \/ 09.*CONTACT/i);
    await expect(page.locator('app-contact')).toBeVisible();

    const cinemaMetrics = await page.evaluate(() => {
      const viewport = document.querySelector<HTMLElement>('.cinema-screen-viewport');
      const slide = document.querySelector<HTMLElement>('app-contact.cinema-slide');
      if (!viewport || !slide) return null;

      return {
        viewportHeight: viewport.clientHeight,
        slideHeight: slide.getBoundingClientRect().height,
        slideDisplay: window.getComputedStyle(slide).display,
      };
    });

    expect(cinemaMetrics).not.toBeNull();
    expect(cinemaMetrics?.slideDisplay).toBe('block');
    expect(cinemaMetrics?.slideHeight ?? 0).toBeGreaterThanOrEqual(
      (cinemaMetrics?.viewportHeight ?? 1) - 1
    );

    await expect(page.locator('[data-testid="footer"]')).toBeHidden();
    await expect(page.locator('[data-testid="footer-back-to-top"]')).toBeHidden();
  });

  test('Hero proof arrow stays bound to the trailing label word without orphan wrapping across viewports and locales', async ({
    page,
  }) => {
    const viewports = [
      { name: 'mobile', width: 390, height: 844 },
      { name: 'tablet', width: 768, height: 1024 },
      { name: 'desktop', width: 1440, height: 900 },
    ] as const;
    const locales = ['en', 'es'] as const;

    for (const locale of locales) {
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto('/');
      await page.evaluate((targetLocale) => {
        window.localStorage.setItem('portfolio_locale', targetLocale);
      }, locale);

      for (const vp of viewports) {
        await page.setViewportSize({ width: vp.width, height: vp.height });
        await page.goto('/');
        await expect(page.locator('html')).toHaveAttribute('lang', locale);

        const proofStrip = page.locator('[data-testid="hero-proof-strip"]');
        await expect(proofStrip).toBeVisible();

        const layoutMetrics = await proofStrip.evaluate((strip) => {
          const labels = Array.from(strip.querySelectorAll<HTMLElement>('.hero-proof-label'));
          const items = labels.map((label) => {
            const btn = label.closest<HTMLElement>('.hero-proof-btn');
            const tail = label.querySelector<HTMLElement>('.hero-proof-label-tail');
            const arrow = label.querySelector<HTMLElement>('.hero-proof-arrow');
            if (!btn || !tail || !arrow) {
              return null;
            }

            // Collect client rects of the trailing word text node(s) inside .hero-proof-label-tail
            const textRects: DOMRect[] = [];
            for (const node of Array.from(tail.childNodes)) {
              if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) {
                const range = document.createRange();
                range.selectNodeContents(node);
                for (const rect of Array.from(range.getClientRects())) {
                  if (rect.width > 0 && rect.height > 0) {
                    textRects.push(rect);
                  }
                }
              }
            }

            const lastTextRect = textRects[textRects.length - 1];
            const arrowRect = arrow.getBoundingClientRect();
            const tailRect = tail.getBoundingClientRect();
            if (!lastTextRect) {
              return null;
            }

            const lastTextCenterY = lastTextRect.top + lastTextRect.height / 2;
            const arrowCenterY = arrowRect.top + arrowRect.height / 2;

            return {
              text: label.textContent?.trim() ?? '',
              yCenterOffset: Math.abs(arrowCenterY - lastTextCenterY),
              yTopOffset: Math.abs(arrowRect.top - lastTextRect.top),
              arrowLeft: arrowRect.left,
              lastTextRight: lastTextRect.right,
              tailHeight: tailRect.height,
              lastTextHeight: lastTextRect.height,
              btnScrollWidth: btn.scrollWidth,
              btnClientWidth: btn.clientWidth,
            };
          });

          return {
            stripScrollWidth: strip.scrollWidth,
            stripClientWidth: strip.clientWidth,
            items,
          };
        });

        expect(
          layoutMetrics.stripScrollWidth,
          `${locale} ${vp.name}: .hero-proof-strip should not overflow horizontally`
        ).toBeLessThanOrEqual(layoutMetrics.stripClientWidth + 1);
        expect(layoutMetrics.items.length, `${locale} ${vp.name}: expected 3 proof metrics`).toBe(
          3
        );

        for (const item of layoutMetrics.items) {
          expect(item, `${locale} ${vp.name}: metric geometry should exist`).not.toBeNull();
          if (!item) continue;

          expect(
            item.yCenterOffset,
            `${locale} ${vp.name} "${item.text}": arrow vertical center should align with trailing word`
          ).toBeLessThanOrEqual(4);
          expect(
            item.yTopOffset,
            `${locale} ${vp.name} "${item.text}": arrow should not wrap onto an orphan line`
          ).toBeLessThanOrEqual(6);
          expect(
            item.arrowLeft,
            `${locale} ${vp.name} "${item.text}": arrow should sit to the right of trailing word`
          ).toBeGreaterThanOrEqual(item.lastTextRight - 1);
          expect(
            item.btnScrollWidth,
            `${locale} ${vp.name} "${item.text}": proof button should not overflow horizontally`
          ).toBeLessThanOrEqual(item.btnClientWidth + 1);
        }
      }
    }
  });

  test('Experience film tokens restore Noir contrast and mobile 390x844 renders clean reel labels and two-row clapperboard in EN and ES', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#experience');
    await page.waitForSelector('app-experience');

    const experienceSection = page.locator('[data-testid="experience-section"]');
    await expect(experienceSection).toBeVisible();

    const firstSlate = page.locator('.frame-slate').first();
    const filmStrip = page.locator('.film-strip').first();
    await firstSlate.scrollIntoViewIfNeeded();
    await expect(firstSlate).toBeVisible();

    // Sepia theme: sprockets and clapperboard stripes stay #f5e6d3 (rgb(245, 230, 211))
    const sepiaColors = await page.evaluate(() => {
      const strip = document.querySelector('.film-strip');
      const slate = document.querySelector('.frame-slate');
      return {
        stripBg: strip ? window.getComputedStyle(strip).backgroundImage : '',
        slateBg: slate ? window.getComputedStyle(slate).backgroundImage : '',
      };
    });
    expect(sepiaColors.stripBg).toContain('rgb(245, 230, 211)');
    expect(sepiaColors.slateBg).toContain('rgb(245, 230, 211)');

    // Toggle Film Noir theme
    await page.locator('.noir-toggle').click();
    await expect(page.locator('.film-container')).toHaveAttribute('data-theme', 'noir');

    const noirColors = await page.evaluate(() => {
      const strip = document.querySelector('.film-strip');
      const slate = document.querySelector('.frame-slate');
      return {
        stripBg: strip ? window.getComputedStyle(strip).backgroundImage : '',
        slateBg: slate ? window.getComputedStyle(slate).backgroundImage : '',
      };
    });
    expect(noirColors.stripBg).toContain('rgb(143, 135, 120)');
    expect(noirColors.slateBg).toContain('rgb(112, 107, 97)');
    await expect(filmStrip).toBeVisible();

    // Check mobile 390x844 geometry in both English and Spanish
    for (const locale of ['en', 'es'] as const) {
      if (locale === 'es') {
        await page.evaluate(() => {
          window.localStorage.setItem('portfolio_locale', 'es');
        });
        await page.reload();
        await page.waitForSelector('app-experience');
        await expect(page.locator('html')).toHaveAttribute('lang', 'es');
        await expect(
          page.locator('[data-testid="experience-current-badge"]').first()
        ).toContainText('DESTACADO');
      } else {
        await expect(
          page.locator('[data-testid="experience-current-badge"]').first()
        ).toContainText('HEADLINER');
      }

      const mobileGeometry = await page.evaluate(() => {
        const careerArcTitle = document.querySelector('[data-testid="career-arc-title"]');
        const titleRange = careerArcTitle ? document.createRange() : null;
        if (careerArcTitle && titleRange) {
          titleRange.selectNodeContents(careerArcTitle);
        }
        const careerArcTitleLines = titleRange ? titleRange.getClientRects().length : 0;

        const slate = document.querySelector('.frame-slate');
        const take = slate?.querySelector('.slate-take');
        const scene = slate?.querySelector('.slate-scene');
        const badge = slate?.querySelector('[data-testid="experience-current-badge"]');

        const lineCountOf = (el: Element | null | undefined) => {
          if (!el) return 0;
          const range = document.createRange();
          range.selectNodeContents(el);
          return range.getClientRects().length;
        };

        return {
          careerArcTitleText: careerArcTitle?.textContent?.trim() ?? '',
          careerArcTitleLines,
          takeRect: take?.getBoundingClientRect().toJSON() ?? null,
          sceneRect: scene?.getBoundingClientRect().toJSON() ?? null,
          badgeRect: badge?.getBoundingClientRect().toJSON() ?? null,
          takeLines: lineCountOf(take),
          sceneLines: lineCountOf(scene),
        };
      });

      expect(
        mobileGeometry.careerArcTitleText.length,
        `${locale}: expected 35mm career arc header title`
      ).toBeGreaterThan(0);
      expect(
        mobileGeometry.careerArcTitleLines,
        `${locale}: career arc title "${mobileGeometry.careerArcTitleText}" should not wrap into orphan tokens`
      ).toBe(1);

      expect(mobileGeometry.takeLines, `${locale}: TAKE label should not wrap`).toBe(1);
      expect(mobileGeometry.sceneLines, `${locale}: SCENE label should not wrap`).toBe(1);
      expect(mobileGeometry.takeRect).not.toBeNull();
      expect(mobileGeometry.sceneRect).not.toBeNull();
      expect(mobileGeometry.badgeRect).not.toBeNull();

      if (mobileGeometry.takeRect && mobileGeometry.sceneRect && mobileGeometry.badgeRect) {
        // Row 1: TAKE and SCENE aligned on top row with clear horizontal separation
        expect(Math.abs(mobileGeometry.takeRect.top - mobileGeometry.sceneRect.top)).toBeLessThan(
          5
        );
        expect(mobileGeometry.sceneRect.left).toBeGreaterThanOrEqual(
          mobileGeometry.takeRect.right + 6
        );
        // Row 2: HEADLINER / DESTACADO badge sits cleanly below Row 1 without colliding with SCENE
        expect(mobileGeometry.badgeRect.top).toBeGreaterThanOrEqual(
          Math.max(mobileGeometry.takeRect.bottom, mobileGeometry.sceneRect.bottom) + 4
        );
      }
    }
  });
});
