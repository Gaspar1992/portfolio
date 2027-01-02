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

  it('renders localized tool descriptions for all 6 tools in English and Spanish without leaks', async () => {
    const toolNames = [
      'get_profile_summary',
      'get_experience',
      'get_skills',
      'get_projects',
      'get_contact_channels',
      'prepare_contact_inquiry',
    ];

    inspectorService.open({ initialTool: 'get_projects' });
    TestBed.flushEffects();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelectorAll('button[data-testid^="webmcp-tool-"]').length).toBe(6);
    });

    const enDescriptions = new Map<string, string>();
    for (const toolName of toolNames) {
      host.querySelector<HTMLButtonElement>(`[data-testid="webmcp-tool-${toolName}"]`)?.click();
      fixture.detectChanges();
      const desc =
        host.querySelector('[data-testid="webmcp-selected-description"]')?.textContent?.trim() ??
        '';
      expect(desc.length).toBeGreaterThan(20);
      expect(desc).not.toContain('#contact');
      expect(desc).not.toContain('#projects/');
      expect(desc).not.toContain('slugOrId');
      enDescriptions.set(toolName, desc);
    }

    localeService.setLocale('es');
    fixture.detectChanges();

    for (const toolName of toolNames) {
      host.querySelector<HTMLButtonElement>(`[data-testid="webmcp-tool-${toolName}"]`)?.click();
      fixture.detectChanges();
      const esDesc =
        host.querySelector('[data-testid="webmcp-selected-description"]')?.textContent?.trim() ??
        '';
      expect(esDesc.length).toBeGreaterThan(20);
      expect(esDesc).not.toBe(enDescriptions.get(toolName));
      expect(esDesc).not.toContain('#contact');
      expect(esDesc).not.toContain('#projects/');
      expect(esDesc).not.toContain('slugOrId');
    }
  });

  it('renders localized parameter labels, visible hints with aria-describedby, and localized enum labels in EN and ES', async () => {
    const toolsWithParams: ReadonlyArray<{
      name: string;
      params: readonly string[];
    }> = [
      { name: 'get_experience', params: ['limit'] },
      { name: 'get_skills', params: ['category', 'expertOnly'] },
      { name: 'get_projects', params: ['featured', 'skill', 'slugOrId'] },
      {
        name: 'prepare_contact_inquiry',
        params: ['topic', 'projectSlugOrId', 'navigateToContact'],
      },
    ];

    inspectorService.open({ initialTool: 'get_projects' });
    TestBed.flushEffects();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(host.querySelectorAll('button[data-testid^="webmcp-tool-"]').length).toBe(6);
    });

    for (const locale of ['en', 'es'] as const) {
      localeService.setLocale(locale);
      fixture.detectChanges();

      for (const tool of toolsWithParams) {
        host.querySelector<HTMLButtonElement>(`[data-testid="webmcp-tool-${tool.name}"]`)?.click();
        fixture.detectChanges();

        for (const paramKey of tool.params) {
          const control = host.querySelector<HTMLElement>(
            `[data-testid="webmcp-param-${paramKey}"]`
          );
          expect(control, `${locale} ${tool.name}.${paramKey} control`).toBeTruthy();

          const inputId = control?.getAttribute('id');
          expect(inputId).toBeTruthy();
          const label = host.querySelector<HTMLLabelElement>(`label[for="${inputId}"]`);
          const labelText = label?.textContent?.trim() ?? '';
          expect(labelText.length).toBeGreaterThan(0);
          expect(labelText).not.toBe(paramKey);

          const describedBy = control?.getAttribute('aria-describedby');
          expect(describedBy, `${locale} ${tool.name}.${paramKey} aria-describedby`).toBeTruthy();
          const hintEl = describedBy ? host.querySelector(`#${describedBy}`) : null;
          expect(hintEl?.textContent?.trim().length).toBeGreaterThan(0);
        }
      }

      // Verify prepare_contact_inquiry topic select enum labels & plain-language interactive copy
      const topicSelect = host.querySelector<HTMLSelectElement>(
        '[data-testid="webmcp-param-topic"]'
      );
      const options = Array.from(topicSelect?.options ?? []);
      expect(options.map((opt) => opt.value)).toEqual(['advisory', 'role', 'ai']);
      for (const opt of options) {
        expect(opt.textContent?.trim()).not.toBe(opt.value);
      }

      const noteText =
        host.querySelector('[data-testid="webmcp-interactive-note"]')?.textContent ?? '';
      expect(noteText).not.toContain('navigateToContact');
      expect(noteText).not.toContain('false');
      expect(noteText).not.toContain('#contact');

      host.querySelector<HTMLButtonElement>('[data-testid="webmcp-run-btn"]')?.click();
      await vi.waitFor(() => {
        fixture.detectChanges();
        const goBtnText =
          host.querySelector('[data-testid="webmcp-go-contact-btn"]')?.textContent?.trim() ?? '';
        expect(goBtnText.length).toBeGreaterThan(0);
        expect(goBtnText).not.toContain('#contact');
      });
    }
  });

  it('falls back safely to raw schema metadata for unknown tools and parameters', () => {
    const component = fixture.componentInstance;
    const unknownTool = {
      name: 'future_tool',
      description: 'Future raw tool description.',
      readOnly: true,
      annotations: { readOnlyHint: true },
      inputSchema: { type: 'object', properties: {} },
    };

    expect(component.getToolDescription(unknownTool)).toBe('Future raw tool description.');
    expect(component.getToolSummary(unknownTool)).toBe('Future raw tool description.');
    expect(
      component.getParamLabel({
        key: 'customParam',
        type: 'string',
        description: 'Custom fallback description.',
      })
    ).toBe('customParam');
    expect(
      component.getParamHint({
        key: 'customParam',
        type: 'string',
        description: 'Custom fallback description.',
      })
    ).toBe('Custom fallback description.');
    expect(component.getEnumOptionLabel('customParam', 'raw_token')).toBe('raw_token');
  });
});
