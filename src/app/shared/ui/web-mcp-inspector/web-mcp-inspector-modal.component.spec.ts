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

    expect(host.querySelector('[data-testid="webmcp-json-output"]')?.textContent?.trim()).toBe('');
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
});
