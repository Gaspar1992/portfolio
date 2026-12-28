import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { type LinkedInProfile, ProfileService } from '@core';
import { SectionHighlightService } from '@core/services/section-highlight.service';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AboutComponent } from './about.component';

describe('AboutComponent', () => {
  let component: AboutComponent;
  let fixture: ComponentFixture<AboutComponent>;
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
    profilePictureUrl: 'https://example.com/photo.jpg',
    location: {
      city: 'Madrid',
      country: 'Spain',
      countryCode: 'ES',
    },
    summary:
      'First paragraph of summary.\n\nSecond paragraph with more details.\n\nThird paragraph.',
    industry: 'Technology',
    experience: [],
    education: [],
    skills: [
      { name: 'Angular', expert: true },
      { name: 'TypeScript', expert: true },
      { name: 'Node.js', expert: true },
      { name: 'React', expert: true },
      { name: 'Python', expert: true },
      { name: 'AWS', expert: false },
      { name: 'Docker', expert: false },
    ],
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
      imports: [AboutComponent],
      providers: [
        {
          provide: ProfileService,
          useValue: {
            profile: signal<LinkedInProfile | null>(null),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AboutComponent);
    component = fixture.componentInstance;
    profileService = TestBed.inject(ProfileService);
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should get initials from full name', () => {
    expect(component.getInitials('John Doe')).toBe('JD');
    expect(component.getInitials('John Michael Doe')).toBe('JMD');
    expect(component.getInitials('')).toBe('');
    expect(component.getInitials(undefined)).toBe('');
  });

  it('should extract first paragraph from summary', () => {
    profileService.profile.set(mockProfile);
    expect(component.getFirstParagraph()).toBe('First paragraph of summary.');
  });

  it('should extract remaining paragraphs from summary', () => {
    profileService.profile.set(mockProfile);
    const paragraphs = component.getSummaryParagraphs();
    expect(paragraphs.length).toBe(2);
    expect(paragraphs[0]).toBe('Second paragraph with more details.');
    expect(paragraphs[1]).toBe('Third paragraph.');
  });

  it('should get top 6 skills', () => {
    profileService.profile.set(mockProfile);
    const topSkills = component.getTopSkills();
    expect(topSkills.length).toBe(6);
    expect(topSkills[0].name).toBe('Angular');
    expect(topSkills[5].name).toBe('AWS');
  });

  it('should display profile image when available', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const img = fixture.nativeElement.querySelector('.portrait-image');
    expect(img).toBeTruthy();
    expect(img.getAttribute('src')).toBe('https://example.com/photo.jpg');
    expect(img.getAttribute('alt')).toContain('John Doe');
  });

  it('should display placeholder when no profile image', () => {
    const profileWithoutImage = { ...mockProfile, profilePictureUrl: null };
    profileService.profile.set(profileWithoutImage);
    fixture.detectChanges();

    const placeholder = fixture.nativeElement.querySelector('.portrait-placeholder');
    expect(placeholder).toBeTruthy();
    expect(placeholder.textContent).toContain('JD');
  });

  it('should have correct section id for navigation', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const section = fixture.nativeElement.querySelector('section');
    expect(section.getAttribute('id')).toBe('about');
  });

  it('should render single-paragraph summary without quote-deco', () => {
    const singleParaProfile = { ...mockProfile, summary: 'Single concise bio paragraph.' };
    profileService.profile.set(singleParaProfile);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.quote-deco')).toBeNull();
    const summary = fixture.nativeElement.querySelector('.about-summary');
    expect(summary).toBeTruthy();
    expect(summary.textContent).toContain('Single concise bio paragraph.');
  });

  it('should separate .corner-deco and .card-deco into nested shell and card elements', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const shell = fixture.nativeElement.querySelector('.about-shell');
    const card = shell?.querySelector(':scope > .about-card');
    expect(shell).toBeTruthy();
    expect(card).toBeTruthy();
    expect(shell.classList.contains('corner-deco')).toBe(true);
    expect(shell.classList.contains('card-deco')).toBe(false);
    expect(card.classList.contains('card-deco')).toBe(true);
    expect(card.classList.contains('corner-deco')).toBe(false);
  });

  it('should render top skills as accessible native buttons and trigger skill navigation on click', () => {
    const highlightService = TestBed.inject(SectionHighlightService);
    const selectSpy = vi
      .spyOn(highlightService, 'selectSkillAndNavigate')
      .mockImplementation(() => {});

    profileService.profile.set({
      ...mockProfile,
      featuredSkills: [
        'Architectural Design',
        'Angular',
        'TypeScript',
        'Nx monorepo',
        'Design Patterns',
        'AI',
      ],
    });
    fixture.detectChanges();

    const buttons = Array.from(
      fixture.nativeElement.querySelectorAll('[data-testid="about-skill-tag"]')
    ) as HTMLButtonElement[];

    expect(buttons.length).toBe(6);
    for (const btn of buttons) {
      expect(btn.tagName).toBe('BUTTON');
      expect(btn.getAttribute('type')).toBe('button');
      expect(btn.getAttribute('aria-label')).toContain('Technical Repertoire');
    }

    const aiButton = buttons.find((btn) => btn.textContent?.includes('AI'));
    expect(aiButton).toBeTruthy();
    aiButton?.click();

    expect(selectSpy).toHaveBeenCalledWith('AI');
  });
});
