import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  KeyboardNavigationService,
  type LinkedInProfile,
  LOCALE_STORAGE_KEY,
  LocaleService,
  ProfileService,
  type ProfileShell,
} from '@core';
import { SectionHighlightService } from '@core/services/section-highlight.service';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ReelIndexComponent } from './reel-index.component';

describe('ReelIndexComponent', () => {
  let component: ReelIndexComponent;
  let fixture: ComponentFixture<ReelIndexComponent>;
  let dialogEl: HTMLDialogElement;
  let showModalSpy: ReturnType<typeof vi.fn>;
  let closeSpy: ReturnType<typeof vi.fn>;

  const sampleShell: ProfileShell = {
    firstName: 'Gaspar',
    lastName: 'Rodríguez Valero',
    fullName: 'Gaspar Rodríguez Valero',
    headline: 'Front End Architect · Angular & AI Systems',
    valueProposition: null,
    locationDisplay: null,
    linkedInUrl: null,
    location: { city: 'Alicante', country: 'Spain', countryCode: 'ES' },
    featuredSkills: [
      'Architectural Design',
      'Angular',
      'TypeScript',
      'Nx monorepo',
      'Design Patterns',
      'AI',
    ],
    contactInfo: { email: null, website: null, github: null, twitter: null },
    careerStartYear: 2016,
    architectSince: 2022,
    featuredProjects: ['Angular-helpers', 'Angular & Nx Platform', 'AI Systems & MCPs'],
    featuredProjectsCount: 3,
  };

  const sampleProfile: LinkedInProfile = {
    _meta: { source: 'test', syncedAt: '2026-01-01T00:00:00Z', profileId: 'test' },
    firstName: 'Gaspar',
    lastName: 'Rodríguez Valero',
    fullName: 'Gaspar Rodríguez Valero',
    headline: 'Front End Architect · Angular & AI Systems',
    email: null,
    linkedInUrl: null,
    vanityName: null,
    profilePictureUrl: null,
    location: { city: 'Alicante', country: 'Spain', countryCode: 'ES' },
    summary: null,
    industry: null,
    experience: [],
    education: [],
    skills: [],
    certifications: [],
    projects: [
      {
        id: 'proj-004',
        slug: 'angular-helpers',
        name: 'Angular-helpers',
        description: 'Helpers',
        url: null,
        technologies: ['Angular'],
        startDate: null,
        endDate: null,
        featured: true,
      },
      {
        id: 'proj-005',
        slug: 'angular-nx-platform',
        name: 'Angular & Nx Platform',
        description: 'Platform',
        url: null,
        technologies: ['Nx'],
        startDate: null,
        endDate: null,
        featured: true,
      },
      {
        id: 'proj-006',
        slug: 'ai-systems-mcps',
        name: 'AI Systems & MCPs',
        description: 'AI Systems',
        url: null,
        technologies: ['AI'],
        startDate: null,
        endDate: null,
        featured: true,
      },
      {
        id: 'proj-001',
        slug: 'archived-proj',
        name: 'Archived Project',
        description: 'Archived',
        url: null,
        technologies: ['C++'],
        startDate: null,
        endDate: null,
        featured: false,
      },
    ],
    languages: [],
    contactInfo: { email: null, website: null, github: null, twitter: null },
    interests: [],
    honors: [],
  };

  const mockKeyboardNav = {
    isReelIndexOpen: signal(false),
    currentSectionIndex: signal(0),
    getAllSections: vi.fn().mockReturnValue([
      { id: 'hero', label: 'Home' },
      { id: 'about', label: 'About' },
      { id: 'experience', label: 'Experience' },
      { id: 'projects', label: 'Projects' },
      { id: 'skills', label: 'Skills' },
      { id: 'education', label: 'Education' },
      { id: 'certifications', label: 'Certifications' },
      { id: 'contact', label: 'Contact' },
      { id: 'the-end', label: 'The End' },
    ]),
    navigateToSection: vi.fn(),
    requestSectionPrefetch: vi.fn(),
    closeReelIndex: vi.fn(() => {
      mockKeyboardNav.isReelIndexOpen.set(false);
    }),
  };

  const mockProfileService = {
    shell: signal<ProfileShell>(sampleShell),
    profile: signal<LinkedInProfile | null>(sampleProfile),
    isLoading: signal<boolean>(false),
    error: signal<Error | null>(null),
    localeSwitchError: signal<Error | null>(null),
    ensureFullProfileLoaded: vi.fn().mockResolvedValue(sampleProfile),
    retryLoad: vi.fn().mockResolvedValue(sampleProfile),
  };

  const mockHighlightService = {
    highlightAndNavigate: vi.fn(),
    selectSkillAndNavigate: vi.fn(),
  };

  beforeEach(async () => {
    mockKeyboardNav.isReelIndexOpen.set(false);
    mockKeyboardNav.currentSectionIndex.set(0);
    mockKeyboardNav.navigateToSection.mockClear();
    mockKeyboardNav.requestSectionPrefetch.mockClear();
    mockKeyboardNav.closeReelIndex.mockClear();
    mockProfileService.shell.set(sampleShell);
    mockProfileService.profile.set(sampleProfile);
    mockProfileService.isLoading.set(false);
    mockProfileService.error.set(null);
    mockProfileService.localeSwitchError.set(null);
    mockProfileService.ensureFullProfileLoaded.mockClear();
    mockProfileService.ensureFullProfileLoaded.mockResolvedValue(sampleProfile);
    mockProfileService.retryLoad.mockClear();
    mockProfileService.retryLoad.mockResolvedValue(sampleProfile);
    mockHighlightService.highlightAndNavigate.mockClear();
    mockHighlightService.selectSkillAndNavigate.mockClear();

    await TestBed.configureTestingModule({
      imports: [ReelIndexComponent],
      providers: [
        { provide: KeyboardNavigationService, useValue: mockKeyboardNav },
        { provide: ProfileService, useValue: mockProfileService },
        { provide: SectionHighlightService, useValue: mockHighlightService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ReelIndexComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    dialogEl = fixture.nativeElement.querySelector('#reel-index-dialog') as HTMLDialogElement;
    showModalSpy = vi.fn(() => {
      dialogEl.open = true;
    });
    closeSpy = vi.fn(() => {
      dialogEl.open = false;
      dialogEl.dispatchEvent(new Event('close'));
    });
    dialogEl.showModal = showModalSpy as unknown as HTMLDialogElement['showModal'];
    dialogEl.close = closeSpy as unknown as HTMLDialogElement['close'];
  });

  afterEach(() => {
    TestBed.inject(LocaleService).setLocale('en');
    if (typeof globalThis.localStorage?.removeItem === 'function') {
      localStorage.removeItem(LOCALE_STORAGE_KEY);
    }
  });

  it('should render all 9 reels, 3 featured productions, and 6 featured skills', () => {
    mockKeyboardNav.isReelIndexOpen.set(true);
    fixture.detectChanges();

    const reels = fixture.nativeElement.querySelectorAll('.reel-index-reel-btn');
    const projects = fixture.nativeElement.querySelectorAll('.reel-production-btn');
    const skills = fixture.nativeElement.querySelectorAll('.reel-skill-btn');

    expect(reels.length).toBe(9);
    expect(projects.length).toBe(3);
    expect(skills.length).toBe(6);

    expect(reels[0].getAttribute('aria-current')).toBe('step');
    expect(reels[1].getAttribute('aria-current')).toBeNull();
    expect(mockProfileService.ensureFullProfileLoaded).toHaveBeenCalledTimes(1);
  });

  it('should navigate to selected reel and close dialog synchronously before navigating', () => {
    const callOrder: string[] = [];
    closeSpy.mockImplementation(() => {
      callOrder.push('dialog.close');
      dialogEl.open = false;
      dialogEl.dispatchEvent(new Event('close'));
    });
    mockKeyboardNav.navigateToSection.mockImplementationOnce(() => {
      callOrder.push('navigateToSection');
      expect(dialogEl.open).toBe(false);
    });

    mockKeyboardNav.isReelIndexOpen.set(true);
    fixture.detectChanges();

    const projectsReel = fixture.nativeElement.querySelector(
      '[data-testid="reel-index-reel-projects"]'
    ) as HTMLButtonElement;
    projectsReel.click();
    fixture.detectChanges();

    expect(component.restoreFocusOnClose()).toBe(false);
    expect(mockKeyboardNav.closeReelIndex).toHaveBeenCalledTimes(1);
    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(callOrder).toEqual(['dialog.close', 'navigateToSection']);
    expect(mockKeyboardNav.navigateToSection).toHaveBeenCalledWith(3);
  });

  it('should jump to featured project via SectionHighlightService.highlightAndNavigate after closing dialog synchronously', () => {
    const callOrder: string[] = [];
    closeSpy.mockImplementation(() => {
      callOrder.push('dialog.close');
      dialogEl.open = false;
      dialogEl.dispatchEvent(new Event('close'));
    });
    mockHighlightService.highlightAndNavigate.mockImplementationOnce(() => {
      callOrder.push('highlightAndNavigate');
      expect(dialogEl.open).toBe(false);
    });

    mockKeyboardNav.isReelIndexOpen.set(true);
    fixture.detectChanges();

    const nxBtn = fixture.nativeElement.querySelector(
      '[data-testid="reel-index-project-proj-005"]'
    ) as HTMLButtonElement;
    nxBtn.dispatchEvent(new Event('mouseenter'));
    expect(mockKeyboardNav.requestSectionPrefetch).toHaveBeenCalledWith('projects');

    nxBtn.click();
    fixture.detectChanges();

    expect(mockKeyboardNav.closeReelIndex).toHaveBeenCalledTimes(1);
    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(callOrder).toEqual(['dialog.close', 'highlightAndNavigate']);
    expect(mockHighlightService.highlightAndNavigate).toHaveBeenCalledWith({
      section: 'projects',
      itemIds: ['proj-005'],
      focusItemId: 'proj-005',
      subPath: 'angular-nx-platform',
    });
  });

  it('should jump to skill via SectionHighlightService.selectSkillAndNavigate after closing dialog synchronously', () => {
    const callOrder: string[] = [];
    closeSpy.mockImplementation(() => {
      callOrder.push('dialog.close');
      dialogEl.open = false;
      dialogEl.dispatchEvent(new Event('close'));
    });
    mockHighlightService.selectSkillAndNavigate.mockImplementationOnce(() => {
      callOrder.push('selectSkillAndNavigate');
      expect(dialogEl.open).toBe(false);
    });

    mockKeyboardNav.isReelIndexOpen.set(true);
    fixture.detectChanges();

    const archBtn = fixture.nativeElement.querySelector(
      '[data-testid="reel-index-skill-architectural-design"]'
    ) as HTMLButtonElement;
    archBtn.dispatchEvent(new Event('focus'));
    expect(mockKeyboardNav.requestSectionPrefetch).toHaveBeenCalledWith('skills');

    archBtn.click();
    fixture.detectChanges();

    expect(mockKeyboardNav.closeReelIndex).toHaveBeenCalledTimes(1);
    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(callOrder).toEqual(['dialog.close', 'selectSkillAndNavigate']);
    expect(mockHighlightService.selectSkillAndNavigate).toHaveBeenCalledWith(
      'Architectural Design'
    );
  });

  it('should render Spanish copy when locale is switched to es', async () => {
    const localeService = TestBed.inject(LocaleService);
    localeService.setLocale('es');
    await localeService.loadCopy();
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    mockKeyboardNav.isReelIndexOpen.set(true);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#reel-index-title')?.textContent?.trim()).toBe(
      'Programa de Proyección · Índice de Carretes'
    );
    expect(
      fixture.nativeElement.querySelector('#reel-index-reels-heading')?.textContent?.trim()
    ).toBe('Carretes (01–09)');
    expect(
      fixture.nativeElement.querySelector('#reel-index-productions-heading')?.textContent?.trim()
    ).toBe('Producciones Destacadas');
    expect(
      fixture.nativeElement.querySelector('#reel-index-skills-heading')?.textContent?.trim()
    ).toBe('Repertorio Clave');

    const skillChips = Array.from(
      fixture.nativeElement.querySelectorAll('.reel-skill-btn') as NodeListOf<HTMLButtonElement>
    ).map((btn) => btn.childNodes[0]?.textContent?.trim());
    expect(skillChips).toEqual([
      'Diseño Arquitectónico',
      'Angular',
      'TypeScript',
      'Monorrepo Nx',
      'Patrones de Diseño',
      'IA',
    ]);

    const archBtn = fixture.nativeElement.querySelector(
      '[data-testid="reel-index-skill-architectural-design"]'
    ) as HTMLButtonElement;
    expect(archBtn).toBeTruthy();
    archBtn.click();
    fixture.detectChanges();
    expect(mockHighlightService.selectSkillAndNavigate).toHaveBeenCalledWith(
      'Architectural Design'
    );
  });

  it('should restore focus to triggerElement when dismissed via close button', () => {
    const triggerBtn = document.createElement('button');
    document.body.appendChild(triggerBtn);
    try {
      fixture.componentRef.setInput('triggerElement', triggerBtn);
      mockKeyboardNav.isReelIndexOpen.set(true);
      fixture.detectChanges();

      const searchInput = fixture.nativeElement.querySelector(
        '[data-testid="reel-index-search"]'
      ) as HTMLInputElement;
      const closeBtn = fixture.nativeElement.querySelector(
        '[data-testid="reel-index-close"]'
      ) as HTMLButtonElement;
      expect(document.activeElement).toBe(searchInput);

      closeBtn.click();
      fixture.detectChanges();

      expect(mockKeyboardNav.closeReelIndex).toHaveBeenCalledTimes(1);
      expect(document.activeElement).toBe(triggerBtn);
    } finally {
      triggerBtn.remove();
    }
  });

  it('should restore focus to triggerElement when dismissed via Escape', () => {
    const triggerBtn = document.createElement('button');
    document.body.appendChild(triggerBtn);
    try {
      fixture.componentRef.setInput('triggerElement', triggerBtn);
      mockKeyboardNav.isReelIndexOpen.set(true);
      fixture.detectChanges();

      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
      fixture.detectChanges();

      expect(mockKeyboardNav.closeReelIndex).toHaveBeenCalledTimes(1);
      expect(document.activeElement).toBe(triggerBtn);
    } finally {
      triggerBtn.remove();
    }
  });

  it('should render Art Deco error state with Retry button when profile fails to load', () => {
    mockProfileService.profile.set(null);
    mockProfileService.error.set(new Error('ChunkLoadError'));
    mockKeyboardNav.isReelIndexOpen.set(true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const errorCard = host.querySelector<HTMLElement>(
      '[data-testid="reel-index-productions-error"]'
    );
    const retryBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="reel-index-productions-retry"]'
    );

    expect(errorCard).toBeTruthy();
    expect(errorCard?.getAttribute('role')).toBe('alert');
    expect(errorCard?.textContent).toContain('Unable to load Featured Productions');
    expect(host.querySelector('[data-testid="reel-index-productions-loading"]')).toBeNull();
    expect(retryBtn).toBeTruthy();
    expect(retryBtn?.disabled).toBe(false);
    expect(retryBtn?.textContent?.trim()).toBe('Retry Loading');
  });

  it('should disable Retry button and show retrying copy while profile load is in flight', () => {
    mockProfileService.profile.set(null);
    mockProfileService.error.set(new Error('Network error'));
    mockProfileService.isLoading.set(true);
    mockKeyboardNav.isReelIndexOpen.set(true);
    fixture.detectChanges();

    const retryBtn = fixture.nativeElement.querySelector(
      '[data-testid="reel-index-productions-retry"]'
    ) as HTMLButtonElement;

    expect(retryBtn).toBeTruthy();
    expect(retryBtn.disabled).toBe(true);
    expect(retryBtn.textContent?.trim()).toBe('Retrying…');
  });

  it('should move focus to #reel-index-productions-heading before retryLoad() and recover featured productions after retry succeeds', () => {
    mockProfileService.profile.set(null);
    mockProfileService.error.set(new Error('ChunkLoadError'));
    let activeBeforeRetry: Element | null = null;
    mockProfileService.retryLoad.mockImplementationOnce(async () => {
      activeBeforeRetry = document.activeElement;
      mockProfileService.error.set(null);
      mockProfileService.profile.set(sampleProfile);
      return sampleProfile;
    });
    mockKeyboardNav.isReelIndexOpen.set(true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const heading = host.querySelector<HTMLElement>('#reel-index-productions-heading');
    const retryBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="reel-index-productions-retry"]'
    );
    expect(heading).toBeTruthy();
    expect(retryBtn).toBeTruthy();

    retryBtn?.focus();
    retryBtn?.click();
    fixture.detectChanges();

    expect(mockProfileService.retryLoad).toHaveBeenCalledTimes(1);
    expect(activeBeforeRetry).toBe(heading);
    expect(heading?.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(heading);
    expect(dialogEl.contains(document.activeElement)).toBe(true);
    expect(host.querySelector('[data-testid="reel-index-productions-error"]')).toBeNull();
    expect(host.querySelectorAll('.reel-production-btn').length).toBe(3);
  });

  it('should keep focus on #reel-index-productions-heading and announce loading via persistent live region when locale retry is triggered', () => {
    mockProfileService.localeSwitchError.set(new Error('Locale chunk failed'));
    mockKeyboardNav.isReelIndexOpen.set(true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const heading = host.querySelector<HTMLElement>('#reel-index-productions-heading');
    const statusRegion = host.querySelector<HTMLElement>(
      '[data-testid="reel-index-productions-status"]'
    );
    const banner = host.querySelector<HTMLElement>('[data-testid="reel-index-locale-error"]');
    const retryBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="reel-index-locale-retry"]'
    );

    expect(host.querySelectorAll('.reel-production-btn').length).toBe(3);
    expect(statusRegion).toBeTruthy();
    expect(statusRegion?.getAttribute('role')).toBe('status');
    expect(statusRegion?.getAttribute('aria-live')).toBe('polite');
    expect(statusRegion?.getAttribute('aria-atomic')).toBe('true');
    expect(statusRegion?.textContent?.trim()).toBe('');
    expect(banner).toBeTruthy();
    expect(banner?.getAttribute('role')).toBe('alert');
    expect(retryBtn).toBeTruthy();
    expect(retryBtn?.disabled).toBe(false);

    retryBtn?.focus();
    retryBtn?.click();
    expect(mockProfileService.retryLoad).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(heading);
    expect(dialogEl.contains(document.activeElement)).toBe(true);

    mockProfileService.isLoading.set(true);
    fixture.detectChanges();
    expect(retryBtn?.disabled).toBe(true);
    expect(statusRegion?.textContent?.trim()).toBe('Loading featured productions…');
    expect(document.activeElement).toBe(heading);
  });

  it('should announce loading and empty states via persistent live region without dynamic role="status" on conditional paragraphs', () => {
    mockProfileService.profile.set(null);
    mockProfileService.error.set(null);
    mockKeyboardNav.isReelIndexOpen.set(true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const statusRegion = host.querySelector<HTMLElement>(
      '[data-testid="reel-index-productions-status"]'
    );
    const loadingMsg = host.querySelector<HTMLElement>(
      '[data-testid="reel-index-productions-loading"]'
    );

    expect(statusRegion).toBeTruthy();
    expect(statusRegion?.getAttribute('role')).toBe('status');
    expect(statusRegion?.getAttribute('aria-live')).toBe('polite');
    expect(statusRegion?.getAttribute('aria-atomic')).toBe('true');
    expect(statusRegion?.textContent?.trim()).toBe('Loading featured productions…');
    expect(loadingMsg).toBeTruthy();
    expect(loadingMsg?.getAttribute('role')).toBeNull();
    expect(loadingMsg?.getAttribute('aria-live')).toBeNull();

    mockProfileService.profile.set({
      ...sampleProfile,
      projects: sampleProfile.projects.map((project) => ({ ...project, featured: false })),
    });
    fixture.detectChanges();

    const emptyMsg = host.querySelector<HTMLElement>(
      '[data-testid="reel-index-productions-empty"]'
    );

    expect(emptyMsg).toBeTruthy();
    expect(emptyMsg?.getAttribute('role')).toBeNull();
    expect(emptyMsg?.getAttribute('aria-live')).toBeNull();
    expect(emptyMsg?.textContent?.trim()).toBe('No featured productions available right now.');
    expect(statusRegion?.textContent?.trim()).toBe('No featured productions available right now.');
    expect(host.querySelector('[data-testid="reel-index-productions-loading"]')).toBeNull();
    expect(host.querySelector('[data-testid="reel-index-productions-error"]')).toBeNull();
  });

  it('should not re-trigger ensureFullProfileLoaded when ProfileService.error updates while dialog stays open', () => {
    mockProfileService.profile.set(null);
    mockProfileService.ensureFullProfileLoaded.mockImplementationOnce(async () => {
      // Simulate ProfileService reading error signal and recording a failure
      void mockProfileService.error();
      mockProfileService.error.set(new Error('ChunkLoadError'));
      throw new Error('ChunkLoadError');
    });

    mockKeyboardNav.isReelIndexOpen.set(true);
    fixture.detectChanges();

    mockProfileService.error.set(new Error('Updated error'));
    fixture.detectChanges();

    expect(mockProfileService.ensureFullProfileLoaded).toHaveBeenCalledTimes(1);
  });

  it('should include only projects with featured: true and exclude both false and undefined', () => {
    mockProfileService.profile.set({
      ...sampleProfile,
      projects: [
        {
          id: 'proj-true',
          slug: 'featured-true',
          name: 'Featured True Production',
          description: 'Featured',
          url: null,
          technologies: ['Angular'],
          startDate: null,
          endDate: null,
          featured: true,
        },
        {
          id: 'proj-false',
          slug: 'featured-false',
          name: 'Featured False Production',
          description: 'Archived',
          url: null,
          technologies: ['C++'],
          startDate: null,
          endDate: null,
          featured: false,
        },
        {
          id: 'proj-undef',
          slug: 'featured-undef',
          name: 'Featured Undefined Production',
          description: 'Unenriched synced',
          url: null,
          technologies: ['TypeScript'],
          startDate: null,
          endDate: null,
        },
      ],
    });
    fixture.detectChanges();

    expect(component.featuredProjects().map((p) => p.id)).toEqual(['proj-true']);
  });

  it('should filter Reels, Featured + Vault productions, ADRs, profile skills, and Quick Actions via instant search', () => {
    mockProfileService.profile.set({
      ...sampleProfile,
      skills: [
        { name: 'Angular', expert: true },
        { name: 'WebMCP', expert: true },
      ],
      projects: [
        ...sampleProfile.projects.slice(0, 3),
        {
          id: 'proj-vesper',
          slug: 'vesper',
          name: 'Vesper',
          description: 'Classic RPG engine',
          url: null,
          technologies: ['C++'],
          startDate: null,
          endDate: null,
          featured: false,
        },
        {
          id: 'proj-adr-host',
          slug: 'angular-nx-platform',
          name: 'Nx Architecture Host',
          description: 'Monorepo governance',
          url: null,
          technologies: ['Nx'],
          startDate: null,
          endDate: null,
          featured: true,
          decisions: [
            {
              id: 'adr-002',
              code: 'ADR-002',
              title: 'Module Boundary Enforcement via Nx Tags',
              context: 'Scale',
              decision: 'Enforce tags',
              tradeoff: 'Initial setup',
              alternatives: ['Manual review'],
              evidence: 'eslint.config.mjs',
              layerId: 'governance-layer',
            },
          ],
        },
      ],
    });
    mockKeyboardNav.isReelIndexOpen.set(true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const searchInput = host.querySelector<HTMLInputElement>('#reel-index-search');
    expect(searchInput).toBeTruthy();
    expect(searchInput?.getAttribute('role')).toBe('combobox');
    expect(searchInput?.getAttribute('aria-controls')).toBe('reel-index-listbox');

    const typeSearch = (value: string) => {
      if (!searchInput) return;
      searchInput.value = value;
      searchInput.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };

    // Search for Vault project "Vesper"
    typeSearch('Vesper');
    const vaultBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="reel-index-vault-proj-vesper"]'
    );
    expect(vaultBtn).toBeTruthy();
    expect(host.querySelector('[data-testid="reel-index-search-status"]')?.textContent).toContain(
      '1'
    );

    vaultBtn?.click();
    expect(mockKeyboardNav.closeReelIndex).toHaveBeenCalledTimes(1);
    expect(mockHighlightService.highlightAndNavigate).toHaveBeenCalledWith(
      expect.objectContaining({
        section: 'projects',
        itemIds: ['proj-vesper'],
        focusItemId: 'proj-vesper',
        subPath: 'vesper',
      })
    );

    // Search ADR by code and verify params forwarding
    mockHighlightService.highlightAndNavigate.mockClear();
    mockKeyboardNav.closeReelIndex.mockClear();
    mockKeyboardNav.isReelIndexOpen.set(true);
    fixture.detectChanges();

    typeSearch('ADR-002');
    const adrBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="reel-index-adr-proj-adr-host-adr-002"]'
    );
    expect(adrBtn).toBeTruthy();
    adrBtn?.click();
    expect(mockHighlightService.highlightAndNavigate).toHaveBeenCalledWith(
      expect.objectContaining({
        section: 'projects',
        itemIds: ['proj-adr-host'],
        focusItemId: 'proj-adr-host',
        subPath: 'angular-nx-platform',
        params: { adr: 'ADR-002', layer: 'governance-layer' },
      })
    );

    // Search non-featured full-profile skill "WebMCP"
    mockKeyboardNav.isReelIndexOpen.set(true);
    fixture.detectChanges();
    typeSearch('WebMCP');
    expect(host.querySelector('[data-testid="reel-index-skill-webmcp"]')).toBeTruthy();

    // Empty search state
    typeSearch('zzzz-no-match-999');
    expect(host.querySelector('[data-testid="reel-index-empty-search"]')).toBeTruthy();
    expect(
      host.querySelector('[data-testid="reel-index-search-status"]')?.textContent?.trim()
    ).toContain('zzzz-no-match-999');
  });

  it('should support ArrowDown, ArrowUp, Home, End, and Enter combobox keyboard navigation', () => {
    mockKeyboardNav.isReelIndexOpen.set(true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const searchInput = host.querySelector<HTMLInputElement>('#reel-index-search');
    expect(searchInput).toBeTruthy();

    // Initially no option is active until arrow navigation or search input
    expect(component.activeOptionId()).toBeNull();

    const dispatchKey = (key: string) => {
      const event = new KeyboardEvent('keydown', { key, cancelable: true });
      component.onSearchKeydown(event);
      fixture.detectChanges();
      return event;
    };

    const firstDown = dispatchKey('ArrowDown');
    expect(firstDown.defaultPrevented).toBe(true);
    expect(component.activeOptionId()).toBe('reel-opt-reel-hero');
    expect(searchInput?.getAttribute('aria-activedescendant')).toBe('reel-opt-reel-hero');

    const secondDown = dispatchKey('ArrowDown');
    expect(secondDown.defaultPrevented).toBe(true);
    expect(component.activeOptionId()).toBe('reel-opt-reel-about');

    const endEvt = dispatchKey('End');
    expect(endEvt.defaultPrevented).toBe(true);
    const lastOptionId = component.activeOptionId();
    expect(lastOptionId).toMatch(/^reel-opt-action-/);

    const homeEvt = dispatchKey('Home');
    expect(homeEvt.defaultPrevented).toBe(true);
    expect(component.activeOptionId()).toBe('reel-opt-reel-hero');

    const upEvt = dispatchKey('ArrowUp');
    expect(upEvt.defaultPrevented).toBe(true);
    expect(component.activeOptionId()).toBe(lastOptionId);

    // Move to About and activate via Enter
    dispatchKey('Home');
    dispatchKey('ArrowDown');
    const enterEvt = dispatchKey('Enter');
    expect(enterEvt.defaultPrevented).toBe(true);
    expect(mockKeyboardNav.closeReelIndex).toHaveBeenCalledTimes(1);
    expect(mockKeyboardNav.navigateToSection).toHaveBeenCalledWith(1);
  });

  it('should execute Quick Actions and close palette synchronously before opening Playbill', async () => {
    const { PlaybillDossierService, ViewModeService } = await import('@core');
    const playbill = TestBed.inject(PlaybillDossierService);
    const viewMode = TestBed.inject(ViewModeService);
    const locale = TestBed.inject(LocaleService);
    const callOrder: string[] = [];

    mockKeyboardNav.closeReelIndex.mockImplementation(() => {
      callOrder.push('closeReelIndex');
      mockKeyboardNav.isReelIndexOpen.set(false);
    });
    const openPlaybillSpy = vi.spyOn(playbill, 'open').mockImplementation(() => {
      callOrder.push('playbill.open');
    });
    const toggleThemeSpy = vi.spyOn(viewMode, 'toggleTheme');
    const toggleModeSpy = vi.spyOn(viewMode, 'toggleMode');
    const setLocaleSpy = vi.spyOn(locale, 'setLocale');

    viewMode.isDesktop.set(true);
    mockKeyboardNav.isReelIndexOpen.set(true);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;

    // Open Playbill must close palette before opening Playbill so two <dialog open> never coexist
    host.querySelector<HTMLButtonElement>('[data-testid="reel-index-action-playbill"]')?.click();
    expect(callOrder).toEqual(['closeReelIndex', 'playbill.open']);
    expect(openPlaybillSpy).toHaveBeenCalledWith(expect.objectContaining({ tab: 'brief' }));

    // Toggle Theme
    host.querySelector<HTMLButtonElement>('[data-testid="reel-index-action-theme"]')?.click();
    expect(toggleThemeSpy).toHaveBeenCalledTimes(1);

    // Toggle Language
    host.querySelector<HTMLButtonElement>('[data-testid="reel-index-action-locale"]')?.click();
    expect(setLocaleSpy).toHaveBeenCalledWith('es');
    locale.setLocale('en');

    // Toggle Cinema/Classic Mode (visible on desktop, hidden on mobile)
    const modeBtn = host.querySelector<HTMLButtonElement>('[data-testid="reel-index-action-mode"]');
    expect(modeBtn).toBeTruthy();
    modeBtn?.click();
    expect(toggleModeSpy).toHaveBeenCalledTimes(1);

    viewMode.isDesktop.set(false);
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="reel-index-action-mode"]')).toBeNull();
  });
});
