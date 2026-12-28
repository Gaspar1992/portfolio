import { expect, test } from '@playwright/test';

test.describe('Desktop Cinema Mode Scroll Sync, Inert Guards & Fallbacks', () => {
  test('should jump from scrolled Experience to Projects via key 4, switch to Tab 2, and open diagram without inert lockout', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForSelector('.cinema-screen-header');

    // Navigate to Experience (key 3) and wait for hydration
    await page.keyboard.press('3');
    await expect(page.locator('.screen-indicator')).toContainText(/REEL 03 \/ 09.*EXPERIENCE/i);
    await expect(page.locator('app-experience')).toBeVisible();

    // Scroll partway through Experience inside the cinema viewport
    await page.locator('.cinema-screen-viewport').evaluate((el) => {
      el.scrollTop += 260;
    });
    await page.waitForTimeout(200);

    // Press key 4 to jump to Projects
    await page.keyboard.press('4');
    await expect(page.locator('.screen-indicator')).toContainText(/REEL 04 \/ 09.*PROJECTS/i);
    await expect(page.locator('app-projects')).toBeVisible();

    // Wait past the 1s pending navigation window to verify reel does not desync or lock inert
    await page.waitForTimeout(1200);
    await expect(page.locator('.screen-indicator')).toContainText(/REEL 04 \/ 09.*PROJECTS/i);

    const projectsSlideInert = await page
      .locator('app-projects.cinema-slide')
      .evaluate((el) => el.hasAttribute('inert') || (el as HTMLElement).inert);
    expect(projectsSlideInert).toBe(false);

    // Switch to Project Tab 2
    const tab2 = page
      .locator('[data-testid="projects-section"] [data-testid="project-tab"]')
      .nth(1);
    await tab2.click();
    await expect(tab2).toHaveAttribute('aria-selected', 'true');

    // Allow any layout shift / intersection observer callbacks to settle
    await page.waitForTimeout(400);
    await expect(page.locator('.screen-indicator')).toContainText(/REEL 04 \/ 09.*PROJECTS/i);

    const projectsStillInteractive = await page
      .locator('app-projects.cinema-slide')
      .evaluate((el) => !el.hasAttribute('inert') && !(el as HTMLElement).inert);
    expect(projectsStillInteractive).toBe(true);

    // Click inspect-diagram-btn without timeout or inert interception
    const inspectBtn = page.locator('[data-testid="inspect-diagram-btn"]');
    await inspectBtn.click();

    const lightbox = page.locator('[data-testid="diagram-lightbox"]');
    await expect(lightbox).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(lightbox).not.toBeVisible();
  });

  test('should display bottom overflow fade cue on Contact at 1280x800 and clear it at the scroll boundary', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForSelector('.cinema-screen-header');

    // Jump to Contact (key 8)
    await page.keyboard.press('8');
    await expect(page.locator('.screen-indicator')).toContainText(/REEL 08 \/ 09.*CONTACT/i);
    await expect(page.locator('app-contact')).toBeVisible();
    await page.waitForTimeout(500);

    const viewport = page.locator('.cinema-screen-viewport');
    const bottomCue = page.locator('.cinema-scroll-cue-bottom');

    const contactOverflows = await page.evaluate(() => {
      const vp = document.querySelector<HTMLElement>('.cinema-screen-viewport');
      const slide = document.querySelector<HTMLElement>('app-contact.cinema-slide');
      if (!vp || !slide) return false;
      return Math.max(slide.offsetHeight, slide.scrollHeight) > vp.clientHeight + 2;
    });

    if (contactOverflows) {
      await expect(viewport).toHaveAttribute('data-overflow-bottom', 'true');
      await expect(bottomCue).toHaveClass(/visible/);

      // Scroll to bottom of Contact slide
      await page.evaluate(() => {
        const vp = document.querySelector<HTMLElement>('.cinema-screen-viewport');
        const slide = document.querySelector<HTMLElement>('app-contact.cinema-slide');
        if (!vp || !slide) return;
        const slideHeight = Math.max(slide.offsetHeight, slide.scrollHeight);
        vp.scrollTop = slide.offsetTop + slideHeight - vp.clientHeight;
      });
      await page.waitForTimeout(200);

      await expect(viewport).not.toHaveAttribute('data-overflow-bottom', 'true');
      await expect(bottomCue).not.toHaveClass(/visible/);
    }

    // LinkedIn and GitHub links should be visible and accessible
    const contactSection = page.locator('[data-testid="contact-section"]');
    await expect(contactSection.locator('a[href*="linkedin.com"]').first()).toBeVisible();
    await expect(contactSection.locator('a[href*="github.com"]').first()).toBeVisible();
  });

  test('should automatically fall back to standard mode with zero inert sections when cinema-stage.css fails to load', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.route('**/cinema-stage.css*', (route) => route.abort());

    await page.goto('/');
    await page.waitForSelector('.film-container');

    await expect(page.locator('.film-container')).toHaveAttribute('data-view-mode', 'standard');
    await expect(page.locator('.cinema-screen-header')).toHaveCount(0);

    const inertSlideCount = await page.locator('.cinema-slide[inert]').count();
    expect(inertSlideCount).toBe(0);

    // Saved preference in localStorage should not be overwritten to 'standard'
    const storedMode = await page.evaluate(() =>
      window.localStorage.getItem('portfolio_view_mode')
    );
    expect(storedMode).not.toBe('standard');
  });

  test('should scroll expanded Certifications archive into view inside Cinema viewport at 1280x800', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForSelector('.cinema-screen-header');

    // Navigate to Certifications (Reel 07)
    await page.keyboard.press('7');
    await expect(page.locator('.screen-indicator')).toContainText(/REEL 07 \/ 09.*CERTIFICATIONS/i);
    await expect(page.locator('app-certifications')).toBeVisible();

    const archiveToggle = page.locator('[data-testid="certifications-archive-toggle"]');
    await expect(archiveToggle).toBeVisible();
    await archiveToggle.click();

    const archivePanel = page.locator('[data-testid="certifications-archive-panel"]');
    const firstArchivedCard = archivePanel.locator('[data-testid="certification-card"]').first();
    await expect(archivePanel).toBeVisible();
    await expect(firstArchivedCard).toBeVisible();

    // Wait for smooth scroll to settle inside .cinema-screen-viewport
    await expect
      .poll(async () => {
        return page.evaluate(() => {
          const viewport = document.querySelector<HTMLElement>('.cinema-screen-viewport');
          const toggle = document.querySelector<HTMLElement>(
            '[data-testid="certifications-archive-toggle"]'
          );
          const panel = document.querySelector<HTMLElement>(
            '[data-testid="certifications-archive-panel"]'
          );
          const firstCard = panel?.querySelector<HTMLElement>('[data-testid="certification-card"]');
          if (!viewport || !toggle || !panel || !firstCard) {
            return { panelVisible: false, cardVisible: false, toggleVisible: false };
          }

          const vpRect = viewport.getBoundingClientRect();
          const toggleRect = toggle.getBoundingClientRect();
          const panelRect = panel.getBoundingClientRect();
          const cardRect = firstCard.getBoundingClientRect();

          return {
            panelVisible: panelRect.top < vpRect.bottom && panelRect.bottom > vpRect.top,
            cardVisible: cardRect.top < vpRect.bottom - 16 && cardRect.bottom > vpRect.top,
            toggleVisible: toggleRect.top >= vpRect.top && toggleRect.bottom <= vpRect.bottom,
          };
        });
      })
      .toEqual({
        panelVisible: true,
        cardVisible: true,
        toggleVisible: true,
      });
  });

  test('should transfer focus with visible outline and keep Tab inside target section across Cinema Mode CTAs and shortcuts 1-9', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForSelector('.cinema-screen-header');

    const getFocusedState = () =>
      page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        const section = el?.closest<HTMLElement>('section[id]');
        const style = el ? window.getComputedStyle(el) : null;
        return {
          tagName: el?.tagName.toLowerCase() ?? null,
          sectionId: section?.id ?? null,
          tabIndex: el?.getAttribute('tabindex') ?? null,
          matchesFocusVisible: el ? el.matches(':focus-visible') : false,
          outlineStyle: style?.outlineStyle ?? 'none',
          outlineWidth: Number.parseFloat(style?.outlineWidth ?? '0'),
        };
      });

    // 1. Explore Projects CTA via keyboard Enter -> focuses #projects h2 and keeps next Tab inside #projects
    const exploreProjectsBtn = page.locator('[data-testid="hero-projects-link"]');
    await exploreProjectsBtn.focus();
    await page.keyboard.press('Enter');

    await expect(page.locator('app-projects')).toBeVisible();
    await expect
      .poll(async () => {
        const state = await getFocusedState();
        return `${state.sectionId}:${state.tagName}`;
      })
      .toBe('projects:h2');

    const projectsFocus = await getFocusedState();
    expect(projectsFocus.tabIndex).toBe('-1');
    expect(projectsFocus.matchesFocusVisible).toBe(true);
    expect(projectsFocus.outlineStyle).not.toBe('none');
    expect(projectsFocus.outlineWidth).toBeGreaterThan(0);

    await expect(page.locator('app-hero.cinema-slide')).toHaveAttribute('inert', '');
    await page.keyboard.press('Tab');
    const afterProjectsTab = await getFocusedState();
    expect(afterProjectsTab.sectionId).toBe('projects');

    // 2. Discuss This Architecture CTA via keyboard Enter -> focuses #contact h2 and keeps next Tab inside #contact
    const discussBtn = page.locator('[data-testid="project-discuss-btn"]').first();
    await expect(discussBtn).toBeVisible();
    await discussBtn.focus();
    await page.keyboard.press('Enter');

    await expect(page.locator('app-contact')).toBeVisible();
    await expect
      .poll(async () => {
        const state = await getFocusedState();
        return `${state.sectionId}:${state.tagName}`;
      })
      .toBe('contact:h2');

    await expect(page.locator('app-projects.cinema-slide')).toHaveAttribute('inert', '');
    await page.keyboard.press('Tab');
    const afterContactTab = await getFocusedState();
    expect(afterContactTab.sectionId).toBe('contact');

    // 3. Numeric shortcuts 1-9 -> each focuses destination section heading (h1/h2)
    const expectedSections: Array<{ key: string; id: string; headingTag: 'h1' | 'h2' }> = [
      { key: '1', id: 'hero', headingTag: 'h1' },
      { key: '2', id: 'about', headingTag: 'h2' },
      { key: '3', id: 'experience', headingTag: 'h2' },
      { key: '4', id: 'projects', headingTag: 'h2' },
      { key: '5', id: 'skills', headingTag: 'h2' },
      { key: '6', id: 'education', headingTag: 'h2' },
      { key: '7', id: 'certifications', headingTag: 'h2' },
      { key: '8', id: 'contact', headingTag: 'h2' },
      { key: '9', id: 'the-end', headingTag: 'h2' },
    ];

    for (const { key, id, headingTag } of expectedSections) {
      await page.keyboard.press(key);
      await expect
        .poll(async () => {
          const state = await getFocusedState();
          return `${state.sectionId}:${state.tagName}`;
        })
        .toBe(`${id}:${headingTag}`);
    }

    // 4. Rewind Reel in #the-end -> focuses #hero h1 and keeps next Tab inside #hero
    const rewindBtn = page.locator('#the-end .btn-rewind');
    await rewindBtn.focus();
    await page.keyboard.press('Enter');

    await expect
      .poll(async () => {
        const state = await getFocusedState();
        return `${state.sectionId}:${state.tagName}`;
      })
      .toBe('hero:h1');

    await expect(page.locator('#the-end')).toHaveAttribute('inert', '');
    await page.keyboard.press('Tab');
    const afterRewindTab = await getFocusedState();
    expect(afterRewindTab.sectionId).toBe('hero');
  });

  test('should transfer focus to destination section heading on Classic Mode jumps', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForSelector('.cinema-screen-header');

    // Switch to Classic Mode
    await page.locator('.view-mode-toggle').click();
    await expect(page.locator('.film-container')).toHaveAttribute('data-view-mode', 'standard');

    const getFocusedState = () =>
      page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        const section = el?.closest<HTMLElement>('section[id]');
        const style = el ? window.getComputedStyle(el) : null;
        return {
          tagName: el?.tagName.toLowerCase() ?? null,
          sectionId: section?.id ?? null,
          matchesFocusVisible: el ? el.matches(':focus-visible') : false,
          outlineStyle: style?.outlineStyle ?? 'none',
          outlineWidth: Number.parseFloat(style?.outlineWidth ?? '0'),
        };
      });

    // Keyboard activation of Explore Projects in Classic Mode focuses #projects h2
    const exploreProjectsBtn = page.locator('[data-testid="hero-projects-link"]');
    await exploreProjectsBtn.focus();
    await page.keyboard.press('Enter');

    await expect(page.locator('app-projects')).toBeVisible();
    await expect
      .poll(async () => {
        const state = await getFocusedState();
        return `${state.sectionId}:${state.tagName}`;
      })
      .toBe('projects:h2');

    const projectsFocus = await getFocusedState();
    expect(projectsFocus.matchesFocusVisible).toBe(true);
    expect(projectsFocus.outlineStyle).not.toBe('none');
    expect(projectsFocus.outlineWidth).toBeGreaterThan(0);

    await page.keyboard.press('Tab');
    const afterProjectsTab = await getFocusedState();
    expect(afterProjectsTab.sectionId).toBe('projects');

    // Numeric shortcut 8 in Classic Mode focuses #contact h2
    await page.keyboard.press('8');
    await expect(page.locator('app-contact')).toBeVisible();
    await expect
      .poll(async () => {
        const state = await getFocusedState();
        return `${state.sectionId}:${state.tagName}`;
      })
      .toBe('contact:h2');
  });
});
