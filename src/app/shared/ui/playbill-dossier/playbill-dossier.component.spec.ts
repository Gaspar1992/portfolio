import { signal, type WritableSignal } from '@angular/core';
import {
  type ComponentFixture,
  DeferBlockBehavior,
  DeferBlockState,
  TestBed,
} from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import {
  type LinkedInProfile,
  LocaleService,
  PlaybillDossierService,
  ProfileService,
  type ProfileShell,
} from '@core';
import { ContactContextService } from '@core/services/contact-context.service';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlaybillBriefPanelComponent } from './playbill-brief-panel.component';
import { PlaybillCvPanelComponent } from './playbill-cv-panel.component';
import { PlaybillDossierComponent } from './playbill-dossier.component';

describe('PlaybillDossierComponent', () => {
  let fixture: ComponentFixture<PlaybillDossierComponent>;
  let playbillService: PlaybillDossierService;
  let localeService: LocaleService;
  let shellSignal: WritableSignal<ProfileShell>;
  let profileSignal: WritableSignal<LinkedInProfile | null>;

  const mockShell: ProfileShell = {
    firstName: 'Gaspar',
    lastName: 'Rodríguez Valero',
    fullName: 'Gaspar Rodríguez Valero',
    headline: 'Front End Architect · Angular & AI Systems',
    valueProposition:
      'Designing scalable Angular platforms, Nx monorepos, and AI-assisted engineering workflows.',
    locationDisplay: 'Alicante, Spain · CET · Remote',
    location: { city: 'Alicante', country: 'Spain', countryCode: 'ES' },
    linkedInUrl: 'https://linkedin.com/in/grodriguez1992',
    featuredSkills: ['Architectural Design', 'Angular', 'TypeScript', 'Nx monorepo', 'AI'],
    contactInfo: {
      email: null,
      website: null,
      github: 'https://github.com/Gaspar1992',
      twitter: null,
    },
    careerStartYear: 2016,
    architectSince: 2022,
    featuredProjects: ['Angular-helpers', 'Angular & Nx Platform', 'AI Systems & MCPs'],
    featuredProjectsCount: 3,
  };

  beforeEach(async () => {
    shellSignal = signal<ProfileShell>(mockShell);
    profileSignal = signal<LinkedInProfile | null>(null);

    await TestBed.configureTestingModule({
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
      imports: [PlaybillDossierComponent],
      providers: [
        {
          provide: ProfileService,
          useValue: {
            shell: shellSignal,
            profile: profileSignal,
            ensureFullProfileLoaded: vi.fn().mockResolvedValue(null),
          },
        },
        {
          provide: ContactContextService,
          useValue: {
            context: signal({
              projectId: 'proj-004',
              projectSlug: 'angular-helpers',
              projectName: 'Angular-helpers',
              projectCategory: 'Open Source',
              layerId: 'ah-layer-2',
              layerCode: 'L2',
              layerTitle: 'Web Worker Sandbox',
              adrId: 'ah-adr-02',
              adrCode: 'ADR-02',
              adrTitle: 'Web Worker ReDoS Sandbox',
              briefText: 'Timeout watchdog isolates regex evaluation.',
            }),
          },
        },
      ],
    }).compileComponents();

    playbillService = TestBed.inject(PlaybillDossierService);
    localeService = TestBed.inject(LocaleService);
    localeService.setLocale('en');

    fixture = TestBed.createComponent(PlaybillDossierComponent);
    playbillService.open({ tab: 'brief' });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  async function flushDeferredTab(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  afterEach(() => {
    playbillService.close();
    vi.restoreAllMocks();
  });

  it('updates live preview and copies the exact selected role focus variant including active inquiry context', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="playbill-inquiry-block"]')?.textContent).toContain(
      'Angular-helpers'
    );

    const aiRoleBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="playbill-role-ai-mcp-systems"]'
    );
    aiRoleBtn?.click();
    fixture.detectChanges();

    expect(aiRoleBtn?.getAttribute('aria-pressed')).toBe('true');
    expect(host.querySelector('[data-testid="playbill-brief-headline"]')?.textContent).toContain(
      'AI & MCP Systems'
    );

    const copyBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="playbill-copy-brief-btn"]'
    );
    copyBtn?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(writeText).toHaveBeenCalledTimes(1);
    const copied = writeText.mock.calls[0][0] as string;
    expect(copied).toContain('AI & MCP Systems');
    expect(copied).toContain('Architecture Inquiry: Angular-helpers');
    expect(host.querySelector('[data-testid="playbill-copy-status"]')?.textContent?.trim()).toBe(
      'Recruiter brief copied to clipboard'
    );
  });

  it('shows accessible manual copy fallback notice when clipboard.writeText rejects', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('Permission denied'));
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const host = fixture.nativeElement as HTMLElement;
    const copyBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="playbill-copy-brief-btn"]'
    );
    copyBtn?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    const fallback = host.querySelector('[data-testid="playbill-copy-fallback-notice"]');
    expect(fallback).toBeTruthy();
    expect(fallback?.textContent).toContain('Select and copy');
  });

  it('switches to CV Preview tab, renders featured projects from profile shell, and toggles EN/ES PDF edition', async () => {
    const host = fixture.nativeElement as HTMLElement;
    const cvTab = host.querySelector<HTMLButtonElement>('[data-testid="playbill-tab-cv"]');
    cvTab?.click();
    await flushDeferredTab();

    expect(host.querySelector('[data-testid="playbill-panel-cv"]')).toBeTruthy();
    const projectsGrid = host.querySelector('[data-testid="playbill-cv-featured-projects"]');
    expect(projectsGrid?.textContent).toContain('Angular-helpers');
    expect(projectsGrid?.textContent).toContain('Angular & Nx Platform');
    expect(projectsGrid?.textContent).toContain('AI Systems & MCPs');

    const downloadLink = host.querySelector<HTMLAnchorElement>(
      '[data-testid="playbill-cv-tab-download"]'
    );
    expect(downloadLink?.getAttribute('href')).toBe('cv-gaspar-rodriguez.pdf');

    const esBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="playbill-cv-tab-edition-es"]'
    );
    esBtn?.click();
    fixture.detectChanges();

    expect(esBtn?.getAttribute('aria-pressed')).toBe('true');
    expect(downloadLink?.getAttribute('href')).toBe('cv-gaspar-rodriguez-es.pdf');
    expect(downloadLink?.textContent).toContain('ES PDF');
  });

  it('binds aria-controls only for the mounted tabpanel and swaps attributes on tab change', () => {
    const host = fixture.nativeElement as HTMLElement;
    const briefTab = host.querySelector<HTMLButtonElement>('#playbill-tab-brief');
    const cvTab = host.querySelector<HTMLButtonElement>('#playbill-tab-cv');

    expect(briefTab?.getAttribute('aria-controls')).toBe('playbill-panel-brief');
    expect(cvTab?.getAttribute('aria-controls')).toBeNull();
    expect(host.querySelector('#playbill-panel-brief')).toBeTruthy();
    expect(host.querySelector('#playbill-panel-cv')).toBeNull();

    cvTab?.click();
    fixture.detectChanges();

    expect(briefTab?.getAttribute('aria-controls')).toBeNull();
    expect(cvTab?.getAttribute('aria-controls')).toBe('playbill-panel-cv');
    expect(host.querySelector('#playbill-panel-brief')).toBeNull();
    expect(host.querySelector('#playbill-panel-cv')).toBeTruthy();
  });

  it('renders candidate links as a named <nav class="brief-links"> landmark and exposes accessible EN/ES edition toggles', async () => {
    const host = fixture.nativeElement as HTMLElement;
    const linksNav = host.querySelector<HTMLElement>('nav.brief-links');
    expect(linksNav).toBeTruthy();
    expect(host.querySelector('div.brief-links')).toBeNull();
    expect(linksNav?.getAttribute('aria-label')).toBe(localeService.copy().playbill.linksAriaLabel);

    const briefEn = host.querySelector<HTMLButtonElement>('[data-testid="playbill-cv-edition-en"]');
    const briefEs = host.querySelector<HTMLButtonElement>('[data-testid="playbill-cv-edition-es"]');
    expect(briefEn?.getAttribute('lang')).toBeNull();
    expect(briefEn?.querySelector('.sr-only')?.textContent?.trim()).toBe('— English');
    expect(briefEs?.getAttribute('lang')).toBe('es');
    expect(briefEs?.querySelector('.sr-only')?.textContent?.trim()).toBe('— Español');

    localeService.setLocale('es');
    fixture.detectChanges();

    expect(briefEn?.getAttribute('lang')).toBe('en');
    expect(briefEs?.getAttribute('lang')).toBeNull();

    // Switch to CV tab and verify its edition toggles too
    host.querySelector<HTMLButtonElement>('#playbill-tab-cv')?.click();
    await flushDeferredTab();

    const cvEn = host.querySelector<HTMLButtonElement>(
      '[data-testid="playbill-cv-tab-edition-en"]'
    );
    const cvEs = host.querySelector<HTMLButtonElement>(
      '[data-testid="playbill-cv-tab-edition-es"]'
    );
    expect(cvEn?.getAttribute('lang')).toBe('en');
    expect(cvEn?.querySelector('.sr-only')?.textContent?.trim()).toBe('— English');
    expect(cvEs?.getAttribute('lang')).toBeNull();
    expect(cvEs?.querySelector('.sr-only')?.textContent?.trim()).toBe('— Español');

    localeService.setLocale('en');
    fixture.detectChanges();
  });

  it('localizes Portfolio link in Brief preview and featured skill chips in CV Preview for Spanish locale', async () => {
    localeService.setLocale('es');
    await localeService.loadCopy();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const briefLinkLabels = Array.from(host.querySelectorAll('.brief-link')).map((el) =>
      el.textContent?.trim()
    );
    expect(briefLinkLabels).toContain('Portafolio');
    expect(briefLinkLabels).not.toContain('Portfolio');

    const cvTab = host.querySelector<HTMLButtonElement>('[data-testid="playbill-tab-cv"]');
    cvTab?.click();
    await flushDeferredTab();

    const skillChips = Array.from(host.querySelectorAll('.cv-skill-chip')).map((el) =>
      el.textContent?.trim()
    );
    expect(skillChips).toEqual([
      'Diseño Arquitectónico',
      'Angular',
      'TypeScript',
      'Monorrepo Nx',
      'IA',
    ]);
  });

  it('renders Spanish featured projects from shell before hydration and enriches category, description, and localized skill chips after full profile loads', async () => {
    const spanishShell: ProfileShell = {
      ...mockShell,
      headline: 'Arquitecto Front End · Angular y Sistemas de IA',
      featuredProjects: ['Angular-helpers', 'Plataforma Angular y Nx', 'Sistemas de IA y MCPs'],
    };

    const spanishProfile: LinkedInProfile = {
      _meta: { source: 'test', syncedAt: '2026-03-16T21:23:05.107Z', profileId: 'grodriguez1992' },
      firstName: 'Gaspar',
      lastName: 'Rodríguez Valero',
      fullName: 'Gaspar Rodríguez Valero',
      headline: 'Arquitecto Front End · Angular y Sistemas de IA',
      valueProposition: 'Diseño de plataformas Angular escalables y flujos asistidos por IA.',
      locationDisplay: 'Alicante, España · CET · Remoto',
      email: null,
      linkedInUrl: 'https://linkedin.com/in/grodriguez1992',
      vanityName: 'grodriguez1992',
      profilePictureUrl: null,
      location: { city: 'Alicante', country: 'España', countryCode: 'ES' },
      summary: 'Arquitecto Front End.',
      industry: 'Software',
      featuredSkills: [
        'Architectural Design',
        'Angular',
        'TypeScript',
        'Nx monorepo',
        'Design Patterns',
        'AI',
      ],
      experience: [],
      education: [],
      skills: [],
      certifications: [],
      projects: [
        {
          id: 'proj-001',
          name: 'Proyecto Archivado',
          category: 'Archivo',
          description: 'No destacado',
          technologies: [],
          startDate: null,
          endDate: null,
          url: null,
          featured: false,
        },
        {
          id: 'proj-004',
          name: 'Angular-helpers',
          category: 'Código Abierto',
          description: 'Utilidades de seguridad y rendimiento para Angular.',
          technologies: ['Angular'],
          startDate: null,
          endDate: null,
          url: null,
          featured: true,
        },
        {
          id: 'proj-005',
          name: 'Plataforma Angular y Nx',
          category: 'Arquitectura Empresarial',
          description: 'Monorrepo Nx modular con gobernanza de límites.',
          technologies: ['Angular', 'Nx monorepo'],
          startDate: null,
          endDate: null,
          url: null,
          featured: true,
        },
        {
          id: 'proj-006',
          name: 'Sistemas de IA y MCPs',
          category: 'Herramientas de IA',
          description: 'Servidores MCP y flujos de ingeniería asistidos por IA.',
          technologies: ['AI', 'MCPs'],
          startDate: null,
          endDate: null,
          url: null,
          featured: true,
        },
      ],
      languages: [],
      contactInfo: mockShell.contactInfo,
      interests: [],
      honors: [],
    };

    shellSignal.set(spanishShell);
    localeService.setLocale('es');
    await localeService.loadCopy();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const briefProjects = host.querySelector('[data-testid="playbill-featured-projects"]');
    expect(briefProjects?.textContent).toContain('Plataforma Angular y Nx');
    expect(briefProjects?.textContent).toContain('Sistemas de IA y MCPs');
    expect(briefProjects?.textContent).not.toContain('Angular & Nx Platform');
    expect(briefProjects?.textContent).not.toContain('AI Systems & MCPs');

    // Hydrate full profile and verify Brief panel featured projects before switching to CV Preview tab
    profileSignal.set(spanishProfile);
    fixture.detectChanges();

    const briefPanel = fixture.debugElement.query(By.directive(PlaybillBriefPanelComponent))
      ?.componentInstance as PlaybillBriefPanelComponent;
    expect(briefPanel.featuredProjects()).toEqual([
      {
        id: 'proj-004',
        name: 'Angular-helpers',
        category: 'Código Abierto',
        description: 'Utilidades de seguridad y rendimiento para Angular.',
      },
      {
        id: 'proj-005',
        name: 'Plataforma Angular y Nx',
        category: 'Arquitectura Empresarial',
        description: 'Monorrepo Nx modular con gobernanza de límites.',
      },
      {
        id: 'proj-006',
        name: 'Sistemas de IA y MCPs',
        category: 'Herramientas de IA',
        description: 'Servidores MCP y flujos de ingeniería asistidos por IA.',
      },
    ]);

    const cvTab = host.querySelector<HTMLButtonElement>('[data-testid="playbill-tab-cv"]');
    cvTab?.click();
    await flushDeferredTab();

    const cvProjectsGrid = host.querySelector('[data-testid="playbill-cv-featured-projects"]');
    expect(cvProjectsGrid?.textContent).toContain('Plataforma Angular y Nx');
    expect(cvProjectsGrid?.textContent).toContain('Arquitectura Empresarial');
    expect(cvProjectsGrid?.textContent).toContain(
      'Monorrepo Nx modular con gobernanza de límites.'
    );
    expect(cvProjectsGrid?.textContent).toContain('Sistemas de IA y MCPs');
    expect(cvProjectsGrid?.textContent).toContain('Herramientas de IA');
    expect(cvProjectsGrid?.textContent).not.toContain('Angular & Nx Platform');
    expect(cvProjectsGrid?.textContent).not.toContain('AI Systems & MCPs');

    const skillChips = Array.from(host.querySelectorAll('.cv-skill-chip')).map((el) =>
      el.textContent?.trim()
    );
    expect(skillChips).toEqual([
      'Diseño Arquitectónico',
      'Angular',
      'TypeScript',
      'Monorrepo Nx',
      'Patrones de Diseño',
      'IA',
    ]);
  });

  it('closes dialog when close button is clicked', () => {
    const host = fixture.nativeElement as HTMLElement;
    const closeBtn = host.querySelector<HTMLButtonElement>('[data-testid="playbill-close-btn"]');
    closeBtn?.click();
    fixture.detectChanges();

    expect(playbillService.isOpen()).toBe(false);
  });

  it('places edition switch and download CTA in the sticky top bar above .cv-folio-card and keeps .cv-folio-footer clean', async () => {
    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('[data-testid="playbill-tab-cv"]')?.click();
    await flushDeferredTab();

    const stickyBar = host.querySelector('[data-testid="playbill-cv-sticky-bar"]');
    const folioCard = host.querySelector('.cv-folio-card');
    const folioFooter = host.querySelector('.cv-folio-footer');

    expect(stickyBar).toBeTruthy();
    expect(folioCard).toBeTruthy();
    expect(folioFooter).toBeTruthy();

    // Sticky bar appears before .cv-folio-card in DOM order
    expect(
      stickyBar && folioCard
        ? Boolean(stickyBar.compareDocumentPosition(folioCard) & Node.DOCUMENT_POSITION_FOLLOWING)
        : false
    ).toBe(true);

    // Controls live inside the sticky top bar, not inside .cv-folio-footer
    expect(stickyBar?.querySelector('[data-testid="playbill-cv-tab-edition-en"]')).toBeTruthy();
    expect(stickyBar?.querySelector('[data-testid="playbill-cv-tab-edition-es"]')).toBeTruthy();
    expect(stickyBar?.querySelector('[data-testid="playbill-cv-tab-download"]')).toBeTruthy();

    expect(folioFooter?.querySelector('[data-testid="playbill-cv-tab-edition-en"]')).toBeNull();
    expect(folioFooter?.querySelector('[data-testid="playbill-cv-tab-edition-es"]')).toBeNull();
    expect(folioFooter?.querySelector('[data-testid="playbill-cv-tab-download"]')).toBeNull();
    expect(folioFooter?.textContent).toContain('Compiled strictly from verified portfolio');
  });

  it('renders Spanish CV folio headings, summary, metrics, skills, projects, and experience when toggling ES without mutating site locale', async () => {
    const mockEsShell: ProfileShell = {
      ...mockShell,
      headline: 'Arquitecto Front End · Angular y Sistemas de IA',
      valueProposition: 'Diseñando plataformas Angular escalables y monorrepos Nx.',
      locationDisplay: 'Alicante, España · CET · Remoto',
      location: { city: 'Alicante', country: 'España', countryCode: 'ES' },
    };

    const mockEsProfile = {
      _meta: { source: 'linkedin', syncedAt: '2026-01-01T00:00:00Z', profileId: 'test' },
      firstName: 'Gaspar',
      lastName: 'Rodríguez Valero',
      fullName: 'Gaspar Rodríguez Valero',
      headline: 'Arquitecto Front End · Angular y Sistemas de IA',
      email: null,
      linkedInUrl: 'https://linkedin.com/in/grodriguez1992',
      vanityName: 'grodriguez1992',
      profilePictureUrl: null,
      location: { city: 'Alicante', country: 'España', countryCode: 'ES' },
      locationDisplay: 'Alicante, España · CET · Remoto',
      summary: 'Resumen ejecutivo en español para el folio del CV.',
      featuredSkills: ['Architectural Design', 'Angular', 'AI'],
      industry: 'Technology',
      experience: [
        {
          id: 'exp-es-1',
          title: 'Arquitecto Front End',
          company: 'knowmad mood',
          companyLogoUrl: null,
          location: 'España · Remoto',
          employmentType: 'Jornada completa',
          startDate: '2022-07-01',
          endDate: null,
          isCurrent: true,
          description: 'Liderando plataformas Angular.',
          summary: 'Liderando plataformas Angular empresariales.',
          skills: ['Angular'],
        },
      ],
      education: [],
      skills: [],
      certifications: [],
      projects: [
        {
          id: 'proj-004',
          name: 'Angular-helpers',
          category: 'GitHub · Código Abierto',
          description: 'Monorepo de librerías auxiliares de Angular.',
          url: null,
          technologies: ['Angular'],
          startDate: '2024-01-01',
          endDate: null,
          featured: true,
        },
        {
          id: 'proj-005',
          name: 'Plataforma Angular y Nx',
          category: 'Monorrepo Nx · Escala de Plataforma',
          description: 'Plataforma Angular multi-aplicación.',
          url: null,
          technologies: ['Angular', 'Nx'],
          startDate: '2023-01-01',
          endDate: null,
          featured: true,
        },
      ],
      languages: [],
      contactInfo: { email: null, website: null, github: null, twitter: null },
      interests: [],
      honors: [],
    };

    const profileServiceMock = TestBed.inject(ProfileService) as unknown as Record<string, unknown>;
    profileServiceMock['getShellForLocale'] = (loc: string) =>
      loc === 'es' ? mockEsShell : mockShell;
    profileServiceMock['getCachedProfileForLocale'] = () => null;
    profileServiceMock['loadProfileForLocale'] = vi.fn((loc: string) =>
      Promise.resolve(loc === 'es' ? mockEsProfile : null)
    );

    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('[data-testid="playbill-tab-cv"]')?.click();
    await flushDeferredTab();

    host.querySelector<HTMLButtonElement>('[data-testid="playbill-cv-tab-edition-es"]')?.click();
    fixture.detectChanges();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="playbill-cv-edition-loading"]')).toBeNull();
      expect(host.querySelector('.cv-folio-kicker')?.textContent).toContain('Edición Folio');
      expect(host.querySelector('.cv-folio-summary')?.textContent).toContain(
        'Resumen ejecutivo en español'
      );
    });

    const folioCard = host.querySelector('.cv-folio-card');
    expect(folioCard?.getAttribute('lang')).toBe('es');
    expect(folioCard?.textContent).toContain('Arquitecto Front End · Angular y Sistemas de IA');
    expect(folioCard?.textContent).toContain('Resumen ejecutivo en español para el folio del CV.');
    expect(folioCard?.textContent).toContain('Competencias clave');
    expect(folioCard?.textContent).toContain('Diseño Arquitectónico');
    expect(folioCard?.textContent).toContain('Plataforma Angular y Nx');
    expect(folioCard?.textContent).toContain('Trayectoria reciente');
    expect(folioCard?.textContent).toContain('Actualidad');

    const downloadLink = host.querySelector<HTMLAnchorElement>(
      '[data-testid="playbill-cv-tab-download"]'
    );
    expect(downloadLink?.getAttribute('href')).toBe('cv-gaspar-rodriguez-es.pdf');

    // Closing the modal leaves global site locale and document lang untouched
    host.querySelector<HTMLButtonElement>('[data-testid="playbill-close-btn"]')?.click();
    fixture.detectChanges();
    expect(localeService.locale()).toBe('en');
    expect(document.documentElement.lang).toBe('en');
  });

  it('shows graceful fallback notice and keeps PDF download usable when alternate locale chunk rejects', async () => {
    const mockEsShell: ProfileShell = {
      ...mockShell,
      headline: 'Arquitecto Front End · Angular y Sistemas de IA',
      valueProposition: 'Resumen shell en español disponible sin red.',
      locationDisplay: 'Alicante, España · CET · Remoto',
    };

    const profileServiceMock = TestBed.inject(ProfileService) as unknown as Record<string, unknown>;
    profileServiceMock['getShellForLocale'] = (loc: string) =>
      loc === 'es' ? mockEsShell : mockShell;
    profileServiceMock['getCachedProfileForLocale'] = () => null;
    profileServiceMock['loadProfileForLocale'] = vi
      .fn()
      .mockRejectedValue(new Error('Network offline'));

    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('[data-testid="playbill-tab-cv"]')?.click();
    await flushDeferredTab();

    host.querySelector<HTMLButtonElement>('[data-testid="playbill-cv-tab-edition-es"]')?.click();
    fixture.detectChanges();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="playbill-cv-edition-fallback"]')).toBeTruthy();
    });

    const fallbackNotice = host.querySelector('[data-testid="playbill-cv-edition-fallback"]');
    expect(fallbackNotice?.textContent).toContain('PDF download remains available');
    expect(
      fallbackNotice?.querySelector<HTMLButtonElement>('[data-testid="playbill-cv-edition-retry"]')
    ).toBeTruthy();

    // Shell summary in Spanish is still shown and PDF download remains active
    expect(host.querySelector('.cv-folio-summary')?.textContent).toContain(
      'Resumen shell en español disponible sin red.'
    );
    const downloadLink = host.querySelector<HTMLAnchorElement>(
      '[data-testid="playbill-cv-tab-download"]'
    );
    expect(downloadLink?.getAttribute('href')).toBe('cv-gaspar-rodriguez-es.pdf');
    expect(localeService.locale()).toBe('en');
  });

  it('falls back to synced role description and omits false Present or empty periods for non-current roles', async () => {
    const mockSyncedProfile: LinkedInProfile = {
      _meta: { source: 'linkedin', syncedAt: '2026-04-01T00:00:00Z', profileId: 'gaspar-synced' },
      firstName: 'Gaspar',
      lastName: 'Rodríguez Valero',
      fullName: 'Gaspar Rodríguez Valero',
      headline: 'Front End Architect',
      email: null,
      linkedInUrl: 'https://linkedin.com/in/grodriguez1992',
      vanityName: 'grodriguez1992',
      profilePictureUrl: null,
      location: { city: 'Alicante', country: 'Spain', countryCode: 'ES' },
      summary: 'Architectural leadership summary.',
      industry: 'Technology',
      experience: [
        {
          id: 'exp-synced-1',
          title: 'Lead Frontend Engineer',
          company: 'Acme Corp',
          companyLogoUrl: null,
          location: 'Remote',
          employmentType: 'Full-time',
          startDate: '2020-03-01',
          endDate: null,
          isCurrent: false,
          description: 'Built modular Angular workspaces.\n\n- Reduced build times by 40%',
          skills: ['Angular'],
        },
        {
          id: 'exp-synced-2',
          title: 'Senior Developer',
          company: 'Beta Labs',
          companyLogoUrl: null,
          location: 'Remote',
          employmentType: 'Full-time',
          startDate: null,
          endDate: null,
          isCurrent: false,
          description: '   \n\n   ',
          summary: '   ',
          skills: ['TypeScript'],
        },
      ],
      education: [],
      skills: [],
      certifications: [],
      projects: [],
      languages: [],
      contactInfo: { email: null, website: null, github: null, twitter: null },
      interests: [],
      honors: [],
    };

    profileSignal.set(mockSyncedProfile);
    fixture.detectChanges();

    const expected = [
      {
        id: 'exp-synced-1',
        title: 'Lead Frontend Engineer',
        company: 'Acme Corp',
        period: '2020',
        summary: 'Built modular Angular workspaces.',
      },
      {
        id: 'exp-synced-2',
        title: 'Senior Developer',
        company: 'Beta Labs',
        period: '',
        summary: null,
      },
    ];
    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('[data-testid="playbill-tab-cv"]')?.click();
    await flushDeferredTab();

    const cvPanel = fixture.debugElement.query(By.directive(PlaybillCvPanelComponent))
      ?.componentInstance as PlaybillCvPanelComponent;
    expect(cvPanel.cvEditionRecentExperience()).toEqual(expected);

    const tiles = host.querySelectorAll('.cv-experience-tile');
    expect(tiles.length).toBe(2);
    expect(tiles[0]?.querySelector('.cv-experience-period')?.textContent?.trim()).toBe('2020');
    expect(tiles[0]?.querySelector('.cv-experience-summary')?.textContent?.trim()).toBe(
      'Built modular Angular workspaces.'
    );
    expect(tiles[1]?.querySelector('.cv-experience-period')).toBeNull();
    expect(tiles[1]?.querySelector('.cv-experience-summary')).toBeNull();
  });

  it('ignores unparseable role dates without emitting NaN or Present for non-current roles', async () => {
    const mockInvalidDatesProfile: LinkedInProfile = {
      _meta: {
        source: 'linkedin',
        syncedAt: '2026-04-01T00:00:00Z',
        profileId: 'gaspar-invalid-dates',
      },
      firstName: 'Gaspar',
      lastName: 'Rodríguez Valero',
      fullName: 'Gaspar Rodríguez Valero',
      headline: 'Front End Architect',
      email: null,
      linkedInUrl: 'https://linkedin.com/in/grodriguez1992',
      vanityName: 'grodriguez1992',
      profilePictureUrl: null,
      location: { city: 'Alicante', country: 'Spain', countryCode: 'ES' },
      summary: 'Summary.',
      industry: 'Technology',
      experience: [
        {
          id: 'exp-bad-end',
          title: 'Frontend Architect',
          company: 'Studio One',
          companyLogoUrl: null,
          location: 'Remote',
          employmentType: 'Full-time',
          startDate: '2019-05-01',
          endDate: 'not-a-date',
          isCurrent: false,
          description: 'Architected design systems.',
          skills: [],
        },
        {
          id: 'exp-bad-start',
          title: 'UI Engineer',
          company: 'Studio Two',
          companyLogoUrl: null,
          location: 'Remote',
          employmentType: 'Full-time',
          startDate: 'invalid',
          endDate: '2021-08-01',
          isCurrent: false,
          description: 'Delivered web apps.',
          skills: [],
        },
      ],
      education: [],
      skills: [],
      certifications: [],
      projects: [],
      languages: [],
      contactInfo: { email: null, website: null, github: null, twitter: null },
      interests: [],
      honors: [],
    };

    profileSignal.set(mockInvalidDatesProfile);
    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('[data-testid="playbill-tab-cv"]')?.click();
    await flushDeferredTab();

    const cvPanel = fixture.debugElement.query(By.directive(PlaybillCvPanelComponent))
      ?.componentInstance as PlaybillCvPanelComponent;
    expect(cvPanel.cvEditionRecentExperience().map((item) => item.period)).toEqual([
      '2019',
      '2021',
    ]);
  });

  it('keeps cvEditionFeaturedProjects in selected edition shell locale while loading and after rejection', async () => {
    const mockEsShell: ProfileShell = {
      ...mockShell,
      headline: 'Arquitecto Front End · Angular y Sistemas de IA',
      valueProposition: 'Resumen shell en español.',
      locationDisplay: 'Alicante, España · CET · Remoto',
      featuredProjects: ['  Plataforma Angular y Nx  ', '   ', 'Sistemas de IA y MCPs'],
    };

    let rejectProfileLoad!: (error: Error) => void;
    const pendingProfileLoad = new Promise<LinkedInProfile | null>((_resolve, reject) => {
      rejectProfileLoad = reject;
    });

    const profileServiceMock = TestBed.inject(ProfileService) as unknown as Record<string, unknown>;
    profileServiceMock['getShellForLocale'] = (loc: string) =>
      loc === 'es' ? mockEsShell : mockShell;
    profileServiceMock['getCachedProfileForLocale'] = () => null;
    profileServiceMock['loadProfileForLocale'] = vi.fn(() => pendingProfileLoad);

    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('[data-testid="playbill-tab-cv"]')?.click();
    await flushDeferredTab();

    host.querySelector<HTMLButtonElement>('[data-testid="playbill-cv-tab-edition-es"]')?.click();
    fixture.detectChanges();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="playbill-cv-edition-loading"]')).toBeTruthy();
    });

    const loadingTitles = Array.from(host.querySelectorAll('.cv-project-tile-title')).map((el) =>
      el.textContent?.trim()
    );
    expect(loadingTitles).toEqual(['Plataforma Angular y Nx', 'Sistemas de IA y MCPs']);

    rejectProfileLoad(new Error('Network offline'));

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="playbill-cv-edition-fallback"]')).toBeTruthy();
    });

    const fallbackTitles = Array.from(host.querySelectorAll('.cv-project-tile-title')).map((el) =>
      el.textContent?.trim()
    );
    expect(fallbackTitles).toEqual(['Plataforma Angular y Nx', 'Sistemas de IA y MCPs']);
  });

  it('uses locale-matched Spanish shell projects and folio headings during ES fallback on an English page', async () => {
    const mockEsShell: ProfileShell = {
      ...mockShell,
      headline: 'Arquitecto Front End · Angular y Sistemas de IA',
      valueProposition: 'Resumen shell en español disponible sin red.',
      locationDisplay: 'Alicante, España · CET · Remoto',
      featuredProjects: ['Angular-helpers', 'Plataforma Angular y Nx', 'Sistemas de IA y MCPs'],
    };

    const profileServiceMock = TestBed.inject(ProfileService) as unknown as Record<string, unknown>;
    profileServiceMock['getShellForLocale'] = (loc: string) =>
      loc === 'es' ? mockEsShell : mockShell;
    profileServiceMock['getCachedProfileForLocale'] = () => null;
    profileServiceMock['loadProfileForLocale'] = vi
      .fn()
      .mockRejectedValue(new Error('Network offline'));

    vi.spyOn(localeService, 'getCachedCopyForLocale').mockReturnValue(null);
    vi.spyOn(localeService, 'loadCopyForLocale').mockRejectedValue(new Error('ChunkLoadError'));

    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('[data-testid="playbill-tab-cv"]')?.click();
    await flushDeferredTab();

    host.querySelector<HTMLButtonElement>('[data-testid="playbill-cv-tab-edition-es"]')?.click();
    fixture.detectChanges();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="playbill-cv-edition-fallback"]')).toBeTruthy();
    });

    const projectsGrid = host.querySelector('[data-testid="playbill-cv-featured-projects"]');
    expect(projectsGrid?.textContent).toContain('Plataforma Angular y Nx');
    expect(projectsGrid?.textContent).toContain('Sistemas de IA y MCPs');
    expect(projectsGrid?.textContent).not.toContain('Angular & Nx Platform');
    expect(projectsGrid?.textContent).not.toContain('AI Systems & MCPs');

    const folioCard = host.querySelector('.cv-folio-card');
    expect(folioCard?.getAttribute('lang')).toBe('en');
    expect(folioCard?.textContent).toContain('Curriculum Vitae — Edición Folio');
    expect(folioCard?.textContent).toContain('Competencias clave');
    expect(folioCard?.textContent).toContain('Proyectos destacados');
    expect(localeService.locale()).toBe('en');
  });

  it('recovers a failed CV edition load when clicking the inline Retry button', async () => {
    const mockEsShell: ProfileShell = {
      ...mockShell,
      headline: 'Arquitecto Front End · Angular y Sistemas de IA',
      valueProposition: 'Resumen shell en español.',
      featuredProjects: ['Angular-helpers', 'Plataforma Angular y Nx', 'Sistemas de IA y MCPs'],
    };

    const mockEsProfile: LinkedInProfile = {
      _meta: { source: 'linkedin', syncedAt: '2026-01-01T00:00:00Z', profileId: 'test' },
      firstName: 'Gaspar',
      lastName: 'Rodríguez Valero',
      fullName: 'Gaspar Rodríguez Valero',
      headline: 'Arquitecto Front End · Angular y Sistemas de IA',
      email: null,
      linkedInUrl: 'https://linkedin.com/in/grodriguez1992',
      vanityName: 'grodriguez1992',
      profilePictureUrl: null,
      location: { city: 'Alicante', country: 'España', countryCode: 'ES' },
      locationDisplay: 'Alicante, España · CET · Remoto',
      summary: 'Resumen completo recuperado tras reintento.',
      featuredSkills: ['Architectural Design', 'Angular', 'AI'],
      industry: 'Technology',
      experience: [
        {
          id: 'exp-es-retry-1',
          title: 'Arquitecto Front End',
          company: 'knowmad mood',
          companyLogoUrl: null,
          location: 'España · Remoto',
          employmentType: 'Jornada completa',
          startDate: '2022-07-01',
          endDate: null,
          isCurrent: true,
          description: 'Liderando plataformas Angular.',
          summary: 'Liderando plataformas Angular empresariales.',
          skills: ['Angular'],
        },
      ],
      education: [],
      skills: [],
      certifications: [],
      projects: [
        {
          id: 'proj-005',
          name: 'Plataforma Angular y Nx',
          category: 'Arquitectura Empresarial',
          description: 'Descripción completa recuperada tras reintento.',
          url: null,
          technologies: ['Angular', 'Nx'],
          startDate: '2023-01-01',
          endDate: null,
          featured: true,
        },
      ],
      languages: [],
      contactInfo: mockShell.contactInfo,
      interests: [],
      honors: [],
    };

    let esAttempts = 0;
    const loadProfileMock = vi.fn((loc: string) => {
      if (loc !== 'es') {
        return Promise.resolve(null);
      }
      esAttempts += 1;
      return esAttempts === 1
        ? Promise.reject(new Error('Network offline'))
        : Promise.resolve(mockEsProfile);
    });

    const profileServiceMock = TestBed.inject(ProfileService) as unknown as Record<string, unknown>;
    profileServiceMock['getShellForLocale'] = (loc: string) =>
      loc === 'es' ? mockEsShell : mockShell;
    profileServiceMock['getCachedProfileForLocale'] = () => null;
    profileServiceMock['loadProfileForLocale'] = loadProfileMock;

    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('[data-testid="playbill-tab-cv"]')?.click();
    await flushDeferredTab();

    host.querySelector<HTMLButtonElement>('[data-testid="playbill-cv-tab-edition-es"]')?.click();
    fixture.detectChanges();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="playbill-cv-edition-fallback"]')).toBeTruthy();
    });

    const retryBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="playbill-cv-edition-retry"]'
    );
    expect(retryBtn).toBeTruthy();
    expect(retryBtn?.textContent?.trim()).toBe('Retry');

    retryBtn?.click();
    fixture.detectChanges();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="playbill-cv-edition-fallback"]')).toBeNull();
      expect(host.querySelector('.cv-experience-grid')).toBeTruthy();
    });

    expect(esAttempts).toBe(2);
    expect(host.querySelector('.cv-folio-summary')?.textContent).toContain(
      'Resumen completo recuperado tras reintento.'
    );
    expect(
      host.querySelector('[data-testid="playbill-cv-featured-projects"]')?.textContent
    ).toContain('Descripción completa recuperada tras reintento.');
    expect(host.querySelector('.cv-experience-grid')?.textContent).toContain(
      'Arquitecto Front End'
    );
    expect(localeService.locale()).toBe('en');
  });

  it('recovers a failed CV edition load when re-clicking the active edition button', async () => {
    const mockEsShell: ProfileShell = {
      ...mockShell,
      headline: 'Arquitecto Front End · Angular y Sistemas de IA',
      featuredProjects: ['Angular-helpers', 'Plataforma Angular y Nx', 'Sistemas de IA y MCPs'],
    };

    const mockEsProfile: LinkedInProfile = {
      _meta: { source: 'linkedin', syncedAt: '2026-01-01T00:00:00Z', profileId: 'test' },
      firstName: 'Gaspar',
      lastName: 'Rodríguez Valero',
      fullName: 'Gaspar Rodríguez Valero',
      headline: 'Arquitecto Front End · Angular y Sistemas de IA',
      email: null,
      linkedInUrl: 'https://linkedin.com/in/grodriguez1992',
      vanityName: 'grodriguez1992',
      profilePictureUrl: null,
      location: { city: 'Alicante', country: 'España', countryCode: 'ES' },
      locationDisplay: 'Alicante, España · CET · Remoto',
      summary: 'Recuperado al volver a pulsar ES.',
      featuredSkills: ['Angular'],
      industry: 'Technology',
      experience: [
        {
          id: 'exp-es-reclick-1',
          title: 'Arquitecto Front End',
          company: 'knowmad mood',
          companyLogoUrl: null,
          location: 'España · Remoto',
          employmentType: 'Jornada completa',
          startDate: '2022-07-01',
          endDate: null,
          isCurrent: true,
          description: 'Liderando plataformas Angular.',
          summary: 'Trayectoria recuperada.',
          skills: ['Angular'],
        },
      ],
      education: [],
      skills: [],
      certifications: [],
      projects: [],
      languages: [],
      contactInfo: mockShell.contactInfo,
      interests: [],
      honors: [],
    };

    let esAttempts = 0;
    const loadProfileMock = vi.fn((loc: string) => {
      if (loc !== 'es') {
        return Promise.resolve(null);
      }
      esAttempts += 1;
      return esAttempts === 1
        ? Promise.reject(new Error('Network offline'))
        : Promise.resolve(mockEsProfile);
    });

    const profileServiceMock = TestBed.inject(ProfileService) as unknown as Record<string, unknown>;
    profileServiceMock['getShellForLocale'] = (loc: string) =>
      loc === 'es' ? mockEsShell : mockShell;
    profileServiceMock['getCachedProfileForLocale'] = () => null;
    profileServiceMock['loadProfileForLocale'] = loadProfileMock;

    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('[data-testid="playbill-tab-cv"]')?.click();
    await flushDeferredTab();

    const esBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="playbill-cv-tab-edition-es"]'
    );
    esBtn?.click();
    fixture.detectChanges();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="playbill-cv-edition-fallback"]')).toBeTruthy();
    });

    // Re-click the already active ES edition button
    esBtn?.click();
    fixture.detectChanges();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="playbill-cv-edition-fallback"]')).toBeNull();
      expect(host.querySelector('.cv-experience-grid')).toBeTruthy();
    });

    expect(esAttempts).toBe(2);
    expect(host.querySelector('.cv-folio-summary')?.textContent).toContain(
      'Recuperado al volver a pulsar ES.'
    );
    expect(localeService.locale()).toBe('en');
  });

  it('ignores stale retry resolution when switching to another edition before retry completes', async () => {
    const mockEsShell: ProfileShell = {
      ...mockShell,
      headline: 'Arquitecto Front End · Angular y Sistemas de IA',
      featuredProjects: ['Angular-helpers', 'Plataforma Angular y Nx', 'Sistemas de IA y MCPs'],
    };

    let resolveRetry!: (profile: LinkedInProfile) => void;
    const deferredRetry = new Promise<LinkedInProfile>((resolve) => {
      resolveRetry = resolve;
    });

    const staleEsProfile: LinkedInProfile = {
      _meta: { source: 'linkedin', syncedAt: '2026-01-01T00:00:00Z', profileId: 'test' },
      firstName: 'Gaspar',
      lastName: 'Rodríguez Valero',
      fullName: 'Gaspar Rodríguez Valero',
      headline: 'Stale ES Headline',
      email: null,
      linkedInUrl: 'https://linkedin.com/in/grodriguez1992',
      vanityName: 'grodriguez1992',
      profilePictureUrl: null,
      location: { city: 'Alicante', country: 'España', countryCode: 'ES' },
      locationDisplay: 'Alicante, España · CET · Remoto',
      summary: 'Stale ES summary that must not overwrite EN.',
      featuredSkills: ['Angular'],
      industry: 'Technology',
      experience: [],
      education: [],
      skills: [],
      certifications: [],
      projects: [],
      languages: [],
      contactInfo: mockShell.contactInfo,
      interests: [],
      honors: [],
    };

    const loadProfileMock = vi.fn((loc: string) => {
      if (loc === 'es') {
        return loadProfileMock.mock.calls.filter(([l]) => l === 'es').length === 1
          ? Promise.reject(new Error('Network offline'))
          : deferredRetry;
      }
      return Promise.resolve(null);
    });

    const profileServiceMock = TestBed.inject(ProfileService) as unknown as Record<string, unknown>;
    profileServiceMock['getShellForLocale'] = (loc: string) =>
      loc === 'es' ? mockEsShell : mockShell;
    profileServiceMock['getCachedProfileForLocale'] = () => null;
    profileServiceMock['loadProfileForLocale'] = loadProfileMock;

    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('[data-testid="playbill-tab-cv"]')?.click();
    await flushDeferredTab();

    host.querySelector<HTMLButtonElement>('[data-testid="playbill-cv-tab-edition-es"]')?.click();
    fixture.detectChanges();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="playbill-cv-edition-fallback"]')).toBeTruthy();
    });

    // Start retry for ES (remains pending)
    host.querySelector<HTMLButtonElement>('[data-testid="playbill-cv-edition-retry"]')?.click();
    fixture.detectChanges();

    // Immediately switch back to EN before the ES retry resolves
    host.querySelector<HTMLButtonElement>('[data-testid="playbill-cv-tab-edition-en"]')?.click();
    fixture.detectChanges();

    // Now resolve the stale ES retry
    resolveRetry(staleEsProfile);
    await deferredRetry;
    await Promise.resolve();
    fixture.detectChanges();

    const cvPanel = fixture.debugElement.query(By.directive(PlaybillCvPanelComponent))
      ?.componentInstance as PlaybillCvPanelComponent;
    expect(fixture.componentInstance.cvEdition()).toBe('en');
    expect(cvPanel.cvEditionError()).toBe(false);
    expect(host.querySelector('.cv-folio-card')?.getAttribute('lang')).toBe('en');
    expect(host.querySelector('.cv-folio-summary')?.textContent).not.toContain('Stale ES summary');
  });

  it('includes only projects with featured: true and excludes false and undefined in dossier and CV preview', async () => {
    const mixedProfile: LinkedInProfile = {
      _meta: {
        source: 'test',
        syncedAt: '2026-03-16T21:23:05.107Z',
        profileId: 'grodriguez1992',
      },
      firstName: mockShell.firstName,
      lastName: mockShell.lastName,
      fullName: mockShell.fullName,
      headline: mockShell.headline,
      valueProposition: mockShell.valueProposition,
      locationDisplay: mockShell.locationDisplay,
      featuredSkills: mockShell.featuredSkills,
      email: null,
      linkedInUrl: mockShell.linkedInUrl,
      vanityName: 'grodriguez1992',
      profilePictureUrl: null,
      location: mockShell.location,
      summary: 'Front End Architect',
      industry: 'Software',
      experience: [],
      education: [],
      skills: [],
      certifications: [],
      languages: [],
      contactInfo: mockShell.contactInfo,
      interests: [],
      honors: [],
      projects: [
        {
          id: 'proj-true',
          name: 'Featured True Production',
          category: 'Architecture',
          description: 'Curated showcase',
          url: null,
          technologies: ['Angular'],
          startDate: '2026-01-01',
          endDate: null,
          featured: true,
        },
        {
          id: 'proj-false',
          name: 'Featured False Production',
          category: 'Archive',
          description: 'Archived work',
          url: null,
          technologies: ['C++'],
          startDate: '2024-01-01',
          endDate: null,
          featured: false,
        },
        {
          id: 'proj-undef',
          name: 'Featured Undefined Production',
          category: 'Synced',
          description: 'Unenriched synced project',
          url: null,
          technologies: ['TypeScript'],
          startDate: '2025-01-01',
          endDate: null,
        },
      ],
    };

    profileSignal.set(mixedProfile);
    fixture.detectChanges();

    const briefPanel = fixture.debugElement.query(By.directive(PlaybillBriefPanelComponent))
      ?.componentInstance as PlaybillBriefPanelComponent;
    expect(briefPanel.featuredProjects().map((p) => p.name)).toEqual(['Featured True Production']);

    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('[data-testid="playbill-tab-cv"]')?.click();
    await flushDeferredTab();

    const cvPanel = fixture.debugElement.query(By.directive(PlaybillCvPanelComponent))
      ?.componentInstance as PlaybillCvPanelComponent;
    expect(cvPanel.cvEditionFeaturedProjects().map((p) => p.name)).toEqual([
      'Featured True Production',
    ]);
  });

  it('resets active panel scrollTop to 0 when switching between Recruiter Brief and CV Preview tabs', async () => {
    const host = fixture.nativeElement as HTMLElement;
    const briefPanel = host.querySelector<HTMLElement>('[data-testid="playbill-panel-brief"]');
    expect(briefPanel).toBeTruthy();

    if (briefPanel) {
      briefPanel.scrollTop = 180;
      expect(briefPanel.scrollTop).toBe(180);
    }

    host.querySelector<HTMLButtonElement>('[data-testid="playbill-tab-cv"]')?.click();
    await flushDeferredTab();

    const cvPanel = host.querySelector<HTMLElement>('[data-testid="playbill-panel-cv"]');
    expect(cvPanel).toBeTruthy();
    expect(cvPanel?.scrollTop).toBe(0);

    if (cvPanel) {
      cvPanel.scrollTop = 320;
      expect(cvPanel.scrollTop).toBe(320);
    }

    host.querySelector<HTMLButtonElement>('[data-testid="playbill-tab-brief"]')?.click();
    await flushDeferredTab();

    const nextBriefPanel = host.querySelector<HTMLElement>('[data-testid="playbill-panel-brief"]');
    expect(nextBriefPanel).toBeTruthy();
    expect(nextBriefPanel?.scrollTop).toBe(0);
  });

  it('keeps a single persistent status live region and scopes lang to UI locale during loading and to edition after load', async () => {
    let resolveEsProfile!: (value: LinkedInProfile | null) => void;
    const pendingEsProfile = new Promise<LinkedInProfile | null>((resolve) => {
      resolveEsProfile = resolve;
    });

    const mockEsProfile: LinkedInProfile = {
      _meta: { source: 'linkedin', syncedAt: '2026-01-01T00:00:00Z', profileId: 'test' },
      firstName: 'Gaspar',
      lastName: 'Rodríguez Valero',
      fullName: 'Gaspar Rodríguez Valero',
      headline: 'Arquitecto Front End · Angular y Sistemas de IA',
      email: null,
      linkedInUrl: 'https://linkedin.com/in/grodriguez1992',
      vanityName: 'grodriguez1992',
      profilePictureUrl: null,
      location: { city: 'Alicante', country: 'España', countryCode: 'ES' },
      locationDisplay: 'Alicante, España · CET · Remoto',
      summary: 'Resumen ejecutivo en español para el folio del CV.',
      featuredSkills: ['Angular'],
      industry: 'Technology',
      experience: [],
      education: [],
      skills: [],
      certifications: [],
      projects: [],
      languages: [],
      contactInfo: { email: null, website: null, github: null, twitter: null },
      interests: [],
      honors: [],
    };

    const profileServiceMock = TestBed.inject(ProfileService) as unknown as Record<string, unknown>;
    profileServiceMock['getShellForLocale'] = () => mockShell;
    profileServiceMock['getCachedProfileForLocale'] = () => null;
    profileServiceMock['loadProfileForLocale'] = vi.fn((loc: string) =>
      loc === 'es' ? pendingEsProfile : Promise.resolve(null)
    );

    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('[data-testid="playbill-tab-cv"]')?.click();
    await flushDeferredTab();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="playbill-cv-edition-loading"]')).toBeNull();
    });

    const folioCard = host.querySelector('.cv-folio-card');
    const statusRegion = host.querySelector('[data-testid="playbill-cv-edition-status"]');

    // Idle state: live region is mounted outside .cv-folio-card, empty, and tagged with UI locale
    expect(statusRegion).toBeTruthy();
    expect(folioCard?.contains(statusRegion)).toBe(false);
    expect(statusRegion?.classList.contains('sr-only')).toBe(true);
    expect(statusRegion?.getAttribute('role')).toBe('status');
    expect(statusRegion?.getAttribute('aria-live')).toBe('polite');
    expect(statusRegion?.getAttribute('aria-atomic')).toBe('true');
    expect(statusRegion?.getAttribute('lang')).toBe('en');
    expect(statusRegion?.textContent?.trim()).toBe('');
    expect(folioCard?.getAttribute('lang')).toBe('en');

    // Loading state: switching to ES keeps .cv-folio-card and loading notice in UI locale ('en')
    host.querySelector<HTMLButtonElement>('[data-testid="playbill-cv-tab-edition-es"]')?.click();
    fixture.detectChanges();

    const loadingNotice = host.querySelector('[data-testid="playbill-cv-edition-loading"]');
    expect(loadingNotice).toBeTruthy();
    expect(loadingNotice?.getAttribute('lang')).toBe('en');
    expect(loadingNotice?.getAttribute('role')).toBeNull();
    expect(loadingNotice?.getAttribute('aria-live')).toBeNull();
    expect(folioCard?.getAttribute('lang')).toBe('en');
    expect(host.querySelector('[data-testid="playbill-cv-edition-status"]')).toBe(statusRegion);
    expect(statusRegion?.getAttribute('lang')).toBe('en');
    expect(statusRegion?.textContent?.trim()).toBe(
      localeService.copy().playbill.cvEditionLoadingNotice
    );

    // Loaded state: .cv-folio-card switches to 'es' and persistent live region clears back to empty
    resolveEsProfile(mockEsProfile);
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="playbill-cv-edition-loading"]')).toBeNull();
    });

    expect(folioCard?.getAttribute('lang')).toBe('es');
    expect(host.querySelector('[data-testid="playbill-cv-edition-status"]')).toBe(statusRegion);
    expect(statusRegion?.textContent?.trim()).toBe('');
  });

  it('keeps .cv-folio-card and fallback notice in UI locale and announces fallback via the persistent status region', async () => {
    const profileServiceMock = TestBed.inject(ProfileService) as unknown as Record<string, unknown>;
    profileServiceMock['getShellForLocale'] = () => mockShell;
    profileServiceMock['getCachedProfileForLocale'] = () => null;
    profileServiceMock['loadProfileForLocale'] = vi
      .fn()
      .mockRejectedValue(new Error('Network offline'));

    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('[data-testid="playbill-tab-cv"]')?.click();
    await flushDeferredTab();

    const folioCard = host.querySelector('.cv-folio-card');
    const statusRegion = host.querySelector('[data-testid="playbill-cv-edition-status"]');
    expect(statusRegion).toBeTruthy();

    host.querySelector<HTMLButtonElement>('[data-testid="playbill-cv-tab-edition-es"]')?.click();
    fixture.detectChanges();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="playbill-cv-edition-fallback"]')).toBeTruthy();
    });

    const fallbackNotice = host.querySelector('[data-testid="playbill-cv-edition-fallback"]');
    expect(folioCard?.getAttribute('lang')).toBe('en');
    expect(fallbackNotice?.getAttribute('lang')).toBe('en');
    expect(fallbackNotice?.getAttribute('role')).toBeNull();
    expect(fallbackNotice?.getAttribute('aria-live')).toBeNull();

    // Persistent status region remains the exact same DOM node with UI-locale fallback announcement
    expect(host.querySelector('[data-testid="playbill-cv-edition-status"]')).toBe(statusRegion);
    expect(statusRegion?.getAttribute('role')).toBe('status');
    expect(statusRegion?.getAttribute('aria-live')).toBe('polite');
    expect(statusRegion?.getAttribute('aria-atomic')).toBe('true');
    expect(statusRegion?.getAttribute('lang')).toBe('en');
    expect(statusRegion?.textContent?.trim()).toBe(
      localeService.copy().playbill.cvEditionFallbackNotice
    );
  });

  it('tracks mounted dialog state on PlaybillDossierService across mount and destroy', () => {
    expect(playbillService.isDialogMounted()).toBe(true);
    expect(fixture.nativeElement.querySelector('#playbill-dossier-dialog')).toBeTruthy();

    fixture.destroy();
    expect(playbillService.isDialogMounted()).toBe(false);
  });

  it('renders no header or footer elements inside the dialog across Brief and CV Preview tabs', async () => {
    const host = fixture.nativeElement as HTMLElement;
    const dialog = host.querySelector<HTMLDialogElement>('#playbill-dossier-dialog');
    expect(dialog).toBeTruthy();
    expect(dialog?.querySelector('header')).toBeNull();
    expect(dialog?.querySelector('footer')).toBeNull();
    expect(dialog?.querySelector('div.modal-header')).toBeTruthy();

    host.querySelector<HTMLButtonElement>('[data-testid="playbill-tab-cv"]')?.click();
    await flushDeferredTab();

    expect(dialog?.querySelector('header')).toBeNull();
    expect(dialog?.querySelector('footer')).toBeNull();
    expect(dialog?.querySelector('div.cv-folio-card')).toBeTruthy();
    expect(dialog?.querySelector('div.cv-folio-header')).toBeTruthy();
    expect(dialog?.querySelector('div.cv-folio-footer')).toBeTruthy();
  });
});

