import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { type LinkedInProfile, ProfileService } from '@core';
import { beforeEach, describe, expect, it } from 'vitest';
import { ProjectsComponent } from './projects.component';

describe('ProjectsComponent', () => {
  let component: ProjectsComponent;
  let fixture: ComponentFixture<ProjectsComponent>;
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
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should display project cards', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const projectCards = fixture.nativeElement.querySelectorAll('.project-card');
    expect(projectCards.length).toBe(2);
  });

  it('should display project name as heading', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const headings = fixture.nativeElement.querySelectorAll('h3');
    expect(headings[0].textContent).toContain('E-commerce Platform');
    expect(headings[1].textContent).toContain('Task Management App');
  });

  it('should display project date range in header without duplicating technologies', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const firstCard = fixture.nativeElement.querySelectorAll('.project-card')[0];
    const projectType = firstCard.querySelector('.project-type');
    expect(projectType.textContent).toContain('2023');
    expect(projectType.textContent).not.toContain('Angular');
  });

  it('should sort projects newest first by startDate', () => {
    const unsortedProfile = {
      ...mockProfile,
      projects: [mockProfile.projects[1], mockProfile.projects[0]],
    };
    profileService.profile.set(unsortedProfile);
    fixture.detectChanges();

    const headings = fixture.nativeElement.querySelectorAll('h3');
    expect(headings[0].textContent).toContain('E-commerce Platform');
    expect(headings[1].textContent).toContain('Task Management App');
  });

  it('should compute platform-specific aria-label for project links', () => {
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

    const links = fixture.nativeElement.querySelectorAll('.project-links a');
    expect(links[0].getAttribute('aria-label')).toBe('Watch project Retro Game on YouTube');
    expect(links[1].getAttribute('aria-label')).toBe('View project E-commerce Platform on GitHub');
  });

  it('should display view project link when URL is available', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const projectLinks = fixture.nativeElement.querySelectorAll('.project-links a');
    expect(projectLinks.length).toBe(1);
    expect(projectLinks[0].getAttribute('href')).toBe('https://github.com/johndoe/ecommerce');
    expect(projectLinks[0].getAttribute('target')).toBe('_blank');
  });

  it('should not display link when project URL is null', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const cards = fixture.nativeElement.querySelectorAll('.project-card');
    const secondCardLinks = cards[1].querySelectorAll('.project-links');
    expect(secondCardLinks.length).toBe(0);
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

  it('should render playbill production number and platform label', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const cards = fixture.nativeElement.querySelectorAll('.project-card');
    expect(cards[0].querySelector('.playbill-number').textContent).toContain('PROD. 01');
    expect(cards[0].querySelector('.playbill-platform').textContent).toContain('GITHUB');
    expect(cards[1].querySelector('.playbill-number').textContent).toContain('PROD. 02');
    expect(cards[1].querySelector('.playbill-platform').textContent).toContain('ARCHIVE');
  });

  it('should render spotlight narrative, preview image, all technologies, and destination CTA', () => {
    const spotlightProfile: LinkedInProfile = {
      ...mockProfile,
      projects: [
        {
          id: 'proj-004',
          name: 'Angular-helpers',
          description: 'Base description',
          url: 'https://github.com/Gaspar1992/angular-helpers',
          technologies: ['Angular', 'TypeScript', 'Web Workers', 'Playwright', 'Vitest', 'Signals'],
          startDate: '2026-03-22',
          endDate: null,
          images: [],
          featured: true,
          badge: 'Feature Premiere',
          category: 'GitHub · Open Source',
          ctaLabel: 'Explore on GitHub',
          narrative: {
            challenge: 'Prevent ReDoS.',
            architecture: 'Web Worker sandbox.',
            impact: 'Zero UI freezes.',
          },
          preview: {
            src: 'images/projects/angular-helpers-architecture.svg',
            alt: 'Architecture diagram',
            width: 480,
            height: 540,
          },
        },
      ],
    };

    profileService.profile.set(spotlightProfile);
    fixture.detectChanges();

    const card = fixture.nativeElement.querySelector('[data-testid="project-card"]');
    expect(card.querySelector('.playbill-number').textContent).toContain(
      'Feature Premiere · PROD. 01'
    );
    expect(card.querySelector('.playbill-platform').textContent).toContain('GitHub · Open Source');

    const previewImg = card.querySelector('[data-testid="project-preview"] img');
    expect(previewImg).toBeTruthy();
    expect(previewImg.getAttribute('loading')).toBe('lazy');
    expect(previewImg.getAttribute('width')).toBe('480');
    expect(previewImg.getAttribute('height')).toBe('540');

    const narrative = card.querySelector('[data-testid="project-narrative"]');
    expect(narrative.textContent).toContain('Challenge:');
    expect(narrative.textContent).toContain('Architecture:');
    expect(narrative.textContent).toContain('Impact:');

    const tags = card.querySelectorAll('.tag-deco');
    expect(tags.length).toBe(6);

    const cta = card.querySelector('[data-testid="project-link"]');
    expect(cta.textContent.trim()).toBe('Explore on GitHub');
  });

  it('should render collapsible archive with Watch on YouTube links and Academic Archive badge for Vesper', () => {
    const archiveProfile: LinkedInProfile = {
      ...mockProfile,
      projects: [
        {
          ...mockProfile.projects[0],
          id: 'proj-004',
          name: 'Angular-helpers',
          featured: true,
          ctaLabel: 'Explore on GitHub',
        },
        {
          id: 'proj-001',
          name: 'Tradams - RetroGame',
          description: 'CPC game',
          url: 'https://www.youtube.com/watch?v=Xv-AejgvziU',
          technologies: ['Assembly language'],
          startDate: '2017-01-01',
          endDate: '2018-01-01',
          featured: false,
          ctaLabel: 'Watch on YouTube',
        },
        {
          id: 'proj-002',
          name: 'Vesper',
          description: 'C++ game',
          url: null,
          technologies: ['C++', 'OpenGL'],
          startDate: '2016-09-01',
          endDate: '2017-06-01',
          associatedWith: "Universitat d'Alacant",
          featured: false,
          ctaLabel: 'Academic Archive',
        },
        {
          id: 'proj-003',
          name: 'Dangerous Dave',
          description: 'SFML game',
          url: 'https://www.youtube.com/watch?v=ovoS_6A6TxA',
          technologies: ['C++', 'SFML'],
          startDate: '2016-06-01',
          endDate: '2016-07-01',
          featured: false,
          ctaLabel: 'Watch on YouTube',
        },
      ],
    };

    profileService.profile.set(archiveProfile);
    fixture.detectChanges();

    const toggle = fixture.nativeElement.querySelector('[data-testid="projects-archive-toggle"]');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.textContent).toContain('Early Works & University Archive (2016–2018)');
    expect(toggle.textContent).toContain('3 Productions');

    const archiveCards = fixture.nativeElement.querySelectorAll(
      '[data-testid="archive-project-card"]'
    );
    expect(archiveCards.length).toBe(3);

    const vesperCard = archiveCards[1];
    expect(vesperCard.querySelector('[data-testid="project-link"]')).toBeNull();
    expect(vesperCard.querySelector('[data-testid="project-archive-badge"]').textContent).toContain(
      "Academic Archive · Universitat d'Alacant"
    );

    expect(archiveCards[0].querySelector('[data-testid="project-link"]').textContent.trim()).toBe(
      'Watch on YouTube'
    );
    expect(archiveCards[2].querySelector('[data-testid="project-link"]').textContent.trim()).toBe(
      'Watch on YouTube'
    );

    // Toggle collapse
    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(
      fixture.nativeElement.querySelector('[data-testid="projects-archive-panel"]')
    ).toBeNull();

    // Toggle expand back
    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(
      fixture.nativeElement.querySelector('[data-testid="projects-archive-panel"]')
    ).toBeTruthy();
  });

  it('should not misclassify spoofed URLs containing github.com or youtube.com substrings', () => {
    const spoofedGithubPath = {
      ...mockProfile.projects[0],
      url: 'https://evil.example/github.com/repo',
    };
    const spoofedGithubHost = {
      ...mockProfile.projects[0],
      url: 'https://github.com.evil.example/repo',
    };
    const spoofedYoutubePath = {
      ...mockProfile.projects[0],
      url: 'https://evil.example/youtube.com/watch?v=1',
    };
    const spoofedYoutubeHost = {
      ...mockProfile.projects[0],
      url: 'https://youtube.com.evil.example/watch?v=1',
    };
    const nonHttpUrl = {
      ...mockProfile.projects[0],
      url: 'javascript://github.com/%0aalert(1)',
    };
    const invalidUrl = {
      ...mockProfile.projects[0],
      url: 'not a valid url github.com',
    };

    for (const project of [
      spoofedGithubPath,
      spoofedGithubHost,
      spoofedYoutubePath,
      spoofedYoutubeHost,
      nonHttpUrl,
      invalidUrl,
    ]) {
      expect(component.getProjectPlatform(project)).toBe('ARCHIVE');
      expect(component.getProjectCtaLabel(project)).toBe('View Project');
      expect(component.getProjectAriaLabel(project)).toBe(
        `View project ${project.name} in a new tab`
      );
    }
  });

  it('should classify valid GitHub and YouTube URLs by exact hostname', () => {
    const githubUrls = [
      'https://github.com/Gaspar1992/angular-helpers',
      'https://www.github.com/Gaspar1992/angular-helpers',
    ];
    for (const url of githubUrls) {
      const project = { ...mockProfile.projects[0], url };
      expect(component.getProjectPlatform(project)).toBe('GITHUB');
      expect(component.getProjectCtaLabel(project)).toBe('Explore on GitHub');
      expect(component.getProjectAriaLabel(project)).toBe(`View project ${project.name} on GitHub`);
    }

    const youtubeUrls = [
      'https://youtube.com/watch?v=123',
      'https://www.youtube.com/watch?v=123',
      'https://m.youtube.com/watch?v=123',
      'https://youtu.be/123',
    ];
    for (const url of youtubeUrls) {
      const project = { ...mockProfile.projects[0], url };
      expect(component.getProjectPlatform(project)).toBe('YOUTUBE');
      expect(component.getProjectCtaLabel(project)).toBe('Watch on YouTube');
      expect(component.getProjectAriaLabel(project)).toBe(
        `Watch project ${project.name} on YouTube`
      );
    }
  });
});
