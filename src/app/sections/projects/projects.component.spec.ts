import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { type LinkedInProfile, ProfileService, ViewModeService } from '@core';
import { beforeEach, describe, expect, it } from 'vitest';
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
    viewModeService = TestBed.inject(ViewModeService);
    viewModeService.theme.set('sepia');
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

    const links = fixture.nativeElement.querySelectorAll('.project-links a');
    expect(links[0].getAttribute('aria-label')).toBeNull();
    expect(links[0].textContent.trim()).toBe('Watch on YouTube: Retro Game');
    expect(links[0].querySelector('.sr-only')?.textContent).toBe(': Retro Game');

    expect(links[1].getAttribute('aria-label')).toBeNull();
    expect(links[1].textContent.trim()).toBe('Explore on GitHub: E-commerce Platform');
    expect(links[1].querySelector('.sr-only')?.textContent).toBe(': E-commerce Platform');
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

  it('should render semantic ul > li > article and ul.project-tags without role="listitem"', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const list = fixture.nativeElement.querySelector('ul[data-testid="projects-grid"]');
    expect(list).toBeTruthy();

    const articles = list.querySelectorAll(':scope > li > article[data-testid="project-card"]');
    expect(articles.length).toBe(2);
    expect(fixture.nativeElement.querySelectorAll('[role="listitem"]').length).toBe(0);

    const tagsLists = fixture.nativeElement.querySelectorAll('ul.project-tags');
    expect(tagsLists.length).toBe(2);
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
  });
});
