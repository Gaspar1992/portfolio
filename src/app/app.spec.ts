import { DOCUMENT } from '@angular/common';
import { computed, signal } from '@angular/core';
import {
  type ComponentFixture,
  DeferBlockBehavior,
  DeferBlockState,
  TestBed,
} from '@angular/core/testing';
import { Meta, Title } from '@angular/platform-browser';
import {
  KeyboardNavigationService,
  type LinkedInProfile,
  LOCALE_STORAGE_KEY,
  LocaleService,
  PlaybillDossierService,
  ProfileService,
  type ProfileShell,
  type ThemeMode,
  type ViewMode,
  ViewModeService,
} from '@core';
import { afterEach, vi } from 'vitest';
import { App } from './app';

describe('App', () => {
  let fixture: ComponentFixture<App>;
  let component: App;
  let titleService: Title;
  let metaService: Meta;

  const sampleProfile: LinkedInProfile = {
    _meta: { source: 'test', syncedAt: '2024-01-01', profileId: 'test' },
    firstName: 'Test',
    lastName: 'User',
    fullName: 'Test User',
    headline: 'Test Developer',
    email: 'test@example.com',
    linkedInUrl: null,
    vanityName: null,
    profilePictureUrl: null,
    location: { city: 'Madrid', country: 'Spain', countryCode: 'ES' },
    summary: 'Test summary',
    industry: 'Technology',
    experience: [],
    education: [],
    skills: [],
    certifications: [],
    projects: [],
    languages: [],
    contactInfo: { email: 'test@example.com', website: null, github: null, twitter: null },
    interests: [],
    honors: [],
  };

  const sampleShell: ProfileShell = {
    firstName: 'Test',
    lastName: 'User',
    fullName: 'Test User',
    headline: 'Test Developer',
    valueProposition: null,
    locationDisplay: null,
    linkedInUrl: null,
    location: { city: 'Madrid', country: 'Spain', countryCode: 'ES' },
    featuredSkills: ['Angular', 'TypeScript'],
    contactInfo: { email: null, website: null, github: null, twitter: null },
    careerStartYear: 2016,
    architectSince: 2022,
    featuredProjects: ['Angular-helpers', 'Angular & Nx Platform', 'AI Systems & MCPs'],
    featuredProjectsCount: 3,
  };

  const mockProfileService = {
    shell: signal<ProfileShell | LinkedInProfile | null>(null),
    profile: signal<LinkedInProfile | null>(null),
    ensureFullProfileLoaded: vi.fn().mockResolvedValue(sampleProfile),
    ensureProjectBlueprintsLoaded: vi.fn().mockResolvedValue({}),
  };

  const mockMode = signal<ViewMode>('cinema');
  const mockIsDesktop = signal<boolean>(false);
  const mockTheme = signal<ThemeMode>('sepia');
  const mockEffectsPaused = signal<boolean>(false);

  const mockViewModeService = {
    mode: mockMode,
    theme: mockTheme,
    effectsPaused: mockEffectsPaused,
    isDesktop: mockIsDesktop,
    isDesktopCinema: computed(() => mockMode() === 'cinema' && mockIsDesktop()),
    isCinema: () => mockMode() === 'cinema',
    isNoir: () => mockTheme() === 'noir',
    toggleMode: vi.fn(),
    toggleTheme: vi.fn(),
    toggleEffects: vi.fn(),
  };

  const mockKeyboardNavService = {
    currentSectionIndex: signal(0),
    isNavigatingWithKeyboard: signal(false),
    isKeyboardPanelOpen: signal(false),
    isReelIndexOpen: signal(false),
    singleKeyShortcutsEnabled: signal(true),
    activeSlideOverflowTop: signal(false),
    activeSlideOverflowBottom: signal(false),
    prefetchedSections: signal<ReadonlySet<string>>(new Set()),
    getTotalSections: vi.fn().mockReturnValue(8),
    getAllSections: vi.fn().mockReturnValue([
      { id: 'hero', label: 'Home' },
      { id: 'about', label: 'About' },
      { id: 'experience', label: 'Experience' },
      { id: 'skills', label: 'Skills' },
      { id: 'education', label: 'Education' },
      { id: 'projects', label: 'Projects' },
      { id: 'certifications', label: 'Certifications' },
      { id: 'contact', label: 'Contact' },
    ]),
    getCurrentSection: vi.fn().mockReturnValue({ id: 'hero', label: 'Home' }),
    navigateToSection: vi.fn(),
    requestSectionPrefetch: vi.fn(),
    toggleReelIndex: vi.fn(() => {
      mockKeyboardNavService.isReelIndexOpen.update((open) => !open);
    }),
    closeReelIndex: vi.fn(() => {
      mockKeyboardNavService.isReelIndexOpen.set(false);
    }),
  };

  beforeEach(async () => {
    mockProfileService.shell.set(null);
    mockProfileService.profile.set(null);
    mockProfileService.ensureFullProfileLoaded.mockClear();
    mockProfileService.ensureProjectBlueprintsLoaded.mockClear();
    mockMode.set('cinema');
    mockIsDesktop.set(false);
    mockTheme.set('sepia');
    mockEffectsPaused.set(false);
    mockKeyboardNavService.isKeyboardPanelOpen.set(false);
    mockKeyboardNavService.singleKeyShortcutsEnabled.set(true);
    mockKeyboardNavService.isReelIndexOpen.set(false);
    mockKeyboardNavService.toggleReelIndex.mockClear();
    mockKeyboardNavService.closeReelIndex.mockClear();
    mockKeyboardNavService.currentSectionIndex.set(0);
    mockKeyboardNavService.activeSlideOverflowTop.set(false);
    mockKeyboardNavService.activeSlideOverflowBottom.set(false);
    mockKeyboardNavService.prefetchedSections.set(new Set());
    mockKeyboardNavService.requestSectionPrefetch.mockClear();

    await TestBed.configureTestingModule({
      imports: [App],
      deferBlockBehavior: DeferBlockBehavior.Manual,
      providers: [
        { provide: ProfileService, useValue: mockProfileService },
        { provide: KeyboardNavigationService, useValue: mockKeyboardNavService },
        { provide: ViewModeService, useValue: mockViewModeService },
      ],
    }).compileComponents();

    titleService = TestBed.inject(Title);
    metaService = TestBed.inject(Meta);
    fixture = TestBed.createComponent(App);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    if (typeof globalThis.localStorage?.removeItem === 'function') {
      localStorage.removeItem(LOCALE_STORAGE_KEY);
    }
    window.history.replaceState({}, '', window.location.pathname);
    document.querySelector('script[type="application/ld+json"]')?.remove();
  });

  it('should create the app', () => {
    expect(component).toBeTruthy();
  });

  it('should update page title and metadata using valueProposition when available', () => {
    const setTitleSpy = vi.spyOn(titleService, 'setTitle');
    const updateTagSpy = vi.spyOn(metaService, 'updateTag');
    mockProfileService.shell.set({
      ...sampleShell,
      headline: 'Front End Architect · Angular & AI Systems',
      valueProposition: 'Designing scalable Angular platforms and AI workflows.',
    });
    fixture.detectChanges();

    const expectedTitle = 'Test User | Front End Architect · Angular & AI Systems';
    const expectedDescription = 'Designing scalable Angular platforms and AI workflows.';

    expect(setTitleSpy).toHaveBeenCalledWith(expectedTitle);
    expect(updateTagSpy).toHaveBeenCalledWith({
      name: 'description',
      content: expectedDescription,
    });
    expect(updateTagSpy).toHaveBeenCalledWith({
      property: 'og:title',
      content: expectedTitle,
    });
    expect(updateTagSpy).toHaveBeenCalledWith({
      property: 'og:description',
      content: expectedDescription,
    });
    expect(updateTagSpy).toHaveBeenCalledWith({
      name: 'twitter:title',
      content: expectedTitle,
    });
    expect(updateTagSpy).toHaveBeenCalledWith({
      name: 'twitter:description',
      content: expectedDescription,
    });
  });

  it('should fall back to summary and then headline when valueProposition is missing', () => {
    const updateTagSpy = vi.spyOn(metaService, 'updateTag');
    mockProfileService.shell.set(sampleProfile);
    fixture.detectChanges();

    expect(updateTagSpy).toHaveBeenCalledWith({
      name: 'description',
      content: 'Test summary',
    });

    updateTagSpy.mockClear();
    mockProfileService.shell.set({
      ...sampleShell,
      valueProposition: null,
    });
    fixture.detectChanges();

    expect(updateTagSpy).toHaveBeenCalledWith({
      name: 'description',
      content: 'Test User — Test Developer',
    });
  });

  async function hydrateDesktopCinemaChrome() {
    const blocks = await fixture.getDeferBlocks();
    await blocks[0].render(DeferBlockState.Complete);
    await blocks[1].render(DeferBlockState.Complete);
    fixture.detectChanges();
    return blocks[1];
  }

  it('should delegate rewindToStart to KeyboardNavigationService from #the-end', async () => {
    mockProfileService.shell.set(sampleShell);
    mockMode.set('cinema');
    mockIsDesktop.set(true);
    fixture.detectChanges();

    const blocks = await fixture.getDeferBlocks();
    // With shell() in Desktop Cinema Mode: 0=stage-env, 1=screen-chrome, 2..8=sections, 9=the-end
    await blocks[9].render(DeferBlockState.Complete);
    fixture.detectChanges();

    const rewindBtn = fixture.nativeElement.querySelector(
      '.btn-rewind'
    ) as HTMLButtonElement | null;
    expect(rewindBtn).toBeTruthy();
    rewindBtn?.click();
    expect(mockKeyboardNavService.navigateToSection).toHaveBeenCalledWith(0);
  });

  it('should not mount desktop Cinema DOM nodes on mobile viewports', () => {
    mockProfileService.shell.set(sampleShell);
    mockMode.set('cinema');
    mockIsDesktop.set(false);
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('.film-grain')).toBeNull();
    expect(host.querySelector('.cinema-stage-environment')).toBeNull();
    expect(host.querySelector('.cinema-beam')).toBeNull();
    expect(host.querySelector('.cinema-screen-header')).toBeNull();
    expect(host.querySelector('.cinema-screen-header-placeholder')).toBeNull();
    expect(host.querySelector('.cinema-the-end-slide')).toBeNull();
    expect(host.querySelector('#the-end')).toBeNull();
  });

  it('should mount desktop Cinema DOM nodes when in desktop Cinema Mode and unmount in Classic Mode', async () => {
    mockProfileService.shell.set(sampleShell);
    mockMode.set('cinema');
    mockIsDesktop.set(true);
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement;
    const blocks = await fixture.getDeferBlocks();
    await blocks[1].render(DeferBlockState.Placeholder);
    fixture.detectChanges();
    // Before deferred chrome resolves, header placeholder prevents CLS and #the-end renders a section placeholder
    expect(host.querySelector('.cinema-screen-header-placeholder')).not.toBeNull();
    expect(host.querySelector('section#the-end.section-placeholder')).not.toBeNull();

    await blocks[0].render(DeferBlockState.Complete);
    await blocks[1].render(DeferBlockState.Complete);
    await blocks[9].render(DeferBlockState.Complete);
    fixture.detectChanges();

    expect(host.querySelector('.film-grain')).not.toBeNull();
    expect(host.querySelector('.cinema-stage-environment')).not.toBeNull();
    expect(host.querySelector('.cinema-beam')).not.toBeNull();
    expect(host.querySelector('.cinema-screen-header')).not.toBeNull();
    expect(host.querySelector('.cinema-the-end-slide')).not.toBeNull();

    mockMode.set('standard');
    fixture.detectChanges();

    expect(host.querySelector('.film-grain')).toBeNull();
    expect(host.querySelector('.cinema-stage-environment')).toBeNull();
    expect(host.querySelector('.cinema-beam')).toBeNull();
    expect(host.querySelector('.cinema-screen-header')).toBeNull();
    expect(host.querySelector('.cinema-the-end-slide')).toBeNull();
  });

  it('should render six localized Roman-numeral act intertitles outside Desktop Cinema Mode', async () => {
    const localeService = TestBed.inject(LocaleService);
    mockProfileService.shell.set(sampleShell);
    mockMode.set('standard');
    mockIsDesktop.set(false);
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement;
    const intertitles = Array.from(
      host.querySelectorAll('.film-strip-separator .intertitle-label')
    );
    expect(intertitles.map((el) => el.textContent?.trim())).toEqual([
      'ACT II • EXPERIENCE',
      'ACT III • PROJECTS',
      'ACT IV • SKILLS',
      'ACT V • EDUCATION',
      'ACT VI • CERTIFICATIONS',
      'ACT VII • CONTACT',
    ]);

    localeService.setLocale('es');
    await vi.waitFor(() => {
      fixture.detectChanges();
      const labels = Array.from(
        host.querySelectorAll('.film-strip-separator .intertitle-label')
      ).map((el) => el.textContent?.trim());
      expect(labels).toEqual([
        'ACTO II • EXPERIENCIA',
        'ACTO III • PROYECTOS',
        'ACTO IV • HABILIDADES',
        'ACTO V • FORMACIÓN',
        'ACTO VI • CERTIFICACIONES',
        'ACTO VII • CONTACTO',
      ]);
    });

    // Desktop Cinema Mode omits act intertitles
    mockMode.set('cinema');
    mockIsDesktop.set(true);
    fixture.detectChanges();
    expect(host.querySelectorAll('.film-strip-separator').length).toBe(0);

    localeService.setLocale('en');
    fixture.detectChanges();
  });

  it('should defer below-the-fold sections and keyboard shortcuts until triggered', async () => {
    mockProfileService.shell.set(sampleShell);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const deferBlocks = await fixture.getDeferBlocks();

    // 7 below-the-fold sections + 1 footer + 1 deferred modals host
    expect(deferBlocks.length).toBe(9);

    // Eagerly rendered shell and hero
    expect(host.querySelector('app-hero')).toBeTruthy();
    expect(host.querySelector('app-navigation')).toBeTruthy();
    expect(host.querySelector('app-section-indicator')).toBeTruthy();

    // Deferred components remain unmounted before their triggers fire
    const deferredSelectors = [
      'app-about',
      'app-experience',
      'app-skills',
      'app-education',
      'app-projects',
      'app-certifications',
      'app-contact',
      'app-footer',
      'app-deferred-modals-host',
      'app-keyboard-shortcuts',
      'app-playbill-dossier',
      'app-web-mcp-inspector-modal',
    ];
    for (const selector of deferredSelectors) {
      expect(host.querySelector(selector)).toBeNull();
    }

    // All section anchor IDs resolve via placeholders before hydration
    const sectionIds = [
      'hero',
      'about',
      'experience',
      'skills',
      'education',
      'projects',
      'certifications',
      'contact',
    ];
    for (const id of sectionIds) {
      expect(host.querySelectorAll(`#${id}`).length).toBe(1);
    }

    // Complete all outer @defer blocks and inner modal host @defer blocks
    for (const block of deferBlocks) {
      await block.render(DeferBlockState.Complete);
    }
    const innerModalBlocks = await deferBlocks[8].getDeferBlocks();
    for (const block of innerModalBlocks) {
      await block.render(DeferBlockState.Complete);
    }

    for (const selector of deferredSelectors) {
      expect(host.querySelector(selector)).toBeTruthy();
    }

    for (const id of sectionIds) {
      expect(host.querySelectorAll(`#${id}`).length).toBe(1);
    }
  });

  it('should render footer as a top-level landmark outside main inside .film-container before and after hydration', async () => {
    mockProfileService.shell.set(sampleShell);
    fixture.detectChanges();

    const container = fixture.nativeElement.querySelector('.film-container') as HTMLElement;
    const main = container.querySelector('main') as HTMLElement;
    const placeholderFooter = container.querySelector<HTMLElement>(
      ':scope > footer.footer-section.section-placeholder-footer[data-testid="footer"]'
    );

    expect(placeholderFooter).toBeTruthy();
    expect(main.contains(placeholderFooter)).toBe(false);
    expect(container.querySelector(':scope > app-footer')).toBeNull();

    const deferBlocks = await fixture.getDeferBlocks();
    // Index 7 is the deferred <app-footer> (after 7 below-the-fold sections)
    await deferBlocks[7].render(DeferBlockState.Complete);
    fixture.detectChanges();

    const hydratedFooter = container.querySelector('footer[data-testid="footer"]');
    expect(hydratedFooter).toBeTruthy();
    expect(main.contains(hydratedFooter)).toBe(false);
    expect(container.querySelector(':scope > app-footer')).toBeTruthy();
    expect(container.querySelector('.section-placeholder-footer')).toBeNull();
  });

  it('should defer #the-end and nested <app-production-credits> with a non-italic placeholder and prefetch on the-end', async () => {
    mockProfileService.shell.set(sampleShell);
    mockMode.set('cinema');
    mockIsDesktop.set(true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const theEndPlaceholder = host.querySelector<HTMLElement>(
      'section#the-end.section-placeholder'
    );
    expect(theEndPlaceholder).toBeTruthy();
    expect(host.querySelector('app-cinema-the-end')).toBeNull();

    const shouldPrefetch = (
      component as unknown as { shouldPrefetchSection: (id: string) => boolean }
    ).shouldPrefetchSection.bind(component);
    expect(shouldPrefetch('the-end')).toBe(false);

    mockKeyboardNavService.prefetchedSections.set(new Set(['the-end']));
    fixture.detectChanges();
    expect(shouldPrefetch('the-end')).toBe(true);

    const deferBlocks = await fixture.getDeferBlocks();
    // In Desktop Cinema Mode with shell(), index 9 is <app-cinema-the-end>
    await deferBlocks[9].render(DeferBlockState.Complete);
    fixture.detectChanges();

    const theEnd = host.querySelector<HTMLElement>('section#the-end.cinema-the-end-slide');
    expect(theEnd).toBeTruthy();
    expect(theEnd?.querySelector('app-production-credits')).toBeNull();

    const placeholder = theEnd?.querySelector<HTMLElement>(
      '.the-end-production-credits.the-end-production-credits-placeholder'
    );
    expect(placeholder).toBeTruthy();
    expect(placeholder?.getAttribute('aria-hidden')).toBe('true');

    const nestedDeferBlocks = await deferBlocks[9].getDeferBlocks();
    // Nested <app-production-credits> defer block inside <app-cinema-the-end>
    await nestedDeferBlocks[0].render(DeferBlockState.Complete);
    fixture.detectChanges();

    expect(theEnd?.querySelector('app-production-credits')).toBeTruthy();
    expect(theEnd?.querySelector('.the-end-production-credits-placeholder')).toBeNull();
    expect(theEnd?.querySelector('[data-testid="production-credits-summary"]')).toBeTruthy();
  });

  it('should align .btn-rewind accessible name with visible text and sr-only context', async () => {
    mockProfileService.shell.set(sampleShell);
    mockMode.set('cinema');
    mockIsDesktop.set(true);
    fixture.detectChanges();

    const blocks = await fixture.getDeferBlocks();
    await blocks[9].render(DeferBlockState.Complete);
    fixture.detectChanges();

    const rewindBtn: HTMLButtonElement | null = fixture.nativeElement.querySelector('.btn-rewind');
    expect(rewindBtn).toBeTruthy();
    expect(rewindBtn?.getAttribute('aria-label')).toBeNull();
    expect(rewindBtn?.querySelector('.sr-only')?.textContent).toBe(' to beginning of film');
    expect(rewindBtn?.textContent?.replace(/\s+/g, ' ').trim()).toContain(
      'Rewind Reel to beginning of film'
    );
  });

  it('should delegate skipToMainContent to KeyboardNavigationService without overriding focus', () => {
    mockKeyboardNavService.navigateToSection.mockClear();
    const event = { preventDefault: vi.fn() } as unknown as Event;

    component.skipToMainContent(event);

    expect(event.preventDefault).toHaveBeenCalled();
    expect(mockKeyboardNavService.navigateToSection).toHaveBeenCalledWith(
      0,
      'smooth',
      undefined,
      undefined,
      'push',
      { focusTarget: false }
    );
  });

  it('should render accessible skip-link, main-content landmark, and cinema viewport region', () => {
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;

    const skipLink = el.querySelector<HTMLAnchorElement>('.skip-link');
    expect(skipLink?.getAttribute('href')).toBe('#main-content');

    const main = el.querySelector<HTMLElement>('main#main-content');
    expect(main?.getAttribute('tabindex')).toBe('-1');

    const viewport = el.querySelector<HTMLElement>('.cinema-screen-viewport');
    expect(viewport?.getAttribute('tabindex')).toBe('0');
    expect(viewport?.getAttribute('role')).toBe('region');
    expect(viewport?.getAttribute('aria-label')).toBeTruthy();
  });

  it('should update Cinema Mode header hint when single-character shortcuts are disabled', async () => {
    mockProfileService.shell.set(sampleShell);
    mockMode.set('cinema');
    mockIsDesktop.set(true);
    mockTheme.set('sepia');
    mockKeyboardNavService.singleKeyShortcutsEnabled.set(true);
    fixture.detectChanges();
    await hydrateDesktopCinemaChrome();

    const hint = fixture.nativeElement.querySelector('.screen-hint') as HTMLElement;
    expect(hint).toBeTruthy();
    expect(hint.textContent?.replace(/\s+/g, ' ').trim()).toBe('SEPIA • KEYS 1-8 • K • ?');

    mockKeyboardNavService.singleKeyShortcutsEnabled.set(false);
    fixture.detectChanges();

    expect(hint.textContent?.replace(/\s+/g, ' ').trim()).toBe('SEPIA • SHORTCUTS OFF');
    expect(hint.textContent).not.toContain('KEYS 1-8');
    expect(hint.textContent).not.toContain('?');
  });

  it('should render active reel count and KEYS hint in Desktop Cinema Mode', async () => {
    mockProfileService.shell.set(sampleShell);
    mockMode.set('cinema');
    mockIsDesktop.set(true);
    fixture.detectChanges();
    await hydrateDesktopCinemaChrome();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('.screen-chapter-btn').length).toBe(8);
    expect(el.querySelector('.screen-indicator')?.textContent).toContain('REEL 01 / 08');
    expect(el.querySelector('.screen-hint')?.textContent).toContain('KEYS 1-8 • K • ?');
  });

  it('should render .screen-indicator as an interactive Reel Index button with a separate status live region', async () => {
    mockProfileService.shell.set(sampleShell);
    mockMode.set('cinema');
    mockIsDesktop.set(true);
    fixture.detectChanges();
    const chromeDefer = await hydrateDesktopCinemaChrome();

    const el: HTMLElement = fixture.nativeElement;
    const triggerBtn = el.querySelector<HTMLButtonElement>('button.screen-indicator');
    const liveStatus = el.querySelector<HTMLElement>('[data-testid="reel-status-live"]');

    expect(triggerBtn).toBeTruthy();
    expect(triggerBtn?.getAttribute('type')).toBe('button');
    expect(triggerBtn?.getAttribute('aria-controls')).toBeNull();
    expect(triggerBtn?.getAttribute('aria-expanded')).toBe('false');
    expect(triggerBtn?.getAttribute('role')).toBeNull();
    expect(triggerBtn?.querySelector('.screen-indicator-kbd')?.textContent?.trim()).toBe('K');

    expect(liveStatus).toBeTruthy();
    expect(liveStatus?.getAttribute('role')).toBe('status');
    expect(liveStatus?.getAttribute('aria-live')).toBe('polite');
    expect(liveStatus?.textContent).toContain('REEL 01 / 08');

    triggerBtn?.click();
    fixture.detectChanges();

    expect(mockKeyboardNavService.toggleReelIndex).toHaveBeenCalledTimes(1);
    expect(triggerBtn?.getAttribute('aria-expanded')).toBe('true');
    // Deferred <app-reel-index> has not mounted yet, so aria-controls must remain absent
    expect(triggerBtn?.getAttribute('aria-controls')).toBeNull();

    const deferBlocks = await fixture.getDeferBlocks();
    // With shell() present in Desktop Cinema Mode: 0=stage-env, 1=screen-chrome, 2..8=sections, 9=cinema-the-end, 10=footer, 11=deferred-modals-host
    await deferBlocks[11].render(DeferBlockState.Complete);
    const modalDeferBlocks = await deferBlocks[11].getDeferBlocks();
    await modalDeferBlocks[0].render(DeferBlockState.Complete);
    fixture.detectChanges();
    expect(el.querySelector('#reel-index-dialog')).toBeTruthy();
    expect(triggerBtn?.getAttribute('aria-controls')).toBe('reel-index-dialog');

    mockKeyboardNavService.singleKeyShortcutsEnabled.set(false);
    fixture.detectChanges();
    expect(triggerBtn?.querySelector('.screen-indicator-kbd')).toBeNull();
  });

  it('should render accessible @loading states for all seven deferred sections', async () => {
    mockProfileService.shell.set(sampleShell);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const deferBlocks = await fixture.getDeferBlocks();

    const expectedSections = [
      { id: 'about', label: 'About', testId: 'about-section', loadingTestId: 'about-loading' },
      {
        id: 'experience',
        label: 'Experience',
        testId: 'experience-section',
        loadingTestId: 'experience-loading',
      },
      {
        id: 'projects',
        label: 'Projects',
        testId: 'projects-section',
        loadingTestId: 'projects-loading',
      },
      { id: 'skills', label: 'Skills', testId: 'skills-section', loadingTestId: 'skills-loading' },
      {
        id: 'education',
        label: 'Education',
        testId: 'education-section',
        loadingTestId: 'education-loading',
      },
      {
        id: 'certifications',
        label: 'Certifications',
        testId: 'certifications-section',
        loadingTestId: 'certifications-loading',
      },
      {
        id: 'contact',
        label: 'Contact',
        testId: 'contact-section',
        loadingTestId: 'contact-loading',
      },
    ];

    for (let i = 0; i < expectedSections.length; i++) {
      await deferBlocks[i].render(DeferBlockState.Loading);
    }

    for (const expected of expectedSections) {
      const section = host.querySelector<HTMLElement>(`section#${expected.id}`);
      expect(section).toBeTruthy();
      expect(section?.classList.contains('section-loading')).toBe(true);
      expect(section?.getAttribute('aria-label')).toBe(expected.label);
      expect(section?.getAttribute('aria-busy')).toBe('true');
      expect(section?.getAttribute('data-testid')).toBe(expected.testId);

      const loadingCard = section?.querySelector<HTMLElement>(
        `[data-testid="${expected.loadingTestId}"]`
      );
      expect(loadingCard).toBeTruthy();
      expect(loadingCard?.getAttribute('role')).toBe('status');
      expect(loadingCard?.getAttribute('aria-live')).toBe('polite');
      expect(loadingCard?.querySelector('.section-loading-kicker')?.textContent?.trim()).toBe(
        expected.label
      );
      expect(loadingCard?.querySelector('.section-loading-caption')?.textContent?.trim()).toBe(
        'Retrieving archival portfolio details…'
      );
      expect(loadingCard?.querySelector('.sr-only')?.textContent?.trim()).toBe(
        `Loading ${expected.label}`
      );
    }
  });

  it('should render accessible @error recovery states with reload controls for all seven deferred sections', async () => {
    mockProfileService.shell.set(sampleShell);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const deferBlocks = await fixture.getDeferBlocks();
    const reloadSpy = vi.spyOn(component, 'reloadPage').mockImplementation(() => {});

    const expectedSections = [
      { id: 'about', label: 'About', testId: 'about-section' },
      { id: 'experience', label: 'Experience', testId: 'experience-section' },
      { id: 'skills', label: 'Skills', testId: 'skills-section' },
      { id: 'education', label: 'Education', testId: 'education-section' },
      { id: 'projects', label: 'Projects', testId: 'projects-section' },
      { id: 'certifications', label: 'Certifications', testId: 'certifications-section' },
      { id: 'contact', label: 'Contact', testId: 'contact-section' },
    ];

    for (let i = 0; i < expectedSections.length; i++) {
      await deferBlocks[i].render(DeferBlockState.Error);
    }

    for (const expected of expectedSections) {
      const section = host.querySelector<HTMLElement>(`section#${expected.id}`);
      expect(section).toBeTruthy();
      expect(section?.getAttribute('aria-label')).toBe(expected.label);
      expect(section?.getAttribute('data-testid')).toBe(expected.testId);
      expect(section?.querySelector('[role="alert"]')?.textContent).toContain(
        'This section could not be loaded'
      );

      const reloadBtn = section?.querySelector<HTMLButtonElement>('button.section-error-reload');
      expect(reloadBtn).toBeTruthy();
      reloadBtn?.click();
    }

    expect(reloadSpy).toHaveBeenCalledTimes(expectedSections.length);
  });

  it('should render accessible @loading states and keep deferred placeholder/loading/error min-height rules aligned', async () => {
    mockProfileService.shell.set(sampleShell);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const deferBlocks = await fixture.getDeferBlocks();

    const expectedSections = [
      { id: 'about', label: 'About', testId: 'about-section', loadingTestId: 'about-loading' },
      {
        id: 'experience',
        label: 'Experience',
        testId: 'experience-section',
        loadingTestId: 'experience-loading',
      },
      {
        id: 'projects',
        label: 'Projects',
        testId: 'projects-section',
        loadingTestId: 'projects-loading',
      },
      { id: 'skills', label: 'Skills', testId: 'skills-section', loadingTestId: 'skills-loading' },
      {
        id: 'education',
        label: 'Education',
        testId: 'education-section',
        loadingTestId: 'education-loading',
      },
      {
        id: 'certifications',
        label: 'Certifications',
        testId: 'certifications-section',
        loadingTestId: 'certifications-loading',
      },
      {
        id: 'contact',
        label: 'Contact',
        testId: 'contact-section',
        loadingTestId: 'contact-loading',
      },
    ];

    for (let i = 0; i < expectedSections.length; i++) {
      await deferBlocks[i].render(DeferBlockState.Loading);
    }

    for (const expected of expectedSections) {
      const section = host.querySelector<HTMLElement>(`section#${expected.id}.section-loading`);
      expect(section).toBeTruthy();
      expect(section?.getAttribute('aria-label')).toBe(expected.label);
      expect(section?.getAttribute('aria-busy')).toBe('true');
      expect(section?.getAttribute('data-testid')).toBe(expected.testId);

      const card = section?.querySelector<HTMLElement>(`[data-testid="${expected.loadingTestId}"]`);
      expect(card).toBeTruthy();
      expect(card?.getAttribute('role')).toBe('status');
      expect(card?.getAttribute('aria-live')).toBe('polite');
    }

    const appStyles = Array.from(document.head.querySelectorAll('style'))
      .map((styleEl) => styleEl.textContent ?? '')
      .join('\n');
    expect(appStyles).toMatch(
      /:where\([^)]*\.section-placeholder[^)]*\.section-loading[^)]*\.section-error[^)]*\)/
    );
    expect(appStyles).toContain('--section-deferred-min-height');
    expect(appStyles).not.toMatch(/\.section-loading[^{]*\{[^}]*min-height:\s*55vh/);
    expect(appStyles).not.toMatch(/\.section-error[^{]*\{[^}]*min-height:\s*50vh/);
  });

  it('should render Reel Index @loading and @error fallbacks inside ModalDialogComponent with persistent status region and focus restoration', async () => {
    mockMode.set('cinema');
    mockIsDesktop.set(true);
    mockKeyboardNavService.isReelIndexOpen.set(false);
    fixture.detectChanges();
    const chromeDefer = await hydrateDesktopCinemaChrome();

    const host = fixture.nativeElement as HTMLElement;
    const triggerBtn = host.querySelector<HTMLButtonElement>('[data-testid="reel-index-trigger"]');
    const deferStatusRegion = host.querySelector<HTMLElement>(
      '[data-testid="reel-index-defer-status"]'
    );
    expect(triggerBtn).toBeTruthy();
    expect(deferStatusRegion).toBeTruthy();
    expect(deferStatusRegion?.getAttribute('role')).toBe('status');
    expect(deferStatusRegion?.getAttribute('aria-live')).toBe('polite');
    expect(deferStatusRegion?.getAttribute('aria-atomic')).toBe('true');
    expect(deferStatusRegion?.textContent?.trim()).toBe('');

    const deferBlocks = await fixture.getDeferBlocks();
    // With shell() null in Desktop Cinema Mode: 0=stage-env, 1=screen-chrome, 2=deferred-modals-host
    await deferBlocks[2].render(DeferBlockState.Complete);
    const modalDeferBlocks = await deferBlocks[2].getDeferBlocks();
    const reelIndexDefer = modalDeferBlocks[0];
    expect(reelIndexDefer).toBeTruthy();

    // While closed, @loading must not render open fallback content
    await reelIndexDefer.render(DeferBlockState.Loading);
    expect(host.querySelector('[data-testid="reel-index-defer-loading"]')).toBeNull();
    expect(host.querySelector('[data-testid="reel-index-defer-error"]')).toBeNull();
    expect(deferStatusRegion?.textContent?.trim()).toBe('');

    const loadingDialog = host.querySelector<HTMLDialogElement>('dialog#reel-index-dialog');
    expect(loadingDialog).toBeTruthy();
    expect(triggerBtn?.getAttribute('aria-controls')).toBeNull();
    if (loadingDialog) {
      loadingDialog.showModal = vi.fn(() => {
        loadingDialog.open = true;
      }) as unknown as HTMLDialogElement['showModal'];
      loadingDialog.close = vi.fn(() => {
        loadingDialog.open = false;
        loadingDialog.dispatchEvent(new Event('close'));
      }) as unknown as HTMLDialogElement['close'];
    }

    // When opened while in @loading, renders inside <dialog id="reel-index-dialog">, binds aria-controls, and announces via persistent live region
    mockKeyboardNavService.isReelIndexOpen.set(true);
    fixture.detectChanges();

    expect(triggerBtn?.getAttribute('aria-controls')).toBe('reel-index-dialog');
    const loadingCard = host.querySelector<HTMLElement>('[data-testid="reel-index-defer-loading"]');
    expect(loadingCard).toBeTruthy();
    expect(loadingDialog?.contains(loadingCard)).toBe(true);
    expect(loadingDialog?.getAttribute('aria-labelledby')).toBe('reel-index-defer-title');
    expect(loadingCard?.getAttribute('role')).toBeNull();
    expect(loadingCard?.querySelector('[role="status"]')).toBeNull();
    expect(loadingCard?.textContent).toContain('Preparing the Film Program & Reel Index…');
    expect(deferStatusRegion?.textContent?.trim()).toBe('Preparing the Film Program & Reel Index…');

    // Escape dismisses @loading fallback and restores focus to #reelIndexTrigger
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    fixture.detectChanges();
    expect(mockKeyboardNavService.closeReelIndex).toHaveBeenCalledTimes(1);
    expect(mockKeyboardNavService.isReelIndexOpen()).toBe(false);
    expect(document.activeElement).toBe(triggerBtn);
    expect(deferStatusRegion?.textContent?.trim()).toBe('');

    // While closed, @error must not render open fallback content
    await reelIndexDefer.render(DeferBlockState.Error);
    expect(host.querySelector('[data-testid="reel-index-defer-loading"]')).toBeNull();
    expect(host.querySelector('[data-testid="reel-index-defer-error"]')).toBeNull();
    expect(triggerBtn?.getAttribute('aria-controls')).toBeNull();

    const errorDialog = host.querySelector<HTMLDialogElement>('dialog#reel-index-dialog');
    expect(errorDialog).toBeTruthy();
    if (errorDialog) {
      errorDialog.showModal = vi.fn(() => {
        errorDialog.open = true;
      }) as unknown as HTMLDialogElement['showModal'];
      errorDialog.close = vi.fn(() => {
        errorDialog.open = false;
        errorDialog.dispatchEvent(new Event('close'));
      }) as unknown as HTMLDialogElement['close'];
    }

    // When opened while in @error, renders modal dialog with aria-labelledby, aria-describedby, aria-controls, and Reload/Close actions
    const reloadSpy = vi.spyOn(component, 'reloadPage').mockImplementation(() => {});
    mockKeyboardNavService.isReelIndexOpen.set(true);
    fixture.detectChanges();

    expect(triggerBtn?.getAttribute('aria-controls')).toBe('reel-index-dialog');
    const errorCard = host.querySelector<HTMLElement>('[data-testid="reel-index-defer-error"]');
    const retryBtn = errorCard?.querySelector<HTMLButtonElement>(
      '[data-testid="reel-index-defer-retry"]'
    );
    const reloadBtn = errorCard?.querySelector<HTMLButtonElement>(
      '[data-testid="reel-index-defer-reload"]'
    );
    const closeBtn = errorCard?.querySelector<HTMLButtonElement>(
      '[data-testid="reel-index-defer-close"]'
    );
    const headerCloseBtn = errorDialog?.querySelector<HTMLButtonElement>(
      '[data-testid="reel-index-defer-header-close"]'
    );

    expect(errorDialog?.getAttribute('aria-labelledby')).toBe('reel-index-defer-title');
    expect(errorDialog?.getAttribute('aria-describedby')).toBe('reel-index-defer-error-desc');
    expect(errorDialog?.contains(errorCard)).toBe(true);
    expect(errorCard?.getAttribute('role')).toBe('alert');
    expect(errorDialog?.querySelector('#reel-index-defer-title')?.textContent).toContain(
      'Unable to open Reel Index'
    );
    expect(errorCard?.querySelector('#reel-index-defer-error-desc')?.textContent).toContain(
      'The Film Program dialog could not be loaded right now.'
    );
    expect(document.activeElement).toBe(headerCloseBtn);
    expect(retryBtn).toBeTruthy();
    expect(reloadBtn).toBeTruthy();
    expect(closeBtn).toBeTruthy();

    reloadBtn?.click();
    expect(reloadSpy).toHaveBeenCalledTimes(1);

    closeBtn?.click();
    fixture.detectChanges();
    expect(mockKeyboardNavService.closeReelIndex).toHaveBeenCalledTimes(2);
    expect(mockKeyboardNavService.isReelIndexOpen()).toBe(false);
    expect(host.querySelector('[data-testid="reel-index-defer-error"]')).toBeNull();
    expect(document.activeElement).toBe(triggerBtn);
  });

  it('should render Keyboard Shortcuts @loading and @error fallbacks, expose #keyboard-panel, and restore toggle visibility and focus on close', async () => {
    mockMode.set('cinema');
    mockIsDesktop.set(true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const deferBlocks = await fixture.getDeferBlocks();
    // With shell() null in Desktop Cinema Mode: 0=stage-env, 1=screen-chrome, 2=deferred-modals-host
    await deferBlocks[2].render(DeferBlockState.Complete);
    const modalDeferBlocks = await deferBlocks[2].getDeferBlocks();
    const kbDefer = modalDeferBlocks[1];
    expect(kbDefer).toBeTruthy();

    await kbDefer.render(DeferBlockState.Loading);
    expect(host.querySelector('[data-testid="keyboard-shortcuts-defer-loading"]')).toBeNull();

    mockKeyboardNavService.isKeyboardPanelOpen.set(true);
    fixture.detectChanges();

    const loadingCard = host.querySelector<HTMLElement>(
      '[data-testid="keyboard-shortcuts-defer-loading"] #keyboard-panel'
    );
    expect(loadingCard?.getAttribute('role')).toBe('status');
    expect(loadingCard?.getAttribute('aria-live')).toBe('polite');

    await kbDefer.render(DeferBlockState.Error);
    fixture.detectChanges();

    const errorWrap = host.querySelector<HTMLElement>(
      '[data-testid="keyboard-shortcuts-defer-error"]'
    );
    const errorCard = errorWrap?.querySelector<HTMLElement>('#keyboard-panel');
    expect(errorCard?.getAttribute('role')).toBe('alert');
    expect(errorCard?.textContent).toContain('Unable to open Keyboard Shortcuts');
    expect(errorWrap?.querySelector('[data-testid="keyboard-shortcuts-defer-retry"]')).toBeTruthy();
    expect(
      errorWrap?.querySelector('[data-testid="keyboard-shortcuts-defer-reload"]')
    ).toBeTruthy();

    const toggleBtn = host.querySelector<HTMLButtonElement>('button.keyboard-toggle');
    expect(toggleBtn?.classList.contains('hidden')).toBe(true);
    const focusSpy = vi.spyOn(toggleBtn!, 'focus');

    errorWrap
      ?.querySelector<HTMLButtonElement>('[data-testid="keyboard-shortcuts-defer-close"]')
      ?.click();
    fixture.detectChanges();
    await Promise.resolve();

    expect(mockKeyboardNavService.isKeyboardPanelOpen()).toBe(false);
    expect(toggleBtn?.classList.contains('hidden')).toBe(false);
    expect(focusSpy).toHaveBeenCalledTimes(1);
    expect(host.querySelector('[data-testid="keyboard-shortcuts-defer-error"]')).toBeNull();
  });

  it('should render Playbill Dossier @loading and @error fallbacks with direct EN and ES CV download links', async () => {
    mockMode.set('cinema');
    mockIsDesktop.set(true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const deferBlocks = await fixture.getDeferBlocks();
    // With shell() null in Desktop Cinema Mode: 0=stage-env, 1=screen-chrome, 2=deferred-modals-host
    await deferBlocks[2].render(DeferBlockState.Complete);
    const modalDeferBlocks = await deferBlocks[2].getDeferBlocks();
    const playbillDefer = modalDeferBlocks[2];
    expect(playbillDefer).toBeTruthy();

    await playbillDefer.render(DeferBlockState.Loading);
    expect(host.querySelector('[data-testid="playbill-defer-loading"]')).toBeNull();

    const playbillService = TestBed.inject(PlaybillDossierService);
    playbillService.open({ tab: 'cv' });
    fixture.detectChanges();

    const loadingCard = host.querySelector<HTMLElement>(
      '[data-testid="playbill-defer-loading"] #playbill-dossier-dialog'
    );
    expect(loadingCard?.getAttribute('role')).toBe('status');
    expect(loadingCard?.getAttribute('aria-live')).toBe('polite');

    await playbillDefer.render(DeferBlockState.Error);
    fixture.detectChanges();

    const errorWrap = host.querySelector<HTMLElement>('[data-testid="playbill-defer-error"]');
    const errorCard = errorWrap?.querySelector<HTMLElement>('#playbill-dossier-dialog');
    const enLink = errorWrap?.querySelector<HTMLAnchorElement>(
      '[data-testid="playbill-defer-cv-en"]'
    );
    const esLink = errorWrap?.querySelector<HTMLAnchorElement>(
      '[data-testid="playbill-defer-cv-es"]'
    );

    expect(errorCard?.getAttribute('role')).toBe('alert');
    expect(errorCard?.textContent).toContain('Unable to open Recruiter Playbill');
    expect(enLink?.getAttribute('href')).toBe('cv-gaspar-rodriguez.pdf');
    expect(esLink?.getAttribute('href')).toBe('cv-gaspar-rodriguez-es.pdf');
    expect(errorWrap?.querySelector('[data-testid="playbill-defer-retry"]')).toBeTruthy();
    expect(errorWrap?.querySelector('[data-testid="playbill-defer-reload"]')).toBeTruthy();

    errorWrap?.querySelector<HTMLButtonElement>('[data-testid="playbill-defer-close"]')?.click();
    fixture.detectChanges();
    expect(playbillService.isOpen()).toBe(false);
    expect(host.querySelector('[data-testid="playbill-defer-error"]')).toBeNull();
  });

  it('should render outer @error recovery dialog with Reload and Close actions when DeferredModalsHostComponent chunk fails', async () => {
    mockMode.set('cinema');
    mockIsDesktop.set(true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const deferBlocks = await fixture.getDeferBlocks();
    // With shell() null in Desktop Cinema Mode: 0=stage-env, 1=screen-chrome, 2=deferred-modals-host
    await deferBlocks[2].render(DeferBlockState.Error);
    fixture.detectChanges();

    // Hidden while no modal is open
    expect(host.querySelector('[data-testid="deferred-modals-host-error"]')).toBeNull();

    const reloadSpy = vi.spyOn(component, 'reloadPage').mockImplementation(() => {});
    mockKeyboardNavService.isKeyboardPanelOpen.set(true);
    fixture.detectChanges();

    const errorBackdrop = host.querySelector<HTMLElement>(
      '[data-testid="deferred-modals-host-error"]'
    );
    expect(errorBackdrop).toBeTruthy();
    expect(errorBackdrop?.querySelector('[role="alert"]')).toBeTruthy();

    errorBackdrop
      ?.querySelector<HTMLButtonElement>('[data-testid="deferred-modals-host-reload"]')
      ?.click();
    expect(reloadSpy).toHaveBeenCalledTimes(1);

    errorBackdrop
      ?.querySelector<HTMLButtonElement>('[data-testid="deferred-modals-host-close"]')
      ?.click();
    fixture.detectChanges();

    expect(mockKeyboardNavService.isKeyboardPanelOpen()).toBe(false);
    expect(host.querySelector('[data-testid="deferred-modals-host-error"]')).toBeNull();
  });

  it('should reflect top and bottom overflow cues in Desktop Cinema Mode', async () => {
    mockProfileService.shell.set(sampleShell);
    mockMode.set('cinema');
    mockIsDesktop.set(true);
    mockKeyboardNavService.activeSlideOverflowTop.set(false);
    mockKeyboardNavService.activeSlideOverflowBottom.set(true);
    fixture.detectChanges();
    await hydrateDesktopCinemaChrome();

    const host = fixture.nativeElement as HTMLElement;
    const viewport = host.querySelector<HTMLElement>('.cinema-screen-viewport');
    const topCue = host.querySelector<HTMLElement>('.cinema-scroll-cue-top');
    const bottomCue = host.querySelector<HTMLElement>('.cinema-scroll-cue-bottom');

    expect(viewport?.getAttribute('data-overflow-top')).toBeNull();
    expect(viewport?.getAttribute('data-overflow-bottom')).toBe('true');
    expect(topCue?.classList.contains('visible')).toBe(false);
    expect(bottomCue?.classList.contains('visible')).toBe(true);

    mockKeyboardNavService.activeSlideOverflowTop.set(true);
    mockKeyboardNavService.activeSlideOverflowBottom.set(false);
    fixture.detectChanges();

    expect(viewport?.getAttribute('data-overflow-top')).toBe('true');
    expect(viewport?.getAttribute('data-overflow-bottom')).toBeNull();
    expect(topCue?.classList.contains('visible')).toBe(true);
    expect(bottomCue?.classList.contains('visible')).toBe(false);
  });

  it('should render Download CV, LinkedIn, Copy Recruiter Brief, and Rewind Reel in #the-end and announce copy status', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    mockProfileService.shell.set({
      ...sampleShell,
      linkedInUrl: 'https://linkedin.com/in/grodriguez1992',
    });
    mockMode.set('cinema');
    mockIsDesktop.set(true);
    fixture.detectChanges();

    const blocks = await fixture.getDeferBlocks();
    await blocks[9].render(DeferBlockState.Complete);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const theEndCvBtn = host.querySelector<HTMLButtonElement>('[data-testid="the-end-cv-link"]');
    expect(theEndCvBtn?.tagName).toBe('BUTTON');
    expect(theEndCvBtn?.getAttribute('type')).toBe('button');
    expect(theEndCvBtn?.getAttribute('aria-haspopup')).toBe('dialog');
    expect(theEndCvBtn?.getAttribute('aria-controls')).toBeNull();
    expect(theEndCvBtn?.hasAttribute('href')).toBe(false);
    expect(theEndCvBtn?.hasAttribute('download')).toBe(false);
    expect(theEndCvBtn?.textContent?.trim()).toBe('Preview & Download CV');
    expect(host.querySelector('[data-testid="the-end-linkedin-link"]')?.getAttribute('href')).toBe(
      'https://linkedin.com/in/grodriguez1992'
    );
    const copyBtn = host.querySelector<HTMLButtonElement>('[data-testid="the-end-copy-brief"]');
    const statusRegion = host.querySelector<HTMLElement>('[data-testid="the-end-brief-status"]');
    expect(copyBtn).toBeTruthy();
    expect(statusRegion?.getAttribute('aria-live')).toBe('polite');

    copyBtn?.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(writeText).toHaveBeenCalledTimes(1);
    });
    fixture.detectChanges();

    expect(copyBtn?.textContent?.trim()).toBe('Brief Copied');
    expect(statusRegion?.textContent?.trim()).toBe('Recruiter brief copied to clipboard');
  });

  it('should request section prefetch when hovering or focusing a Cinema Mode chapter button', async () => {
    mockProfileService.profile.set(sampleProfile);
    mockMode.set('cinema');
    mockIsDesktop.set(true);
    fixture.detectChanges();
    await hydrateDesktopCinemaChrome();

    const chapterButtons = Array.from(
      fixture.nativeElement.querySelectorAll('.screen-chapter-btn')
    ) as HTMLButtonElement[];
    expect(chapterButtons.length).toBe(8);

    // Index 5 in mockKeyboardNavService is 'projects', index 7 is 'contact'
    chapterButtons[5].dispatchEvent(new MouseEvent('mouseenter'));
    expect(mockKeyboardNavService.requestSectionPrefetch).toHaveBeenCalledTimes(1);
    expect(mockKeyboardNavService.requestSectionPrefetch).toHaveBeenCalledWith('projects');

    mockKeyboardNavService.requestSectionPrefetch.mockClear();

    chapterButtons[7].dispatchEvent(new FocusEvent('focus'));
    expect(mockKeyboardNavService.requestSectionPrefetch).toHaveBeenCalledTimes(1);
    expect(mockKeyboardNavService.requestSectionPrefetch).toHaveBeenCalledWith('contact');
  });

  it('should update meta[name=language], og:url, and JSON-LD Person and WebSite fields when toggling to Spanish', () => {
    const doc = TestBed.inject(DOCUMENT);
    const jsonLdScript = doc.createElement('script');
    jsonLdScript.type = 'application/ld+json';
    jsonLdScript.textContent = JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Person',
          name: 'Gaspar Rodríguez Valero',
          jobTitle: 'Front End Architect',
          description: 'English person description',
        },
        {
          '@type': 'WebSite',
          name: 'Gaspar Rodríguez · Portfolio',
          description: 'English website description',
          inLanguage: 'en',
        },
      ],
    });
    doc.head.appendChild(jsonLdScript);

    const updateTagSpy = vi.spyOn(metaService, 'updateTag');
    const localeService = TestBed.inject(LocaleService);

    localeService.setLocale('es');
    mockProfileService.shell.set({
      ...sampleShell,
      headline: 'Arquitecto Front End · Angular y Sistemas de IA',
      valueProposition: 'Diseño plataformas Angular escalables y flujos asistidos por IA.',
    });
    fixture.detectChanges();

    expect(updateTagSpy).toHaveBeenCalledWith({
      name: 'language',
      content: 'Spanish',
    });
    expect(updateTagSpy).toHaveBeenCalledWith({
      property: 'og:url',
      content: 'https://gaspar1992.github.io/portfolio/?lang=es',
    });
    expect(updateTagSpy).toHaveBeenCalledWith({
      property: 'og:locale',
      content: 'es_ES',
    });

    const parsed = JSON.parse(jsonLdScript.textContent ?? '{}') as {
      '@graph': Array<Record<string, unknown>>;
    };
    const person = parsed['@graph'].find((n) => n['@type'] === 'Person');
    const website = parsed['@graph'].find((n) => n['@type'] === 'WebSite');

    expect(person?.['jobTitle']).toBe('Arquitecto Front End · Angular y Sistemas de IA');
    expect(person?.['description']).toBe(
      'Diseño plataformas Angular escalables y flujos asistidos por IA.'
    );
    expect(website?.['inLanguage']).toBe('es');
    expect(website?.['description']).toBe(
      'Arquitecto Front End · Angular y Sistemas de IA — Diseño plataformas Angular escalables y flujos asistidos por IA.'
    );
  });

  it('should schedule full profile hydration during browser idle after initial render and cancel on destroy', () => {
    fixture.destroy();
    vi.useFakeTimers();
    try {
      const idleFixture = TestBed.createComponent(App);
      mockProfileService.shell.set(sampleShell);
      idleFixture.detectChanges();

      // Must not block initial render synchronously before idle fires
      expect(mockProfileService.ensureFullProfileLoaded).not.toHaveBeenCalled();

      // Firing the idle fallback timer hydrates full profile once
      vi.advanceTimersByTime(250);
      TestBed.flushEffects();

      expect(mockProfileService.ensureFullProfileLoaded).toHaveBeenCalledTimes(1);
      idleFixture.destroy();

      // Destroying before idle fires cancels the pending idle schedule
      mockProfileService.ensureFullProfileLoaded.mockClear();
      const canceledFixture = TestBed.createComponent(App);
      mockProfileService.shell.set(sampleShell);
      canceledFixture.detectChanges();
      canceledFixture.destroy();

      vi.advanceTimersByTime(500);
      expect(mockProfileService.ensureFullProfileLoaded).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('should load full profile when prefetchedSections receives a deferred section ID and load blueprints only for projects', () => {
    mockProfileService.shell.set(sampleShell);
    fixture.detectChanges();
    expect(mockProfileService.ensureFullProfileLoaded).not.toHaveBeenCalled();
    expect(mockProfileService.ensureProjectBlueprintsLoaded).not.toHaveBeenCalled();

    mockKeyboardNavService.prefetchedSections.set(
      new Set(['about', 'experience', 'skills', 'education', 'certifications', 'contact'])
    );
    fixture.detectChanges();

    expect(mockProfileService.ensureFullProfileLoaded).toHaveBeenCalledTimes(1);
    expect(mockProfileService.ensureProjectBlueprintsLoaded).not.toHaveBeenCalled();

    mockKeyboardNavService.prefetchedSections.set(new Set(['about', 'projects']));
    fixture.detectChanges();

    expect(mockProfileService.ensureProjectBlueprintsLoaded).toHaveBeenCalledTimes(1);
  });

  it('should render .keyboard-toggle eagerly in App with accessible state bindings', () => {
    mockProfileService.shell.set(sampleShell);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const toggleBtn = host.querySelector<HTMLButtonElement>('button.keyboard-toggle');
    expect(toggleBtn).toBeTruthy();
    expect(toggleBtn?.getAttribute('aria-controls')).toBeNull();
    expect(toggleBtn?.getAttribute('aria-expanded')).toBe('false');
    expect(toggleBtn?.getAttribute('aria-label')).toBe('Show keyboard shortcuts');
    expect(toggleBtn?.classList.contains('hidden')).toBe(false);
    expect(host.querySelector('app-keyboard-shortcuts')).toBeNull();

    toggleBtn?.click();
    fixture.detectChanges();

    expect(mockKeyboardNavService.isKeyboardPanelOpen()).toBe(true);
    expect(toggleBtn?.getAttribute('aria-expanded')).toBe('true');
    expect(toggleBtn?.getAttribute('aria-controls')).toBe('keyboard-panel');
    expect(toggleBtn?.getAttribute('aria-label')).toBe('Hide keyboard shortcuts');
    expect(toggleBtn?.classList.contains('hidden')).toBe(true);
  });

  it('should skip importing WebMcpService when modelContext is absent, clobbered, or throws', () => {
    const doc = TestBed.inject(DOCUMENT) as Document & { modelContext?: unknown };
    const originalDocDescriptor = Object.getOwnPropertyDescriptor(doc, 'modelContext');
    const originalNavDescriptor = Object.getOwnPropertyDescriptor(navigator, 'modelContext');

    const registerSpy = vi.spyOn(
      App.prototype as unknown as { registerWebMcpTools: () => Promise<void> },
      'registerWebMcpTools'
    );

    try {
      // Case 1: absent
      delete doc.modelContext;
      delete (navigator as Navigator & { modelContext?: unknown }).modelContext;
      const absentFixture = TestBed.createComponent(App);
      absentFixture.detectChanges();
      expect(registerSpy).not.toHaveBeenCalled();
      absentFixture.destroy();

      // Case 2: DOM-clobbered with a Node
      Object.defineProperty(doc, 'modelContext', {
        value: doc.createElement('div'),
        configurable: true,
      });
      const clobberedFixture = TestBed.createComponent(App);
      clobberedFixture.detectChanges();
      expect(registerSpy).not.toHaveBeenCalled();
      clobberedFixture.destroy();

      // Case 3: throwing getter
      Object.defineProperty(doc, 'modelContext', {
        get: () => {
          throw new Error('Blocked by extension');
        },
        configurable: true,
      });
      const throwingFixture = TestBed.createComponent(App);
      throwingFixture.detectChanges();
      expect(registerSpy).not.toHaveBeenCalled();
      throwingFixture.destroy();
    } finally {
      registerSpy.mockRestore();
      if (originalDocDescriptor) {
        Object.defineProperty(doc, 'modelContext', originalDocDescriptor);
      } else {
        delete doc.modelContext;
      }
      if (originalNavDescriptor) {
        Object.defineProperty(navigator, 'modelContext', originalNavDescriptor);
      } else {
        delete (navigator as Navigator & { modelContext?: unknown }).modelContext;
      }
    }
  });

  it('should dynamically import WebMcpService and register tools when modelContext is present', async () => {
    const doc = TestBed.inject(DOCUMENT) as Document & { modelContext?: unknown };
    const originalDocDescriptor = Object.getOwnPropertyDescriptor(doc, 'modelContext');
    const registerTool = vi.fn();
    const unregisterTool = vi.fn();

    Object.defineProperty(doc, 'modelContext', {
      value: { registerTool, unregisterTool },
      configurable: true,
    });

    try {
      const mcpFixture = TestBed.createComponent(App);
      mcpFixture.detectChanges();

      await vi.waitFor(() => {
        expect(registerTool).toHaveBeenCalledTimes(6);
      });

      mcpFixture.destroy();
    } finally {
      if (originalDocDescriptor) {
        Object.defineProperty(doc, 'modelContext', originalDocDescriptor);
      } else {
        delete doc.modelContext;
      }
    }
  });

  it('should announce error status when copyRecruiterBrief fails to write to clipboard', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('Clipboard denied'));
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    mockProfileService.shell.set(sampleShell);
    mockMode.set('cinema');
    mockIsDesktop.set(true);
    fixture.detectChanges();

    const blocks = await fixture.getDeferBlocks();
    await blocks[9].render(DeferBlockState.Complete);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const copyBtn = host.querySelector<HTMLButtonElement>('[data-testid="the-end-copy-brief"]');
    const statusRegion = host.querySelector<HTMLElement>('[data-testid="the-end-brief-status"]');

    copyBtn?.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(statusRegion?.textContent?.trim()).toBe('Unable to copy recruiter brief');
    });

    expect(writeText).toHaveBeenCalledTimes(1);
  });
});

