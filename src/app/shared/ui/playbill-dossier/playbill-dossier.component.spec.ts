import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { LocaleService, PlaybillDossierService, ProfileService, type ProfileShell } from '@core';
import { ContactContextService } from '@core/services/contact-context.service';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PlaybillDossierComponent } from './playbill-dossier.component';

describe('PlaybillDossierComponent', () => {
  let fixture: ComponentFixture<PlaybillDossierComponent>;
  let playbillService: PlaybillDossierService;
  let localeService: LocaleService;

  const mockShell: ProfileShell = {
    firstName: 'Gaspar',
    lastName: 'Rodríguez Valero',
    fullName: 'Gaspar Rodríguez Valero',
    headline: 'Front End Architect · Angular & AI Systems',
    valueProposition:
      'Designing scalable Angular platforms, Nx monorepos, and AI-assisted engineering workflows.',
    locationDisplay: 'Alicante, Spain · CET · Remote',
    location: { city: 'Alicante', country: 'Spain', countryCode: 'ES' },
    linkedInUrl: 'https://linkedin.com/in/grodriguez1992',
    featuredSkills: ['Architectural Design', 'Angular', 'TypeScript', 'Nx monorepo', 'AI'],
    contactInfo: {
      email: null,
      website: null,
      github: 'https://github.com/Gaspar1992',
      twitter: null,
    },
    careerStartYear: 2016,
    architectSince: 2022,
    featuredProjectsCount: 3,
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PlaybillDossierComponent],
      providers: [
        {
          provide: ProfileService,
          useValue: {
            shell: signal(mockShell),
            profile: signal(null),
            ensureFullProfileLoaded: vi.fn().mockResolvedValue(null),
          },
        },
        {
          provide: ContactContextService,
          useValue: {
            context: signal({
              projectId: 'proj-004',
              projectSlug: 'angular-helpers',
              projectName: 'Angular-helpers',
              projectCategory: 'Open Source',
              layerId: 'ah-layer-2',
              layerCode: 'L2',
              layerTitle: 'Web Worker Sandbox',
              adrId: 'ah-adr-02',
              adrCode: 'ADR-02',
              adrTitle: 'Web Worker ReDoS Sandbox',
              briefText: 'Timeout watchdog isolates regex evaluation.',
            }),
          },
        },
      ],
    }).compileComponents();

    playbillService = TestBed.inject(PlaybillDossierService);
    localeService = TestBed.inject(LocaleService);
    localeService.setLocale('en');

    fixture = TestBed.createComponent(PlaybillDossierComponent);
    playbillService.open({ tab: 'brief' });
    fixture.detectChanges();
  });

  afterEach(() => {
    playbillService.close();
    vi.restoreAllMocks();
  });

  it('updates live preview and copies the exact selected role focus variant including active inquiry context', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="playbill-inquiry-block"]')?.textContent).toContain(
      'Angular-helpers'
    );

    const aiRoleBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="playbill-role-ai-mcp-systems"]'
    );
    aiRoleBtn?.click();
    fixture.detectChanges();

    expect(aiRoleBtn?.getAttribute('aria-pressed')).toBe('true');
    expect(host.querySelector('[data-testid="playbill-brief-headline"]')?.textContent).toContain(
      'AI & MCP Systems'
    );

    const copyBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="playbill-copy-brief-btn"]'
    );
    copyBtn?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(writeText).toHaveBeenCalledTimes(1);
    const copied = writeText.mock.calls[0][0] as string;
    expect(copied).toContain('AI & MCP Systems');
    expect(copied).toContain('Architecture Inquiry: Angular-helpers');
    expect(host.querySelector('[data-testid="playbill-copy-status"]')?.textContent?.trim()).toBe(
      'Recruiter brief copied to clipboard'
    );
  });

  it('shows accessible manual copy fallback notice when clipboard.writeText rejects', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('Permission denied'));
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const host = fixture.nativeElement as HTMLElement;
    const copyBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="playbill-copy-brief-btn"]'
    );
    copyBtn?.click();
    await fixture.whenStable();
    fixture.detectChanges();

    const fallback = host.querySelector('[data-testid="playbill-copy-fallback-notice"]');
    expect(fallback).toBeTruthy();
    expect(fallback?.textContent).toContain('Select and copy');
  });

  it('switches to CV Preview tab, renders featured projects from cv-manifest, and toggles EN/ES PDF edition', () => {
    const host = fixture.nativeElement as HTMLElement;
    const cvTab = host.querySelector<HTMLButtonElement>('[data-testid="playbill-tab-cv"]');
    cvTab?.click();
    fixture.detectChanges();

    expect(host.querySelector('[data-testid="playbill-panel-cv"]')).toBeTruthy();
    const projectsGrid = host.querySelector('[data-testid="playbill-cv-featured-projects"]');
    expect(projectsGrid?.textContent).toContain('Angular-helpers');
    expect(projectsGrid?.textContent).toContain('Angular & Nx Platform');
    expect(projectsGrid?.textContent).toContain('AI Systems & MCPs');

    const downloadLink = host.querySelector<HTMLAnchorElement>(
      '[data-testid="playbill-cv-tab-download"]'
    );
    expect(downloadLink?.getAttribute('href')).toBe('cv-gaspar-rodriguez.pdf');

    const esBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="playbill-cv-tab-edition-es"]'
    );
    esBtn?.click();
    fixture.detectChanges();

    expect(esBtn?.getAttribute('aria-pressed')).toBe('true');
    expect(downloadLink?.getAttribute('href')).toBe('cv-gaspar-rodriguez-es.pdf');
    expect(downloadLink?.textContent).toContain('ES PDF');
  });

  it('binds aria-controls only for the mounted tabpanel and swaps attributes on tab change', () => {
    const host = fixture.nativeElement as HTMLElement;
    const briefTab = host.querySelector<HTMLButtonElement>('#playbill-tab-brief');
    const cvTab = host.querySelector<HTMLButtonElement>('#playbill-tab-cv');

    expect(briefTab?.getAttribute('aria-controls')).toBe('playbill-panel-brief');
    expect(cvTab?.getAttribute('aria-controls')).toBeNull();
    expect(host.querySelector('#playbill-panel-brief')).toBeTruthy();
    expect(host.querySelector('#playbill-panel-cv')).toBeNull();

    cvTab?.click();
    fixture.detectChanges();

    expect(briefTab?.getAttribute('aria-controls')).toBeNull();
    expect(cvTab?.getAttribute('aria-controls')).toBe('playbill-panel-cv');
    expect(host.querySelector('#playbill-panel-brief')).toBeNull();
    expect(host.querySelector('#playbill-panel-cv')).toBeTruthy();
  });

  it('renders candidate links as a named <nav class="brief-links"> landmark and exposes accessible EN/ES edition toggles', () => {
    const host = fixture.nativeElement as HTMLElement;
    const linksNav = host.querySelector<HTMLElement>('nav.brief-links');
    expect(linksNav).toBeTruthy();
    expect(host.querySelector('div.brief-links')).toBeNull();
    expect(linksNav?.getAttribute('aria-label')).toBe(localeService.copy().playbill.linksAriaLabel);

    const briefEn = host.querySelector<HTMLButtonElement>('[data-testid="playbill-cv-edition-en"]');
    const briefEs = host.querySelector<HTMLButtonElement>('[data-testid="playbill-cv-edition-es"]');
    expect(briefEn?.getAttribute('lang')).toBeNull();
    expect(briefEn?.querySelector('.sr-only')?.textContent?.trim()).toBe('— English');
    expect(briefEs?.getAttribute('lang')).toBe('es');
    expect(briefEs?.querySelector('.sr-only')?.textContent?.trim()).toBe('— Español');

    localeService.setLocale('es');
    fixture.detectChanges();

    expect(briefEn?.getAttribute('lang')).toBe('en');
    expect(briefEs?.getAttribute('lang')).toBeNull();

    // Switch to CV tab and verify its edition toggles too
    host.querySelector<HTMLButtonElement>('#playbill-tab-cv')?.click();
    fixture.detectChanges();

    const cvEn = host.querySelector<HTMLButtonElement>(
      '[data-testid="playbill-cv-tab-edition-en"]'
    );
    const cvEs = host.querySelector<HTMLButtonElement>(
      '[data-testid="playbill-cv-tab-edition-es"]'
    );
    expect(cvEn?.getAttribute('lang')).toBe('en');
    expect(cvEn?.querySelector('.sr-only')?.textContent?.trim()).toBe('— English');
    expect(cvEs?.getAttribute('lang')).toBeNull();
    expect(cvEs?.querySelector('.sr-only')?.textContent?.trim()).toBe('— Español');

    localeService.setLocale('en');
    fixture.detectChanges();
  });

  it('closes dialog when close button is clicked', () => {
    const host = fixture.nativeElement as HTMLElement;
    const closeBtn = host.querySelector<HTMLButtonElement>('[data-testid="playbill-close-btn"]');
    closeBtn?.click();
    fixture.detectChanges();

    expect(playbillService.isOpen()).toBe(false);
  });
});
