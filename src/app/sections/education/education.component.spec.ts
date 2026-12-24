import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { type LinkedInProfile, ProfileService } from '@core';
import { beforeEach, describe, expect, it } from 'vitest';
import { EducationComponent } from './education.component';

describe('EducationComponent', () => {
  let component: EducationComponent;
  let fixture: ComponentFixture<EducationComponent>;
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
      },
    ],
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
      imports: [EducationComponent],
      providers: [
        {
          provide: ProfileService,
          useValue: {
            profile: signal<LinkedInProfile | null>(null),
          },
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

    const emptyState = fixture.nativeElement.querySelector('[role="status"]');
    expect(emptyState.textContent).toContain('No education information available');
  });

  it('should have correct section id for navigation', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const section = fixture.nativeElement.querySelector('section');
    expect(section.getAttribute('id')).toBe('education');
  });

  it('should not render additional courses block when certifications are empty', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const details = fixture.nativeElement.querySelector('[data-testid="education-courses"]');
    expect(details).toBeNull();
  });

  it('should render collapsed Additional Training & Courses prioritizing university and Angular courses without UDE or Valid indefinitely', () => {
    const profileWithCerts: LinkedInProfile = {
      ...mockProfile,
      certifications: [
        {
          id: 'c1',
          name: 'Node: De Cero a Experto',
          issuingOrganization: 'Udemy',
          issueDate: '2020-03-01',
          expirationDate: null,
          credentialUrl: 'https://udemy.com/cert/1',
        },
        {
          id: 'c2',
          name: 'Angular Avanzado',
          issuingOrganization: 'Udemy',
          issueDate: '2019-07-01',
          expirationDate: null,
          credentialUrl: 'https://udemy.com/cert/2',
        },
        {
          id: 'c3',
          name: 'SCRUM, LEAN y KANBAN',
          issuingOrganization: "Universitat d'Alacant",
          issueDate: '2019-05-01',
          expirationDate: null,
          credentialUrl: null,
        },
        {
          id: 'c4',
          name: 'REDUX en Angular con NGRX',
          issuingOrganization: 'Udemy',
          issueDate: '2019-09-01',
          expirationDate: null,
          credentialUrl: 'https://udemy.com/cert/4',
        },
      ],
    };

    profileService.profile.set(profileWithCerts);
    fixture.detectChanges();

    const details = fixture.nativeElement.querySelector(
      '[data-testid="education-courses"]'
    ) as HTMLDetailsElement;
    expect(details).toBeTruthy();
    expect(details.open).toBe(false);

    const summary = fixture.nativeElement.querySelector('[data-testid="education-courses-toggle"]');
    expect(summary.textContent).toContain('Additional Training & Courses');

    const names = Array.from(
      fixture.nativeElement.querySelectorAll('[data-testid="education-course-name"]')
    ).map((el) => (el as HTMLElement).textContent?.trim());

    expect(names).toEqual([
      'SCRUM, LEAN y KANBAN',
      'REDUX en Angular con NGRX',
      'Angular Avanzado',
      'Node: De Cero a Experto',
    ]);

    const sectionText = fixture.nativeElement.textContent ?? '';
    expect(sectionText).not.toContain('Valid indefinitely');
    expect(sectionText).not.toContain('UDE');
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
});
