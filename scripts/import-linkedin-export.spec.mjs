import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  parseCSV,
  parseCSVRows,
  parseLinkedInDate,
  parseLinkedInWebsite,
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
  it('re-exports parseLinkedInDate for direct date normalization', () => {
    expect(parseLinkedInDate('Mar 2020')).toBe('2020-03-01');
    expect(parseLinkedInDate('Present')).toBeNull();
    expect(parseLinkedInDate('')).toBeNull();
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
      { name: 'Angular', expert: true },
      { name: 'jQuery', expert: false },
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

  it('parses RFC 4180 CSV rows with UTF-8 BOM, CRLF endings, multiline quoted fields, escaped quotes, and trailing empty rows', () => {
    const csv =
      '\uFEFFFirst Name,Last Name,Summary,Industry,Geo Location,Websites\r\n' +
      'Gaspar,"Rodríguez, Valero","Senior ""Frontend"" Architect\r\nBuilding Angular, TypeScript apps",Software Development,"Alicante, Spain",[PERSONAL:https://gaspar.dev]\r\n' +
      '\r\n';

    const rows = parseCSVRows(csv);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual({
      'First Name': 'Gaspar',
      'Last Name': 'Rodríguez, Valero',
      Summary: 'Senior "Frontend" Architect\nBuilding Angular, TypeScript apps',
      Industry: 'Software Development',
      'Geo Location': 'Alicante, Spain',
      Websites: '[PERSONAL:https://gaspar.dev]',
    });

    expect(parseCSV(csv)).toEqual(rows[0]);
    expect(parseCSVRows('Name,Authority\r\n')).toEqual([]);
    expect(parseCSV('Name,Authority\r\n')).toBeNull();
  });

  it('parses multi-row CSV tables preserving all records', () => {
    const csv = ['Name', 'Angular', 'TypeScript', '"RxJS, Signals"', ''].join('\n');
    expect(parseCSVRows(csv)).toEqual([
      { Name: 'Angular' },
      { Name: 'TypeScript' },
      { Name: 'RxJS, Signals' },
    ]);
  });

  it('extracts the first safe http(s) URL from LinkedIn Websites in JSON, bracket CSV, and comma-separated formats', () => {
    expect(parseLinkedInWebsite([{ url: 'https://gaspar.dev' }])).toBe('https://gaspar.dev');
    expect(parseLinkedInWebsite([{ url: 'gaspar.dev' }, { url: 'http://example.com' }])).toBe(
      'http://example.com'
    );
    expect(parseLinkedInWebsite('[PERSONAL:https://gaspar.dev]')).toBe('https://gaspar.dev');
    expect(
      parseLinkedInWebsite(
        '[OTHER:javascript:alert(1),PERSONAL:https://gaspar.dev,BLOG:https://blog.gaspar.dev]'
      )
    ).toBe('https://gaspar.dev');
    expect(parseLinkedInWebsite('https://first.example.com, https://second.example.com')).toBe(
      'https://first.example.com'
    );
    expect(parseLinkedInWebsite('[PERSONAL:gaspar.dev]')).toBeNull();
    expect(parseLinkedInWebsite('')).toBeNull();
    expect(parseLinkedInWebsite(null)).toBeNull();
  });

  it('transforms a full official CSV LinkedIn export with multiline Summary, all six sections, and official CSV headers', () => {
    const exportDir = createTempExportDir({
      'Profile.csv':
        '\uFEFFFirst Name,Last Name,Headline,Summary,Industry,Geo Location,Websites,Public Profile URL\r\n' +
        'Gaspar,Rodríguez Valero,Front End Architect,"Line one of summary\r\nLine two, with ""quotes""",Information Technology,"Alicante, Spain","[PERSONAL:https://gaspar.dev,PORTFOLIO:https://portfolio.gaspar.dev]",https://linkedin.com/in/grodriguez1992\r\n',
      'Positions.csv': [
        'Company Name,Title,Description,Location,Started On,Finished On,Skills',
        'knowmad mood,Front End Architect,"Led frontend architecture\nacross teams","Alicante, Spain",Jul 2022,,"Angular, TypeScript"',
        'Acme Corp,Frontend Developer,"Built SPA modules",Madrid,Jan 2020,Jun 2022,"JavaScript; CSS"',
      ].join('\r\n'),
      'Education.csv': [
        'School Name,Start Date,End Date,Notes,Degree Name,Activities',
        "Universitat d'Alacant,2011,2016,,Computer Engineering,Robotics Club",
      ].join('\n'),
      'Skills.csv': ['Name', 'Angular', 'TypeScript', 'RxJS'].join('\n'),
      'Certifications.csv': [
        'Name,Url,Authority,Started On,Finished On,License Number',
        'Angular Architect,https://certs.example.com/angular,Angular Training,Mar 2023,,LIC-123',
      ].join('\n'),
      'Projects.csv': [
        'Title,Description,Url,Started On,Finished On',
        'Portfolio,"Personal site, built with Angular",https://gaspar.dev,Jan 2024,',
        'Vesper,University 3D game,https://example.com/vesper,Sep 2016,Jun 2017',
      ].join('\n'),
      'Languages.csv': [
        'Name,Proficiency',
        'Spanish,Native or bilingual proficiency',
        'English,Full professional proficiency',
      ].join('\n'),
    });

    const existingProfile = {
      skills: [{ name: 'Angular', expert: true }],
    };

    const result = transformLinkedInExport({ exportDir, existingProfile });

    expect(result.fullName).toBe('Gaspar Rodríguez Valero');
    expect(result.summary).toBe('Line one of summary\nLine two, with "quotes"');
    expect(result.industry).toBe('Information Technology');
    expect(result.location).toEqual({ city: 'Alicante', country: 'Spain', countryCode: null });
    expect(result.contactInfo.website).toBe('https://gaspar.dev');

    expect(result.experience).toHaveLength(2);
    expect(result.experience[0]).toMatchObject({
      id: 'exp-001',
      title: 'Front End Architect',
      company: 'knowmad mood',
      startDate: '2022-07-01',
      endDate: null,
      isCurrent: true,
      description: 'Led frontend architecture\nacross teams',
      skills: ['Angular', 'TypeScript'],
    });
    expect(result.experience[1]).toMatchObject({
      id: 'exp-002',
      title: 'Frontend Developer',
      company: 'Acme Corp',
      startDate: '2020-01-01',
      endDate: '2022-06-01',
      isCurrent: false,
      skills: ['JavaScript', 'CSS'],
    });

    expect(result.education).toHaveLength(1);
    expect(result.education[0]).toMatchObject({
      id: 'edu-001',
      school: "Universitat d'Alacant",
      degree: 'Computer Engineering',
      startDate: '2011-01-01',
      endDate: '2016-01-01',
      activities: 'Robotics Club',
    });

    expect(result.skills).toEqual([
      { name: 'Angular', expert: true },
      { name: 'TypeScript', expert: false },
      { name: 'RxJS', expert: false },
    ]);

    expect(result.certifications).toHaveLength(1);
    expect(result.certifications[0]).toMatchObject({
      id: 'cert-001',
      name: 'Angular Architect',
      issuingOrganization: 'Angular Training',
      issueDate: '2023-03-01',
      expirationDate: null,
      credentialUrl: 'https://certs.example.com/angular',
    });

    expect(result.projects).toHaveLength(2);
    expect(result.projects[0]).toMatchObject({
      id: 'proj-portfolio',
      name: 'Portfolio',
      description: 'Personal site, built with Angular',
      url: 'https://gaspar.dev',
      startDate: '2024-01-01',
      endDate: null,
    });
    expect(result.projects[1]).toMatchObject({
      id: 'proj-vesper',
      name: 'Vesper',
      url: 'https://example.com/vesper',
      startDate: '2016-09-01',
      endDate: '2017-06-01',
    });

    expect(result.languages).toEqual([
      { language: 'Spanish', proficiency: 'Native or bilingual proficiency' },
      { language: 'English', proficiency: 'Full professional proficiency' },
    ]);
  });

  it('preserves existingProfile sections when section files are missing and clears a section only when a header-only CSV is present', () => {
    const existingProfile = {
      experience: [
        {
          id: 'exp-0',
          title: 'Front End Architect',
          company: 'knowmad mood',
          companyLogoUrl: null,
          location: 'Alicante, Spain',
          employmentType: null,
          startDate: '2022-07-01',
          endDate: null,
          isCurrent: true,
          description: 'Existing role',
          skills: ['Angular', 'TypeScript'],
        },
      ],
      education: [
        {
          id: 'edu-0',
          school: "Universitat d'Alacant",
          degree: 'Computer Engineering',
          fieldOfStudy: null,
          startDate: '2011-01-01',
          endDate: '2016-01-01',
          grade: null,
          activities: null,
        },
      ],
      skills: [{ name: 'Angular', expert: true }],
      certifications: [
        {
          id: 'cert-0',
          name: 'Existing Cert',
          issuingOrganization: 'Udemy',
          issueDate: '2022-01-01',
          expirationDate: null,
          credentialUrl: 'https://example.com/cert',
        },
      ],
      projects: [
        {
          id: 'proj-0',
          name: 'Vesper',
          description: 'Existing project',
          url: 'https://example.com/vesper',
          technologies: ['C++'],
          startDate: '2016-09-01',
          endDate: null,
        },
      ],
      languages: [{ language: 'Spanish', proficiency: 'Native' }],
      honors: [{ title: 'Existing Honor', description: 'Preserved when file is absent' }],
    };

    const partialExportDir = createTempExportDir({
      'Profile.csv': 'First Name,Last Name,Headline\nGaspar,Rodríguez Valero,Front End Architect\n',
    });

    const preserved = transformLinkedInExport({
      exportDir: partialExportDir,
      existingProfile,
    });

    expect(preserved.experience).toEqual(existingProfile.experience);
    expect(preserved.education).toEqual(existingProfile.education);
    expect(preserved.skills).toEqual(existingProfile.skills);
    expect(preserved.certifications).toEqual(existingProfile.certifications);
    expect(preserved.projects).toEqual(existingProfile.projects);
    expect(preserved.languages).toEqual(existingProfile.languages);
    expect(preserved.honors).toEqual(existingProfile.honors);

    const headerOnlyExportDir = createTempExportDir({
      'Profile.csv': 'First Name,Last Name,Headline\nGaspar,Rodríguez Valero,Front End Architect\n',
      'Certifications.csv': 'Name,Url,Authority,Started On,Finished On\n',
      'Honors.csv': 'Title,Description,Issued On\n',
    });

    const clearedCerts = transformLinkedInExport({
      exportDir: headerOnlyExportDir,
      existingProfile,
    });

    expect(clearedCerts.certifications).toEqual([]);
    expect(clearedCerts.honors).toEqual([]);
    expect(clearedCerts.experience).toEqual(existingProfile.experience);
    expect(clearedCerts.skills).toEqual(existingProfile.skills);
  });

  it('imports Honors from CSV and JSON, supporting alternate keys, string items, and dropping blank titles', () => {
    const csvExportDir = createTempExportDir({
      'Profile.csv': 'First Name,Last Name\nGaspar,Rodríguez Valero\n',
      'Honors.csv': [
        'Title,Description,Issued On',
        'Honors in Final Project,"Awarded top distinction",Jun 2016',
        '   ,Should be ignored,May 2015',
        'Dean List,,2014',
      ].join('\n'),
    });

    const csvResult = transformLinkedInExport({ exportDir: csvExportDir });
    expect(csvResult.honors).toEqual([
      { title: 'Honors in Final Project', description: 'Awarded top distinction' },
      { title: 'Dean List', description: '' },
    ]);

    const jsonExportDir = createTempExportDir({
      'Profile.json': {
        'First Name': 'Gaspar',
        'Last Name': 'Rodríguez Valero',
      },
      'Honors.json': [
        { title: 'Best Architecture Award', summary: 'Selected among 50 teams' },
        { Name: 'Open Source Mention', Description: 'Community contribution' },
        { Título: 'Mención Honorífica', Descripción: 'Proyecto destacado' },
        'String Honor Entry',
        '   ',
        { title: '   ', description: 'Blank title dropped' },
      ],
    });

    const jsonResult = transformLinkedInExport({ exportDir: jsonExportDir });
    expect(jsonResult.honors).toEqual([
      { title: 'Best Architecture Award', description: 'Selected among 50 teams' },
      { title: 'Open Source Mention', description: 'Community contribution' },
      { title: 'Mención Honorífica', description: 'Proyecto destacado' },
      { title: 'String Honor Entry', description: '' },
    ]);
  });

  it('deduplicates skills case-insensitively and numbers new projects 1-based without gaps while preserving matched project IDs', () => {
    const exportDir = createTempExportDir({
      'Profile.json': {
        'First Name': 'Gaspar',
        'Last Name': 'Rodríguez Valero',
      },
      'Skills.json': [
        { Name: 'Angular' },
        { Name: 'angular' },
        { Name: 'ANGULAR' },
        { Name: 'TypeScript' },
        { Name: 'typescript' },
        { Name: '   ' },
      ],
      'Projects.json': [
        { Name: '   ', 'Start Date': '' },
        { Name: 'New Alpha', 'Start Date': 'Jan 2025' },
        { Name: 'Existing Project', 'Start Date': 'Jan 2022' },
        { Name: 'New Beta', 'Start Date': 'Feb 2025' },
      ],
    });

    const existingProfile = {
      skills: [{ name: 'angular', expert: true }],
      projects: [
        {
          id: 'proj-custom-99',
          name: 'Existing Project',
          startDate: '2022-01-01',
          technologies: ['Angular'],
        },
      ],
    };

    const result = transformLinkedInExport({ exportDir, existingProfile });

    expect(result.skills).toEqual([
      { name: 'Angular', expert: true },
      { name: 'TypeScript', expert: false },
    ]);
    expect(result.projects.map((p) => ({ id: p.id, name: p.name }))).toEqual([
      { id: 'proj-new-alpha', name: 'New Alpha' },
      { id: 'proj-custom-99', name: 'Existing Project' },
      { id: 'proj-new-beta', name: 'New Beta' },
    ]);
  });

  it('assigns identical deterministic slug IDs on fresh imports regardless of project order', () => {
    const forwardDir = createTempExportDir({
      'Profile.json': {
        'First Name': 'Gaspar',
        'Last Name': 'Rodríguez Valero',
      },
      'Projects.json': [
        { Name: 'Tradams - RetroGame', 'Start Date': 'Jan 2017' },
        { Name: 'Vesper', 'Start Date': 'Sep 2016' },
        { Name: 'Dangerous Dave', 'Start Date': 'Jun 2016' },
      ],
    });
    const reversedDir = createTempExportDir({
      'Profile.json': {
        'First Name': 'Gaspar',
        'Last Name': 'Rodríguez Valero',
      },
      'Projects.json': [
        { Name: 'Dangerous Dave', 'Start Date': 'Jun 2016' },
        { Name: 'Vesper', 'Start Date': 'Sep 2016' },
        { Name: 'Tradams - RetroGame', 'Start Date': 'Jan 2017' },
      ],
    });

    const forward = transformLinkedInExport({ exportDir: forwardDir });
    const reversed = transformLinkedInExport({ exportDir: reversedDir });

    const idByName = (profile) =>
      Object.fromEntries(profile.projects.map((project) => [project.name, project.id]));

    expect(idByName(forward)).toEqual({
      'Tradams - RetroGame': 'proj-tradams-retrogame',
      Vesper: 'proj-vesper',
      'Dangerous Dave': 'proj-dangerous-dave',
    });
    expect(idByName(reversed)).toEqual(idByName(forward));
  });

  it('disambiguates duplicate normalized project names and avoids collisions when prepending or appending', () => {
    const exportDir = createTempExportDir({
      'Profile.json': {
        'First Name': 'Gaspar',
        'Last Name': 'Rodríguez Valero',
      },
      'Projects.json': [
        { Name: 'Prepended Showcase', 'Start Date': 'Jan 2026' },
        { Name: 'Tradams - RetroGame', 'Start Date': 'Jan 2017' },
        { Name: 'Vesper', 'Start Date': 'Sep 2016' },
        { Name: 'Dangerous Dave', 'Start Date': 'Jun 2016' },
        { Name: 'Appended Tool', 'Start Date': 'Feb 2026' },
        { Name: 'Appended Tool!', 'Start Date': 'Mar 2026' },
      ],
    });

    const existingProfile = {
      projects: [
        { id: 'proj-tradams-retrogame', name: 'Tradams - RetroGame', startDate: '2017-01-01' },
        { id: 'proj-vesper', name: 'Vesper', startDate: '2016-09-01' },
        { id: 'proj-dangerous-dave', name: 'Dangerous Dave', startDate: '2016-06-01' },
      ],
    };

    const result = transformLinkedInExport({ exportDir, existingProfile });
    expect(result.projects.map((p) => p.id)).toEqual([
      'proj-prepended-showcase',
      'proj-tradams-retrogame',
      'proj-vesper',
      'proj-dangerous-dave',
      'proj-appended-tool',
      'proj-appended-tool-2',
    ]);
  });
});
