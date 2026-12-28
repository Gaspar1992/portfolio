import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import editorialProfileData from '../../../assets/data/profile.editorial.json';
import rawProfileData from '../../../assets/data/profile.synced.json';
import { linkedInProfileSchema, parseLinkedInProfile } from '../schemas/profile.schema';
import { mergeProfileData, type ProfileEditorialOverrides } from '../utils/profile-merge.mjs';
import { LOCALE_STORAGE_KEY, LocaleService } from './locale.service';
import { type LinkedInProfile, ProfileService } from './profile.service';

describe('ProfileService', () => {
  let service: ProfileService;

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
        title: 'Senior Developer',
        company: 'Tech Corp',
        companyLogoUrl: null,
        location: 'Madrid',
        employmentType: 'Full-time',
        startDate: '2022-01-01',
        endDate: null,
        isCurrent: true,
        description: 'Leading development',
        skills: ['Angular', 'Node.js'],
      },
      {
        id: 'exp2',
        title: 'Developer',
        company: 'Startup',
        companyLogoUrl: null,
        location: 'Barcelona',
        employmentType: 'Full-time',
        startDate: '2020-01-01',
        endDate: '2021-12-31',
        isCurrent: false,
        description: 'Full stack development',
        skills: ['React', 'Python'],
      },
    ],
    education: [
      {
        id: 'edu1',
        school: 'MIT',
        degree: 'Master of Science',
        fieldOfStudy: 'Computer Science',
        startDate: '2018-09-01',
        endDate: '2020-06-30',
        grade: '3.9 GPA',
        activities: 'Research',
      },
    ],
    skills: [
      { name: 'Angular', expert: true },
      { name: 'TypeScript', expert: true },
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

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ProfileService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should initialize shell synchronously and keep full profile lazy until requested', () => {
    const shell = service.shell();
    expect(shell.fullName).toBe('Gaspar Rodríguez Valero');
    expect(shell.careerStartYear).toBe(2016);
    expect(shell.architectSince).toBe(2022);
    expect(shell.featuredProjectsCount).toBe(3);
    expect(shell.contactInfo.email).toBeNull();

    expect(service.profile()).toBeNull();
    expect(service.getLastSyncedAt()).toBeNull();
  });

  it('should switch shell synchronously when LocaleService switches to es without loading full profile', () => {
    const localeService = TestBed.inject(LocaleService);
    localeService.setLocale('es');
    TestBed.flushEffects();

    const esShell = service.shell();
    expect(esShell.headline).toContain('Arquitecto Front End');
    expect(esShell.location.country).toBe('España');
    expect(esShell.careerStartYear).toBe(2016);
    expect(esShell.architectSince).toBe(2022);
    expect(esShell.featuredProjectsCount).toBe(3);
    expect(service.profile()).toBeNull();

    localeService.setLocale('en');
    TestBed.flushEffects();
  });

  it('should format last synced date', async () => {
    service.profile.set(mockProfile);

    const syncedAt = service.getLastSyncedAt();
    expect(syncedAt).toContain('2024');
    expect(syncedAt).toContain('January'); // English (en-US) locale
  });

  it('should load profile from JSON on first call', async () => {
    const data = await service.loadProfile();
    expect(data).toBeDefined();
    expect(service.profile()).toEqual(data);
  });

  it('should return cached profile on subsequent calls', async () => {
    service.profile.set(mockProfile);
    const data = await service.loadProfile();
    expect(data).toEqual(mockProfile);
  });

  it('should compose synced and editorial data without personal email', async () => {
    const data = await service.ensureFullProfileLoaded();
    expect(data).not.toBeNull();
    expect(data.email).toBeNull();
    expect(data.contactInfo.email).toBeNull();
    expect(data.contactInfo.github).toBe('https://github.com/Gaspar1992');
    expect(data.profilePictureUrl).toBe('profile-photo-medium.webp');
    expect(data.experience[0].skills.length).toBeGreaterThan(0);
    expect(data.projects.some((p) => p.id === 'proj-004')).toBe(true);
  });

  it('should expose pre-merged profile identical to parseLinkedInProfile(mergeProfileData(synced, editorial))', async () => {
    const expected = parseLinkedInProfile(
      mergeProfileData(
        rawProfileData as unknown as LinkedInProfile,
        editorialProfileData as ProfileEditorialOverrides
      )
    );
    await service.ensureFullProfileLoaded();
    expect(service.profile()).toEqual(expected);
  });

  it('should validate the real src/assets/data/profile.synced.json against the shared Zod schema', async () => {
    const result = linkedInProfileSchema.safeParse(rawProfileData);
    expect(result.success).toBe(true);

    const loaded = await service.ensureFullProfileLoaded();
    expect(loaded).not.toBeNull();
    expect(loaded._meta.profileId).toBe('grodriguez1992');
    expect(loaded.skills.length).toBeGreaterThan(0);
    expect(loaded.skills.every((skill) => typeof skill.expert === 'boolean')).toBe(true);
    expect(loaded.projects.some((proj) => Array.isArray(proj.images))).toBe(true);
    expect(loaded.projects.some((proj) => Boolean(proj.associatedWith))).toBe(true);
  });

  it('should reject invalid profile payloads via parseLinkedInProfile', () => {
    const missingExpert = {
      ...structuredClone(mockProfile),
      skills: [{ name: 'Angular' }],
    };
    expect(() => parseLinkedInProfile(missingExpert)).toThrow(/skills\.0\.expert/);

    const nullStartDate = {
      ...structuredClone(mockProfile),
      experience: [
        {
          ...mockProfile.experience[0],
          startDate: null,
        },
      ],
    };
    expect(() => parseLinkedInProfile(nullStartDate)).not.toThrow();

    const invalidStartDate = {
      ...structuredClone(mockProfile),
      experience: [
        {
          ...mockProfile.experience[0],
          startDate: 'not-a-date',
        },
      ],
    };
    expect(() => parseLinkedInProfile(invalidStartDate)).toThrow(/experience\.0\.startDate/);

    const unmodeledKey = {
      ...structuredClone(mockProfile),
      unexpectedField: 'should-fail',
    };
    expect(() => parseLinkedInProfile(unmodeledKey)).toThrow(/unexpectedField|Unrecognized key/i);

    const validExperienceNarrative = {
      ...structuredClone(mockProfile),
      experience: [
        {
          ...mockProfile.experience[0],
          summary: 'Curated executive summary.',
          highlights: ['Highlight one', 'Highlight two'],
          scope: 'Enterprise Angular platforms.',
          impact: 'Improved cross-team consistency.',
        },
      ],
    };
    expect(() => parseLinkedInProfile(validExperienceNarrative)).not.toThrow();

    const emptyHighlightEntry = {
      ...structuredClone(mockProfile),
      experience: [
        {
          ...mockProfile.experience[0],
          highlights: [''],
        },
      ],
    };
    expect(() => parseLinkedInProfile(emptyHighlightEntry)).toThrow(/experience\.0\.highlights/);
  });

  it('should enforce HTTP(S) allowlist on external URLs and safe relative paths on asset fields', () => {
    const validWithUrlsAndAssets = {
      ...structuredClone(mockProfile),
      linkedInUrl: 'https://linkedin.com/in/johndoe',
      profilePictureUrl: 'profile-photo-medium.webp',
      experience: [
        {
          ...mockProfile.experience[0],
          companyLogoUrl: 'https://cdn.example.com/company.png',
        },
      ],
      certifications: [
        {
          id: 'cert-1',
          name: 'Angular Cert',
          issuingOrganization: 'Udemy',
          issueDate: '2020-03-01',
          expirationDate: null,
          credentialUrl: 'https://www.udemy.com/certificate/UC-123',
        },
      ],
      projects: [
        {
          id: 'proj-1',
          name: 'Portfolio',
          description: 'Site',
          url: 'http://example.com/project',
          technologies: ['Angular'],
          startDate: '2025-01-01',
          endDate: null,
          images: ['https://example.com/shot.png'],
          preview: {
            src: 'images/projects/angular-helpers-architecture.svg',
            srcNoir: 'images/projects/angular-helpers-architecture-noir.svg',
            alt: 'Architecture diagram',
            width: 480,
            height: 540,
          },
        },
      ],
      contactInfo: {
        email: null,
        website: 'https://example.com',
        github: 'https://github.com/johndoe',
        twitter: 'https://twitter.com/johndoe',
      },
    };
    expect(() => parseLinkedInProfile(validWithUrlsAndAssets)).not.toThrow();

    const unsafeSchemes = [
      'javascript:alert(1)',
      'data:text/plain,inert-marker',
      'file:///etc/passwd',
      'invalid-scheme:inert-marker',
    ];

    for (const badUrl of unsafeSchemes) {
      expect(() =>
        parseLinkedInProfile({ ...structuredClone(validWithUrlsAndAssets), linkedInUrl: badUrl })
      ).toThrow(/linkedInUrl/);

      const badContact = structuredClone(validWithUrlsAndAssets);
      badContact.contactInfo.website = badUrl;
      expect(() => parseLinkedInProfile(badContact)).toThrow(/contactInfo\.website/);

      const badProjectImage = structuredClone(validWithUrlsAndAssets);
      badProjectImage.projects[0].images = [badUrl];
      expect(() => parseLinkedInProfile(badProjectImage)).toThrow(/projects\.0\.images/);

      const badPreviewSrc = structuredClone(validWithUrlsAndAssets);
      badPreviewSrc.projects[0].preview.src = badUrl;
      expect(() => parseLinkedInProfile(badPreviewSrc)).toThrow(/projects\.0\.preview\.src/);
    }

    const traversalPicture = structuredClone(validWithUrlsAndAssets);
    traversalPicture.profilePictureUrl = '../escape.webp';
    expect(() => parseLinkedInProfile(traversalPicture)).toThrow(/profilePictureUrl/);

    const traversalPreviewNoir = structuredClone(validWithUrlsAndAssets);
    traversalPreviewNoir.projects[0].preview.srcNoir = '/leading-slash.svg';
    expect(() => parseLinkedInProfile(traversalPreviewNoir)).toThrow(
      /projects\.0\.preview\.srcNoir/
    );
  });

  afterEach(() => {
    if (typeof globalThis.localStorage?.removeItem === 'function') {
      localStorage.removeItem(LOCALE_STORAGE_KEY);
    }
  });

  it('should lazy-load Spanish editorial overrides when LocaleService switches to es and format dates in es-ES', async () => {
    const localeService = TestBed.inject(LocaleService);
    localeService.setLocale('es');
    TestBed.flushEffects();

    const spanishProfile = await service.loadProfile();
    expect(spanishProfile.headline).toContain('Arquitecto Front End');
    expect(spanishProfile.email).toBeNull();
    expect(spanishProfile.contactInfo.email).toBeNull();
    expect(spanishProfile.location.country).toBe('España');

    service.profile.set(mockProfile);
    const syncedAtEs = service.getLastSyncedAt();
    expect(syncedAtEs).toContain('2024');
    expect(syncedAtEs?.toLowerCase()).toContain('enero');

    localeService.setLocale('en');
    TestBed.flushEffects();
  });
});
