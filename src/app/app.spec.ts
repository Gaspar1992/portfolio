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

  const requestedSections = signal<ReadonlySet<string>>(new Set());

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
    navigateToSection: vi.fn((index: number) => {
      const sections = mockKeyboardNavService.getAllSections();
      const target = sections[index];
      if (target) {
        requestedSections.update((current) => new Set([...current, target.id]));
      }
    }),
    isSectionRequested: vi.fn((sectionId: string) => requestedSections().has(sectionId)),
  };

  beforeEach(async () => {
    mockProfileService.profile.set(null);
    requestedSections.set(new Set());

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

  it('should render lightweight placeholders with matching ids before deferred sections hydrate', () => {
    mockProfileService.profile.set(sampleProfile);
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement;
    for (const id of [
      'about',
      'experience',
      'skills',
      'education',
      'projects',
      'certifications',
      'contact',
    ]) {
      const placeholder = host.querySelector(`div#${id}.cinema-slide.deferred-section-placeholder`);
      expect(placeholder).toBeTruthy();
    }
  });

  it('should hydrate a deferred section when requested via keyboard navigation', async () => {
    mockProfileService.profile.set(sampleProfile);
    fixture.detectChanges();

    mockKeyboardNavService.navigateToSection(1); // 'about'
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector('app-about')).toBeTruthy();
    expect(host.querySelectorAll('#about').length).toBe(1);
  });
});
