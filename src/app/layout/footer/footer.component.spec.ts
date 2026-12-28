import { signal, type WritableSignal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { KeyboardNavigationService, ProfileService, type ProfileShell } from '@core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FooterComponent } from './footer.component';

describe('FooterComponent', () => {
  let component: FooterComponent;
  let fixture: ComponentFixture<FooterComponent>;
  let shellSignal: WritableSignal<ProfileShell | null>;

  const mockShell: ProfileShell = {
    firstName: 'John',
    lastName: 'Doe',
    fullName: 'John Doe',
    headline: 'Senior Developer',
    valueProposition: null,
    locationDisplay: null,
    linkedInUrl: 'https://linkedin.com/in/johndoe',
    location: {
      city: 'Madrid',
      country: 'Spain',
      countryCode: 'ES',
    },
    featuredSkills: ['Angular', 'TypeScript'],
    contactInfo: {
      email: null,
      website: 'https://johndoe.com',
      github: 'https://github.com/johndoe',
      twitter: 'https://twitter.com/johndoe',
    },
    careerStartYear: null,
    architectSince: null,
    featuredProjectsCount: 0,
  };

  const mockKeyboardNav = {
    navigateToSection: vi.fn(),
  };

  beforeEach(async () => {
    mockKeyboardNav.navigateToSection.mockClear();
    shellSignal = signal<ProfileShell | null>(null);
    await TestBed.configureTestingModule({
      imports: [FooterComponent],
      providers: [
        {
          provide: ProfileService,
          useValue: {
            shell: shellSignal,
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
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should display footer with full name in uppercase', () => {
    shellSignal.set(mockShell);
    fixture.detectChanges();

    const footerName = fixture.nativeElement.querySelector('.footer-name');
    expect(footerName.textContent).toContain('JOHN DOE');
  });

  it('should display location in footer', () => {
    shellSignal.set(mockShell);
    fixture.detectChanges();

    const footerYear = fixture.nativeElement.querySelector('.footer-year');
    expect(footerYear.textContent).toContain('Madrid');
    expect(footerYear.textContent).toContain('Spain');
  });

  it('should display THE END in footer', () => {
    shellSignal.set(mockShell);
    fixture.detectChanges();

    const footerFilm = fixture.nativeElement.querySelector('.footer-film');
    expect(footerFilm.textContent).toContain('THE END');
  });

  it('should render semantic footer element without redundant role attribute', () => {
    shellSignal.set(mockShell);
    fixture.detectChanges();

    const footer = fixture.nativeElement.querySelector('footer');
    expect(footer).toBeTruthy();
    expect(footer.getAttribute('role')).toBeNull();
  });

  it('should not apply prohibited aria-label attributes to generic footer elements', () => {
    shellSignal.set(mockShell);
    fixture.detectChanges();

    const footerYear = fixture.nativeElement.querySelector('.footer-year');
    const footerFilm = fixture.nativeElement.querySelector('.footer-film');
    expect(footerYear.getAttribute('aria-label')).toBeNull();
    expect(footerFilm.getAttribute('aria-label')).toBeNull();
  });

  it('should have proper data-testid attributes on footer elements', () => {
    shellSignal.set(mockShell);
    fixture.detectChanges();

    const footer = fixture.nativeElement.querySelector('[data-testid="footer"]');
    expect(footer).toBeTruthy();

    const footerEnd = fixture.nativeElement.querySelector('[data-testid="footer-end"]');
    expect(footerEnd).toBeTruthy();
    expect(footerEnd.textContent).toContain('THE END');
  });

  it('should display precomputed earliest career start year from shell', () => {
    shellSignal.set({
      ...mockShell,
      careerStartYear: 2018,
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

    shellSignal.set(mockShell);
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
