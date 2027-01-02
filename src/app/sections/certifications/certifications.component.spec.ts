import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { type LinkedInProfile, ProfileService } from '@core';
import { SectionHighlightService } from '@core/services/section-highlight.service';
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

  it('should omit Valid indefinitely text when expirationDate is null', () => {
    profileService.profile.set(mockProfile);
    fixture.detectChanges();

    const certItems = fixture.nativeElement.querySelectorAll('.cert-item');
    expect(certItems[1].textContent).toContain('2022');
    expect(certItems[1].textContent).not.toContain('Valid indefinitely');
  });

  it('should show empty state when no certifications', () => {
    const profileNoCerts = { ...mockProfile, certifications: [] };
    profileService.profile.set(profileNoCerts);
    fixture.detectChanges();

    const emptyState = fixture.nativeElement.querySelector(
      '[data-testid="certifications-empty"][role="status"]'
    );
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
    ) as HTMLElement;
    const archiveToggle = fixture.nativeElement.querySelector(
      '[data-testid="certifications-archive-toggle"]'
    ) as HTMLButtonElement;

    expect(featured.length).toBe(4);
    expect(archive).toBeTruthy();
    expect(archiveToggle).toBeTruthy();
    expect(archiveToggle.tagName).toBe('BUTTON');
    expect(archiveToggle.getAttribute('aria-expanded')).toBe('false');
    expect(archiveToggle.textContent).toContain('2 Additional Credentials');
    // Archived cards stay unmounted while disclosure is closed
    expect(archive.querySelectorAll('.cert-item').length).toBe(0);

    // Clicking button mounts all archived cards
    archiveToggle.click();
    fixture.detectChanges();
    expect(archiveToggle.getAttribute('aria-expanded')).toBe('true');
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

    // Clicking button again unmounts archived cards
    archiveToggle.click();
    fixture.detectChanges();
    expect(archiveToggle.getAttribute('aria-expanded')).toBe('false');
    expect(archive.querySelectorAll('.cert-item').length).toBe(0);
  });

  it('should prioritize featured curated certifications and move remaining items to archive', () => {
    const curatedCerts = [
      {
        ...mockProfile.certifications[1],
        id: 'cert-featured-1',
        name: 'Advanced Angular Architecture (MEAN Stack)',
        featured: true,
        order: 1,
      },
      {
        ...mockProfile.certifications[1],
        id: 'cert-featured-2',
        name: 'Redux State Management in Angular with NgRx',
        featured: true,
        order: 2,
      },
      {
        ...mockProfile.certifications[1],
        id: 'cert-archived-1',
        name: 'Node.js: Zero to Expert',
        featured: false,
        order: 3,
      },
    ];
    profileService.profile.set({ ...mockProfile, certifications: curatedCerts });
    fixture.detectChanges();

    const featuredNames = Array.from(
      fixture.nativeElement.querySelectorAll(
        '[data-testid="certifications-list"] [data-testid="certification-name"]'
      )
    ).map((el) => (el as HTMLElement).textContent?.trim());
    expect(featuredNames).toEqual([
      'Advanced Angular Architecture (MEAN Stack)',
      'Redux State Management in Angular with NgRx',
    ]);

    const archive = fixture.nativeElement.querySelector(
      '[data-testid="certifications-archive"]'
    ) as HTMLElement;
    const archiveToggle = fixture.nativeElement.querySelector(
      '[data-testid="certifications-archive-toggle"]'
    ) as HTMLButtonElement;
    expect(archive).toBeTruthy();
    expect(archiveToggle).toBeTruthy();
    expect(archiveToggle.textContent).toContain('1 Additional Credentials');

    archiveToggle.click();
    fixture.detectChanges();

    const archivedNames = Array.from(
      archive.querySelectorAll('[data-testid="certification-name"]')
    ).map((el) => (el as HTMLElement).textContent?.trim());
    expect(archivedNames).toEqual(['Node.js: Zero to Expert']);
    expect(archive.textContent).not.toContain('Valid indefinitely');
  });

  it('should hide honors subsection when honors list is empty', () => {
    profileService.profile.set({ ...mockProfile, honors: [] });
    fixture.detectChanges();

    const honorsSubsection = fixture.nativeElement.querySelector(
      '[data-testid="honors-subsection"]'
    );
    expect(honorsSubsection).toBeNull();
  });

  it('should render honors subsection with title and optional description when honors exist', () => {
    profileService.profile.set({
      ...mockProfile,
      honors: [
        {
          title: 'Best Frontend Architecture Award',
          description: 'Recognized for migrating enterprise apps to standalone Angular.',
        },
        {
          title: 'Speaker Recognition',
          description: '',
        },
      ],
    });
    fixture.detectChanges();

    const honorsSubsection = fixture.nativeElement.querySelector(
      '[data-testid="honors-subsection"]'
    );
    const honorCards = fixture.nativeElement.querySelectorAll('[data-testid="honor-card"]');

    expect(honorsSubsection).toBeTruthy();
    expect(honorCards.length).toBe(2);
    expect(honorCards[0].querySelector('[data-testid="honor-title"]').textContent).toBe(
      'Best Frontend Architecture Award'
    );
    expect(honorCards[0].querySelector('[data-testid="honor-description"]').textContent).toBe(
      'Recognized for migrating enterprise apps to standalone Angular.'
    );
    expect(honorCards[1].querySelector('[data-testid="honor-title"]').textContent).toBe(
      'Speaker Recognition'
    );
    expect(honorCards[1].querySelector('[data-testid="honor-description"]')).toBeNull();
  });

  it('should keep honors subsection visible when certifications list is empty', () => {
    profileService.profile.set({
      ...mockProfile,
      certifications: [],
      honors: [
        {
          title: 'Dean List Honor',
          description: 'Top 5% of graduating class.',
        },
      ],
    });
    fixture.detectChanges();

    const emptyState = fixture.nativeElement.querySelector('[data-testid="certifications-empty"]');
    const honorsSubsection = fixture.nativeElement.querySelector(
      '[data-testid="honors-subsection"]'
    );
    const honorCards = fixture.nativeElement.querySelectorAll('[data-testid="honor-card"]');

    expect(emptyState).toBeTruthy();
    expect(honorsSubsection).toBeTruthy();
    expect(honorCards.length).toBe(1);
    expect(honorCards[0].querySelector('[data-testid="honor-title"]').textContent).toBe(
      'Dean List Honor'
    );
  });

  it('should render circular medallions with 3-letter codes and no star-shape in featured, archived, and honor cards', () => {
    const curatedCerts = [
      {
        ...mockProfile.certifications[0],
        id: 'cert-featured-aws',
        issuingOrganization: 'Amazon Web Services',
        featured: true,
      },
      {
        ...mockProfile.certifications[1],
        id: 'cert-featured-udemy',
        issuingOrganization: 'Udemy',
        featured: true,
      },
      {
        ...mockProfile.certifications[1],
        id: 'cert-archived-uni',
        issuingOrganization: "Universitat d'Alacant",
        featured: false,
      },
    ];
    profileService.profile.set({
      ...mockProfile,
      certifications: curatedCerts,
      honors: [{ title: 'Dean List Honor', description: 'Top 5% of graduating class.' }],
    });
    fixture.detectChanges();

    const featuredCards = fixture.nativeElement.querySelectorAll(
      '[data-testid="certifications-list"] [data-testid="certification-card"]'
    );
    expect(featuredCards.length).toBe(2);
    expect(
      Array.from(featuredCards).map((card) =>
        (card as HTMLElement).querySelector('.cert-medallion .medallion-text')?.textContent?.trim()
      )
    ).toEqual(['AWS', 'UDE']);
    for (const card of Array.from(featuredCards) as HTMLElement[]) {
      expect(card.querySelector('.cert-medallion')?.getAttribute('aria-hidden')).toBe('true');
      expect(card.querySelector('.star-shape')).toBeNull();
    }

    const archiveToggle = fixture.nativeElement.querySelector(
      '[data-testid="certifications-archive-toggle"]'
    ) as HTMLButtonElement;
    archiveToggle.click();
    fixture.detectChanges();

    const archivedCards = fixture.nativeElement.querySelectorAll(
      '[data-testid="certifications-archive"] [data-testid="certification-card"]'
    );
    expect(archivedCards.length).toBe(1);
    expect(archivedCards[0].querySelector('.cert-medallion')?.getAttribute('aria-hidden')).toBe(
      'true'
    );
    expect(
      archivedCards[0].querySelector('.cert-medallion .medallion-text')?.textContent?.trim()
    ).toBe('UNI');
    expect(archivedCards[0].querySelector('.star-shape')).toBeNull();

    const honorCards = fixture.nativeElement.querySelectorAll('[data-testid="honor-card"]');
    expect(honorCards.length).toBe(1);
    expect(honorCards[0].querySelector('.cert-medallion')?.getAttribute('aria-hidden')).toBe(
      'true'
    );
    expect(
      honorCards[0].querySelector('.cert-medallion .medallion-text')?.textContent?.trim()
    ).toBe('★');
    expect(honorCards[0].querySelector('.star-shape')).toBeNull();
    expect(fixture.nativeElement.querySelector('.star-shape')).toBeNull();
  });

  it('should highlight featured and archived certifications and auto-open archive disclosure', () => {
    const highlightService = TestBed.inject(SectionHighlightService);
    const curatedCerts = [
      {
        ...mockProfile.certifications[0],
        id: 'cert-featured-1',
        name: 'Featured Cert',
        featured: true,
        order: 1,
      },
      {
        ...mockProfile.certifications[1],
        id: 'cert-archived-1',
        name: 'Archived Cert',
        featured: false,
        order: 2,
      },
    ];
    profileService.profile.set({ ...mockProfile, certifications: curatedCerts });
    fixture.detectChanges();

    // Featured cert highlight
    highlightService.highlightedCertificationIds.set(new Set(['cert-featured-1']));
    fixture.detectChanges();

    const featuredCard = fixture.nativeElement.querySelector(
      '#cert-item-cert-featured-1'
    ) as HTMLElement;
    expect(featuredCard).toBeTruthy();
    expect(featuredCard.classList.contains('is-highlighted')).toBe(true);
    expect(featuredCard.getAttribute('tabindex')).toBe('-1');
    expect(component.isArchiveOpen()).toBe(false);

    // Archived cert highlight auto-opens disclosure and highlights archived card
    highlightService.highlightedCertificationIds.set(new Set(['cert-archived-1']));
    fixture.detectChanges();

    expect(component.isArchiveOpen()).toBe(true);
    const archivedCard = fixture.nativeElement.querySelector(
      '#cert-item-cert-archived-1'
    ) as HTMLElement;
    expect(archivedCard).toBeTruthy();
    expect(archivedCard.classList.contains('is-highlighted')).toBe(true);
    expect(archivedCard.getAttribute('tabindex')).toBe('-1');

    highlightService.clearHighlights();
    fixture.detectChanges();
    expect(archivedCard.classList.contains('is-highlighted')).toBe(false);
    expect(archivedCard.getAttribute('tabindex')).toBeNull();
  });
});