describe('App deferred keyboard shortcuts trigger', () => {
  let fixture: ComponentFixture<App>;

  const mockProfileService = {
    shell: signal<ProfileShell | LinkedInProfile | null>(null),
    profile: signal<LinkedInProfile | null>(null),
    ensureFullProfileLoaded: vi.fn().mockResolvedValue(null),
    ensureProjectBlueprintsLoaded: vi.fn().mockResolvedValue({}),
  };

  const mockMode = signal<ViewMode>('cinema');
  const mockIsDesktop = signal<boolean>(true);
  const mockTheme = signal<ThemeMode>('sepia');
  const mockEffectsPaused = signal<boolean>(false);

  const mockViewModeService = {
    mode: mockMode,
    theme: mockTheme,
    effectsPaused: mockEffectsPaused,
    isDesktop: mockIsDesktop,
    isDesktopCinema: computed(() => mockMode() === 'cinema' && mockIsDesktop()),
    isCinema: () => mockMode() === 'cinema',
    isNoir: () => mockTheme() === 'noir',
    toggleMode: vi.fn(),
    toggleTheme: vi.fn(),
    toggleEffects: vi.fn(),
  };

  const mockKeyboardNavService = {
    currentSectionIndex: signal(0),
    isNavigatingWithKeyboard: signal(false),
    isKeyboardPanelOpen: signal(false),
    isReelIndexOpen: signal(false),
    singleKeyShortcutsEnabled: signal(true),
    activeSlideOverflowTop: signal(false),
    activeSlideOverflowBottom: signal(false),
    prefetchedSections: signal<ReadonlySet<string>>(new Set()),
    getTotalSections: vi.fn().mockReturnValue(8),
    getAllSections: vi.fn().mockReturnValue([{ id: 'hero', label: 'Home' }]),
    getCurrentSection: vi.fn().mockReturnValue({ id: 'hero', label: 'Home' }),
    navigateToSection: vi.fn(),
    requestSectionPrefetch: vi.fn(),
    toggleReelIndex: vi.fn(() => {
      mockKeyboardNavService.isReelIndexOpen.update((open) => !open);
    }),
    closeReelIndex: vi.fn(() => {
      mockKeyboardNavService.isReelIndexOpen.set(false);
    }),
  };

  beforeEach(async () => {
    mockProfileService.shell.set(null);
    mockProfileService.profile.set(null);
    mockProfileService.ensureFullProfileLoaded.mockClear();
    mockProfileService.ensureProjectBlueprintsLoaded.mockClear();
    mockMode.set('cinema');
    mockIsDesktop.set(true);
    mockKeyboardNavService.isKeyboardPanelOpen.set(false);
    mockKeyboardNavService.isReelIndexOpen.set(false);
    mockKeyboardNavService.singleKeyShortcutsEnabled.set(true);
    mockKeyboardNavService.toggleReelIndex.mockClear();
    mockKeyboardNavService.closeReelIndex.mockClear();

    await TestBed.configureTestingModule({
      imports: [App],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
      providers: [
        { provide: ProfileService, useValue: mockProfileService },
        { provide: KeyboardNavigationService, useValue: mockKeyboardNavService },
        { provide: ViewModeService, useValue: mockViewModeService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should keep <app-keyboard-shortcuts> unmounted while isKeyboardPanelOpen() is false and mount on toggle click with focus restoration', async () => {
    const host = fixture.nativeElement as HTMLElement;
    const toggleBtn = host.querySelector<HTMLButtonElement>('button.keyboard-toggle');
    expect(toggleBtn).toBeTruthy();
    expect(toggleBtn?.getAttribute('aria-controls')).toBeNull();
    expect(host.querySelector('app-keyboard-shortcuts')).toBeNull();
    expect(host.querySelector('#keyboard-panel')).toBeNull();

    // Clicking .keyboard-toggle flips isKeyboardPanelOpen() to true and triggers @defer
    toggleBtn?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(toggleBtn?.getAttribute('aria-controls')).toBe('keyboard-panel');
    expect(host.querySelector('app-keyboard-shortcuts')).toBeTruthy();
    const dialogEl = host.querySelector<HTMLDialogElement>('#keyboard-panel');
    const closeBtn = host.querySelector<HTMLButtonElement>('#keyboard-panel .close-btn');
    expect(dialogEl).toBeTruthy();
    expect(closeBtn).toBeTruthy();
    expect(document.activeElement).toBe(closeBtn);

    // Closing the modal restores focus to the App .keyboard-toggle button
    closeBtn?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(mockKeyboardNavService.isKeyboardPanelOpen()).toBe(false);
    expect(toggleBtn?.classList.contains('hidden')).toBe(false);
    expect(toggleBtn?.getAttribute('aria-expanded')).toBe('false');
    expect(toggleBtn?.getAttribute('aria-controls')).toBeNull();
    expect(document.activeElement).toBe(toggleBtn);
  });

  it('should mount <app-keyboard-shortcuts> when isKeyboardPanelOpen() becomes true via keyboard shortcut', async () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-keyboard-shortcuts')).toBeNull();

    mockKeyboardNavService.isKeyboardPanelOpen.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(host.querySelector('app-keyboard-shortcuts')).toBeTruthy();
    expect(host.querySelector('#keyboard-panel')).toBeTruthy();
  });

  it('should keep <app-reel-index> unmounted in Desktop Cinema Mode while isReelIndexOpen() is false and mount on trigger click with focus restoration', async () => {
    const host = fixture.nativeElement as HTMLElement;
    const triggerBtn = host.querySelector<HTMLButtonElement>('[data-testid="reel-index-trigger"]');
    expect(triggerBtn).toBeTruthy();
    expect(triggerBtn?.getAttribute('aria-controls')).toBeNull();
    expect(host.querySelector('app-reel-index')).toBeNull();
    expect(host.querySelector('#reel-index-dialog')).toBeNull();

    // Clicking the trigger flips isReelIndexOpen() to true and triggers @defer
    triggerBtn?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(mockKeyboardNavService.toggleReelIndex).toHaveBeenCalledTimes(1);
    expect(triggerBtn?.getAttribute('aria-controls')).toBe('reel-index-dialog');
    expect(host.querySelector('app-reel-index')).toBeTruthy();
    const dialogEl = host.querySelector<HTMLDialogElement>('#reel-index-dialog');
    const searchInput = host.querySelector<HTMLInputElement>('[data-testid="reel-index-search"]');
    const closeBtn = host.querySelector<HTMLButtonElement>('[data-testid="reel-index-close"]');
    expect(dialogEl).toBeTruthy();
    expect(searchInput).toBeTruthy();
    expect(closeBtn).toBeTruthy();
    expect(document.activeElement).toBe(searchInput);

    // Closing the modal restores focus to the #reelIndexTrigger button
    closeBtn?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(mockKeyboardNavService.closeReelIndex).toHaveBeenCalledTimes(1);
    expect(mockKeyboardNavService.isReelIndexOpen()).toBe(false);
    expect(triggerBtn?.getAttribute('aria-expanded')).toBe('false');
    expect(triggerBtn?.getAttribute('aria-controls')).toBeNull();
    expect(document.activeElement).toBe(triggerBtn);
  });

  it('should mount <app-reel-index> when isReelIndexOpen() becomes true via keyboard shortcut', async () => {
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-reel-index')).toBeNull();
    expect(host.querySelector('#reel-index-dialog')).toBeNull();

    mockKeyboardNavService.isReelIndexOpen.set(true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(host.querySelector('app-reel-index')).toBeTruthy();
    const dialogEl = host.querySelector<HTMLDialogElement>('#reel-index-dialog');
    const searchInput = host.querySelector<HTMLInputElement>('[data-testid="reel-index-search"]');
    const closeBtn = host.querySelector<HTMLButtonElement>('[data-testid="reel-index-close"]');
    expect(dialogEl).toBeTruthy();
    expect(searchInput).toBeTruthy();
    expect(closeBtn).toBeTruthy();
    expect(document.activeElement).toBe(searchInput);
  });

  it('should hydrate all 7 deferred sections and request full profile on beforeprint, then reset on afterprint', async () => {
    mockProfileService.shell.set({
      firstName: 'Test',
      lastName: 'User',
      fullName: 'Test User',
      headline: 'Front End Architect',
      valueProposition: null,
      locationDisplay: 'Madrid, Spain',
      linkedInUrl: null,
      location: { city: 'Madrid', country: 'Spain', countryCode: 'ES' },
      featuredSkills: ['Angular'],
      contactInfo: { email: null, website: null, github: null, twitter: null },
      careerStartYear: 2016,
      architectSince: 2022,
      featuredProjectsCount: 3,
      featuredProjects: [],
    });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    // 7 printable deferred sections + 1 desktop-cinema-only #the-end placeholder
    expect(host.querySelectorAll('.section-placeholder:not(#the-end)').length).toBe(7);
    expect(host.querySelector('.section-placeholder-footer')).toBeTruthy();
    expect(host.querySelector('app-footer')).toBeNull();

    window.dispatchEvent(new Event('beforeprint'));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(mockProfileService.ensureFullProfileLoaded).toHaveBeenCalled();
    expect(mockProfileService.ensureProjectBlueprintsLoaded).toHaveBeenCalled();
    expect(host.querySelectorAll('.section-placeholder').length).toBe(0);
    expect(host.querySelector('.section-placeholder-footer')).toBeNull();
    expect(host.querySelector('app-about')).toBeTruthy();
    expect(host.querySelector('app-experience')).toBeTruthy();
    expect(host.querySelector('app-projects')).toBeTruthy();
    expect(host.querySelector('app-skills')).toBeTruthy();
    expect(host.querySelector('app-education')).toBeTruthy();
    expect(host.querySelector('app-certifications')).toBeTruthy();
    expect(host.querySelector('app-contact')).toBeTruthy();
    expect(host.querySelector('app-footer')).toBeTruthy();
    expect(host.querySelector('app-footer app-production-credits')).toBeTruthy();

    window.dispatchEvent(new Event('afterprint'));
    fixture.detectChanges();
    expect(
      (fixture.componentInstance as unknown as { isPrinting: () => boolean }).isPrinting()
    ).toBe(false);
  });
});
