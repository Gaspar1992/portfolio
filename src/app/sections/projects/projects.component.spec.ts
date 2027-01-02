import { signal } from '@angular/core';
import {
  type ComponentFixture,
  DeferBlockBehavior,
  DeferBlockState,
  TestBed,
} from '@angular/core/testing';
import {
  KeyboardNavigationService,
  type LinkedInProfile,
  LOCALE_STORAGE_KEY,
  LocaleService,
  PrintLifecycleService,
  type ProfileProjectBlueprintsMap,
  ProfileService,
  RoleLensService,
  ViewModeService,
  WebMcpInspectorService,
} from '@core';
import { ContactContextService } from '@core/services/contact-context.service';
import { SectionHighlightService } from '@core/services/section-highlight.service';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectsComponent } from './projects.component';

describe('ProjectsComponent', () => {
  let component: ProjectsComponent;
  let fixture: ComponentFixture<ProjectsComponent>;
  let profileService: ProfileService;
  let viewModeService: ViewModeService;
  let localeService: LocaleService;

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
    projects: [
      {
        id: 'proj1',
        name: 'E-commerce Platform',
        featured: true,
        description: 'Full stack e-commerce solution with payment integration.',
        url: 'https://github.com/johndoe/ecommerce',
        technologies: ['Angular', 'Node.js', 'MongoDB', 'Stripe'],
        startDate: '2023-01-01',
        endDate: '2023-06-30',
        preview: {
          src: 'images/projects/angular-helpers-architecture.svg',
          alt: 'E-commerce Architecture Diagram',
          width: 480,
          height: 540,
        },
      },
      {
        id: 'proj2',
        name: 'Task Management App',
        featured: true,
        description: 'Real-time collaborative task management application.',
        url: null,
        technologies: ['React', 'Firebase', 'TypeScript'],
        startDate: '2022-06-01',
        endDate: null,
      },
      {
        id: 'proj3',
        name: 'AI Systems Workflow',
        featured: true,
        description: 'Agentic engineering workflows with MCPs and subagents.',
        url: null,
        associatedWith: 'Applied AI Systems',
        ctaLabel: 'Workflow Case Study',
        technologies: ['AI Workflows', 'MCPs', 'Subagents'],
        startDate: '2021-06-01',
        endDate: null,
      },
      {
        id: 'arch1',
        name: 'Retro University Game',
        featured: false,
        description: 'University retro game developed in Assembly language.',
        url: 'https://www.youtube.com/watch?v=123',
        technologies: ['Assembly', 'Machine Language', 'CPCTelera', 'ExtraTech'],
        startDate: '2017-01-01',
        endDate: '2018-01-01',
      },
    ],
    languages: [],
    contactInfo: {
      email: 'john@example.com',
      website: null,
      github: null,
      twitter: null,
    },
    interests: [],
    honors: [],
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProjectsComponent],
      providers: [
        {
          provide: ProfileService,
          useValue: {
            profile: signal<LinkedInProfile | null>(null),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ProjectsComponent);
    component = fixture.componentInstance;
    profileService = TestBed.inject(ProfileService);
    viewModeService = TestBed.inject(ViewModeService);
    localeService = TestBed.inject(LocaleService);
    viewModeService.theme.set('sepia');
    localeService.setLocale('en');
  });

  afterEach(() => {
    localeService.setLocale('en');
    if (typeof globalThis.localStorage?.removeItem === 'function') {
      localStorage.removeItem(LOCALE_STORAGE_KEY);
    }
    window.history.replaceState({}, '', window.location.pathname);
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should render featured project tabs and display one active tabpanel at a time', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const tablist = fixture.nativeElement.querySelector('[role="tablist"]');
    expect(tablist).toBeTruthy();

    const tabs = fixture.nativeElement.querySelectorAll('[role="tab"]');
    expect(tabs.length).toBe(3);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(tabs[0].getAttribute('aria-controls')).toBe('project-panel-proj1');
    expect(tabs[1].getAttribute('aria-selected')).toBe('false');
    expect(tabs[1].getAttribute('aria-controls')).toBeNull();
    expect(tabs[2].getAttribute('aria-selected')).toBe('false');
    expect(tabs[2].getAttribute('aria-controls')).toBeNull();

    const projectCards = fixture.nativeElement.querySelectorAll('[role="tabpanel"].project-card');
    expect(projectCards.length).toBe(1);
    expect(projectCards[0].getAttribute('aria-labelledby')).toBe('project-tab-proj1');
    expect(projectCards[0].querySelector('h3').textContent).toContain('E-commerce Platform');
  });

  it('should switch active project panel on tab click', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const tabs = fixture.nativeElement.querySelectorAll('[role="tab"]');
    tabs[1].click();
    fixture.detectChanges();

    expect(tabs[0].getAttribute('aria-selected')).toBe('false');
    expect(tabs[0].getAttribute('aria-controls')).toBeNull();
    expect(tabs[1].getAttribute('aria-selected')).toBe('true');
    expect(tabs[1].getAttribute('aria-controls')).toBe('project-panel-proj2');
    expect(tabs[2].getAttribute('aria-controls')).toBeNull();
    const activeHeading = fixture.nativeElement.querySelector('.project-card h3');
    expect(activeHeading.textContent).toContain('Task Management App');
  });

  it('should support ArrowRight, ArrowLeft, Home, and End keyboard navigation on tabs', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const tabs: HTMLButtonElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('[role="tab"]')
    );

    const dispatchKey = (el: HTMLElement, key: string) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      const stopSpy = vi.spyOn(event, 'stopPropagation');
      el.dispatchEvent(event);
      fixture.detectChanges();
      expect(event.defaultPrevented).toBe(true);
      expect(stopSpy).toHaveBeenCalled();
    };

    dispatchKey(tabs[0], 'ArrowRight');
    expect(component.activeTabIndex()).toBe(1);
    expect(tabs[1].getAttribute('aria-selected')).toBe('true');

    dispatchKey(tabs[1], 'End');
    expect(component.activeTabIndex()).toBe(2);
    expect(tabs[2].getAttribute('aria-selected')).toBe('true');

    dispatchKey(tabs[2], 'ArrowRight');
    expect(component.activeTabIndex()).toBe(0);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');

    dispatchKey(tabs[0], 'ArrowLeft');
    expect(component.activeTabIndex()).toBe(2);
    expect(tabs[2].getAttribute('aria-selected')).toBe('true');

    dispatchKey(tabs[2], 'Home');
    expect(component.activeTabIndex()).toBe(0);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
  });

  it('should display project date range in header without duplicating technologies', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const firstCard = fixture.nativeElement.querySelector('.project-card');
    const projectType = firstCard.querySelector('.project-type');
    expect(projectType.textContent).toContain('2023');
    expect(projectType.textContent).not.toContain('Angular');
  });

  it('should sort projects newest first by startDate', () => {
    const unsortedProfile = {
      ...mockProfile,
      projects: [mockProfile.projects[2], mockProfile.projects[1], mockProfile.projects[0]],
    };
    profileService.profile.set(unsortedProfile);
    fixture.detectChanges();

    const tabs = fixture.nativeElement.querySelectorAll('[role="tab"]');
    expect(tabs[0].textContent).toContain('01 · E-commerce Platform');
    expect(tabs[1].textContent).toContain('02 · Task Management App');
    expect(tabs[2].textContent).toContain('03 · AI Systems Workflow');
  });

  it('should render platform-specific sr-only context for project links without aria-label override', () => {
    const youtubeProject = {
      ...mockProfile.projects[0],
      id: 'proj-yt',
      name: 'Retro Game',
      url: 'https://www.youtube.com/watch?v=123',
      startDate: '2024-01-01',
    };
    profileService.profile.set({
      ...mockProfile,
      projects: [youtubeProject, mockProfile.projects[0]],
    });
    fixture.detectChanges();

    const ytLink = fixture.nativeElement.querySelector('.project-links a');
    expect(ytLink.getAttribute('aria-label')).toBeNull();
    expect(ytLink.textContent.trim()).toBe('Watch on YouTube: Retro Game');
    expect(ytLink.querySelector('.sr-only')?.textContent).toBe(': Retro Game');

    const tabs = fixture.nativeElement.querySelectorAll('[role="tab"]');
    tabs[1].click();
    fixture.detectChanges();

    const ghLink = fixture.nativeElement.querySelector('.project-links a');
    expect(ghLink.getAttribute('aria-label')).toBeNull();
    expect(ghLink.textContent.trim()).toBe('Explore on GitHub: E-commerce Platform');
    expect(ghLink.querySelector('.sr-only')?.textContent).toBe(': E-commerce Platform');
  });

  it('should display external link when URL is available and Discuss This Architecture button when null', () => {
    const keyboardNav = TestBed.inject(KeyboardNavigationService);
    const navSpy = vi.spyOn(keyboardNav, 'navigateToSectionById').mockReturnValue(true);

    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const projectLinks = fixture.nativeElement.querySelectorAll('.project-links a');
    expect(projectLinks.length).toBe(1);
    expect(projectLinks[0].getAttribute('href')).toBe('https://github.com/johndoe/ecommerce');
    expect(projectLinks[0].getAttribute('target')).toBe('_blank');

    const tabs = fixture.nativeElement.querySelectorAll('[role="tab"]');
    tabs[1].click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelectorAll('.project-links a').length).toBe(0);
    const discussBtn = fixture.nativeElement.querySelector(
      '[data-testid="project-discuss-btn"]'
    ) as HTMLButtonElement | null;
    expect(discussBtn).toBeTruthy();
    expect(discussBtn?.textContent).toContain('Discuss This Architecture');
    expect(fixture.nativeElement.querySelector('.project-archive-meta')).toBeNull();

    discussBtn?.click();
    expect(navSpy).toHaveBeenCalledWith('contact', 'smooth', undefined, 'push', null, {
      params: {
        project: 'task-management-app',
        layer: null,
        adr: null,
      },
    });
  });

  it('should display project tags with technologies', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const firstCard = fixture.nativeElement.querySelector('.project-card');
    const tags = firstCard.querySelectorAll('.tag-deco');
    expect(tags.length).toBeLessThanOrEqual(4);
  });

  it('should show empty state when no projects', () => {
    const profileNoProjects = { ...mockProfile, projects: [] };
    profileService.profile.set(profileNoProjects);
    fixture.detectChanges();

    const emptyState = fixture.nativeElement.querySelector(
      '[data-testid="projects-empty"][role="status"]'
    );
    expect(emptyState.textContent).toContain('No projects available');
  });

  it('should have correct section id for navigation', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const section = fixture.nativeElement.querySelector('section');
    expect(section.getAttribute('id')).toBe('projects');
  });

  it('should render playbill production number and platform label for active tab', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    let card = fixture.nativeElement.querySelector('.project-card');
    expect(card.querySelector('.playbill-number').textContent).toContain('PROD. 01');
    expect(card.querySelector('.playbill-platform').textContent).toContain('GITHUB');

    const tabs = fixture.nativeElement.querySelectorAll('[role="tab"]');
    tabs[1].click();
    fixture.detectChanges();

    card = fixture.nativeElement.querySelector('.project-card');
    expect(card.querySelector('.playbill-number').textContent).toContain('PROD. 02');
    expect(card.querySelector('.playbill-platform').textContent).toContain('ARCHIVE');
  });

  it('should open and close native dialog lightbox with showModal and restore focus', async () => {
    const origShowModal = HTMLDialogElement.prototype.showModal;
    const origClose = HTMLDialogElement.prototype.close;
    const showModalSpy = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    });
    const closeSpy = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    });
    HTMLDialogElement.prototype.showModal = showModalSpy;
    HTMLDialogElement.prototype.close = closeSpy;

    try {
      profileService.profile.set(mockProfile);
      fixture.detectChanges();

      expect(fixture.nativeElement.querySelector('[data-testid="diagram-lightbox"]')).toBeNull();

      const trigger: HTMLButtonElement = fixture.nativeElement.querySelector(
        '[data-testid="inspect-diagram-btn"]'
      );
      const focusSpy = vi.spyOn(trigger, 'focus');

      trigger.click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(component.isLightboxOpen()).toBe(true);
      expect(showModalSpy).toHaveBeenCalledTimes(1);
      const modalImg: HTMLImageElement | null = fixture.nativeElement.querySelector(
        '[data-testid="diagram-lightbox-image"]'
      );
      expect(modalImg).toBeTruthy();
      expect(modalImg?.getAttribute('alt')).toBe('E-commerce Architecture Diagram');

      const closeBtn: HTMLButtonElement = fixture.nativeElement.querySelector(
        '[data-testid="diagram-lightbox-close"]'
      );
      closeBtn.click();
      fixture.detectChanges();

      expect(component.isLightboxOpen()).toBe(false);
      expect(closeSpy).toHaveBeenCalledTimes(1);
      expect(focusSpy).toHaveBeenCalled();
    } finally {
      HTMLDialogElement.prototype.showModal = origShowModal;
      HTMLDialogElement.prototype.close = origClose;
    }
  });

  it('should keep archive collapsed by default and display date, description, and up to 3 technologies when expanded', async () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const archiveToggle: HTMLButtonElement = fixture.nativeElement.querySelector(
      '[data-testid="projects-archive-toggle"]'
    );
    expect(archiveToggle.getAttribute('aria-expanded')).toBe('false');
    expect(
      fixture.nativeElement.querySelector('[data-testid="projects-archive-panel"]')
    ).toBeNull();

    archiveToggle.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(archiveToggle.getAttribute('aria-expanded')).toBe('true');
    const archiveCard = fixture.nativeElement.querySelector('[data-testid="archive-project-card"]');
    expect(archiveCard).toBeTruthy();
    expect(archiveCard.querySelector('[data-testid="archive-project-date"]').textContent).toContain(
      '2017'
    );
    expect(
      archiveCard.querySelector('[data-testid="archive-project-description"]').textContent
    ).toContain('University retro game');

    const archiveTags = archiveCard.querySelectorAll('[data-testid="archive-project-tags"] li');
    expect(archiveTags.length).toBe(3);
    expect(fixture.nativeElement.querySelectorAll('[role="listitem"]').length).toBe(0);
  });

  it('should switch project preview src between Sepia and Film Noir themes', () => {
    const profileWithNoirPreview: LinkedInProfile = {
      ...mockProfile,
      projects: [
        {
          ...mockProfile.projects[0],
          preview: {
            src: 'images/projects/angular-helpers-architecture.svg',
            srcNoir: 'images/projects/angular-helpers-architecture-noir.svg',
            alt: 'Architecture diagram',
            width: 480,
            height: 540,
          },
        },
      ],
    };

    profileService.profile.set(profileWithNoirPreview);
    fixture.detectChanges();

    const img = fixture.nativeElement.querySelector(
      '[data-testid="project-preview"] img'
    ) as HTMLImageElement;
    expect(img).toBeTruthy();
    expect(img.getAttribute('src')).toBe('images/projects/angular-helpers-architecture.svg');

    viewModeService.theme.set('noir');
    fixture.detectChanges();
    expect(img.getAttribute('src')).toBe('images/projects/angular-helpers-architecture-noir.svg');
    expect(img.classList.contains('diagram-auto-noir')).toBe(false);

    viewModeService.theme.set('sepia');
    fixture.detectChanges();
    expect(img.getAttribute('src')).toBe('images/projects/angular-helpers-architecture.svg');
  });

  it('should fall back to preview.src in Film Noir when srcNoir is not defined', () => {
    const profileWithoutNoirPreview: LinkedInProfile = {
      ...mockProfile,
      projects: [
        {
          ...mockProfile.projects[0],
          preview: {
            src: 'images/projects/fallback-diagram.svg',
            alt: 'Fallback diagram',
            width: 480,
            height: 540,
          },
        },
      ],
    };

    viewModeService.theme.set('noir');
    profileService.profile.set(profileWithoutNoirPreview);
    fixture.detectChanges();

    const img = fixture.nativeElement.querySelector(
      '[data-testid="project-preview"] img'
    ) as HTMLImageElement;
    expect(img).toBeTruthy();
    expect(img.getAttribute('src')).toBe('images/projects/fallback-diagram.svg');
    expect(img.classList.contains('diagram-auto-noir')).toBe(true);
  });

  it('should align blueprint layer, SVG group, and expand button accessible names with visible labels in English and Spanish', async () => {
    const blueprintProfile: LinkedInProfile = {
      ...mockProfile,
      projects: [
        {
          ...mockProfile.projects[0],
          id: 'proj-bp',
          name: 'Angular-helpers',
          blueprintVariant: 'worker-sandbox',
          blueprintSubtitle: 'Worker Isolation',
          defaultLayerId: 'layer-2',
          layers: [
            {
              id: 'layer-1',
              order: 1,
              code: '01',
              title: 'MAIN THREAD FACADE',
              subtitle: 'Non-Blocking Callers',
              decisionId: 'adr-1',
              nodes: [
                { title: 'REGEX FACADE', subtitle: 'Typed Envelope' },
                { title: 'BROWSER ADAPTERS', subtitle: 'SSR-Safe Guards' },
              ],
            },
            {
              id: 'layer-2',
              order: 2,
              code: '02',
              title: 'WEB WORKER SANDBOX',
              subtitle: 'Off-Thread Execution',
              decisionId: 'adr-2',
            },
            {
              id: 'layer-3',
              order: 3,
              code: '03',
              title: 'ERROR CONTRACT',
              subtitle: 'Structured Results',
              decisionId: 'adr-3',
              nodes: [
                { title: 'SAFE RESULT' },
                { title: 'PERMISSION GUARD', subtitle: 'Error Bus' },
              ],
            },
          ],
        },
      ],
    };

    profileService.profile.set(blueprintProfile);
    fixture.detectChanges();

    const svg = fixture.nativeElement.querySelector(
      '[data-testid="blueprint-svg"]'
    ) as SVGSVGElement;
    expect(svg.getAttribute('aria-label')).toBe(
      'Angular-helpers interactive architecture blueprint'
    );

    const layers: SVGGElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('[data-testid="blueprint-layer"]')
    );
    expect(layers.length).toBe(3);

    expect(layers[0].getAttribute('aria-label')).toBe(
      'REGEX FACADE · Typed Envelope · BROWSER ADAPTERS · SSR-Safe Guards · 1 — Layer 01: MAIN THREAD FACADE'
    );
    expect(layers[1].getAttribute('aria-label')).toBe(
      '02 · WEB WORKER SANDBOX · Off-Thread Execution · 2'
    );
    expect(layers[2].getAttribute('aria-label')).toBe(
      'SAFE RESULT · PERMISSION GUARD · Error Bus · 3 — Layer 03: ERROR CONTRACT'
    );
    for (const layerEl of layers) {
      expect(layerEl.getAttribute('aria-label')).not.toContain('undefined');
    }

    const expandBtn = fixture.nativeElement.querySelector(
      'button.blueprint-expand-btn'
    ) as HTMLButtonElement;
    expect(expandBtn.getAttribute('aria-label')).toBeNull();
    expect(expandBtn.textContent?.trim()).toBe(
      'Click any layer to inspect · Expand Blueprint: Angular-helpers'
    );
    expect(expandBtn.querySelector('.sr-only')?.textContent).toBe(': Angular-helpers');

    // Switch to Spanish and verify reactive localized accessible names
    localeService.setLocale('es');
    await localeService.loadCopy();
    fixture.detectChanges();

    expect(svg.getAttribute('aria-label')).toBe(
      'Angular-helpers — plano de arquitectura interactivo'
    );
    expect(layers[0].getAttribute('aria-label')).toBe(
      'REGEX FACADE · Typed Envelope · BROWSER ADAPTERS · SSR-Safe Guards · 1 — Capa 01: MAIN THREAD FACADE'
    );
    expect(layers[1].getAttribute('aria-label')).toBe(
      '02 · WEB WORKER SANDBOX · Off-Thread Execution · 2'
    );
    expect(layers[2].getAttribute('aria-label')).toBe(
      'SAFE RESULT · PERMISSION GUARD · Error Bus · 3 — Capa 03: ERROR CONTRACT'
    );
    expect(expandBtn.getAttribute('aria-label')).toBeNull();
    expect(expandBtn.textContent?.trim()).toBe(
      'Haz clic en cualquier capa para inspeccionar · Ampliar plano: Angular-helpers'
    );
  });

  it('should align legacy diagram-trigger aria-label with visible chip text in English and Spanish', async () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const trigger = fixture.nativeElement.querySelector(
      'button.diagram-trigger'
    ) as HTMLButtonElement;
    const visibleChip = trigger.querySelector('.inspect-diagram-chip')?.textContent?.trim();
    expect(visibleChip).toBe('Inspect Diagram');
    expect(trigger.getAttribute('aria-label')).toBe('Inspect Diagram: E-commerce Platform');
    expect(trigger.getAttribute('aria-label')?.startsWith(visibleChip ?? '')).toBe(true);

    localeService.setLocale('es');
    await localeService.loadCopy();
    fixture.detectChanges();

    const visibleChipEs = trigger.querySelector('.inspect-diagram-chip')?.textContent?.trim();
    expect(visibleChipEs).toBe('Ver Diagrama');
    expect(trigger.getAttribute('aria-label')).toBe('Ver Diagrama: E-commerce Platform');
    expect(trigger.getAttribute('aria-label')?.startsWith(visibleChipEs ?? '')).toBe(true);
  });

  it('should render Systems Foundations Vault header, badges, takeaways, inline emblems, and multiple deduplicated media links', async () => {
    const vaultProfile: LinkedInProfile = {
      ...mockProfile,
      projects: [
        mockProfile.projects[0],
        {
          id: 'proj-001',
          name: 'Tradams - RetroGame',
          featured: false,
          badge: 'Z80 · Amstrad CPC 464',
          description: 'Roguelike dungeon crawler for Amstrad CPC 464.',
          narrative: {
            challenge: '64 KB RAM budget.',
            architecture: 'Z80 assembly with CPCTelera.',
            impact:
              'Byte-level memory budgets translate directly into zero-jank Angular rendering.',
          },
          url: 'https://www.youtube.com/watch?v=Xv-AejgvziU',
          images: [
            'https://www.youtube.com/watch?v=Xv-AejgvziU',
            '',
            'javascript:alert(1)',
            'https://www.youtube.com/watch?v=a5fIzhD71VM',
          ],
          technologies: ['Assembly language', 'Machine language', 'CPCTelera'],
          startDate: '2017-01-01',
          endDate: '2018-01-01',
        },
        {
          id: 'proj-002',
          name: 'Vesper',
          featured: false,
          badge: 'C++ · OpenGL',
          description: 'Third-person 3D rescue game in C++ and OpenGL.',
          narrative: {
            challenge: 'Manual 3D rendering.',
            architecture: 'Custom C++ scene graph.',
            impact:
              'Manual scene-graph control built lasting discipline for GPU-friendly UI composition.',
          },
          url: null,
          images: [],
          associatedWith: "Universitat d'Alacant",
          ctaLabel: 'Academic Archive',
          technologies: ['C++', 'OpenGL'],
          startDate: '2016-09-01',
          endDate: '2017-06-01',
        },
        {
          id: 'proj-003',
          name: 'Dangerous Dave',
          featured: false,
          badge: 'C++ · SFML',
          description: 'Classic platformer recreation in C++ and SFML.',
          narrative: {
            challenge: 'Responsive platformer physics.',
            architecture: 'Deterministic game-loop state machines.',
            impact:
              'Deterministic game-loop state machines mirror predictable frontend state architecture.',
          },
          url: 'https://www.youtube.com/watch?v=ovoS_6A6TxA&index=4',
          images: [],
          ctaLabel: 'Watch on YouTube',
          technologies: ['C++', 'SFML'],
          startDate: '2016-06-01',
          endDate: '2016-07-01',
        },
      ],
    };

    profileService.profile.set(vaultProfile);
    fixture.detectChanges();

    const archiveToggle: HTMLButtonElement = fixture.nativeElement.querySelector(
      '[data-testid="projects-archive-toggle"]'
    );
    expect(archiveToggle.textContent).toContain('Systems Foundations Vault (2016–2018)');
    expect(
      archiveToggle.querySelector('[data-testid="disclosure-subtitle"]')?.textContent
    ).toContain('Low-level systems & graphics foundations');

    archiveToggle.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const archiveCards: HTMLElement[] = Array.from(
      fixture.nativeElement.querySelectorAll('[data-testid="archive-project-card"]')
    );
    expect(archiveCards.length).toBe(3);

    // Card 1: Tradams - RetroGame (two deduplicated YouTube demo links + badge + takeaway + emblem)
    const tradamsCard = archiveCards[0];
    expect(tradamsCard.querySelector('[data-testid="archive-project-emblem"]')).toBeTruthy();
    expect(
      tradamsCard.querySelector('[data-testid="archive-project-badge"]')?.textContent?.trim()
    ).toBe('Z80 · Amstrad CPC 464');
    expect(
      tradamsCard.querySelector('[data-testid="archive-project-takeaway"]')?.textContent?.trim()
    ).toBe('Byte-level memory budgets translate directly into zero-jank Angular rendering.');
    const tradamsLinks: HTMLAnchorElement[] = Array.from(
      tradamsCard.querySelectorAll('[data-testid="project-link"]')
    );
    expect(tradamsLinks.length).toBe(2);
    expect(tradamsLinks[0].getAttribute('href')).toBe(
      'https://www.youtube.com/watch?v=Xv-AejgvziU'
    );
    expect(tradamsLinks[0].textContent).toContain('Watch Demo 1');
    expect(tradamsLinks[0].querySelector('.sr-only')?.textContent).toBe(': Tradams - RetroGame');
    expect(tradamsLinks[1].getAttribute('href')).toBe(
      'https://www.youtube.com/watch?v=a5fIzhD71VM'
    );
    expect(tradamsLinks[1].textContent).toContain('Watch Demo 2');
    expect(tradamsLinks[1].querySelector('.sr-only')?.textContent).toBe(': Tradams - RetroGame');

    // Card 2: Vesper (no URLs -> academic archive fallback label)
    const vesperCard = archiveCards[1];
    expect(vesperCard.querySelector('[data-testid="archive-project-emblem"]')).toBeTruthy();
    expect(
      vesperCard.querySelector('[data-testid="archive-project-badge"]')?.textContent?.trim()
    ).toBe('C++ · OpenGL');
    expect(
      vesperCard.querySelector('[data-testid="archive-project-takeaway"]')?.textContent?.trim()
    ).toContain('Manual scene-graph control');
    expect(vesperCard.querySelectorAll('[data-testid="project-link"]').length).toBe(0);
    expect(
      vesperCard.querySelector('[data-testid="project-archive-badge"]')?.textContent?.trim()
    ).toBe("Academic Archive · Universitat d'Alacant");

    // Card 3: Dangerous Dave (single URL -> Watch on YouTube CTA)
    const daveCard = archiveCards[2];
    expect(daveCard.querySelector('[data-testid="archive-project-emblem"]')).toBeTruthy();
    expect(
      daveCard.querySelector('[data-testid="archive-project-badge"]')?.textContent?.trim()
    ).toBe('C++ · SFML');
    const daveLinks: HTMLAnchorElement[] = Array.from(
      daveCard.querySelectorAll('[data-testid="project-link"]')
    );
    expect(daveLinks.length).toBe(1);
    expect(daveLinks[0].textContent).toContain('Watch on YouTube');
  });

  it('should store structured IDs in ContactContextService and format briefs identically for EN and ES', async () => {
    const contactContextService = TestBed.inject(ContactContextService);
    const keyboardNav = TestBed.inject(KeyboardNavigationService);
    vi.spyOn(keyboardNav, 'navigateToSectionById').mockReturnValue(true);

    const projectWithBlueprint: LinkedInProfile['projects'][number] = {
      ...mockProfile.projects[1],
      id: 'proj-bp',
      name: 'Blueprint System',
      layers: [
        {
          id: 'bp-layer-1',
          order: 1,
          code: 'L1',
          title: 'Core Layer',
          subtitle: 'Core',
          decisionId: 'bp-adr-1',
        },
      ],
      decisions: [
        {
          id: 'bp-adr-1',
          layerId: 'bp-layer-1',
          code: 'ADR-01',
          title: 'Isolated Core',
          context: 'Context',
          decision: 'Keep core pure.',
          tradeoff: 'More boilerplate.',
          alternatives: ['Coupled'],
          evidence: 'Tests',
        },
      ],
    };

    profileService.profile.set({
      ...mockProfile,
      projects: [projectWithBlueprint],
    });
    fixture.detectChanges();

    component.discussArchitecture(projectWithBlueprint);

    expect(contactContextService.selection()).toEqual({
      projectId: 'proj-bp',
      layerId: 'bp-layer-1',
      adrId: 'bp-adr-1',
    });
    expect(contactContextService.context()?.briefText).toBe(
      component.buildArchitectureBrief(projectWithBlueprint)
    );

    localeService.locale.set('es');
    await localeService.loadCopy();
    expect(component.buildArchitectureBrief(projectWithBlueprint)).toContain(
      'Compromiso: More boilerplate.'
    );
    expect(contactContextService.context()?.briefText).toBe(
      component.buildArchitectureBrief(projectWithBlueprint)
    );
  });

  it('should render featured project card headings in exact DOM order H3, H4, H4 with project title first', () => {
    const projectWithBlueprintArtifactsAndAdr: LinkedInProfile['projects'][number] = {
      ...mockProfile.projects[0],
      id: 'proj-heading-order',
      name: 'Angular-helpers',
      blueprintVariant: 'worker-sandbox',
      blueprintSubtitle: 'Worker Isolation',
      defaultLayerId: 'layer-1',
      layers: [
        {
          id: 'layer-1',
          order: 1,
          code: '01',
          title: 'MAIN THREAD FACADE',
          subtitle: 'Non-Blocking Callers',
          decisionId: 'adr-01',
        },
      ],
      decisions: [
        {
          id: 'adr-01',
          layerId: 'layer-1',
          code: 'ADR-01',
          title: 'Thin Angular Injection Facade',
          context: 'Keep Angular bindings lightweight.',
          decision: 'Delegate execution to worker engine.',
          tradeoff: 'Requires message serialization.',
          alternatives: ['Main thread execution'],
          evidence: 'Unit test suite',
        },
      ],
      artifacts: [
        {
          label: 'npm Package',
          summary: 'Published Angular helpers library.',
          url: 'https://www.npmjs.com/package/angular-helpers',
        },
      ],
    };

    profileService.profile.set({
      ...mockProfile,
      projects: [projectWithBlueprintArtifactsAndAdr],
    });
    fixture.detectChanges();

    const card = fixture.nativeElement.querySelector('article.project-card') as HTMLElement;
    expect(card).toBeTruthy();

    const headings: HTMLElement[] = Array.from(card.querySelectorAll('h1, h2, h3, h4, h5, h6'));
    expect(headings.map((el) => el.tagName)).toEqual(['H3', 'H4', 'H4']);
    expect(headings[0].getAttribute('data-testid')).toBe('project-name');
    expect(headings[0].textContent?.trim()).toBe('Angular-helpers');
    expect(headings[1].classList.contains('artifacts-dossier-title')).toBe(true);
    expect(headings[2].classList.contains('adr-title')).toBe(true);

    // Edge case: omitting artifacts preserves valid H3 -> H4 heading order
    profileService.profile.set({
      ...mockProfile,
      projects: [{ ...projectWithBlueprintArtifactsAndAdr, artifacts: [] }],
    });
    fixture.detectChanges();

    const headingsWithoutArtifacts: HTMLElement[] = Array.from(
      card.querySelectorAll('h1, h2, h3, h4, h5, h6')
    );
    expect(headingsWithoutArtifacts.map((el) => el.tagName)).toEqual(['H3', 'H4']);
    expect(headingsWithoutArtifacts[0].getAttribute('data-testid')).toBe('project-name');
    expect(headingsWithoutArtifacts[1].classList.contains('adr-title')).toBe(true);
  });

  it('should not instantiate archive grid or lightbox dialog on initial render until triggered', async () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('app-project-archive-grid')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="archive-project-card"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('app-project-lightbox-modal')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-testid="diagram-lightbox"]')).toBeNull();
  });

  it('should close deferred lightbox on Escape key and restore focus to the trigger button', async () => {
    const origShowModal = HTMLDialogElement.prototype.showModal;
    const origClose = HTMLDialogElement.prototype.close;
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    });
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    });

    try {
      profileService.profile.set(mockProfile);
      fixture.detectChanges();

      const trigger: HTMLButtonElement = fixture.nativeElement.querySelector(
        '[data-testid="inspect-diagram-btn"]'
      );
      const focusSpy = vi.spyOn(trigger, 'focus');

      trigger.click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(component.isLightboxOpen()).toBe(true);

      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
      fixture.detectChanges();

      expect(component.isLightboxOpen()).toBe(false);
      expect(focusSpy).toHaveBeenCalled();
    } finally {
      HTMLDialogElement.prototype.showModal = origShowModal;
      HTMLDialogElement.prototype.close = origClose;
    }
  });

  it('should close deferred lightbox without restoring trigger focus and navigate to contact on Discuss Architecture click', async () => {
    const origShowModal = HTMLDialogElement.prototype.showModal;
    const origClose = HTMLDialogElement.prototype.close;
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    });
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    });

    try {
      const keyboardNav = TestBed.inject(KeyboardNavigationService);
      const contactContextService = TestBed.inject(ContactContextService);
      const navSpy = vi.spyOn(keyboardNav, 'navigateToSectionById').mockReturnValue(true);

      const blueprintProject: LinkedInProfile['projects'][number] = {
        ...mockProfile.projects[1],
        id: 'proj-bp-modal',
        name: 'Modal Blueprint System',
        layers: [
          {
            id: 'layer-1',
            order: 1,
            code: '01',
            title: 'Core Layer',
            subtitle: 'Core',
            decisionId: 'adr-1',
          },
        ],
        decisions: [
          {
            id: 'adr-1',
            layerId: 'layer-1',
            code: 'ADR-01',
            title: 'Core Decision',
            context: 'Context',
            decision: 'Keep pure.',
            tradeoff: 'Boilerplate.',
            alternatives: ['Coupled'],
            evidence: 'Tests',
          },
        ],
      };

      profileService.profile.set({ ...mockProfile, projects: [blueprintProject] });
      fixture.detectChanges();

      const trigger: HTMLButtonElement = fixture.nativeElement.querySelector(
        '[data-testid="inspect-diagram-btn"]'
      );
      const focusSpy = vi.spyOn(trigger, 'focus');

      trigger.click();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      const discussBtn: HTMLButtonElement = fixture.nativeElement.querySelector(
        '[data-testid="lightbox-discuss-btn"]'
      );
      expect(discussBtn).toBeTruthy();

      discussBtn.click();
      fixture.detectChanges();

      expect(component.isLightboxOpen()).toBe(false);
      expect(focusSpy).not.toHaveBeenCalled();
      expect(navSpy).toHaveBeenCalledWith('contact', 'smooth', undefined, 'push', null, {
        params: {
          project: 'modal-blueprint-system',
          layer: 'layer-1',
          adr: 'ADR-01',
        },
      });
      expect(contactContextService.selection()).toEqual({
        projectId: 'proj-bp-modal',
        layerId: 'layer-1',
        adrId: 'adr-1',
      });
    } finally {
      HTMLDialogElement.prototype.showModal = origShowModal;
      HTMLDialogElement.prototype.close = origClose;
    }
  });

  it('should auto-expand archive panel and load deferred archive grid when an archived project is highlighted', async () => {
    const highlightService = TestBed.inject(SectionHighlightService);
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    expect(component.archiveExpanded()).toBe(false);
    expect(fixture.nativeElement.querySelector('app-project-archive-grid')).toBeNull();

    highlightService.highlightedProjectIds.set(new Set(['arch1']));
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.archiveExpanded()).toBe(true);
    const highlightedCard = fixture.nativeElement.querySelector(
      '#project-item-arch1.is-highlighted'
    );
    expect(highlightedCard).toBeTruthy();
  });

  it('should hydrate layer, ADR, and subnode from unified hash params and tolerate invalid params safely', async () => {
    const keyboardNav = TestBed.inject(KeyboardNavigationService);
    const projectWithLayers: LinkedInProfile['projects'][number] = {
      ...mockProfile.projects[0],
      id: 'proj-ai',
      slug: 'ai-systems-mcps',
      name: 'AI Systems & MCPs',
      defaultLayerId: 'ai-layer-1',
      layers: [
        {
          id: 'ai-layer-1',
          order: 1,
          code: '01',
          title: 'Rules',
          subtitle: 'Sub',
          decisionId: 'ai-adr-01',
          nodes: [
            { title: 'ANGULAR SKILLS', subtitle: 'Rules' },
            { title: 'A11Y RULES', subtitle: 'WCAG' },
          ],
        },
        {
          id: 'ai-layer-2',
          order: 2,
          code: '02',
          title: 'Orchestration',
          subtitle: 'Sub',
          decisionId: 'ai-adr-02',
        },
      ],
      decisions: [
        {
          id: 'ai-adr-01',
          layerId: 'ai-layer-1',
          code: 'ADR-01',
          title: 'Rules Decision',
          context: 'Ctx',
          decision: 'Dec 1',
          tradeoff: 'Trade 1',
          alternatives: [],
          evidence: 'Ev 1',
        },
        {
          id: 'ai-adr-02',
          layerId: 'ai-layer-2',
          code: 'ADR-02',
          title: 'Orchestration Decision',
          context: 'Ctx',
          decision: 'Dec 2',
          tradeoff: 'Trade 2',
          alternatives: [],
          evidence: 'Ev 2',
        },
      ],
    };

    // Set hash before profile loads (simulates @defer / async profile hydration)
    keyboardNav.setSectionHashState(
      'projects',
      'ai-systems-mcps',
      { layer: 'ai-layer-1', adr: 'ADR-01', node: '1' },
      'replace'
    );
    profileService.profile.set({ ...mockProfile, projects: [projectWithLayers] });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.getActiveLayer(projectWithLayers)?.id).toBe('ai-layer-1');
    expect(component.getActiveDecision(projectWithLayers)?.code).toBe('ADR-01');
    expect(component.getActiveNode(projectWithLayers)).toEqual({
      layerId: 'ai-layer-1',
      nodeIndex: 1,
    });
    expect(fixture.nativeElement.querySelector('[data-testid="adr-copy-link"]')).toBeNull();
    expect(
      fixture.nativeElement.querySelector('[data-testid="blueprint-node-copy-link"]')
    ).toBeNull();

    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const projectCopyBtn = fixture.nativeElement.querySelector(
      '[data-testid="project-copy-link"]'
    ) as HTMLButtonElement | null;
    expect(projectCopyBtn).toBeTruthy();
    expect(projectCopyBtn?.getAttribute('title')).toBe('Copy link to AI Systems & MCPs');
    expect(projectCopyBtn?.getAttribute('aria-label')).toBe('Copy link to AI Systems & MCPs');

    const adrCopyBtn = fixture.nativeElement.querySelector(
      '[data-testid="project-adr-copy-link"]'
    ) as HTMLButtonElement | null;
    expect(adrCopyBtn).toBeTruthy();
    expect(adrCopyBtn?.getAttribute('title')).toBe(
      'Copy link to AI Systems & MCPs · ADR-01 · A11Y RULES'
    );
    expect(adrCopyBtn?.getAttribute('aria-label')).toBe(
      'Copy link to AI Systems & MCPs · ADR-01 · A11Y RULES'
    );

    localeService.locale.set('es');
    fixture.detectChanges();
    expect(projectCopyBtn?.getAttribute('title')).toBe('Copiar enlace a AI Systems & MCPs');
    expect(adrCopyBtn?.getAttribute('title')).toBe(
      'Copiar enlace a AI Systems & MCPs · ADR-01 · A11Y RULES'
    );

    projectCopyBtn?.click();
    await Promise.resolve();
    expect(writeText).toHaveBeenCalledTimes(1);
    const copiedProjectUrl = new URL(writeText.mock.calls[0][0] as string);
    expect(copiedProjectUrl.searchParams.get('lang')).toBe('es');
    expect(copiedProjectUrl.hash).toBe('#projects/ai-systems-mcps');

    adrCopyBtn?.click();
    await Promise.resolve();
    expect(writeText).toHaveBeenCalledTimes(2);
    const copiedNodeUrl = new URL(writeText.mock.calls[1][0] as string);
    expect(copiedNodeUrl.searchParams.get('lang')).toBe('es');
    expect(copiedNodeUrl.hash).toBe('#projects/ai-systems-mcps?layer=ai-layer-1&adr=ADR-01&node=1');

    // Clearing the selected subnode drops node from ADR copy URL and label while header stays clean
    component.selectNode('proj-ai', null);
    fixture.detectChanges();
    expect(projectCopyBtn?.getAttribute('aria-label')).toBe('Copiar enlace a AI Systems & MCPs');
    expect(adrCopyBtn?.getAttribute('aria-label')).toBe(
      'Copiar enlace a AI Systems & MCPs · ADR-01'
    );
    adrCopyBtn?.click();
    await Promise.resolve();
    expect(writeText).toHaveBeenCalledTimes(3);
    const copiedAdrUrl = new URL(writeText.mock.calls[2][0] as string);
    expect(copiedAdrUrl.searchParams.get('lang')).toBe('es');
    expect(copiedAdrUrl.hash).toBe('#projects/ai-systems-mcps?layer=ai-layer-1&adr=ADR-01');

    // Opening lightbox renders a single context-aware copy button with active node included
    component.selectNode('proj-ai', { layerId: 'ai-layer-1', nodeIndex: 1 });
    component.openLightbox(projectWithLayers, null);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelector('[data-testid="lightbox-node-copy-link"]')
    ).toBeNull();
    const lightboxCopyBtn = fixture.nativeElement.querySelector(
      '[data-testid="lightbox-adr-copy-link"]'
    ) as HTMLButtonElement | null;
    expect(lightboxCopyBtn).toBeTruthy();
    expect(lightboxCopyBtn?.getAttribute('title')).toBe(
      'Copiar enlace a AI Systems & MCPs · ADR-01 · A11Y RULES'
    );
    lightboxCopyBtn?.click();
    await Promise.resolve();
    expect(writeText).toHaveBeenCalledTimes(4);
    const copiedLightboxUrl = new URL(writeText.mock.calls[3][0] as string);
    expect(copiedLightboxUrl.searchParams.get('lang')).toBe('es');
    expect(copiedLightboxUrl.hash).toBe(
      '#projects/ai-systems-mcps?layer=ai-layer-1&adr=ADR-01&node=1'
    );
    component.closeLightbox(false);
    localeService.locale.set('en');
    fixture.detectChanges();

    // Selecting layer 2 updates hash state cleanly
    component.selectLayer('proj-ai', 'ai-layer-2');
    fixture.detectChanges();
    expect(keyboardNav.activeHashParams()).toEqual({ layer: 'ai-layer-2', adr: 'ADR-02' });

    // Invalid params fall back to default layer without errors
    keyboardNav.setSectionHashState(
      'projects',
      'ai-systems-mcps',
      { layer: 'non-existent', adr: 'ADR-99', node: '99' },
      'replace'
    );
    fixture.detectChanges();
    expect(component.getActiveLayer(projectWithLayers)?.id).toBe('ai-layer-1');
    expect(component.getActiveDecision(projectWithLayers)?.code).toBe('ADR-01');
    expect(component.getActiveNode(projectWithLayers)).toBeNull();
  });

  it('should copy plain #projects/<slug> for static featured projects without an interactive blueprint', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const staticProject: LinkedInProfile['projects'][number] = {
      ...mockProfile.projects[0],
      id: 'proj-static',
      slug: 'static-showcase',
      name: 'Static Showcase',
      layers: undefined,
      decisions: undefined,
    };

    profileService.profile.set({ ...mockProfile, projects: [staticProject] });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.buildProjectHashParams(staticProject)).toEqual({});
    const copyBtn = fixture.nativeElement.querySelector(
      '[data-testid="project-copy-link"]'
    ) as HTMLButtonElement | null;
    expect(copyBtn).toBeTruthy();
    expect(copyBtn?.getAttribute('title')).toBe('Copy link to Static Showcase');

    copyBtn?.click();
    await Promise.resolve();
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(new URL(writeText.mock.calls[0][0] as string).hash).toBe('#projects/static-showcase');
  });

  it('should copy clean #projects/<slug> when an interactive project has blueprint layers but no decisions', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const layersOnlyProject: LinkedInProfile['projects'][number] = {
      ...mockProfile.projects[0],
      id: 'proj-layers-only',
      slug: 'layers-only-showcase',
      name: 'Layers Only Showcase',
      layers: [
        {
          id: 'layer-1',
          order: 1,
          code: 'L1',
          title: 'Runtime Layer',
          subtitle: 'Core runtime',
          decisionId: 'adr-missing',
          nodes: [{ title: 'SHELL', subtitle: 'App shell' }],
        },
      ],
      decisions: [],
    };

    profileService.profile.set({ ...mockProfile, projects: [layersOnlyProject] });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[data-testid="project-adr-panel"]')).toBeNull();
    const copyBtn = fixture.nativeElement.querySelector(
      '[data-testid="project-copy-link"]'
    ) as HTMLButtonElement | null;
    expect(copyBtn).toBeTruthy();
    expect(copyBtn?.getAttribute('aria-label')).toBe('Copy link to Layers Only Showcase');

    copyBtn?.click();
    await Promise.resolve();
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(new URL(writeText.mock.calls[0][0] as string).hash).toBe(
      '#projects/layers-only-showcase'
    );
  });

  it('should expand and highlight archived project when deep-linked via #projects/<archived-slug>', async () => {
    const keyboardNav = TestBed.inject(KeyboardNavigationService);
    const archivedProject: LinkedInProfile['projects'][number] = {
      ...mockProfile.projects[0],
      id: 'proj-001',
      name: 'Tradams - RetroGame',
      featured: false,
    };

    profileService.profile.set({
      ...mockProfile,
      projects: [mockProfile.projects[0], archivedProject],
    });
    keyboardNav.setSectionHashState('projects', 'tradams-retrogame', null, 'replace');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.archiveExpanded()).toBe(true);
    expect(component.isHighlighted('proj-001')).toBe(true);
    expect(
      fixture.nativeElement.querySelector('[data-testid="archive-project-copy-link"]')
    ).toBeTruthy();
  });

  it('should render all featured projects, static tech tags, and expanded archive during print and restore state after print', async () => {
    profileService.profile.set({
      ...mockProfile,
      skills: [
        { name: 'Angular', expert: true },
        { name: 'TypeScript', expert: true },
      ],
    });
    fixture.detectChanges();

    // Initially tab 1 is selected and archive is collapsed
    component.selectTab(1);
    fixture.detectChanges();
    expect(component.activeTabIndex()).toBe(1);
    expect(component.archiveExpanded()).toBe(false);
    expect(fixture.nativeElement.querySelectorAll('[data-testid="project-card"]').length).toBe(1);
    expect(fixture.nativeElement.querySelector('app-project-archive-grid')).toBeNull();

    // Enter print mode via input binding
    fixture.componentRef.setInput('isPrinting', true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const printedCards = fixture.nativeElement.querySelectorAll('[data-testid="project-card"]');
    expect(printedCards.length).toBe(3);
    expect(fixture.nativeElement.querySelectorAll('.project-skill-btn').length).toBe(0);
    expect(
      fixture.nativeElement.querySelectorAll('[data-testid="project-static-tag"]').length
    ).toBe(10);
    expect(fixture.nativeElement.querySelector('app-project-archive-grid')).toBeTruthy();
    expect(
      fixture.nativeElement.querySelectorAll('[data-testid="archive-project-card"]').length
    ).toBe(1);
    // Underlying archiveExpanded state remains unmutated
    expect(component.archiveExpanded()).toBe(false);

    // Exit print mode
    fixture.componentRef.setInput('isPrinting', false);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.activeTabIndex()).toBe(1);
    expect(component.archiveExpanded()).toBe(false);
    const restoredCards = fixture.nativeElement.querySelectorAll(
      '[role="tabpanel"][data-testid="project-card"]'
    );
    expect(restoredCards.length).toBe(1);
    expect(restoredCards[0].querySelector('h3').textContent).toContain('Task Management App');
    expect(fixture.nativeElement.querySelector('app-project-archive-grid')).toBeNull();
  });

  it('should expand all ADRs for featured projects during print and restore single active ADR after print', async () => {
    const projectWithDecisions: LinkedInProfile['projects'][number] = {
      ...mockProfile.projects[0],
      id: 'proj-adr-print',
      name: 'Angular Helpers',
      featured: true,
      decisions: [
        {
          id: 'adr-01',
          layerId: 'layer-1',
          code: 'ADR-01',
          title: 'Facade Boundary',
          context: 'Keep main thread responsive.',
          decision: 'Expose typed facade.',
          tradeoff: 'Serialization overhead.',
          alternatives: ['Inline execution'],
          evidence: 'Unit suite.',
          evidenceUrl: 'https://github.com/Gaspar1992/angular-helpers',
        },
        {
          id: 'adr-02',
          layerId: 'layer-2',
          code: 'ADR-02',
          title: 'Worker Sandbox',
          context: 'Isolate regex evaluation.',
          decision: 'Run in cancellable worker.',
          tradeoff: 'Worker startup cost.',
          alternatives: ['Main thread timeout'],
          evidence: 'Benchmark logs.',
        },
      ],
    };

    profileService.profile.set({
      ...mockProfile,
      projects: [projectWithDecisions],
    });
    fixture.detectChanges();

    expect(
      fixture.nativeElement.querySelectorAll(
        '[data-testid="project-adr-panel"] [data-testid="adr-body"]'
      ).length
    ).toBe(1);

    fixture.componentRef.setInput('isPrinting', true);
    fixture.detectChanges();

    const expandedBodies = Array.from(
      fixture.nativeElement.querySelectorAll(
        '[data-testid="project-adr-panel"] [data-testid="adr-body"]'
      )
    ) as HTMLElement[];
    expect(expandedBodies).toHaveLength(2);
    expect(expandedBodies.every((el) => el.getAttribute('role') === null)).toBe(true);
    expect(
      fixture.nativeElement.querySelectorAll('[data-testid="adr-evidence-print-url"]').length
    ).toBe(1);

    fixture.componentRef.setInput('isPrinting', false);
    fixture.detectChanges();

    const restoredBodies = Array.from(
      fixture.nativeElement.querySelectorAll(
        '[data-testid="project-adr-panel"] [data-testid="adr-body"]'
      )
    ) as HTMLElement[];
    expect(restoredBodies).toHaveLength(1);
    expect(restoredBodies[0].getAttribute('role')).toBe('tabpanel');
  });

  it('should select featured project and hydrate blueprint params from legacy #projects?project=<slug>', async () => {
    const keyboardNav = TestBed.inject(KeyboardNavigationService);
    const secondProject: LinkedInProfile['projects'][number] = {
      ...mockProfile.projects[0],
      id: 'proj-ai',
      name: 'AI Systems & MCPs',
      slug: 'ai-systems-mcps',
      featured: true,
      startDate: '2024-01-01',
      blueprintVariant: 'agentic-mcp',
      layers: [
        {
          id: 'ai-layer-1',
          order: 1,
          code: '01',
          title: 'Skills',
          subtitle: 'Skills summary',
          decisionId: 'adr-1',
          nodes: [
            { title: 'Node A', detail: 'Detail A' },
            { title: 'Node B', detail: 'Detail B' },
          ],
        },
      ],
      decisions: [
        {
          id: 'adr-1',
          layerId: 'ai-layer-1',
          code: 'ADR-01',
          title: 'Skills Decision',
          context: 'Ctx',
          decision: 'Dec',
          tradeoff: 'Trade',
          alternatives: [],
          evidence: 'Ev',
        },
      ],
    };
    const firstProject: LinkedInProfile['projects'][number] = {
      ...mockProfile.projects[0],
      id: 'proj-first',
      name: 'Angular-helpers',
      slug: 'angular-helpers',
      featured: true,
      startDate: '2025-01-01',
    };

    profileService.profile.set({
      ...mockProfile,
      projects: [firstProject, secondProject],
    });
    keyboardNav.setSectionHashState(
      'projects',
      null,
      { project: 'ai-systems-mcps', layer: 'ai-layer-1', adr: 'ADR-01', node: '1' },
      'replace'
    );
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.selectedTabIndex()).toBe(1);
    expect(component.activeFeaturedProject()?.id).toBe('proj-ai');
    expect(component.getActiveLayer(secondProject)?.id).toBe('ai-layer-1');
    expect(component.getActiveDecision(secondProject)?.code).toBe('ADR-01');
    expect(component.getActiveNode(secondProject)).toEqual({
      layerId: 'ai-layer-1',
      nodeIndex: 1,
    });
  });

  it('should prefer subPath over params.project when both are present in #projects hash', async () => {
    const keyboardNav = TestBed.inject(KeyboardNavigationService);
    const firstProject: LinkedInProfile['projects'][number] = {
      ...mockProfile.projects[0],
      id: 'proj-first',
      name: 'Angular-helpers',
      slug: 'angular-helpers',
      featured: true,
      startDate: '2025-01-01',
    };
    const secondProject: LinkedInProfile['projects'][number] = {
      ...mockProfile.projects[0],
      id: 'proj-second',
      name: 'Angular & Nx Platform',
      slug: 'angular-nx-platform',
      featured: true,
      startDate: '2024-06-01',
    };
    const thirdProject: LinkedInProfile['projects'][number] = {
      ...mockProfile.projects[0],
      id: 'proj-third',
      name: 'AI Systems & MCPs',
      slug: 'ai-systems-mcps',
      featured: true,
      startDate: '2024-01-01',
    };

    profileService.profile.set({
      ...mockProfile,
      projects: [firstProject, secondProject, thirdProject],
    });
    keyboardNav.setSectionHashState(
      'projects',
      'angular-nx-platform',
      { project: 'ai-systems-mcps' },
      'replace'
    );
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.selectedTabIndex()).toBe(1);
    expect(component.activeFeaturedProject()?.id).toBe('proj-second');
  });

  it('should expand and highlight archived project from legacy #projects?project=<archived-slug>', async () => {
    const keyboardNav = TestBed.inject(KeyboardNavigationService);
    const archivedProject: LinkedInProfile['projects'][number] = {
      ...mockProfile.projects[0],
      id: 'proj-001',
      name: 'Tradams - RetroGame',
      featured: false,
    };

    profileService.profile.set({
      ...mockProfile,
      projects: [mockProfile.projects[0], archivedProject],
    });
    keyboardNav.setSectionHashState('projects', null, { project: 'tradams-retrogame' }, 'replace');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.archiveExpanded()).toBe(true);
    expect(component.isHighlighted('proj-001')).toBe(true);
  });

  it('should ignore empty or unknown params.project without changing default tab or expanding archive', async () => {
    const keyboardNav = TestBed.inject(KeyboardNavigationService);
    const archivedProject: LinkedInProfile['projects'][number] = {
      ...mockProfile.projects[0],
      id: 'proj-001',
      name: 'Tradams - RetroGame',
      featured: false,
    };

    profileService.profile.set({
      ...mockProfile,
      projects: [mockProfile.projects[0], archivedProject],
    });

    keyboardNav.setSectionHashState('projects', null, { project: '   ' }, 'replace');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.selectedTabIndex()).toBe(0);
    expect(component.archiveExpanded()).toBe(false);

    keyboardNav.setSectionHashState('projects', null, { project: 'unknown-slug' }, 'replace');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(component.selectedTabIndex()).toBe(0);
    expect(component.archiveExpanded()).toBe(false);
    expect(component.isHighlighted('proj-001')).toBe(false);
  });

  it('should partition featured: true into featuredProjects and both featured: false and undefined into archivedProjects without dropping projects', () => {
    const featuredTrue: LinkedInProfile['projects'][number] = {
      id: 'proj-true',
      name: 'Featured True Production',
      description: 'Curated showcase',
      url: null,
      technologies: ['Angular'],
      startDate: '2026-01-01',
      endDate: null,
      featured: true,
    };
    const featuredFalse: LinkedInProfile['projects'][number] = {
      id: 'proj-false',
      name: 'Featured False Archive',
      description: 'Archived work',
      url: null,
      technologies: ['C++'],
      startDate: '2024-01-01',
      endDate: null,
      featured: false,
    };
    const featuredUndefined: LinkedInProfile['projects'][number] = {
      id: 'proj-undef',
      name: 'Unenriched Synced Project',
      description: 'Synced without featured flag',
      url: null,
      technologies: ['TypeScript'],
      startDate: '2025-01-01',
      endDate: null,
    };

    profileService.profile.set({
      ...mockProfile,
      projects: [featuredTrue, featuredFalse, featuredUndefined],
    });
    fixture.detectChanges();

    expect(component.featuredProjects().map((p) => p.id)).toEqual(['proj-true']);
    expect(component.archivedProjects().map((p) => p.id)).toEqual(['proj-undef', 'proj-false']);
    expect(component.featuredProjects().length + component.archivedProjects().length).toBe(3);
  });

  it('should resolve archive emblems from project fingerprints rather than hardcoded proj-001/proj-002 IDs', async () => {
    const vaultProfile: LinkedInProfile = {
      ...mockProfile,
      projects: [
        mockProfile.projects[0],
        {
          ...mockProfile.projects[0],
          id: 'proj-tradams-retrogame',
          name: 'Tradams - RetroGame',
          featured: false,
          badge: 'Z80 · Amstrad CPC 464',
        },
        {
          ...mockProfile.projects[0],
          id: 'proj-vesper',
          name: 'Vesper',
          featured: false,
          badge: 'C++ · OpenGL',
        },
        {
          ...mockProfile.projects[0],
          id: 'proj-dangerous-dave',
          name: 'Dangerous Dave',
          featured: false,
          badge: 'C++ · SFML',
        },
        {
          ...mockProfile.projects[0],
          id: 'proj-001',
          name: 'Unrelated Arcade Prototype',
          featured: false,
          badge: 'Retro Engine',
        },
        {
          ...mockProfile.projects[0],
          id: 'proj-002',
          name: 'Another Prototype',
          featured: false,
          badge: 'Desktop App',
        },
      ],
    };

    profileService.profile.set(vaultProfile);
    fixture.detectChanges();

    const archiveToggle: HTMLButtonElement = fixture.nativeElement.querySelector(
      '[data-testid="projects-archive-toggle"]'
    );
    archiveToggle.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const emblemShapeFor = (id: string) => {
      const svg = fixture.nativeElement.querySelector(
        `#project-item-${id} [data-testid="archive-project-emblem"]`
      );
      if (!svg) return null;
      if (svg.querySelector('path')) return 'chip';
      if (svg.querySelector('circle')) return 'octahedron';
      return 'arcade';
    };

    expect(emblemShapeFor('proj-tradams-retrogame')).toBe('chip');
    expect(emblemShapeFor('proj-vesper')).toBe('octahedron');
    expect(emblemShapeFor('proj-dangerous-dave')).toBe('arcade');
    expect(emblemShapeFor('proj-001')).toBe('arcade');
    expect(emblemShapeFor('proj-002')).toBe('arcade');
  });

  it('should synchronize ADR segmented bar, blueprint SVG layers, URL hash, inline copy link, and lightbox state', async () => {
    const origShowModal = HTMLDialogElement.prototype.showModal;
    const origClose = HTMLDialogElement.prototype.close;
    HTMLDialogElement.prototype.showModal = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    });
    HTMLDialogElement.prototype.close = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    });

    try {
      const keyboardNav = TestBed.inject(KeyboardNavigationService);
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText },
        configurable: true,
      });

      const projectWithThreeAdrs: LinkedInProfile['projects'][number] = {
        ...mockProfile.projects[0],
        id: 'proj-sync',
        slug: 'ai-systems-mcps',
        name: 'AI Systems & MCPs',
        defaultLayerId: 'ai-layer-2',
        layers: [
          {
            id: 'ai-layer-1',
            order: 1,
            code: '01',
            title: 'Rules',
            subtitle: 'Sub 1',
            decisionId: 'ai-adr-01',
            nodes: [{ title: 'NODE 1', subtitle: 'Sub' }],
          },
          {
            id: 'ai-layer-2',
            order: 2,
            code: '02',
            title: 'Orchestration',
            subtitle: 'Sub 2',
            decisionId: 'ai-adr-02',
            nodes: [{ title: 'NODE 2', subtitle: 'Sub' }],
          },
          {
            id: 'ai-layer-3',
            order: 3,
            code: '03',
            title: 'Governance',
            subtitle: 'Sub 3',
            decisionId: 'ai-adr-03',
          },
        ],
        decisions: [
          {
            id: 'ai-adr-01',
            layerId: 'ai-layer-1',
            code: 'ADR-01',
            title: 'Rules Decision',
            context: 'Ctx 1',
            decision: 'Dec 1',
            tradeoff: 'Trade 1',
            alternatives: [],
            evidence: 'Ev 1',
          },
          {
            id: 'ai-adr-02',
            layerId: 'ai-layer-2',
            code: 'ADR-02',
            title: 'Orchestration Decision',
            context: 'Ctx 2',
            decision: 'Dec 2',
            tradeoff: 'Trade 2',
            alternatives: [],
            evidence: 'Ev 2',
          },
          {
            id: 'ai-adr-03',
            layerId: 'ai-layer-3',
            code: 'ADR-03',
            title: 'Governance Decision',
            context: 'Ctx 3',
            decision: 'Dec 3',
            tradeoff: 'Trade 3',
            alternatives: [],
            evidence: 'Ev 3',
          },
        ],
      };

      profileService.profile.set({ ...mockProfile, projects: [projectWithThreeAdrs] });
      fixture.detectChanges();

      const inlinePanel = fixture.nativeElement.querySelector(
        '[data-testid="project-adr-panel"]'
      ) as HTMLElement;
      expect(inlinePanel).toBeTruthy();

      const inlineTabs: HTMLButtonElement[] = Array.from(
        inlinePanel.querySelectorAll('[data-testid="adr-tab"]')
      );
      expect(inlineTabs.length).toBe(3);
      expect(inlineTabs[1].getAttribute('aria-selected')).toBe('true');
      expect(inlinePanel.querySelector('[data-testid="adr-counter"]')?.textContent).toContain(
        '2 / 3'
      );

      // Select a subnode on layer 2, then switch to ADR-01 via segmented bar -> clears subnode & syncs layer + hash
      component.selectNode('proj-sync', { layerId: 'ai-layer-2', nodeIndex: 0 });
      fixture.detectChanges();
      expect(component.getActiveNode(projectWithThreeAdrs)).toEqual({
        layerId: 'ai-layer-2',
        nodeIndex: 0,
      });

      inlineTabs[0].click();
      fixture.detectChanges();

      expect(component.getActiveDecision(projectWithThreeAdrs)?.code).toBe('ADR-01');
      expect(component.getActiveLayer(projectWithThreeAdrs)?.id).toBe('ai-layer-1');
      expect(component.getActiveNode(projectWithThreeAdrs)).toBeNull();
      expect(inlineTabs[0].getAttribute('aria-selected')).toBe('true');
      expect(inlinePanel.querySelector('[data-testid="adr-counter"]')?.textContent).toContain(
        '1 / 3'
      );
      expect(keyboardNav.activeHashParams()).toEqual({ layer: 'ai-layer-1', adr: 'ADR-01' });

      // Clicking layer 3 in SVG blueprint updates active ADR tab and counter
      const svgLayers: SVGGElement[] = Array.from(
        fixture.nativeElement.querySelectorAll('[data-testid="blueprint-layer"]')
      );
      svgLayers[2].dispatchEvent(new MouseEvent('click', { bubbles: true }));
      fixture.detectChanges();

      expect(component.getActiveDecision(projectWithThreeAdrs)?.code).toBe('ADR-03');
      expect(inlineTabs[2].getAttribute('aria-selected')).toBe('true');
      expect(inlinePanel.querySelector('[data-testid="adr-counter"]')?.textContent).toContain(
        '3 / 3'
      );

      // Inline ADR direct copy link copies exact URL with layer & adr and announces in aria-live
      const adrCopyBtn = inlinePanel.querySelector(
        '[data-testid="project-adr-copy-link"]'
      ) as HTMLButtonElement | null;
      expect(adrCopyBtn).toBeTruthy();
      adrCopyBtn?.click();
      await Promise.resolve();
      fixture.detectChanges();

      expect(writeText).toHaveBeenCalledTimes(1);
      expect(new URL(writeText.mock.calls[0][0] as string).hash).toBe(
        '#projects/ai-systems-mcps?layer=ai-layer-3&adr=ADR-03'
      );
      const liveStatus = inlinePanel.querySelector(
        '[data-testid="project-adr-copy-link-status"]'
      ) as HTMLElement | null;
      expect(liveStatus?.getAttribute('aria-live')).toBe('polite');
      expect(liveStatus?.textContent).toContain('AI Systems & MCPs · ADR-03');

      // Open lightbox with ADR-01 active, switch to ADR-03 inside lightbox, close -> inline keeps ADR-03
      inlineTabs[0].click();
      fixture.detectChanges();
      component.openLightbox(projectWithThreeAdrs, null);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();

      const lightboxAdrPanel = fixture.nativeElement.querySelector(
        '[data-testid="diagram-lightbox-adr"]'
      ) as HTMLElement;
      const lightboxTabs: HTMLButtonElement[] = Array.from(
        lightboxAdrPanel.querySelectorAll('[data-testid="adr-tab"]')
      );
      expect(lightboxTabs.length).toBe(3);
      expect(lightboxTabs[0].getAttribute('aria-selected')).toBe('true');

      lightboxTabs[2].click();
      fixture.detectChanges();
      expect(lightboxTabs[2].getAttribute('aria-selected')).toBe('true');
      expect(component.getActiveDecision(projectWithThreeAdrs)?.code).toBe('ADR-03');
      expect(component.getActiveLayer(projectWithThreeAdrs)?.id).toBe('ai-layer-3');

      component.closeLightbox(false);
      fixture.detectChanges();

      expect(inlineTabs[2].getAttribute('aria-selected')).toBe('true');
      expect(inlinePanel.querySelector('[data-testid="adr-counter"]')?.textContent).toContain(
        '3 / 3'
      );
    } finally {
      HTMLDialogElement.prototype.showModal = origShowModal;
      HTMLDialogElement.prototype.close = origClose;
    }
  });

  it('should gate WebMCP trigger aria-controls until the deferred dialog is mounted', () => {
    const inspector = TestBed.inject(WebMcpInspectorService);
    profileService.profile.set({
      ...mockProfile,
      projects: [
        {
          id: 'proj-ai-systems-mcps',
          slug: 'ai-systems-mcps',
          name: 'AI Systems & MCPs',
          description: 'WebMCP showcase project',
          url: null,
          startDate: '2025-01-01',
          endDate: null,
          featured: true,
          technologies: ['Angular', 'MCP'],
        },
      ],
    });
    fixture.detectChanges();

    const trigger = fixture.nativeElement.querySelector(
      '[data-testid="project-inspect-webmcp-btn"]'
    ) as HTMLButtonElement | null;
    expect(trigger).toBeTruthy();
    expect(trigger?.getAttribute('aria-controls')).toBeNull();

    inspector.open();
    fixture.detectChanges();
    expect(trigger?.getAttribute('aria-controls')).toBeNull();

    inspector.setDialogMounted(true);
    fixture.detectChanges();
    expect(trigger?.getAttribute('aria-controls')).toBe('webmcp-inspector-dialog');

    inspector.setDialogMounted(false);
    inspector.close(false);
    fixture.detectChanges();
    expect(trigger?.getAttribute('aria-controls')).toBeNull();
  });
});

