import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  KeyboardNavigationService,
  type LinkedInProfile,
  LocaleService,
  ProfileService,
  type ProfileShell,
  WebMcpInspectorService,
} from '@core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WebMcpInspectorModalComponent } from './web-mcp-inspector-modal.component';

const mockShell: ProfileShell = {
  firstName: 'Gaspar',
  lastName: 'Rodríguez Valero',
  fullName: 'Gaspar Rodríguez Valero',
  headline: 'Front End Architect · Angular & AI Systems',
  valueProposition: 'Designing scalable Angular platforms and AI-assisted workflows.',
  locationDisplay: 'Alicante, Spain · Remote',
  location: { city: 'Alicante', country: 'Spain', countryCode: 'ES' },
  linkedInUrl: 'https://linkedin.com/in/grodriguez1992',
  featuredSkills: ['Angular', 'TypeScript', 'AI'],
  contactInfo: {
    email: null,
    website: null,
    github: 'https://github.com/Gaspar1992',
    twitter: null,
  },
  careerStartYear: 2016,
  architectSince: 2022,
  featuredProjects: ['AI Systems & MCPs'],
  featuredProjectsCount: 1,
};

const mockProfile: LinkedInProfile = {
  _meta: {
    source: 'linkedin-export',
    syncedAt: '2026-03-16T21:23:05.107Z',
    profileId: 'grodriguez1992',
  },
  firstName: 'Gaspar',
  lastName: 'Rodríguez Valero',
  fullName: 'Gaspar Rodríguez Valero',
  headline: 'Front End Architect · Angular & AI Systems',
  valueProposition: 'Designing scalable Angular platforms and AI-assisted workflows.',
  locationDisplay: 'Alicante, Spain · Remote',
  featuredSkills: ['Angular', 'TypeScript', 'AI'],
  email: null,
  linkedInUrl: 'https://linkedin.com/in/grodriguez1992',
  vanityName: 'grodriguez1992',
  profilePictureUrl: 'profile-photo-medium.webp',
  location: { city: 'Alicante', country: 'Spain', countryCode: 'ES' },
  summary: 'Front End Architect leading scalable Angular platforms.',
  industry: 'Software',
  experience: [
    {
      id: 'exp-1',
      title: 'Front End Architect',
      company: 'Knowmad Mood',
      companyLogoUrl: null,
      location: 'Remote',
      employmentType: 'Full-time',
      startDate: '2022-07-01',
      endDate: null,
      isCurrent: true,
      description: 'Leading frontend architecture.',
      skills: ['Angular', 'Nx'],
    },
  ],
  education: [],
  skills: [
    { name: 'Angular', expert: true },
    { name: 'TypeScript', expert: true },
  ],
  certifications: [],
  languages: [],
  interests: [],
  honors: [],
  projects: [
    {
      id: 'proj-006',
      slug: 'ai-systems-mcps',
      name: 'AI Systems & MCPs',
      description: 'Agentic engineering tooling.',
      url: null,
      technologies: ['Angular', 'MCP'],
      relatedSkills: ['AI'],
      startDate: '2025-01-01',
      endDate: null,
      featured: true,
    },
    {
      id: 'proj-archive',
      slug: 'legacy-archive',
      name: 'Legacy Archive',
      description: 'Archived project.',
      url: null,
      technologies: ['C++'],
      startDate: '2018-01-01',
      endDate: '2018-06-01',
      featured: false,
    },
  ],
  contactInfo: {
    email: null,
    website: null,
    github: 'https://github.com/Gaspar1992',
    twitter: null,
  },
};

