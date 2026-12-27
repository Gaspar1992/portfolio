import { describe, expect, it } from 'vitest';
import {
  formatSyncSummary,
  mapApifyProfile,
  normalizeHonors,
  normalizeProjects,
  normalizeSkills,
  processApifySync,
} from './sync-linkedin-apify.mjs';

function createBaseProfile() {
  return {
    _meta: {
      source: 'linkedin-export',
      syncedAt: '2026-03-16T21:23:05.107Z',
      profileId: 'grodriguez1992',
      note: 'Initial export',
    },
    firstName: 'Gaspar',
    lastName: 'Rodríguez Valero',
    fullName: 'Gaspar Rodríguez Valero',
    headline: 'Frontend Engineer',
    email: 'gaspar@example.com',
    linkedInUrl: 'https://linkedin.com/in/grodriguez1992',
    vanityName: 'grodriguez1992',
    profilePictureUrl: 'profile-photo-medium.webp',
    location: {
      city: 'Alicante',
      country: 'Spain',
      countryCode: 'ES',
    },
    summary: 'Frontend Engineer',
    industry: 'Software Development',
    experience: [
      {
        id: 'exp-001',
        title: 'Front End Architect',
        company: 'knowmad mood',
        companyLogoUrl: null,
        location: 'Spain · Remote',
        employmentType: 'Full-time',
        startDate: '2022-07-01',
        endDate: null,
        isCurrent: true,
        description: 'Architecture',
        skills: ['Angular', 'TypeScript'],
      },
    ],
    education: [
      {
        id: 'edu-001',
        school: "Universitat d'Alacant",
        degree: "Master's degree",
        fieldOfStudy: 'Web Services',
        startDate: '2018-09-01',
        endDate: '2020-09-01',
        grade: null,
        activities: null,
      },
    ],
    skills: [
      { name: 'Angular', expert: true },
      { name: 'RxJS', expert: false },
    ],
    certifications: [
      {
        id: 'cert-001',
        name: 'Angular Cert',
        issuingOrganization: 'Udemy',
        issueDate: '2020-03-01',
        expirationDate: null,
        credentialUrl: 'https://example.com/cert',
      },
    ],
    projects: [
      {
        id: 'proj-001',
        name: 'Vesper',
        description: '3D game',
        url: null,
        technologies: ['C++', 'OpenGL'],
        startDate: '2016-09-01',
        endDate: '2017-06-01',
        associatedWith: "Universitat d'Alacant",
        images: ['https://example.com/vesper.png'],
      },
    ],
    languages: [{ language: 'Spanish', proficiency: 'Native' }],
    contactInfo: {
      email: 'gaspar@example.com',
      website: null,
      github: 'https://github.com/Gaspar1992',
      twitter: null,
    },
    interests: ['Architecture'],
    honors: [],
  };
}

