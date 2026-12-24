import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { type LinkedInProfile, ProfileService } from '@core';
import { beforeEach, describe, expect, it } from 'vitest';
import { ContactComponent } from './contact.component';

describe('ContactComponent', () => {
  let component: ContactComponent;
  let fixture: ComponentFixture<ContactComponent>;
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
      imports: [ContactComponent],
      providers: [
        {
          provide: ProfileService,
          useValue: {
            profile: signal<LinkedInProfile | null>(null),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ContactComponent);
    component = fixture.componentInstance;
    profileService = TestBed.inject(ProfileService);
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should display email contact link when email is available', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const emailLink = fixture.nativeElement.querySelector('a[href^="mailto:"]');
    expect(emailLink).toBeTruthy();
    expect(emailLink.getAttribute('href')).toBe('mailto:john.doe@example.com');
  });

  it('should not display email link when email is not available', () => {
    const profileNoEmail = {
      ...mockProfile,
      contactInfo: { ...mockProfile.contactInfo, email: null },
    };
    profileService.profile.set(profileNoEmail);
    fixture.detectChanges();

    const emailLink = fixture.nativeElement.querySelector('a[href^="mailto:"]');
    expect(emailLink).toBeNull();
  });

  it('should display LinkedIn link when URL is available', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const linkedInLink = fixture.nativeElement.querySelector(
      'a[href="https://linkedin.com/in/johndoe"]'
    );
    expect(linkedInLink).toBeTruthy();
    expect(linkedInLink.getAttribute('target')).toBe('_blank');
  });

  it('should display GitHub link when available', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const githubLink = fixture.nativeElement.querySelector('a[href="https://github.com/johndoe"]');
    expect(githubLink).toBeTruthy();
    expect(githubLink.textContent).toContain('GitHub');
  });

  it('should have correct section id for navigation', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const section = fixture.nativeElement.querySelector('section');
    expect(section.getAttribute('id')).toBe('contact');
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

  it('should render semantic footer element without nested contentinfo role', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const footer = fixture.nativeElement.querySelector('footer');
    expect(footer).toBeTruthy();
    expect(footer.getAttribute('role')).toBeNull();
  });

  it('should use native ul and li elements for contact methods', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const contactList = fixture.nativeElement.querySelector('ul.contact-methods');
    expect(contactList).toBeTruthy();

    const contactItems = fixture.nativeElement.querySelectorAll('li.contact-method-item');
    expect(contactItems.length).toBeGreaterThan(0);
  });

  it('should have proper data-testid attributes on contact elements', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const contactSection = fixture.nativeElement.querySelector('[data-testid="contact-section"]');
    expect(contactSection).toBeTruthy();

    const footer = fixture.nativeElement.querySelector('[data-testid="footer"]');
    expect(footer).toBeTruthy();

    const footerEnd = fixture.nativeElement.querySelector('[data-testid="footer-end"]');
    expect(footerEnd).toBeTruthy();
    expect(footerEnd.textContent).toContain('THE END');
  });

  it('should render copy email button when email is available', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const copyBtn = fixture.nativeElement.querySelector('[data-testid="contact-copy-email"]');
    expect(copyBtn).toBeTruthy();
    expect(copyBtn.getAttribute('aria-label')).toBe('Copy email address');
  });

  it('should align LinkedIn and GitHub link accessible names with visible labels and decorative SVGs', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const linkedInLink = fixture.nativeElement.querySelector('[data-testid="contact-linkedin"]');
    const githubLink = fixture.nativeElement.querySelector('[data-testid="contact-github"]');

    expect(linkedInLink.getAttribute('aria-label')).toBeNull();
    expect(linkedInLink.textContent.trim()).toBe('LinkedIn profile');
    expect(linkedInLink.querySelector('.sr-only')?.textContent).toBe(' profile');
    expect(linkedInLink.querySelector('.contact-icon svg[aria-hidden="true"]')).toBeTruthy();

    expect(githubLink.getAttribute('aria-label')).toBeNull();
    expect(githubLink.textContent.trim()).toBe('GitHub profile');
    expect(githubLink.querySelector('.sr-only')?.textContent).toBe(' profile');
    expect(githubLink.querySelector('.contact-icon svg[aria-hidden="true"]')).toBeTruthy();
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
