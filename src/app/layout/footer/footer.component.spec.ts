import { signal, type WritableSignal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  KeyboardNavigationService,
  LocaleService,
  PlaybillDossierService,
  ProfileService,
  type ProfileShell,
} from '@core';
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
    featuredProjects: [],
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

  it('should render only Rewind Reel action and omit duplicate recruiter controls', () => {
    shellSignal.set(mockShell);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="footer-cv-link"]')).toBeNull();
    expect(host.querySelector('[data-testid="footer-linkedin-link"]')).toBeNull();
    expect(host.querySelector('[data-testid="footer-copy-brief"]')).toBeNull();
    expect(host.querySelector('[data-testid="footer-brief-status"]')).toBeNull();

    const backToTopBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="footer-back-to-top"]'
    );
    expect(backToTopBtn).toBeTruthy();
    expect(backToTopBtn?.textContent).toContain('Rewind Reel');
    expect(backToTopBtn?.querySelector('.sr-only')?.textContent).toBe(' — Back to top');

    backToTopBtn?.click();
    expect(mockKeyboardNav.navigateToSection).toHaveBeenCalledWith(0);

    const playbillBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="footer-playbill-btn"]'
    );
    expect(playbillBtn).toBeTruthy();
    expect(playbillBtn?.closest('app-playbill-trigger-button')).toBeTruthy();
    expect(playbillBtn?.getAttribute('aria-haspopup')).toBe('dialog');
    expect(playbillBtn?.getAttribute('aria-controls')).toBeNull();

    const playbillService = TestBed.inject(PlaybillDossierService);
    const openSpy = vi.spyOn(playbillService, 'open');
    playbillBtn?.click();
    expect(openSpy).toHaveBeenCalledWith({
      tab: 'brief',
      trigger: playbillBtn,
    });
    playbillService.close();
  });

  it('should omit location divider when profile location is empty', () => {
    shellSignal.set({
      ...mockShell,
      location: {
        city: '',
        country: '',
        countryCode: '',
      },
    });
    fixture.detectChanges();

    const footerYear = fixture.nativeElement.querySelector('.footer-year') as HTMLElement;
    expect(footerYear.textContent?.trim()).toBe('Est. 2017');
    expect(footerYear.querySelector('.footer-divider')).toBeNull();
  });

  it('should render Production Credits colophon collapsed initially with repository and llms.txt links', () => {
    shellSignal.set(mockShell);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const details = host.querySelector<HTMLDetailsElement>('[data-testid="production-credits"]');
    const summary = host.querySelector<HTMLElement>('[data-testid="production-credits-summary"]');
    expect(details).toBeTruthy();
    expect(details?.open).toBe(false);
    expect(summary?.textContent).toContain('Production Credits');

    summary?.click();
    fixture.detectChanges();
    expect(details?.open).toBe(true);

    const panel = host.querySelector<HTMLElement>('[data-testid="production-credits-panel"]');
    expect(panel?.textContent).toContain('Angular 22 Zoneless · Auto CSP');
    expect(panel?.textContent).toContain('Sepia & Film Noir · 19 light-dark() Tokens');
    expect(panel?.textContent).toContain('WCAG AA · Playwright & axe-core');
    expect(panel?.textContent).toContain('llms.txt · 6 WebMCP Tools');

    const repoLink = host.querySelector<HTMLAnchorElement>(
      '[data-testid="production-credits-repo-link"]'
    );
    expect(repoLink?.getAttribute('href')).toBe('https://github.com/Gaspar1992/portfolio');
    expect(repoLink?.getAttribute('target')).toBe('_blank');
    expect(repoLink?.getAttribute('rel')).toBe('noopener noreferrer');

    const llmsLink = host.querySelector<HTMLAnchorElement>(
      '[data-testid="production-credits-llms-link"]'
    );
    expect(llmsLink?.getAttribute('href')).toBe('llms.txt');
    expect(llmsLink?.getAttribute('target')).toBe('_blank');
    expect(llmsLink?.getAttribute('rel')).toBe('noopener noreferrer');

    const inspectBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="production-credits-webmcp-btn"]'
    );
    expect(inspectBtn?.textContent).toContain('Inspect 6 WebMCP Tools');
    expect(inspectBtn?.getAttribute('aria-haspopup')).toBe('dialog');
  });

  it('should localize Production Credits copy when switching between EN and ES', () => {
    const localeService = TestBed.inject(LocaleService);
    shellSignal.set(mockShell);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const summary = host.querySelector<HTMLElement>('[data-testid="production-credits-summary"]');
    const panel = host.querySelector<HTMLElement>('[data-testid="production-credits-panel"]');

    expect(summary?.textContent).toContain('Production Credits');
    expect(panel?.textContent).toContain('View Source (Gaspar1992/portfolio)');
    expect(panel?.textContent).toContain('Agent Manifest (llms.txt)');

    localeService.setLocale('es');
    fixture.detectChanges();

    expect(summary?.textContent).toContain('Créditos de Producción');
    expect(panel?.textContent).toContain('Sepia y Film Noir · 19 tokens light-dark()');
    expect(panel?.textContent).toContain('WCAG AA · Playwright y axe-core');
    expect(panel?.textContent).toContain('llms.txt · 6 herramientas WebMCP');
    expect(panel?.textContent).toContain('Ver código fuente (Gaspar1992/portfolio)');
    expect(panel?.textContent).toContain('Manifiesto de Agentes (llms.txt)');
    expect(panel?.textContent).toContain('Inspeccionar 6 herramientas WebMCP');

    localeService.setLocale('en');
    fixture.detectChanges();
  });

  it('should expand Production Credits on beforeprint and restore prior open state on afterprint', () => {
    shellSignal.set(mockShell);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const details = host.querySelector<HTMLDetailsElement>('[data-testid="production-credits"]');
    expect(details).toBeTruthy();
    expect(details?.open).toBe(false);

    // Initially closed -> expands on beforeprint -> closes on afterprint
    window.dispatchEvent(new Event('beforeprint'));
    fixture.detectChanges();
    expect(details?.open).toBe(true);

    window.dispatchEvent(new Event('afterprint'));
    fixture.detectChanges();
    expect(details?.open).toBe(false);

    // Initially open -> stays open on beforeprint -> stays open on afterprint
    if (details) {
      details.open = true;
    }
    window.dispatchEvent(new Event('beforeprint'));
    fixture.detectChanges();
    expect(details?.open).toBe(true);

    window.dispatchEvent(new Event('afterprint'));
    fixture.detectChanges();
    expect(details?.open).toBe(true);
  });

  it('should render footer-playbill-btn via PlaybillTriggerButtonComponent and omit aria-controls until dialog mounts', () => {
    shellSignal.set(mockShell);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const triggerHost = host.querySelector('app-playbill-trigger-button');
    const playbillBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="footer-playbill-btn"]'
    );

    expect(triggerHost).toBeTruthy();
    expect(playbillBtn).toBeTruthy();
    expect(playbillBtn?.getAttribute('aria-haspopup')).toBe('dialog');
    expect(playbillBtn?.getAttribute('aria-controls')).toBeNull();
    expect(playbillBtn?.className).toContain('btn-deco');
    expect(playbillBtn?.className).toContain('btn-gold');
    expect(playbillBtn?.className).toContain('footer-action-btn');
  });

  it('should expose semantic footer landmark classes and wire Playbill trigger after hydration', () => {
    shellSignal.set(mockShell);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const footer = host.querySelector<HTMLElement>('footer.footer-section[data-testid="footer"]');
    const playbillBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="footer-playbill-btn"]'
    );
    const creditsHost = host.querySelector<HTMLElement>(
      'app-production-credits.footer-production-credits'
    );

    expect(footer).toBeTruthy();
    expect(creditsHost).toBeTruthy();
    expect(playbillBtn).toBeTruthy();
    expect(playbillBtn?.getAttribute('aria-haspopup')).toBe('dialog');
    expect(playbillBtn?.getAttribute('aria-controls')).toBeNull();
  });

  it('should render the framed editorial colophon with era seal, ACT VIII finale intertitle, and localized THE END/FIN title', () => {
    const localeService = TestBed.inject(LocaleService);
    shellSignal.set(mockShell);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="footer-colophon"]')).toBeTruthy();
    expect(host.querySelector('[data-testid="act-intertitle-VIII"]')?.textContent?.trim()).toBe(
      'ACT VIII • FINALE'
    );
    expect(host.querySelector('[data-testid="footer-era-seal"]')?.textContent?.trim()).toBe(
      'MCMXXVI • REEL FINALE'
    );
    expect(host.querySelector('[data-testid="footer-end"]')?.textContent?.trim()).toBe('THE END');

    localeService.setLocale('es');
    fixture.detectChanges();

    expect(host.querySelector('[data-testid="act-intertitle-VIII"]')?.textContent?.trim()).toBe(
      'ACTO VIII • FINAL'
    );
    expect(host.querySelector('[data-testid="footer-era-seal"]')?.textContent?.trim()).toBe(
      'MCMXXVI • FIN DE CARRETE'
    );
    expect(host.querySelector('[data-testid="footer-end"]')?.textContent?.trim()).toBe('FIN');

    localeService.setLocale('en');
    fixture.detectChanges();
  });
});