describe('ProjectsComponent deferred fallbacks (manual defer)', () => {
  const archiveProfile: LinkedInProfile = {
    _meta: { source: 'linkedin', syncedAt: '2024-01-15T10:00:00Z', profileId: 'test-id' },
    firstName: 'John',
    lastName: 'Doe',
    fullName: 'John Doe',
    headline: 'Senior Developer',
    email: 'john@example.com',
    linkedInUrl: 'https://linkedin.com/in/johndoe',
    vanityName: 'johndoe',
    profilePictureUrl: null,
    location: { city: 'Madrid', country: 'Spain', countryCode: 'ES' },
    summary: 'Developer',
    industry: 'Technology',
    experience: [],
    education: [],
    skills: [],
    certifications: [],
    languages: [],
    contactInfo: { email: null, website: null, github: null, twitter: null },
    interests: [],
    honors: [],
    projects: [
      {
        id: 'proj-featured',
        name: 'Angular-helpers',
        description: 'Featured project',
        url: null,
        startDate: null,
        endDate: null,
        featured: true,
        technologies: ['Angular'],
        preview: {
          src: 'images/projects/angular-helpers-architecture.svg',
          alt: 'Diagram',
          width: 480,
          height: 540,
        },
      },
      {
        id: 'proj-archived',
        name: 'Tradams - RetroGame',
        description: 'Archived project',
        url: null,
        startDate: null,
        endDate: null,
        featured: false,
        technologies: ['C++'],
      },
    ],
  };

  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('should render inline loading/error fallbacks for archive grid and suppress them while printing', async () => {
    const isPrinting = signal(false);
    await TestBed.configureTestingModule({
      imports: [ProjectsComponent],
      deferBlockBehavior: DeferBlockBehavior.Manual,
      providers: [{ provide: PrintLifecycleService, useValue: { isPrinting } }],
    }).compileComponents();

    const profileService = TestBed.inject(ProfileService);
    profileService.profile.set(archiveProfile);
    const fixture = TestBed.createComponent(ProjectsComponent);
    fixture.detectChanges();

    fixture.componentInstance.toggleArchive();
    fixture.detectChanges();

    const deferBlocks = await fixture.getDeferBlocks();
    expect(deferBlocks.length).toBeGreaterThanOrEqual(1);

    await deferBlocks[0].render(DeferBlockState.Loading);
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[data-testid="project-archive-defer-loading"]')
    ).toBeTruthy();

    await deferBlocks[0].render(DeferBlockState.Error);
    fixture.detectChanges();
    const errorEl = fixture.nativeElement.querySelector(
      '[data-testid="project-archive-defer-error"]'
    ) as HTMLElement | null;
    expect(errorEl).toBeTruthy();
    expect(errorEl?.querySelector('[role="alert"]')).toBeTruthy();

    // Suppress fallback UI during print lifecycle
    isPrinting.set(true);
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[data-testid="project-archive-defer-error"]')
    ).toBeNull();
  });

  it('should render modal loading/error fallbacks for diagram lightbox and dismiss on Escape', async () => {
    await TestBed.configureTestingModule({
      imports: [ProjectsComponent],
      deferBlockBehavior: DeferBlockBehavior.Manual,
    }).compileComponents();

    const profileService = TestBed.inject(ProfileService);
    profileService.profile.set(archiveProfile);
    const fixture = TestBed.createComponent(ProjectsComponent);
    fixture.detectChanges();

    fixture.componentInstance.openLightbox(archiveProfile.projects[0], null);
    fixture.detectChanges();

    const deferBlocks = await fixture.getDeferBlocks();
    const lightboxBlock = deferBlocks[deferBlocks.length - 1];

    await lightboxBlock.render(DeferBlockState.Loading);
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[data-testid="project-lightbox-defer-loading"]')
    ).toBeTruthy();

    await lightboxBlock.render(DeferBlockState.Error);
    fixture.detectChanges();
    const errorEl = fixture.nativeElement.querySelector(
      '[data-testid="project-lightbox-defer-error"]'
    ) as HTMLElement | null;
    expect(errorEl).toBeTruthy();
    expect(errorEl?.querySelector('#diagram-lightbox[role="alert"]')).toBeTruthy();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.lightboxProject()).toBeNull();
  });

  it('should open WebMCP inspector with active project slugOrId and featured=all', async () => {
    await TestBed.configureTestingModule({
      imports: [ProjectsComponent],
    }).compileComponents();

    const inspectorService = TestBed.inject(WebMcpInspectorService);
    const openSpy = vi.spyOn(inspectorService, 'open');

    const fixture = TestBed.createComponent(ProjectsComponent);
    fixture.detectChanges();

    const trigger = document.createElement('button');
    const clickEvent = { currentTarget: trigger } as unknown as Event;
    fixture.componentInstance.openWebMcpInspector(clickEvent, {
      id: 'proj-006',
      slug: 'ai-systems-mcps',
      name: 'AI Systems & MCPs',
      description: 'Agentic engineering tooling.',
      url: null,
      technologies: ['Angular', 'MCP'],
      startDate: '2025-01-01',
      endDate: null,
      featured: true,
    });

    expect(openSpy).toHaveBeenCalledWith({
      initialTool: 'get_projects',
      initialArgs: { slugOrId: 'ai-systems-mcps', featured: 'all' },
      trigger,
    });
  });

  it('requests lazy blueprints on hydration and merges them for interactive blueprints, ADRs, archive takeaways, print mode, and retry', async () => {
    const slimProfile: LinkedInProfile = {
      ...archiveProfile,
      projects: [
        {
          id: 'proj-bp',
          slug: 'angular-helpers',
          name: 'Angular-helpers',
          featured: true,
          description: 'Core project description',
          url: 'https://github.com/Gaspar1992/angular-helpers',
          technologies: ['Angular', 'TypeScript'],
          startDate: '2026-03-22',
          endDate: null,
          blueprintVariant: 'worker-sandbox',
          defaultLayerId: 'layer-1',
        },
        {
          id: 'arch-bp',
          slug: 'retro-archive',
          name: 'Retro Archive',
          featured: false,
          description: 'Archived project description',
          url: null,
          technologies: ['C++'],
          startDate: '2016-06-01',
          endDate: '2016-07-01',
        },
      ],
    };

    const blueprintsMap: ProfileProjectBlueprintsMap = {
      'proj-bp': {
        narrative: {
          challenge: 'Challenge text from blueprint',
          architecture: 'Architecture text from blueprint',
          impact: 'Impact text from blueprint',
        },
        layers: [
          {
            id: 'layer-1',
            order: 1,
            code: '01',
            title: 'Worker Sandbox',
            subtitle: 'Isolated execution',
            decisionId: 'adr-1',
          },
          {
            id: 'layer-2',
            order: 2,
            code: '02',
            title: 'Signal Bridge',
            subtitle: 'Reactive bindings',
            decisionId: 'adr-2',
          },
        ],
        decisions: [
          {
            id: 'adr-1',
            layerId: 'layer-1',
            code: 'ADR-01',
            title: 'Dedicated Worker Isolation',
            context: 'Keep main thread smooth',
            decision: 'Run heavy work in Web Workers.',
            tradeoff: 'Requires structured clone.',
            alternatives: ['Main thread'],
            evidence: 'Benchmarks',
          },
          {
            id: 'adr-2',
            layerId: 'layer-2',
            code: 'ADR-02',
            title: 'Signal Facade',
            context: 'Reduce subscriptions',
            decision: 'Expose read-only signals.',
            tradeoff: 'Angular 16+ required.',
            alternatives: ['RxJS only'],
            evidence: 'Unit tests',
          },
        ],
        artifacts: [
          {
            label: 'Worker Spec',
            summary: 'Verified worker isolation spec',
            url: 'https://github.com/Gaspar1992/angular-helpers',
          },
        ],
      },
      'arch-bp': {
        narrative: {
          challenge: 'Archive challenge',
          architecture: 'Archive architecture',
          impact: 'Archive takeaway impact text',
        },
      },
    };

    const profileSig = signal<LinkedInProfile | null>(slimProfile);
    const blueprintsSig = signal<ProfileProjectBlueprintsMap | null>(null);
    const blueprintsErrSig = signal<Error | null>(null);
    const requestFullProfile = vi.fn();
    const requestProjectBlueprints = vi.fn();
    const retryBlueprintsLoad = vi.fn(async () => {
      blueprintsErrSig.set(null);
      blueprintsSig.set(blueprintsMap);
      return blueprintsMap;
    });

    await TestBed.configureTestingModule({
      imports: [ProjectsComponent],
      deferBlockBehavior: DeferBlockBehavior.Playthrough,
      providers: [
        {
          provide: ProfileService,
          useValue: {
            profile: profileSig,
            projectBlueprints: blueprintsSig,
            loadedLocale: signal<'en' | 'es' | null>('en'),
            loadedBlueprintsLocale: signal<'en' | 'es' | null>('en'),
            isLoading: signal(false),
            isLoadingBlueprints: signal(false),
            error: signal<Error | null>(null),
            localeSwitchError: signal<Error | null>(null),
            blueprintsError: blueprintsErrSig,
            blueprintsLocaleSwitchError: signal<Error | null>(null),
            requestFullProfile,
            requestProjectBlueprints,
            retryBlueprintsLoad,
          },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(ProjectsComponent);
    fixture.detectChanges();

    expect(requestFullProfile).toHaveBeenCalledTimes(1);
    expect(requestProjectBlueprints).toHaveBeenCalledTimes(1);

    // Simulate blueprint failure and retry recovery
    blueprintsErrSig.set(new Error('Blueprint chunk offline'));
    fixture.detectChanges();
    expect(fixture.componentInstance.asyncStateMode()).toBe('locale-error');

    fixture.componentInstance.retryLoad();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(retryBlueprintsLoad).toHaveBeenCalledTimes(1);
    expect(fixture.componentInstance.asyncStateMode()).toBe('idle');

    // Interactive blueprint, narrative, and ADR render after blueprints arrive
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="project-preview"]')).toBeTruthy();
    expect(host.querySelector('[data-testid="project-narrative"]')?.textContent).toContain(
      'Challenge text from blueprint'
    );
    expect(host.querySelector('[data-testid="project-adr-panel"]')?.textContent).toContain(
      'ADR-01'
    );

    // Selecting ADR-02 updates active decision
    const mergedFeatured = fixture.componentInstance.featuredProjects()[0];
    fixture.componentInstance.selectDecision(mergedFeatured.id, mergedFeatured.decisions![1]);
    fixture.detectChanges();
    expect(fixture.componentInstance.getActiveDecision(mergedFeatured)?.code).toBe('ADR-02');

    // Print mode expands archive grid and renders archived project takeaway from blueprint
    fixture.componentRef.setInput('isPrinting', true);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="archive-project-takeaway"]')?.textContent).toContain(
      'Archive takeaway impact text'
    );
  });
});