describe('sync-linkedin-apify', () => {
  it('normalizes raw honors into strict ProfileHonor entries', () => {
    const normalized = normalizeHonors(
      [
        {
          title: 'Best Thesis',
          description: 'Awarded for top score',
          issuer: 'University',
          date: '2020-06-01',
        },
        {
          name: 'Dean List',
          summary: 'Top 5%',
        },
        'Hackathon Winner',
      ],
      []
    );

    expect(normalized).toEqual([
      { title: 'Best Thesis', description: 'Awarded for top score' },
      { title: 'Dean List', description: 'Top 5%' },
      { title: 'Hackathon Winner', description: '' },
    ]);
  });

  it('preserves modeled project fields (images, associatedWith, technologies) during normalization', () => {
    const existing = createBaseProfile();
    const normalized = normalizeProjects(
      [
        {
          title: 'Vesper',
          description: 'Updated description',
          startDate: { year: 2016, month: 9 },
          endDate: { year: 2017, month: 6 },
        },
      ],
      existing.projects
    );

    expect(normalized).toEqual([
      {
        id: 'proj-001',
        name: 'Vesper',
        description: 'Updated description',
        url: null,
        technologies: ['C++', 'OpenGL'],
        startDate: '2016-09-01',
        endDate: '2017-06-01',
        associatedWith: "Universitat d'Alacant",
        images: ['https://example.com/vesper.png'],
      },
    ]);
  });

  it('preserves skill.expert flags from existing profile when syncing skills', () => {
    const existing = createBaseProfile();
    const skills = normalizeSkills(['Angular', { name: 'RxJS' }, 'Zod'], existing.skills);

    expect(skills).toEqual([
      { name: 'Angular', expert: true },
      { name: 'RxJS', expert: false },
      { name: 'Zod', expert: false },
    ]);
  });

  it('maps and validates an Apify payload while preserving curated local fields', () => {
    const existing = createBaseProfile();
    const merged = mapApifyProfile(
      {
        headline: 'Principal Frontend Architect',
        honors: [{ title: 'Speaker Award', description: 'Angular Conf', extraField: 'ignored' }],
        projects: [{ title: 'Vesper', startDate: '2016-09-01', endDate: '2017-06-01' }],
      },
      existing
    );

    expect(merged._meta.source).toBe('apify-linkedin');
    expect(merged._meta.profileId).toBe(existing._meta.profileId);
    expect(merged.headline).toBe('Principal Frontend Architect');
    expect(merged.profilePictureUrl).toBe('profile-photo-medium.webp');
    expect(merged.email).toBeNull();
    expect(merged.contactInfo.email).toBeNull();
    expect(merged.contactInfo.github).toBe('https://github.com/Gaspar1992');
    expect(merged.interests).toEqual(['Architecture']);
    expect(merged.honors).toEqual([{ title: 'Speaker Award', description: 'Angular Conf' }]);
    expect(merged.projects[0].associatedWith).toBe("Universitat d'Alacant");
    expect(merged.projects[0].images).toEqual(['https://example.com/vesper.png']);
  });

  it('falls back safely for non-string upstream fields and rejects corrupt profiles via Zod', () => {
    const existing = createBaseProfile();
    const sanitized = mapApifyProfile({ firstName: 12345 }, existing);
    expect(sanitized.firstName).toBe(existing.firstName);

    const corruptExisting = { ...existing, firstName: 12345 };
    expect(() => mapApifyProfile({}, corruptExisting)).toThrow(/Invalid LinkedIn profile data/);
  });

  it('rejects unmodeled keys on the profile before writing', () => {
    const existingWithDrift = {
      ...createBaseProfile(),
      unmodeledTopLevelKey: true,
    };

    expect(() => mapApifyProfile({}, existingWithDrift)).toThrow(/Invalid LinkedIn profile data/);
  });

  it('sanitizes raw Twitter handles, schemeless URLs, and unsafe URL schemes before validation', () => {
    const existing = {
      ...createBaseProfile(),
      contactInfo: {
        email: 'gaspar@example.com',
        website: 'gaspar.dev',
        github: 'javascript:alert(1)',
        twitter: '@gaspar1992',
      },
    };

    const merged = mapApifyProfile(
      {
        headline: 'Principal Frontend Architect',
        certifications: [
          {
            name: 'Unsafe Cert',
            authority: 'Example',
            issueDate: '2024-01-01',
            credentialUrl: 'mailto:gaspar@example.com',
          },
        ],
        projects: [
          {
            title: 'Schemeless Project',
            url: 'example.com/project',
            startDate: '2024-02-01',
          },
        ],
      },
      existing
    );

    expect(merged.email).toBeNull();
    expect(merged.contactInfo).toEqual({
      email: null,
      website: null,
      github: null,
      twitter: null,
    });
    expect(merged.certifications[0].credentialUrl).toBeNull();
    expect(merged.projects[0].url).toBeNull();
  });

  it('includes orphan-key warnings in formatSyncSummary when synced data renames a company or start date', () => {
    const existing = createBaseProfile();
    const editorial = {
      skills: {
        Angular: true,
        RxJS: false,
      },
      experienceEnrichments: [
        {
          match: {
            company: 'knowmad mood',
            startDate: '2022-07-01',
          },
          skills: ['Angular', 'TypeScript'],
        },
      ],
      projectEnrichments: [
        {
          match: {
            name: 'Vesper',
          },
          technologies: ['C++'],
        },
      ],
    };

    const renamedCompanyPayload = [
      {
        publicIdentifier: 'grodriguez1992',
        linkedinUrl: 'https://www.linkedin.com/in/grodriguez1992/',
        firstName: 'Gaspar',
        lastName: 'Rodríguez Valero',
        fullName: 'Gaspar Rodríguez Valero',
        headline: 'Principal Frontend Architect',
        experiences: [
          {
            title: 'Front End Architect',
            company: 'Knowmad Mood S.L.',
            startDate: '2022-07-01',
            isCurrent: true,
          },
        ],
        skills: ['Angular'],
      },
    ];

    const renamedCompanyResult = processApifySync(renamedCompanyPayload, existing, {
      now: new Date('2026-12-23T12:00:00.000Z'),
      editorial,
    });

    expect(renamedCompanyResult.ok).toBe(true);
    expect(renamedCompanyResult.orphanedEditorialKeys.hasOrphans).toBe(true);
    expect(renamedCompanyResult.orphanedEditorialKeys.experienceEnrichments).toEqual([
      'knowmad mood::2022-07',
    ]);
    expect(renamedCompanyResult.orphanedEditorialKeys.skills).toEqual(['RxJS']);

    const renamedCompanySummary = formatSyncSummary(renamedCompanyResult);
    expect(renamedCompanySummary).toContain('Orphaned editorial keys (warning):');
    expect(renamedCompanySummary).toContain('experienceEnrichments: knowmad mood::2022-07');
    expect(renamedCompanySummary).toContain('skills: RxJS');

    const changedStartDatePayload = [
      {
        publicIdentifier: 'grodriguez1992',
        linkedinUrl: 'https://www.linkedin.com/in/grodriguez1992/',
        firstName: 'Gaspar',
        lastName: 'Rodríguez Valero',
        fullName: 'Gaspar Rodríguez Valero',
        headline: 'Principal Frontend Architect',
        experiences: [
          {
            title: 'Front End Architect',
            company: 'knowmad mood',
            startDate: '2022-08-01',
            isCurrent: true,
          },
        ],
        skills: ['Angular', 'RxJS'],
      },
    ];

    const changedStartDateResult = processApifySync(changedStartDatePayload, existing, {
      now: new Date('2026-12-23T12:00:00.000Z'),
      editorial,
    });

    const changedStartDateSummary = formatSyncSummary(changedStartDateResult);
    expect(changedStartDateSummary).toContain('Orphaned editorial keys (warning):');
    expect(changedStartDateSummary).toContain('experienceEnrichments: knowmad mood::2022-07');
  });
});
