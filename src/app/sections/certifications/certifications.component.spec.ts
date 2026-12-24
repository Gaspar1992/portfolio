import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { type LinkedInProfile, ProfileService } from '@core';
import { beforeEach, describe, expect, it } from 'vitest';
import { CertificationsComponent } from './certifications.component';

describe('CertificationsComponent', () => {
  let component: CertificationsComponent;
  let fixture: ComponentFixture<CertificationsComponent>;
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
    certifications: [
      {
        id: 'cert1',
        name: 'AWS Solutions Architect',
        issuingOrganization: 'Amazon Web Services',
        issueDate: '2023-01-15',
        expirationDate: '2026-01-15',
        credentialUrl: 'https://aws.amazon.com/certification/123',
      },
      {
        id: 'cert2',
        name: 'Google Cloud Professional',
        issuingOrganization: 'Google Cloud',
        issueDate: '2022-06-01',
        expirationDate: null,
        credentialUrl: null,
      },
    ],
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
      imports: [CertificationsComponent],
      providers: [
        {
          provide: ProfileService,
          useValue: {
            profile: signal<LinkedInProfile | null>(null),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CertificationsComponent);
    component = fixture.componentInstance;
    profileService = TestBed.inject(ProfileService);
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should get badge for AWS certification', () => {
    expect(component.getBadge('Amazon Web Services')).toBe('AWS');
    expect(component.getBadge('AWS Training')).toBe('AWS');
  });

  it('should get badge for Google certification', () => {
    expect(component.getBadge('Google Cloud')).toBe('GCP');
    expect(component.getBadge('Google Professional')).toBe('GCP');
  });

  it('should get default badge for other organizations', () => {
    expect(component.getBadge('Microsoft')).toBe('MIC');
    expect(component.getBadge('Oracle Corporation')).toBe('ORA');
  });

  it('should format date to year only', () => {
    expect(component.formatDate('2023-01-15')).toBe('2023');
    expect(component.formatDate('2022-06-01')).toBe('2022');
  });

  it('should render full certification title without JS truncation', () => {
    const longTitle = 'This is a very long certification title that exceeds the 45 character limit';
    profileService.profile.set({
      ...mockProfile,
      certifications: [
        {
          ...mockProfile.certifications[0],
          name: longTitle,
        },
      ],
    });
    fixture.detectChanges();

    const heading = fixture.nativeElement.querySelector('.cert-info h3');
    expect(heading.textContent).toBe(longTitle);
  });

  it('should display certification items', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const certItems = fixture.nativeElement.querySelectorAll('.cert-item');
    expect(certItems.length).toBe(2);
  });

  it('should display credential link when available', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const links = fixture.nativeElement.querySelectorAll('.cert-link');
    expect(links.length).toBe(1);
    expect(links[0].getAttribute('href')).toBe('https://aws.amazon.com/certification/123');
  });

  it('should show valid indefinitely for no expiration date', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const certItems = fixture.nativeElement.querySelectorAll('.cert-item');
    expect(certItems[1].textContent).toContain('Valid indefinitely');
  });

  it('should show empty state when no certifications', () => {
    const profileNoCerts = { ...mockProfile, certifications: [] };
    profileService.profile.set(profileNoCerts);
    fixture.detectChanges();

    const emptyState = fixture.nativeElement.querySelector('[role="status"]');
    expect(emptyState.textContent).toContain('No certifications available');
  });

  it('should have correct section id for navigation', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const section = fixture.nativeElement.querySelector('section');
    expect(section.getAttribute('id')).toBe('certifications');
  });

  it('should split certifications into 4 featured and lazily mount archived credentials on toggle', () => {
    const sixCerts = Array.from({ length: 6 }, (_, i) => ({
      ...mockProfile.certifications[0],
      id: `cert-${i + 1}`,
      name: `Certification ${i + 1}`,
    }));
    profileService.profile.set({ ...mockProfile, certifications: sixCerts });
    fixture.detectChanges();

    const featured = fixture.nativeElement.querySelectorAll(
      '[data-testid="certifications-list"] .cert-item'
    );
    const archive = fixture.nativeElement.querySelector(
      '[data-testid="certifications-archive"]'
    ) as HTMLDetailsElement;

    expect(featured.length).toBe(4);
    expect(archive).toBeTruthy();
    expect(archive.querySelector('summary')?.textContent).toContain('2 Additional Credentials');
    // Archived cards stay unmounted while <details> is closed
    expect(archive.querySelectorAll('.cert-item').length).toBe(0);

    // Opening <details> mounts all archived cards
    archive.open = true;
    archive.dispatchEvent(new Event('toggle'));
    fixture.detectChanges();
    expect(archive.querySelectorAll('.cert-item').length).toBe(2);

    const featuredList = fixture.nativeElement.querySelector(
      'ul[data-testid="certifications-list"]'
    );
    const archivedList = archive.querySelector('ul.certs-list-archive');
    expect(featuredList).toBeTruthy();
    expect(archivedList).toBeTruthy();
    expect(featuredList.querySelectorAll(':scope > li > article').length).toBe(4);
    expect(archivedList?.querySelectorAll(':scope > li > article').length).toBe(2);
    expect(fixture.nativeElement.querySelectorAll('[role="listitem"]').length).toBe(0);

    // Closing <details> unmounts archived cards again
    archive.open = false;
    archive.dispatchEvent(new Event('toggle'));
    fixture.detectChanges();
    expect(archive.querySelectorAll('.cert-item').length).toBe(0);
  });
});
