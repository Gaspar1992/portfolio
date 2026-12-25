import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  ContactContextService,
  KeyboardNavigationService,
  type LinkedInProfile,
  ProfileService,
  ViewModeService,
} from '@core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectsComponent } from './projects.component';

describe('ProjectsComponent', () => {
  let component: ProjectsComponent;
  let fixture: ComponentFixture<ProjectsComponent>;
  let profileService: ProfileService;
  let viewModeService: ViewModeService;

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
    viewModeService.theme.set('sepia');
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
    expect(tabs[2].getAttribute('aria-selected')).toBe('false');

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
    expect(tabs[1].getAttribute('aria-selected')).toBe('true');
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
    expect(navSpy).toHaveBeenCalledWith('contact');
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

  describe('Interactive SVG Blueprints, ADRs, Deep Links & Contact Handoff', () => {
    const interactiveProfile: LinkedInProfile = {
      ...mockProfile,
      projects: [
        {
          id: 'proj-004',
          slug: 'angular-helpers',
          name: 'Angular-helpers',
          featured: true,
          description: 'Worker sandbox helpers',
          url: 'https://github.com/Gaspar1992/angular-helpers',
          technologies: ['Angular', 'TypeScript', 'Web Workers'],
          startDate: '2026-03-22',
          endDate: null,
          blueprintVariant: 'worker-sandbox',
          blueprintSubtitle: 'Worker Isolation',
          defaultLayerId: 'ah-l2',
          layers: [
            {
              id: 'ah-l1',
              order: 1,
              code: '01',
              title: 'MAIN THREAD FACADE',
              subtitle: 'Signal Services',
              decisionId: 'ah-adr-1',
            },
            {
              id: 'ah-l2',
              order: 2,
              code: '02',
              title: 'WEB WORKER SANDBOX',
              subtitle: 'Timeout Watchdog',
              decisionId: 'ah-adr-2',
            },
            {
              id: 'ah-l3',
              order: 3,
              code: '03',
              title: 'PERMISSIONS CONTRACT',
              subtitle: 'Structured Errors',
              decisionId: 'ah-adr-3',
            },
          ],
          decisions: [
            {
              id: 'ah-adr-1',
              layerId: 'ah-l1',
              code: 'ADR-01',
              title: 'THIN FACADE',
              context: 'SSR safety',
              decision: 'Use InjectionTokens',
              tradeoff: 'Async API',
              alternatives: ['Direct window access'],
              evidence: 'Verified in unit tests',
            },
            {
              id: 'ah-adr-2',
              layerId: 'ah-l2',
              code: 'ADR-02',
              title: 'WORKER SANDBOX',
              context: 'ReDoS protection',
              decision: 'Run regex in Web Worker',
              tradeoff: 'Message passing overhead',
              alternatives: ['Main thread regex'],
              evidence: 'Zero UI freeze',
            },
            {
              id: 'ah-adr-3',
              layerId: 'ah-l3',
              code: 'ADR-03',
              title: 'ERROR BUS',
              context: 'Permission variance',
              decision: 'Return typed unions',
              tradeoff: 'Explicit branching',
              alternatives: ['Uncaught promises'],
              evidence: 'Playwright coverage',
            },
          ],
          artifacts: [
            {
              label: 'GitHub Repo',
              summary: 'Public monorepo',
              url: 'https://github.com/Gaspar1992/angular-helpers',
            },
          ],
        },
        {
          id: 'proj-005',
          slug: 'angular-nx-platform',
          name: 'Angular & Nx Platform',
          featured: true,
          description: 'Nx monorepo platform',
          url: null,
          technologies: ['Angular', 'Nx Monorepo'],
          startDate: '2025-06-01',
          endDate: null,
          blueprintVariant: 'nx-monorepo',
          blueprintSubtitle: 'Monorepo Topology',
          defaultLayerId: 'nx-l2',
          layers: [
            {
              id: 'nx-l1',
              order: 1,
              code: '01',
              title: 'THIN HOST SHELLS',
              subtitle: 'Routing Composition',
              decisionId: 'nx-adr-1',
            },
            {
              id: 'nx-l2',
              order: 2,
              code: '02',
              title: 'NX DOMAIN LIBRARIES',
              subtitle: 'Enforced Lint Boundaries',
              decisionId: 'nx-adr-2',
            },
            {
              id: 'nx-l3',
              order: 3,
              code: '03',
              title: 'SHARED UI & CI GATE',
              subtitle: 'Affected Pipelines',
              decisionId: 'nx-adr-3',
            },
          ],
          decisions: [
            {
              id: 'nx-adr-1',
              layerId: 'nx-l1',
              code: 'ADR-01',
              title: 'THIN HOST SHELLS',
              context: 'Multi-app portals',
              decision: 'Keep hosts thin',
              tradeoff: 'Feature composition discipline',
              alternatives: ['Monolith'],
              evidence: 'Zero cross-host imports',
            },
            {
              id: 'nx-adr-2',
              layerId: 'nx-l2',
              code: 'ADR-02',
              title: 'ENFORCED NX BOUNDARIES',
              context: 'Autonomous squads',
              decision: 'Strict lint boundary tags',
              tradeoff: 'Higher scaffolding cost',
              alternatives: ['Manual conventions'],
              evidence: 'Automated PR lint gate',
            },
            {
              id: 'nx-adr-3',
              layerId: 'nx-l3',
              code: 'ADR-03',
              title: 'AFFECTED CI',
              context: 'Build scalability',
              decision: 'Run affected-only pipelines',
              tradeoff: 'Coordinated UI versioning',
              alternatives: ['Full rebuilds'],
              evidence: 'Graph-scoped CI',
            },
          ],
          artifacts: [
            {
              label: 'Nx Boundary Matrix',
              summary: 'Scope/type lint rules',
            },
          ],
        },
      ],
    };

    it('should render interactive SVG layers and update ADR panel on click and keyboard navigation', () => {
      profileService.profile.set(interactiveProfile);
      fixture.detectChanges();

      const layers: SVGGElement[] = Array.from(
        fixture.nativeElement.querySelectorAll('[data-testid="blueprint-layer"]')
      );
      expect(layers.length).toBe(3);
      expect(layers[1].getAttribute('aria-pressed')).toBe('true');

      const adrTitle = fixture.nativeElement.querySelector('[data-testid="adr-title"]');
      expect(adrTitle.textContent).toContain('ADR-02 · WORKER SANDBOX');

      // Keyboard ArrowDown moves selection from layer 2 -> layer 3
      const keyEvent = new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        bubbles: true,
        cancelable: true,
      });
      layers[1].dispatchEvent(keyEvent);
      fixture.detectChanges();

      expect(keyEvent.defaultPrevented).toBe(true);
      expect(layers[2].getAttribute('aria-pressed')).toBe('true');
      expect(
        fixture.nativeElement.querySelector('[data-testid="adr-title"]').textContent
      ).toContain('ADR-03 · ERROR BUS');

      // Click layer 1 updates ADR to ADR-01
      layers[0].dispatchEvent(new MouseEvent('click', { bubbles: true }));
      fixture.detectChanges();

      expect(layers[0].getAttribute('aria-pressed')).toBe('true');
      expect(
        fixture.nativeElement.querySelector('[data-testid="adr-title"]').textContent
      ).toContain('ADR-01 · THIN FACADE');
    });

    it('should sync active tab with activeHashSubPath and update hash subPath on tab switch', () => {
      const keyboardNav = TestBed.inject(KeyboardNavigationService);
      const subHashSpy = vi.spyOn(keyboardNav, 'setSectionSubHash');

      keyboardNav.activeHashSubPath.set('angular-nx-platform');
      profileService.profile.set(interactiveProfile);
      fixture.detectChanges();

      expect(component.activeTabIndex()).toBe(1);
      expect(
        fixture.nativeElement.querySelector('[data-testid="project-name"]').textContent
      ).toContain('Angular & Nx Platform');

      const tabs: HTMLButtonElement[] = Array.from(
        fixture.nativeElement.querySelectorAll('[data-testid="project-tab"]')
      );
      tabs[0].click();
      fixture.detectChanges();

      expect(subHashSpy).toHaveBeenCalledWith('projects', 'angular-helpers');
    });

    it('should hand off active project and ADR context to ContactContextService on Discuss This Architecture', () => {
      const keyboardNav = TestBed.inject(KeyboardNavigationService);
      const navSpy = vi.spyOn(keyboardNav, 'navigateToSectionById').mockReturnValue(true);
      const contactContext = TestBed.inject(ContactContextService);

      profileService.profile.set(interactiveProfile);
      fixture.detectChanges();

      // Switch to Angular & Nx Platform
      const tabs = fixture.nativeElement.querySelectorAll('[data-testid="project-tab"]');
      tabs[1].click();
      fixture.detectChanges();

      const discussBtn = fixture.nativeElement.querySelector(
        '[data-testid="project-discuss-btn"]'
      ) as HTMLButtonElement;
      discussBtn.click();

      expect(navSpy).toHaveBeenCalledWith('contact');
      const ctx = contactContext.context();
      expect(ctx).toBeTruthy();
      expect(ctx?.projectSlug).toBe('angular-nx-platform');
      expect(ctx?.adrCode).toBe('ADR-02');
      expect(ctx?.adrTitle).toBe('ENFORCED NX BOUNDARIES');
      expect(ctx?.briefText).toContain('Strict lint boundary tags');
    });
  });
});