describe('ProjectsComponent role lens synchronization', () => {
  const roleProjectsProfile: LinkedInProfile = {
    _meta: {
      source: 'test',
      syncedAt: '2026-01-01T00:00:00Z',
      profileId: 'role-lens-test',
    },
    firstName: 'Gaspar',
    lastName: 'Rodríguez Valero',
    fullName: 'Gaspar Rodríguez Valero',
    headline: 'Front End Architect',
    email: null,
    linkedInUrl: 'https://linkedin.com/in/gaspar',
    vanityName: 'gaspar',
    profilePictureUrl: null,
    location: { city: 'Alicante', country: 'Spain', countryCode: 'ES' },
    summary: '',
    industry: null,
    contactInfo: { email: null, website: null, github: null, twitter: null },
    experience: [],
    education: [],
    skills: [],
    certifications: [],
    languages: [],
    interests: [],
    honors: [],
    projects: [
      {
        id: 'proj-angular-helpers',
        slug: 'angular-helpers',
        name: 'Angular-helpers',
        category: 'GitHub · Open Source',
        description: 'Angular helper libraries',
        url: null,
        technologies: ['Angular', 'TypeScript'],
        startDate: '2026-03-01',
        endDate: null,
        featured: true,
      },
      {
        id: 'proj-angular-nx-platform',
        slug: 'angular-nx-platform',
        name: 'Angular & Nx Platform',
        category: 'Nx Monorepo · Platform Scale',
        description: 'Enterprise Nx monorepo',
        url: null,
        technologies: ['Angular', 'Nx monorepo'],
        startDate: '2025-06-01',
        endDate: null,
        featured: true,
      },
      {
        id: 'proj-ai-systems-mcps',
        slug: 'ai-systems-mcps',
        name: 'AI Systems & MCPs',
        category: 'AI Workflows · Agentic Systems',
        description: 'MCP server integrations',
        url: null,
        technologies: ['AI', 'MCP'],
        startDate: '2025-01-01',
        endDate: null,
        featured: true,
      },
    ],
  };

  afterEach(() => {
    window.history.replaceState({}, '', window.location.pathname);
    if (typeof globalThis.localStorage?.removeItem === 'function') {
      localStorage.removeItem(LOCALE_STORAGE_KEY);
    }
  });

  it('prioritizes role-matching production and renders localized affinity badge', async () => {
    window.history.replaceState({}, '', `${window.location.pathname}?focus=ai-mcp-systems`);
    await TestBed.configureTestingModule({
      imports: [ProjectsComponent],
    }).compileComponents();

    const profileService = TestBed.inject(ProfileService);
    const roleLens = TestBed.inject(RoleLensService);
    const localeService = TestBed.inject(LocaleService);
    profileService.profile.set(roleProjectsProfile);

    const fixture = TestBed.createComponent(ProjectsComponent);
    fixture.detectChanges();

    expect(fixture.componentInstance.featuredProjects().map((p) => p.slug)).toEqual([
      'ai-systems-mcps',
      'angular-helpers',
      'angular-nx-platform',
    ]);
    expect(fixture.componentInstance.activeFeaturedProject()?.slug).toBe('ai-systems-mcps');

    const badge = fixture.nativeElement.querySelector(
      '[data-testid="projects-role-lens-badge"]'
    ) as HTMLElement | null;
    expect(badge?.textContent?.trim()).toBe('MATCHES AI & MCP Systems');

    roleLens.setRoleFocus('staff-engineering');
    localeService.locale.set('es');
    fixture.detectChanges();

    expect(fixture.componentInstance.featuredProjects().map((p) => p.slug)).toEqual([
      'angular-nx-platform',
      'angular-helpers',
      'ai-systems-mcps',
    ]);
    expect(fixture.componentInstance.activeFeaturedProject()?.slug).toBe('angular-nx-platform');
    await vi.waitFor(() => {
      fixture.detectChanges();
      const esBadge = fixture.nativeElement.querySelector(
        '[data-testid="projects-role-lens-badge"]'
      ) as HTMLElement | null;
      expect(esBadge?.textContent?.trim()).toBe('AFÍN A Ingeniería Staff');
    });
  });

  it('keeps explicit #projects/<slug> deep link precedence over role-lens preselection', async () => {
    window.history.replaceState(
      {},
      '',
      `${window.location.pathname}?focus=ai-mcp-systems#projects/angular-helpers`
    );
    await TestBed.configureTestingModule({
      imports: [ProjectsComponent],
    }).compileComponents();

    const profileService = TestBed.inject(ProfileService);
    const keyboardNav = TestBed.inject(KeyboardNavigationService);
    const roleLens = TestBed.inject(RoleLensService);
    keyboardNav.setSectionHashState('projects', 'angular-helpers', null, 'replace');
    profileService.profile.set(roleProjectsProfile);

    const fixture = TestBed.createComponent(ProjectsComponent);
    fixture.detectChanges();

    // AI project is first in tab order, but explicit deep link keeps angular-helpers selected
    expect(fixture.componentInstance.featuredProjects()[0].slug).toBe('ai-systems-mcps');
    expect(fixture.componentInstance.activeFeaturedProject()?.slug).toBe('angular-helpers');

    // Switching role focus while explicit deep link is active still preserves deep link
    roleLens.setRoleFocus('staff-engineering');
    fixture.detectChanges();
    expect(fixture.componentInstance.activeFeaturedProject()?.slug).toBe('angular-helpers');
  });
});
