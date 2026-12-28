import { expect, test } from '@playwright/test';

/**
 * E2E Responsive Design Tests
 * Verifies mobile and desktop layouts work correctly
 */

test.describe('Responsive Design E2E Tests', () => {
  test('hero section should adapt to mobile viewport', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 }); // iPhone SE
    await page.goto('/');

    // Hero section should be visible using data-testid
    const heroSection = page.locator('[data-testid="hero-section"]');
    await expect(heroSection).toBeVisible();

    // Title should still be readable
    const title = page.locator('h1');
    await expect(title).toBeVisible();

    // Buttons should be accessible using data-testid
    const buttons = page.locator('[data-testid="hero-actions"] button');
    await expect(buttons.first()).toBeVisible();
  });

  test('grid layouts should stack on mobile', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/#projects');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000); // Wait for lazy loading

    // Project grid should be visible using data-testid
    const projectsSection = page.locator('[data-testid="projects-section"]');
    await expect(projectsSection).toBeVisible();

    // Check that grid adapts (cards should still be visible) using data-testid
    const projectCards = page.locator('[data-testid="project-card"]');
    await expect(projectCards.first()).toBeVisible();
  });

  test('navigation should work on tablet viewport', async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 }); // iPad
    await page.goto('/');

    // All sections should be navigable
    for (const sectionId of [
      'about',
      'experience',
      'skills',
      'projects',
      'education',
      'certifications',
      'contact',
    ]) {
      const link = page.locator(`a[href="#${sectionId}"]:not(.skip-link)`).first();
      if (await link.isVisible().catch(() => false)) {
        await link.click();
        await expect(page.locator(`section#${sectionId}`)).toBeInViewport();
      }
    }
  });

  test('desktop layout should show full navigation', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 720 }); // Desktop
    await page.goto('/');

    // Hero section should be visible
    const heroSection = page.locator('[data-testid="hero-section"]');
    await expect(heroSection).toBeVisible();

    // Navigation should be visible
    const mainNav = page.locator('nav[aria-label="Main navigation"]');
    await expect(mainNav).toBeVisible();

    // Switch to Classic mode to verify full-width desktop container
    const toggle = page.locator('.view-mode-toggle');
    await toggle.click();
    await expect(page.locator('.film-container')).toHaveAttribute('data-view-mode', 'standard');
    await page.waitForTimeout(400);

    // Content should use full width
    const container = page.locator('.container').first();
    const width = await container.evaluate((el) => el.getBoundingClientRect().width);
    expect(width).toBeGreaterThan(740);
  });

  test('skills grid should be responsive', async ({ page }) => {
    // Mobile: 1 column
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/#skills');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000); // Wait for lazy loading

    let skillsSection = page.locator('[data-testid="skills-section"]');
    await expect(skillsSection).toBeVisible();

    // Wait for skills to load
    await page.waitForSelector('[data-testid="skill-item"]', { timeout: 5000 });

    const mobileSkillItems = await page.locator('[data-testid="skill-item"]').count();
    expect(mobileSkillItems).toBeGreaterThan(0);

    // Desktop: 3 columns
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.reload();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);

    skillsSection = page.locator('[data-testid="skills-section"]');
    await expect(skillsSection).toBeVisible();

    const desktopSkillItems = await page.locator('[data-testid="skill-item"]').count();
    expect(desktopSkillItems).toBeGreaterThan(0);
  });

  test('education grid should adapt to viewport', async ({ page }) => {
    // Mobile
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/#education');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000); // Wait for lazy loading

    const educationSection = page.locator('[data-testid="education-section"]');
    await expect(educationSection).toBeVisible();

    // Check education cards are visible using data-testid
    const eduCards = page.locator('[data-testid="education-card"]');
    await expect(eduCards.first()).toBeVisible();

    // Desktop
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.reload();
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);

    await expect(page.locator('[data-testid="education-section"]')).toBeVisible();
    await expect(page.locator('[data-testid="education-card"]').first()).toBeVisible();
  });

  test('footer should be visible on all viewports', async ({ page }) => {
    const viewports = [
      { width: 375, height: 667, name: 'mobile' },
      { width: 768, height: 1024, name: 'tablet' },
      { width: 1280, height: 720, name: 'desktop' },
    ];

    for (const viewport of viewports) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto('/#contact');
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(500);

      // In desktop Cinema Mode, switch to Classic Mode to verify .footer-section
      if (viewport.name === 'desktop') {
        const toggle = page.locator('.view-mode-toggle');
        const pressed = await toggle.getAttribute('aria-pressed');
        if (pressed === 'true') {
          await toggle.click();
        }
      }

      // Scroll to bottom to ensure footer is visible
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(300);

      // Use data-testid for footer
      const footer = page.locator('[data-testid="footer"]');
      await expect(footer).toBeVisible();
      await expect(footer).toContainText('THE END');
    }
  });

  test('images should be responsive', async ({ page }) => {
    await page.goto('/#about');

    // Use data-testid for portrait image
    const portraitImage = page.locator(
      '[data-testid="about-portrait-image"], [data-testid="about-portrait-placeholder"]'
    );

    // Check if image exists and is responsive
    if (await portraitImage.isVisible().catch(() => false)) {
      const mobileViewport = { width: 375, height: 667 };
      const desktopViewport = { width: 1280, height: 720 };

      // Mobile size
      await page.setViewportSize(mobileViewport);
      await page.reload();
      await page.waitForLoadState('networkidle');

      const mobileWidth = await portraitImage.evaluate((el) => el.getBoundingClientRect().width);
      expect(mobileWidth).toBeLessThanOrEqual(375);

      // Desktop size
      await page.setViewportSize(desktopViewport);
      await page.reload();
      await page.waitForLoadState('networkidle');

      const desktopWidth = await portraitImage.evaluate((el) => el.getBoundingClientRect().width);
      expect(desktopWidth).toBeGreaterThan(100);
    }
  });

  test('hero scroll indicator should not overlap Explore Projects button and hides keyboard toggle on 390x844 mobile', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.waitForSelector('[data-testid="hero-projects-link"]');

    await expect(page.locator('[data-testid="hero-actions"] > *')).toHaveCount(2);
    const projectsBtn = page.locator('[data-testid="hero-projects-link"]');
    const scrollIndicator = page.locator('[data-testid="hero-scroll-button"]');

    await expect(projectsBtn).toBeVisible();
    await expect(scrollIndicator).toBeVisible();

    const position = await scrollIndicator.evaluate((el) => window.getComputedStyle(el).position);
    expect(position).toBe('static');

    const projectsBox = await projectsBtn.boundingBox();
    const indicatorBox = await scrollIndicator.boundingBox();
    expect(projectsBox).not.toBeNull();
    expect(indicatorBox).not.toBeNull();
    if (projectsBox && indicatorBox) {
      expect(indicatorBox.y).toBeGreaterThanOrEqual(projectsBox.y + projectsBox.height);
    }

    // Floating keyboard toggle button must stay hidden on mobile so it never overlaps Explore Projects
    await expect(page.locator('button.keyboard-toggle')).toBeHidden();
  });

  test('hero scroll button should not overlap CTAs in Classic Mode at 1280x800 and navigates to #about', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForSelector('[data-testid="hero-projects-link"]');

    // Switch to Classic Mode
    const viewToggle = page.locator('.view-mode-toggle');
    if ((await viewToggle.getAttribute('aria-pressed')) === 'true') {
      await viewToggle.click();
    }
    await expect(page.locator('.film-container')).toHaveAttribute('data-view-mode', 'standard');

    const cvLink = page.locator('[data-testid="hero-cv-link"]');
    const projectsBtn = page.locator('[data-testid="hero-projects-link"]');
    const scrollBtn = page.locator('[data-testid="hero-scroll-button"]');

    await expect(cvLink).toBeVisible();
    await expect(projectsBtn).toBeVisible();
    await expect(scrollBtn).toBeVisible();
    await expect(scrollBtn).toHaveAttribute('aria-label', /scroll to about/i);

    const position = await scrollBtn.evaluate((el) => window.getComputedStyle(el).position);
    expect(position).toBe('static');

    const cvBox = await cvLink.boundingBox();
    const projectsBox = await projectsBtn.boundingBox();
    const scrollBox = await scrollBtn.boundingBox();
    expect(cvBox).not.toBeNull();
    expect(projectsBox).not.toBeNull();
    expect(scrollBox).not.toBeNull();

    if (cvBox && projectsBox && scrollBox) {
      expect(scrollBox.y).toBeGreaterThanOrEqual(cvBox.y + cvBox.height);
      expect(scrollBox.y).toBeGreaterThanOrEqual(projectsBox.y + projectsBox.height);
    }

    await scrollBtn.click();
    await expect(page.locator('#about')).toBeInViewport();
  });

  test('skills section should not overflow horizontally at 390px and 320px viewports', async ({
    page,
  }) => {
    for (const viewport of [
      { width: 390, height: 844 },
      { width: 320, height: 568 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto('/#skills');
      await page.waitForSelector('[data-testid="skills-section"]');
      await page.waitForSelector('[data-testid="skill-item"]');

      const overflow = await page.evaluate(() => {
        const doc = document.documentElement;
        const film = document.querySelector('.film-container');
        const skills = document.querySelector('[data-testid="skills-section"]');
        const subtitles = Array.from(document.querySelectorAll('.skills-subtitle')).map((el) => ({
          scrollWidth: el.scrollWidth,
          clientWidth: el.clientWidth,
        }));
        return {
          docOverflow: doc.scrollWidth - doc.clientWidth,
          filmOverflow: film ? film.scrollWidth - film.clientWidth : 0,
          skillsOverflow: skills ? skills.scrollWidth - skills.clientWidth : 0,
          subtitles,
        };
      });

      expect(overflow.docOverflow).toBeLessThanOrEqual(0);
      expect(overflow.filmOverflow).toBeLessThanOrEqual(0);
      expect(overflow.skillsOverflow).toBeLessThanOrEqual(0);
      for (const subtitle of overflow.subtitles) {
        expect(subtitle.scrollWidth).toBeLessThanOrEqual(subtitle.clientWidth);
      }
    }
  });

  test('narrow-desktop navigation should not overflow in Cinema or Classic mode from 1024px to 1120px', async ({
    page,
  }) => {
    const viewports = [
      { width: 1024, height: 768 },
      { width: 1048, height: 768 },
      { width: 1120, height: 768 },
    ];

    for (const viewport of viewports) {
      await page.setViewportSize(viewport);
      await page.goto('/');
      await page.waitForSelector('nav.main-nav');

      const mainNav = page.locator('nav.main-nav');
      const viewModeToggle = page.locator('.view-mode-toggle');
      await expect(mainNav).toBeVisible();
      await expect(viewModeToggle).toBeVisible();

      for (const mode of ['cinema', 'classic'] as const) {
        const isCinema = (await viewModeToggle.getAttribute('aria-pressed')) === 'true';
        if ((mode === 'cinema' && !isCinema) || (mode === 'classic' && isCinema)) {
          await viewModeToggle.click();
        }
        await expect(page.locator('.film-container')).toHaveAttribute(
          'data-view-mode',
          mode === 'cinema' ? 'cinema' : 'standard'
        );

        const navMetrics = await mainNav.evaluate((el) => ({
          scrollWidth: el.scrollWidth,
          clientWidth: el.clientWidth,
        }));
        expect(navMetrics.scrollWidth).toBeLessThanOrEqual(navMetrics.clientWidth);

        const toggleBox = await viewModeToggle.boundingBox();
        expect(toggleBox).not.toBeNull();
        if (toggleBox) {
          expect(toggleBox.x).toBeGreaterThanOrEqual(0);
          expect(toggleBox.x + toggleBox.width).toBeLessThanOrEqual(viewport.width);
        }
      }
    }
  });

  test('desktop navigation stays single-row at 100% and reflows cleanly at 200% text resize in Cinema and Classic modes', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForSelector('nav.main-nav');

    // 1. At 100% text scale, .main-nav stays on a single horizontal row
    const singleRowMetrics = await page.evaluate(() => {
      const nav = document.querySelector('nav.main-nav');
      if (!nav) return null;
      const items = [
        ...Array.from(nav.querySelectorAll('#nav-list a.nav-link:not(.nav-drawer-cv-link)')),
        ...Array.from(nav.querySelectorAll('.nav-view-mode a, .nav-view-mode button')).filter(
          (el) => (el as HTMLElement).offsetParent !== null
        ),
      ];
      const tops = items.map((el) => Math.round(el.getBoundingClientRect().top));
      return {
        scrollWidth: nav.scrollWidth,
        clientWidth: nav.clientWidth,
        topSpread: Math.max(...tops) - Math.min(...tops),
      };
    });
    expect(singleRowMetrics).not.toBeNull();
    if (singleRowMetrics) {
      expect(singleRowMetrics.scrollWidth).toBeLessThanOrEqual(singleRowMetrics.clientWidth);
      expect(singleRowMetrics.topSpread).toBeLessThanOrEqual(16);
    }

    // 2. At 200% text resize, verify Cinema Mode and Classic Mode
    await page.addStyleTag({ content: 'html { font-size: 32px !important; }' });

    const viewModeToggle = page.locator('.view-mode-toggle');
    for (const mode of ['cinema', 'classic'] as const) {
      const isCinema = (await viewModeToggle.getAttribute('aria-pressed')) === 'true';
      if ((mode === 'cinema' && !isCinema) || (mode === 'classic' && isCinema)) {
        await viewModeToggle.click();
      }
      await expect(page.locator('.film-container')).toHaveAttribute(
        'data-view-mode',
        mode === 'cinema' ? 'cinema' : 'standard'
      );

      // Wait for ResizeObserver to sync --nav-height with rendered nav.main-nav height
      await expect
        .poll(async () =>
          page.evaluate(() => {
            const nav = document.querySelector('nav.main-nav');
            if (!nav) return false;
            const navVar = Number.parseFloat(
              getComputedStyle(document.documentElement).getPropertyValue('--nav-height')
            );
            const rectHeight = nav.getBoundingClientRect().height;
            return Math.abs(navVar - rectHeight) <= 2;
          })
        )
        .toBe(true);

      const metrics = await page.evaluate(() => {
        const nav = document.querySelector('nav.main-nav');
        if (!nav) return null;
        const links = Array.from(
          nav.querySelectorAll('#nav-list a.nav-link:not(.nav-drawer-cv-link)')
        );
        const controls = Array.from(
          nav.querySelectorAll('.nav-view-mode a, .nav-view-mode button')
        ).filter((el) => (el as HTMLElement).offsetParent !== null);
        const clipped = [...links, ...controls].filter((el) => {
          const rect = el.getBoundingClientRect();
          return rect.right > 1280.5 || rect.left < -0.5;
        });
        return {
          navScrollWidth: nav.scrollWidth,
          navClientWidth: nav.clientWidth,
          docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
          linkCount: links.length,
          controlCount: controls.length,
          clippedCount: clipped.length,
        };
      });

      expect(metrics).not.toBeNull();
      if (metrics) {
        expect(metrics.navScrollWidth).toBeLessThanOrEqual(metrics.navClientWidth);
        expect(metrics.docOverflow).toBeLessThanOrEqual(0);
        expect(metrics.linkCount).toBe(8);
        expect(metrics.controlCount).toBe(mode === 'cinema' ? 6 : 5);
        expect(metrics.clippedCount).toBe(0);
      }

      if (mode === 'cinema') {
        const ctaCheck = await page.evaluate(() => {
          const cvBtn = document.querySelector('[data-testid="hero-cv-link"]');
          const projBtn = document.querySelector('[data-testid="hero-projects-link"]');
          const cvRect = cvBtn?.getBoundingClientRect();
          const projRect = projBtn?.getBoundingClientRect();
          if (!cvRect || !projRect) return null;
          const overlapX =
            Math.min(cvRect.right, projRect.right) - Math.max(cvRect.left, projRect.left);
          const overlapY =
            Math.min(cvRect.bottom, projRect.bottom) - Math.max(cvRect.top, projRect.top);
          return { overlaps: overlapX > 0 && overlapY > 0 };
        });
        expect(ctaCheck).toEqual({ overlaps: false });
      }
    }
  });

  test('mobile headings and copy-link buttons wrap inside 390px at 200% text resize', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.waitForSelector('h1');

    // Mount all deferred below-the-fold sections before resizing text
    await expect
      .poll(
        async () => {
          await page.evaluate(async () => {
            const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));
            const max = document.body.scrollHeight;
            for (let y = 0; y <= max; y += 700) {
              window.scrollTo({ top: y, behavior: 'instant' });
              await nextFrame();
            }
            window.scrollTo({ top: max, behavior: 'instant' });
            await nextFrame();
          });
          return page.locator('.section-heading-row').count();
        },
        { timeout: 15000 }
      )
      .toBeGreaterThanOrEqual(6);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));

    await page.addStyleTag({ content: 'html { font-size: 32px !important; }' });
    await page.waitForTimeout(200);

    const mobileMetrics = await page.evaluate(() => {
      const h1 = document.querySelector('h1');
      const h1Rect = h1?.getBoundingClientRect();
      const rows = Array.from(document.querySelectorAll('.section-heading-row')).map((row) => {
        const h2 = row.querySelector('h2');
        const btn = row.querySelector('.section-copy-link-btn');
        const h2Rect = h2?.getBoundingClientRect();
        const btnRect = btn?.getBoundingClientRect();
        return {
          id: h2?.id ?? '',
          h2Overflow: h2 ? h2.scrollWidth - h2.clientWidth : 0,
          h2Right: h2Rect?.right ?? 0,
          btnRight: btnRect?.right ?? 0,
        };
      });
      return {
        docOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        h1Overflow: h1 ? h1.scrollWidth - h1.clientWidth : 0,
        h1Right: h1Rect?.right ?? 0,
        rows,
      };
    });

    expect(mobileMetrics.docOverflow).toBeLessThanOrEqual(0);
    expect(mobileMetrics.h1Overflow).toBeLessThanOrEqual(1);
    expect(mobileMetrics.h1Right).toBeLessThanOrEqual(390.5);
    expect(mobileMetrics.rows.length).toBeGreaterThanOrEqual(6);
    for (const row of mobileMetrics.rows) {
      expect(row.h2Overflow, `${row.id} h2 overflow`).toBeLessThanOrEqual(1);
      expect(row.h2Right, `${row.id} h2 right edge`).toBeLessThanOrEqual(390.5);
      expect(row.btnRight, `${row.id} copy-link right edge`).toBeLessThanOrEqual(390.5);
    }
  });
});