describe('PlaybillDossierComponent deferred tab states', () => {
  let fixture: ComponentFixture<PlaybillDossierComponent>;
  let playbillService: PlaybillDossierService;
  let localeService: LocaleService;

  const mockShell: ProfileShell = {
    firstName: 'Gaspar',
    lastName: 'Rodríguez Valero',
    fullName: 'Gaspar Rodríguez Valero',
    headline: 'Front End Architect · Angular & AI Systems',
    valueProposition:
      'Designing scalable Angular platforms, Nx monorepos, and AI-assisted engineering workflows.',
    locationDisplay: 'Alicante, Spain · CET · Remote',
    location: { city: 'Alicante', country: 'Spain', countryCode: 'ES' },
    linkedInUrl: 'https://linkedin.com/in/grodriguez1992',
    featuredSkills: ['Architectural Design', 'Angular', 'TypeScript'],
    contactInfo: {
      email: null,
      website: null,
      github: 'https://github.com/Gaspar1992',
      twitter: null,
    },
    careerStartYear: 2016,
    architectSince: 2022,
    featuredProjects: ['Angular-helpers', 'Angular & Nx Platform'],
    featuredProjectsCount: 2,
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      deferBlockBehavior: DeferBlockBehavior.Manual,
      imports: [PlaybillDossierComponent],
      providers: [
        {
          provide: ProfileService,
          useValue: {
            shell: signal<ProfileShell>(mockShell),
            profile: signal<LinkedInProfile | null>(null),
            ensureFullProfileLoaded: vi.fn().mockResolvedValue(null),
          },
        },
        {
          provide: ContactContextService,
          useValue: {
            context: signal(null),
          },
        },
      ],
    }).compileComponents();

    playbillService = TestBed.inject(PlaybillDossierService);
    localeService = TestBed.inject(LocaleService);
    localeService.setLocale('en');

    fixture = TestBed.createComponent(PlaybillDossierComponent);
  });

  afterEach(() => {
    playbillService.close();
    vi.restoreAllMocks();
  });

  it('keeps #playbill-panel-brief and aria-controls valid during @loading/@error and recovers via inline retry', async () => {
    playbillService.open({ tab: 'brief' });
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const briefTab = host.querySelector<HTMLButtonElement>('#playbill-tab-brief');
    expect(briefTab?.getAttribute('aria-controls')).toBe('playbill-panel-brief');
    expect(host.querySelector('#playbill-panel-brief')).toBeTruthy();

    const [briefDefer] = await fixture.getDeferBlocks();
    expect(briefDefer).toBeTruthy();

    await briefDefer.render(DeferBlockState.Loading);
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="playbill-brief-defer-loading"]')).toBeTruthy();
    expect(host.querySelector('#playbill-panel-brief')).toBeTruthy();

    await briefDefer.render(DeferBlockState.Error);
    fixture.detectChanges();
    const retryBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="playbill-brief-defer-retry"]'
    );
    expect(retryBtn).toBeTruthy();

    retryBtn?.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="playbill-brief-preview"]')).toBeTruthy();
    });

    // Edition toggle inside retried Brief panel stays synchronized with the shell
    host.querySelector<HTMLButtonElement>('[data-testid="playbill-cv-edition-es"]')?.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.cvEdition()).toBe('es');
  });

  it('keeps #playbill-panel-cv and aria-controls valid during @loading/@error and recovers via inline retry', async () => {
    playbillService.open({ tab: 'cv' });
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const cvTab = host.querySelector<HTMLButtonElement>('#playbill-tab-cv');
    expect(cvTab?.getAttribute('aria-controls')).toBe('playbill-panel-cv');
    expect(host.querySelector('#playbill-panel-cv')).toBeTruthy();

    const [cvDefer] = await fixture.getDeferBlocks();
    expect(cvDefer).toBeTruthy();

    await cvDefer.render(DeferBlockState.Loading);
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="playbill-cv-defer-loading"]')).toBeTruthy();
    expect(host.querySelector('#playbill-panel-cv')).toBeTruthy();

    await cvDefer.render(DeferBlockState.Error);
    fixture.detectChanges();
    const retryBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="playbill-cv-defer-retry"]'
    );
    expect(retryBtn).toBeTruthy();

    retryBtn?.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="playbill-cv-sticky-bar"]')).toBeTruthy();
    });

    // Edition toggle inside retried CV panel stays synchronized with the shell
    host.querySelector<HTMLButtonElement>('[data-testid="playbill-cv-tab-edition-es"]')?.click();
    fixture.detectChanges();
    expect(fixture.componentInstance.cvEdition()).toBe('es');
  });
});
