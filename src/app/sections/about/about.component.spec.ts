import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  KeyboardNavigationService,
  type LinkedInProfile,
  LocaleService,
  ProfileService,
} from '@core';
import { SectionHighlightService } from '@core/services/section-highlight.service';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AboutComponent } from './about.component';

describe('AboutComponent', () => {
  let component: AboutComponent;
  let fixture: ComponentFixture<AboutComponent>;
  let profileService: ProfileService;

  const mockProfile: LinkedInProfile = {
    _meta: {
      source: 'linkedin',
      syncedAt: '2024-01-15T10:00:00Z',
      profileId: 'test-id',
    },
    firstName: 'John',
    lastName: 'Doe',
    fullName: 'John Doe',
    headline: 'Senior Developer',
    email: 'john@example.com',
    linkedInUrl: 'https://linkedin.com/in/johndoe',
    vanityName: 'johndoe',
    profilePictureUrl: 'https://example.com/photo.jpg',
    location: {
      city: 'Madrid',
      country: 'Spain',
      countryCode: 'ES',
    },
    summary:
      'First paragraph of summary.\n\nSecond paragraph with more details.\n\nThird paragraph.',
    industry: 'Technology',
    experience: [],
    education: [],
    skills: [
      { name: 'Angular', expert: true },
      { name: 'TypeScript', expert: true },
      { name: 'Node.js', expert: true },
      { name: 'React', expert: true },
      { name: 'Python', expert: true },
      { name: 'AWS', expert: false },
      { name: 'Docker', expert: false },
    ],
    certifications: [],
    projects: [],
    languages: [],
    contactInfo: {
      email: 'john@example.com',
      website: null,
      github: null,
      twitter: null,
    },
    interests: [],
    honors: [],
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AboutComponent],
      providers: [
        {
          provide: ProfileService,
          useValue: {
            profile: signal<LinkedInProfile | null>(null),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AboutComponent);
    component = fixture.componentInstance;
    profileService = TestBed.inject(ProfileService);
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should get initials from full name', () => {
    expect(component.getInitials('John Doe')).toBe('JD');
    expect(component.getInitials('John Michael Doe')).toBe('JMD');
    expect(component.getInitials('')).toBe('');
    expect(component.getInitials(undefined)).toBe('');
  });

  it('should extract first paragraph from summary', () => {
    profileService.profile.set(mockProfile);
    expect(component.getFirstParagraph()).toBe('First paragraph of summary.');
  });

  it('should extract remaining paragraphs from summary', () => {
    profileService.profile.set(mockProfile);
    const paragraphs = component.getSummaryParagraphs();
    expect(paragraphs.length).toBe(2);
    expect(paragraphs[0]).toBe('Second paragraph with more details.');
    expect(paragraphs[1]).toBe('Third paragraph.');
  });

  it('should get top 6 skills', () => {
    profileService.profile.set(mockProfile);
    const topSkills = component.getTopSkills();
    expect(topSkills.length).toBe(6);
    expect(topSkills[0].name).toBe('Angular');
    expect(topSkills[5].name).toBe('AWS');
  });

  it('should display profile image when available', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const img = fixture.nativeElement.querySelector('.portrait-image');
    expect(img).toBeTruthy();
    expect(img.getAttribute('src')).toBe('https://example.com/photo.jpg');
    expect(img.getAttribute('alt')).toContain('John Doe');
  });

  it('should display placeholder when no profile image', () => {
    const profileWithoutImage = { ...mockProfile, profilePictureUrl: null };
    profileService.profile.set(profileWithoutImage);
    fixture.detectChanges();

    const placeholder = fixture.nativeElement.querySelector('.portrait-placeholder');
    expect(placeholder).toBeTruthy();
    expect(placeholder.textContent).toContain('JD');
  });

  it('should have correct section id for navigation', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const section = fixture.nativeElement.querySelector('section');
    expect(section.getAttribute('id')).toBe('about');
  });

  it('should render single-paragraph summary without quote-deco', () => {
    const singleParaProfile = { ...mockProfile, summary: 'Single concise bio paragraph.' };
    profileService.profile.set(singleParaProfile);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.quote-deco')).toBeNull();
    const summary = fixture.nativeElement.querySelector('.about-summary');
    expect(summary).toBeTruthy();
    expect(summary.textContent).toContain('Single concise bio paragraph.');
  });

  it('should separate .corner-deco and .card-deco into nested shell and card elements', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const shell = fixture.nativeElement.querySelector('.about-shell');
    const card = shell?.querySelector(':scope > .about-card');
    expect(shell).toBeTruthy();
    expect(card).toBeTruthy();
    expect(shell.classList.contains('corner-deco')).toBe(true);
    expect(shell.classList.contains('card-deco')).toBe(false);
    expect(card.classList.contains('card-deco')).toBe(true);
    expect(card.classList.contains('corner-deco')).toBe(false);
  });

  it('should render top skills as accessible native buttons and trigger skill navigation on click', () => {
    const highlightService = TestBed.inject(SectionHighlightService);
    const selectSpy = vi
      .spyOn(highlightService, 'selectSkillAndNavigate')
      .mockImplementation(() => {});

    profileService.profile.set({
      ...mockProfile,
      featuredSkills: [
        'Architectural Design',
        'Angular',
        'TypeScript',
        'Nx monorepo',
        'Design Patterns',
        'AI',
      ],
    });
    fixture.detectChanges();

    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('[data-testid="about-skill-tag"]')
    ) as HTMLButtonElement[];

    expect(buttons.length).toBe(6);
    for (const btn of buttons) {
      expect(btn.tagName).toBe('BUTTON');
      expect(btn.getAttribute('type')).toBe('button');
      expect(btn.getAttribute('aria-label')).toContain('Technical Repertoire');
    }

    const aiButton = buttons.find((btn) => btn.textContent?.includes('AI'));
    expect(aiButton).toBeTruthy();
    aiButton?.click();

    expect(selectSpy).toHaveBeenCalledWith('AI');
  });

  it('should keep section-async-state mounted and hand off focus to about-title on retry', async () => {
    const profileSig = signal<LinkedInProfile | null>(null);
    const isLoadingSig = signal(false);
    const errorSig = signal<Error | null>(new Error('Chunk load failed'));
    const localeSwitchErrorSig = signal<Error | null>(null);
    const retryLoad = vi.fn(async () => {
      errorSig.set(null);
      isLoadingSig.set(true);
      return null;
    });

    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [AboutComponent],
      providers: [
        {
          provide: ProfileService,
          useValue: {
            profile: profileSig,
            isLoading: isLoadingSig,
            error: errorSig,
            localeSwitchError: localeSwitchErrorSig,
            requestFullProfile: vi.fn(),
            retryLoad,
          },
        },
      ],
    }).compileComponents();

    const retryFixture = TestBed.createComponent(AboutComponent);
    document.body.appendChild(retryFixture.nativeElement);
    try {
      retryFixture.detectChanges();

      const statusRegion = retryFixture.nativeElement.querySelector(
        '[data-testid="section-status-region"]'
      ) as HTMLElement | null;
      const heading = retryFixture.nativeElement.querySelector(
        '#about-title'
      ) as HTMLElement | null;
      const retryBtn = retryFixture.nativeElement.querySelector(
        '[data-testid="section-retry-btn"]'
      ) as HTMLButtonElement | null;

      expect(statusRegion).toBeTruthy();
      expect(statusRegion?.getAttribute('role')).toBe('status');
      expect(statusRegion?.hasAttribute('aria-busy')).toBe(false);
      expect(retryBtn).toBeTruthy();

      retryBtn?.focus();
      retryBtn?.click();
      retryFixture.detectChanges();

      expect(retryLoad).toHaveBeenCalledTimes(1);
      expect(document.activeElement).toBe(heading);
      expect(heading?.getAttribute('tabindex')).toBe('-1');
      expect(statusRegion?.textContent?.trim()).toContain('Loading');
      expect(
        retryFixture.nativeElement.querySelector('[data-testid="section-retry-btn"]')
      ).toBeNull();

      isLoadingSig.set(false);
      profileSig.set(mockProfile);
      retryFixture.detectChanges();

      expect(
        retryFixture.nativeElement.querySelector('[data-testid="section-status-region"]')
      ).toBe(statusRegion);
      expect(statusRegion?.textContent?.trim()).toBe('');
    } finally {
      retryFixture.nativeElement.remove();
      retryFixture.destroy();
    }
  });

  it('should render quote-deco, three manifesto pillars, and collaboration model when aboutManifesto is present', () => {
    const keyboardNav = TestBed.inject(KeyboardNavigationService);
    const navSpy = vi.spyOn(keyboardNav, 'navigateToSectionById').mockReturnValue(true);

    profileService.profile.set({
      ...mockProfile,
      summary:
        'Architecture is how teams keep moving fast when complexity compounds.\n\nSecond concise narrative paragraph.',
      aboutManifesto: {
        pillars: [
          {
            title: 'Modular Boundaries',
            summary: 'Strict Nx library contracts and decoupled domain layers.',
            targetSection: 'projects',
            ctaLabel: 'Explore Projects',
          },
          {
            title: 'Deterministic Quality',
            summary: 'Automated WCAG AA, lint, and browser verification gates.',
            targetSection: 'experience',
            ctaLabel: 'View Experience',
          },
          {
            title: 'AI-Assisted Craft',
            summary: 'Versioned skills, scoped MCP tools, and review subagents.',
            targetSection: 'projects',
          },
        ],
        collaboration: {
          heading: 'Collaboration Model',
          modes: [
            'Staff & Architect Advisory',
            'Remote CET / Async-First',
            'Team Mentoring & Reviews',
          ],
          ctaLabel: 'Start a Conversation',
          targetSection: 'contact',
        },
      },
    });
    fixture.detectChanges();

    const quote = fixture.nativeElement.querySelector('.quote-deco') as HTMLElement | null;
    expect(quote).toBeTruthy();
    expect(quote?.textContent?.trim()).toBe(
      'Architecture is how teams keep moving fast when complexity compounds.'
    );

    const pillars = Array.from(
      fixture.nativeElement.querySelectorAll('[data-testid="about-manifesto-pillar"]')
    ) as HTMLElement[];
    expect(pillars).toHaveLength(3);
    expect(pillars[0].textContent).toContain('I ·');
    expect(pillars[0].textContent).toContain('Modular Boundaries');
    expect(pillars[1].textContent).toContain('II ·');
    expect(pillars[1].textContent).toContain('Deterministic Quality');
    expect(pillars[2].textContent).toContain('III ·');
    expect(pillars[2].textContent).toContain('AI-Assisted Craft');

    const pillarLinks = Array.from(
      fixture.nativeElement.querySelectorAll('[data-testid="about-manifesto-link"]')
    ) as HTMLAnchorElement[];
    expect(pillarLinks).toHaveLength(3);
    expect(pillarLinks[0].getAttribute('href')).toBe('#projects');
    expect(pillarLinks[1].getAttribute('href')).toBe('#experience');
    expect(pillarLinks[2].getAttribute('href')).toBe('#projects');
    expect(pillarLinks[2].textContent).toContain('Explore Projects');

    pillarLinks[0].click();
    pillarLinks[1].click();
    expect(navSpy).toHaveBeenNthCalledWith(1, 'projects');
    expect(navSpy).toHaveBeenNthCalledWith(2, 'experience');

    const collaboration = fixture.nativeElement.querySelector(
      '[data-testid="about-collaboration"]'
    ) as HTMLElement | null;
    expect(collaboration).toBeTruthy();
    expect(collaboration?.textContent).toContain('Collaboration Model');
    expect(collaboration?.textContent).toContain('Staff & Architect Advisory');

    const cta = fixture.nativeElement.querySelector(
      '[data-testid="about-collaboration-cta"]'
    ) as HTMLAnchorElement | null;
    expect(cta).toBeTruthy();
    expect(cta?.getAttribute('href')).toBe('#contact');
    cta?.click();
    expect(navSpy).toHaveBeenNthCalledWith(3, 'contact');
  });

  it('should omit manifesto and collaboration blocks when aboutManifesto is absent', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="about-manifesto"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="about-collaboration"]')).toBeNull();
  });

  it('should use localized Spanish aria labels and fallback copy when locale is es', async () => {
    const localeService = TestBed.inject(LocaleService);
    localeService.setLocale('es');
    await localeService.loadCopy();

    profileService.profile.set({
      ...mockProfile,
      aboutManifesto: {
        pillars: [
          {
            title: 'Fronteras Modulares',
            summary: 'Contratos estrictos entre librerías Nx.',
            targetSection: 'projects',
          },
        ],
        collaboration: {
          heading: 'Modelo de Colaboración',
          modes: ['Remoto CET'],
          ctaLabel: 'Iniciar Conversación',
          targetSection: 'contact',
        },
      },
    });
    fixture.detectChanges();

    const manifesto = fixture.nativeElement.querySelector(
      '[data-testid="about-manifesto"]'
    ) as HTMLElement | null;
    const collaboration = fixture.nativeElement.querySelector(
      '[data-testid="about-collaboration"]'
    ) as HTMLElement | null;
    const link = fixture.nativeElement.querySelector(
      '[data-testid="about-manifesto-link"]'
    ) as HTMLAnchorElement | null;

    expect(manifesto?.getAttribute('aria-label')).toBe('Pilares del manifiesto arquitectónico');
    expect(collaboration?.getAttribute('aria-label')).toBe('Modelo de colaboración');
    expect(link?.textContent).toContain('Explorar Proyectos');

    localeService.setLocale('en');
  });

  it('should render pillar sub-path hrefs and forward normalized targetSubPath to keyboardNav', () => {
    const keyboardNav = TestBed.inject(KeyboardNavigationService);
    const navSpy = vi.spyOn(keyboardNav, 'navigateToSectionById').mockReturnValue(true);

    profileService.profile.set({
      ...mockProfile,
      aboutManifesto: {
        pillars: [
          {
            title: 'AI-Assisted Craft',
            summary: 'Versioned skills, scoped MCP tools, and review subagents.',
            targetSection: 'projects',
            targetSubPath: 'ai-systems-mcps',
            ctaLabel: 'See AI Workflows',
          },
          {
            title: 'Normalized Sub-Path',
            summary: 'Handles surrounding whitespace and leading slashes cleanly.',
            targetSection: 'projects',
            targetSubPath: '  ///ai-systems-mcps  ',
            ctaLabel: 'See Normalized Workflows',
          },
          {
            title: 'Slash-Only Fallback',
            summary: 'Falls back to bare section hash when sub-path normalizes to empty.',
            targetSection: 'projects',
            targetSubPath: '  ///  ',
            ctaLabel: 'Explore Projects',
          },
        ],
        collaboration: {
          heading: 'Collaboration Model',
          modes: ['Remote CET'],
          ctaLabel: 'Start a Conversation',
          targetSection: 'contact',
        },
      },
    });
    fixture.detectChanges();

    const pillarLinks = Array.from(
      fixture.nativeElement.querySelectorAll('[data-testid="about-manifesto-link"]')
    ) as HTMLAnchorElement[];
    expect(pillarLinks).toHaveLength(3);
    expect(pillarLinks[0].getAttribute('href')).toBe('#projects/ai-systems-mcps');
    expect(pillarLinks[1].getAttribute('href')).toBe('#projects/ai-systems-mcps');
    expect(pillarLinks[2].getAttribute('href')).toBe('#projects');

    pillarLinks[0].click();
    pillarLinks[1].click();
    pillarLinks[2].click();

    expect(navSpy).toHaveBeenNthCalledWith(
      1,
      'projects',
      'smooth',
      undefined,
      'push',
      'ai-systems-mcps'
    );
    expect(navSpy).toHaveBeenNthCalledWith(
      2,
      'projects',
      'smooth',
      undefined,
      'push',
      'ai-systems-mcps'
    );
    expect(navSpy).toHaveBeenNthCalledWith(3, 'projects');
  });
});
