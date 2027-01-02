import { signal, type WritableSignal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  HERO_PROOF_METRIC_LABELS,
  KeyboardNavigationService,
  type LinkedInProfile,
  LocaleService,
  PlaybillDossierService,
  ProfileService,
  type ProfileShell,
  RoleLensService,
} from '@core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HeroComponent, splitProofMetricLabel } from './hero.component';

describe('HeroComponent', () => {
  let component: HeroComponent;
  let fixture: ComponentFixture<HeroComponent>;
  let shellSignal: WritableSignal<ProfileShell | null>;
  let profileSignal: WritableSignal<LinkedInProfile | null>;
  let requestFullProfileSpy: ReturnType<typeof vi.fn>;
  let ensureFullProfileLoadedSpy: ReturnType<typeof vi.fn>;

  const mockShell: ProfileShell = {
    firstName: 'John',
    lastName: 'Doe',
    fullName: 'John Doe',
    headline: 'Senior Full Stack Developer',
    valueProposition: null,
    locationDisplay: null,
    linkedInUrl: 'https://linkedin.com/in/johndoe',
    location: {
      city: 'Madrid',
      country: 'Spain',
      countryCode: 'ES',
    },
    featuredSkills: [],
    contactInfo: {
      email: null,
      website: null,
      github: null,
      twitter: null,
    },
    careerStartYear: null,
    architectSince: null,
    featuredProjects: [],
    featuredProjectsCount: 0,
  };

  const mockProfile: LinkedInProfile = {
    _meta: {
      source: 'test',
      syncedAt: '2026-01-01T00:00:00.000Z',
      profileId: 'john-doe',
    },
    firstName: 'John',
    lastName: 'Doe',
    fullName: 'John Doe',
    headline: 'Senior Full Stack Developer',
    email: null,
    linkedInUrl: 'https://linkedin.com/in/johndoe',
    vanityName: 'johndoe',
    profilePictureUrl: null,
    location: {
      city: 'Madrid',
      country: 'Spain',
      countryCode: 'ES',
    },
    summary: '',
    industry: null,
    contactInfo: {
      email: null,
      website: null,
      github: null,
      twitter: null,
    },
    experience: [
      {
        id: 'exp-001',
        title: 'Staff Frontend Engineer',
        company: 'Acme Corp',
        companyLogoUrl: null,
        location: 'Remote',
        employmentType: null,
        startDate: '2025-01-01',
        endDate: null,
        isCurrent: true,
        description: '',
        skills: [],
      },
      {
        id: 'exp-002',
        title: 'Frontend Architect',
        company: 'Beta Systems',
        companyLogoUrl: null,
        location: 'Madrid',
        employmentType: null,
        startDate: '2023-01-01',
        endDate: '2024-12-01',
        isCurrent: false,
        description: '',
        skills: [],
      },
      {
        id: 'exp-003',
        title: 'Lead Engineer',
        company: 'Gamma Tech',
        companyLogoUrl: null,
        location: 'Madrid',
        employmentType: null,
        startDate: '2022-01-01',
        endDate: '2022-12-01',
        isCurrent: false,
        description: '',
        skills: [],
      },
      {
        id: 'exp-004',
        title: 'Arquitecto Frontend',
        company: 'Delta Labs',
        companyLogoUrl: null,
        location: 'Alicante',
        employmentType: null,
        startDate: '2021-01-01',
        endDate: '2021-12-01',
        isCurrent: false,
        description: '',
        skills: [],
      },
      {
        id: 'exp-005',
        title: 'Senior Developer',
        company: 'Epsilon Studio',
        companyLogoUrl: null,
        location: 'Alicante',
        employmentType: null,
        startDate: '2019-01-01',
        endDate: '2020-12-01',
        isCurrent: false,
        description: '',
        skills: [],
      },
      {
        id: 'exp-006',
        title: 'Frontend Developer',
        company: 'Zeta Web',
        companyLogoUrl: null,
        location: 'Alicante',
        employmentType: null,
        startDate: '2017-01-01',
        endDate: '2018-12-01',
        isCurrent: false,
        description: '',
        skills: [],
      },
      {
        id: 'exp-007',
        title: 'Junior Developer',
        company: 'Eta Digital',
        companyLogoUrl: null,
        location: 'Alicante',
        employmentType: null,
        startDate: '2016-01-01',
        endDate: '2016-12-01',
        isCurrent: false,
        description: '',
        skills: [],
      },
    ],
    education: [],
    skills: [],
    certifications: [],
    projects: [
      {
        id: 'proj-010',
        name: 'Featured One',
        description: '',
        url: null,
        technologies: [],
        startDate: null,
        endDate: null,
        featured: true,
      },
      {
        id: 'proj-011',
        name: 'Archive Item',
        description: '',
        url: null,
        technologies: [],
        startDate: null,
        endDate: null,
        featured: false,
      },
      {
        id: 'proj-012',
        name: 'Featured Two',
        description: '',
        url: null,
        technologies: [],
        startDate: null,
        endDate: null,
        featured: true,
      },
    ],
    languages: [],
    interests: [],
    honors: [],
  };

  beforeEach(async () => {
    shellSignal = signal<ProfileShell | null>(null);
    profileSignal = signal<LinkedInProfile | null>(null);
    requestFullProfileSpy = vi.fn();
    ensureFullProfileLoadedSpy = vi.fn(async () => {
      profileSignal.set(mockProfile);
      return mockProfile;
    });

    await TestBed.configureTestingModule({
      imports: [HeroComponent],
      providers: [
        {
          provide: ProfileService,
          useValue: {
            shell: shellSignal,
            profile: profileSignal,
            requestFullProfile: requestFullProfileSpy,
            ensureFullProfileLoaded: ensureFullProfileLoadedSpy,
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(HeroComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should display profile name in uppercase', () => {
    shellSignal.set(mockShell);
    fixture.detectChanges();

    const titleLines = fixture.nativeElement.querySelectorAll('.title-line');
    expect(titleLines[0].textContent).toContain('JOHN');
    expect(titleLines[1].textContent).toContain('DOE');
  });

  it('should display headline as subtitle', () => {
    shellSignal.set(mockShell);
    fixture.detectChanges();

    const subtitle = fixture.nativeElement.querySelector('.hero-subtitle');
    expect(subtitle.textContent).toContain('Senior Full Stack Developer');
  });

  it('should display location', () => {
    shellSignal.set(mockShell);
    fixture.detectChanges();

    const location = fixture.nativeElement.querySelector('.hero-location');
    expect(location.textContent).toContain('Madrid');
    expect(location.textContent).toContain('Spain');
  });

  it('should have correct accessibility attributes', () => {
    shellSignal.set(mockShell);
    fixture.detectChanges();

    const section = fixture.nativeElement.querySelector('section');
    expect(section.getAttribute('aria-label')).toBe('Main presentation');
    expect(section.getAttribute('role')).toBeNull();

    const location = fixture.nativeElement.querySelector('.hero-location');
    expect(location.getAttribute('aria-label')).toBeNull();

    const actions = fixture.nativeElement.querySelector('.hero-actions');
    expect(actions.getAttribute('role')).toBeNull();
    expect(actions.getAttribute('aria-label')).toBeNull();
  });

  it('should render only Download CV and Explore Projects primary actions', () => {
    shellSignal.set(mockShell);
    fixture.detectChanges();

    const actions = fixture.nativeElement.querySelectorAll('.hero-actions > *');
    expect(actions.length).toBe(2);

    const cvBtn = fixture.nativeElement.querySelector('[data-testid="hero-cv-link"]');
    const projectsBtn = fixture.nativeElement.querySelector('[data-testid="hero-projects-link"]');
    expect(cvBtn).toBeTruthy();
    expect(projectsBtn).toBeTruthy();
    expect(cvBtn.tagName).toBe('BUTTON');
    expect(cvBtn.getAttribute('type')).toBe('button');
    expect(cvBtn.getAttribute('aria-haspopup')).toBe('dialog');
    expect(cvBtn.getAttribute('aria-controls')).toBeNull();
    expect(cvBtn.hasAttribute('href')).toBe(false);
    expect(cvBtn.hasAttribute('download')).toBe(false);
    expect(cvBtn.textContent).toContain('Preview & Download CV');
    expect(projectsBtn.textContent).toContain('Explore Projects');
    expect(fixture.nativeElement.querySelector('[data-testid="hero-experience-link"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="hero-contact-link"]')).toBeNull();

    const playbillService = TestBed.inject(PlaybillDossierService);
    const openSpy = vi.spyOn(playbillService, 'open');
    cvBtn.click();
    expect(openSpy).toHaveBeenCalledWith({
      tab: 'cv',
      trigger: cvBtn,
    });
    playbillService.close();
  });

  it('should align Hero CTA accessible names with visible labels without aria-label overrides', () => {
    shellSignal.set(mockShell);
    fixture.detectChanges();

    const cvBtn = fixture.nativeElement.querySelector('[data-testid="hero-cv-link"]');
    const projectsBtn = fixture.nativeElement.querySelector('[data-testid="hero-projects-link"]');

    expect(cvBtn.getAttribute('aria-label')).toBeNull();
    expect(projectsBtn.getAttribute('aria-label')).toBeNull();

    expect(cvBtn.querySelector('.sr-only')).toBeNull();
    expect(cvBtn.textContent.replace(/\s+/g, ' ').trim()).toBe('Preview & Download CV');
    expect(projectsBtn.textContent.trim()).toBe('Explore Projects');
  });

  it('should handle null profile gracefully', () => {
    shellSignal.set(null);
    fixture.detectChanges();

    const componentElement = fixture.nativeElement;
    expect(componentElement.querySelector('.hero-section')).toBeTruthy();
    expect(componentElement.querySelector('[data-testid="hero-proof-strip"]')).toBeNull();
  });

  it('should omit proof strip when experience and featured projects are empty', () => {
    shellSignal.set(mockShell);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="hero-proof-strip"]')).toBeNull();
  });

  it('should render proof strip with calculated metrics from precomputed shell scalars', () => {
    shellSignal.set({
      ...mockShell,
      careerStartYear: 2016,
      architectSince: 2022,
      featuredProjectsCount: 3,
    });
    fixture.detectChanges();

    const strip = fixture.nativeElement.querySelector('[data-testid="hero-proof-strip"]');
    expect(strip).toBeTruthy();
    expect(
      fixture.nativeElement.querySelector('[data-testid="hero-proof-experience-years"]')
        ?.textContent
    ).toContain('+');
    expect(
      fixture.nativeElement.querySelector('[data-testid="hero-proof-architect-since"]')?.textContent
    ).toContain('2022');
    expect(
      fixture.nativeElement.querySelector('[data-testid="hero-proof-featured-productions"]')
        ?.textContent
    ).toContain('3');
  });

  describe('proof metric label tail binding', () => {
    it('should split multi-word, single-word, and empty labels cleanly', () => {
      expect(splitProofMetricLabel('Years Experience')).toEqual({
        leadingText: 'Years',
        trailingWord: 'Experience',
      });
      expect(splitProofMetricLabel('Años de experiencia')).toEqual({
        leadingText: 'Años de',
        trailingWord: 'experiencia',
      });
      expect(splitProofMetricLabel('Architect')).toEqual({
        leadingText: '',
        trailingWord: 'Architect',
      });
      expect(splitProofMetricLabel('  Architect  ')).toEqual({
        leadingText: '',
        trailingWord: 'Architect',
      });
      expect(splitProofMetricLabel('')).toEqual({
        leadingText: '',
        trailingWord: '',
      });
      expect(splitProofMetricLabel('   ')).toEqual({
        leadingText: '',
        trailingWord: '',
      });
    });

    it('should wrap the final word with .hero-proof-arrow inside .hero-proof-label-tail for multi-word labels while preserving .sr-only text', () => {
      shellSignal.set({
        ...mockShell,
        careerStartYear: 2016,
        architectSince: 2022,
        featuredProjectsCount: 3,
      });
      fixture.detectChanges();

      const expBtn = fixture.nativeElement.querySelector(
        '[data-testid="hero-proof-btn-experience-years"]'
      ) as HTMLButtonElement;
      const expLabel = expBtn.querySelector('.hero-proof-label') as HTMLElement;
      const expTail = expLabel.querySelector('.hero-proof-label-tail') as HTMLElement;
      const expArrow = expTail.querySelector('.hero-proof-arrow') as HTMLElement;
      const expSr = expBtn.querySelector('.sr-only') as HTMLElement;

      expect(expTail).toBeTruthy();
      expect(expArrow).toBeTruthy();
      expect(expArrow.getAttribute('aria-hidden')).toBe('true');
      expect(expArrow.textContent).toBe('↗');
      expect(expTail.textContent).toBe('Experience↗');
      expect(expLabel.textContent).toBe('Years Experience↗');
      expect(expSr.textContent?.trim()).toBe(`— ${component.copy().hero.proofExperienceActionSr}`);
    });

    it('should omit leading space for single-word labels and handle whitespace-only labels safely', () => {
      const originalArchitect = HERO_PROOF_METRIC_LABELS.en.architectSince;
      const originalProjects = HERO_PROOF_METRIC_LABELS.en.featuredProductions;
      HERO_PROOF_METRIC_LABELS.en.architectSince = 'Architect';
      HERO_PROOF_METRIC_LABELS.en.featuredProductions = '   ';

      try {
        shellSignal.set({
          ...mockShell,
          careerStartYear: 2016,
          architectSince: 2022,
          featuredProjectsCount: 3,
        });
        fixture.detectChanges();

        const archBtn = fixture.nativeElement.querySelector(
          '[data-testid="hero-proof-btn-architect-since"]'
        ) as HTMLButtonElement;
        const archLabel = archBtn.querySelector('.hero-proof-label') as HTMLElement;
        const archTail = archLabel.querySelector('.hero-proof-label-tail') as HTMLElement;
        const archSr = archBtn.querySelector('.sr-only') as HTMLElement;
        const leadingTextNodes = Array.from(archLabel.childNodes).filter(
          (node) => node.nodeType === Node.TEXT_NODE && (node.textContent?.length ?? 0) > 0
        );

        expect(archLabel.textContent).toBe('Architect↗');
        expect(archTail.textContent).toBe('Architect↗');
        expect(leadingTextNodes).toHaveLength(0);
        expect(archSr.textContent?.trim()).toBe(
          `— ${component.copy().hero.proofArchitectActionSr}`
        );

        const projLabel = fixture.nativeElement.querySelector(
          '[data-testid="hero-proof-btn-featured-productions"] .hero-proof-label'
        ) as HTMLElement;
        const projTail = projLabel.querySelector('.hero-proof-label-tail') as HTMLElement;
        expect(projLabel.textContent).toBe('↗');
        expect(projTail.textContent).toBe('↗');
      } finally {
        HERO_PROOF_METRIC_LABELS.en.architectSince = originalArchitect;
        HERO_PROOF_METRIC_LABELS.en.featuredProductions = originalProjects;
      }
    });
  });

  it('should render hero-proof-strip items as accessible buttons and resolve targets from a loaded profile with >6 roles and shifted/multiple architect roles', async () => {
    shellSignal.set({
      ...mockShell,
      careerStartYear: 2016,
      architectSince: 2021,
      featuredProjectsCount: 2,
    });
    profileSignal.set(mockProfile);
    fixture.detectChanges();

    const { SectionHighlightService } = await import('@core/services/section-highlight.service');
    const highlightService = TestBed.inject(SectionHighlightService);
    const highlightSpy = vi
      .spyOn(highlightService, 'highlightAndNavigate')
      .mockImplementation(() => undefined);

    const expBtn = fixture.nativeElement.querySelector(
      '[data-testid="hero-proof-btn-experience-years"]'
    ) as HTMLButtonElement | null;
    const archBtn = fixture.nativeElement.querySelector(
      '[data-testid="hero-proof-btn-architect-since"]'
    ) as HTMLButtonElement | null;
    const projBtn = fixture.nativeElement.querySelector(
      '[data-testid="hero-proof-btn-featured-productions"]'
    ) as HTMLButtonElement | null;

    expect(expBtn?.tagName).toBe('BUTTON');
    expect(archBtn?.tagName).toBe('BUTTON');
    expect(projBtn?.tagName).toBe('BUTTON');

    await component.activateProofMetric('experience-years');
    expect(highlightSpy).toHaveBeenLastCalledWith({
      section: 'experience',
      itemIds: ['exp-001', 'exp-002', 'exp-003', 'exp-004', 'exp-005', 'exp-006', 'exp-007'],
      focusItemId: 'exp-001',
    });

    await component.activateProofMetric('architect-since');
    expect(highlightSpy).toHaveBeenLastCalledWith({
      section: 'experience',
      itemIds: ['exp-002', 'exp-004'],
      focusItemId: 'exp-002',
    });

    await component.activateProofMetric('featured-productions');
    expect(highlightSpy).toHaveBeenLastCalledWith({
      section: 'projects',
      itemIds: ['proj-010', 'proj-012'],
      focusItemId: 'proj-010',
    });

    expect(ensureFullProfileLoadedSpy).not.toHaveBeenCalled();
  });

  it('should load full profile on cold proof metric click when profile() is null', async () => {
    shellSignal.set({
      ...mockShell,
      careerStartYear: 2016,
      architectSince: 2021,
      featuredProjectsCount: 2,
    });
    profileSignal.set(null);
    fixture.detectChanges();

    const { SectionHighlightService } = await import('@core/services/section-highlight.service');
    const highlightService = TestBed.inject(SectionHighlightService);
    const highlightSpy = vi
      .spyOn(highlightService, 'highlightAndNavigate')
      .mockImplementation(() => undefined);

    await component.activateProofMetric('architect-since');

    expect(ensureFullProfileLoadedSpy).toHaveBeenCalledTimes(1);
    expect(highlightSpy).toHaveBeenLastCalledWith({
      section: 'experience',
      itemIds: ['exp-002', 'exp-004'],
      focusItemId: 'exp-002',
    });
  });

  it('should prefetch section and full profile on proof button hover and focus', () => {
    shellSignal.set({
      ...mockShell,
      careerStartYear: 2016,
      architectSince: 2021,
      featuredProjectsCount: 2,
    });
    fixture.detectChanges();

    const keyboardNav = TestBed.inject(KeyboardNavigationService);
    const prefetchSectionSpy = vi
      .spyOn(keyboardNav, 'requestSectionPrefetch')
      .mockImplementation(() => undefined);

    const archBtn = fixture.nativeElement.querySelector(
      '[data-testid="hero-proof-btn-architect-since"]'
    ) as HTMLButtonElement | null;
    const projBtn = fixture.nativeElement.querySelector(
      '[data-testid="hero-proof-btn-featured-productions"]'
    ) as HTMLButtonElement | null;

    archBtn?.dispatchEvent(new MouseEvent('mouseenter'));
    expect(prefetchSectionSpy).toHaveBeenCalledWith('experience');
    expect(requestFullProfileSpy).toHaveBeenCalledTimes(1);

    projBtn?.dispatchEvent(new FocusEvent('focus'));
    expect(prefetchSectionSpy).toHaveBeenCalledWith('projects');
    expect(requestFullProfileSpy).toHaveBeenCalledTimes(2);
  });

  it('should still navigate with empty itemIds when ensureFullProfileLoaded rejects', async () => {
    shellSignal.set({
      ...mockShell,
      careerStartYear: 2016,
      architectSince: 2021,
      featuredProjectsCount: 2,
    });
    profileSignal.set(null);
    ensureFullProfileLoadedSpy.mockRejectedValueOnce(new Error('Chunk load failed'));
    fixture.detectChanges();

    const { SectionHighlightService } = await import('@core/services/section-highlight.service');
    const highlightService = TestBed.inject(SectionHighlightService);
    const highlightSpy = vi
      .spyOn(highlightService, 'highlightAndNavigate')
      .mockImplementation(() => undefined);

    await component.activateProofMetric('architect-since');

    expect(ensureFullProfileLoadedSpy).toHaveBeenCalledTimes(1);
    expect(highlightSpy).toHaveBeenLastCalledWith({
      section: 'experience',
      itemIds: [],
      focusItemId: undefined,
    });
  });

  it('should render scroll indicator as an accessible button that navigates to about', () => {
    shellSignal.set(mockShell);
    fixture.detectChanges();

    const navigateSpy = vi.spyOn(component, 'navigateToSection');
    const scrollBtn = fixture.nativeElement.querySelector(
      '[data-testid="hero-scroll-button"]'
    ) as HTMLButtonElement | null;

    expect(scrollBtn).toBeTruthy();
    expect(scrollBtn?.tagName).toBe('BUTTON');
    expect(scrollBtn?.getAttribute('type')).toBe('button');
    expect(scrollBtn?.getAttribute('aria-hidden')).toBeNull();
    expect(scrollBtn?.getAttribute('aria-label')).toBeNull();
    expect(scrollBtn?.querySelector('.scroll-label')?.getAttribute('aria-hidden')).toBeNull();
    expect(scrollBtn?.textContent?.replace(/\s+/g, ' ').trim()).toContain(
      'SCROLL to About section'
    );

    scrollBtn?.click();
    expect(navigateSpy).toHaveBeenCalledWith('about');
  });

  describe('off-screen animation gating', () => {
    const originalIntersectionObserver = globalThis.IntersectionObserver;

    afterEach(() => {
      globalThis.IntersectionObserver = originalIntersectionObserver;
    });

    it('should toggle hero-offscreen class based on IntersectionObserver visibility', () => {
      const observers: Array<{ cb: IntersectionObserverCallback; targets: Element[] }> = [];
      const observeSpy = vi.fn();
      const disconnectSpy = vi.fn();

      class SpyIntersectionObserver {
        private readonly record: { cb: IntersectionObserverCallback; targets: Element[] };
        constructor(cb: IntersectionObserverCallback) {
          this.record = { cb, targets: [] };
          observers.push(this.record);
        }
        observe = (target: Element) => {
          this.record.targets.push(target);
          observeSpy(target);
        };
        unobserve = vi.fn();
        disconnect = disconnectSpy;
        takeRecords = vi.fn(() => []);
      }

      globalThis.IntersectionObserver =
        SpyIntersectionObserver as unknown as typeof IntersectionObserver;

      const localFixture = TestBed.createComponent(HeroComponent);
      localFixture.detectChanges();

      const section: HTMLElement = localFixture.nativeElement.querySelector('.hero-section');
      expect(observeSpy).toHaveBeenCalledWith(section);
      expect(section.classList.contains('hero-offscreen')).toBe(false);

      const heroObserver = observers.find((obs) => obs.targets.includes(section));
      heroObserver?.cb(
        [{ isIntersecting: false } as IntersectionObserverEntry],
        {} as IntersectionObserver
      );
      localFixture.detectChanges();
      expect(section.classList.contains('hero-offscreen')).toBe(true);

      heroObserver?.cb(
        [{ isIntersecting: true } as IntersectionObserverEntry],
        {} as IntersectionObserver
      );
      localFixture.detectChanges();
      expect(section.classList.contains('hero-offscreen')).toBe(false);

      localFixture.destroy();
      expect(disconnectSpy).toHaveBeenCalledTimes(1);
    });

    it('should fall back cleanly when IntersectionObserver is unavailable', () => {
      globalThis.IntersectionObserver = undefined as unknown as typeof IntersectionObserver;

      const localFixture = TestBed.createComponent(HeroComponent);
      expect(() => localFixture.detectChanges()).not.toThrow();

      const section: HTMLElement = localFixture.nativeElement.querySelector('.hero-section');
      expect(section.classList.contains('hero-offscreen')).toBe(false);
    });
  });

  it('should highlight only projects with featured: true and exclude false and undefined on featured-productions click', async () => {
    shellSignal.set({
      ...mockShell,
      featuredProjectsCount: 1,
    });
    profileSignal.set({
      ...mockProfile,
      projects: [
        {
          id: 'proj-true',
          name: 'Featured True',
          description: null,
          url: null,
          technologies: ['Angular'],
          startDate: '2026-01-01',
          endDate: null,
          featured: true,
        },
        {
          id: 'proj-false',
          name: 'Featured False',
          description: null,
          url: null,
          technologies: ['C++'],
          startDate: '2024-01-01',
          endDate: null,
          featured: false,
        },
        {
          id: 'proj-undef',
          name: 'Featured Undefined',
          description: null,
          url: null,
          technologies: ['TypeScript'],
          startDate: '2025-01-01',
          endDate: null,
        },
      ],
    });
    fixture.detectChanges();

    const { SectionHighlightService } = await import('@core/services/section-highlight.service');
    const highlightService = TestBed.inject(SectionHighlightService);
    const highlightSpy = vi
      .spyOn(highlightService, 'highlightAndNavigate')
      .mockImplementation(() => undefined);

    await component.activateProofMetric('featured-productions');
    expect(highlightSpy).toHaveBeenLastCalledWith({
      section: 'projects',
      itemIds: ['proj-true'],
      focusItemId: 'proj-true',
    });
  });

  describe('Screening Program role lens', () => {
    afterEach(() => {
      window.history.replaceState({}, '', window.location.pathname);
    });

    it('renders accessible role lens group, updates URL and PlaybillDossierService, and adapts value proposition', async () => {
      const roleLens = TestBed.inject(RoleLensService);
      const playbill = TestBed.inject(PlaybillDossierService);
      fixture.detectChanges();

      const group = await vi.waitFor(() => {
        fixture.detectChanges();
        const el = fixture.nativeElement.querySelector('[data-testid="hero-role-group"]');
        expect(el).toBeTruthy();
        return el as HTMLElement;
      });
      expect(group.getAttribute('role')).toBe('group');

      const aiBtn = fixture.nativeElement.querySelector(
        '[data-testid="hero-role-ai-mcp-systems"]'
      ) as HTMLButtonElement;
      expect(aiBtn.getAttribute('aria-pressed')).toBe('false');

      aiBtn.click();
      fixture.detectChanges();

      expect(aiBtn.getAttribute('aria-pressed')).toBe('true');
      expect(roleLens.roleFocus()).toBe('ai-mcp-systems');
      expect(playbill.roleFocus()).toBe('ai-mcp-systems');
      expect(new URLSearchParams(window.location.search).get('focus')).toBe('ai-mcp-systems');

      const valueProp = fixture.nativeElement.querySelector(
        '[data-testid="hero-value-proposition"]'
      ) as HTMLElement;
      expect(valueProp.textContent).toContain('AI-assisted engineering workflows');

      const status = fixture.nativeElement.querySelector(
        '[data-testid="hero-role-status"]'
      ) as HTMLElement;
      expect(status.getAttribute('aria-live')).toBe('polite');
      expect(status.textContent).toContain('AI & MCP Systems');
    });

    it('copies shareable URL preserving ?focus= and ?lang=es from Hero Copy Link button', async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText },
        configurable: true,
      });

      const localeService = TestBed.inject(LocaleService);
      localeService.locale.set('es');
      fixture.detectChanges();

      const staffBtn = await vi.waitFor(() => {
        fixture.detectChanges();
        const el = fixture.nativeElement.querySelector(
          '[data-testid="hero-role-staff-engineering"]'
        );
        expect(el).toBeTruthy();
        return el as HTMLButtonElement;
      });
      staffBtn.click();
      fixture.detectChanges();

      const copyBtn = fixture.nativeElement.querySelector(
        '[data-testid="hero-role-copy-link"]'
      ) as HTMLButtonElement;
      copyBtn.click();
      await Promise.resolve();
      fixture.detectChanges();

      expect(writeText).toHaveBeenCalledTimes(1);
      const copied = new URL(writeText.mock.calls[0][0] as string);
      expect(copied.searchParams.get('focus')).toBe('staff-engineering');
      expect(copied.searchParams.get('lang')).toBe('es');
      expect(copyBtn.classList.contains('is-copied')).toBe(true);
    });
  });
});
