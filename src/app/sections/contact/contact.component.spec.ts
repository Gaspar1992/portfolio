import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { type LinkedInProfile, ProfileService } from '@core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

  it('should not render a footer element inside contact section', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const footer = fixture.nativeElement.querySelector('footer');
    expect(footer).toBeNull();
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
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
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
  });

  it('should align LinkedIn and GitHub link accessible names with visible labels and decorative SVGs', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const linkedInLink = fixture.nativeElement.querySelector('[data-testid="contact-linkedin"]');
    const githubLink = fixture.nativeElement.querySelector('[data-testid="contact-github"]');

    expect(linkedInLink.getAttribute('aria-label')).toBeNull();
    expect(linkedInLink.textContent).toContain('LinkedIn');
    expect(linkedInLink.textContent).toContain('linkedin.com/in/johndoe');
    expect(linkedInLink.querySelector('.contact-icon svg[aria-hidden="true"]')).toBeTruthy();

    expect(githubLink.getAttribute('aria-label')).toBeNull();
    expect(githubLink.textContent).toContain('GitHub');
    expect(githubLink.textContent).toContain('github.com/johndoe');
    expect(githubLink.querySelector('.contact-icon svg[aria-hidden="true"]')).toBeTruthy();
  });

  it('should render a persistent visually hidden polite live region when email is available', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const statusRegion = fixture.nativeElement.querySelector('[data-testid="contact-copy-status"]');
    expect(statusRegion).toBeTruthy();
    expect(statusRegion.classList.contains('sr-only')).toBe(true);
    expect(statusRegion.getAttribute('role')).toBe('status');
    expect(statusRegion.getAttribute('aria-live')).toBe('polite');
    expect(statusRegion.getAttribute('aria-atomic')).toBe('true');
    expect(statusRegion.textContent?.trim()).toBe('');
  });

  it('should not render the copy status live region when email is not available', () => {
    const profileNoEmail = {
      ...mockProfile,
      contactInfo: { ...mockProfile.contactInfo, email: null },
    };
    profileService.profile.set(profileNoEmail);
    fixture.detectChanges();

    const statusRegion = fixture.nativeElement.querySelector('[data-testid="contact-copy-status"]');
    expect(statusRegion).toBeNull();
  });

  it('should announce copy success in live region and clear after 2000ms', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const copyBtn = fixture.nativeElement.querySelector(
      '[data-testid="contact-copy-email"]'
    ) as HTMLButtonElement;
    const statusRegion = fixture.nativeElement.querySelector(
      '[data-testid="contact-copy-status"]'
    ) as HTMLElement;

    await component.copyEmail('john.doe@example.com');
    fixture.detectChanges();

    expect(writeText).toHaveBeenCalledWith('john.doe@example.com');
    expect(component.copied()).toBe(true);
    expect(copyBtn.getAttribute('aria-label')).toBe('Copy email address');
    expect(copyBtn.getAttribute('title')).toBe('Copied!');
    expect(statusRegion.textContent).toBe('Email address copied to clipboard');

    vi.advanceTimersByTime(1999);
    fixture.detectChanges();
    expect(component.copied()).toBe(true);
    expect(statusRegion.textContent).toBe('Email address copied to clipboard');

    vi.advanceTimersByTime(1);
    fixture.detectChanges();
    expect(component.copied()).toBe(false);
    expect(copyBtn.getAttribute('title')).toBe('Copy email to clipboard');
    expect(statusRegion.textContent).toBe('');
  });

  it('should announce copy failure when clipboard writeText rejects', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockRejectedValue(new Error('Permission denied'));
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const statusRegion = fixture.nativeElement.querySelector(
      '[data-testid="contact-copy-status"]'
    ) as HTMLElement;

    await component.copyEmail('john.doe@example.com');
    fixture.detectChanges();

    expect(component.copied()).toBe(false);
    expect(statusRegion.textContent).toBe('Unable to copy email address');

    vi.advanceTimersByTime(2000);
    fixture.detectChanges();
    expect(statusRegion.textContent).toBe('');
  });

  it('should announce copy failure when navigator.clipboard is unavailable', async () => {
    vi.useFakeTimers();
    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      configurable: true,
    });

    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const statusRegion = fixture.nativeElement.querySelector(
      '[data-testid="contact-copy-status"]'
    ) as HTMLElement;

    await component.copyEmail('john.doe@example.com');
    fixture.detectChanges();

    expect(component.copied()).toBe(false);
    expect(statusRegion.textContent).toBe('Unable to copy email address');

    vi.advanceTimersByTime(2000);
    fixture.detectChanges();
    expect(statusRegion.textContent).toBe('');
  });

  it('should cancel prior timeout and re-announce on rapid repeat clicks', async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const statusRegion = fixture.nativeElement.querySelector(
      '[data-testid="contact-copy-status"]'
    ) as HTMLElement;

    await component.copyEmail('john.doe@example.com');
    fixture.detectChanges();
    expect(statusRegion.textContent).toBe('Email address copied to clipboard');

    vi.advanceTimersByTime(1000);

    await component.copyEmail('john.doe@example.com');
    fixture.detectChanges();
    expect(statusRegion.textContent).toBe('');

    vi.advanceTimersByTime(0);
    fixture.detectChanges();
    expect(statusRegion.textContent).toBe('Email address copied to clipboard');

    vi.advanceTimersByTime(1500);
    fixture.detectChanges();
    expect(component.copied()).toBe(true);
    expect(statusRegion.textContent).toBe('Email address copied to clipboard');

    vi.advanceTimersByTime(500);
    fixture.detectChanges();
    expect(component.copied()).toBe(false);
    expect(statusRegion.textContent).toBe('');
  });

  it('should clear pending timers when component is destroyed', async () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    await component.copyEmail('john.doe@example.com');
    expect(component.copied()).toBe(true);
    expect(component.copyStatusMessage()).toBe('Email address copied to clipboard');

    fixture.destroy();

    expect(clearTimeoutSpy).toHaveBeenCalled();

    vi.advanceTimersByTime(2000);
    expect(component.copied()).toBe(true);
    expect(component.copyStatusMessage()).toBe('Email address copied to clipboard');
  });
});
