import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import rawProfileData from '../../../assets/data/profile.json';
import { linkedInProfileSchema, parseLinkedInProfile } from '../schemas/profile.schema';
import {
  formatProfileLocation,
  type LinkedInProfile,
  mergeProfileWithEditorial,
  ProfileService,
} from './profile.service';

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

  it('should initialize profile synchronously and return null when cleared', () => {
    expect(service.profile()).not.toBeNull();
    service.profile.set(null);
    expect(service.profile()).toBeNull();
    expect(service.getLastSyncedAt()).toBeNull();
  });

  it('should format last synced date', async () => {
    service.profile.set(mockProfile);

    const syncedAt = service.getLastSyncedAt();
    expect(syncedAt).toContain('2024');
    expect(syncedAt).toContain('enero'); // Spanish locale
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

  it('should merge editorial layer over raw profile.json by default', () => {
    const profile = service.profile();
    expect(profile?.headline).toBe('Front End Architect · Angular & AI Systems');
    expect(profile?.valueProposition).toBe(
      'Designing scalable Angular platforms, Nx monorepos, and AI-assisted engineering workflows.'
    );
    expect(profile?.locationDisplay).toBe('Alicante, Spain · Remote');
    expect(profile?.featuredSkills).toEqual([
      'Architectural Design',
      'Angular',
      'TypeScript',
      'Nx monorepo',
      'Design Patterns',
      'AI',
    ]);
  });

  it('should preserve editorial overrides even when raw profile fields change', () => {
    const overwrittenRaw: LinkedInProfile = {
      ...mockProfile,
      headline: 'Frontend Engineer',
      summary: 'Old LinkedIn bio',
      location: { city: 'Alicante', country: 'Valencian Community', countryCode: null },
      skills: [
        { name: 'Front-End Development', expert: true },
        { name: 'HTML', expert: true },
      ],
    };

    const merged = mergeProfileWithEditorial(overwrittenRaw, {
      headline: 'Front End Architect · Angular & AI Systems',
      valueProposition: 'Architecting Angular platforms and AI workflows.',
      locationDisplay: 'Alicante, Spain · Remote',
      summary: 'Senior Front End Architect biography.',
      featuredSkills: ['Architectural Design', 'Angular', 'TypeScript'],
    });

    expect(merged.headline).toBe('Front End Architect · Angular & AI Systems');
    expect(merged.valueProposition).toBe('Architecting Angular platforms and AI workflows.');
    expect(merged.locationDisplay).toBe('Alicante, Spain · Remote');
    expect(merged.summary).toBe('Senior Front End Architect biography.');
    expect(merged.featuredSkills).toEqual(['Architectural Design', 'Angular', 'TypeScript']);
  });

  it('should format profile location preferring locationDisplay with city/country fallback', () => {
    expect(formatProfileLocation(mockProfile)).toBe('Madrid, Spain');
    expect(
      formatProfileLocation({
        ...mockProfile,
        locationDisplay: 'Alicante, Spain · Remote',
      })
    ).toBe('Alicante, Spain · Remote');
    expect(formatProfileLocation(null)).toBe('');
  });

  it('should validate the real src/assets/data/profile.json against the shared Zod schema', () => {
    const result = linkedInProfileSchema.safeParse(rawProfileData);
    expect(result.success).toBe(true);

    const loaded = service.profile();
    expect(loaded).not.toBeNull();
    expect(loaded?._meta.endorsementsCalculatedAt).toBeDefined();
    expect(loaded?.skills.length).toBeGreaterThan(0);
    expect(loaded?.skills.every((skill) => typeof skill.expert === 'boolean')).toBe(true);
    expect(loaded?.projects.some((proj) => Array.isArray(proj.images))).toBe(true);
    expect(loaded?.projects.some((proj) => Boolean(proj.associatedWith))).toBe(true);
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
  });
});
