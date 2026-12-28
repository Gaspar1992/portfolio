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

    const blueprint = spotlight.locator('[data-testid="project-blueprint"]');
    await expect(blueprint).toBeVisible();
    await expect(blueprint).toHaveAttribute('data-variant', 'worker-sandbox');
    const blueprintLayers = blueprint.locator('[data-testid="blueprint-layer"]');
    await expect(blueprintLayers).toHaveCount(3);
    await expect(blueprintLayers.nth(1)).toHaveAttribute('aria-pressed', 'true');
    await expect(spotlight.locator('[data-testid="adr-title"]')).toContainText('ADR-02');

    // Interactive SVG layer selection via keyboard updates ADR panel
    await blueprintLayers.nth(1).focus();
    await page.keyboard.press('ArrowDown');
    await expect(blueprintLayers.nth(2)).toHaveAttribute('aria-pressed', 'true');
    await expect(spotlight.locator('[data-testid="adr-title"]')).toContainText('ADR-03');

    const tags = spotlight.locator('[data-testid="project-tags"] .tag-deco');
    await expect(tags).toHaveCount(4);

    const githubCta = spotlight.locator('[data-testid="project-link"]');
    await expect(githubCta).toContainText('Explore on GitHub');
    await expect(githubCta).toHaveAttribute('href', /github\.com\/Gaspar1992\/angular-helpers/);

    // Keyboard tab navigation: ArrowRight -> End -> Home -> ArrowLeft
    await tabs.nth(0).focus();
    await page.keyboard.press('ArrowRight');
    await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
    await expect(page).toHaveURL(/#projects\/angular-nx-platform$/);
    await expect(spotlight.locator('[data-testid="project-name"]')).toContainText(
      'Angular & Nx Platform'
    );
    await expect(spotlight.locator('[data-testid="project-blueprint"]')).toHaveAttribute(
      'data-variant',
      'nx-monorepo'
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
    await expect(page).toHaveURL(/#projects\/ai-systems-mcps$/);
    await expect(spotlight.locator('[data-testid="project-name"]')).toContainText(
      'AI Systems & MCPs'
    );
    await expect(spotlight.locator('[data-testid="project-blueprint"]')).toHaveAttribute(
      'data-variant',
      'agentic-mcp'
    );
    await expect(spotlight.locator('[data-testid="project-narrative"]')).toContainText('MCP');
    await expect(spotlight.locator('[data-testid="project-discuss-btn"]')).toContainText(
      'Discuss This Architecture'
    );

    await page.keyboard.press('Home');
    await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true');
    await expect(page).toHaveURL(/#projects\/angular-helpers$/);
    await expect(spotlight.locator('[data-testid="project-name"]')).toContainText(
      'Angular-helpers'
    );

    // Native <dialog> Interactive Blueprint & ADR Inspector: open, switch layer, close with Escape, restore focus
    const inspectTrigger = spotlight.locator('[data-testid="inspect-diagram-btn"]');
    await inspectTrigger.click();

    const lightbox = page.locator('[data-testid="diagram-lightbox"]');
    await expect(lightbox).toBeVisible();
    await expect(lightbox).toHaveAttribute('open', '');
    await expect(lightbox.locator('[data-testid="diagram-lightbox-blueprint"]')).toBeVisible();
    await expect(lightbox.locator('[data-testid="diagram-lightbox-adr"]')).toBeVisible();
    const modalLayers = lightbox.locator('[data-testid="blueprint-layer"]');
    await modalLayers.nth(0).click();
    await expect(lightbox.locator('[data-testid="adr-title"]')).toContainText('ADR-01');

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
    const blueprint = page.locator('[data-testid="project-blueprint"]');
    await expect(blueprint).toBeVisible();
    await expect(blueprint.locator('[data-testid="blueprint-layer"]')).toHaveCount(3);

    // Switch to Film Noir in Cinema mode and verify lightbox opens cleanly
    const noirToggle = page.locator('.noir-toggle');
    await noirToggle.click();
    await expect(page.locator('.film-container')).toHaveAttribute('data-theme', 'noir');
    await expect(blueprint).toBeVisible();
    await expect(page.locator('[data-testid="projects-archive-toggle"]')).toHaveAttribute(
      'aria-expanded',
      'false'
    );
    await page.locator('[data-testid="inspect-diagram-btn"]').click();
    await expect(page.locator('[data-testid="diagram-lightbox"]')).toBeVisible();
    await expect(page.locator('[data-testid="diagram-lightbox-blueprint"]')).toBeVisible();
    await expect(page.locator('[data-testid="diagram-lightbox-adr"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-testid="diagram-lightbox"]')).not.toBeVisible();

    // Switch to Classic mode in Film Noir
    const viewToggle = page.locator('.view-mode-toggle');
    await viewToggle.click();
    await expect(page.locator('.film-container')).toHaveAttribute('data-view-mode', 'standard');
    await page.locator('[data-testid="projects-section"]').scrollIntoViewIfNeeded();
    await expect(blueprint).toBeVisible();

    // Switch back to Sepia in Classic mode
    await noirToggle.click();
    await expect(page.locator('.film-container')).toHaveAttribute('data-theme', 'sepia');
    await expect(blueprint).toBeVisible();
    await expect(page.locator('[data-testid="projects-archive-toggle"]')).toBeVisible();
  });

  test('should support #projects/<slug> deep links and contextual handoff to Contact', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });

    // Direct load of #projects/angular-nx-platform activates tab 2 and preserves hash
    await page.goto('/#projects/angular-nx-platform');
    await page.waitForSelector('[data-testid="projects-section"]');
    await page.locator('[data-testid="projects-section"]').scrollIntoViewIfNeeded();

    const tabs = page.locator('[data-testid="project-tab"]');
    await expect(tabs.nth(1)).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('[data-testid="project-name"]')).toContainText(
      'Angular & Nx Platform'
    );
    await expect(page).toHaveURL(/#projects\/angular-nx-platform$/);
    await expect(page.locator('[data-testid="project-copy-link"]')).toBeVisible();

    // Direct load of #projects/ai-systems-mcps activates tab 3 and preserves hash
    await page.goto('/#projects/ai-systems-mcps');
    await page.waitForSelector('[data-testid="projects-section"]');
    await page.locator('[data-testid="projects-section"]').scrollIntoViewIfNeeded();
    await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('[data-testid="project-name"]')).toContainText('AI Systems & MCPs');
    await expect(page).toHaveURL(/#projects\/ai-systems-mcps$/);

    // Discuss This Architecture scrolls to Contact with contextual inquiry banner
    await page.locator('[data-testid="project-discuss-btn"]').click();
    await page.waitForSelector('[data-testid="contact-section"]');
    const inquiryBanner = page.locator('[data-testid="contact-inquiry-context"]');
    await expect(inquiryBanner).toBeVisible();
    await expect(page.locator('[data-testid="contact-inquiry-topic"]')).toContainText(
      'AI Systems & MCPs'
    );
    await expect(page.locator('[data-testid="contact-inquiry-topic"]')).toContainText('ADR-02');
    await expect(page.locator('[data-testid="contact-copy-brief"]')).toBeVisible();

    // Clear Context returns to general contact mode
    await page.locator('[data-testid="contact-clear-context"]').click();
    await expect(inquiryBanner).toHaveCount(0);
  });

  test('should anchor blueprint sticky on desktop, render inline verifiable artifacts across all 3 featured projects, and expose verified links', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/#projects');
    await page.waitForSelector('[data-testid="projects-section"]');

    const projectsSection = page.locator('[data-testid="projects-section"]');
    await projectsSection.scrollIntoViewIfNeeded();

    const blueprintColumn = projectsSection.locator('.spotlight-media--blueprint');
    await expect(blueprintColumn).toHaveCSS('position', 'sticky');

    // Tab 1 (proj-004 Angular-helpers): inline dossier visible without opening lightbox
    const dossier = projectsSection.locator('[data-testid="project-artifacts-dossier"]');
    await expect(dossier).toBeVisible();
    await expect(dossier.locator('[data-testid="artifact-dossier-item"]')).toHaveCount(1);
    await expect(dossier.locator('[data-testid="artifact-dossier-link"]').first()).toHaveAttribute(
      'href',
      /github\.com\/Gaspar1992\/angular-helpers/
    );
    await expect(
      projectsSection.locator('[data-testid="project-adr-panel"] [data-testid="adr-artifacts"]')
    ).toHaveCount(0);

    // Tab 2 (proj-005 Angular & Nx Platform): sanitized enterprise specs visible inline
    const tabs = projectsSection.locator('[data-testid="project-tab"]');
    await tabs.nth(1).click();
    await expect(dossier).toBeVisible();
    await expect(dossier.locator('[data-testid="artifacts-dossier-badge"]')).toContainText(
      'Sanitized Spec'
    );
    await expect(dossier.locator('[data-testid="artifact-dossier-item"]')).toHaveCount(2);
    await expect(dossier).toContainText('Nx Boundary Matrix');
    await expect(dossier).toContainText('Affected Pipeline Blueprint');
    await expect(dossier.locator('[data-testid="artifact-spec-note"]')).toHaveCount(2);
    await expect(dossier.locator('[data-testid="artifact-proof-badge"]')).toHaveCount(2);
    await expect(dossier.locator('[data-testid="artifact-proof-badge"]').first()).toContainText(
      'Private Enterprise'
    );

    // Tab 3 (proj-006 AI Systems & MCPs): verified source links on all 3 ADRs and dossier Open links
    await tabs.nth(2).click();
    await expect(dossier).toBeVisible();
    await expect(dossier.locator('[data-testid="artifacts-dossier-badge"]')).toContainText(
      'Verified Proof'
    );
    await expect(dossier.locator('[data-testid="artifact-dossier-item"]')).toHaveCount(2);
    const dossierLinks = dossier.locator('[data-testid="artifact-dossier-link"]');
    await expect(dossierLinks).toHaveCount(2);
    await expect(dossierLinks.nth(0)).toHaveAttribute(
      'href',
      /github\.com\/Gaspar1992\/portfolio\/blob\/main\/\.github\/workflows\/tests\.yml/
    );
    await expect(dossierLinks.nth(1)).toHaveAttribute(
      'href',
      'https://github.com/Gaspar1992/portfolio'
    );

    const blueprintLayers = projectsSection.locator('[data-testid="blueprint-layer"]');
    const adrEvidenceLink = projectsSection.locator(
      '[data-testid="project-adr-panel"] .adr-evidence-link'
    );

    // Default Layer 2 -> ADR-02
    await expect(adrEvidenceLink).toHaveAttribute(
      'href',
      /github\.com\/Gaspar1992\/portfolio\/blob\/main\/scripts\/sync-static-metadata\.mjs/
    );
    // Layer 1 -> ADR-01
    await blueprintLayers.nth(0).click();
    await expect(adrEvidenceLink).toHaveAttribute(
      'href',
      /github\.com\/Gaspar1992\/portfolio\/blob\/main\/scripts\/validate-profile\.mjs/
    );
    // Layer 3 -> ADR-03
    await blueprintLayers.nth(2).click();
    await expect(adrEvidenceLink).toHaveAttribute(
      'href',
      /github\.com\/Gaspar1992\/portfolio\/blob\/main\/\.github\/workflows\/tests\.yml/
    );

    // Narrow mobile viewport disables sticky positioning
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(blueprintColumn).toHaveCSS('position', 'static');
  });
});
