import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  KeyboardNavigationService,
  type LinkedInProfile,
  LOCALE_STORAGE_KEY,
  LocaleService,
  ProfileService,
  type ProfileShell,
} from '@core';
import { SectionHighlightService } from '@core/services/section-highlight.service';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ReelIndexComponent } from './reel-index.component';

describe('ReelIndexComponent', () => {
  let component: ReelIndexComponent;
  let fixture: ComponentFixture<ReelIndexComponent>;
  let dialogEl: HTMLDialogElement;
  let showModalSpy: ReturnType<typeof vi.fn>;
  let closeSpy: ReturnType<typeof vi.fn>;

  const sampleShell: ProfileShell = {
    firstName: 'Gaspar',
    lastName: 'Rodríguez Valero',
    fullName: 'Gaspar Rodríguez Valero',
    headline: 'Front End Architect · Angular & AI Systems',
    valueProposition: null,
    locationDisplay: null,
    linkedInUrl: null,
    location: { city: 'Alicante', country: 'Spain', countryCode: 'ES' },
    featuredSkills: [
      'Architectural Design',
      'Angular',
      'TypeScript',
      'Nx monorepo',
      'Design Patterns',
      'AI',
    ],
    contactInfo: { email: null, website: null, github: null, twitter: null },
    careerStartYear: 2016,
    architectSince: 2022,
    featuredProjects: ['Angular-helpers', 'Angular & Nx Platform', 'AI Systems & MCPs'],
    featuredProjectsCount: 3,
  };

  const sampleProfile: LinkedInProfile = {
    _meta: { source: 'test', syncedAt: '2026-01-01T00:00:00Z', profileId: 'test' },
    firstName: 'Gaspar',
    lastName: 'Rodríguez Valero',
    fullName: 'Gaspar Rodríguez Valero',
    headline: 'Front End Architect · Angular & AI Systems',
    email: null,
    linkedInUrl: null,
    vanityName: null,
    profilePictureUrl: null,
    location: { city: 'Alicante', country: 'Spain', countryCode: 'ES' },
    summary: null,
    industry: null,
    experience: [],
    education: [],
    skills: [],
    certifications: [],
    projects: [
      {
        id: 'proj-004',
        slug: 'angular-helpers',
        name: 'Angular-helpers',
        description: 'Helpers',
        url: null,
        technologies: ['Angular'],
        startDate: null,
        endDate: null,
        featured: true,
      },
      {
        id: 'proj-005',
        slug: 'angular-nx-platform',
        name: 'Angular & Nx Platform',
        description: 'Platform',
        url: null,
        technologies: ['Nx'],
        startDate: null,
        endDate: null,
        featured: true,
      },
      {
        id: 'proj-006',
        slug: 'ai-systems-mcps',
        name: 'AI Systems & MCPs',
        description: 'AI Systems',
        url: null,
        technologies: ['AI'],
        startDate: null,
        endDate: null,
        featured: true,
      },
      {
        id: 'proj-001',
        slug: 'archived-proj',
        name: 'Archived Project',
        description: 'Archived',
        url: null,
        technologies: ['C++'],
        startDate: null,
        endDate: null,
        featured: false,
      },
    ],
    languages: [],
    contactInfo: { email: null, website: null, github: null, twitter: null },
    interests: [],
    honors: [],
  };

  const mockKeyboardNav = {
    isReelIndexOpen: signal(false),
    currentSectionIndex: signal(0),
    getAllSections: vi.fn().mockReturnValue([
      { id: 'hero', label: 'Home' },
      { id: 'about', label: 'About' },
      { id: 'experience', label: 'Experience' },
      { id: 'projects', label: 'Projects' },
      { id: 'skills', label: 'Skills' },
      { id: 'education', label: 'Education' },
      { id: 'certifications', label: 'Certifications' },
      { id: 'contact', label: 'Contact' },
      { id: 'the-end', label: 'The End' },
    ]),
    navigateToSection: vi.fn(),
    requestSectionPrefetch: vi.fn(),
    closeReelIndex: vi.fn(() => {
      mockKeyboardNav.isReelIndexOpen.set(false);
    }),
  };

  const mockProfileService = {
    shell: signal<ProfileShell>(sampleShell),
    profile: signal<LinkedInProfile | null>(sampleProfile),
    ensureFullProfileLoaded: vi.fn().mockResolvedValue(sampleProfile),
  };

  const mockHighlightService = {
    highlightAndNavigate: vi.fn(),
    selectSkillAndNavigate: vi.fn(),
  };

  beforeEach(async () => {
    mockKeyboardNav.isReelIndexOpen.set(false);
    mockKeyboardNav.currentSectionIndex.set(0);
    mockKeyboardNav.navigateToSection.mockClear();
    mockKeyboardNav.requestSectionPrefetch.mockClear();
    mockKeyboardNav.closeReelIndex.mockClear();
    mockProfileService.shell.set(sampleShell);
    mockProfileService.profile.set(sampleProfile);
    mockProfileService.ensureFullProfileLoaded.mockClear();
    mockHighlightService.highlightAndNavigate.mockClear();
    mockHighlightService.selectSkillAndNavigate.mockClear();

    await TestBed.configureTestingModule({
      imports: [ReelIndexComponent],
      providers: [
        { provide: KeyboardNavigationService, useValue: mockKeyboardNav },
        { provide: ProfileService, useValue: mockProfileService },
        { provide: SectionHighlightService, useValue: mockHighlightService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ReelIndexComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    dialogEl = fixture.nativeElement.querySelector('#reel-index-dialog') as HTMLDialogElement;
    showModalSpy = vi.fn(() => {
      dialogEl.open = true;
    });
    closeSpy = vi.fn(() => {
      dialogEl.open = false;
      dialogEl.dispatchEvent(new Event('close'));
    });
    dialogEl.showModal = showModalSpy as unknown as HTMLDialogElement['showModal'];
    dialogEl.close = closeSpy as unknown as HTMLDialogElement['close'];
  });

  afterEach(() => {
    TestBed.inject(LocaleService).setLocale('en');
    if (typeof globalThis.localStorage?.removeItem === 'function') {
      localStorage.removeItem(LOCALE_STORAGE_KEY);
    }
  });

  it('should render all 9 reels, 3 featured productions, and 6 featured skills', () => {
    mockKeyboardNav.isReelIndexOpen.set(true);
    fixture.detectChanges();

    const reels = fixture.nativeElement.querySelectorAll('.reel-index-reel-btn');
    const projects = fixture.nativeElement.querySelectorAll('.reel-production-btn');
    const skills = fixture.nativeElement.querySelectorAll('.reel-skill-btn');

    expect(reels.length).toBe(9);
    expect(projects.length).toBe(3);
    expect(skills.length).toBe(6);

    expect(reels[0].getAttribute('aria-current')).toBe('step');
    expect(reels[1].getAttribute('aria-current')).toBeNull();
    expect(mockProfileService.ensureFullProfileLoaded).toHaveBeenCalledTimes(1);
  });

  it('should navigate to selected reel and close dialog synchronously before navigating', () => {
    const callOrder: string[] = [];
    closeSpy.mockImplementation(() => {
      callOrder.push('dialog.close');
      dialogEl.open = false;
      dialogEl.dispatchEvent(new Event('close'));
    });
    mockKeyboardNav.navigateToSection.mockImplementationOnce(() => {
      callOrder.push('navigateToSection');
      expect(dialogEl.open).toBe(false);
    });

    mockKeyboardNav.isReelIndexOpen.set(true);
    fixture.detectChanges();

    const projectsReel = fixture.nativeElement.querySelector(
      '[data-testid="reel-index-reel-projects"]'
    ) as HTMLButtonElement;
    projectsReel.click();
    fixture.detectChanges();

    expect(component.restoreFocusOnClose()).toBe(false);
    expect(mockKeyboardNav.closeReelIndex).toHaveBeenCalledTimes(1);
    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(callOrder).toEqual(['dialog.close', 'navigateToSection']);
    expect(mockKeyboardNav.navigateToSection).toHaveBeenCalledWith(3);
  });

  it('should jump to featured project via SectionHighlightService.highlightAndNavigate after closing dialog synchronously', () => {
    const callOrder: string[] = [];
    closeSpy.mockImplementation(() => {
      callOrder.push('dialog.close');
      dialogEl.open = false;
      dialogEl.dispatchEvent(new Event('close'));
    });
    mockHighlightService.highlightAndNavigate.mockImplementationOnce(() => {
      callOrder.push('highlightAndNavigate');
      expect(dialogEl.open).toBe(false);
    });

    mockKeyboardNav.isReelIndexOpen.set(true);
    fixture.detectChanges();

    const nxBtn = fixture.nativeElement.querySelector(
      '[data-testid="reel-index-project-proj-005"]'
    ) as HTMLButtonElement;
    nxBtn.dispatchEvent(new Event('mouseenter'));
    expect(mockKeyboardNav.requestSectionPrefetch).toHaveBeenCalledWith('projects');

    nxBtn.click();
    fixture.detectChanges();

    expect(mockKeyboardNav.closeReelIndex).toHaveBeenCalledTimes(1);
    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(callOrder).toEqual(['dialog.close', 'highlightAndNavigate']);
    expect(mockHighlightService.highlightAndNavigate).toHaveBeenCalledWith({
      section: 'projects',
      itemIds: ['proj-005'],
      focusItemId: 'proj-005',
      subPath: 'angular-nx-platform',
    });
  });

  it('should jump to skill via SectionHighlightService.selectSkillAndNavigate after closing dialog synchronously', () => {
    const callOrder: string[] = [];
    closeSpy.mockImplementation(() => {
      callOrder.push('dialog.close');
      dialogEl.open = false;
      dialogEl.dispatchEvent(new Event('close'));
    });
    mockHighlightService.selectSkillAndNavigate.mockImplementationOnce(() => {
      callOrder.push('selectSkillAndNavigate');
      expect(dialogEl.open).toBe(false);
    });

    mockKeyboardNav.isReelIndexOpen.set(true);
    fixture.detectChanges();

    const archBtn = fixture.nativeElement.querySelector(
      '[data-testid="reel-index-skill-architectural-design"]'
    ) as HTMLButtonElement;
    archBtn.dispatchEvent(new Event('focus'));
    expect(mockKeyboardNav.requestSectionPrefetch).toHaveBeenCalledWith('skills');

    archBtn.click();
    fixture.detectChanges();

    expect(mockKeyboardNav.closeReelIndex).toHaveBeenCalledTimes(1);
    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(callOrder).toEqual(['dialog.close', 'selectSkillAndNavigate']);
    expect(mockHighlightService.selectSkillAndNavigate).toHaveBeenCalledWith(
      'Architectural Design'
    );
  });

  it('should render Spanish copy when locale is switched to es', async () => {
    const localeService = TestBed.inject(LocaleService);
    localeService.setLocale('es');
    await localeService.loadCopy();
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 0));
    mockKeyboardNav.isReelIndexOpen.set(true);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('#reel-index-title')?.textContent?.trim()).toBe(
      'Programa de Proyección · Índice de Carretes'
    );
    expect(
      fixture.nativeElement.querySelector('#reel-index-reels-heading')?.textContent?.trim()
    ).toBe('Carretes (01–09)');
    expect(
      fixture.nativeElement.querySelector('#reel-index-productions-heading')?.textContent?.trim()
    ).toBe('Producciones Destacadas');
    expect(
      fixture.nativeElement.querySelector('#reel-index-skills-heading')?.textContent?.trim()
    ).toBe('Repertorio Clave');

    const archBtn = fixture.nativeElement.querySelector(
      '[data-testid="reel-index-skill-architectural-design"]'
    ) as HTMLButtonElement;
    const nxBtn = fixture.nativeElement.querySelector(
      '[data-testid="reel-index-skill-nx-monorepo"]'
    ) as HTMLButtonElement;
    const aiBtn = fixture.nativeElement.querySelector(
      '[data-testid="reel-index-skill-ai"]'
    ) as HTMLButtonElement;

    expect(archBtn?.textContent).toContain('Diseño Arquitectónico');
    expect(archBtn?.textContent).not.toContain('Architectural Design');
    expect(nxBtn?.textContent).toContain('Monorrepo Nx');
    expect(nxBtn?.textContent).not.toContain('Nx monorepo');
    expect(aiBtn?.textContent).toContain('IA');

    archBtn.click();
    fixture.detectChanges();
    expect(mockHighlightService.selectSkillAndNavigate).toHaveBeenCalledWith(
      'Architectural Design'
    );
  });

  it('should restore focus to triggerElement when dismissed via close button', () => {
    const triggerBtn = document.createElement('button');
    document.body.appendChild(triggerBtn);
    try {
      fixture.componentRef.setInput('triggerElement', triggerBtn);
      mockKeyboardNav.isReelIndexOpen.set(true);
      fixture.detectChanges();

      const closeBtn = fixture.nativeElement.querySelector(
        '[data-testid="reel-index-close"]'
      ) as HTMLButtonElement;
      expect(document.activeElement).toBe(closeBtn);

      closeBtn.click();
      fixture.detectChanges();

      expect(mockKeyboardNav.closeReelIndex).toHaveBeenCalledTimes(1);
      expect(document.activeElement).toBe(triggerBtn);
    } finally {
      triggerBtn.remove();
    }
  });

  it('should restore focus to triggerElement when dismissed via Escape', () => {
    const triggerBtn = document.createElement('button');
    document.body.appendChild(triggerBtn);
    try {
      fixture.componentRef.setInput('triggerElement', triggerBtn);
      mockKeyboardNav.isReelIndexOpen.set(true);
      fixture.detectChanges();

      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
      fixture.detectChanges();

      expect(mockKeyboardNav.closeReelIndex).toHaveBeenCalledTimes(1);
      expect(document.activeElement).toBe(triggerBtn);
    } finally {
      triggerBtn.remove();
    }
  });
});
