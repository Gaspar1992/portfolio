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

  test('tablet navigation uses single-row drawer without overlapping hero crest at 768x1024 and 900x1024 in EN and ES', async ({
    page,
  }) => {
    const viewports = [
      { width: 768, height: 1024 },
      { width: 900, height: 1024 },
    ];

    for (const viewport of viewports) {
      await page.setViewportSize(viewport);

      for (const lang of ['en', 'es'] as const) {
        await page.goto(lang === 'es' ? '/?lang=es' : '/');
        await page.waitForSelector('nav.main-nav');

        const mainNav = page.locator('nav.main-nav');
        const menuToggle = page.locator('.mobile-menu-toggle');
        const reelIndicator = page.locator('[data-testid="mobile-reel-indicator"]');
        const navList = page.locator('#nav-list');
        const langSwitcher = page.locator('[data-testid="lang-switcher"]');
        const cvLink = page.locator('[data-testid="nav-cv-link"]');
        const heroCrest = page.locator('.film-badge');

        await expect(mainNav).toBeVisible();
        await expect(menuToggle).toBeVisible();
        await expect(reelIndicator).toBeVisible();
        await expect(navList).toBeHidden();
        await expect(langSwitcher).toBeVisible();
        await expect(cvLink).toBeVisible();
        await expect(heroCrest).toBeVisible();

        const navBox = await mainNav.boundingBox();
        const crestBox = await heroCrest.boundingBox();
        const cvBox = await cvLink.boundingBox();
        const langBox = await langSwitcher.boundingBox();
        expect(navBox).not.toBeNull();
        expect(crestBox).not.toBeNull();
        expect(cvBox).not.toBeNull();
        expect(langBox).not.toBeNull();

        if (navBox && crestBox && cvBox && langBox) {
          expect(navBox.height).toBeLessThanOrEqual(64);
          expect(navBox.y + navBox.height).toBeLessThanOrEqual(crestBox.y);
          expect(cvBox.height).toBeGreaterThanOrEqual(44);
          expect(langBox.height).toBeGreaterThanOrEqual(44);
        }

        const navMetrics = await mainNav.evaluate((el) => ({
          scrollWidth: el.scrollWidth,
          clientWidth: el.clientWidth,
        }));
        expect(navMetrics.scrollWidth).toBeLessThanOrEqual(navMetrics.clientWidth);
      }
    }
  });

  test('tablet drawer at 768x1024 shows all 8 links, traps keyboard focus, and closes on scrim, Escape, and link click', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto('/');
    await page.waitForSelector('nav.main-nav');

    const menuToggle = page.locator('.mobile-menu-toggle');
    const navList = page.locator('#nav-list');
    const sectionLinks = page.locator('#nav-list a.nav-link:not(.nav-drawer-cv-link)');
    const scrim = page.locator('[data-testid="mobile-nav-scrim"]');

    // Open drawer and confirm all 8 section links are visible
    await menuToggle.click();
    await expect(navList).toBeVisible();
    await expect(sectionLinks).toHaveCount(8);
    for (let i = 0; i < 8; i++) {
      await expect(sectionLinks.nth(i)).toBeVisible();
    }

    // Verify focus trap stays inside nav.main-nav on Shift+Tab and Tab
    await menuToggle.focus();
    await page.keyboard.press('Shift+Tab');
    const wrappedToLastInsideNav = await page.evaluate(() => {
      const nav = document.querySelector('nav.main-nav');
      return Boolean(nav && document.activeElement && nav.contains(document.activeElement));
    });
    expect(wrappedToLastInsideNav).toBe(true);

    await page.keyboard.press('Tab');
    await expect(menuToggle).toBeFocused();

    // Close via Escape
    await page.keyboard.press('Escape');
    await expect(navList).toBeHidden();
    await expect(menuToggle).toHaveAttribute('aria-expanded', 'false');

    // Reopen and close via scrim click
    await menuToggle.click();
    await expect(navList).toBeVisible();
    await expect(scrim).toBeVisible();
    await scrim.click({ position: { x: 400, y: 900 } });
    await expect(navList).toBeHidden();

    // Reopen and close via link selection
    await menuToggle.click();
    await expect(navList).toBeVisible();
    await page.locator('#nav-list a[href="#projects"]').click();
    await expect(navList).toBeHidden();
    await expect(page.locator('section#projects')).toBeInViewport();
  });

  test('desktop navigation stays single-row with no overflow, overlap, or clipping from 1024px to 1440px in EN and ES', async ({
    page,
  }) => {
    const viewports = [
      { width: 1024, height: 768, compactControls: true },
      { width: 1121, height: 800, compactControls: true },
      { width: 1200, height: 800, compactControls: true },
      { width: 1280, height: 800, compactControls: false },
      { width: 1440, height: 900, compactControls: false },
    ];

    for (const viewport of viewports) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });

      for (const lang of ['en', 'es'] as const) {
        await page.goto(lang === 'es' ? '/?lang=es' : '/');
        await page.waitForSelector('nav.main-nav');

        const mainNav = page.locator('nav.main-nav');
        const viewModeToggle = page.locator('.view-mode-toggle');
        const noirToggle = page.locator('.noir-toggle');
        const sectionLinks = page.locator('#nav-list a.nav-link:not(.nav-drawer-cv-link)');

        await expect(mainNav).toBeVisible();
        await expect(sectionLinks).toHaveCount(8);

        // Verify compact icon-only labels at 1024-1279.98px and expanded labels at >= 1280px
        if (viewport.compactControls) {
          await expect(noirToggle.locator('.view-mode-label')).toBeHidden();
          await expect(viewModeToggle.locator('.view-mode-label')).toBeHidden();
        } else {
          await expect(noirToggle.locator('.view-mode-label')).toBeVisible();
          await expect(viewModeToggle.locator('.view-mode-label')).toBeVisible();
        }
        await expect(noirToggle).toHaveAttribute('aria-label', /.+/);
        await expect(noirToggle).toHaveAttribute('title', /.+/);
        await expect(viewModeToggle).toHaveAttribute('aria-label', /.+/);
        await expect(viewModeToggle).toHaveAttribute('title', /.+/);

        for (const mode of ['cinema', 'classic'] as const) {
          const isCinema = (await viewModeToggle.getAttribute('aria-pressed')) === 'true';
          if ((mode === 'cinema' && !isCinema) || (mode === 'classic' && isCinema)) {
            await viewModeToggle.click();
          }
          await expect(page.locator('.film-container')).toHaveAttribute(
            'data-view-mode',
            mode === 'cinema' ? 'cinema' : 'standard'
          );

          const metrics = await page.evaluate(() => {
            const nav = document.querySelector<HTMLElement>('nav.main-nav');
            const links = Array.from(
              document.querySelectorAll<HTMLElement>(
                '#nav-list a.nav-link:not(.nav-drawer-cv-link)'
              )
            );
            const switcher = document.querySelector<HTMLElement>('[data-testid="lang-switcher"]');
            const controls = Array.from(
              document.querySelectorAll<HTMLElement>('.nav-view-mode > *')
            ).filter((el) => getComputedStyle(el).display !== 'none');

            const navRect = nav?.getBoundingClientRect();
            const firstLinkRect = links[0]?.getBoundingClientRect();
            const lastLinkRect = links[links.length - 1]?.getBoundingClientRect();
            const switcherRect = switcher?.getBoundingClientRect();
            const rightmostRight = controls.reduce(
              (max, el) => Math.max(max, el.getBoundingClientRect().right),
              0
            );

            return {
              scrollWidth: nav?.scrollWidth ?? 0,
              clientWidth: nav?.clientWidth ?? 0,
              navHeight: navRect?.height ?? 0,
              firstLinkLeft: firstLinkRect?.left ?? -1,
              lastLinkRight: lastLinkRect?.right ?? 0,
              langSwitcherLeft: switcherRect?.left ?? 0,
              rightmostRight,
              viewportWidth: window.innerWidth,
            };
          });

          expect(metrics.navHeight).toBeLessThanOrEqual(64);
          expect(metrics.scrollWidth).toBeLessThanOrEqual(metrics.clientWidth);
          expect(metrics.firstLinkLeft).toBeGreaterThanOrEqual(0);
          expect(metrics.lastLinkRight).toBeLessThan(metrics.langSwitcherLeft);
          expect(metrics.rightmostRight).toBeLessThanOrEqual(metrics.viewportWidth);
        }
      }
    }
  });

  test('hero primary actions remain above the fold without clipping in Cinema Mode and mobile across EN and ES', async ({
    page,
  }) => {
    const cinemaCases = [
      { width: 1024, height: 768, lang: 'en', theme: 'sepia' },
      { width: 1024, height: 768, lang: 'es', theme: 'noir' },
      { width: 1280, height: 720, lang: 'en', theme: 'sepia' },
      { width: 1280, height: 720, lang: 'es', theme: 'noir' },
      { width: 1440, height: 900, lang: 'en', theme: 'sepia' },
    ] as const;

    for (const c of cinemaCases) {
      await page.setViewportSize({ width: c.width, height: c.height });
      await page.addInitScript(
        ({ lang, theme }) => {
          window.localStorage.setItem('portfolio_locale', lang);
          window.localStorage.setItem('portfolio_theme', theme);
          window.localStorage.setItem('portfolio_view_mode', 'cinema');
        },
        { lang: c.lang, theme: c.theme }
      );
      await page.goto('/');
      await page.waitForSelector('.cinema-screen-viewport');
      await page.waitForSelector('[data-testid="hero-cv-link"]');

      const metrics = await page.evaluate(() => {
        const doc = document.documentElement;
        const vp = document.querySelector<HTMLElement>('.cinema-screen-viewport');
        const cv = document.querySelector<HTMLElement>('[data-testid="hero-cv-link"]');
        const projects = document.querySelector<HTMLElement>('[data-testid="hero-projects-link"]');
        const accent = document.querySelector<HTMLElement>('.hero-title .title-accent');
        if (!vp || !cv || !projects || !accent) return null;

        const vpRect = vp.getBoundingClientRect();
        const cvRect = cv.getBoundingClientRect();
        const projRect = projects.getBoundingClientRect();
        const accentRect = accent.getBoundingClientRect();
        const accentStyle = window.getComputedStyle(accent);
        const accentLineHeight =
          Number.parseFloat(accentStyle.lineHeight) ||
          Number.parseFloat(accentStyle.fontSize) * 1.1;

        return {
          docOverflow: doc.scrollWidth - doc.clientWidth,
          cvTop: cvRect.top,
          cvBottom: cvRect.bottom,
          cvHeight: cvRect.height,
          projTop: projRect.top,
          projBottom: projRect.bottom,
          projHeight: projRect.height,
          vpTop: vpRect.top,
          vpBottom: vpRect.bottom,
          accentLines: Math.round(accentRect.height / accentLineHeight),
        };
      });

      expect(metrics).not.toBeNull();
      if (metrics) {
        expect(metrics.docOverflow).toBeLessThanOrEqual(0);
        expect(metrics.cvTop).toBeGreaterThanOrEqual(metrics.vpTop);
        expect(metrics.cvBottom).toBeLessThanOrEqual(metrics.vpBottom);
        expect(metrics.projTop).toBeGreaterThanOrEqual(metrics.vpTop);
        expect(metrics.projBottom).toBeLessThanOrEqual(metrics.vpBottom);
        expect(metrics.cvHeight).toBeGreaterThanOrEqual(44);
        expect(metrics.projHeight).toBeGreaterThanOrEqual(44);
        expect(metrics.accentLines).toBe(1);
      }
    }

    for (const lang of ['en', 'es'] as const) {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.addInitScript((locale) => {
        window.localStorage.setItem('portfolio_locale', locale);
        window.localStorage.setItem('portfolio_theme', 'sepia');
      }, lang);
      await page.goto('/');
      await page.waitForSelector('[data-testid="hero-cv-link"]');

      const mobileMetrics = await page.evaluate(() => {
        const doc = document.documentElement;
        const cv = document.querySelector<HTMLElement>('[data-testid="hero-cv-link"]');
        const projects = document.querySelector<HTMLElement>('[data-testid="hero-projects-link"]');
        if (!cv || !projects) return null;

        const cvRect = cv.getBoundingClientRect();
        const projRect = projects.getBoundingClientRect();
        const cvSpan = cv.querySelector('span');
        const projSpan = projects.querySelector('span');

        return {
          docOverflow: doc.scrollWidth - doc.clientWidth,
          cvBottom: cvRect.bottom,
          cvHeight: cvRect.height,
          cvLines: cvSpan ? cvSpan.getClientRects().length : 1,
          projBottom: projRect.bottom,
          projHeight: projRect.height,
          projLines: projSpan ? projSpan.getClientRects().length : 1,
        };
      });

      expect(mobileMetrics).not.toBeNull();
      if (mobileMetrics) {
        expect(mobileMetrics.docOverflow).toBeLessThanOrEqual(0);
        expect(mobileMetrics.cvBottom).toBeLessThanOrEqual(844);
        expect(mobileMetrics.projBottom).toBeLessThanOrEqual(844);
        expect(mobileMetrics.cvHeight).toBeGreaterThanOrEqual(48);
        expect(mobileMetrics.projHeight).toBeGreaterThanOrEqual(48);
        expect(mobileMetrics.cvLines).toBe(1);
        expect(mobileMetrics.projLines).toBe(1);
      }
    }
  });
});
