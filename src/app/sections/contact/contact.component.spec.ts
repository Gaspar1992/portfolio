import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { type LinkedInProfile, ProfileService } from '@core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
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
    languages: [
      { language: 'Spanish', proficiency: 'Native or bilingual proficiency' },
      { language: 'Catalan', proficiency: 'Limited working proficiency' },
      { language: 'English', proficiency: 'Limited working proficiency' },
    ],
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
    expect(copyBtn.textContent.trim()).toBe('Copy');
  });

  it('should display visible email, readable LinkedIn and GitHub paths', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const emailValue = fixture.nativeElement.querySelector('[data-testid="contact-email-value"]');
    const linkedInValue = fixture.nativeElement.querySelector(
      '[data-testid="contact-linkedin-value"]'
    );
    const githubValue = fixture.nativeElement.querySelector('[data-testid="contact-github-value"]');

    expect(emailValue.textContent.trim()).toBe('john.doe@example.com');
    expect(linkedInValue.textContent.trim()).toBe('linkedin.com/in/johndoe');
    expect(githubValue.textContent.trim()).toBe('github.com/johndoe');
  });

  it('should render Download CV (PDF) link pointing to cv-gaspar-rodriguez.pdf', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const cvLink = fixture.nativeElement.querySelector('[data-testid="contact-cv-download"]');
    expect(cvLink).toBeTruthy();
    expect(cvLink.getAttribute('href')).toBe('cv-gaspar-rodriguez.pdf');
    expect(cvLink.hasAttribute('download')).toBe(true);
    expect(cvLink.textContent).toContain('Download CV (PDF)');
  });

  it('should render availability line and languages from profile', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const availability = fixture.nativeElement.querySelector(
      '[data-testid="contact-availability"]'
    );
    const languages = fixture.nativeElement.querySelector('[data-testid="contact-languages"]');

    expect(availability.textContent).toContain('Alicante, Spain · CET · Remote / Hybrid');
    expect(languages.textContent).toContain('Spanish (Native)');
    expect(languages.textContent).toContain('Catalan');
    expect(languages.textContent).toContain('English');
  });

  it('should update copy button state and aria-live status when copying email', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    await component.copyEmail('john.doe@example.com');
    fixture.detectChanges();

    expect(writeText).toHaveBeenCalledWith('john.doe@example.com');
    const copyBtn = fixture.nativeElement.querySelector('[data-testid="contact-copy-email"]');
    const copyStatus = fixture.nativeElement.querySelector('[data-testid="contact-copy-status"]');
    expect(copyBtn.textContent.trim()).toBe('Copied');
    expect(copyStatus.getAttribute('aria-live')).toBe('polite');
    expect(copyStatus.textContent).toContain('copied');
  });
});
