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
import { WebMcpService } from '@core/services/web-mcp.service';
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

  it('encodes get_projects.featured as tri-state select while keeping binary checkboxes for other booleans', async () => {
    const webMcpService = TestBed.inject(WebMcpService);
    const invokeSpy = vi.spyOn(webMcpService, 'invokeTool');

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

    const featuredSelect = host.querySelector<HTMLSelectElement>(
      '[data-testid="webmcp-param-featured"]'
    );
    expect(featuredSelect?.tagName).toBe('SELECT');
    expect(featuredSelect?.value).toBe('true');
    expect(invokeSpy).toHaveBeenLastCalledWith('get_projects', { featured: true });

    // Switch to Archive -> sends featured: false and returns archived project
    if (featuredSelect) {
      featuredSelect.value = 'false';
      featuredSelect.dispatchEvent(new Event('change'));
    }
    fixture.detectChanges();
    host.querySelector<HTMLButtonElement>('[data-testid="webmcp-run-btn"]')?.click();

    await vi.waitFor(() => {
      fixture.detectChanges();
      const output = host.querySelector('[data-testid="webmcp-json-output"]')?.textContent ?? '';
      expect(output).toContain('legacy-archive');
      expect(output).not.toContain('ai-systems-mcps');
    });
    expect(invokeSpy).toHaveBeenLastCalledWith('get_projects', { featured: false });

    // Switch to All -> omits featured and returns both featured and archived projects
    if (featuredSelect) {
      featuredSelect.value = 'all';
      featuredSelect.dispatchEvent(new Event('change'));
    }
    fixture.detectChanges();
    host.querySelector<HTMLButtonElement>('[data-testid="webmcp-run-btn"]')?.click();

    await vi.waitFor(() => {
      fixture.detectChanges();
      const output = host.querySelector('[data-testid="webmcp-json-output"]')?.textContent ?? '';
      expect(output).toContain('ai-systems-mcps');
      expect(output).toContain('legacy-archive');
    });
    expect(invokeSpy).toHaveBeenLastCalledWith('get_projects', {});

    // Verify get_skills.expertOnly remains a binary checkbox
    host.querySelector<HTMLButtonElement>('[data-testid="webmcp-tool-get_skills"]')?.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      const expertCheckbox = host.querySelector<HTMLInputElement>(
        '[data-testid="webmcp-param-expertOnly"]'
      );
      expect(expertCheckbox?.type).toBe('checkbox');
    });
  });

  it('auto-runs read-only tools on first switch, caches form inputs and output, and shows empty-state prompt for interactive tool', async () => {
    const webMcpService = TestBed.inject(WebMcpService);
    const invokeSpy = vi.spyOn(webMcpService, 'invokeTool');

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
    expect(invokeSpy).toHaveBeenCalledTimes(1);

    // Edit skill filter input on get_projects before switching away
    const skillInput = host.querySelector<HTMLInputElement>('[data-testid="webmcp-param-skill"]');
    if (skillInput) {
      skillInput.value = 'MCP';
      skillInput.dispatchEvent(new Event('input'));
    }
    fixture.detectChanges();

    // Switch to get_skills -> auto-runs immediately and enables Copy JSON
    host.querySelector<HTMLButtonElement>('[data-testid="webmcp-tool-get_skills"]')?.click();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="webmcp-json-output"]')?.textContent).toContain(
        '"skills"'
      );
      const copyBtn = host.querySelector<HTMLButtonElement>('[data-testid="webmcp-copy-json-btn"]');
      expect(copyBtn?.disabled).toBe(false);
    });
    expect(invokeSpy).toHaveBeenCalledTimes(2);
    expect(invokeSpy).toHaveBeenLastCalledWith('get_skills', {});

    // Switch back to get_projects -> restores cached inputs and output without invoking again
    host.querySelector<HTMLButtonElement>('[data-testid="webmcp-tool-get_projects"]')?.click();
    fixture.detectChanges();

    expect(host.querySelector<HTMLInputElement>('[data-testid="webmcp-param-skill"]')?.value).toBe(
      'MCP'
    );
    expect(host.querySelector('[data-testid="webmcp-json-output"]')?.textContent).toContain(
      'ai-systems-mcps'
    );
    expect(invokeSpy).toHaveBeenCalledTimes(2);

    // Switch to interactive prepare_contact_inquiry -> does NOT auto-run and shows empty-state prompt
    host
      .querySelector<HTMLButtonElement>('[data-testid="webmcp-tool-prepare_contact_inquiry"]')
      ?.click();
    fixture.detectChanges();

    expect(invokeSpy).toHaveBeenCalledTimes(2);
    expect(host.querySelector('[data-testid="webmcp-json-empty"]')?.textContent).toContain(
      'Run Tool'
    );
    expect(
      host.querySelector<HTMLButtonElement>('[data-testid="webmcp-copy-json-btn"]')?.disabled
    ).toBe(true);
  });

  it('guards against stale async tool responses overwriting a newly selected tool', async () => {
    const webMcpService = TestBed.inject(WebMcpService);
    let resolveSlowProjects!: (value: Awaited<ReturnType<WebMcpService['invokeTool']>>) => void;
    const slowProjectsPromise = new Promise<Awaited<ReturnType<WebMcpService['invokeTool']>>>(
      (resolve) => {
        resolveSlowProjects = resolve;
      }
    );

    const originalInvoke = webMcpService.invokeTool.bind(webMcpService);
    vi.spyOn(webMcpService, 'invokeTool').mockImplementation((name, input) => {
      if (name === 'get_projects') {
        return slowProjectsPromise;
      }
      return originalInvoke(name, input);
    });

    inspectorService.open({ initialTool: 'get_projects' });
    TestBed.flushEffects();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="webmcp-tool-get_skills"]')).toBeTruthy();
    });

    // Switch to get_skills while get_projects is still pending
    host.querySelector<HTMLButtonElement>('[data-testid="webmcp-tool-get_skills"]')?.click();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="webmcp-json-output"]')?.textContent).toContain(
        '"skills"'
      );
    });

    // Resolve the stale get_projects promise now
    resolveSlowProjects({
      content: [{ type: 'text', text: '{"stale":"projects"}' }],
      structuredContent: { stale: 'projects' },
    });
    await Promise.resolve();
    await Promise.resolve();
    fixture.detectChanges();

    // Active tool output must remain get_skills and not be overwritten by stale response
    expect(host.querySelector('[data-testid="webmcp-selected-tool"]')?.textContent?.trim()).toBe(
      'get_skills'
    );
    const output = host.querySelector('[data-testid="webmcp-json-output"]')?.textContent ?? '';
    expect(output).toContain('"skills"');
    expect(output).not.toContain('"stale"');
  });

  it('invalidates cached results and re-runs active read-only tool when locale changes', async () => {
    const webMcpService = TestBed.inject(WebMcpService);
    const invokeSpy = vi.spyOn(webMcpService, 'invokeTool');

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
    expect(invokeSpy).toHaveBeenCalledTimes(1);

    localeService.setLocale('es');
    TestBed.flushEffects();
    fixture.detectChanges();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(invokeSpy).toHaveBeenCalledTimes(2);
    });
  });

  it('surfaces visible role="alert" banners with recovery actions for catalog, execution, and clipboard errors', async () => {
    const webMcpService = TestBed.inject(WebMcpService);

    // 1. Catalog load error -> visible role="alert" with working Retry
    const catalogSpy = vi.spyOn(webMcpService, 'getToolCatalog').mockImplementationOnce(() => {
      throw new Error('catalog failed');
    });

    inspectorService.open({ initialTool: 'get_projects' });
    TestBed.flushEffects();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;

    await vi.waitFor(() => {
      fixture.detectChanges();
      const catalogAlert = host.querySelector('[data-testid="webmcp-error"]');
      expect(catalogAlert?.getAttribute('role')).toBe('alert');
      expect(host.querySelector('[data-testid="webmcp-catalog-retry-btn"]')).toBeTruthy();
    });

    catalogSpy.mockRestore();
    host.querySelector<HTMLButtonElement>('[data-testid="webmcp-catalog-retry-btn"]')?.click();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="webmcp-error"]')).toBeNull();
      expect(host.querySelector('[data-testid="webmcp-json-output"]')?.textContent).toContain(
        'ai-systems-mcps'
      );
    });

    // 2. Execution error -> visible role="alert" with working Retry
    const invokeSpy = vi
      .spyOn(webMcpService, 'invokeTool')
      .mockRejectedValueOnce(new Error('run failed'));

    host.querySelector<HTMLButtonElement>('[data-testid="webmcp-run-btn"]')?.click();

    await vi.waitFor(() => {
      fixture.detectChanges();
      const runAlert = host.querySelector('[data-testid="webmcp-run-error"]');
      expect(runAlert?.getAttribute('role')).toBe('alert');
      expect(runAlert?.textContent).toContain('get_projects');
      expect(host.querySelector('[data-testid="webmcp-run-retry-btn"]')).toBeTruthy();
    });

    invokeSpy.mockRestore();
    host.querySelector<HTMLButtonElement>('[data-testid="webmcp-run-retry-btn"]')?.click();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="webmcp-run-error"]')).toBeNull();
    });

    // 3. Clipboard failure -> visible role="alert" until dismissed or superseded by successful copy
    const writeText = vi.fn().mockRejectedValueOnce(new Error('clipboard denied'));
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    host.querySelector<HTMLButtonElement>('[data-testid="webmcp-copy-json-btn"]')?.click();

    await vi.waitFor(() => {
      fixture.detectChanges();
      const copyAlert = host.querySelector('[data-testid="webmcp-copy-error"]');
      expect(copyAlert?.getAttribute('role')).toBe('alert');
      expect(copyAlert?.textContent).toContain('Unable to copy');
    });

    host.querySelector<HTMLButtonElement>('[data-testid="webmcp-copy-error-dismiss-btn"]')?.click();
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="webmcp-copy-error"]')).toBeNull();

    // Trigger copy failure again, then supersede with a successful copy
    writeText.mockRejectedValueOnce(new Error('clipboard denied again'));
    host.querySelector<HTMLButtonElement>('[data-testid="webmcp-copy-json-btn"]')?.click();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="webmcp-copy-error"]')).toBeTruthy();
    });

    writeText.mockResolvedValueOnce(undefined);
    host.querySelector<HTMLButtonElement>('[data-testid="webmcp-copy-json-btn"]')?.click();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="webmcp-copy-error"]')).toBeNull();
      expect(host.querySelector('[data-testid="webmcp-live-status"]')?.textContent).toContain(
        'JSON response copied to clipboard.'
      );
    });
  });

  it('prefills initialArgs on open and resets to defaults when opened without initialArgs', async () => {
    const webMcpService = TestBed.inject(WebMcpService);
    const invokeSpy = vi.spyOn(webMcpService, 'invokeTool');

    inspectorService.open({
      initialTool: 'get_projects',
      initialArgs: { slugOrId: 'ai-systems-mcps', featured: 'all' },
    });
    TestBed.flushEffects();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="webmcp-json-output"]')?.textContent).toContain(
        'ai-systems-mcps'
      );
    });

    expect(
      host.querySelector<HTMLInputElement>('[data-testid="webmcp-param-slugOrId"]')?.value
    ).toBe('ai-systems-mcps');
    expect(
      host.querySelector<HTMLSelectElement>('[data-testid="webmcp-param-featured"]')?.value
    ).toBe('all');
    expect(invokeSpy).toHaveBeenLastCalledWith('get_projects', { slugOrId: 'ai-systems-mcps' });

    // Close and reopen like the footer trigger (no initialArgs) -> defaults restored
    inspectorService.close(false);
    TestBed.flushEffects();
    fixture.detectChanges();

    inspectorService.open({ initialTool: 'get_projects' });
    TestBed.flushEffects();
    fixture.detectChanges();

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(
        host.querySelector<HTMLInputElement>('[data-testid="webmcp-param-slugOrId"]')?.value
      ).toBe('');
      expect(
        host.querySelector<HTMLSelectElement>('[data-testid="webmcp-param-featured"]')?.value
      ).toBe('true');
    });
    expect(invokeSpy).toHaveBeenLastCalledWith('get_projects', { featured: true });
  });
});
