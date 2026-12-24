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

  it('should delegate skipToMainContent to KeyboardNavigationService', () => {
    mockKeyboardNavService.navigateToSection.mockClear();
    const event = { preventDefault: vi.fn() } as unknown as Event;

    component.skipToMainContent(event);

    expect(event.preventDefault).toHaveBeenCalled();
    expect(mockKeyboardNavService.navigateToSection).toHaveBeenCalledWith(0);
  });

  it('should render accessible skip-link, main-content landmark, and cinema viewport region', () => {
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;

    const skipLink = el.querySelector<HTMLAnchorElement>('.skip-link');
    expect(skipLink?.getAttribute('href')).toBe('#main-content');

    const main = el.querySelector<HTMLElement>('main#main-content');
    expect(main?.getAttribute('tabindex')).toBe('-1');

    const viewport = el.querySelector<HTMLElement>('.cinema-screen-viewport');
    expect(viewport?.getAttribute('tabindex')).toBe('0');
    expect(viewport?.getAttribute('role')).toBe('region');
    expect(viewport?.getAttribute('aria-label')).toBeTruthy();
  });
});