describe('WebMcpInspectorModalComponent', () => {
  let fixture: ComponentFixture<WebMcpInspectorModalComponent>;
  let inspectorService: WebMcpInspectorService;
  let localeService: LocaleService;
  let navigateToSectionByIdMock: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    localStorage.clear();
    navigateToSectionByIdMock = vi.fn();

    await TestBed.configureTestingModule({
      imports: [WebMcpInspectorModalComponent],
      providers: [
        {
          provide: ProfileService,
          useValue: {
            shell: signal(mockShell),
            profile: signal<LinkedInProfile | null>(mockProfile),
            loadProfile: vi.fn().mockResolvedValue(mockProfile),
          },
        },
        {
          provide: KeyboardNavigationService,
          useValue: {
            getAllSections: vi.fn().mockReturnValue([{ id: 'contact', label: 'Contact' }]),
            navigateToSection: vi.fn(),
            navigateToSectionById: navigateToSectionByIdMock,
            activeHashSection: signal('projects'),
            setSectionHashState: vi.fn(),
          },
        },
      ],
    }).compileComponents();

    inspectorService = TestBed.inject(WebMcpInspectorService);
    localeService = TestBed.inject(LocaleService);
    localeService.setLocale('en');

    fixture = TestBed.createComponent(WebMcpInspectorModalComponent);
    fixture.detectChanges();
  });

  afterEach(() => {
    inspectorService.close(false);
    localeService.setLocale('en');
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('loads all 6 WebMCP tools on open and executes get_projects locally', async () => {
    inspectorService.open({ initialTool: 'get_projects' });
    TestBed.flushEffects();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;

    await vi.waitFor(() => {
      fixture.detectChanges();
      const buttons = host.querySelectorAll('button[data-testid^="webmcp-tool-"]');
      expect(buttons.length).toBe(6);
      const output = host.querySelector('[data-testid="webmcp-json-output"]')?.textContent ?? '';
      expect(output).toContain('ai-systems-mcps');
    });

    expect(host.querySelector('[data-testid="webmcp-env-status"]')?.textContent).toContain(
      'Standard Browser · Local Execution'
    );
    expect(
      host.querySelector('[data-testid="webmcp-tool-get_projects"]')?.getAttribute('aria-current')
    ).toBe('true');
    expect(
      host.querySelector('[data-testid="webmcp-badge-prepare_contact_inquiry"]')?.textContent
    ).toContain('Interactive');
  });

  it('defaults prepare_contact_inquiry navigateToContact to false and provides explicit Go to #contact action', async () => {
    inspectorService.open({ initialTool: 'get_projects' });
    TestBed.flushEffects();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(
        host.querySelector('[data-testid="webmcp-tool-prepare_contact_inquiry"]')
      ).toBeTruthy();
    });

    host
      .querySelector<HTMLButtonElement>('[data-testid="webmcp-tool-prepare_contact_inquiry"]')
      ?.click();
    fixture.detectChanges();

    const navCheckbox = host.querySelector<HTMLInputElement>(
      '[data-testid="webmcp-param-navigateToContact"]'
    );
    expect(navCheckbox?.checked).toBe(false);

    host.querySelector<HTMLButtonElement>('[data-testid="webmcp-run-btn"]')?.click();

    await vi.waitFor(() => {
      fixture.detectChanges();
      const output = host.querySelector('[data-testid="webmcp-json-output"]')?.textContent ?? '';
      expect(output).toContain('subject');
      expect(host.querySelector('[data-testid="webmcp-go-contact-btn"]')).toBeTruthy();
    });

    // Modal stayed open because navigateToContact defaulted to false
    expect(inspectorService.isOpen()).toBe(true);

    host.querySelector<HTMLButtonElement>('[data-testid="webmcp-go-contact-btn"]')?.click();
    fixture.detectChanges();

    expect(inspectorService.isOpen()).toBe(false);
    expect(navigateToSectionByIdMock).toHaveBeenCalledWith('contact');
  });

  it('copies formatted JSON and announces status via aria-live polite', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    inspectorService.open({ initialTool: 'get_profile_summary' });
    TestBed.flushEffects();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="webmcp-json-output"]')?.textContent).toContain(
        'Gaspar Rodríguez Valero'
      );
    });

    host.querySelector<HTMLButtonElement>('[data-testid="webmcp-copy-json-btn"]')?.click();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(writeText).toHaveBeenCalledTimes(1);
      expect(host.querySelector('[data-testid="webmcp-live-status"]')?.textContent).toContain(
        'JSON response copied to clipboard.'
      );
    });
  });

  it('localizes inspector labels in Spanish', async () => {
    localeService.setLocale('es');
    inspectorService.open({ initialTool: 'get_projects' });
    TestBed.flushEffects();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="webmcp-env-status"]')?.textContent).toContain(
        'Navegador estándar · Ejecución local'
      );
      expect(host.querySelector('[data-testid="webmcp-run-btn"]')?.textContent).toContain(
        'Ejecutar'
      );
    });
  });

  it('auto-runs read-only tools when selected without clicking Run Tool, and keeps interactive tools manual', async () => {
    inspectorService.open({ initialTool: 'get_projects' });
    TestBed.flushEffects();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="webmcp-json-output"]')?.textContent).toContain(
        'ai-systems-mcps'
      );
    });

    // Selecting another read-only tool auto-runs it immediately
    host.querySelector<HTMLButtonElement>('[data-testid="webmcp-tool-get_skills"]')?.click();
    fixture.detectChanges();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="webmcp-selected-tool"]')?.textContent).toContain(
        'get_skills'
      );
      expect(host.querySelector('[data-testid="webmcp-json-output"]')?.textContent).toContain(
        '"Angular"'
      );
    });

    // Selecting interactive tool clears output, shows safe note, and does not auto-run
    host
      .querySelector<HTMLButtonElement>('[data-testid="webmcp-tool-prepare_contact_inquiry"]')
      ?.click();
    fixture.detectChanges();

    expect(host.querySelector('[data-testid="webmcp-interactive-note"]')).toBeTruthy();
    expect(host.querySelector('[data-testid="webmcp-json-output"]')?.textContent?.trim()).toBe('');
    expect(
      host.querySelector<HTMLInputElement>('[data-testid="webmcp-param-navigateToContact"]')
        ?.checked
    ).toBe(false);
  });

  it('scrolls the active tool chip into horizontal view respecting prefers-reduced-motion', async () => {
    let reducedMotion = false;
    vi.stubGlobal(
      'matchMedia',
      vi.fn().mockImplementation((query: string) => ({
        matches: query === '(prefers-reduced-motion: reduce)' ? reducedMotion : false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      }))
    );

    inspectorService.open({ initialTool: 'get_projects' });
    TestBed.flushEffects();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="webmcp-tool-list"]')).toBeTruthy();
    });

    const listEl = host.querySelector<HTMLElement>('[data-testid="webmcp-tool-list"]');
    expect(listEl).toBeTruthy();
    if (!listEl) return;

    Object.defineProperty(listEl, 'clientWidth', { configurable: true, value: 320 });
    Object.defineProperty(listEl, 'scrollWidth', { configurable: true, value: 960 });
    Object.defineProperty(listEl, 'scrollLeft', { configurable: true, writable: true, value: 0 });
    vi.spyOn(listEl, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      right: 320,
      width: 320,
      top: 0,
      bottom: 48,
      height: 48,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });

    const scrollToSpy = vi.fn();
    listEl.scrollTo = scrollToSpy;

    const skillsBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="webmcp-tool-get_skills"]'
    );
    expect(skillsBtn).toBeTruthy();
    if (!skillsBtn) return;
    vi.spyOn(skillsBtn, 'getBoundingClientRect').mockReturnValue({
      left: 400,
      right: 540,
      width: 140,
      top: 0,
      bottom: 44,
      height: 44,
      x: 400,
      y: 0,
      toJSON: () => ({}),
    });

    skillsBtn.click();
    TestBed.flushEffects();
    fixture.detectChanges();

    await vi.waitFor(() => {
      expect(scrollToSpy).toHaveBeenCalledWith({
        left: 310,
        behavior: 'smooth',
      });
    });

    // With prefers-reduced-motion: reduce, scrollTo uses behavior: 'auto'
    reducedMotion = true;
    scrollToSpy.mockClear();

    const contactBtn = host.querySelector<HTMLButtonElement>(
      '[data-testid="webmcp-tool-get_contact_channels"]'
    );
    expect(contactBtn).toBeTruthy();
    if (!contactBtn) return;
    vi.spyOn(contactBtn, 'getBoundingClientRect').mockReturnValue({
      left: 600,
      right: 780,
      width: 180,
      top: 0,
      bottom: 44,
      height: 44,
      x: 600,
      y: 0,
      toJSON: () => ({}),
    });

    contactBtn.click();
    TestBed.flushEffects();
    fixture.detectChanges();

    await vi.waitFor(() => {
      expect(scrollToSpy).toHaveBeenCalledWith({
        left: 530,
        behavior: 'auto',
      });
    });

    vi.unstubAllGlobals();
  });
});
