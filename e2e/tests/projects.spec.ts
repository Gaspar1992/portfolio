import { expect, test } from '@playwright/test';
import {
  getArchivedGeneratedProjects,
  getFeaturedGeneratedProjects,
} from '../helpers/profile-data';

const featuredProjects = getFeaturedGeneratedProjects();
const archivedProjects = getArchivedGeneratedProjects();
const angularHelpersIndex = featuredProjects.findIndex((p) => p.name === 'Angular-helpers');
const nxPlatformIndex = featuredProjects.findIndex((p) => p.name === 'Angular & Nx Platform');
const aiSystemsIndex = featuredProjects.findIndex((p) => p.name === 'AI Systems & MCPs');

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

    // Art Deco reel tabs derived from generated profile data
    const tabs = projectsSection.locator('[data-testid="project-tab"]');
    expect(featuredProjects.length).toBeGreaterThanOrEqual(3);
    await expect(tabs).toHaveCount(featuredProjects.length);
    await expect(tabs.nth(angularHelpersIndex)).toContainText('Angular-helpers');
    await expect(tabs.nth(nxPlatformIndex)).toContainText('Angular & Nx Platform');
    await expect(tabs.nth(aiSystemsIndex)).toContainText('AI Systems & MCPs');
    await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true');

    if (angularHelpersIndex > 0) {
      await tabs.nth(angularHelpersIndex).click();
      await expect(tabs.nth(angularHelpersIndex)).toHaveAttribute('aria-selected', 'true');
    }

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

    // Keyboard tab navigation: ArrowRight -> End -> Home
    await tabs.nth(angularHelpersIndex).focus();
    await page.keyboard.press('ArrowRight');
    const nextTabIndex = (angularHelpersIndex + 1) % featuredProjects.length;
    await expect(tabs.nth(nextTabIndex)).toHaveAttribute('aria-selected', 'true');
    if (nxPlatformIndex !== nextTabIndex) {
      await tabs.nth(nxPlatformIndex).click();
      await expect(tabs.nth(nxPlatformIndex)).toHaveAttribute('aria-selected', 'true');
    }
    await expect(page).toHaveURL(/#projects\/angular-nx-platform(\?|$)/);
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
    const lastTabIndex = featuredProjects.length - 1;
    await expect(tabs.nth(lastTabIndex)).toHaveAttribute('aria-selected', 'true');
    if (aiSystemsIndex !== lastTabIndex) {
      await tabs.nth(aiSystemsIndex).click();
      await expect(tabs.nth(aiSystemsIndex)).toHaveAttribute('aria-selected', 'true');
    }
    await expect(page).toHaveURL(/#projects\/ai-systems-mcps(\?|$)/);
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

    await tabs.nth(aiSystemsIndex).focus();
    await page.keyboard.press('Home');
    await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true');
    if (angularHelpersIndex > 0) {
      await tabs.nth(angularHelpersIndex).click();
      await expect(tabs.nth(angularHelpersIndex)).toHaveAttribute('aria-selected', 'true');
    }
    await expect(page).toHaveURL(/#projects\/angular-helpers(\?|$)/);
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
    await expect(archiveToggle).toContainText('Systems Foundations Vault (2016–2018)');
    await expect(projectsSection.locator('[data-testid="projects-archive-panel"]')).toHaveCount(0);

    // Expand archive via click and inspect enriched cards
    await archiveToggle.click();
    await expect(archiveToggle).toHaveAttribute('aria-expanded', 'true');
    await expect(projectsSection.locator('[data-testid="projects-archive-panel"]')).toBeVisible();

    const archiveCards = projectsSection.locator('[data-testid="archive-project-card"]');
    expect(archivedProjects.length).toBeGreaterThanOrEqual(3);
    await expect(archiveCards).toHaveCount(archivedProjects.length);

    const tradamsCard = archiveCards.filter({ hasText: 'Tradams - RetroGame' });
    await expect(tradamsCard.locator('[data-testid="archive-project-preview"]')).toBeVisible();
    await expect(tradamsCard.locator('[data-testid="archive-project-badge"]')).toContainText(
      'Z80 · Amstrad CPC 464'
    );
    await expect(tradamsCard.locator('[data-testid="archive-project-date"]')).toContainText('2017');
    await expect(tradamsCard.locator('[data-testid="archive-project-description"]')).toContainText(
      'Amstrad CPC 464'
    );
    await expect(tradamsCard.locator('[data-testid="archive-project-takeaway"]')).toContainText(
      'Byte-level memory budgets'
    );
    await expect(tradamsCard.locator('[data-testid="archive-project-tags"] li')).toHaveCount(3);
    await expect(tradamsCard.locator('[data-testid="archive-skill-tag"]')).toHaveCount(2);
    await expect(tradamsCard.locator('[data-testid="archive-static-tag"]')).toHaveCount(1);

    // Toggle Vault Film Notes dossier on Tradams card
    const tradamsDossierBtn = tradamsCard.locator('[data-testid="archive-dossier-toggle"]');
    await expect(tradamsDossierBtn).toHaveAttribute('aria-expanded', 'false');
    await tradamsDossierBtn.click();
    await expect(tradamsDossierBtn).toHaveAttribute('aria-expanded', 'true');
    const tradamsDossierPanel = tradamsCard.locator('[data-testid="archive-dossier-panel"]');
    await expect(tradamsDossierPanel).toBeVisible();
    await expect(tradamsDossierPanel).toContainText('Challenge:');
    await expect(tradamsDossierPanel).toContainText('Architecture:');

    const tradamsLinks = tradamsCard.locator('[data-testid="project-link"]');
    await expect(tradamsLinks).toHaveCount(2);
    await expect(tradamsLinks.nth(0)).toContainText('Watch Demo 1');
    await expect(tradamsLinks.nth(1)).toContainText('Watch Demo 2');

    const vesperCard = archiveCards.filter({ hasText: 'Vesper' });
    await expect(vesperCard.locator('[data-testid="archive-project-preview"]')).toBeVisible();
    await expect(vesperCard.locator('[data-testid="archive-project-badge"]')).toContainText(
      'C++ · OpenGL'
    );
    await expect(vesperCard.locator('[data-testid="archive-project-date"]')).toContainText('2016');
    await expect(vesperCard.locator('[data-testid="archive-project-description"]')).toContainText(
      'Third-person video game'
    );
    await expect(vesperCard.locator('[data-testid="archive-project-takeaway"]')).toContainText(
      'Manual scene-graph control'
    );
    await expect(vesperCard.locator('[data-testid="archive-project-tags"] li')).toHaveCount(2);
    await expect(vesperCard.locator('[data-testid="archive-skill-tag"]')).toHaveCount(2);
    await expect(vesperCard.locator('[data-testid="project-link"]')).toHaveCount(0);
    await expect(vesperCard.locator('[data-testid="project-archive-badge"]')).toContainText(
      "Academic Archive · Universitat d'Alacant"
    );

    const daveCard = archiveCards.filter({ hasText: 'Dangerous Dave' });
    await expect(daveCard.locator('[data-testid="archive-project-preview"]')).toBeVisible();
    await expect(daveCard.locator('[data-testid="archive-project-badge"]')).toContainText(
      'C++ · SFML'
    );
    await expect(daveCard.locator('[data-testid="archive-project-date"]')).toContainText('2016');
    await expect(daveCard.locator('[data-testid="archive-project-description"]')).toContainText(
      'Dangerous Dave'
    );
    await expect(daveCard.locator('[data-testid="archive-project-takeaway"]')).toContainText(
      'Deterministic game-loop state machines'
    );
    await expect(daveCard.locator('[data-testid="archive-project-tags"] li')).toHaveCount(2);
    await expect(daveCard.locator('[data-testid="archive-skill-tag"]')).toHaveCount(2);
    await expect(daveCard.locator('[data-testid="project-link"]')).toContainText(
      'Watch on YouTube'
    );

    // Collapse via keyboard Enter
    await archiveToggle.focus();
    await page.keyboard.press('Enter');
    await expect(archiveToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(projectsSection.locator('[data-testid="projects-archive-panel"]')).toHaveCount(0);

    // Re-expand and verify clicking an interactive archive skill tag navigates to Skills Evidence
    await archiveToggle.click();
    await expect(archiveToggle).toHaveAttribute('aria-expanded', 'true');
    const reopenedTradamsCard = projectsSection
      .locator('[data-testid="archive-project-card"]')
      .filter({ hasText: 'Tradams' });
    await reopenedTradamsCard.locator('[data-testid="archive-skill-tag"]').first().click();
    const evidencePanel = page.locator('[data-testid="skill-evidence-panel"]');
    await expect(evidencePanel).toBeVisible();
    await expect(evidencePanel).toContainText('Architectural Design');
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
    await expect(page.locator('[data-testid="project-tab"]')).toHaveCount(featuredProjects.length);
    if (angularHelpersIndex > 0) {
      await page.locator('[data-testid="project-tab"]').nth(angularHelpersIndex).click();
    }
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
    await expect(tabs.nth(nxPlatformIndex)).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('[data-testid="project-name"]')).toContainText(
      'Angular & Nx Platform'
    );
    await expect(page).toHaveURL(/#projects\/angular-nx-platform$/);
    await expect(page.locator('[data-testid="project-copy-link"]')).toBeVisible();

    // Direct load of #projects/ai-systems-mcps activates its tab and preserves hash
    await page.goto('/#projects/ai-systems-mcps');
    await page.waitForSelector('[data-testid="projects-section"]');
    await page.locator('[data-testid="projects-section"]').scrollIntoViewIfNeeded();
    await expect(tabs.nth(aiSystemsIndex)).toHaveAttribute('aria-selected', 'true');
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
    await expect(page.locator('[data-testid="contact-inquiry-direct-action"]')).toBeVisible();
    await expect(page.locator('[data-testid="contact-inquiry-direct-action"]')).toHaveAttribute(
      'href',
      /linkedin\.com/
    );
    await expect(page.locator('[data-testid="contact-copy-brief"]')).toBeVisible();
    await expect(page.locator('[data-testid="contact-playbill-btn"]')).toBeVisible();

    // Clear Context returns to general contact mode, keeps Recruiter Playbill visible, and hides Reset
    await page.locator('[data-testid="contact-clear-context"]').click();
    await expect(inquiryBanner).toHaveCount(0);
    await expect(page.locator('[data-testid="contact-playbill-btn"]')).toBeVisible();
    await expect(page.locator('[data-testid="contact-reset-draft"]')).toHaveCount(0);
  });

  test('should keep blueprint live status mounted, restore focus on subnode close, and pause connector animations across modes and mobile', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/#projects');
    await page.waitForSelector('[data-testid="projects-section"]');

    const projectsSection = page.locator('[data-testid="projects-section"]');
    if (angularHelpersIndex > 0) {
      await projectsSection.locator('[data-testid="project-tab"]').nth(angularHelpersIndex).click();
    }
    const blueprint = projectsSection.locator('[data-testid="project-blueprint"]');
    await expect(blueprint).toBeVisible();

    // 1. Live status region is mounted before any subnode selection
    const statusRegion = blueprint.locator('[data-testid="blueprint-node-status"]');
    await expect(statusRegion).toBeAttached();
    await expect(statusRegion).toHaveAttribute('role', 'status');
    await expect(statusRegion).toHaveAttribute('aria-live', 'polite');
    await expect(statusRegion).toHaveAttribute('aria-atomic', 'true');
    await expect(statusRegion).toHaveText('');

    // Select first subnode and verify status announcement updates while card has no aria-live
    const firstSubnode = blueprint.locator('[data-testid="blueprint-subnode"]').first();
    await firstSubnode.click();

    const nodeCard = blueprint.locator('[data-testid="blueprint-node-card"]');
    await expect(nodeCard).toBeVisible();
    await expect(nodeCard).not.toHaveAttribute('aria-live', /.+/);
    await expect(statusRegion).toContainText('REGEX FACADE');

    // 2. Closing the subnode detail card returns focus to the originating subnode (not BODY)
    const closeBtn = blueprint.locator('[data-testid="blueprint-node-close"]');
    await closeBtn.focus();
    await page.keyboard.press('Enter');
    await expect(nodeCard).toHaveCount(0);
    await expect(firstSubnode).toBeFocused();
    await expect(statusRegion).toHaveText('');

    const getActiveConnectorPlayStates = async (rootSelector: string) =>
      page.evaluate((selector) => {
        const root = document.querySelector(selector);
        if (!root) return [];
        return Array.from(root.querySelectorAll('.bp-connector.is-flow-active')).map(
          (el) => window.getComputedStyle(el).animationPlayState
        );
      }, rootSelector);

    // 3. Cinema Mode: pause and resume connector animations via blueprint toggle
    const pauseToggle = blueprint.locator('[data-testid="blueprint-effects-toggle"]');
    await expect(pauseToggle).toBeVisible();
    await expect(blueprint).toHaveAttribute('data-effects-paused', 'false');
    await expect
      .poll(() => getActiveConnectorPlayStates('[data-testid="projects-section"]'))
      .toContain('running');

    await pauseToggle.click();
    await expect(blueprint).toHaveAttribute('data-effects-paused', 'true');
    await expect(page.locator('.film-container')).toHaveAttribute('data-effects-paused', 'true');
    await expect
      .poll(async () => {
        const states = await getActiveConnectorPlayStates('[data-testid="projects-section"]');
        return states.length > 0 && states.every((state) => state === 'paused');
      })
      .toBe(true);

    // Verify lightbox inherits paused state and can resume
    await blueprint.locator('[data-testid="inspect-diagram-btn"]').click();
    const lightbox = page.locator('[data-testid="diagram-lightbox"]');
    await expect(lightbox).toBeVisible();
    const lightboxBlueprint = lightbox.locator('[data-testid="project-blueprint"]');
    await expect(lightboxBlueprint).toHaveAttribute('data-effects-paused', 'true');
    await expect
      .poll(async () => {
        const states = await getActiveConnectorPlayStates('[data-testid="diagram-lightbox"]');
        return states.length > 0 && states.every((state) => state === 'paused');
      })
      .toBe(true);

    await lightboxBlueprint.locator('[data-testid="blueprint-effects-toggle"]').click();
    await expect(lightboxBlueprint).toHaveAttribute('data-effects-paused', 'false');
    await expect
      .poll(async () => {
        const states = await getActiveConnectorPlayStates('[data-testid="diagram-lightbox"]');
        return states.length > 0 && states.every((state) => state === 'running');
      })
      .toBe(true);

    await page.keyboard.press('Escape');
    await expect(lightbox).not.toBeVisible();

    // 4. Classic Mode: pause and resume connector animations via blueprint toggle
    await page.locator('.view-mode-toggle').click();
    await expect(page.locator('.film-container')).toHaveAttribute('data-view-mode', 'standard');
    await projectsSection.scrollIntoViewIfNeeded();
    await expect(pauseToggle).toBeVisible();

    await pauseToggle.click();
    await expect(blueprint).toHaveAttribute('data-effects-paused', 'true');
    await expect
      .poll(async () => {
        const states = await getActiveConnectorPlayStates('[data-testid="projects-section"]');
        return states.length > 0 && states.every((state) => state === 'paused');
      })
      .toBe(true);

    await pauseToggle.click();
    await expect(blueprint).toHaveAttribute('data-effects-paused', 'false');
    await expect
      .poll(async () => {
        const states = await getActiveConnectorPlayStates('[data-testid="projects-section"]');
        return states.length > 0 && states.every((state) => state === 'running');
      })
      .toBe(true);

    // 5. Mobile viewport: pause and resume connector animations via blueprint toggle
    await page.setViewportSize({ width: 390, height: 844 });
    await projectsSection.scrollIntoViewIfNeeded();
    await expect(pauseToggle).toBeVisible();

    await pauseToggle.click();
    await expect(blueprint).toHaveAttribute('data-effects-paused', 'true');
    await expect
      .poll(async () => {
        const states = await getActiveConnectorPlayStates('[data-testid="projects-section"]');
        return states.length > 0 && states.every((state) => state === 'paused');
      })
      .toBe(true);

    await pauseToggle.click();
    await expect(blueprint).toHaveAttribute('data-effects-paused', 'false');
  });
});
