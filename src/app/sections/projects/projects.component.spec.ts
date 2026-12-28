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
import { SectionHighlightService } from '@core/services/section-highlight.service';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

  afterEach(() => {
    if (typeof globalThis.localStorage?.removeItem === 'function') {
      localStorage.removeItem(LOCALE_STORAGE_KEY);
    }
    window.history.replaceState({}, '', window.location.pathname);
    vi.useRealTimers();
    vi.restoreAllMocks();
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

  it('should hand off focus to #contact instead of trigger when discussing architecture from lightbox, and restore focus on subsequent standard closes', () => {
    const blueprintProfile: LinkedInProfile = {
      ...mockProfile,
      projects: [
        {
          ...mockProfile.projects[0],
          id: 'bp-1',
          slug: 'bp-one',
          name: 'Blueprint Alpha',
          blueprintVariant: 'nx-monorepo',
          defaultLayerId: 'layer-1',
          layers: [
            {
              id: 'layer-1',
              order: 1,
              code: 'L1',
              title: 'Gateway',
              subtitle: 'Ingress',
              decisionId: 'adr-1',
            },
          ],
          decisions: [
            {
              id: 'adr-1',
              layerId: 'layer-1',
              code: 'ADR-01',
              title: 'Edge Routing',
              context: 'Need low-latency typed routing across modules.',
              decision: 'Use typed edge routing.',
              tradeoff: 'Requires contract tests.',
              alternatives: ['Untyped proxy'],
              evidence: 'Verified in contract test suite.',
            },
          ],
        },
      ],
    };

    const contactSection = document.createElement('section');
    contactSection.id = 'contact';
    const inquiryBanner = document.createElement('div');
    inquiryBanner.setAttribute('data-testid', 'contact-inquiry-context');
    inquiryBanner.setAttribute('tabindex', '-1');
    contactSection.appendChild(inquiryBanner);
    document.body.appendChild(contactSection);

    try {
      const keyboardNav = TestBed.inject(KeyboardNavigationService);
      const navSpy = vi.spyOn(keyboardNav, 'navigateToSectionById').mockReturnValue(true);
      const contactContext = TestBed.inject(ContactContextService);

      profileService.profile.set(blueprintProfile);
      fixture.detectChanges();

      const dialog = fixture.nativeElement.querySelector(
        '[data-testid="diagram-lightbox"]'
      ) as HTMLDialogElement;
      dialog.showModal = vi.fn(() => {
        dialog.setAttribute('open', '');
      });
      dialog.close = vi.fn(() => {
        dialog.removeAttribute('open');
      });

      const trigger = fixture.nativeElement.querySelector(
        '[data-testid="inspect-diagram-btn"]'
      ) as HTMLButtonElement;
      const triggerFocusSpy = vi.spyOn(trigger, 'focus');

      // Open lightbox and navigate to contact via Discuss This Architecture
      trigger.click();
      fixture.detectChanges();
      expect(component.isLightboxOpen()).toBe(true);

      const lightboxDiscussBtn = fixture.nativeElement.querySelector(
        '[data-testid="lightbox-discuss-btn"]'
      ) as HTMLButtonElement;
      lightboxDiscussBtn.click();
      fixture.detectChanges();

      expect(component.isLightboxOpen()).toBe(false);
      expect(navSpy).toHaveBeenCalledWith('contact');
      expect(contactContext.context()?.projectId).toBe('bp-1');
      expect(triggerFocusSpy).not.toHaveBeenCalled();
      expect(document.activeElement).toBe(inquiryBanner);

      // Reopen lightbox and close via Escape -> focus must return to inspect-diagram-btn
      trigger.click();
      fixture.detectChanges();
      expect(component.isLightboxOpen()).toBe(true);
      expect(component.lightboxRestoreFocusOnClose()).toBe(true);

      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
      fixture.detectChanges();
      expect(component.isLightboxOpen()).toBe(false);
      expect(triggerFocusSpy).toHaveBeenCalledTimes(1);

      // Reopen lightbox and close via backdrop click -> focus must return to inspect-diagram-btn
      trigger.click();
      fixture.detectChanges();
      dialog.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      fixture.detectChanges();
      expect(component.isLightboxOpen()).toBe(false);
      expect(triggerFocusSpy).toHaveBeenCalledTimes(2);
    } finally {
      contactSection.remove();
    }
  });

  it('should derive lightboxProject reactively from lightboxProjectId when profile updates', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const dialog = fixture.nativeElement.querySelector(
      '[data-testid="diagram-lightbox"]'
    ) as HTMLDialogElement;
    dialog.showModal = vi.fn(() => {
      dialog.setAttribute('open', '');
    });
    dialog.close = vi.fn(() => {
      dialog.removeAttribute('open');
    });

    const trigger = fixture.nativeElement.querySelector(
      '[data-testid="inspect-diagram-btn"]'
    ) as HTMLButtonElement;
    trigger.click();
    fixture.detectChanges();

    expect(component.lightboxProjectId()).toBe('proj1');
    expect(component.lightboxProject()?.name).toBe('E-commerce Platform');

    const updatedProfile: LinkedInProfile = {
      ...mockProfile,
      projects: mockProfile.projects.map((p) =>
        p.id === 'proj1' ? { ...p, name: 'Plataforma E-commerce' } : p
      ),
    };
    profileService.profile.set(updatedProfile);
    fixture.detectChanges();

    expect(component.lightboxProject()?.name).toBe('Plataforma E-commerce');
    const modalTitle = fixture.nativeElement.querySelector(
      '#diagram-lightbox-title'
    ) as HTMLElement;
    expect(modalTitle.textContent?.trim()).toBe('Plataforma E-commerce');
  });

  it('should reset briefCopied, briefStatusMessage, and timers when switching featured project tabs', async () => {
    vi.useFakeTimers();
    const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const blueprintProjectsProfile: LinkedInProfile = {
      ...mockProfile,
      projects: [
        {
          ...mockProfile.projects[0],
          id: 'bp-1',
          slug: 'bp-one',
          name: 'Blueprint One',
          startDate: '2024-01-01',
          layers: [
            { id: 'l1', order: 1, code: 'L1', title: 'Core', subtitle: 'Sub', decisionId: 'd1' },
          ],
        },
        {
          ...mockProfile.projects[1],
          id: 'bp-2',
          slug: 'bp-two',
          name: 'Blueprint Two',
          startDate: '2023-01-01',
          layers: [
            {
              id: 'l2',
              order: 1,
              code: 'L1',
              title: 'Core 2',
              subtitle: 'Sub 2',
              decisionId: 'd2',
            },
          ],
        },
        {
          ...mockProfile.projects[2],
          id: 'bp-3',
          slug: 'bp-three',
          name: 'Blueprint Three',
          startDate: '2022-01-01',
          layers: [
            {
              id: 'l3',
              order: 1,
              code: 'L1',
              title: 'Core 3',
              subtitle: 'Sub 3',
              decisionId: 'd3',
            },
          ],
        },
      ],
    };

    profileService.profile.set(blueprintProjectsProfile);
    fixture.detectChanges();

    const copyBtn = fixture.nativeElement.querySelector(
      '[data-testid="project-copy-brief"]'
    ) as HTMLButtonElement;
    expect(copyBtn.textContent?.trim()).toBe('Copy Brief');

    await component.copyProjectBrief(blueprintProjectsProfile.projects[0]);
    fixture.detectChanges();

    expect(component.briefCopied()).toBe(true);
    expect(component.briefStatusMessage()).toBe('Architecture brief copied to clipboard');
    expect(copyBtn.textContent?.trim()).toBe('Brief Copied');

    // Switch tab via click within 2 seconds -> immediately resets copy state and cancels timer
    const tabs = fixture.nativeElement.querySelectorAll('[role="tab"]');
    tabs[1].click();
    fixture.detectChanges();

    expect(component.briefCopied()).toBe(false);
    expect(component.briefStatusMessage()).toBe('');
    expect(clearTimeoutSpy).toHaveBeenCalled();
    const updatedCopyBtn = fixture.nativeElement.querySelector(
      '[data-testid="project-copy-brief"]'
    ) as HTMLButtonElement;
    expect(updatedCopyBtn.textContent?.trim()).toBe('Copy Brief');

    // Copy on tab 1, then switch via hash subpath effect -> resets immediately
    await component.copyProjectBrief(blueprintProjectsProfile.projects[1]);
    fixture.detectChanges();
    expect(component.briefCopied()).toBe(true);

    const keyboardNav = TestBed.inject(KeyboardNavigationService);
    keyboardNav.activeHashSubPath.set('bp-three');
    fixture.detectChanges();

    expect(component.activeTabIndex()).toBe(2);
    expect(component.briefCopied()).toBe(false);
    expect(component.briefStatusMessage()).toBe('');

    // Copy on tab 2, then switch via highlight effect -> resets immediately
    await component.copyProjectBrief(blueprintProjectsProfile.projects[2]);
    fixture.detectChanges();
    expect(component.briefCopied()).toBe(true);

    const highlightService = TestBed.inject(SectionHighlightService);
    highlightService.highlightedProjectIds.set(new Set(['bp-1']));
    fixture.detectChanges();

    expect(component.activeTabIndex()).toBe(0);
    expect(component.briefCopied()).toBe(false);
    expect(component.briefStatusMessage()).toBe('');
  });

  it('should store structured IDs in ContactContextService and format briefs identically for EN and ES', () => {
    const contactContextService = TestBed.inject(ContactContextService);
    const localeService = TestBed.inject(LocaleService);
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
    expect(component.buildArchitectureBrief(projectWithBlueprint)).toContain(
      'Compromiso: More boilerplate.'
    );
    expect(contactContextService.context()?.briefText).toBe(
      component.buildArchitectureBrief(projectWithBlueprint)
    );
  });
});
