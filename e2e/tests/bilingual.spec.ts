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
    await expect(page.locator('[data-testid="nav-cv-link"]')).toHaveRole('button');
    await expect(page.locator('[data-testid="nav-cv-link"]')).toHaveAttribute(
      'aria-haspopup',
      'dialog'
    );
    await expect(page.locator('[data-testid="nav-cv-link"]')).not.toHaveAttribute('href');
    await expect(page.locator('[data-testid="nav-cv-link"]')).toContainText(
      'Preview & Download CV'
    );
    await expect(page.locator('[data-testid="hero-cv-link"]')).toHaveRole('button');
    await expect(page.locator('[data-testid="hero-cv-link"]')).toHaveAttribute(
      'aria-haspopup',
      'dialog'
    );
    await expect(page.locator('[data-testid="hero-cv-link"]')).not.toHaveAttribute('href');
    await expect(page.locator('[data-testid="hero-cv-link"]')).toContainText(
      'Preview & Download CV'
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
    await expect(page.locator('[data-testid="hero-cv-link"]')).toContainText('Ver y descargar CV');
    await expect(page.locator('[data-testid="hero-cv-link"]')).not.toContainText('(ES)');
    await expect(page.locator('[data-testid="hero-cv-link"]')).not.toHaveAttribute('href');
    await expect(page.locator('[data-testid="hero-projects-link"]')).toContainText(
      'Explorar Proyectos'
    );
    await expect(page.locator('[data-testid="nav-cv-link"]')).toContainText('Ver y descargar CV');
    await expect(page.locator('[data-testid="nav-cv-link"]')).not.toHaveAttribute('href');
    await expect(page.locator('#nav-list a[href="#about"]')).toContainText('Sobre mí');

    // Hero proof strip keeps all 3 metrics in Spanish (matching EN year 2022)
    const proofStrip = page.locator('[data-testid="hero-proof-strip"]');
    await expect(proofStrip).toContainText('Años de experiencia');
    await expect(proofStrip).toContainText('Arquitecto desde');
    await expect(proofStrip).toContainText('2022');
    await expect(proofStrip).toContainText('Proyectos destacados');

    // Scroll to About and verify localized Spanish conceptual skill labels
    const aboutAnchor = page.locator('#about');
    await aboutAnchor.evaluate((el) => el.scrollIntoView({ behavior: 'instant', block: 'start' }));
    const aboutSkills = page.locator('[data-testid="about-skills"]');
    await expect(aboutSkills).toContainText('Diseño Arquitectónico');
    await expect(aboutSkills).toContainText('Patrones de Diseño');
    await expect(aboutSkills).toContainText('Monorrepo Nx');
    await expect(aboutSkills).not.toContainText('Architectural Design');
    await expect(aboutSkills).not.toContainText('Design Patterns');

    // Scroll to Experience and verify Spanish heading + Actualidad date range
    const experienceAnchor = page.locator('#experience');
    await experienceAnchor.evaluate((el) =>
      el.scrollIntoView({ behavior: 'instant', block: 'start' })
    );
    await expect(page.locator('[data-testid="experience-section"] h2')).toContainText(
      'Experiencia Profesional'
    );
    await expect(page.locator('[data-testid="experience-section"]')).toContainText('Actualidad');
    await expect(page.locator('[data-testid="experience-section"]')).toContainText(
      'Diseño Arquitectónico'
    );
    await expect(page.locator('[data-testid="experience-section"]')).not.toContainText(
      'Architectural Design'
    );

    // Navigate to Projects and verify Spanish featured titles, blueprint, and ADR inspector
    await page.locator('#nav-list a[href="#projects"]').click();
    const projectTabs = page.locator('[data-testid="project-tab"]');
    await expect(projectTabs.nth(1)).toContainText('02 · Plataforma Angular y Nx');
    await expect(projectTabs.nth(2)).toContainText('03 · Sistemas de IA y MCPs');
    await expect(page.locator('[data-testid="project-adr-panel"]')).toBeVisible();
    await expect(page.locator('[data-testid="project-adr-panel"]')).toContainText('Decisión:');
    await expect(page.locator('[data-testid="project-adr-panel"]')).toContainText('Compromiso:');
    await expect(page.locator('[data-testid="project-adr-panel"]')).toContainText('Evidencia:');
    await expect(page.locator('[data-testid="project-copy-brief"]')).toContainText(
      'Copiar resumen'
    );

    // Inspect proj-005 and proj-006 in Spanish
    await projectTabs.nth(1).click();
    await expect(page.locator('[data-testid="project-name"]')).toContainText(
      'Plataforma Angular y Nx'
    );
    await expect(page.locator('[data-testid="project-tags"]')).toContainText('Monorrepo Nx');
    await expect(page.locator('[data-testid="project-tags"]')).toContainText('Patrones de Diseño');
    await expect(page.locator('[data-testid="projects-section"]')).not.toContainText(
      '03 · UI COMPARTIDA'
    );

    await projectTabs.nth(2).click();
    await expect(page.locator('[data-testid="project-name"]')).toContainText(
      'Sistemas de IA y MCPs'
    );
    await expect(page.locator('[data-testid="project-tags"]')).toContainText('Flujos de IA');
    await expect(page.locator('[data-testid="project-tags"]')).toContainText('Subagentes');
    await expect(page.locator('[data-testid="project-tags"]')).toContainText(
      'Skills Personalizadas'
    );

    // Navigate to Skills and verify clicking a localized conceptual skill opens its linked evidence
    await page.locator('#nav-list a[href="#skills"]').click();
    const archSkillBtn = page.locator('#skill-btn-architectural-design');
    await expect(archSkillBtn).toContainText('Diseño Arquitectónico');
    await archSkillBtn.click();
    const evidencePanel = page.locator('[data-testid="skill-evidence-panel"]');
    await expect(evidencePanel).toBeVisible();
    await expect(evidencePanel).toContainText('Evidencia de Diseño Arquitectónico');
    await expect(evidencePanel).toContainText('Plataforma Angular y Nx');

    // Scroll to Certifications and verify Spanish credential names (not EN fallback)
    const certsAnchor = page.locator('#certifications');
    await certsAnchor.evaluate((el) => el.scrollIntoView({ behavior: 'instant', block: 'start' }));
    await expect(page.locator('[data-testid="certifications-section"]')).toContainText(
      'Angular Avanzado: Lleva tus bases al siguiente nivel (Stack MEAN)'
    );

    // Scroll to Contact and verify consolidated Spanish controls and guarded Reset
    const contactAnchor = page.locator('#contact');
    await contactAnchor.evaluate((el) =>
      el.scrollIntoView({ behavior: 'instant', block: 'start' })
    );
    await expect(page.locator('[data-testid="contact-playbill-btn"]')).toContainText(
      'Dossier Playbill'
    );
    await expect(page.locator('[data-testid="contact-email-fallback"]')).toContainText(
      'El correo directo se comparte bajo petición.'
    );
    await expect(page.locator('[data-testid="contact-reset-draft"]')).toHaveCount(0);
    await page.locator('[data-testid="contact-topic-role"]').click();
    await expect(page.locator('[data-testid="contact-reset-draft"]')).toBeVisible();
    await page.locator('[data-testid="contact-reset-draft"]').click();
    await expect(page.locator('[data-testid="contact-reset-draft"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="contact-draft-subject"]')).toContainText(
      'Consulta sobre consultoría de arquitectura'
    );

    // Reload and verify Spanish preference persists via localStorage
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('lang', 'es');
    await expect(page.locator('.film-label')).toHaveText('PRESENTA');
    await expect(page.locator('[data-testid="nav-cv-link"]')).toContainText('Ver y descargar CV');

    // Keyboard activation back to EN
    const enBtn = page.locator('[data-testid="lang-switch-en"]');
    await enBtn.focus();
    await page.keyboard.press('Enter');
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('.film-label')).toHaveText('PRESENTS');
    await expect(page.locator('[data-testid="nav-cv-link"]')).toContainText(
      'Preview & Download CV'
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
    await expect(page.locator('[data-testid="hero-cv-link"]')).toHaveRole('button');
    await expect(page.locator('[data-testid="hero-cv-link"]')).toHaveAttribute(
      'aria-haspopup',
      'dialog'
    );
    await expect(page.locator('[data-testid="hero-cv-link"]')).not.toHaveAttribute('href');
    await expect(page.locator('[data-testid="hero-cv-link"]')).toContainText('Ver y descargar CV');
    const footer = page.locator('[data-testid="footer"]');
    await expect(async () => {
      await footer.evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
      await expect(page.locator('app-footer')).toBeAttached({ timeout: 1000 });
    }).toPass({ timeout: 10_000 });
    await expect(footer).toContainText('España');
    await expect(page).toHaveTitle(/Arquitecto Front End/);

    // Footer colophon keeps only Rewind Reel without duplicate recruiter brief controls
    await expect(page.locator('[data-testid="footer-copy-brief"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="footer-back-to-top"]')).toBeVisible();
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
    await expect(page.locator('[data-testid="nav-drawer-cv-link"]')).toHaveRole('button');
    await expect(page.locator('[data-testid="nav-drawer-cv-link"]')).toHaveAttribute(
      'aria-haspopup',
      'dialog'
    );
    await expect(page.locator('[data-testid="nav-drawer-cv-link"]')).not.toHaveAttribute('href');
    await expect(page.locator('[data-testid="nav-drawer-cv-link"]')).toContainText(
      'Ver y descargar CV'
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
    await expect(viewToggle).toHaveAttribute('title', 'Cambiar a vista clásica');

    const effectsToggle = page.locator('button.effects-toggle');
    await expect(effectsToggle).toHaveAttribute('aria-label', 'Pausar efectos ambientales');
    await expect(effectsToggle).toHaveAttribute('title', 'Pausar efectos ambientales');
    await effectsToggle.click();
    await expect(effectsToggle).toHaveAttribute('aria-label', 'Reanudar efectos ambientales');
    await expect(effectsToggle).toHaveAttribute('title', 'Reanudar efectos ambientales');
    await effectsToggle.click();

    const noirToggle = page.locator('[data-testid="noir-toggle"]');
    await expect(noirToggle).toHaveAttribute('title', 'Cambiar al tema Film Noir');
    await noirToggle.click();
    await expect(noirToggle).toHaveAttribute('title', 'Cambiar al tema Sepia');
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
      'SELECCIONA UNA CAPA O SUBNODO CON CLIC O TECLADO'
    );
    await expect(blueprintSvg).toHaveAttribute('aria-label', /plano de arquitectura interactivo/);
    await expect(blueprintSvg).not.toHaveAttribute(
      'aria-label',
      /interactive architecture blueprint/
    );

    const firstLayer = blueprintSvg.locator('[data-testid="blueprint-layer"]').first();
    await expect(firstLayer).toHaveAttribute('aria-label', / — Capa /);
    await expect(firstLayer).not.toHaveAttribute('aria-label', /Layer /);

    const expandBtn = page.locator('[data-testid="inspect-diagram-btn"]').first();
    await expect(expandBtn).not.toHaveAttribute('aria-label');
    await expect(expandBtn).toHaveAccessibleName(
      /^Haz clic en cualquier capa para inspeccionar · Ampliar plano\s*:\s*/
    );
    await expect(expandBtn).not.toContainText('Click any layer to inspect');
    await expect(expandBtn).not.toContainText('Expand Blueprint');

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
    await expect(viewToggle).toHaveAttribute('title', 'Cambiar a modo cine');
  });

  test('preloads Spanish UI copy on cold /?lang=es with 500ms chunk delay without English flash or nav width shift', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    let spanishChunkRequests = 0;
    let resolveSpanishChunk!: () => void;
    const spanishChunkFulfilled = new Promise<void>((resolve) => {
      resolveSpanishChunk = resolve;
    });
    await page.route('**/*.js', async (route) => {
      const response = await route.fetch();
      const body = await response.text();
      // Match deferred-only ASCII copy from ui-copy.es.ts (not static ES_UI_SHELL_COPY in main.js)
      const isLazySpanishChunk = body.includes('Hablar sobre esta Arquitectura');
      if (isLazySpanishChunk) {
        spanishChunkRequests += 1;
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      await route.fulfill({ response, body });
      if (isLazySpanishChunk) {
        resolveSpanishChunk();
      }
    });

    await page.addInitScript(() => {
      type NavSnapshot = {
        navLabels: string[];
        navWidths: number[];
        totalNavWidth: number;
        filmLabel: string;
        heroBadge: string;
        heroCvText: string;
        heroProjectsText: string;
      };
      const win = window as unknown as {
        __firstPaintSnapshot?: NavSnapshot;
        __everSawEnglishNav?: boolean;
      };
      win.__everSawEnglishNav = false;

      const englishLabels = new Set([
        'Home',
        'About',
        'Experience',
        'Projects',
        'Skills',
        'Education',
        'Certifications',
        'Contact',
      ]);

      const captureIfReady = (): void => {
        const navLinks = Array.from(document.querySelectorAll('#nav-list a[href^="#"]'));
        if (navLinks.length === 8) {
          const labels = navLinks.map((el) => el.textContent?.trim() ?? '');
          if (labels.some((label) => englishLabels.has(label))) {
            win.__everSawEnglishNav = true;
          }
          if (!win.__firstPaintSnapshot) {
            const widths = navLinks.map((el) => el.getBoundingClientRect().width);
            const totalNavWidth = widths.reduce((sum, w) => sum + w, 0);
            const filmLabel = document.querySelector('.film-label')?.textContent?.trim() ?? '';
            const heroBadge =
              document.querySelector('.film-badge')?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
            const heroCvText =
              document.querySelector('[data-testid="hero-cv-link"]')?.textContent?.trim() ?? '';
            const heroProjectsText =
              document.querySelector('[data-testid="hero-projects-link"]')?.textContent?.trim() ??
              '';
            win.__firstPaintSnapshot = {
              navLabels: labels,
              navWidths: widths,
              totalNavWidth,
              filmLabel,
              heroBadge,
              heroCvText,
              heroProjectsText,
            };
          }
        }
      };

      const observer = new MutationObserver(() => {
        captureIfReady();
      });
      observer.observe(document, {
        childList: true,
        subtree: true,
        characterData: true,
      });
    });

    await page.goto('/?lang=es', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#nav-list a[href^="#"]')).toHaveCount(8);
    await expect(page.locator('.film-label')).toHaveText('PRESENTA');

    const initialRenderedWidth = await page.evaluate(async () => {
      await document.fonts.ready;
      const navLinks = Array.from(document.querySelectorAll('#nav-list a[href^="#"]'));
      return navLinks.reduce((sum, el) => sum + el.getBoundingClientRect().width, 0);
    });

    // Wait for the delayed lazy Spanish chunk to hydrate and confirm no copy-swap layout shift occurs
    await spanishChunkFulfilled;
    await page.waitForTimeout(100);

    const { firstPaintSnapshot, everSawEnglishNav, settledNavLabels, settledTotalWidth } =
      await page.evaluate(() => {
        const win = window as unknown as {
          __firstPaintSnapshot?: {
            navLabels: string[];
            navWidths: number[];
            totalNavWidth: number;
            filmLabel: string;
            heroBadge: string;
            heroCvText: string;
            heroProjectsText: string;
          };
          __everSawEnglishNav?: boolean;
        };
        const navLinks = Array.from(document.querySelectorAll('#nav-list a[href^="#"]'));
        const settledLabels = navLinks.map((el) => el.textContent?.trim() ?? '');
        const settledWidth = navLinks.reduce(
          (sum, el) => sum + el.getBoundingClientRect().width,
          0
        );
        return {
          firstPaintSnapshot: win.__firstPaintSnapshot,
          everSawEnglishNav: win.__everSawEnglishNav ?? false,
          settledNavLabels: settledLabels,
          settledTotalWidth: settledWidth,
        };
      });

    const expectedSpanishNav = [
      'Inicio',
      'Sobre mí',
      'Experiencia',
      'Proyectos',
      'Habilidades',
      'Formación',
      'Certificaciones',
      'Contacto',
    ];

    expect(spanishChunkRequests).toBe(1);
    expect(everSawEnglishNav).toBe(false);
    expect(firstPaintSnapshot).toBeTruthy();
    expect(firstPaintSnapshot?.navLabels).toEqual(expectedSpanishNav);
    expect(firstPaintSnapshot?.filmLabel).toBe('PRESENTA');
    expect(firstPaintSnapshot?.heroBadge).toContain('MCMXXVI');
    expect(firstPaintSnapshot?.heroBadge).toContain('PRESENTA');
    expect(firstPaintSnapshot?.heroCvText).toContain('Ver y descargar CV');
    expect(firstPaintSnapshot?.heroProjectsText).toContain('Explorar Proyectos');
    expect(settledNavLabels).toEqual(expectedSpanishNav);
    expect(Math.abs(initialRenderedWidth - settledTotalWidth)).toBeLessThan(0.5);
  });

  test('does not request the lazy Spanish UI copy chunk on English cold load', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    let spanishChunkRequests = 0;
    await page.route('**/*.js', async (route) => {
      const response = await route.fetch();
      const body = await response.text();
      // Match deferred-only ASCII copy from ui-copy.es.ts (not static ES_UI_SHELL_COPY in main.js)
      if (body.includes('Hablar sobre esta Arquitectura')) {
        spanishChunkRequests += 1;
      }
      await route.fulfill({ response, body });
    });

    await page.goto('/', { waitUntil: 'networkidle' });

    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('.film-label')).toHaveText('PRESENTS');
    await expect(page.locator('#nav-list a[href="#about"]')).toHaveText('About');
    expect(spanishChunkRequests).toBe(0);
  });

  test('localizes Production Credits colophon across EN and ES in Classic footer and Cinema #the-end', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    // In Cinema Mode (default on desktop), navigate to #the-end
    const chapterButtons = page.locator('.screen-chapter-btn');
    await chapterButtons.last().click();
    await expect(page.locator('#the-end')).toBeVisible();

    const cinemaSummary = page.locator('#the-end [data-testid="production-credits-summary"]');
    const cinemaPanel = page.locator('#the-end [data-testid="production-credits-panel"]');
    await expect(cinemaSummary).toContainText('Production Credits');
    await cinemaSummary.click();
    await expect(cinemaPanel).toBeVisible();
    await expect(cinemaPanel).toContainText('View Source (Gaspar1992/portfolio)');
    await expect(cinemaPanel).toContainText('Agent Manifest (llms.txt)');

    // Switch to Spanish
    await page.locator('[data-testid="lang-switch-es"]').click();
    await expect(cinemaSummary).toContainText('Créditos de Producción');
    await expect(cinemaPanel).toContainText('Ver código fuente (Gaspar1992/portfolio)');
    await expect(cinemaPanel).toContainText('Manifiesto de Agentes (llms.txt)');

    // Switch to Classic Mode and check Footer colophon in Spanish and then English
    await page.locator('.view-mode-toggle').click();
    const footer = page.locator('[data-testid="footer"]');
    const footerSummary = page.locator(
      '[data-testid="footer"] [data-testid="production-credits-summary"]'
    );
    const footerPanel = page.locator(
      '[data-testid="footer"] [data-testid="production-credits-panel"]'
    );
    await expect(async () => {
      await footer.evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
      await expect(footerSummary).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 10_000 });
    await footerSummary.scrollIntoViewIfNeeded();
    await expect(footerSummary).toContainText('Créditos de Producción');
    await footerSummary.click();
    await expect(footerPanel).toBeVisible();
    await expect(footerPanel).toContainText('Sepia y Film Noir · 19 tokens light-dark()');

    await page.locator('[data-testid="lang-switch-en"]').click();
    await expect(footerSummary).toContainText('Production Credits');
    await expect(footerPanel).toContainText('Sepia & Film Noir · 19 light-dark() Tokens');
  });
});
