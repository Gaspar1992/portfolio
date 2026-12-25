import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  calculateSkillEndorsements,
  parseRequiredLinkedInDate,
  transformLinkedInExport,
} from './import-linkedin-export.mjs';

const tempDirs = [];

function createTempExportDir(files) {
  const dir = mkdtempSync(join(tmpdir(), 'linkedin-export-test-'));
  tempDirs.push(dir);
  for (const [name, content] of Object.entries(files)) {
    writeFileSync(
      join(dir, name),
      typeof content === 'string' ? content : JSON.stringify(content, null, 2),
      'utf8'
    );
  }
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('import-linkedin-export', () => {
  it('preserves skill.expert alongside calculated endorsements', () => {
    const result = calculateSkillEndorsements({
      experience: [
        {
          startDate: '2022-01-01',
          endDate: '2024-01-01',
          skills: ['Angular'],
        },
      ],
      certifications: [{ name: 'Angular Masterclass' }],
      education: [{ fieldOfStudy: 'Web Programming', activities: '' }],
      skills: [
        { name: 'Angular', expert: true },
        { name: 'LegacyTool', expert: false },
      ],
    });

    expect(result).toEqual([
      { name: 'Angular', expert: true, endorsements: expect.any(Number) },
      { name: 'LegacyTool', expert: false, endorsements: 0 },
    ]);
    expect(result[0].endorsements).toBeGreaterThan(0);
  });

  it('returns null for missing required dates and rejects unparseable dates', () => {
    expect(parseRequiredLinkedInDate('', 'experience[0].startDate')).toBeNull();
    expect(parseRequiredLinkedInDate(null, 'projects[0].startDate')).toBeNull();
    expect(parseRequiredLinkedInDate('', 'projects[0].startDate', '1970-01-01')).toBeNull();
    expect(parseRequiredLinkedInDate('Mar 2020', 'certifications[0].issueDate')).toBe('2020-03-01');
    expect(() => parseRequiredLinkedInDate('not-a-valid-date', 'experience[0].startDate')).toThrow(
      /Invalid required date/
    );
  });

  it('transforms a LinkedIn export into a schema-valid profile preserving curated fields and expert flags', () => {
    const exportDir = createTempExportDir({
      'Profile.json': {
        'First Name': 'Gaspar',
        'Last Name': 'Rodríguez Valero',
        Headline: 'Frontend Engineer',
        Location: 'Alicante, Spain',
        'Public Profile URL': 'https://linkedin.com/in/grodriguez1992',
      },
      'Positions.json': [
        {
          Title: 'Front End Architect',
          'Company Name': 'knowmad mood',
          'Started On': 'Jul 2022',
          Skills: 'Angular, TypeScript',
        },
      ],
      'Education.json': [
        {
          'School Name': "Universitat d'Alacant",
          'Degree Name': 'Degree',
          'Start Date': '',
        },
      ],
      'Skills.json': [{ Name: 'Angular' }, { Name: 'jQuery' }],
      'Certifications.json': [
        {
          Name: 'Angular Course',
          Authority: 'Udemy',
          'Started On': '',
        },
      ],
      'Projects.json': [
        {
          Name: 'Vesper',
          Description: 'University 3D game',
          'Start Date': '',
        },
      ],
      'Languages.json': [{ Name: 'Spanish', Proficiency: 'Native' }],
    });

    const existingProfile = {
      email: 'gaspar@example.com',
      profilePictureUrl: 'profile-photo-medium.webp',
      location: { city: 'Alicante', country: 'Spain', countryCode: 'ES' },
      skills: [{ name: 'Angular', expert: true }],
      projects: [
        {
          id: 'proj-002',
          name: 'Vesper',
          startDate: '2016-09-01',
          associatedWith: "Universitat d'Alacant",
          images: ['https://example.com/vesper.png'],
          technologies: ['C++', 'OpenGL'],
        },
      ],
      contactInfo: {
        email: 'gaspar@example.com',
        website: null,
        github: 'https://github.com/Gaspar1992',
        twitter: null,
      },
      interests: ['Open Source'],
      honors: [{ title: 'Honors', description: 'Top graduate' }],
    };

    const result = transformLinkedInExport({ exportDir, existingProfile });

    expect(result.skills).toEqual([
      { name: 'Angular', expert: true, endorsements: expect.any(Number) },
      { name: 'jQuery', expert: false, endorsements: 0 },
    ]);
    expect(result.experience[0].startDate).toBe('2022-07-01');
    expect(result.education[0].startDate).toBeNull();
    expect(result.certifications[0].issueDate).toBeNull();
    expect(result.projects[0]).toMatchObject({
      id: 'proj-002',
      name: 'Vesper',
      startDate: '2016-09-01',
      associatedWith: "Universitat d'Alacant",
      images: ['https://example.com/vesper.png'],
      technologies: ['C++', 'OpenGL'],
    });
    expect(result.profilePictureUrl).toBe('profile-photo-medium.webp');
    expect(result.email).toBeNull();
    expect(result.contactInfo.email).toBeNull();
    expect(result.contactInfo.github).toBe('https://github.com/Gaspar1992');
    expect(result.interests).toEqual(['Open Source']);
    expect(result.honors).toEqual([{ title: 'Honors', description: 'Top graduate' }]);
  });

  it('throws when an export contains an unparseable required date', () => {
    const exportDir = createTempExportDir({
      'Profile.json': {
        'First Name': 'Gaspar',
        'Last Name': 'Rodríguez Valero',
      },
      'Positions.json': [
        {
          Title: 'Engineer',
          'Started On': 'sometime in the past',
        },
      ],
    });

    expect(() => transformLinkedInExport({ exportDir })).toThrow(/Invalid required date/);
  });

  it('sanitizes raw Twitter handles, schemeless URLs, unsafe schemes, and legacy 1970 project dates before validation', () => {
    const exportDir = createTempExportDir({
      'Profile.json': {
        'First Name': 'Gaspar',
        'Last Name': 'Rodríguez Valero',
        'Email Address': 'private@example.com',
        'Twitter Handles': '@gaspar1992',
        Websites: [{ url: 'gaspar.dev' }],
        'Public Profile URL': 'https://linkedin.com/in/grodriguez1992',
      },
      'Certifications.json': [
        {
          Name: 'Unsafe Cert',
          Authority: 'Example',
          'Started On': '',
          'Certification URL': 'javascript:alert(1)',
        },
      ],
      'Projects.json': [
        {
          Name: 'Legacy Date Project',
          URL: 'example.com/project',
          'Start Date': '',
        },
      ],
    });

    const existingProfile = {
      email: 'gaspar@example.com',
      projects: [
        {
          id: 'proj-legacy',
          name: 'Legacy Date Project',
          startDate: '1970-01-01',
          technologies: ['TypeScript'],
        },
      ],
      contactInfo: {
        email: 'gaspar@example.com',
        website: 'mailto:gaspar@example.com',
        github: 'javascript:alert(1)',
        twitter: '@gaspar1992',
      },
    };

    const result = transformLinkedInExport({ exportDir, existingProfile });

    expect(result.email).toBeNull();
    expect(result.contactInfo).toEqual({
      email: null,
      website: null,
      github: null,
      twitter: null,
    });
    expect(result.certifications[0].credentialUrl).toBeNull();
    expect(result.certifications[0].issueDate).toBeNull();
    expect(result.projects[0].url).toBeNull();
    expect(result.projects[0].startDate).toBeNull();
  });

  it('still rejects unmodeled keys during Zod validation', () => {
    const exportDir = createTempExportDir({
      'Profile.json': {
        'First Name': 'Gaspar',
        'Last Name': 'Rodríguez Valero',
      },
    });

    const existingProfile = {
      honors: [{ title: 'Award', description: 'Desc', unmodeledKey: true }],
    };

    expect(() => transformLinkedInExport({ exportDir, existingProfile })).toThrow(
      /Invalid LinkedIn profile data/
    );
  });
});
