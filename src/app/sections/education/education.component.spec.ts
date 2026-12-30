import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { type LinkedInProfile, ProfileService } from '@core';
import { SectionHighlightService } from '@core/services/section-highlight.service';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EducationComponent } from './education.component';

describe('EducationComponent', () => {
  let component: EducationComponent;
  let fixture: ComponentFixture<EducationComponent>;
  let profileService: ProfileService;
  let highlightService: { highlightAndNavigate: ReturnType<typeof vi.fn> };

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
    education: [
      {
        id: 'edu1',
        school: 'MIT',
        degree: 'Master of Science',
        fieldOfStudy: 'Computer Science',
        startDate: '2018-09-01',
        endDate: '2020-06-30',
        grade: '3.9 GPA',
        activities: 'Research Assistant',
      },
      {
        id: 'edu2',
        school: 'Stanford University',
        degree: 'Bachelor of Science',
        fieldOfStudy: 'Software Engineering',
        startDate: '2014-09-01',
        endDate: '2018-06-30',
        grade: null,
        activities: null,
        relatedProjectIds: ['proj-001', 'proj-002', 'proj-missing'],
      },
    ],
    skills: [],
    certifications: [],
    projects: [
      {
        id: 'proj-001',
        name: 'Tradams - RetroGame',
        description: 'Retro Z80 game',
        url: 'https://example.com/tradams',
        technologies: ['Assembly language'],
        startDate: '2017-01-01',
        endDate: '2018-01-01',
      },
      {
        id: 'proj-002',
        slug: 'vesper-engine',
        name: 'Vesper',
        description: '3D C++ game',
        url: null,
        technologies: ['C++', 'OpenGL'],
        startDate: '2016-09-01',
        endDate: '2017-06-01',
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
    highlightService = {
      highlightAndNavigate: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [EducationComponent],
      providers: [
        {
          provide: ProfileService,
          useValue: {
            profile: signal<LinkedInProfile | null>(null),
          },
        },
        {
          provide: SectionHighlightService,
          useValue: highlightService,
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(EducationComponent);
    component = fixture.componentInstance;
    profileService = TestBed.inject(ProfileService);
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should display education cards', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const educationCards = fixture.nativeElement.querySelectorAll('.diploma');
    expect(educationCards.length).toBe(2);
  });

  it('should display degree and school information', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const firstCard = fixture.nativeElement.querySelector('.diploma');
    expect(firstCard.textContent).toContain('Master of Science');
    expect(firstCard.textContent).toContain('MIT');
    expect(firstCard.textContent).toContain('Computer Science');
  });

  it('should display grade when available', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const cards = fixture.nativeElement.querySelectorAll('.diploma');
    const firstCardGrade = cards[0].querySelector('.diploma-grade');
    expect(firstCardGrade.textContent).toContain('3.9 GPA');

    const secondCardGrade = cards[1].querySelector('.diploma-grade');
    expect(secondCardGrade).toBeNull();
  });

  it('should show empty state when no education', () => {
    const profileNoEducation = { ...mockProfile, education: [] };
    profileService.profile.set(profileNoEducation);
    fixture.detectChanges();

    const emptyState = fixture.nativeElement.querySelector(
      '[data-testid="education-empty"][role="status"]'
    );
    expect(emptyState.textContent).toContain('No education information available');
  });

  it('should have correct section id for navigation', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const section = fixture.nativeElement.querySelector('section');
    expect(section.getAttribute('id')).toBe('education');
  });

  it('should render semantic ul > li > article without role="listitem" or prohibited aria-label', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const list = fixture.nativeElement.querySelector('ul[data-testid="education-grid"]');
    expect(list).toBeTruthy();

    const articles = list.querySelectorAll(':scope > li > article[data-testid="education-card"]');
    expect(articles.length).toBe(2);
    expect(fixture.nativeElement.querySelectorAll('[role="listitem"]').length).toBe(0);

    const grade = fixture.nativeElement.querySelector('.diploma-grade');
    expect(grade.getAttribute('aria-label')).toBeNull();
    expect(grade.querySelector('.sr-only')?.textContent).toBe('Grade: ');
  });

  it('should render complete diploma header copy with recipient name and fallback when fullName is empty', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const presents = fixture.nativeElement.querySelector('[data-testid="education-presents"]');
    expect(presents.textContent.trim()).toBe('Awarded to John Doe');
    expect(presents.textContent).not.toContain('This certifies that');

    profileService.profile.set({ ...mockProfile, fullName: '' });
    fixture.detectChanges();

    const fallbackPresents = fixture.nativeElement.querySelector(
      '[data-testid="education-presents"]'
    );
    expect(fallbackPresents.textContent.trim()).toBe('Academic Record');
  });

  it('should render activities when populated and omit when null', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const cards = fixture.nativeElement.querySelectorAll('.diploma');
    const firstActivities = cards[0].querySelector('[data-testid="education-activities"]');
    expect(firstActivities).toBeTruthy();
    expect(firstActivities.textContent).toContain('Research Assistant');

    const secondActivities = cards[1].querySelector('[data-testid="education-activities"]');
    expect(secondActivities).toBeNull();
  });

  it('should render monochrome Art Deco diamond glyph in divider-icon without color emoji', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const dividerIcon = fixture.nativeElement.querySelector('.divider-icon');
    expect(dividerIcon?.textContent?.trim()).toBe('◈');
    expect(dividerIcon?.textContent).not.toContain('🎓');
  });

  it('should render related university project chips and navigate to projects on click', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const cards = fixture.nativeElement.querySelectorAll('.diploma');
    expect(cards[0].querySelector('[data-testid="education-related-projects"]')).toBeNull();

    const archiveBlock = cards[1].querySelector('[data-testid="education-related-projects"]');
    expect(archiveBlock).toBeTruthy();
    expect(archiveBlock.textContent).toContain('University Archive');

    const chips = cards[1].querySelectorAll(
      'button[data-testid="education-related-project-chip"]'
    ) as NodeListOf<HTMLButtonElement>;
    expect(chips.length).toBe(2);
    expect(chips[0].textContent).toContain('Tradams - RetroGame');
    expect(chips[0].getAttribute('aria-label')).toBe(
      'Open Tradams - RetroGame in Featured Productions'
    );
    expect(chips[1].textContent).toContain('Vesper');
    expect(chips[1].getAttribute('aria-label')).toBe('Open Vesper in Featured Productions');

    chips[0].click();
    expect(highlightService.highlightAndNavigate).toHaveBeenCalledWith({
      section: 'projects',
      itemIds: ['proj-001'],
      focusItemId: 'proj-001',
      subPath: undefined,
    });

    chips[1].click();
    expect(highlightService.highlightAndNavigate).toHaveBeenCalledWith({
      section: 'projects',
      itemIds: ['proj-002'],
      focusItemId: 'proj-002',
      subPath: 'vesper-engine',
    });
  });
});
