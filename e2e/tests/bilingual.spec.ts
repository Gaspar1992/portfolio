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

    // Copy Recruiter Brief from #contact (single home for primary recruiter actions)
    await page.locator('#contact').scrollIntoViewIfNeeded();
    const copyBriefBtn = page.locator('[data-testid="contact-copy-recruiter-brief"]');
    await expect(copyBriefBtn).toBeVisible();
    await copyBriefBtn.click();
    await expect(copyBriefBtn).toContainText('Resumen copiado');
  });

  test('switches language from mobile navigation drawer', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    await page.locator('.mobile-menu-toggle').click();
    const mobileEsBtn = page.locator('[data-testid="drawer-lang-switch-es"]');
    await expect(mobileEsBtn).toBeVisible();
    await mobileEsBtn.click();

    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect(page.locator('[data-testid="mobile-nav-scrim"]')).toHaveAttribute(
      'aria-label',
      'Cerrar menú de navegación'
    );
    await expect(page.locator('[data-testid="nav-drawer-cv-link"]')).toHaveAttribute(
      'href',
      'cv-gaspar-rodriguez-es.pdf'
    );
  });

  test('renders Spanish copy without English leaks across header, modals, blueprint SVG, lightbox, and contact inquiry brief', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 900 });
    await page.goto('/?lang=es');

    await expect(page.locator('html')).toHaveAttribute('lang', 'es');

    // Header navigation controls in Cinema mode
    const viewToggle = page.locator('button.view-mode-toggle');
    await expect(viewToggle.locator('.view-mode-label')).toHaveText('Cine');
    await expect(viewToggle).toHaveAttribute(
      'aria-label',
      'Modo de vista: Cine. Cambiar a Clásico'
    );

    const effectsToggle = page.locator('button.effects-toggle');
    await expect(effectsToggle).toHaveAttribute('aria-label', 'Pausar efectos ambientales');
    await expect(effectsToggle).toHaveAttribute('title', 'Pausar efectos ambientales');
    await effectsToggle.click();
    await expect(effectsToggle).toHaveAttribute('aria-label', 'Reanudar efectos ambientales');
    await expect(effectsToggle).toHaveAttribute('title', 'Reanudar efectos ambientales');
    await effectsToggle.click();

    const noirToggle = page.locator('[data-testid="noir-toggle"]');
    await expect(noirToggle).toHaveAttribute('aria-label', 'Tema: Sepia. Cambiar a Film Noir');
    await noirToggle.click();
    await expect(noirToggle).toHaveAttribute('aria-label', 'Tema: Film Noir. Cambiar a Sepia');
    await noirToggle.click();

    // Keyboard shortcuts modal close button
    await page.locator('button.keyboard-toggle').click();
    const shortcutsDialog = page.locator('dialog#keyboard-panel');
    await expect(shortcutsDialog).toBeVisible();
    const shortcutsCloseBtn = shortcutsDialog.locator('.modal-close');
    await expect(shortcutsCloseBtn).toHaveText('Cerrar ×');
    await expect(shortcutsCloseBtn).not.toContainText('Close ×');
    await expect(shortcutsCloseBtn).toHaveAttribute('aria-label', 'Cerrar atajos de teclado');
    await shortcutsCloseBtn.click();
    await expect(shortcutsDialog).toBeHidden();

    // Inline project blueprint SVG and ARIA labels
    const projectsAnchor = page.locator('#projects');
    await projectsAnchor.evaluate((el) =>
      el.scrollIntoView({ behavior: 'instant', block: 'start' })
    );

    const blueprintSvg = page.locator('[data-testid="blueprint-svg"]').first();
    await expect(blueprintSvg).toBeVisible();
    await expect(blueprintSvg.locator('.bp-hint')).toHaveText(
      'SELECCIONA CUALQUIER CAPA CON CLIC O FLECHAS'
    );
    await expect(blueprintSvg).toHaveAttribute('aria-label', /plano de arquitectura interactivo/);
    await expect(blueprintSvg).not.toHaveAttribute(
      'aria-label',
      /interactive architecture blueprint/
    );

    const firstLayer = blueprintSvg.locator('[data-testid="blueprint-layer"]').first();
    await expect(firstLayer).toHaveAttribute('aria-label', /^Capa /);
    await expect(firstLayer).not.toHaveAttribute('aria-label', /^Layer /);

    const expandBtn = page.locator('[data-testid="inspect-diagram-btn"]').first();
    await expect(expandBtn).toHaveAttribute(
      'aria-label',
      /^Ampliar plano de arquitectura e inspector ADR de /
    );
    await expect(expandBtn).not.toHaveAttribute('aria-label', /^Expand architecture blueprint/);

    // Blueprint lightbox modal close button, CTA, and caption
    await expandBtn.click();
    const lightbox = page.locator('[data-testid="diagram-lightbox"]');
    await expect(lightbox).toBeVisible();

    const lightboxCloseBtn = page.locator('[data-testid="diagram-lightbox-close"]');
    await expect(lightboxCloseBtn).toHaveText('Cerrar ×');
    await expect(lightboxCloseBtn).not.toContainText('Close ×');
    await expect(lightboxCloseBtn).toHaveAttribute('aria-label', 'Cerrar visor de diagrama');

    const lightboxDiscussBtn = page.locator('[data-testid="lightbox-discuss-btn"]');
    await expect(lightboxDiscussBtn).toHaveText('Hablar sobre esta Arquitectura');
    await expect(lightboxDiscussBtn).not.toContainText('Discuss This Architecture');

    const lightboxCaption = page.locator('#diagram-lightbox-caption');
    await expect(lightboxCaption).toContainText('Selecciona cualquier capa arquitectónica');
    await expect(lightboxCaption).not.toContainText('Select any architectural layer');

    // Trigger discuss-architecture flow from lightbox and verify Spanish contact inquiry brief
    await lightboxDiscussBtn.click();
    const inquiryBanner = page.locator('[data-testid="contact-inquiry-context"]');
    await expect(inquiryBanner).toBeVisible();
    const inquiryBrief = page.locator('[data-testid="contact-inquiry-brief"]');
    await expect(inquiryBrief).toContainText('Compromiso:');
    await expect(inquiryBrief).not.toContainText('Tradeoff:');
    await expect(inquiryBrief).not.toContainText('Layer ');

    // Toggle Classic mode and verify localized label and ARIA attribute
    await viewToggle.click();
    await expect(viewToggle.locator('.view-mode-label')).toHaveText('Clásico');
    await expect(viewToggle).toHaveAttribute(
      'aria-label',
      'Modo de vista: Clásico. Cambiar a Cine'
    );
  });
});
