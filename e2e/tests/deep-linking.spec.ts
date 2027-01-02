import { expect, test } from '@playwright/test';

/**
 * E2E Test: Unified Hash Deep-Linking with Sub-Parameters & Direct Copy Controls
 * Covers featured project blueprint layers/nodes/ADRs, archived projects,
 * skill evidence dossiers, Contact architecture inquiries, lang preservation,
 * reload & browser history navigation, and invalid-parameter resilience.
 */
test.describe('Unified Hash Deep-Linking E2E', () => {
  test('should hydrate featured project layer, subnode, and ADR from cold load with ?lang=es preserved', async ({
    page,
    context,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/?lang=es#projects/ai-systems-mcps?layer=ai-layer-1&adr=ADR-01&node=0');

    const projectsSection = page.locator('app-projects [data-testid="projects-section"]');
    await expect(projectsSection).toBeVisible({ timeout: 15000 });

    // Correct tab, layer, ADR, and subnode card hydrated
    const tabs = projectsSection.locator('[data-testid="project-tab"]');
    await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true');
    await expect(projectsSection.locator('[data-testid="adr-title"]')).toContainText('ADR-01');
    const nodeCard = projectsSection.locator('[data-testid="blueprint-node-card"]');
    await expect(nodeCard).toBeVisible();
    await expect(nodeCard.locator('[data-testid="blueprint-node-title"]')).toContainText(
      'SKILLS ANGULAR'
    );

    // Duplicate child copy links are absent in the spotlight
    await expect(projectsSection.locator('[data-testid="adr-copy-link"]')).toHaveCount(0);
    await expect(projectsSection.locator('[data-testid="blueprint-node-copy-link"]')).toHaveCount(
      0
    );

    // Header project copy link preserves ?lang=es and copies a clean project URL
    const projectCopyBtn = projectsSection.locator('[data-testid="project-copy-link"]');
    await expect(projectCopyBtn).toBeVisible();
    await expect(projectCopyBtn).toHaveAttribute('title', 'Copiar enlace a Sistemas de IA y MCPs');
    await expect(projectCopyBtn).toHaveAttribute(
      'aria-label',
      'Copiar enlace a Sistemas de IA y MCPs'
    );
    await projectCopyBtn.click();
    const copiedProjectUrl = await page.evaluate(() => navigator.clipboard.readText());
    const parsedProjectUrl = new URL(copiedProjectUrl);
    expect(parsedProjectUrl.searchParams.get('lang')).toBe('es');
    expect(parsedProjectUrl.hash).toBe('#projects/ai-systems-mcps');

    // ADR panel copy link preserves ?lang=es and layer/adr/node params with exact tooltip
    const adrCopyBtn = projectsSection.locator('[data-testid="project-adr-copy-link"]');
    await expect(adrCopyBtn).toBeVisible();
    await expect(adrCopyBtn).toHaveAttribute(
      'title',
      'Copiar enlace a Sistemas de IA y MCPs · ADR-01 · SKILLS ANGULAR'
    );
    await expect(adrCopyBtn).toHaveAttribute(
      'aria-label',
      'Copiar enlace a Sistemas de IA y MCPs · ADR-01 · SKILLS ANGULAR'
    );
    await adrCopyBtn.click();
    const copiedNodeUrl = await page.evaluate(() => navigator.clipboard.readText());
    const parsedNodeUrl = new URL(copiedNodeUrl);
    expect(parsedNodeUrl.searchParams.get('lang')).toBe('es');
    expect(parsedNodeUrl.hash).toBe('#projects/ai-systems-mcps?layer=ai-layer-1&adr=ADR-01&node=0');

    // Reloading restores exact state and preserves ?lang=es
    await page.reload();
    await expect(page.locator('app-projects [data-testid="adr-title"]')).toContainText('ADR-01', {
      timeout: 15000,
    });
    await expect(page.locator('app-projects [data-testid="blueprint-node-card"]')).toBeVisible();
    expect(new URL(page.url()).searchParams.get('lang')).toBe('es');

    // Closing the subnode drops &node=0 from project-adr-copy-link URL and tooltip while header stays clean
    await projectsSection.locator('[data-testid="blueprint-node-close"]').click();
    await expect(projectsSection.locator('[data-testid="blueprint-node-card"]')).toHaveCount(0);
    await expect(projectCopyBtn).toHaveAttribute('title', 'Copiar enlace a Sistemas de IA y MCPs');
    await expect(adrCopyBtn).toHaveAttribute(
      'title',
      'Copiar enlace a Sistemas de IA y MCPs · ADR-01'
    );
    await adrCopyBtn.click();
    const copiedAdrUrl = await page.evaluate(() => navigator.clipboard.readText());
    const parsedAdrUrl = new URL(copiedAdrUrl);
    expect(parsedAdrUrl.searchParams.get('lang')).toBe('es');
    expect(parsedAdrUrl.hash).toBe('#projects/ai-systems-mcps?layer=ai-layer-1&adr=ADR-01');

    // Re-select subnode 0 before history navigation check
    await projectsSection
      .locator('[data-testid="blueprint-subnode"][data-layer-id="ai-layer-1"][data-node-index="0"]')
      .click();
    await expect(projectsSection.locator('[data-testid="blueprint-node-card"]')).toBeVisible();

    // Discuss This Architecture pushes history to Contact with params and supports Browser Back/Forward
    await page.locator('app-projects [data-testid="project-discuss-btn"]').click();
    await expect(page).toHaveURL(/#contact\?project=ai-systems-mcps&layer=ai-layer-1&adr=ADR-01/);
    await expect(page.locator('app-contact [data-testid="contact-inquiry-context"]')).toBeVisible({
      timeout: 15000,
    });
    await page.goBack();
    await expect(page).toHaveURL(/#projects\/ai-systems-mcps\?layer=ai-layer-1&adr=ADR-01&node=0/);
    await expect(page.locator('app-projects [data-testid="adr-title"]')).toContainText('ADR-01');
    await page.goForward();
    await expect(page).toHaveURL(/#contact\?project=ai-systems-mcps&layer=ai-layer-1&adr=ADR-01/);
    expect(errors).toEqual([]);
  });

  test('should expand and highlight archived project from #projects/<archived-slug>', async ({
    page,
    context,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/#projects/tradams-retrogame');

    const projectsSection = page.locator('app-projects [data-testid="projects-section"]');
    await expect(projectsSection).toBeVisible({ timeout: 15000 });

    const archiveToggle = projectsSection.locator('[data-testid="projects-archive-toggle"]');
    await expect(archiveToggle).toHaveAttribute('aria-expanded', 'true');

    const tradamsCard = projectsSection.locator('#project-item-proj-tradams-retrogame');
    await expect(tradamsCard).toBeVisible();
    await expect(tradamsCard).toHaveClass(/is-highlighted/);

    const copyBtn = tradamsCard.locator('[data-testid="archive-project-copy-link"]');
    await expect(copyBtn).toBeVisible();
    await copyBtn.click();
    const copiedUrl = await page.evaluate(() => navigator.clipboard.readText());
    expect(new URL(copiedUrl).hash).toBe('#projects/tradams-retrogame');
    expect(errors).toEqual([]);
  });

  test('should hydrate skill dossier from #skills/<slug>, support copy link, and clear hash on close', async ({
    page,
    context,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/#skills/typescript');

    const skillsSection = page.locator('app-skills [data-testid="skills-section"]');
    await expect(skillsSection).toBeVisible({ timeout: 15000 });

    const evidencePanel = skillsSection.locator('[data-testid="skill-evidence-panel"]');
    await expect(evidencePanel).toBeVisible();
    await expect(evidencePanel.locator('#skill-evidence-title')).toContainText('TypeScript');

    // Copy link in skill evidence panel
    const copyBtn = evidencePanel.locator('[data-testid="skill-evidence-copy-link"]');
    await expect(copyBtn).toBeVisible();
    await copyBtn.click();
    const copiedUrl = await page.evaluate(() => navigator.clipboard.readText());
    expect(new URL(copiedUrl).hash).toBe('#skills/typescript');

    // Closing evidence panel resets hash to #skills
    await evidencePanel.locator('[data-testid="evidence-close-btn"]').click();
    await expect(evidencePanel).toBeHidden();
    await expect.poll(() => new URL(page.url()).hash).toBe('#skills');
    expect(errors).toEqual([]);
  });

  test('should hydrate Contact inquiry banner from #contact params, copy link, and reset hash on clear', async ({
    page,
    context,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/#contact?project=ai-systems-mcps&layer=ai-layer-2&adr=ADR-02');

    const contactSection = page.locator('app-contact [data-testid="contact-section"]');
    await expect(contactSection).toBeVisible({ timeout: 15000 });

    const banner = contactSection.locator('[data-testid="contact-inquiry-context"]');
    await expect(banner).toBeVisible();
    await expect(banner.locator('[data-testid="contact-inquiry-topic"]')).toContainText(
      'AI Systems & MCPs'
    );
    await expect(banner.locator('[data-testid="contact-inquiry-topic"]')).toContainText('ADR-02');

    // Copy inquiry deep link
    const copyBtn = banner.locator('[data-testid="contact-inquiry-copy-link"]');
    await expect(copyBtn).toBeVisible();
    await copyBtn.click();
    const copiedUrl = await page.evaluate(() => navigator.clipboard.readText());
    expect(new URL(copiedUrl).hash).toBe(
      '#contact?project=ai-systems-mcps&layer=ai-layer-2&adr=ADR-02'
    );

    // Clear resets hash back to #contact
    await banner.locator('[data-testid="contact-clear-context"]').click();
    await expect(banner).toBeHidden();
    await expect.poll(() => new URL(page.url()).hash).toBe('#contact');
    expect(errors).toEqual([]);
  });

  test('should tolerate invalid hash parameters safely without errors', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/#projects/ai-systems-mcps?layer=invalid-layer&adr=ADR-99&node=999');

    const projectsSection = page.locator('app-projects [data-testid="projects-section"]');
    await expect(projectsSection).toBeVisible({ timeout: 15000 });
    // Falls back safely to default layer without opening broken node card
    await expect(
      projectsSection.locator('[data-testid="adr-panel"], [data-testid="project-adr-panel"]')
    ).toBeVisible();
    await expect(projectsSection.locator('[data-testid="blueprint-node-card"]')).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('should support legacy #projects?project=<slug> for featured, archived, and invalid slugs', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 900 });

    // Featured project selection + blueprint params via legacy query param
    await page.goto('/#projects?project=ai-systems-mcps&layer=ai-layer-1&adr=ADR-01&node=0');
    const projectsSection = page.locator('app-projects [data-testid="projects-section"]');
    await expect(projectsSection).toBeVisible({ timeout: 15000 });
    const tabs = projectsSection.locator('[data-testid="project-tab"]');
    await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true');
    await expect(projectsSection.locator('[data-testid="adr-title"]')).toContainText('ADR-01');
    await expect(projectsSection.locator('[data-testid="blueprint-node-card"]')).toBeVisible();

    // Archived project expansion via legacy query param (cold load)
    await page.goto('about:blank');
    await page.goto('/#projects?project=tradams-retrogame');
    await expect(projectsSection).toBeVisible({ timeout: 15000 });
    const archiveToggle = projectsSection.locator('[data-testid="projects-archive-toggle"]');
    await expect(archiveToggle).toHaveAttribute('aria-expanded', 'true');
    const tradamsCard = projectsSection.locator('#project-item-proj-tradams-retrogame');
    await expect(tradamsCard).toBeVisible();
    await expect(tradamsCard).toHaveClass(/is-highlighted/);

    // Unknown legacy project slug falls back safely to default tab without expanding archive (cold load)
    await page.goto('about:blank');
    await page.goto('/#projects?project=non-existent-project');
    await expect(projectsSection).toBeVisible({ timeout: 15000 });
    await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true');
    await expect(archiveToggle).toHaveAttribute('aria-expanded', 'false');
    expect(errors).toEqual([]);
  });

  test('should normalize #the-end to #contact on mode toggle and desktop-to-narrow resize while preserving Desktop Cinema #the-end', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/#the-end');

    // Desktop Cinema Mode preserves #the-end as the ninth slide
    const theEndSlide = page.locator('section#the-end');
    await expect(theEndSlide).toBeVisible({ timeout: 15000 });
    await expect.poll(() => new URL(page.url()).hash).toBe('#the-end');

    // Toggling to Classic Mode normalizes #the-end -> #contact and reveals Contact
    const toggle = page.locator('.view-mode-toggle');
    await toggle.click();
    await expect(page.locator('.film-container')).toHaveAttribute('data-view-mode', 'standard');
    await expect.poll(() => new URL(page.url()).hash).toBe('#contact');
    await expect(page.locator('app-contact [data-testid="contact-section"]')).toBeVisible({
      timeout: 15000,
    });
    await expect(page.locator('section#contact')).toBeInViewport();

    // Switching back to Cinema Mode and navigating to #the-end, then resizing below 1024px -> #contact
    await toggle.click();
    await expect(page.locator('.film-container')).toHaveAttribute('data-view-mode', 'cinema');
    await page.locator('.screen-chapter-btn').nth(8).click();
    await expect(page.locator('.screen-indicator')).toContainText('REEL 09 / 09');
    await expect.poll(() => new URL(page.url()).hash).toBe('#the-end');

    await page.setViewportSize({ width: 800, height: 900 });
    await expect.poll(() => new URL(page.url()).hash).toBe('#contact');
    await expect(page.locator('app-contact [data-testid="contact-section"]')).toBeVisible({
      timeout: 15000,
    });
    await expect(page.locator('section#contact')).toBeInViewport();
    expect(errors).toEqual([]);
  });

  test('should normalize /#the-end cold loads to #contact in Classic Desktop and mobile viewports', async ({
    page,
    context,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    // Classic Desktop cold load of /#the-end
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.addInitScript(() => {
      window.localStorage.setItem('portfolio_view_mode', 'standard');
    });
    await page.goto('/#the-end');
    await expect(page.locator('.film-container')).toHaveAttribute('data-view-mode', 'standard');
    await expect.poll(() => new URL(page.url()).hash).toBe('#contact');
    await expect(page.locator('app-contact [data-testid="contact-section"]')).toBeVisible({
      timeout: 15000,
    });
    await expect(page.locator('section#contact')).toBeInViewport();

    // Mobile (375x812) cold load of /#the-end (even with Cinema stored)
    const mobilePage = await context.newPage();
    mobilePage.on('pageerror', (err) => errors.push(err.message));
    await mobilePage.setViewportSize({ width: 375, height: 812 });
    await mobilePage.addInitScript(() => {
      window.localStorage.setItem('portfolio_view_mode', 'cinema');
    });
    await mobilePage.goto('/#the-end');
    await expect.poll(() => new URL(mobilePage.url()).hash).toBe('#contact');
    await expect(mobilePage.locator('app-contact [data-testid="contact-section"]')).toBeVisible({
      timeout: 15000,
    });
    await expect(mobilePage.locator('section#contact')).toBeInViewport();
    await mobilePage.close();
    expect(errors).toEqual([]);
  });

  test('should normalize browser Back navigation to #the-end in Classic Mode without history loop', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (err) => errors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');
    await page.waitForSelector('.cinema-screen-header');

    // Push #the-end into history while in Desktop Cinema Mode, then navigate to #projects
    await page.locator('.screen-chapter-btn').nth(8).click();
    await expect.poll(() => new URL(page.url()).hash).toBe('#the-end');
    await page.locator('.screen-chapter-btn').nth(3).click();
    await expect.poll(() => new URL(page.url()).hash).toBe('#projects');

    // Switch to Classic Mode while on #projects, then press Browser Back to the #the-end history entry
    await page.locator('.view-mode-toggle').click();
    await expect(page.locator('.film-container')).toHaveAttribute('data-view-mode', 'standard');

    await page.goBack();
    await expect.poll(() => new URL(page.url()).hash).toBe('#contact');
    await expect(page.locator('app-contact [data-testid="contact-section"]')).toBeVisible({
      timeout: 15000,
    });
    await expect(page.locator('section#contact')).toBeInViewport();

    // Forward returns cleanly to #projects (replaceState prevented duplicate/looping history entries)
    await page.goForward();
    await expect.poll(() => new URL(page.url()).hash).toBe('#projects');
    expect(errors).toEqual([]);
  });
});
