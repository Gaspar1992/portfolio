import { expect, test } from '@playwright/test';

/**
 * E2E Test: Featured Productions 3-Tab Reel, SVG Lightbox & Collapsible Archive
 * Verifies editorial curation, keyboard tab navigation, native dialog lightbox,
 * collapsed-by-default archive with enriched cards, and theme/mode compatibility.
 */
test.describe('Projects Spotlight & Archive E2E Tests', () => {
  test('should display 3 featured tabs, switch via click/keyboard, open SVG lightbox, and expand archive', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/#projects');
    await page.waitForSelector('[data-testid="projects-section"]');

    const projectsSection = page.locator('[data-testid="projects-section"]');
    await projectsSection.scrollIntoViewIfNeeded();
    await expect(projectsSection).toBeVisible();

    // 3 Art Deco reel tabs
    const tabs = projectsSection.locator('[data-testid="project-tab"]');
    await expect(tabs).toHaveCount(3);
    await expect(tabs.nth(0)).toContainText('01 · Angular-helpers');
    await expect(tabs.nth(1)).toContainText('02 · Angular & Nx Platform');
    await expect(tabs.nth(2)).toContainText('03 · AI Systems & MCPs');
    await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true');

    // Only one active spotlight panel at a time
    const spotlightCards = projectsSection.locator('[data-testid="project-card"]');
    await expect(spotlightCards).toHaveCount(1);

    const spotlight = spotlightCards.first();
    await expect(spotlight.locator('[data-testid="project-name"]')).toContainText(
      'Angular-helpers'
    );
    await expect(spotlight.locator('[data-testid="project-narrative"]')).toContainText(
      'Challenge:'
    );
    await expect(spotlight.locator('[data-testid="project-narrative"]')).toContainText(
      'Architecture:'
    );
    await expect(spotlight.locator('[data-testid="project-narrative"]')).toContainText('Impact:');

    const previewImg = spotlight.locator('[data-testid="project-preview"] img');
    await expect(previewImg).toBeVisible();
    await expect(previewImg).toHaveAttribute('loading', 'lazy');
    await expect(previewImg).toHaveAttribute('width', '480');
    await expect(previewImg).toHaveAttribute('height', '540');

    const tags = spotlight.locator('[data-testid="project-tags"] .tag-deco');
    await expect(tags).toHaveCount(4);

    const githubCta = spotlight.locator('[data-testid="project-link"]');
    await expect(githubCta).toContainText('Explore on GitHub');
    await expect(githubCta).toHaveAttribute('href', /github\.com\/Gaspar1992\/angular-helpers/);

    // Keyboard tab navigation: ArrowRight -> End -> Home -> ArrowLeft
    await tabs.nth(0).focus();
    await page.keyboard.press('ArrowRight');
    await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
    await expect(spotlight.locator('[data-testid="project-name"]')).toContainText(
      'Angular & Nx Platform'
    );
    await expect(spotlight.locator('[data-testid="project-narrative"]')).toContainText(
      'Nx monorepo'
    );
    await expect(spotlight.locator('.playbill-platform')).not.toContainText(
      'Enterprise Architecture'
    );
    await expect(spotlight.locator('[data-testid="project-discuss-btn"]')).toContainText(
      'Discuss This Architecture'
    );

    await page.keyboard.press('End');
    await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true');
    await expect(spotlight.locator('[data-testid="project-name"]')).toContainText(
      'AI Systems & MCPs'
    );
    await expect(spotlight.locator('[data-testid="project-narrative"]')).toContainText('MCP');
    await expect(spotlight.locator('[data-testid="project-discuss-btn"]')).toContainText(
      'Discuss This Architecture'
    );

    await page.keyboard.press('Home');
    await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true');
    await expect(spotlight.locator('[data-testid="project-name"]')).toContainText(
      'Angular-helpers'
    );

    // Native <dialog> SVG Lightbox: open, verify image/alt, close with Escape, restore focus
    const inspectTrigger = spotlight.locator('[data-testid="inspect-diagram-btn"]');
    await inspectTrigger.click();

    const lightbox = page.locator('[data-testid="diagram-lightbox"]');
    await expect(lightbox).toBeVisible();
    await expect(lightbox).toHaveAttribute('open', '');
    await expect(lightbox.locator('[data-testid="diagram-lightbox-image"]')).toBeVisible();

    await page.keyboard.press('Escape');
    await expect(lightbox).not.toBeVisible();
    await expect(inspectTrigger).toBeFocused();

    // Open again and close via Close button
    await inspectTrigger.click();
    await expect(lightbox).toBeVisible();
    await lightbox.locator('[data-testid="diagram-lightbox-close"]').click();
    await expect(lightbox).not.toBeVisible();
    await expect(inspectTrigger).toBeFocused();

    // Collapsible Archive Bar starts collapsed by default
    const archiveToggle = projectsSection.locator('[data-testid="projects-archive-toggle"]');
    await expect(archiveToggle).toBeVisible();
    await expect(archiveToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(archiveToggle).toContainText('Early Works & University Archive (2016–2018)');
    await expect(projectsSection.locator('[data-testid="projects-archive-panel"]')).toHaveCount(0);

    // Expand archive via click and inspect enriched cards
    await archiveToggle.click();
    await expect(archiveToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(projectsSection.locator('[data-testid="projects-archive-panel"]')).toBeVisible();

    const archiveCards = projectsSection.locator('[data-testid="archive-project-card"]');
    await expect(archiveCards).toHaveCount(3);

    const tradamsCard = archiveCards.filter({ hasText: 'Tradams - RetroGame' });
    await expect(tradamsCard.locator('[data-testid="archive-project-date"]')).toContainText('2017');
    await expect(tradamsCard.locator('[data-testid="archive-project-description"]')).toContainText(
      'Amstrad CPC 464'
    );
    await expect(tradamsCard.locator('[data-testid="archive-project-tags"] li')).toHaveCount(3);
    await expect(tradamsCard.locator('[data-testid="project-link"]')).toContainText(
      'Watch on YouTube'
    );

    const vesperCard = archiveCards.filter({ hasText: 'Vesper' });
    await expect(vesperCard.locator('[data-testid="archive-project-date"]')).toContainText('2016');
    await expect(vesperCard.locator('[data-testid="archive-project-description"]')).toContainText(
      'Third-person video game'
    );
    await expect(vesperCard.locator('[data-testid="archive-project-tags"] li')).toHaveCount(2);
    await expect(vesperCard.locator('[data-testid="project-link"]')).toHaveCount(0);
    await expect(vesperCard.locator('[data-testid="project-archive-badge"]')).toContainText(
      "Academic Archive · Universitat d'Alacant"
    );

    const daveCard = archiveCards.filter({ hasText: 'Dangerous Dave' });
    await expect(daveCard.locator('[data-testid="archive-project-date"]')).toContainText('2016');
    await expect(daveCard.locator('[data-testid="archive-project-description"]')).toContainText(
      'Dangerous Dave'
    );
    await expect(daveCard.locator('[data-testid="archive-project-tags"] li')).toHaveCount(2);
    await expect(daveCard.locator('[data-testid="project-link"]')).toContainText(
      'Watch on YouTube'
    );

    // Collapse via keyboard Enter
    await archiveToggle.focus();
    await page.keyboard.press('Enter');
    await expect(archiveToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(projectsSection.locator('[data-testid="projects-archive-panel"]')).toHaveCount(0);
  });

  test('should render cleanly in Sepia, Noir, Cinema, and Classic modes', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/');

    // Cinema mode (Sepia)
    const projectsNav = page.locator('a[href="#projects"]:not(.skip-link)').first();
    await projectsNav.waitFor({ state: 'visible' });
    await projectsNav.click();
    await page.waitForSelector('app-projects');
    await expect(page.locator('[data-testid="projects-section"]')).toBeVisible();
    await expect(page.locator('[data-testid="project-tab"]')).toHaveCount(3);
    await expect(page.locator('[data-testid="project-card"]')).toHaveCount(1);
    const previewImg = page.locator('[data-testid="project-preview"] img');
    await expect(previewImg).toHaveAttribute('src', /angular-helpers-architecture\.svg$/);

    // Switch to Film Noir in Cinema mode and verify lightbox opens cleanly
    const noirToggle = page.locator('.noir-toggle');
    await noirToggle.click();
    await expect(page.locator('.film-container')).toHaveAttribute('data-theme', 'noir');
    await expect(previewImg).toHaveAttribute('src', /angular-helpers-architecture-noir\.svg$/);
    await expect(page.locator('[data-testid="projects-archive-toggle"]')).toHaveAttribute(
      'aria-expanded',
      'false'
    );
    await page.locator('[data-testid="inspect-diagram-btn"]').click();
    await expect(page.locator('[data-testid="diagram-lightbox"]')).toBeVisible();
    await expect(page.locator('[data-testid="diagram-lightbox-image"]')).toHaveAttribute(
      'src',
      /angular-helpers-architecture-noir\.svg$/
    );
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-testid="diagram-lightbox"]')).not.toBeVisible();

    // Switch to Classic mode in Film Noir
    const viewToggle = page.locator('.view-mode-toggle');
    await viewToggle.click();
    await expect(page.locator('.film-container')).toHaveAttribute('data-view-mode', 'standard');
    await page.locator('[data-testid="projects-section"]').scrollIntoViewIfNeeded();
    await expect(previewImg).toBeVisible();
    await expect(previewImg).toHaveAttribute('src', /angular-helpers-architecture-noir\.svg$/);

    // Switch back to Sepia in Classic mode
    await noirToggle.click();
    await expect(page.locator('.film-container')).toHaveAttribute('data-theme', 'sepia');
    await expect(previewImg).toHaveAttribute('src', /angular-helpers-architecture\.svg$/);
    await expect(page.locator('[data-testid="projects-archive-toggle"]')).toBeVisible();
  });
});
