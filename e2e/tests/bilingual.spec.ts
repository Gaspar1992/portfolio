import { expect, test } from '@playwright/test';

/**
 * E2E Test: Bilingual EN/ES Runtime Switching & Dual CV Links
 */
test.describe('Bilingual EN/ES Support', () => {
  test('switches between EN and ES via header toggle, updates html lang, content, Actualidad, and ES CV hrefs, and persists across reload', async ({
    page,
  }) => {
    await page.goto('/');

    // Default English state
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('[data-testid="lang-switch-en"]')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await expect(page.locator('[data-testid="lang-switch-es"]')).toHaveAttribute(
      'aria-pressed',
      'false'
    );
    await expect(page.locator('[data-testid="nav-cv-link"]')).toHaveAttribute(
      'href',
      'cv-gaspar-rodriguez.pdf'
    );
    await expect(page.locator('[data-testid="hero-cv-link"]')).toHaveAttribute(
      'href',
      'cv-gaspar-rodriguez.pdf'
    );
    await expect(page.locator('[data-testid="hero-proof-strip"]')).toContainText('2022');

    // Switch to Spanish via click
    await page.locator('[data-testid="lang-switch-es"]').click();

    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect(page.locator('[data-testid="lang-switch-es"]')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await expect(page.locator('[data-testid="lang-switch-en"]')).toHaveAttribute(
      'aria-pressed',
      'false'
    );

    // Hero and nav copy localized to Spanish
    await expect(page.locator('.film-label')).toHaveText('PRESENTA');
    await expect(page.locator('[data-testid="hero-cv-link"]')).toContainText('Descargar CV (ES)');
    await expect(page.locator('[data-testid="hero-cv-link"]')).toHaveAttribute(
      'href',
      'cv-gaspar-rodriguez-es.pdf'
    );
    await expect(page.locator('[data-testid="hero-projects-link"]')).toContainText(
      'Explorar Proyectos'
    );
    await expect(page.locator('[data-testid="nav-cv-link"]')).toHaveAttribute(
      'href',
      'cv-gaspar-rodriguez-es.pdf'
    );
    await expect(page.locator('#nav-list a[href="#about"]')).toContainText('Sobre mí');

    // Hero proof strip keeps all 3 metrics in Spanish (matching EN year 2022)
    const proofStrip = page.locator('[data-testid="hero-proof-strip"]');
    await expect(proofStrip).toContainText('Años de experiencia');
    await expect(proofStrip).toContainText('Arquitecto desde');
    await expect(proofStrip).toContainText('2022');
    await expect(proofStrip).toContainText('Proyectos destacados');

    // Scroll to Experience and verify Spanish heading + Actualidad date range
    const experienceAnchor = page.locator('#experience');
    await experienceAnchor.evaluate((el) =>
      el.scrollIntoView({ behavior: 'instant', block: 'start' })
    );
    await expect(page.locator('[data-testid="experience-section"] h2')).toContainText(
      'Experiencia Profesional'
    );
    await expect(page.locator('[data-testid="experience-section"]')).toContainText('Actualidad');

    // Scroll to Projects and verify interactive blueprint + ADR inspector in Spanish
    const projectsAnchor = page.locator('#projects');
    await projectsAnchor.evaluate((el) =>
      el.scrollIntoView({ behavior: 'instant', block: 'start' })
    );
    await expect(page.locator('[data-testid="project-adr-panel"]')).toBeVisible();
    await expect(page.locator('[data-testid="project-adr-panel"]')).toContainText('Decisión:');
    await expect(page.locator('[data-testid="project-adr-panel"]')).toContainText('Compromiso:');
    await expect(page.locator('[data-testid="project-adr-panel"]')).toContainText('Evidencia:');
    await expect(page.locator('[data-testid="project-copy-brief"]')).toContainText(
      'Copiar resumen'
    );

    // Scroll to Certifications and verify Spanish credential names (not EN fallback)
    const certsAnchor = page.locator('#certifications');
    await certsAnchor.evaluate((el) => el.scrollIntoView({ behavior: 'instant', block: 'start' }));
    await expect(page.locator('[data-testid="certifications-section"]')).toContainText(
      'Angular Avanzado: Lleva tus bases al siguiente nivel (Stack MEAN)'
    );

    // Scroll to Contact and verify ES CV download href
    const contactAnchor = page.locator('#contact');
    await contactAnchor.evaluate((el) =>
      el.scrollIntoView({ behavior: 'instant', block: 'start' })
    );
    await expect(page.locator('[data-testid="contact-cv-download"]')).toHaveAttribute(
      'href',
      'cv-gaspar-rodriguez-es.pdf'
    );

    // Reload and verify Spanish preference persists via localStorage
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect(page.locator('.film-label')).toHaveText('PRESENTA');
    await expect(page.locator('[data-testid="nav-cv-link"]')).toHaveAttribute(
      'href',
      'cv-gaspar-rodriguez-es.pdf'
    );

    // Keyboard activation back to EN
    const enBtn = page.locator('[data-testid="lang-switch-en"]');
    await enBtn.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('.film-label')).toHaveText('PRESENTS');
    await expect(page.locator('[data-testid="nav-cv-link"]')).toHaveAttribute(
      'href',
      'cv-gaspar-rodriguez.pdf'
    );
  });

  test('respects ?lang=es query parameter on initial load', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/?lang=es');

    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect(page.locator('.film-label')).toHaveText('PRESENTA');
    await expect(page.locator('[data-testid="hero-headline"]')).toContainText(
      'Arquitecto Front End'
    );
    await expect(page.locator('[data-testid="hero-proof-strip"]')).toContainText(
      'Arquitecto desde'
    );
    await expect(page.locator('[data-testid="hero-cv-link"]')).toHaveAttribute(
      'href',
      'cv-gaspar-rodriguez-es.pdf'
    );
    await expect(page.locator('[data-testid="footer"]')).toContainText('España');
    await expect(page).toHaveTitle(/Arquitecto Front End/);

    // Copy Recruiter Brief directly from footer using synchronous shell summary
    await page.locator('[data-testid="footer-copy-brief"]').click();
    await expect(page.locator('[data-testid="footer-copy-brief"]')).toContainText(
      'Resumen copiado'
    );
  });

  test('switches language from mobile navigation drawer', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    await page.locator('.mobile-menu-toggle').click();
    const mobileEsBtn = page.locator('[data-testid="drawer-lang-switch-es"]');
    await expect(mobileEsBtn).toBeVisible();
    await mobileEsBtn.click();

    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect(page.locator('[data-testid="nav-drawer-cv-link"]')).toHaveAttribute(
      'href',
      'cv-gaspar-rodriguez-es.pdf'
    );
  });
});
