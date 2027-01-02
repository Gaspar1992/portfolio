import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  type LinkedInProfile,
  LOCALE_STORAGE_KEY,
  LocaleService,
  PlaybillDossierService,
  ProfileService,
} from '@core';
import { ContactContextService } from '@core/services/contact-context.service';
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

  it('should display email contact link with prefilled subject and body when email is available', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const emailLink = fixture.nativeElement.querySelector('[data-testid="contact-email"]');
    expect(emailLink).toBeTruthy();
    const href = emailLink.getAttribute('href') as string;
    expect(href).toMatch(/^mailto:john\.doe@example\.com\?subject=.+&body=.+/);
    expect(decodeURIComponent(href)).toContain('Architecture Advisory Inquiry');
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
    if (typeof globalThis.localStorage?.removeItem === 'function') {
      localStorage.removeItem(LOCALE_STORAGE_KEY);
    }
    window.history.replaceState({}, '', window.location.pathname);
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('should render copy email button when email is available', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const copyBtn = fixture.nativeElement.querySelector('[data-testid="contact-copy-email"]');
    expect(copyBtn).toBeTruthy();
    expect(copyBtn.getAttribute('aria-label')).toBe('Copy email address');
  });

  it('should display concise direct-contact fallback notice inside meta strip when email is null and hide it when email is present', () => {
    const profileNoEmail = {
      ...mockProfile,
      contactInfo: { ...mockProfile.contactInfo, email: null },
    };
    profileService.profile.set(profileNoEmail);
    fixture.detectChanges();

    const fallback = fixture.nativeElement.querySelector(
      '.contact-meta-strip [data-testid="contact-email-fallback"]'
    );
    expect(fallback).toBeTruthy();
    expect(fallback.textContent.trim()).toBe('Direct email is shared upon request.');
    expect(fixture.nativeElement.querySelector('.contact-email-fallback-box')).toBeNull();

    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="contact-email-fallback"]')
    ).toBeNull();
  });

  it('should not expose an unused careerStartYear signal on ContactComponent', () => {
    expect('careerStartYear' in component).toBe(false);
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

  it('should display CET in locationDisplay and full proficiency levels for all languages', () => {
    profileService.profile.set({
      ...mockProfile,
      locationDisplay: 'Alicante, Spain · CET · Remote',
      languages: [
        { language: 'Spanish', proficiency: 'Native or bilingual proficiency' },
        { language: 'Catalan', proficiency: 'Limited working proficiency' },
        { language: 'English', proficiency: 'Limited working proficiency' },
      ],
    });
    fixture.detectChanges();

    const availability = fixture.nativeElement.querySelector(
      '[data-testid="contact-availability"]'
    );
    const languages = fixture.nativeElement.querySelector('[data-testid="contact-languages"]');

    expect(availability.textContent.trim()).toBe('Alicante, Spain · CET · Remote');
    expect(languages.textContent.trim()).toBe(
      'Languages: Spanish (Native or bilingual proficiency) · Catalan (Limited working proficiency) · English (Limited working proficiency)'
    );
  });

  it('should consolidate lower controls into Recruiter Playbill and GitHub without duplicate LinkedIn or Download CV when email is null', () => {
    const profileNoEmail = {
      ...mockProfile,
      contactInfo: { ...mockProfile.contactInfo, email: null },
    };
    profileService.profile.set(profileNoEmail);
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="contact-playbill-btn"]')
    ).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[data-testid="contact-github"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[data-testid="contact-linkedin"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="contact-cv-download"]')).toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="contact-copy-recruiter-brief"]')
    ).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="contact-recruiter-bar"]')).toBeNull();
  });

  it('should render direct LinkedIn action alongside Copy Architecture Brief, hide fallback note when inquiryContext is active, and copy unified brief', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const contactContextService = TestBed.inject(ContactContextService);
    const profileNoEmail: LinkedInProfile = {
      ...mockProfile,
      contactInfo: { ...mockProfile.contactInfo, email: null },
      projects: [
        {
          id: 'proj-004',
          slug: 'angular-helpers',
          name: 'Angular-helpers',
          category: 'Open Source',
          description: 'Typed utilities',
          url: null,
          technologies: ['Angular'],
          startDate: '2026-03-22',
          endDate: null,
          layers: [
            {
              id: 'ah-layer-2',
              order: 2,
              code: 'L2',
              title: 'Web Worker Sandbox',
              subtitle: 'Isolated regex evaluation',
              decisionId: 'ah-adr-02',
            },
          ],
          decisions: [
            {
              id: 'ah-adr-02',
              layerId: 'ah-layer-2',
              code: 'ADR-02',
              title: 'Web Worker ReDoS Sandbox',
              context: 'Untrusted regexes can block the main thread.',
              decision:
                'Dispatch untrusted regex evaluations to a dedicated Web Worker with a strict timeout watchdog.',
              tradeoff: 'Requires structured-cloneable payloads.',
              alternatives: ['Main thread execution'],
              evidence: 'Benchmarks',
            },
          ],
        },
      ],
    };
    profileService.profile.set(profileNoEmail);
    contactContextService.setContext({
      projectId: 'proj-004',
      layerId: 'ah-layer-2',
      adrId: 'ah-adr-02',
    });
    fixture.detectChanges();

    const directAction = fixture.nativeElement.querySelector(
      '[data-testid="contact-inquiry-direct-action"]'
    ) as HTMLAnchorElement;
    const copyInquiryBtn = fixture.nativeElement.querySelector(
      '[data-testid="contact-copy-brief"]'
    ) as HTMLButtonElement;
    const fallbackNote = fixture.nativeElement.querySelector(
      '[data-testid="contact-email-fallback"]'
    );
    const playbillBtn = fixture.nativeElement.querySelector('[data-testid="contact-playbill-btn"]');
    const statusRegion = fixture.nativeElement.querySelector(
      '[data-testid="contact-brief-copy-status"]'
    ) as HTMLElement;

    expect(directAction).toBeTruthy();
    expect(directAction.getAttribute('href')).toBe('https://linkedin.com/in/johndoe');
    expect(directAction.getAttribute('target')).toBe('_blank');
    expect(directAction.getAttribute('rel')).toBe('noopener noreferrer');
    expect(directAction.textContent?.trim()).toBe('Copy Message & Open LinkedIn');
    expect(copyInquiryBtn).toBeTruthy();
    expect(fallbackNote).toBeNull();
    expect(playbillBtn).toBeTruthy();

    await component.copyInquiryBrief();
    fixture.detectChanges();

    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedText = writeText.mock.calls[0][0] as string;
    expect(copiedText).toContain('John Doe');
    expect(copiedText).toContain('Angular-helpers');
    expect(copiedText).toContain('ADR-02');
    expect(statusRegion.textContent?.trim()).toBe('Architecture brief copied to clipboard');

    // Clear Context hides inquiry banner, keeps Recruiter Playbill visible, keeps Reset hidden, and announces status
    component.clearInquiryContext();
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="contact-inquiry-context"]')
    ).toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="contact-playbill-btn"]')
    ).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[data-testid="contact-reset-draft"]')).toBeNull();
    expect(statusRegion.textContent?.trim()).toBe('Architecture inquiry context cleared');
  });

  it('should keep Recruiter Playbill, Email, LinkedIn, and GitHub accessible when email is configured', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const playbillBtn = fixture.nativeElement.querySelector(
      '[data-testid="contact-playbill-btn"]'
    ) as HTMLButtonElement | null;
    expect(playbillBtn).toBeTruthy();
    expect(playbillBtn?.closest('app-playbill-trigger-button')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[data-testid="contact-email"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[data-testid="contact-linkedin"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[data-testid="contact-github"]')).toBeTruthy();

    const playbillService = TestBed.inject(PlaybillDossierService);
    const openSpy = vi.spyOn(playbillService, 'open');
    playbillBtn?.click();
    expect(openSpy).toHaveBeenCalledWith({
      tab: 'brief',
      trigger: playbillBtn,
    });
    playbillService.close();
  });

  it('should fall back focus to primaryContactAction Playbill trigger when contact heading is disconnected', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const heading = fixture.nativeElement.querySelector('#contact-title') as HTMLElement | null;
    const playbillBtn = fixture.nativeElement.querySelector(
      '[data-testid="contact-playbill-btn"]'
    ) as HTMLButtonElement | null;
    expect(heading).toBeTruthy();
    expect(playbillBtn).toBeTruthy();

    heading?.remove();
    const focusSpy = vi.spyOn(playbillBtn as HTMLButtonElement, 'focus');

    component.clearInquiryContext();
    fixture.detectChanges();

    expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
  });

  it('should render mailto direct action in inquiry banner when email is defined and localize Spanish status', async () => {
    const contactContextService = TestBed.inject(ContactContextService);
    const localeService = TestBed.inject(LocaleService);
    localeService.setLocale('es');
    await localeService.loadCopy();

    const profileWithProject: LinkedInProfile = {
      ...mockProfile,
      projects: [
        {
          id: 'proj-004',
          slug: 'angular-helpers',
          name: 'Angular-helpers',
          description: 'Utilidades tipadas',
          url: null,
          technologies: ['Angular'],
          startDate: '2026-03-22',
          endDate: null,
          decisions: [
            {
              id: 'ah-adr-02',
              layerId: 'ah-layer-2',
              code: 'ADR-02',
              title: 'Web Worker ReDoS Sandbox',
              context: 'Contexto',
              decision: 'Worker sandbox protects the main thread.',
              tradeoff: 'Payloads clonables.',
              alternatives: ['Hilo principal'],
              evidence: 'Benchmarks',
            },
          ],
        },
      ],
    };

    profileService.profile.set(profileWithProject);
    contactContextService.setContext({
      projectId: 'proj-004',
      adrId: 'ah-adr-02',
    });
    fixture.detectChanges();

    const directAction = fixture.nativeElement.querySelector(
      '[data-testid="contact-inquiry-direct-action"]'
    ) as HTMLAnchorElement;
    expect(directAction).toBeTruthy();
    const mailtoHref = directAction.getAttribute('href') as string;
    expect(mailtoHref).toMatch(/^mailto:john\.doe@example\.com\?subject=.+&body=.+/);
    expect(decodeURIComponent(mailtoHref)).toContain('Angular-helpers');
    expect(decodeURIComponent(mailtoHref)).toContain('ADR-02');
    expect(directAction.textContent?.trim()).toBe('Enviar correo');

    component.clearInquiryContext();
    fixture.detectChanges();

    const statusRegion = fixture.nativeElement.querySelector(
      '[data-testid="contact-brief-copy-status"]'
    ) as HTMLElement;
    expect(statusRegion.textContent?.trim()).toBe('Contexto de consulta de arquitectura limpiado');

    localeService.setLocale('en');
  });

  it('should update contact inquiry topic and brief reactively when switching from English to Spanish', () => {
    const contactContextService = TestBed.inject(ContactContextService);
    const localeService = TestBed.inject(LocaleService);

    const enProfileWithProject: LinkedInProfile = {
      ...mockProfile,
      projects: [
        {
          id: 'proj-004',
          name: 'Angular-helpers',
          description: 'Typed utilities',
          url: null,
          technologies: ['Angular'],
          startDate: '2026-03-22',
          endDate: null,
          layers: [
            {
              id: 'ah-layer-1',
              order: 1,
              code: 'L1',
              title: 'Worker Sandbox',
              subtitle: 'Isolated',
              decisionId: 'ah-adr-01',
            },
          ],
          decisions: [
            {
              id: 'ah-adr-01',
              layerId: 'ah-layer-1',
              code: 'ADR-01',
              title: 'Worker isolation',
              context: 'Context',
              decision: 'Use dedicated workers.',
              tradeoff: 'Cloneable payloads only.',
              alternatives: ['Main thread'],
              evidence: 'Benchmarks',
            },
          ],
        },
      ],
    };

    const esProfileWithProject: LinkedInProfile = {
      ...mockProfile,
      projects: [
        {
          ...enProfileWithProject.projects[0],
          layers: [
            {
              id: 'ah-layer-1',
              order: 1,
              code: 'L1',
              title: 'Sandbox de Workers',
              subtitle: 'Aislado',
              decisionId: 'ah-adr-01',
            },
          ],
          decisions: [
            {
              id: 'ah-adr-01',
              layerId: 'ah-layer-1',
              code: 'ADR-01',
              title: 'Aislamiento en workers',
              context: 'Contexto',
              decision: 'Usar workers dedicados.',
              tradeoff: 'Solo payloads clonables.',
              alternatives: ['Hilo principal'],
              evidence: 'Benchmarks',
            },
          ],
        },
      ],
    };

    profileService.profile.set(enProfileWithProject);
    contactContextService.setContext({
      projectId: 'proj-004',
      layerId: 'ah-layer-1',
      adrId: 'ah-adr-01',
    });
    fixture.detectChanges();

    const topicEl = () =>
      fixture.nativeElement.querySelector('[data-testid="contact-inquiry-topic"]') as HTMLElement;
    const briefEl = () =>
      fixture.nativeElement.querySelector('[data-testid="contact-inquiry-brief"]') as HTMLElement;

    expect(topicEl().textContent).toContain('ADR-01: Worker isolation');
    expect(briefEl().textContent).toContain('Tradeoff: Cloneable payloads only.');

    localeService.locale.set('es');
    profileService.profile.set(esProfileWithProject);
    fixture.detectChanges();

    expect(topicEl().textContent).toContain('ADR-01: Aislamiento en workers');
    expect(briefEl().textContent).toContain('Compromiso: Solo payloads clonables.');
  });

  it('should move focus to #contact-title instead of document.body and announce cleared status when clicking Clear Context', () => {
    const contactContextService = TestBed.inject(ContactContextService);
    const profileWithProject: LinkedInProfile = {
      ...mockProfile,
      projects: [
        {
          id: 'proj-004',
          slug: 'angular-helpers',
          name: 'Angular-helpers',
          description: 'Typed utilities',
          url: null,
          technologies: ['Angular'],
          startDate: '2026-03-22',
          endDate: null,
        },
      ],
    };

    profileService.profile.set(profileWithProject);
    contactContextService.setContext({ projectId: 'proj-004' });
    fixture.detectChanges();

    const clearBtn = fixture.nativeElement.querySelector(
      '[data-testid="contact-clear-context"]'
    ) as HTMLButtonElement;
    const contactTitle = fixture.nativeElement.querySelector('#contact-title') as HTMLElement;
    const statusRegion = fixture.nativeElement.querySelector(
      '[data-testid="contact-brief-copy-status"]'
    ) as HTMLElement;

    expect(clearBtn).toBeTruthy();
    expect(contactTitle).toBeTruthy();

    clearBtn.focus();
    expect(document.activeElement).toBe(clearBtn);

    clearBtn.click();
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="contact-inquiry-context"]')
    ).toBeNull();
    expect(document.activeElement).toBe(contactTitle);
    expect(document.activeElement).not.toBe(document.body);
    expect(statusRegion.textContent?.trim()).toBe('Architecture inquiry context cleared');
  });

  it('should fall back to focusing the first interactive control inside #contact if #contact-title is missing', () => {
    const contactContextService = TestBed.inject(ContactContextService);
    const profileWithProject: LinkedInProfile = {
      ...mockProfile,
      projects: [
        {
          id: 'proj-004',
          slug: 'angular-helpers',
          name: 'Angular-helpers',
          description: 'Typed utilities',
          url: null,
          technologies: ['Angular'],
          startDate: '2026-03-22',
          endDate: null,
        },
      ],
    };

    profileService.profile.set(profileWithProject);
    contactContextService.setContext({ projectId: 'proj-004' });
    fixture.detectChanges();

    const contactTitle = fixture.nativeElement.querySelector('#contact-title') as HTMLElement;
    contactTitle.remove();

    const clearBtn = fixture.nativeElement.querySelector(
      '[data-testid="contact-clear-context"]'
    ) as HTMLButtonElement;
    clearBtn.focus();
    clearBtn.click();
    fixture.detectChanges();

    const contactSection = fixture.nativeElement.querySelector('#contact') as HTMLElement;
    expect(document.activeElement).not.toBe(document.body);
    expect(contactSection.contains(document.activeElement)).toBe(true);
  });

  it('should render LinkedIn primary action, GitHub, Recruiter Playbill, and accurate location from shell() while profile() is null', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const mockShell = {
      firstName: 'Gaspar',
      lastName: 'Rodríguez Valero',
      fullName: 'Gaspar Rodríguez Valero',
      headline: 'Front End Architect',
      valueProposition: 'Frontend Architecture at Scale',
      locationDisplay: 'Madrid, Spain · Remote (EU)',
      location: { city: 'Madrid', country: 'Spain', countryCode: 'ES' },
      linkedInUrl: 'https://www.linkedin.com/in/grodriguez1992/',
      featuredSkills: ['Angular', 'TypeScript'],
      contactInfo: {
        email: null,
        website: null,
        github: 'https://github.com/Gaspar1992',
        twitter: null,
      },
      careerStartYear: 2016,
      architectSince: 2022,
      featuredProjects: ['Angular-helpers', 'Angular & Nx Platform', 'AI Systems & MCPs'],
      featuredProjectsCount: 3,
    };

    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [ContactComponent],
      providers: [
        {
          provide: ProfileService,
          useValue: {
            profile: signal<LinkedInProfile | null>(null),
            shell: signal(mockShell),
            localeSwitchError: signal<Error | null>(null),
            requestFullProfile: vi.fn(),
          },
        },
      ],
    }).compileComponents();

    const shellFixture = TestBed.createComponent(ContactComponent);
    shellFixture.detectChanges();

    const primaryAction = shellFixture.nativeElement.querySelector(
      '[data-testid="contact-draft-primary-action"]'
    ) as HTMLAnchorElement | null;
    const duplicateLinkedIn = shellFixture.nativeElement.querySelector(
      '[data-testid="contact-linkedin"]'
    );
    const githubLink = shellFixture.nativeElement.querySelector(
      '[data-testid="contact-github"]'
    ) as HTMLAnchorElement | null;
    const playbillBtn = shellFixture.nativeElement.querySelector(
      '[data-testid="contact-playbill-btn"]'
    ) as HTMLButtonElement | null;
    const availability = shellFixture.nativeElement.querySelector(
      '[data-testid="contact-availability"]'
    ) as HTMLElement | null;

    expect(primaryAction?.getAttribute('href')).toBe('https://www.linkedin.com/in/grodriguez1992/');
    expect(duplicateLinkedIn).toBeNull();
    expect(githubLink?.getAttribute('href')).toBe('https://github.com/Gaspar1992');
    expect(playbillBtn).toBeTruthy();
    expect(availability?.textContent?.trim()).toBe('Madrid, Spain · Remote (EU)');

    await shellFixture.componentInstance.copyActiveDraft();
    shellFixture.detectChanges();

    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0][0]).toContain('Architecture Advisory Inquiry');
    expect(shellFixture.componentInstance.draftCopied()).toBe(true);
  });

  it('should guard Reset when default topic is untouched, reveal Reset on non-default topic, and restore default in EN and ES', async () => {
    const localeService = TestBed.inject(LocaleService);
    const profileNoEmail = {
      ...mockProfile,
      contactInfo: { ...mockProfile.contactInfo, email: null },
    };
    profileService.profile.set(profileNoEmail);
    fixture.detectChanges();

    const advisoryChip = fixture.nativeElement.querySelector(
      '[data-testid="contact-topic-advisory"]'
    ) as HTMLButtonElement;
    const roleChip = fixture.nativeElement.querySelector(
      '[data-testid="contact-topic-role"]'
    ) as HTMLButtonElement;
    const aiChip = fixture.nativeElement.querySelector(
      '[data-testid="contact-topic-ai"]'
    ) as HTMLButtonElement;
    const subjectEl = () =>
      fixture.nativeElement.querySelector(
        '[data-testid="contact-draft-subject"]'
      ) as HTMLInputElement;
    const bodyEl = () =>
      fixture.nativeElement.querySelector(
        '[data-testid="contact-draft-body"]'
      ) as HTMLTextAreaElement;
    const resetBtn = () =>
      fixture.nativeElement.querySelector(
        '[data-testid="contact-reset-draft"]'
      ) as HTMLButtonElement | null;
    const statusRegion = () =>
      fixture.nativeElement.querySelector(
        '[data-testid="contact-brief-copy-status"]'
      ) as HTMLElement;

    expect(advisoryChip.tagName).toBe('BUTTON');
    expect(advisoryChip.getAttribute('aria-pressed')).toBe('true');
    expect(roleChip.getAttribute('aria-pressed')).toBe('false');
    expect(aiChip.getAttribute('aria-pressed')).toBe('false');
    expect(subjectEl().value).toContain('Architecture Advisory Inquiry');
    expect(component.canResetDraft()).toBe(false);
    expect(resetBtn()).toBeNull();

    // Direct call in default state is a no-op
    component.resetDraft();
    fixture.detectChanges();
    expect(statusRegion().textContent?.trim()).toBe('');

    roleChip.click();
    fixture.detectChanges();
    expect(advisoryChip.getAttribute('aria-pressed')).toBe('false');
    expect(roleChip.getAttribute('aria-pressed')).toBe('true');
    expect(subjectEl().value).toContain('Staff / Principal Role Inquiry');
    expect(bodyEl().value).toContain('Staff or Principal Frontend Engineering');
    expect(component.canResetDraft()).toBe(true);
    expect(resetBtn()).toBeTruthy();

    aiChip.click();
    fixture.detectChanges();
    expect(aiChip.getAttribute('aria-pressed')).toBe('true');
    expect(subjectEl().value).toContain('AI & MCP Systems Inquiry');
    expect(resetBtn()).toBeTruthy();

    localeService.setLocale('es');
    await localeService.loadCopy();
    fixture.detectChanges();
    expect(aiChip.textContent?.trim()).toBe('Sistemas de IA y MCP');
    expect(subjectEl().value).toContain('Consulta sobre sistemas de IA y MCP');
    expect(resetBtn()).toBeTruthy();

    resetBtn()?.click();
    fixture.detectChanges();
    expect(advisoryChip.getAttribute('aria-pressed')).toBe('true');
    expect(subjectEl().value).toContain('Consulta sobre consultoría de arquitectura');
    expect(statusRegion().textContent?.trim()).toBe(
      'Borrador reiniciado a Consultoría de Arquitectura'
    );
    expect(component.canResetDraft()).toBe(false);
    expect(resetBtn()).toBeNull();

    localeService.setLocale('en');
  });

  it('should copy active draft and announce status for Copy Draft and Copy Message & Open LinkedIn including clipboard failure fallback', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const profileNoEmail = {
      ...mockProfile,
      contactInfo: { ...mockProfile.contactInfo, email: null },
    };
    profileService.profile.set(profileNoEmail);
    fixture.detectChanges();

    const primaryAction = fixture.nativeElement.querySelector(
      '[data-testid="contact-draft-primary-action"]'
    ) as HTMLAnchorElement;
    const copyDraftBtn = fixture.nativeElement.querySelector(
      '[data-testid="contact-copy-draft"]'
    ) as HTMLButtonElement;
    const statusRegion = fixture.nativeElement.querySelector(
      '[data-testid="contact-brief-copy-status"]'
    ) as HTMLElement;

    expect(primaryAction.getAttribute('href')).toBe('https://linkedin.com/in/johndoe');
    expect(primaryAction.getAttribute('target')).toBe('_blank');
    expect(primaryAction.getAttribute('rel')).toBe('noopener noreferrer');
    expect(primaryAction.textContent?.trim()).toBe('Copy Message & Open LinkedIn');

    await component.copyActiveDraft();
    fixture.detectChanges();
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0][0]).toContain('Architecture Advisory Inquiry');
    expect(copyDraftBtn.textContent?.trim()).toBe('Draft Copied');
    expect(statusRegion.textContent?.trim()).toBe('Correspondence draft copied to clipboard');

    await component.copyDraftForLinkedIn();
    fixture.detectChanges();
    expect(writeText).toHaveBeenCalledTimes(2);
    expect(statusRegion.textContent?.trim()).toBe('Message copied to clipboard. Opening LinkedIn.');

    // Clipboard failure fallback still announces helpful message while keeping LinkedIn link usable
    writeText.mockRejectedValueOnce(new Error('Clipboard denied'));
    await component.copyDraftForLinkedIn();
    fixture.detectChanges();
    expect(statusRegion.textContent?.trim()).toContain('Unable to copy automatically');
    expect(primaryAction.getAttribute('href')).toBe('https://linkedin.com/in/johndoe');
  });

  it('should render shareable copy-link button in inquiry banner with lang and params preserved', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const profileWithProject: LinkedInProfile = {
      ...mockProfile,
      projects: [
        {
          id: 'proj-006',
          slug: 'ai-systems-mcps',
          name: 'AI Systems & MCPs',
          category: 'AI',
          description: 'Agentic workflows',
          url: null,
          technologies: ['TypeScript'],
          startDate: '2026-01-01',
          endDate: null,
          defaultLayerId: 'ai-layer-2',
          layers: [
            {
              id: 'ai-layer-2',
              order: 2,
              code: '02',
              title: 'Orchestration',
              subtitle: 'Routing',
              decisionId: 'ai-adr-02',
            },
          ],
          decisions: [
            {
              id: 'ai-adr-02',
              layerId: 'ai-layer-2',
              code: 'ADR-02',
              title: 'MCP Routing',
              context: 'Context',
              decision: 'Route via MCP.',
              tradeoff: 'Schema overhead.',
              alternatives: [],
              evidence: 'Benchmarks',
            },
          ],
        },
      ],
    };

    const localeService = TestBed.inject(LocaleService);
    const contactContextService = TestBed.inject(ContactContextService);
    localeService.locale.set('es');
    profileService.profile.set(profileWithProject);
    contactContextService.setContext({
      projectId: 'proj-006',
      layerId: 'ai-layer-2',
      adrId: 'ai-adr-02',
    });
    fixture.detectChanges();

    const copyBtn = fixture.nativeElement.querySelector(
      '[data-testid="contact-inquiry-copy-link"]'
    ) as HTMLButtonElement | null;
    expect(copyBtn).toBeTruthy();

    copyBtn?.click();
    await Promise.resolve();
    fixture.detectChanges();

    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedUrl = new URL(writeText.mock.calls[0][0] as string);
    expect(copiedUrl.searchParams.get('lang')).toBe('es');
    expect(copiedUrl.hash).toBe('#contact?project=ai-systems-mcps&layer=ai-layer-2&adr=ADR-02');
  });

  it('should render draft primary action from shell() LinkedIn or email with aria-label while profile() is null', async () => {
    const baseShell = {
      firstName: 'Gaspar',
      lastName: 'Rodríguez Valero',
      fullName: 'Gaspar Rodríguez Valero',
      headline: 'Front End Architect',
      valueProposition: 'Frontend Architecture at Scale',
      locationDisplay: 'Madrid, Spain · Remote (EU)',
      location: { city: 'Madrid', country: 'Spain', countryCode: 'ES' },
      linkedInUrl: 'https://www.linkedin.com/in/grodriguez1992/',
      featuredSkills: ['Angular', 'TypeScript'],
      contactInfo: {
        email: null as string | null,
        website: null,
        github: 'https://github.com/Gaspar1992',
        twitter: null,
      },
      careerStartYear: 2016,
      architectSince: 2022,
      featuredProjectsCount: 3,
    };

    const shellSignal = signal(baseShell);
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [ContactComponent],
      providers: [
        {
          provide: ProfileService,
          useValue: {
            profile: signal<LinkedInProfile | null>(null),
            shell: shellSignal,
            localeSwitchError: signal<Error | null>(null),
            requestFullProfile: vi.fn(),
          },
        },
      ],
    }).compileComponents();

    const shellFixture = TestBed.createComponent(ContactComponent);
    shellFixture.detectChanges();

    // Shell-only LinkedIn CTA renders while profile() is null
    const linkedInCta = shellFixture.nativeElement.querySelector(
      '[data-testid="contact-draft-primary-action"]'
    ) as HTMLAnchorElement | null;
    expect(linkedInCta).toBeTruthy();
    expect(linkedInCta?.getAttribute('href')).toBe('https://www.linkedin.com/in/grodriguez1992/');
    expect(linkedInCta?.textContent?.trim()).toBe('Copy Message & Open LinkedIn');

    // Shell-only email CTA renders with mailto href and accessible aria-label while profile() is null
    shellSignal.set({
      ...baseShell,
      contactInfo: { ...baseShell.contactInfo, email: 'shell@example.com' },
    });
    shellFixture.detectChanges();

    const emailCta = shellFixture.nativeElement.querySelector(
      '[data-testid="contact-draft-primary-action"]'
    ) as HTMLAnchorElement | null;
    expect(emailCta).toBeTruthy();
    expect(emailCta?.getAttribute('href')).toMatch(
      /^mailto:shell@example\.com\?subject=.+&body=.+/
    );
    expect(emailCta?.getAttribute('aria-label')).toBe('Send email to shell@example.com');
  });

  it('should include active non-default topic in heading copy-link URL and omit it for advisory or active project inquiry', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const localeService = TestBed.inject(LocaleService);
    const contactContextService = TestBed.inject(ContactContextService);
    const profileWithProject: LinkedInProfile = {
      ...mockProfile,
      projects: [
        {
          id: 'proj-004',
          slug: 'angular-helpers',
          name: 'Angular-helpers',
          description: 'Typed utilities',
          url: null,
          technologies: ['Angular'],
          startDate: '2026-03-22',
          endDate: null,
        },
      ],
    };

    profileService.profile.set(profileWithProject);
    fixture.detectChanges();

    const headingCopyBtn = fixture.nativeElement.querySelector(
      '.section-heading-row [data-testid="section-copy-link"]'
    ) as HTMLButtonElement | null;
    expect(headingCopyBtn).toBeTruthy();

    // Default advisory topic -> plain #contact
    headingCopyBtn?.click();
    await Promise.resolve();
    expect(new URL(writeText.mock.calls[0][0] as string).hash).toBe('#contact');

    // Non-default topic + Spanish locale -> ?lang=es#contact?topic=ai
    localeService.locale.set('es');
    component.selectTopic('ai');
    fixture.detectChanges();

    headingCopyBtn?.click();
    await Promise.resolve();
    const aiUrl = new URL(writeText.mock.calls[1][0] as string);
    expect(aiUrl.searchParams.get('lang')).toBe('es');
    expect(aiUrl.hash).toBe('#contact?topic=ai');

    // Active project inquiry -> heading copy link omits topic param
    contactContextService.setContext({ projectId: 'proj-004' });
    fixture.detectChanges();

    headingCopyBtn?.click();
    await Promise.resolve();
    const projectUrl = new URL(writeText.mock.calls[2][0] as string);
    expect(projectUrl.hash).toBe('#contact');
  });

  it('should render print-only contact links with LinkedIn, GitHub, and configured email', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const printLinks = fixture.nativeElement.querySelector(
      '[data-testid="contact-print-links"]'
    ) as HTMLElement | null;
    expect(printLinks).toBeTruthy();
    expect(printLinks?.classList.contains('print-only')).toBe(true);
    expect(printLinks?.getAttribute('aria-label')).toBe('Direct contact links');
    expect(
      fixture.nativeElement.querySelector('[data-testid="contact-print-email"]')?.textContent
    ).toContain('john.doe@example.com');
    expect(
      fixture.nativeElement.querySelector('[data-testid="contact-print-linkedin"]')?.textContent
    ).toContain('https://linkedin.com/in/johndoe');
    expect(
      fixture.nativeElement.querySelector('[data-testid="contact-print-github"]')?.textContent
    ).toContain('https://github.com/johndoe');

    // When email is not configured, omit email row without hardcoding any address
    profileService.profile.set({
      ...mockProfile,
      contactInfo: { ...mockProfile.contactInfo, email: null },
    });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="contact-print-email"]')).toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="contact-print-linkedin"]')?.textContent
    ).toContain('https://linkedin.com/in/johndoe');
    expect(
      fixture.nativeElement.querySelector('[data-testid="contact-print-github"]')?.textContent
    ).toContain('https://github.com/johndoe');
  });

  it('should render contact-playbill-btn via PlaybillTriggerButtonComponent and preserve #primaryContactAction focus fallback', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const triggerHost = host.querySelector('app-playbill-trigger-button');
    const playbillBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="contact-playbill-btn"]'
    );

    expect(triggerHost).toBeTruthy();
    expect(playbillBtn).toBeTruthy();
    expect(playbillBtn?.getAttribute('aria-haspopup')).toBe('dialog');
    expect(playbillBtn?.getAttribute('aria-controls')).toBeNull();
    expect(playbillBtn?.className).toContain('contact-link');
    expect(playbillBtn?.className).toContain('deco-btn');

    // Remove heading so focusAfterClearingInquiryContext falls back to #primaryContactAction
    const heading = host.querySelector('#contact-title');
    heading?.remove();
    const focusSpy = vi.spyOn(playbillBtn as HTMLButtonElement, 'focus');

    component.clearInquiryContext();
    expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
  });

  it('should support inline subject/body editing, quick-context chips, live clipboard/mailto sync, and Reset', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const companyChip = host.querySelector<HTMLButtonElement>(
      '[data-testid="contact-chip-company"]'
    );
    const timelineChip = host.querySelector<HTMLButtonElement>(
      '[data-testid="contact-chip-timeline"]'
    );
    const subjectInput = host.querySelector<HTMLInputElement>(
      '[data-testid="contact-draft-subject"]'
    )!;
    const bodyTextarea = host.querySelector<HTMLTextAreaElement>(
      '[data-testid="contact-draft-body"]'
    )!;

    expect(companyChip?.getAttribute('aria-expanded')).toBe('false');
    companyChip?.click();
    fixture.detectChanges();

    expect(companyChip?.getAttribute('aria-expanded')).toBe('true');
    const companyInput = host.querySelector<HTMLInputElement>(
      '[data-testid="contact-context-company"]'
    )!;
    expect(companyInput).toBeTruthy();

    companyInput.value = 'Acme FinTech';
    companyInput.dispatchEvent(new Event('input'));
    timelineChip?.click();
    fixture.detectChanges();

    expect(subjectInput.value).toBe('Architecture Advisory Inquiry — Acme FinTech');
    expect(bodyTextarea.value).toContain('Company: Acme FinTech.');
    expect(bodyTextarea.value).toContain('Timeline: Q2/Q3');
    expect(component.canResetDraft()).toBe(true);

    // Manual edits override template and sync live with mailtoHref and clipboard copy
    subjectInput.value = 'Edited Subject for Acme';
    subjectInput.dispatchEvent(new Event('input'));
    bodyTextarea.value = 'Edited message ready for LinkedIn.';
    bodyTextarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    expect(decodeURIComponent(component.mailtoHref() ?? '')).toContain('Edited Subject for Acme');
    expect(decodeURIComponent(component.mailtoHref() ?? '')).toContain(
      'Edited message ready for LinkedIn.'
    );

    await component.copyActiveDraft();
    expect(writeText).toHaveBeenLastCalledWith(
      'Subject: Edited Subject for Acme\n\nEdited message ready for LinkedIn.'
    );

    await component.copyDraftForLinkedIn();
    expect(writeText).toHaveBeenLastCalledWith(
      'Subject: Edited Subject for Acme\n\nEdited message ready for LinkedIn.'
    );

    // Switching locale preserves manual edits
    const localeService = TestBed.inject(LocaleService);
    localeService.setLocale('es');
    await localeService.loadCopy();
    fixture.detectChanges();
    expect(subjectInput.value).toBe('Edited Subject for Acme');
    expect(bodyTextarea.value).toBe('Edited message ready for LinkedIn.');

    // Reset restores localized default template and announces status
    const resetBtn = host.querySelector<HTMLButtonElement>('[data-testid="contact-reset-draft"]');
    expect(resetBtn).toBeTruthy();
    resetBtn?.click();
    fixture.detectChanges();

    expect(subjectInput.value).toBe('Consulta sobre consultoría de arquitectura');
    expect(component.canResetDraft()).toBe(false);
    expect(
      host.querySelector('[data-testid="contact-brief-copy-status"]')?.textContent?.trim()
    ).toBe('Borrador reiniciado a Consultoría de Arquitectura');

    localeService.setLocale('en');
  });

  it('should toggle full architecture brief with aria-expanded and reset edited project inquiry draft', () => {
    const contactContextService = TestBed.inject(ContactContextService);
    profileService.profile.set({
      ...mockProfile,
      projects: [
        {
          id: 'proj-004',
          slug: 'angular-helpers',
          name: 'Angular-helpers',
          description: 'Typed utilities',
          url: null,
          technologies: ['Angular'],
          startDate: '2026-03-22',
          endDate: null,
          decisions: [
            {
              id: 'ah-adr-02',
              layerId: 'ah-layer-2',
              code: 'ADR-02',
              title: 'Web Worker ReDoS Sandbox',
              context: 'Context',
              decision: 'Dispatch untrusted regex evaluations to a dedicated Web Worker.',
              tradeoff: 'Requires structured-cloneable payloads.',
              alternatives: ['Main thread'],
              evidence: 'Benchmarks',
            },
          ],
        },
      ],
    });
    contactContextService.setContext({ projectId: 'proj-004', adrId: 'ah-adr-02' });
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const toggleBtn = host.querySelector<HTMLButtonElement>('[data-testid="contact-toggle-brief"]');
    const briefEl = host.querySelector<HTMLElement>('[data-testid="contact-inquiry-brief"]');
    const subjectInput = host.querySelector<HTMLInputElement>(
      '[data-testid="contact-draft-subject"]'
    )!;

    expect(toggleBtn).toBeTruthy();
    expect(toggleBtn?.getAttribute('aria-expanded')).toBe('false');
    expect(toggleBtn?.getAttribute('aria-controls')).toBe('contact-inquiry-brief-panel');
    expect(briefEl?.classList.contains('is-expanded')).toBe(false);

    toggleBtn?.click();
    fixture.detectChanges();

    expect(toggleBtn?.getAttribute('aria-expanded')).toBe('true');
    expect(briefEl?.classList.contains('is-expanded')).toBe(true);
    expect(briefEl?.textContent).toContain('Requires structured-cloneable payloads.');

    // Editing project subject reveals Reset and restores project draft without clearing project context
    expect(host.querySelector('[data-testid="contact-reset-draft"]')).toBeNull();
    subjectInput.value = 'Custom Architecture Question';
    subjectInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const resetBtn = host.querySelector<HTMLButtonElement>('[data-testid="contact-reset-draft"]');
    expect(resetBtn).toBeTruthy();
    resetBtn?.click();
    fixture.detectChanges();

    expect(contactContextService.context()?.projectId).toBe('proj-004');
    expect(subjectInput.value).toContain('Architecture Inquiry: Angular-helpers');
    expect(
      host.querySelector('[data-testid="contact-brief-copy-status"]')?.textContent?.trim()
    ).toBe('Project inquiry draft restored to template');
  });
});
