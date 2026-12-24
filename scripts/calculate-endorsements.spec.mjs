import { describe, expect, it } from 'vitest';
import {
  calculateSkillEndorsements,
  recalculateProfileEndorsements,
} from './calculate-endorsements.mjs';

function createValidProfile() {
  return {
    _meta: {
      source: 'linkedin-export',
      syncedAt: '2026-03-16T21:23:05.107Z',
      profileId: 'grodriguez1992',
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
      countryCode: null,
    },
    summary: 'Frontend Engineer',
    industry: 'Software',
    experience: [
      {
        id: 'exp-001',
        title: 'Front End Architect',
        company: 'knowmad mood',
        companyLogoUrl: null,
        location: 'Spain',
        employmentType: 'Full-time',
        startDate: '2022-07-01',
        endDate: null,
        isCurrent: true,
        description: null,
        skills: ['Angular', 'TypeScript'],
      },
    ],
    education: [
      {
        id: 'edu-001',
        school: "Universitat d'Alacant",
        degree: 'Degree',
        fieldOfStudy: 'Web Programming',
        startDate: '2012-09-01',
        endDate: '2018-06-01',
        grade: null,
        activities: null,
      },
    ],
    skills: [
      { name: 'jQuery', expert: false },
      { name: 'Angular', expert: true },
    ],
    certifications: [
      {
        id: 'cert-001',
        name: 'Angular Avanzado',
        issuingOrganization: 'Udemy',
        issueDate: '2019-07-01',
        expirationDate: null,
        credentialUrl: null,
      },
    ],
    projects: [],
    languages: [],
    contactInfo: {
      email: 'gaspar@example.com',
      website: null,
      github: null,
      twitter: null,
    },
    interests: [],
    honors: [],
  };
}

describe('calculate-endorsements', () => {
  it('preserves skill.expert alongside endorsements when calculating scores', () => {
    const profile = createValidProfile();
    const skills = calculateSkillEndorsements(profile);

    expect(skills).toEqual([
      { name: 'jQuery', expert: false, endorsements: 0 },
      { name: 'Angular', expert: true, endorsements: expect.any(Number) },
    ]);
    expect(skills[1].endorsements).toBeGreaterThan(0);
  });

  it('recalculates endorsements, updates _meta.endorsementsCalculatedAt, and validates the profile', () => {
    const profile = createValidProfile();
    const updated = recalculateProfileEndorsements(profile);

    expect(updated._meta.endorsementsCalculatedAt).toBeDefined();
    expect(updated.skills[0]).toMatchObject({ name: 'Angular', expert: true });
    expect(updated.skills[1]).toMatchObject({ name: 'jQuery', expert: false, endorsements: 0 });
  });

  it('rejects profiles whose skills omit the required expert boolean', () => {
    const invalidProfile = createValidProfile();
    invalidProfile.skills = [{ name: 'Angular' }];

    expect(() => recalculateProfileEndorsements(invalidProfile)).toThrow(/skills\.0\.expert/);
  });

  it('rejects profiles with unmodeled keys before writing', () => {
    const invalidProfile = {
      ...createValidProfile(),
      extraField: 'not-allowed',
    };

    expect(() => recalculateProfileEndorsements(invalidProfile)).toThrow(
      /Invalid LinkedIn profile data/
    );
  });
});
