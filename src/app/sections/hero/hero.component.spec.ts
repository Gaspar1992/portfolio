import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { type LinkedInProfile, ProfileService } from '@core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HeroComponent } from './hero.component';

describe('HeroComponent', () => {
  let component: HeroComponent;
  let fixture: ComponentFixture<HeroComponent>;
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
    headline: 'Senior Full Stack Developer',
    email: 'john@example.com',
    linkedInUrl: 'https://linkedin.com/in/johndoe',
    vanityName: 'johndoe',
    profilePictureUrl: null,
    location: {
      city: 'Madrid',
      country: 'Spain',
      countryCode: 'ES',
    },
    summary: 'Experienced developer',
    industry: 'Technology',
    experience: [],
    education: [],
    skills: [],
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
      imports: [HeroComponent],
      providers: [
        {
          provide: ProfileService,
          useValue: {
            profile: signal<LinkedInProfile | null>(null),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(HeroComponent);
    component = fixture.componentInstance;
    profileService = TestBed.inject(ProfileService);
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should display profile name in uppercase', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const titleLines = fixture.nativeElement.querySelectorAll('.title-line');
    expect(titleLines[0].textContent).toContain('JOHN');
    expect(titleLines[1].textContent).toContain('DOE');
  });

  it('should display headline as subtitle', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const subtitle = fixture.nativeElement.querySelector('.hero-subtitle');
    expect(subtitle.textContent).toContain('Senior Full Stack Developer');
  });

  it('should display location', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const location = fixture.nativeElement.querySelector('.hero-location');
    expect(location.textContent).toContain('Madrid');
    expect(location.textContent).toContain('Spain');
  });

  it('should have correct accessibility attributes', () => {
    profileService.profile.set(mockProfile);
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
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const actions = fixture.nativeElement.querySelectorAll('.hero-actions > *');
    expect(actions.length).toBe(2);

    const cvLink = fixture.nativeElement.querySelector('[data-testid="hero-cv-link"]');
    const projectsBtn = fixture.nativeElement.querySelector('[data-testid="hero-projects-link"]');
    expect(cvLink).toBeTruthy();
    expect(projectsBtn).toBeTruthy();
    expect(cvLink.textContent).toContain('Download CV');
    expect(projectsBtn.textContent).toContain('Explore Projects');
    expect(fixture.nativeElement.querySelector('[data-testid="hero-experience-link"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="hero-contact-link"]')).toBeNull();
  });

  it('should align Hero CTA accessible names with visible labels without aria-label overrides', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const cvLink = fixture.nativeElement.querySelector('[data-testid="hero-cv-link"]');
    const projectsBtn = fixture.nativeElement.querySelector('[data-testid="hero-projects-link"]');

    expect(cvLink.getAttribute('aria-label')).toBeNull();
    expect(projectsBtn.getAttribute('aria-label')).toBeNull();

    expect(cvLink.querySelector('.sr-only')?.textContent?.trim()).toBe('(PDF)');
    expect(cvLink.textContent.replace(/\s+/g, ' ').trim()).toBe('Download CV (PDF)');
    expect(projectsBtn.textContent.trim()).toBe('Explore Projects');
  });

  it('should handle null profile gracefully', () => {
    profileService.profile.set(null);
    fixture.detectChanges();

    const componentElement = fixture.nativeElement;
    expect(componentElement.querySelector('.hero-section')).toBeTruthy();
    expect(componentElement.querySelector('[data-testid="hero-proof-strip"]')).toBeNull();
  });

  it('should omit proof strip when experience and featured projects are empty', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="hero-proof-strip"]')).toBeNull();
  });

  it('should render proof strip with calculated metrics from merged profile', () => {
    profileService.profile.set({
      ...mockProfile,
      experience: [
        {
          id: 'exp-1',
          title: 'Front End Architect',
          company: 'knowmad mood',
          companyLogoUrl: null,
          location: null,
          employmentType: 'Full-time',
          startDate: '2022-07-01',
          endDate: null,
          isCurrent: true,
          description: null,
          skills: [],
        },
        {
          id: 'exp-2',
          title: 'Web Developer',
          company: 'Grupo Enfoca',
          companyLogoUrl: null,
          location: null,
          employmentType: 'Internship',
          startDate: '2016-08-01',
          endDate: '2017-06-01',
          isCurrent: false,
          description: null,
          skills: [],
        },
      ],
      projects: [
        {
          id: 'p1',
          name: 'Angular-helpers',
          description: null,
          technologies: [],
          startDate: '2026-01-01',
          endDate: null,
          url: null,
          featured: true,
        },
        {
          id: 'p2',
          name: 'Angular & Nx Platform',
          description: null,
          technologies: [],
          startDate: '2025-01-01',
          endDate: null,
          url: null,
          featured: true,
        },
        {
          id: 'p3',
          name: 'AI Systems & MCPs',
          description: null,
          technologies: [],
          startDate: '2025-01-01',
          endDate: null,
          url: null,
          featured: true,
        },
      ],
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

  it('should render scroll indicator as an accessible button that navigates to about', () => {
    profileService.profile.set(mockProfile);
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
});
