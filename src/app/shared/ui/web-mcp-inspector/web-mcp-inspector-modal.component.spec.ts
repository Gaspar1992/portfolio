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

  it('localizes inspector labels, descriptions, parameter labels, and topic options in Spanish while tagging English MCP tokens', async () => {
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

    // Tool identifiers and JSON output are tagged with lang="en"
    const toolNames = Array.from(host.querySelectorAll('.wm-name'));
    expect(toolNames.length).toBeGreaterThan(1);
    for (const el of toolNames) {
      expect(el.getAttribute('lang')).toBe('en');
    }

    const jsonRegion = host.querySelector('[data-testid="webmcp-json-output"]');
    expect(jsonRegion?.getAttribute('lang')).toBeNull();
    expect(jsonRegion?.getAttribute('aria-label')).toBe(
      'Respuesta JSON estructurada de la herramienta'
    );
    expect(jsonRegion?.querySelector('pre.wm-pre')?.getAttribute('lang')).toBe('en');

    // get_projects description and parameter labels are localized in Spanish without lang="en"
    const desc = host.querySelector('.wm-desc');
    expect(desc?.textContent).toContain('Devuelve los proyectos del portafolio');
    expect(desc?.getAttribute('lang')).toBeNull();

    const featuredLabel = host.querySelector('label[for="webmcp-param-get_projects-featured"]');
    expect(featuredLabel?.textContent?.trim()).toBe('Solo destacados');
    expect(featuredLabel?.getAttribute('lang')).toBeNull();

    const skillLabel = host.querySelector('label[for="webmcp-param-get_projects-skill"]');
    expect(skillLabel?.textContent?.trim()).toBe('Habilidad');
    expect(skillLabel?.getAttribute('lang')).toBeNull();

    const slugLabel = host.querySelector('label[for="webmcp-param-get_projects-slugOrId"]');
    expect(slugLabel?.textContent?.trim()).toBe('Slug o ID');
    expect(slugLabel?.getAttribute('lang')).toBeNull();

    // Switch to prepare_contact_inquiry and verify Spanish labels & canonical enum values
    host
      .querySelector<HTMLButtonElement>('[data-testid="webmcp-tool-prepare_contact_inquiry"]')
      ?.click();
    fixture.detectChanges();

    const inquiryDesc = host.querySelector('.wm-desc');
    expect(inquiryDesc?.textContent).toContain('Prepara un borrador estructurado de consulta');
    expect(inquiryDesc?.getAttribute('lang')).toBeNull();

    const topicLabel = host.querySelector(
      'label[for="webmcp-param-prepare_contact_inquiry-topic"]'
    );
    expect(topicLabel?.textContent?.trim()).toBe('Tema');
    expect(topicLabel?.getAttribute('lang')).toBeNull();

    const projectSlugLabel = host.querySelector(
      'label[for="webmcp-param-prepare_contact_inquiry-projectSlugOrId"]'
    );
    expect(projectSlugLabel?.textContent?.trim()).toBe('Slug o ID del proyecto');
    expect(projectSlugLabel?.getAttribute('lang')).toBeNull();

    const navLabel = host.querySelector(
      'label[for="webmcp-param-prepare_contact_inquiry-navigateToContact"] span'
    );
    expect(navLabel?.textContent?.trim()).toBe('Navegar a #contact');
    expect(navLabel?.getAttribute('lang')).toBeNull();

    const topicOptions = Array.from(
      host.querySelectorAll<HTMLOptionElement>('[data-testid="webmcp-param-topic"] option')
    );
    expect(
      topicOptions.map((opt) => ({
        value: opt.value,
        label: opt.textContent?.trim(),
        lang: opt.getAttribute('lang'),
      }))
    ).toEqual([
      { value: 'advisory', label: 'Consultoría de Arquitectura', lang: null },
      { value: 'role', label: 'Rol Staff / Principal', lang: null },
      { value: 'ai', label: 'Sistemas de IA y MCP', lang: null },
    ]);

    // Switch to get_experience and get_skills to verify remaining parameter labels
    host.querySelector<HTMLButtonElement>('[data-testid="webmcp-tool-get_experience"]')?.click();
    fixture.detectChanges();
    expect(
      host.querySelector('label[for="webmcp-param-get_experience-limit"]')?.textContent?.trim()
    ).toBe('Límite');

    host.querySelector<HTMLButtonElement>('[data-testid="webmcp-tool-get_skills"]')?.click();
    fixture.detectChanges();
    expect(
      host.querySelector('label[for="webmcp-param-get_skills-category"]')?.textContent?.trim()
    ).toBe('Categoría');
    expect(
      host
        .querySelector('label[for="webmcp-param-get_skills-expertOnly"] span')
        ?.textContent?.trim()
    ).toBe('Solo nivel experto');
  });

  it('marks unmapped fallback tool descriptions, parameter keys, and enum options with lang="en"', async () => {
    const { WebMcpService } = await import('@core/services/web-mcp.service');
    const webMcpService = TestBed.inject(WebMcpService);
    const originalCatalog = webMcpService.getToolCatalog();
    vi.spyOn(webMcpService, 'getToolCatalog').mockReturnValue([
      ...originalCatalog,
      {
        name: 'custom_experimental_tool',
        description: 'Untranslated English fallback description.',
        readOnly: true,
        annotations: { readOnlyHint: true },
        inputSchema: {
          type: 'object',
          properties: {
            unmappedFlag: { type: 'boolean' },
            unmappedMode: { type: 'string', enum: ['fast', 'deep'] },
            unmappedCount: { type: 'integer', minimum: 1 },
            unmappedQuery: { type: 'string' },
          },
        },
      },
    ]);

    localeService.setLocale('es');
    inspectorService.open({ initialTool: 'custom_experimental_tool' });
    TestBed.flushEffects();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;

    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(
        host.querySelector('[data-testid="webmcp-tool-custom_experimental_tool"]')
      ).toBeTruthy();
    });

    const toolSummary = host.querySelector(
      '[data-testid="webmcp-tool-custom_experimental_tool"] .wm-sum'
    );
    expect(toolSummary?.textContent?.trim()).toBe('Untranslated English fallback description.');
    expect(toolSummary?.getAttribute('lang')).toBe('en');

    const desc = host.querySelector('.wm-desc');
    expect(desc?.textContent?.trim()).toBe('Untranslated English fallback description.');
    expect(desc?.getAttribute('lang')).toBe('en');

    const flagLabel = host.querySelector(
      'label[for="webmcp-param-custom_experimental_tool-unmappedFlag"] span'
    );
    expect(flagLabel?.textContent?.trim()).toBe('unmappedFlag');
    expect(flagLabel?.getAttribute('lang')).toBe('en');

    const modeLabel = host.querySelector(
      'label[for="webmcp-param-custom_experimental_tool-unmappedMode"]'
    );
    expect(modeLabel?.textContent?.trim()).toBe('unmappedMode');
    expect(modeLabel?.getAttribute('lang')).toBe('en');

    const modeOptions = Array.from(
      host.querySelectorAll<HTMLOptionElement>('[data-testid="webmcp-param-unmappedMode"] option')
    );
    expect(
      modeOptions.map((opt) => ({
        value: opt.value,
        label: opt.textContent?.trim(),
        lang: opt.getAttribute('lang'),
      }))
    ).toEqual([
      { value: 'fast', label: 'fast', lang: 'en' },
      { value: 'deep', label: 'deep', lang: 'en' },
    ]);

    const countLabel = host.querySelector(
      'label[for="webmcp-param-custom_experimental_tool-unmappedCount"]'
    );
    expect(countLabel?.textContent?.trim()).toBe('unmappedCount');
    expect(countLabel?.getAttribute('lang')).toBe('en');

    const queryLabel = host.querySelector(
      'label[for="webmcp-param-custom_experimental_tool-unmappedQuery"]'
    );
    expect(queryLabel?.textContent?.trim()).toBe('unmappedQuery');
    expect(queryLabel?.getAttribute('lang')).toBe('en');
  });

  it('tracks isDialogMounted across component mount and destroy', () => {
    expect(inspectorService.isDialogMounted()).toBe(true);
    fixture.destroy();
    expect(inspectorService.isDialogMounted()).toBe(false);
  });

  it('closes the native dialog synchronously before navigating via Go to #contact', async () => {
    inspectorService.open({ initialTool: 'prepare_contact_inquiry' });
    TestBed.flushEffects();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="webmcp-param-navigateToContact"]')).toBeTruthy();
    });

    const callOrder: string[] = [];
    const modalDialogDebug = fixture.debugElement.query((el) => el.name === 'app-modal-dialog')
      ?.componentInstance as { closeImmediately: (blurTrigger?: boolean) => void };
    const closeImmediatelySpy = vi
      .spyOn(modalDialogDebug, 'closeImmediately')
      .mockImplementation(() => {
        callOrder.push('closeImmediately');
      });
    navigateToSectionByIdMock.mockImplementation(() => {
      callOrder.push('navigateToSectionById');
      return true;
    });

    host.querySelector<HTMLButtonElement>('[data-testid="webmcp-run-btn"]')?.click();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="webmcp-go-contact-btn"]')).toBeTruthy();
    });

    host.querySelector<HTMLButtonElement>('[data-testid="webmcp-go-contact-btn"]')?.click();
    fixture.detectChanges();

    expect(closeImmediatelySpy).toHaveBeenCalledWith(true);
    expect(navigateToSectionByIdMock).toHaveBeenCalledWith('contact');
    expect(callOrder).toEqual(['closeImmediately', 'navigateToSectionById']);
    expect(inspectorService.isOpen()).toBe(false);
    expect(inspectorService.restoreFocusOnClose()).toBe(false);
  });

  it('invokes prepare_contact_inquiry without premature navigation and closes synchronously before navigating with resolved params', async () => {
    inspectorService.open({ initialTool: 'prepare_contact_inquiry' });
    TestBed.flushEffects();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="webmcp-param-navigateToContact"]')).toBeTruthy();
    });

    const webMcpService = (
      fixture.componentInstance as unknown as {
        webMcpService: {
          invokeTool: (name: string, input: Record<string, unknown>) => Promise<unknown>;
        };
      }
    ).webMcpService;
    const invokeSpy = vi.spyOn(webMcpService, 'invokeTool');

    const callOrder: string[] = [];
    const modalDialogDebug = fixture.debugElement.query((el) => el.name === 'app-modal-dialog')
      ?.componentInstance as { closeImmediately: (blurTrigger?: boolean) => void };
    const closeImmediatelySpy = vi
      .spyOn(modalDialogDebug, 'closeImmediately')
      .mockImplementation(() => {
        callOrder.push('closeImmediately');
      });
    navigateToSectionByIdMock.mockImplementation(() => {
      callOrder.push('navigateToSectionById');
      return true;
    });

    const topicSelect = host.querySelector<HTMLSelectElement>('[data-testid="webmcp-param-topic"]');
    if (topicSelect) {
      topicSelect.value = 'ai';
      topicSelect.dispatchEvent(new Event('change'));
    }
    const navCheckbox = host.querySelector<HTMLInputElement>(
      '[data-testid="webmcp-param-navigateToContact"]'
    );
    if (navCheckbox) {
      navCheckbox.checked = true;
      navCheckbox.dispatchEvent(new Event('change'));
    }
    fixture.detectChanges();

    host.querySelector<HTMLButtonElement>('[data-testid="webmcp-run-btn"]')?.click();

    await vi.waitFor(() => {
      expect(navigateToSectionByIdMock).toHaveBeenCalledTimes(1);
    });

    expect(invokeSpy).toHaveBeenCalledWith(
      'prepare_contact_inquiry',
      expect.objectContaining({ topic: 'ai', navigateToContact: false })
    );
    expect(closeImmediatelySpy).toHaveBeenCalledWith(true);
    expect(navigateToSectionByIdMock).toHaveBeenCalledWith(
      'contact',
      'smooth',
      undefined,
      'replace',
      undefined,
      { params: { topic: 'ai' } }
    );
    expect(callOrder).toEqual(['closeImmediately', 'navigateToSectionById']);
    expect(inspectorService.isOpen()).toBe(false);
  });

  it('omits dynamic role="status" on catalog loading box and announces via persistent live region', () => {
    const host = fixture.nativeElement as HTMLElement;
    const loadingBox = host.querySelector('[data-testid="webmcp-loading"]');
    expect(loadingBox).toBeTruthy();
    expect(loadingBox?.getAttribute('role')).toBeNull();

    const liveStatus = host.querySelector('[data-testid="webmcp-live-status"]');
    expect(liveStatus?.getAttribute('role')).toBe('status');
    expect(liveStatus?.getAttribute('aria-live')).toBe('polite');
  });

  it('clears stale results, renders a visible role="alert" error, keeps modal open on rejection, and clears on tool switch', async () => {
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

    const webMcpService = (
      fixture.componentInstance as unknown as {
        webMcpService: {
          invokeTool: (name: string, input: Record<string, unknown>) => Promise<unknown>;
        };
      }
    ).webMcpService;
    vi.spyOn(webMcpService, 'invokeTool').mockRejectedValueOnce(new Error('Execution failed'));

    host.querySelector<HTMLButtonElement>('[data-testid="webmcp-run-btn"]')?.click();

    await vi.waitFor(() => {
      fixture.detectChanges();
      const errorAlert = host.querySelector('[data-testid="webmcp-run-error"]');
      expect(errorAlert?.getAttribute('role')).toBe('alert');
      expect(errorAlert?.textContent).toContain('Unable to execute get_projects.');
    });

    expect(host.querySelector('[data-testid="webmcp-json-output"] pre')).toBeNull();
    expect(host.querySelector('[data-testid="webmcp-json-empty"]')).toBeTruthy();
    expect(
      host.querySelector<HTMLButtonElement>('[data-testid="webmcp-copy-json-btn"]')?.disabled
    ).toBe(true);
    expect(host.querySelector('[data-testid="webmcp-live-status"]')?.textContent).toContain(
      'Unable to execute get_projects.'
    );
    expect(inspectorService.isOpen()).toBe(true);

    // Switching tools clears the visible error alert
    host.querySelector<HTMLButtonElement>('[data-testid="webmcp-tool-get_skills"]')?.click();
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="webmcp-run-error"]')).toBeNull();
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
      expect(
        host.querySelector<HTMLButtonElement>('[data-testid="webmcp-copy-json-btn"]')?.disabled
      ).toBe(false);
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
