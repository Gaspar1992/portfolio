import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { type LinkedInProfile, LocaleService, ProfileService } from '@core';
import { beforeEach, describe, expect, it } from 'vitest';
import { ExperienceComponent } from './experience.component';

describe('ExperienceComponent', () => {
  let component: ExperienceComponent;
  let fixture: ComponentFixture<ExperienceComponent>;
  let profileService: ProfileService;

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
    experience: [
      {
        id: 'exp1',
        title: 'Senior Full Stack Developer',
        company: 'Tech Corp',
        companyLogoUrl: null,
        location: 'Madrid, Spain',
        employmentType: 'Full-time',
        startDate: '2022-01-01',
        endDate: null,
        isCurrent: true,
        description:
          'Leading development team.\n\n- Implemented microservices architecture\n- Reduced deployment time by 50%\n- Mentored junior developers',
        skills: ['Angular', 'Node.js', 'Docker'],
      },
      {
        id: 'exp2',
        title: 'Full Stack Developer',
        company: 'Startup XYZ',
        companyLogoUrl: null,
        location: 'Barcelona, Spain',
        employmentType: 'Full-time',
        startDate: '2020-06-01',
        endDate: '2021-12-31',
        isCurrent: false,
        description: 'Full stack development.',
        skills: ['React', 'Python'],
      },
    ],
    education: [],
    skills: [],
    certifications: [],
    projects: [],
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
      imports: [ExperienceComponent],
      providers: [
        {
          provide: ProfileService,
          useValue: {
            profile: signal<LinkedInProfile | null>(null),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ExperienceComponent);
    component = fixture.componentInstance;
    profileService = TestBed.inject(ProfileService);
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should extract achievements from description', () => {
    const description = 'Role summary.\n\n- Achievement 1\n- Achievement 2\n- Achievement 3';
    const achievements = component.getAchievements(description);
    expect(achievements.length).toBe(3);
    expect(achievements[0]).toBe('Achievement 1');
    expect(achievements[1]).toBe('Achievement 2');
    expect(achievements[2]).toBe('Achievement 3');
  });

  it('should return empty array when no achievements in description', () => {
    const description = 'Just a summary without achievements.';
    const achievements = component.getAchievements(description);
    expect(achievements.length).toBe(0);
  });

  it('should return empty array for empty description', () => {
    expect(component.getAchievements('')).toEqual([]);
    expect(component.getAchievements(null as unknown as string)).toEqual([]);
  });

  it('should extract first paragraph from description', () => {
    const description = 'First paragraph.\n\nSecond paragraph.';
    expect(component.getFirstParagraph(description)).toBe('First paragraph.');
  });

  it('should return full description when no paragraph break', () => {
    const description = 'Single paragraph description';
    expect(component.getFirstParagraph(description)).toBe(description);
  });

  it('should split single-newline LinkedIn descriptions into summary and achievements', () => {
    const description = 'Front-End Architecture Solutions\n- AI configuration\nLed migration';
    expect(component.getFirstParagraph(description)).toBe('Front-End Architecture Solutions');
    expect(component.getAchievements(description)).toEqual(['AI configuration', 'Led migration']);
  });

  it('should display experience items', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const timelineItems = fixture.nativeElement.querySelectorAll('.timeline-item');
    expect(timelineItems.length).toBe(2);
  });

  it('should have correct section id for navigation', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const section = fixture.nativeElement.querySelector('section');
    expect(section.getAttribute('id')).toBe('experience');
  });

  it('should render experience items as semantic ul > li > article without role="listitem"', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const list = fixture.nativeElement.querySelector('ul[data-testid="experience-timeline"]');
    expect(list).toBeTruthy();

    const articles = list.querySelectorAll(':scope > li > article[data-testid="experience-item"]');
    expect(articles.length).toBe(2);
    expect(fixture.nativeElement.querySelectorAll('[role="listitem"]').length).toBe(0);

    const tagsLists = fixture.nativeElement.querySelectorAll('ul.timeline-tags');
    expect(tagsLists.length).toBe(2);
  });

  it('should render skill tags when experience description is null', () => {
    profileService.profile.set({
      ...mockProfile,
      experience: [
        {
          ...mockProfile.experience[0],
          id: 'exp-null-desc',
          description: null,
          skills: ['TypeScript', 'Angular'],
        },
      ],
    });
    fixture.detectChanges();

    const description = fixture.nativeElement.querySelector('.timeline-description');
    const tagsContainer = fixture.nativeElement.querySelector('.timeline-tags');
    const tags = Array.from(fixture.nativeElement.querySelectorAll('.timeline-tags .tag-deco')).map(
      (el) => (el as HTMLElement).textContent?.trim()
    );

    expect(description).toBeNull();
    expect(tagsContainer).toBeTruthy();
    expect(tags).toEqual(['Angular', 'TypeScript']);
  });

  it('should render skill tags when experience description is empty', () => {
    profileService.profile.set({
      ...mockProfile,
      experience: [
        {
          ...mockProfile.experience[0],
          id: 'exp-empty-desc',
          description: '',
          skills: ['RxJS', 'Vitest'],
        },
      ],
    });
    fixture.detectChanges();

    const description = fixture.nativeElement.querySelector('.timeline-description');
    const tags = Array.from(fixture.nativeElement.querySelectorAll('.timeline-tags .tag-deco')).map(
      (el) => (el as HTMLElement).textContent?.trim()
    );

    expect(description).toBeNull();
    expect(tags).toEqual(['RxJS', 'Vitest']);
  });

  it('should omit skill tags container when experience skills list is empty', () => {
    profileService.profile.set({
      ...mockProfile,
      experience: [
        {
          ...mockProfile.experience[0],
          id: 'exp-no-skills',
          skills: [],
        },
        {
          ...mockProfile.experience[1],
          id: 'exp-no-desc-no-skills',
          description: null,
          skills: [],
        },
      ],
    });
    fixture.detectChanges();

    const tagsContainers = fixture.nativeElement.querySelectorAll('.timeline-tags');
    expect(tagsContainers.length).toBe(0);
  });

  describe('prioritized skills and progressive expansion', () => {
    const richExperienceProfile: LinkedInProfile = {
      ...mockProfile,
      experience: [
        {
          id: 'exp-rich',
          title: 'Front End Architect',
          company: 'knowmad mood',
          companyLogoUrl: null,
          location: 'Spain · Remote',
          employmentType: 'Full-time',
          startDate: '2022-07-01',
          endDate: null,
          isCurrent: true,
          description: 'Front-End Architecture Solutions\nAI configuration',
          skills: [
            'Design Patterns',
            'Front-end Engineering',
            'PrimeNG',
            'HTML',
            'Git',
            'Team Management',
            'Angular',
            'Jenkins',
            'Tailwind CSS',
            'Angular Material',
            'Front-End Development',
            'Webpack',
            'Mentoring',
            'Nx monorepo',
            'Architectural Design',
            'Formly',
            'JavaScript',
            'Cascading Style Sheets (CSS)',
            'TypeScript',
            'IA',
            'Esbuild',
          ],
        },
        mockProfile.experience[0],
      ],
    };

    it('should display the top 5 prioritized skills initially and render +16 MORE toggle', () => {
      profileService.profile.set(richExperienceProfile);
      fixture.detectChanges();

      const cards = fixture.nativeElement.querySelectorAll('[data-testid="experience-item"]');
      const firstCardTags = Array.from(cards[0].querySelectorAll('li.tag-deco')).map((el) =>
        (el as HTMLElement).textContent?.trim()
      );

      expect(firstCardTags).toEqual([
        'Angular',
        'TypeScript',
        'Nx monorepo',
        'Architectural Design',
        'Design Patterns',
      ]);

      const toggleBtn = cards[0].querySelector(
        '[data-testid="experience-skills-toggle"]'
      ) as HTMLButtonElement | null;
      expect(toggleBtn).toBeTruthy();
      expect(toggleBtn?.textContent?.trim()).toBe('+16 MORE');
      expect(toggleBtn?.getAttribute('aria-expanded')).toBe('false');

      // Second card has only 3 skills -> no toggle button
      const secondCardToggle = cards[1].querySelector('[data-testid="experience-skills-toggle"]');
      expect(secondCardToggle).toBeNull();
    });

    it('should expand all 21 skills and collapse back to 5 when clicking the toggle button', () => {
      profileService.profile.set(richExperienceProfile);
      fixture.detectChanges();

      const normalizeAccessibleText = (value: string | null | undefined): string =>
        (value ?? '')
          .toLowerCase()
          .replace(/[^\p{L}\p{N}\s]/gu, ' ')
          .replace(/\s+/g, ' ')
          .trim();

      const firstCard = fixture.nativeElement.querySelector('[data-testid="experience-item"]');
      const toggleBtn = firstCard.querySelector(
        '[data-testid="experience-skills-toggle"]'
      ) as HTMLButtonElement;

      const initialAriaLabel = toggleBtn.getAttribute('aria-label');
      expect(initialAriaLabel).toBe('Show 16 more technologies for Front End Architect');
      expect(normalizeAccessibleText(initialAriaLabel)).toContain(
        normalizeAccessibleText(toggleBtn.textContent)
      );

      toggleBtn.click();
      fixture.detectChanges();

      expect(toggleBtn.getAttribute('aria-expanded')).toBe('true');
      expect(toggleBtn.textContent?.trim()).toBe('SHOW LESS');
      const expandedAriaLabel = toggleBtn.getAttribute('aria-label');
      expect(expandedAriaLabel).toBe('Show less technologies for Front End Architect');
      expect(expandedAriaLabel?.startsWith('Show less')).toBe(true);
      expect(expandedAriaLabel).toContain('Front End Architect');
      expect(normalizeAccessibleText(expandedAriaLabel)).toContain(
        normalizeAccessibleText(toggleBtn.textContent)
      );
      expect(firstCard.querySelectorAll('li.tag-deco').length).toBe(21);

      toggleBtn.click();
      fixture.detectChanges();

      expect(toggleBtn.getAttribute('aria-expanded')).toBe('false');
      expect(toggleBtn.textContent?.trim()).toBe('+16 MORE');
      const collapsedAriaLabel = toggleBtn.getAttribute('aria-label');
      expect(collapsedAriaLabel).toBe('Show 16 more technologies for Front End Architect');
      expect(normalizeAccessibleText(collapsedAriaLabel)).toContain(
        normalizeAccessibleText(toggleBtn.textContent)
      );
      expect(firstCard.querySelectorAll('li.tag-deco').length).toBe(5);
    });

    it('should preserve the Show less prefix when exp.title contains punctuation', () => {
      const punctuatedTitle = 'Lead Front-End & UI Architect';
      profileService.profile.set({
        ...richExperienceProfile,
        experience: [
          {
            ...richExperienceProfile.experience[0],
            title: punctuatedTitle,
          },
        ],
      });
      fixture.detectChanges();

      const toggleBtn = fixture.nativeElement.querySelector(
        '[data-testid="experience-skills-toggle"]'
      ) as HTMLButtonElement;

      toggleBtn.click();
      fixture.detectChanges();

      const expandedAriaLabel = toggleBtn.getAttribute('aria-label');
      expect(expandedAriaLabel).toBe(`Show less technologies for ${punctuatedTitle}`);
      expect(expandedAriaLabel?.startsWith('Show less')).toBe(true);
      expect(expandedAriaLabel).toContain(punctuatedTitle);
    });

    it('should align Spanish visible labels with aria-label prefixes on collapsed and expanded toggles', async () => {
      const localeService = TestBed.inject(LocaleService);
      localeService.setLocale('es');
      await localeService.loadCopy();
      try {
        profileService.profile.set(richExperienceProfile);
        fixture.detectChanges();

        const toggleBtn = fixture.nativeElement.querySelector(
          '[data-testid="experience-skills-toggle"]'
        ) as HTMLButtonElement;

        expect(toggleBtn.textContent?.trim()).toBe('+16 MÁS');
        const collapsedAria = toggleBtn.getAttribute('aria-label');
        expect(collapsedAria).toBe('+16 más tecnologías de Front End Architect');
        expect(collapsedAria?.toLowerCase().startsWith('+16 más')).toBe(true);

        toggleBtn.click();
        fixture.detectChanges();

        expect(toggleBtn.textContent?.trim()).toBe('VER MENOS');
        const expandedAria = toggleBtn.getAttribute('aria-label');
        expect(expandedAria).toBe('Ver menos tecnologías de Front End Architect');
        expect(expandedAria?.toLowerCase().startsWith('ver menos')).toBe(true);
      } finally {
        localeService.setLocale('en');
      }
    });
  });

  describe('structured editorial narrative and architectural notes', () => {
    const editorialProfile: LinkedInProfile = {
      ...mockProfile,
      experience: [
        {
          ...mockProfile.experience[0],
          id: 'exp-editorial',
          description: 'Raw LinkedIn line 1\nRaw LinkedIn line 2',
          summary: 'Leading enterprise Angular platform architecture and AI workflows.',
          highlights: [
            'Designed modular Nx monorepo libraries for enterprise teams.',
            'Standardized AI engineering workflows with custom skills and MCPs.',
          ],
          scope: 'Enterprise Angular platforms, Nx monorepos, and team mentoring.',
          impact: 'Accelerated cross-team delivery consistency and reusable standards.',
        },
        {
          ...mockProfile.experience[0],
          id: 'exp-fallback',
          description: 'Fallback summary line\n- Fallback bullet 1\n- Fallback bullet 2',
        },
      ],
    };

    it('should prioritize editorial summary and highlights over raw description', () => {
      profileService.profile.set(editorialProfile);
      fixture.detectChanges();

      const cards = fixture.nativeElement.querySelectorAll('[data-testid="experience-item"]');
      const summaryEl = cards[0].querySelector('[data-testid="experience-summary"]') as HTMLElement;
      const bullets = Array.from(cards[0].querySelectorAll('.timeline-achievements li')).map((el) =>
        (el as HTMLElement).textContent?.trim()
      );

      expect(summaryEl.textContent?.trim()).toBe(
        'Leading enterprise Angular platform architecture and AI workflows.'
      );
      expect(bullets).toEqual([
        'Designed modular Nx monorepo libraries for enterprise teams.',
        'Standardized AI engineering workflows with custom skills and MCPs.',
      ]);
    });

    it('should render accessible Director’s Cut collapsible notes and toggle Scope and Impact', () => {
      profileService.profile.set(editorialProfile);
      fixture.detectChanges();

      const cards = fixture.nativeElement.querySelectorAll('[data-testid="experience-item"]');
      const notesBtn = cards[0].querySelector(
        '[data-testid="experience-notes-toggle"]'
      ) as HTMLButtonElement | null;

      expect(notesBtn).toBeTruthy();
      expect(notesBtn?.getAttribute('aria-expanded')).toBe('false');
      expect(notesBtn?.getAttribute('aria-controls')).toBe('exp-notes-exp-editorial');
      expect(cards[0].querySelector('[data-testid="experience-notes-panel"]')).toBeNull();

      notesBtn?.click();
      fixture.detectChanges();

      const notesPanel = cards[0].querySelector(
        '[data-testid="experience-notes-panel"]'
      ) as HTMLElement | null;
      expect(notesBtn?.getAttribute('aria-expanded')).toBe('true');
      expect(notesPanel).toBeTruthy();
      expect(notesPanel?.getAttribute('id')).toBe('exp-notes-exp-editorial');
      expect(notesPanel?.getAttribute('role')).toBe('region');
      expect(cards[0].querySelector('[data-testid="experience-scope"]')?.textContent).toContain(
        'Enterprise Angular platforms, Nx monorepos, and team mentoring.'
      );
      expect(cards[0].querySelector('[data-testid="experience-impact"]')?.textContent).toContain(
        'Accelerated cross-team delivery consistency and reusable standards.'
      );

      notesBtn?.click();
      fixture.detectChanges();

      expect(notesBtn?.getAttribute('aria-expanded')).toBe('false');
      expect(cards[0].querySelector('[data-testid="experience-notes-panel"]')).toBeNull();
    });

    it('should fall back to getFirstParagraph and getAchievements and omit notes when editorial fields are absent', () => {
      profileService.profile.set(editorialProfile);
      fixture.detectChanges();

      const cards = fixture.nativeElement.querySelectorAll('[data-testid="experience-item"]');
      const summaryEl = cards[1].querySelector('[data-testid="experience-summary"]') as HTMLElement;
      const bullets = Array.from(cards[1].querySelectorAll('.timeline-achievements li')).map((el) =>
        (el as HTMLElement).textContent?.trim()
      );
      const notesToggle = cards[1].querySelector('[data-testid="experience-notes-toggle"]');

      expect(summaryEl.textContent?.trim()).toBe('Fallback summary line');
      expect(bullets).toEqual(['Fallback bullet 1', 'Fallback bullet 2']);
      expect(notesToggle).toBeNull();
    });

    it('should render normalized English AI, CSS, and single Front-End Development skill chips', () => {
      profileService.profile.set({
        ...mockProfile,
        experience: [
          {
            ...mockProfile.experience[0],
            id: 'exp-normalized',
            skills: ['Angular', 'TypeScript', 'AI', 'CSS', 'Front-End Development'],
          },
        ],
      });
      fixture.detectChanges();

      const tags = Array.from(
        fixture.nativeElement.querySelectorAll('.timeline-tags li.tag-deco')
      ).map((el) => (el as HTMLElement).textContent?.trim());
      expect(tags).toEqual(['Angular', 'TypeScript', 'AI', 'CSS', 'Front-End Development']);
      expect(tags).not.toContain('IA');
      expect(tags).not.toContain('Cascading Style Sheets (CSS)');
      expect(tags).not.toContain('Front-end Engineering');
    });
  });
});
