import { expect, test } from '@playwright/test';

/**
 * E2E Cinema Mode GPU Layer Geometry & Animation Tests
 * Verifies projection beam bounds, removal of redundant backdrop-filters,
 * static film-grain noise tile, off-screen recBlink gating, and compositor-only filmReveal.
 */

test.describe('Cinema Mode GPU Layers & Animations', () => {
  test('bounds .cinema-beam and .cinema-beam-dust::before at 1440x900', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    const container = page.locator('.film-container');
    await expect(container).toHaveAttribute('data-view-mode', 'cinema');

    const metrics = await page.evaluate(() => {
      const beam = document.querySelector<HTMLElement>('.cinema-beam');
      const dust = document.querySelector<HTMLElement>('.cinema-beam-dust');
      if (!beam || !dust) return null;

      const beamRect = beam.getBoundingClientRect();
      const beamLayoutArea = beam.offsetWidth * beam.offsetHeight;
      const beamVisualArea = beamRect.width * beamRect.height;

      const dustBeforeStyle = getComputedStyle(dust, '::before');
      const dustBeforeWidth = Number.parseFloat(dustBeforeStyle.width);
      const dustBeforeHeight = Number.parseFloat(dustBeforeStyle.height);
      const dustBeforeArea = dustBeforeWidth * dustBeforeHeight;

      return {
        beamOffsetWidth: beam.offsetWidth,
        beamOffsetHeight: beam.offsetHeight,
        beamLayoutArea,
        beamVisualArea,
        beamRect: {
          top: beamRect.top,
          right: beamRect.right,
          bottom: beamRect.bottom,
          left: beamRect.left,
        },
        dustBeforeWidth,
        dustBeforeHeight,
        dustBeforeArea,
        dustBeforeWillChange: dustBeforeStyle.willChange,
      };
    });

    expect(metrics).not.toBeNull();
    if (!metrics) return;

    // .cinema-beam stays under 3M px, .cinema-beam-dust::before stays under 6M px
    expect(metrics.beamLayoutArea).toBeLessThan(3_000_000);
    expect(metrics.beamVisualArea).toBeLessThan(3_000_000);
    expect(metrics.dustBeforeArea).toBeLessThan(6_000_000);
    expect(metrics.dustBeforeWillChange).toBe('auto');

    // Beam extends past top and right viewport edges without clipping seams
    expect(metrics.beamRect.top).toBeLessThanOrEqual(0);
    expect(metrics.beamRect.right).toBeGreaterThanOrEqual(1440);
  });

  test('keeps .cinema-beam extending past top and right edges on wide desktop viewports', async ({
    page,
  }) => {
    for (const viewport of [
      { width: 1920, height: 1080 },
      { width: 2560, height: 1440 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto('/');
      await page.waitForLoadState('networkidle');

      const beamRect = await page.evaluate(() => {
        const beam = document.querySelector<HTMLElement>('.cinema-beam');
        if (!beam) return null;
        const rect = beam.getBoundingClientRect();
        return {
          top: rect.top,
          right: rect.right,
          width: beam.offsetWidth,
          height: beam.offsetHeight,
        };
      });

      expect(beamRect).not.toBeNull();
      if (!beamRect) return;

      expect(beamRect.top).toBeLessThanOrEqual(0);
      expect(beamRect.right).toBeGreaterThanOrEqual(viewport.width);
    }
  });

  test('removes backdrop-filter from .main-nav and .hero-content', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    // Cinema Mode
    const cinemaFilters = await page.evaluate(() => {
      const nav = document.querySelector<HTMLElement>('.main-nav');
      const heroContent = document.querySelector<HTMLElement>('.hero-content');
      return {
        navBackdrop: nav ? getComputedStyle(nav).backdropFilter : null,
        heroBackdrop: heroContent ? getComputedStyle(heroContent).backdropFilter : null,
      };
    });

    expect(cinemaFilters.navBackdrop).toBe('none');
    expect(cinemaFilters.heroBackdrop).toBe('none');

    // Classic Mode
    await page.locator('.view-mode-toggle').click();
    await expect(page.locator('.film-container')).toHaveAttribute('data-view-mode', 'standard');

    const classicNavBackdrop = await page.evaluate(() => {
      const nav = document.querySelector<HTMLElement>('.main-nav');
      return nav ? getComputedStyle(nav).backdropFilter : null;
    });
    expect(classicNavBackdrop).toBe('none');
  });

  test('uses static repeating PNG noise tile on .film-grain without will-change', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    const grainStyle = await page.evaluate(() => {
      const grain = document.querySelector<HTMLElement>('.film-grain');
      if (!grain) return null;
      const style = getComputedStyle(grain);
      return {
        backgroundImage: style.backgroundImage,
        backgroundRepeat: style.backgroundRepeat,
        willChange: style.willChange,
        animationDuration: style.animationDuration,
      };
    });

    expect(grainStyle).not.toBeNull();
    if (!grainStyle) return;

    expect(grainStyle.backgroundImage).not.toContain('feTurbulence');
    expect(grainStyle.backgroundImage).not.toContain('data:image/svg+xml');
    expect(grainStyle.backgroundImage).toMatch(/\.png|data:image\/png/);
    expect(grainStyle.backgroundRepeat).toBe('repeat');
    expect(grainStyle.willChange).toBe('auto');
    expect(Number.parseFloat(grainStyle.animationDuration)).toBeGreaterThanOrEqual(1);
  });

  test('pauses recBlink animation when hero scrolls off-screen', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    const recSymbol = page.locator('.recording-symbol');
    await expect(recSymbol).toBeVisible();

    const initialPlayState = await recSymbol.evaluate(
      (el) => getComputedStyle(el).animationPlayState
    );
    expect(initialPlayState).toBe('running');

    // Scroll Cinema Mode viewport to Experience section so hero leaves viewport
    await page.locator('a[href="#experience"]:not(.skip-link)').first().click();
    await expect(page.locator('[data-testid="experience-section"]')).toBeVisible();

    await expect
      .poll(async () => {
        return recSymbol.evaluate((el) => getComputedStyle(el).animationPlayState);
      })
      .toBe('paused');

    // Navigate back to Hero and ensure viewport returns to top so animation resumes
    await page.locator('a[href="#hero"]:not(.skip-link)').first().click();
    await page.evaluate(() => {
      const viewport = document.querySelector<HTMLElement>('.cinema-screen-viewport');
      viewport?.scrollTo({ top: 0, behavior: 'instant' });
    });

    await expect
      .poll(async () => {
        return recSymbol.evaluate((el) => getComputedStyle(el).animationPlayState);
      })
      .toBe('running');
  });

  test('omits clip-path from @keyframes filmReveal', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#experience');
    await page.waitForLoadState('networkidle');
    await expect(page.locator('[data-testid="experience-section"]')).toBeVisible();

    const filmRevealCss = await page.evaluate(() => {
      const rules: string[] = [];
      for (const sheet of Array.from(document.styleSheets)) {
        try {
          for (const rule of Array.from(sheet.cssRules)) {
            if (rule.cssText.includes('filmReveal')) {
              rules.push(rule.cssText);
            }
          }
        } catch {
          // Cross-origin stylesheet
        }
      }
      return rules.join('\n');
    });

    expect(filmRevealCss).toContain('filmReveal');
    expect(filmRevealCss).not.toContain('clip-path');
  });

  test('preserves [data-effects-paused="true"] animation pausing', async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await page.waitForLoadState('networkidle');

    const effectsToggle = page.locator('.effects-toggle');
    await expect(effectsToggle).toBeVisible();
    await effectsToggle.click();

    await expect(page.locator('.film-container')).toHaveAttribute('data-effects-paused', 'true');

    const states = await page.evaluate(() => {
      const grain = document.querySelector<HTMLElement>('.film-grain');
      const beam = document.querySelector<HTMLElement>('.cinema-beam');
      const dust = document.querySelector<HTMLElement>('.cinema-beam-dust');
      const rec = document.querySelector<HTMLElement>('.recording-symbol');
      return {
        grain: grain ? getComputedStyle(grain).animationPlayState : null,
        beam: beam ? getComputedStyle(beam).animationPlayState : null,
        dustBefore: dust ? getComputedStyle(dust, '::before').animationPlayState : null,
        rec: rec ? getComputedStyle(rec).animationPlayState : null,
      };
    });

    expect(states.grain).toBe('paused');
    expect(states.beam).toBe('paused');
    expect(states.dustBefore).toBe('paused');
    expect(states.rec).toBe('paused');
  });

  test('keeps mobile hero CLS near 0.00 during web font swap in English and Spanish', async ({
    browser,
  }) => {
    for (const locale of ['en', 'es'] as const) {
      const context = await browser.newContext({ viewport: { width: 412, height: 823 } });
      const page = await context.newPage();

      await page.addInitScript((loc: string) => {
        localStorage.setItem('portfolio_locale', loc);
        const win = window as Window & { __heroFontSwapCls?: number };
        win.__heroFontSwapCls = 0;

        new PerformanceObserver((list) => {
          for (const entry of list.getEntries()) {
            const shift = entry as PerformanceEntry & {
              value: number;
              hadRecentInput: boolean;
            };
            if (!shift.hadRecentInput) {
              win.__heroFontSwapCls = (win.__heroFontSwapCls ?? 0) + shift.value;
            }
          }
        }).observe({ type: 'layout-shift', buffered: true });
      }, locale);

      let releaseFonts: (() => void) | undefined;
      const fontGate = new Promise<void>((resolve) => {
        releaseFonts = resolve;
      });

      const gateFontRequest = async (route: { continue: () => Promise<void> }) => {
        await fontGate;
        await route.continue();
      };

      await page.route('https://fonts.gstatic.com/**', gateFontRequest);

      await page.goto('/', { waitUntil: 'domcontentloaded' });
      await expect(page.locator('h1.hero-title')).toBeVisible();
      await expect(page.locator('p.hero-value-proposition')).toBeVisible();

      const beforeSwap = await page.evaluate(async () => {
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const measure = (selector: string) => {
          const el = document.querySelector<HTMLElement>(selector);
          return el ? el.getBoundingClientRect().height : null;
        };
        return {
          titleHeight: measure('h1.hero-title'),
          subtitleHeight: measure('.hero-subtitle'),
          valuePropHeight: measure('p.hero-value-proposition'),
        };
      });

      releaseFonts?.();

      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      });
      await page.waitForTimeout(300);

      const afterSwap = await page.evaluate(() => {
        const win = window as Window & { __heroFontSwapCls?: number };
        const measure = (selector: string) => {
          const el = document.querySelector<HTMLElement>(selector);
          return el ? el.getBoundingClientRect().height : null;
        };
        return {
          cls: win.__heroFontSwapCls ?? 0,
          titleHeight: measure('h1.hero-title'),
          subtitleHeight: measure('.hero-subtitle'),
          valuePropHeight: measure('p.hero-value-proposition'),
        };
      });

      expect(beforeSwap.titleHeight).not.toBeNull();
      expect(afterSwap.titleHeight).not.toBeNull();
      expect(Math.abs((afterSwap.titleHeight ?? 0) - (beforeSwap.titleHeight ?? 0))).toBeLessThan(
        2
      );
      expect(
        Math.abs((afterSwap.subtitleHeight ?? 0) - (beforeSwap.subtitleHeight ?? 0))
      ).toBeLessThan(2);
      expect(
        Math.abs((afterSwap.valuePropHeight ?? 0) - (beforeSwap.valuePropHeight ?? 0))
      ).toBeLessThan(2);
      expect(afterSwap.cls).toBeLessThan(0.01);

      await context.close();
    }
  });
});
