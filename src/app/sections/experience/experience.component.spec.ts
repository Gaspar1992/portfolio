import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { type LinkedInProfile, ProfileService } from '@core';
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
    expect(tags).toEqual(['TypeScript', 'Angular']);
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
});
