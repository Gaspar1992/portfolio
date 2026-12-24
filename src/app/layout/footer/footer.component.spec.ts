import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { type LinkedInProfile, ProfileService } from '@core';
import { beforeEach, describe, expect, it } from 'vitest';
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

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [FooterComponent],
      providers: [
        {
          provide: ProfileService,
          useValue: {
            profile: signal<LinkedInProfile | null>(null),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(FooterComponent);
    component = fixture.componentInstance;
    profileService = TestBed.inject(ProfileService);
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

  it('should ignore null or invalid experience startDates when computing careerStartYear', () => {
    const profileWithMixedDates: LinkedInProfile = {
      ...mockProfile,
      experience: [
        {
          id: 'e1',
          title: 'Current Role',
          company: 'Co A',
          companyLogoUrl: null,
          location: null,
          employmentType: null,
          startDate: null,
          endDate: null,
          isCurrent: true,
          description: null,
          skills: [],
        },
        {
          id: 'e2',
          title: 'Malformed Role',
          company: 'Co B',
          companyLogoUrl: null,
          location: null,
          employmentType: null,
          startDate: 'not-a-date',
          endDate: null,
          isCurrent: false,
          description: null,
          skills: [],
        },
        {
          id: 'e3',
          title: 'Valid Role',
          company: 'Co C',
          companyLogoUrl: null,
          location: null,
          employmentType: null,
          startDate: '2018-01-01',
          endDate: '2020-01-01',
          isCurrent: false,
          description: null,
          skills: [],
        },
      ],
    };

    profileService.profile.set(profileWithMixedDates);
    fixture.detectChanges();

    expect(component.careerStartYear()).toBe('2018');
    const footerYear = fixture.nativeElement.querySelector('.footer-year');
    expect(footerYear.textContent).toContain('Est. 2018');
    expect(footerYear.textContent).not.toContain('1970');
  });

  it('should fall back to 2017 when all experience startDates are null or invalid', () => {
    const profileWithAllInvalidDates: LinkedInProfile = {
      ...mockProfile,
      experience: [
        {
          id: 'e1',
          title: 'Null Role',
          company: 'Co A',
          companyLogoUrl: null,
          location: null,
          employmentType: null,
          startDate: null,
          endDate: null,
          isCurrent: false,
          description: null,
          skills: [],
        },
        {
          id: 'e2',
          title: 'Bad Role',
          company: 'Co B',
          companyLogoUrl: null,
          location: null,
          employmentType: null,
          startDate: 'invalid',
          endDate: null,
          isCurrent: false,
          description: null,
          skills: [],
        },
      ],
    };

    profileService.profile.set(profileWithAllInvalidDates);
    fixture.detectChanges();

    expect(component.careerStartYear()).toBe('2017');
    const footerYear = fixture.nativeElement.querySelector('.footer-year');
    expect(footerYear.textContent).toContain('Est. 2017');
    expect(footerYear.textContent).not.toContain('1970');
    expect(footerYear.textContent).not.toContain('Infinity');
  });
});
