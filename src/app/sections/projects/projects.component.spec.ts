import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  KeyboardNavigationService,
  type LinkedInProfile,
  LOCALE_STORAGE_KEY,
  LocaleService,
  ProfileService,
  ViewModeService,
} from '@core';
import { ContactContextService } from '@core/services/contact-context.service';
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
        description: 'Real-time collaborative task management application.',
        url: null,
        technologies: ['React', 'Firebase', 'TypeScript'],
        startDate: '2022-06-01',
        endDate: null,
      },
      {
        id: 'proj3',
        name: 'AI Systems Workflow',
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

    const emptyState = fixture.nativeElement.querySelector('[role="status"]');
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

  it('should open and close native dialog lightbox with showModal and restore focus', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const dialog: HTMLDialogElement = fixture.nativeElement.querySelector(
      '[data-testid="diagram-lightbox"]'
    );
    const showModalSpy = vi.fn(() => {
      dialog.setAttribute('open', '');
    });
    const closeSpy = vi.fn(() => {
      dialog.removeAttribute('open');
    });
    dialog.showModal = showModalSpy;
    dialog.close = closeSpy;

    const trigger: HTMLButtonElement = fixture.nativeElement.querySelector(
      '[data-testid="inspect-diagram-btn"]'
    );
    const focusSpy = vi.spyOn(trigger, 'focus');

    trigger.click();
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
  });

  it('should keep archive collapsed by default and display date, description, and up to 3 technologies when expanded', () => {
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

  it('should render Systems Foundations Vault header, badges, takeaways, inline emblems, and multiple deduplicated media links', () => {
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

  it('should hydrate layer, ADR, and subnode from unified hash params and tolerate invalid params safely', () => {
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

    expect(component.getActiveLayer(projectWithLayers)?.id).toBe('ai-layer-1');
    expect(component.getActiveDecision(projectWithLayers)?.code).toBe('ADR-01');
    expect(component.getActiveNode(projectWithLayers)).toEqual({
      layerId: 'ai-layer-1',
      nodeIndex: 1,
    });
    expect(fixture.nativeElement.querySelector('[data-testid="adr-copy-link"]')).toBeTruthy();
    expect(
      fixture.nativeElement.querySelector('[data-testid="blueprint-node-copy-link"]')
    ).toBeTruthy();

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

  it('should expand and highlight archived project when deep-linked via #projects/<archived-slug>', () => {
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

    expect(component.archiveExpanded()).toBe(true);
    expect(component.isHighlighted('proj-001')).toBe(true);
    expect(
      fixture.nativeElement.querySelector('[data-testid="archive-project-copy-link"]')
    ).toBeTruthy();
  });
});
