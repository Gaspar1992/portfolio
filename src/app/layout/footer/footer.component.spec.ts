import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { KeyboardNavigationService, type LinkedInProfile, ProfileService } from '@core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FooterComponent } from './footer.component';

describe('FooterComponent', () => {
  let component: FooterComponent;
  let fixture: ComponentFixture<FooterComponent>;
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
    profilePictureUrl: null,
    location: {
      city: 'Madrid',
      country: 'Spain',
      countryCode: 'ES',
    },
    summary: 'Developer',
    industry: 'Technology',
    experience: [],
    education: [],
    skills: [],
    certifications: [],
    projects: [],
    languages: [],
    contactInfo: {
      email: 'john.doe@example.com',
      website: 'https://johndoe.com',
      github: 'https://github.com/johndoe',
      twitter: 'https://twitter.com/johndoe',
    },
    interests: [],
    honors: [],
  };

  const mockKeyboardNav = {
    navigateToSection: vi.fn(),
  };

  beforeEach(async () => {
    mockKeyboardNav.navigateToSection.mockClear();
    await TestBed.configureTestingModule({
      imports: [FooterComponent],
      providers: [
        {
          provide: ProfileService,
          useValue: {
            profile: signal<LinkedInProfile | null>(null),
          },
        },
        {
          provide: KeyboardNavigationService,
          useValue: mockKeyboardNav,
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(FooterComponent);
    component = fixture.componentInstance;
    profileService = TestBed.inject(ProfileService);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should display footer with full name in uppercase', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const footerName = fixture.nativeElement.querySelector('.footer-name');
    expect(footerName.textContent).toContain('JOHN DOE');
  });

  it('should display location in footer', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const footerYear = fixture.nativeElement.querySelector('.footer-year');
    expect(footerYear.textContent).toContain('Madrid');
    expect(footerYear.textContent).toContain('Spain');
  });

  it('should display THE END in footer', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const footerFilm = fixture.nativeElement.querySelector('.footer-film');
    expect(footerFilm.textContent).toContain('THE END');
  });

  it('should render semantic footer element without redundant role attribute', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const footer = fixture.nativeElement.querySelector('footer');
    expect(footer).toBeTruthy();
    expect(footer.getAttribute('role')).toBeNull();
  });

  it('should not apply prohibited aria-label attributes to generic footer elements', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const footerYear = fixture.nativeElement.querySelector('.footer-year');
    const footerFilm = fixture.nativeElement.querySelector('.footer-film');
    expect(footerYear.getAttribute('aria-label')).toBeNull();
    expect(footerFilm.getAttribute('aria-label')).toBeNull();
  });

  it('should have proper data-testid attributes on footer elements', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const footer = fixture.nativeElement.querySelector('[data-testid="footer"]');
    expect(footer).toBeTruthy();

    const footerEnd = fixture.nativeElement.querySelector('[data-testid="footer-end"]');
    expect(footerEnd).toBeTruthy();
    expect(footerEnd.textContent).toContain('THE END');
  });

  it('should compute earliest career start year from experience', () => {
    profileService.profile.set({
      ...mockProfile,
      experience: [
        {
          id: 'exp1',
          title: 'Senior Dev',
          company: 'Co A',
          companyLogoUrl: null,
          location: null,
          employmentType: 'Full-time',
          startDate: '2021-01-01',
          endDate: null,
          isCurrent: true,
          description: null,
          skills: [],
        },
        {
          id: 'exp2',
          title: 'Junior Dev',
          company: 'Co B',
          companyLogoUrl: null,
          location: null,
          employmentType: 'Full-time',
          startDate: '2018-06-01',
          endDate: '2020-12-31',
          isCurrent: false,
          description: null,
          skills: [],
        },
      ],
    });
    fixture.detectChanges();

    const footerYear = fixture.nativeElement.querySelector('.footer-year');
    expect(footerYear.textContent).toContain('Est. 2018');
  });

  it('should expose Download CV, LinkedIn, Copy Recruiter Brief, and Rewind Reel actions', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="footer-cv-link"]')?.getAttribute('href')).toBe(
      'cv-gaspar-rodriguez.pdf'
    );
    expect(host.querySelector('[data-testid="footer-linkedin-link"]')?.getAttribute('href')).toBe(
      'https://linkedin.com/in/johndoe'
    );

    const copyBtn = host.querySelector<HTMLButtonElement>('[data-testid="footer-copy-brief"]');
    const statusRegion = host.querySelector<HTMLElement>('[data-testid="footer-brief-status"]');
    expect(copyBtn).toBeTruthy();
    expect(statusRegion?.getAttribute('aria-live')).toBe('polite');

    await component.copyRecruiterBrief();
    fixture.detectChanges();

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(copyBtn?.textContent?.trim()).toBe('Brief Copied');
    expect(statusRegion?.textContent?.trim()).toBe('Recruiter brief copied to clipboard');

    const backToTopBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="footer-back-to-top"]'
    );
    backToTopBtn?.click();
    expect(mockKeyboardNav.navigateToSection).toHaveBeenCalledWith(0);
  });
});
