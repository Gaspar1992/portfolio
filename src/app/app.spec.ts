import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { KeyboardNavigationService, type LinkedInProfile, ProfileService } from '@core';
import { vi } from 'vitest';
import { App } from './app';

describe('App', () => {
  let fixture: ComponentFixture<App>;
  let component: App;
  let titleService: Title;

  const sampleProfile: LinkedInProfile = {
    _meta: { source: 'test', syncedAt: '2024-01-01', profileId: 'test' },
    firstName: 'Test',
    lastName: 'User',
    fullName: 'Test User',
    headline: 'Test Developer',
    email: 'test@example.com',
    linkedInUrl: null,
    vanityName: null,
    profilePictureUrl: null,
    location: { city: 'Madrid', country: 'Spain', countryCode: 'ES' },
    summary: 'Test summary',
    industry: 'Technology',
    experience: [],
    education: [],
    skills: [],
    certifications: [],
    projects: [],
    languages: [],
    contactInfo: { email: 'test@example.com', website: null, github: null, twitter: null },
    interests: [],
    honors: [],
  };

  const mockProfileService = {
    profile: signal<LinkedInProfile | null>(null),
  };

  const mockKeyboardNavService = {
    currentSectionIndex: signal(0),
    isNavigatingWithKeyboard: signal(false),
    isKeyboardPanelOpen: signal(false),
    getTotalSections: vi.fn().mockReturnValue(8),
    getAllSections: vi.fn().mockReturnValue([
      { id: 'hero', label: 'Home' },
      { id: 'about', label: 'About' },
      { id: 'experience', label: 'Experience' },
      { id: 'skills', label: 'Skills' },
      { id: 'education', label: 'Education' },
      { id: 'projects', label: 'Projects' },
      { id: 'certifications', label: 'Certifications' },
      { id: 'contact', label: 'Contact' },
    ]),
    getCurrentSection: vi.fn().mockReturnValue({ id: 'hero', label: 'Home' }),
    navigateToSection: vi.fn(),
  };

  beforeEach(async () => {
    mockProfileService.profile.set(null);

    await TestBed.configureTestingModule({
      imports: [App],
      providers: [
        { provide: ProfileService, useValue: mockProfileService },
        { provide: KeyboardNavigationService, useValue: mockKeyboardNavService },
      ],
    }).compileComponents();

    titleService = TestBed.inject(Title);
    fixture = TestBed.createComponent(App);
    component = fixture.componentInstance;
  });

  it('should create the app', () => {
    expect(component).toBeTruthy();
  });

  it('should update page title when profile signal resolves', () => {
    const setTitleSpy = vi.spyOn(titleService, 'setTitle');
    mockProfileService.profile.set(sampleProfile);
    fixture.detectChanges();

    expect(setTitleSpy).toHaveBeenCalledWith('Test User | Test Developer');
  });

  it('should delegate rewindToStart to KeyboardNavigationService', () => {
    component.rewindToStart();
    expect(mockKeyboardNavService.navigateToSection).toHaveBeenCalledWith(0);
  });

  it('should render footer as a top-level landmark outside main inside .film-container', () => {
    mockProfileService.profile.set(sampleProfile);
    fixture.detectChanges();

    const container = fixture.nativeElement.querySelector('.film-container');
    const main = container.querySelector('main');
    const footer = container.querySelector('footer[data-testid="footer"]');

    expect(footer).toBeTruthy();
    expect(main.contains(footer)).toBe(false);
    expect(container.querySelector(':scope > app-footer')).toBeTruthy();
  });
});
