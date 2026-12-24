import { expect, test } from '@playwright/test';

/**
 * E2E Test: Featured Productions Spotlight & Collapsible Archive
 * Verifies editorial curation, interactive archive toggle, and theme/mode compatibility
 */
test.describe('Projects Spotlight & Archive E2E Tests', () => {
  test('should display Angular-helpers spotlight and collapsible university archive', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/#projects');
    await page.waitForSelector('[data-testid="projects-section"]');

    const projectsSection = page.locator('[data-testid="projects-section"]');
    await projectsSection.scrollIntoViewIfNeeded();
    await expect(projectsSection).toBeVisible();

    // Spotlight card for Angular-helpers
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

    // Collapsible Archive Bar
    const archiveToggle = projectsSection.locator('[data-testid="projects-archive-toggle"]');
    await expect(archiveToggle).toBeVisible();
    await expect(archiveToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(archiveToggle).toContainText('Early Works & University Archive (2016–2018)');

    const archiveCards = projectsSection.locator('[data-testid="archive-project-card"]');
    await expect(archiveCards).toHaveCount(3);

    // Verify Tradams & Dangerous Dave have Watch on YouTube CTA, Vesper has Academic Archive badge
    const tradamsCard = archiveCards.filter({ hasText: 'Tradams - RetroGame' });
    await expect(tradamsCard.locator('[data-testid="project-link"]')).toContainText(
      'Watch on YouTube'
    );

    const vesperCard = archiveCards.filter({ hasText: 'Vesper' });
    await expect(vesperCard.locator('[data-testid="project-link"]')).toHaveCount(0);
    await expect(vesperCard.locator('[data-testid="project-archive-badge"]')).toContainText(
      "Academic Archive · Universitat d'Alacant"
    );

    const daveCard = archiveCards.filter({ hasText: 'Dangerous Dave' });
    await expect(daveCard.locator('[data-testid="project-link"]')).toContainText(
      'Watch on YouTube'
    );

    // Toggle collapse and re-expand via click and keyboard
    await archiveToggle.click();
    await expect(archiveToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(projectsSection.locator('[data-testid="projects-archive-panel"]')).toHaveCount(0);

    await archiveToggle.focus();
    await page.keyboard.press('Enter');
    await expect(archiveToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(projectsSection.locator('[data-testid="projects-archive-panel"]')).toBeVisible();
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
    await expect(page.locator('[data-testid="project-card"]')).toHaveCount(1);
    const previewImg = page.locator('[data-testid="project-preview"] img');
    await expect(previewImg).toHaveAttribute('src', /angular-helpers-architecture\.svg$/);

    // Switch to Film Noir in Cinema mode
    const noirToggle = page.locator('.noir-toggle');
    await noirToggle.click();
    await expect(page.locator('.film-container')).toHaveAttribute('data-theme', 'noir');
    await expect(previewImg).toHaveAttribute('src', /angular-helpers-architecture-noir\.svg$/);
    await expect(page.locator('[data-testid="projects-archive-toggle"]')).toBeVisible();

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
    await expect(page.locator('[data-testid="projects-archive-panel"]')).toBeVisible();
  });
});
