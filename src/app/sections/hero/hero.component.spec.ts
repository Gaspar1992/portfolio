import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { KeyboardNavigationService, type LinkedInProfile, ProfileService } from '@core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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
  });

  it('should render primary and tertiary action controls including View Projects', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const cvLink = fixture.nativeElement.querySelector('[data-testid="hero-cv-link"]');
    const projectsButton = fixture.nativeElement.querySelector(
      '[data-testid="hero-projects-link"]'
    );
    const experienceButton = fixture.nativeElement.querySelector(
      '[data-testid="hero-experience-link"]'
    );
    const contactButton = fixture.nativeElement.querySelector('[data-testid="hero-contact-link"]');

    expect(cvLink?.textContent).toContain('Get The Reel (CV)');
    expect(projectsButton?.textContent).toContain('View Projects');
    expect(experienceButton?.textContent).toContain('View Experience');
    expect(contactButton?.textContent).toContain('Get In Touch');
  });

  it('should navigate to projects section when View Projects is clicked', () => {
    const keyboardNav = TestBed.inject(KeyboardNavigationService);
    const navigateSpy = vi.spyOn(keyboardNav, 'navigateToSection');
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const projectsButton = fixture.nativeElement.querySelector(
      '[data-testid="hero-projects-link"]'
    ) as HTMLButtonElement;
    projectsButton.click();

    const projectsIndex = keyboardNav.getAllSections().findIndex((s) => s.id === 'projects');
    expect(navigateSpy).toHaveBeenCalledWith(projectsIndex);
  });

  it('should display value proposition and normalized locationDisplay when provided', () => {
    profileService.profile.set({
      ...mockProfile,
      headline: 'Front End Architect · Angular & AI Systems',
      valueProposition:
        'Designing scalable Angular platforms, Nx monorepos, and AI-assisted engineering workflows.',
      locationDisplay: 'Alicante, Spain · Remote',
    });
    fixture.detectChanges();

    const headline = fixture.nativeElement.querySelector('[data-testid="hero-headline"]');
    const valueProp = fixture.nativeElement.querySelector('[data-testid="hero-value-proposition"]');
    const location = fixture.nativeElement.querySelector('[data-testid="hero-location"]');

    expect(headline.textContent).toContain('Front End Architect · Angular & AI Systems');
    expect(valueProp.textContent).toContain('Designing scalable Angular platforms');
    expect(location.textContent).toContain('Alicante, Spain · Remote');
  });

  it('should handle null profile gracefully', () => {
    profileService.profile.set(null);
    fixture.detectChanges();

    const componentElement = fixture.nativeElement;
    expect(componentElement.querySelector('.hero-section')).toBeTruthy();
  });
});
