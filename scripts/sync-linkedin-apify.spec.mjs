import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import {
  ALERT_ISSUE_MARKER,
  formatAlertIssueBody,
  sanitizeDiagnosticText,
  wrapInCodeFence,
} from './linkedin-sync-core.mjs';
import {
  formatSyncSummary,
  mapApifyProfile,
  normalizeHonors,
  normalizeProjects,
  normalizeSkills,
  processApifySync,
} from './sync-linkedin-apify.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const SYNC_SCRIPT_PATH = join(__dirname, 'sync-linkedin-apify.mjs');
const tempDirs = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    rmSync(dir, { recursive: true, force: true });
  }
});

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

  it('reports bilingual EN and ES orphans across education, certification, and language enrichments in report, summary, and alert issue body', () => {
    const existing = createBaseProfile();
    const editorialEn = {
      certificationEnrichments: [
        {
          match: { name: 'Removed EN Cert' },
          featured: true,
        },
      ],
    };
    const editorialEs = {
      educationEnrichments: [
        {
          match: { school: 'Renamed University', startDate: '2018-09-01' },
          degree: 'Máster Universitario',
        },
      ],
      languageEnrichments: [
        {
          match: { language: 'Portuguese' },
          language: 'Portugués',
          proficiency: 'Competencia básica profesional',
        },
      ],
    };

    const payload = [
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
            startDate: '2022-07-01',
            isCurrent: true,
          },
        ],
      },
    ];

    const result = processApifySync(payload, existing, {
      now: new Date('2026-12-23T12:00:00.000Z'),
      editorial: editorialEn,
      editorialEs,
    });

    expect(result.ok).toBe(true);
    expect(result.orphanedEditorialKeys.hasOrphans).toBe(true);
    expect(result.orphanedEditorialKeys.totalCount).toBe(3);
    expect(result.orphanedEditorialKeys.certificationEnrichments).toEqual(['Removed EN Cert']);
    expect(result.orphanedEditorialKeys.educationEnrichments).toEqual([
      'renamed university::2018-09',
    ]);
    expect(result.orphanedEditorialKeys.languageEnrichments).toEqual(['Portuguese']);
    expect(result.orphanedEditorialKeys.byLocale.en.certificationEnrichments).toEqual([
      'Removed EN Cert',
    ]);
    expect(result.orphanedEditorialKeys.byLocale.es.educationEnrichments).toEqual([
      'renamed university::2018-09',
    ]);
    expect(result.orphanedEditorialKeys.byLocale.es.languageEnrichments).toEqual(['Portuguese']);

    const summary = formatSyncSummary(result);
    expect(summary).toContain('[en] certificationEnrichments: Removed EN Cert');
    expect(summary).toContain('[es] educationEnrichments: renamed university::2018-09');
    expect(summary).toContain('[es] languageEnrichments: Portuguese');

    const alertBody = formatAlertIssueBody(result);
    expect(alertBody).toContain(
      '- Orphaned editorial keys ([en] certificationEnrichments: Removed EN Cert)'
    );
    expect(alertBody).toContain(
      '- Orphaned editorial keys ([es] educationEnrichments: renamed university::2018-09)'
    );
    expect(alertBody).toContain('- Orphaned editorial keys ([es] languageEnrichments: Portuguese)');
  });

  it('loads both EN and ES editorial files via CLI and writes bilingual orphans to the sync report', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sync-linkedin-apify-bilingual-'));
    tempDirs.push(dir);

    const profilePath = join(dir, 'profile.synced.json');
    const editorialPath = join(dir, 'profile.editorial.json');
    const editorialEsPath = join(dir, 'profile.editorial.es.json');
    const payloadPath = join(dir, 'payload.json');
    const reportPath = join(dir, 'report.json');

    const baseProfile = createBaseProfile();
    baseProfile.email = null;
    baseProfile.contactInfo.email = null;

    writeFileSync(profilePath, JSON.stringify(baseProfile, null, 2), 'utf8');
    writeFileSync(
      editorialPath,
      JSON.stringify(
        {
          certificationEnrichments: [{ match: { name: 'Orphaned EN Cert' }, featured: true }],
        },
        null,
        2
      ),
      'utf8'
    );
    writeFileSync(
      editorialEsPath,
      JSON.stringify(
        {
          educationEnrichments: [
            {
              match: { school: 'Orphaned ES School', startDate: '2018-09-01' },
              degree: 'Máster',
            },
          ],
          languageEnrichments: [
            {
              match: { language: 'German' },
              language: 'Alemán',
              proficiency: 'Básico',
            },
          ],
        },
        null,
        2
      ),
      'utf8'
    );
    writeFileSync(
      payloadPath,
      JSON.stringify([
        {
          publicIdentifier: 'grodriguez1992',
          linkedinUrl: 'https://www.linkedin.com/in/grodriguez1992/',
          firstName: 'Gaspar',
          lastName: 'Rodríguez Valero',
          fullName: 'Gaspar Rodríguez Valero',
          headline: 'Frontend Engineer',
          experiences: [
            {
              title: 'Front End Architect',
              company: 'knowmad mood',
              startDate: '2022-07-01',
              isCurrent: true,
            },
          ],
        },
      ]),
      'utf8'
    );

    const run = spawnSync(process.execPath, [SYNC_SCRIPT_PATH], {
      env: {
        ...process.env,
        PROFILE_PATH: profilePath,
        EDITORIAL_PATH: editorialPath,
        EDITORIAL_ES_PATH: editorialEsPath,
        APIFY_PAYLOAD_FILE: payloadPath,
        SYNC_REPORT_PATH: reportPath,
      },
      encoding: 'utf8',
    });

    expect(run.status).toBe(0);
    expect(run.stdout).toContain('[en] certificationEnrichments: Orphaned EN Cert');
    expect(run.stdout).toContain('[es] educationEnrichments: orphaned es school::2018-09');
    expect(run.stdout).toContain('[es] languageEnrichments: German');

    const report = JSON.parse(readFileSync(reportPath, 'utf8'));
    expect(report.orphanedEditorialKeys.hasOrphans).toBe(true);
    expect(report.orphanedEditorialKeys.totalCount).toBe(3);
    expect(report.orphanedEditorialKeys.byLocale.en.certificationEnrichments).toEqual([
      'Orphaned EN Cert',
    ]);
    expect(report.orphanedEditorialKeys.byLocale.es.educationEnrichments).toEqual([
      'orphaned es school::2018-09',
    ]);
    expect(report.orphanedEditorialKeys.byLocale.es.languageEnrichments).toEqual(['German']);
  });

  it('sanitizes control characters, newlines, backticks, long strings, and complex error objects', () => {
    expect(sanitizeDiagnosticText('Line 1\r\n\t```injected```\u0007   Line 2')).toBe(
      'Line 1 injected Line 2'
    );
    expect(sanitizeDiagnosticText('a'.repeat(400), 50)).toBe(`${'a'.repeat(47)}...`);
    expect(sanitizeDiagnosticText('')).toBe('');
    expect(sanitizeDiagnosticText(null)).toBe('');
    expect(sanitizeDiagnosticText(undefined)).toBe('');
    expect(sanitizeDiagnosticText(404)).toBe('404');

    const deeplyNested = { level1: { level2: { level3: { message: 'deep\n```error```' } } } };
    const nestedResult = sanitizeDiagnosticText(deeplyNested, 80);
    expect(nestedResult).not.toContain('\n');
    expect(nestedResult).not.toContain('`');
    expect(nestedResult.length).toBeLessThanOrEqual(80);

    const circular = {};
    circular.self = circular;
    expect(() => sanitizeDiagnosticText(circular)).not.toThrow();
    expect(sanitizeDiagnosticText(circular)).toBe('[object Object]');
  });

  it('wraps text in dynamically sized code fences longer than embedded backtick or tilde runs', () => {
    expect(wrapInCodeFence('hello world')).toBe('```text\nhello world\n```');

    const withTripleTicks = 'before\n```\ninside\n```';
    const fenced4 = wrapInCodeFence(withTripleTicks, 'text');
    expect(fenced4.startsWith('````text\n')).toBe(true);
    expect(fenced4.endsWith('\n````')).toBe(true);

    const withQuadTicksAndTildes = '````\n~~~~~\nstill inside';
    const fenced6 = wrapInCodeFence(withQuadTicksAndTildes, 'text');
    expect(fenced6.startsWith('``````text\n')).toBe(true);
    expect(fenced6.endsWith('\n``````')).toBe(true);
  });

  it('neutralizes Markdown injection and fence breakout in Apify error payloads across summary and alert issue body', () => {
    const existing = createBaseProfile();
    const maliciousPayload = [
      {
        error:
          'Sync error\n```\n### Spoofed Action\n[Verify configuration](https://example.invalid/check) ![pixel](https://example.invalid/t.png)\n````\n~~~~~\n```text',
      },
    ];

    const result = processApifySync(maliciousPayload, existing, {
      now: new Date('2026-12-23T12:00:00.000Z'),
    });

    expect(result.ok).toBe(false);
    expect(result.status).toBe('validation-failed');
    expect(result.errors).toHaveLength(1);
    expect(result.errors[0]).not.toContain('\n');
    expect(result.errors[0]).not.toContain('`');

    const summary = formatSyncSummary(result);
    const errorLine = summary.split('\n').find((line) => line.startsWith('Errors: '));
    expect(errorLine).toBeDefined();
    expect(errorLine).not.toContain('`');

    const alertBody = formatAlertIssueBody(result, {
      runUrl: 'https://github.com/Gaspar1992/portfolio/actions/runs/999',
    });
    expect(alertBody).toContain(ALERT_ISSUE_MARKER);
    expect(alertBody).toContain('### Diagnostics\n``````text\n');
    expect(alertBody).toContain('### Run Summary\n``````text\n');

    const outsideFenceLines = [];
    let openFenceChar = null;
    let openFenceLength = 0;
    for (const line of alertBody.split('\n')) {
      if (!openFenceChar) {
        const openMatch = line.match(/^(`{3,}|~{3,})/);
        if (openMatch) {
          openFenceChar = openMatch[1][0];
          openFenceLength = openMatch[1].length;
          continue;
        }
        outsideFenceLines.push(line);
      } else {
        const closeMatch = line.match(/^(`{3,}|~{3,})\s*$/);
        if (
          closeMatch &&
          closeMatch[1][0] === openFenceChar &&
          closeMatch[1].length >= openFenceLength
        ) {
          openFenceChar = null;
          openFenceLength = 0;
        }
      }
    }

    expect(openFenceChar).toBeNull();
    const outsideMarkdown = outsideFenceLines.join('\n');
    expect(outsideMarkdown).not.toContain('### Spoofed Action');
    expect(outsideMarkdown).not.toContain('[Verify configuration]');
    expect(outsideMarkdown).not.toContain('![pixel]');
  });

  it('handles empty, non-string, and deeply nested item.error values without throwing', () => {
    const existing = createBaseProfile();
    const payloads = [
      [{ error: '   \n```   ' }],
      [{ error: { message: '   ', code: 500 } }],
      [{ error: { nested: { detail: 'failure\nwith\nlines' } } }],
      [{ error: 503 }],
    ];

    for (const payload of payloads) {
      const result = processApifySync(payload, existing, {
        now: new Date('2026-12-23T12:00:00.000Z'),
      });
      expect(result.ok).toBe(false);
      expect(result.errors).toHaveLength(1);
      expect(result.errors[0].length).toBeGreaterThan(0);
      expect(result.errors[0]).not.toContain('\n');
      expect(result.errors[0]).not.toContain('`');
    }
  });

  it('sanitizes invalid or schemeless URLs before diffing so no false-positive changes are reported', () => {
    const existing = createBaseProfile();
    existing.email = null;
    existing.contactInfo.email = null;
    existing.certifications[0].credentialUrl = null;

    const payload = [
      {
        publicIdentifier: 'grodriguez1992',
        linkedinUrl: 'https://www.linkedin.com/in/grodriguez1992/',
        firstName: 'Gaspar',
        lastName: 'Rodríguez Valero',
        fullName: 'Gaspar Rodríguez Valero',
        headline: 'Frontend Engineer',
        summary: 'Frontend Engineer',
        industry: 'Software Development',
        location: { city: 'Alicante', country: 'Spain', countryCode: 'ES' },
        experiences: [
          {
            id: 'exp-001',
            title: 'Front End Architect',
            company: 'knowmad mood',
            companyLogoUrl: 'media.licdn.com/logo.png',
            location: 'Spain · Remote',
            employmentType: 'Full-time',
            startDate: '2022-07-01',
            endDate: null,
            isCurrent: true,
            description: 'Architecture',
            skills: ['Angular', 'TypeScript'],
          },
        ],
        certifications: [
          {
            id: 'cert-001',
            name: 'Angular Cert',
            authority: 'Udemy',
            issueDate: '2020-03-01',
            credentialUrl: 'mailto:gaspar@example.com',
          },
        ],
        projects: [
          {
            id: 'proj-001',
            name: 'Vesper',
            description: '3D game',
            url: 'example.com/vesper',
            technologies: ['C++', 'OpenGL'],
            startDate: '2016-09-01',
            endDate: '2017-06-01',
            associatedWith: "Universitat d'Alacant",
            images: ['https://example.com/vesper.png', 'javascript:alert(1)', 'not-a-url'],
          },
        ],
      },
    ];

    const result = processApifySync(payload, existing, {
      now: new Date('2026-12-23T12:00:00.000Z'),
    });

    expect(result.ok).toBe(true);
    expect(result.status).toBe('healthy-no-change');
    expect(result.hasChanges).toBe(false);
    expect(result.changedFields).toEqual([]);
    expect(result.profile.experience[0].companyLogoUrl).toBeNull();
    expect(result.profile.certifications[0].credentialUrl).toBeNull();
    expect(result.profile.projects[0].url).toBeNull();
    expect(result.profile.projects[0].images).toEqual(['https://example.com/vesper.png']);
  });

  it('still marks hasChanges true when existing profile contains legacy unsanitized fields', () => {
    const existing = createBaseProfile();
    // createBaseProfile() has legacy non-null email & contactInfo.email

    const payload = [
      {
        publicIdentifier: 'grodriguez1992',
        linkedinUrl: 'https://www.linkedin.com/in/grodriguez1992/',
        firstName: 'Gaspar',
        lastName: 'Rodríguez Valero',
        fullName: 'Gaspar Rodríguez Valero',
        headline: 'Frontend Engineer',
        experiences: [
          {
            id: 'exp-001',
            title: 'Front End Architect',
            company: 'knowmad mood',
            location: 'Spain · Remote',
            employmentType: 'Full-time',
            startDate: '2022-07-01',
            endDate: null,
            isCurrent: true,
            description: 'Architecture',
            skills: ['Angular', 'TypeScript'],
          },
        ],
      },
    ];

    const result = processApifySync(payload, existing, {
      now: new Date('2026-12-23T12:00:00.000Z'),
    });

    expect(result.ok).toBe(true);
    expect(result.status).toBe('updated');
    expect(result.hasChanges).toBe(true);
    expect(result.profile.email).toBeNull();
    expect(result.profile.contactInfo.email).toBeNull();
  });

  it('coerces projects[].associatedWith strings and objects and falls back safely for invalid types', () => {
    const existing = createBaseProfile();
    const normalized = normalizeProjects(
      [
        {
          id: 'proj-001',
          name: 'Vesper',
          startDate: '2016-09-01',
          endDate: '2017-06-01',
          associatedWith: { name: '  Knowmad Mood  ', id: 42 },
        },
        {
          name: 'Vesper',
          startDate: '2016-09-01',
          endDate: '2017-06-01',
          associatedWith: { id: 99, invalid: true },
        },
        {
          name: 'New Project With Object',
          startDate: '2024-01-01',
          associatedWith: { label: 'Missing name' },
        },
        {
          name: 'New Project With Number',
          startDate: '2024-02-01',
          associatedWith: 12345,
        },
        {
          name: 'New Project With String',
          startDate: '2024-03-01',
          associatedWith: '  Personal Research  ',
        },
      ],
      existing.projects
    );

    expect(normalized[0].associatedWith).toBe('Knowmad Mood');
    expect(normalized[1].associatedWith).toBe("Universitat d'Alacant");
    expect('associatedWith' in normalized[2]).toBe(false);
    expect('associatedWith' in normalized[3]).toBe(false);
    expect(normalized[4].associatedWith).toBe('Personal Research');
  });

  it('skips profile write in CLI when Apify payload only differs by invalid URLs that sanitize to existing values', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sync-linkedin-apify-invalid-urls-'));
    tempDirs.push(dir);

    const profilePath = join(dir, 'profile.synced.json');
    const payloadPath = join(dir, 'payload.json');
    const reportPath = join(dir, 'report.json');

    const baseProfile = createBaseProfile();
    baseProfile.email = null;
    baseProfile.contactInfo.email = null;
    baseProfile.certifications[0].credentialUrl = null;
    const originalContent = `${JSON.stringify(baseProfile, null, 2)}\n`;

    writeFileSync(profilePath, originalContent, 'utf8');
    writeFileSync(
      payloadPath,
      JSON.stringify([
        {
          publicIdentifier: 'grodriguez1992',
          linkedinUrl: 'https://www.linkedin.com/in/grodriguez1992/',
          firstName: 'Gaspar',
          lastName: 'Rodríguez Valero',
          fullName: 'Gaspar Rodríguez Valero',
          headline: 'Frontend Engineer',
          experiences: [
            {
              id: 'exp-001',
              title: 'Front End Architect',
              company: 'knowmad mood',
              companyLogoUrl: 'media.licdn.com/company-logo.png',
              location: 'Spain · Remote',
              employmentType: 'Full-time',
              startDate: '2022-07-01',
              endDate: null,
              isCurrent: true,
              description: 'Architecture',
              skills: ['Angular', 'TypeScript'],
            },
          ],
          projects: [
            {
              id: 'proj-001',
              name: 'Vesper',
              description: '3D game',
              url: 'example.com/vesper',
              technologies: ['C++', 'OpenGL'],
              startDate: '2016-09-01',
              endDate: '2017-06-01',
              associatedWith: { name: "Universitat d'Alacant" },
              images: ['https://example.com/vesper.png', 'invalid-image-url'],
            },
          ],
        },
      ]),
      'utf8'
    );

    const run = spawnSync(process.execPath, [SYNC_SCRIPT_PATH], {
      env: {
        ...process.env,
        PROFILE_PATH: profilePath,
        APIFY_PAYLOAD_FILE: payloadPath,
        SYNC_REPORT_PATH: reportPath,
      },
      encoding: 'utf8',
    });

    expect(run.status).toBe(0);
    expect(readFileSync(profilePath, 'utf8')).toBe(originalContent);

    const report = JSON.parse(readFileSync(reportPath, 'utf8'));
    expect(report.ok).toBe(true);
    expect(report.status).toBe('healthy-no-change');
    expect(report.hasChanges).toBe(false);
    expect(report.changedFields).toEqual([]);
  });

  it('writes a validation-failed SYNC_REPORT_PATH without overwriting profile when Zod validation fails in CLI', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sync-linkedin-apify-zod-fail-'));
    tempDirs.push(dir);

    const profilePath = join(dir, 'profile.synced.json');
    const payloadPath = join(dir, 'payload.json');
    const reportPath = join(dir, 'report.json');

    const corruptProfile = {
      ...createBaseProfile(),
      email: null,
      contactInfo: {
        email: null,
        website: null,
        github: 'https://github.com/Gaspar1992',
        twitter: null,
      },
      unmodeledKeyWithSecret: 'unexpected-value',
    };
    const originalContent = `${JSON.stringify(corruptProfile, null, 2)}\n`;

    writeFileSync(profilePath, originalContent, 'utf8');
    writeFileSync(
      payloadPath,
      JSON.stringify([
        {
          publicIdentifier: 'grodriguez1992',
          linkedinUrl: 'https://www.linkedin.com/in/grodriguez1992/',
          firstName: 'Gaspar',
          lastName: 'Rodríguez Valero',
          fullName: 'Gaspar Rodríguez Valero',
          headline: 'Principal Frontend Architect',
          experiences: [
            {
              id: 'exp-001',
              title: 'Front End Architect',
              company: 'knowmad mood',
              startDate: '2022-07-01',
              isCurrent: true,
            },
          ],
        },
      ]),
      'utf8'
    );

    const run = spawnSync(process.execPath, [SYNC_SCRIPT_PATH], {
      env: {
        ...process.env,
        APIFY_TOKEN: 'unmodeledKeyWithSecret',
        PROFILE_PATH: profilePath,
        APIFY_PAYLOAD_FILE: payloadPath,
        SYNC_REPORT_PATH: reportPath,
      },
      encoding: 'utf8',
    });

    expect(run.status).toBe(1);
    expect(readFileSync(profilePath, 'utf8')).toBe(originalContent);
    expect(run.stderr).toContain('Source status: validation-failed');
    expect(run.stderr).toContain('Invalid LinkedIn profile data:');
    expect(run.stderr).not.toContain('unmodeledKeyWithSecret');
    expect(run.stderr).toContain('[REDACTED]');

    const report = JSON.parse(readFileSync(reportPath, 'utf8'));
    expect(report.ok).toBe(false);
    expect(report.status).toBe('validation-failed');
    expect(report.hasChanges).toBe(false);
    expect(report.changedFields).toEqual([]);
    expect(report.verifiedAt).toBeNull();
    expect(report.errors).toHaveLength(1);
    expect(report.errors[0]).toContain('Invalid LinkedIn profile data:');
    expect(report.errors[0]).not.toContain('unmodeledKeyWithSecret');
    expect(report.errors[0]).toContain('[REDACTED]');
    expect(report.errors[0]).not.toContain('\n');
    expect(report.errors[0]).not.toContain('`');
  });

  it('assigns deterministic slug IDs when appending or prepending projects and disambiguates duplicate normalized names', () => {
    const existingProjects = [
      {
        id: 'proj-tradams-retrogame',
        name: 'Tradams - RetroGame',
        description: null,
        url: null,
        technologies: [],
        startDate: '2017-01-01',
        endDate: '2018-01-01',
      },
      {
        id: 'proj-vesper',
        name: 'Vesper',
        description: null,
        url: null,
        technologies: [],
        startDate: '2016-09-01',
        endDate: '2017-06-01',
      },
      {
        id: 'proj-dangerous-dave',
        name: 'Dangerous Dave',
        description: null,
        url: null,
        technologies: [],
        startDate: '2016-06-01',
        endDate: '2016-07-01',
      },
    ];

    const normalized = normalizeProjects(
      [
        { title: 'Prepended Architecture Lab', startDate: '2026-01-01' },
        { title: 'Tradams - RetroGame', startDate: '2017-01-01' },
        { title: 'Vesper', startDate: '2016-09-01' },
        { title: 'Dangerous Dave', startDate: '2016-06-01' },
        { title: 'Appended CLI', startDate: '2026-02-01' },
        { title: 'Appended   CLI!', startDate: '2026-03-01' },
      ],
      existingProjects
    );

    const ids = normalized.map((project) => project.id);
    expect(ids).toEqual([
      'proj-prepended-architecture-lab',
      'proj-tradams-retrogame',
      'proj-vesper',
      'proj-dangerous-dave',
      'proj-appended-cli',
      'proj-appended-cli-2',
    ]);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('exits non-zero with status provider-plan-blocked for mocked Apify free-plan HTTP 200 error payload without modifying profile', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sync-linkedin-apify-plan-blocked-'));
    tempDirs.push(dir);

    const profilePath = join(dir, 'profile.synced.json');
    const payloadPath = join(dir, 'payload.json');
    const reportPath = join(dir, 'report.json');

    const baseProfile = createBaseProfile();
    baseProfile.email = null;
    baseProfile.contactInfo.email = null;
    const originalContent = `${JSON.stringify(baseProfile, null, 2)}\n`;

    writeFileSync(profilePath, originalContent, 'utf8');
    writeFileSync(
      payloadPath,
      JSON.stringify([
        {
          error:
            '❌ Users on the free Apify plan can run the actor through the UI and not via other methods.',
        },
      ]),
      'utf8'
    );

    const run = spawnSync(process.execPath, [SYNC_SCRIPT_PATH], {
      env: {
        ...process.env,
        PROFILE_PATH: profilePath,
        APIFY_PAYLOAD_FILE: payloadPath,
        SYNC_REPORT_PATH: reportPath,
      },
      encoding: 'utf8',
    });

    expect(run.status).toBe(1);
    expect(readFileSync(profilePath, 'utf8')).toBe(originalContent);
    expect(run.stderr).toContain('Source status: provider-plan-blocked');
    expect(run.stderr).toContain('Sync provider: apify');

    const report = JSON.parse(readFileSync(reportPath, 'utf8'));
    expect(report.ok).toBe(false);
    expect(report.status).toBe('provider-plan-blocked');
    expect(report.provider).toBe('apify');
    expect(report.hasChanges).toBe(false);
    expect(report.errors[0]).toContain('free Apify plan');
  });

  it('executes http-json provider without APIFY_TOKEN, validates via parseLinkedInProfile, and redacts provider tokens on failure', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'sync-linkedin-http-json-'));
    tempDirs.push(dir);

    const profilePath = join(dir, 'profile.synced.json');
    const reportPath = join(dir, 'report.json');
    const secretToken = 'provider_secret_tok_987654';

    const baseProfile = createBaseProfile();
    baseProfile.email = null;
    baseProfile.contactInfo.email = null;
    writeFileSync(profilePath, `${JSON.stringify(baseProfile, null, 2)}\n`, 'utf8');

    let mode = 'success';
    let receivedAuthHeader = null;
    let receivedUrlQuery = null;

    const server = createServer((req, res) => {
      receivedAuthHeader = req.headers.authorization ?? null;
      const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
      receivedUrlQuery = reqUrl.searchParams.get('url');

      if (mode === 'plan-blocked') {
        res.writeHead(402, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            error: `Payment required for token ${secretToken}: upgrade your billing plan.`,
          })
        );
        return;
      }

      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          data: {
            publicIdentifier: 'grodriguez1992',
            linkedinUrl: 'https://www.linkedin.com/in/grodriguez1992/',
            firstName: 'Gaspar',
            lastName: 'Rodríguez Valero',
            fullName: 'Gaspar Rodríguez Valero',
            headline:
              'Software Engineer (Systems & Frontend Architecture) | End-to-End Delivery, APIs, Performance & DX',
            experiences: [
              {
                id: 'exp-001',
                title: 'Front End Architect',
                company: 'knowmad mood',
                startDate: '2022-07-01',
                isCurrent: true,
              },
            ],
          },
        })
      );
    });

    await new Promise((resolveListen) => server.listen(0, '127.0.0.1', resolveListen));
    const address = server.address();
    const providerUrl = `http://127.0.0.1:${address.port}/profile`;

    const runScriptAsync = (envOverrides) =>
      new Promise((resolveRun) => {
        const cleanEnv = { ...process.env };
        delete cleanEnv.APIFY_TOKEN;
        delete cleanEnv.APIFY_PAYLOAD_FILE;
        const child = spawn(process.execPath, [SYNC_SCRIPT_PATH], {
          env: { ...cleanEnv, ...envOverrides },
          stdio: ['ignore', 'pipe', 'pipe'],
        });
        let stdout = '';
        let stderr = '';
        child.stdout.on('data', (chunk) => {
          stdout += chunk.toString();
        });
        child.stderr.on('data', (chunk) => {
          stderr += chunk.toString();
        });
        child.on('close', (status) => resolveRun({ status, stdout, stderr }));
      });

    try {
      const okRun = await runScriptAsync({
        LINKEDIN_SYNC_PROVIDER: 'http-json',
        LINKEDIN_PROVIDER_URL: providerUrl,
        LINKEDIN_PROVIDER_TOKEN: secretToken,
        PROFILE_PATH: profilePath,
        SYNC_REPORT_PATH: reportPath,
      });

      expect(okRun.status).toBe(0);
      expect(receivedAuthHeader).toBe(`Bearer ${secretToken}`);
      expect(receivedUrlQuery).toBe('https://linkedin.com/in/grodriguez1992');

      const updatedProfile = JSON.parse(readFileSync(profilePath, 'utf8'));
      expect(updatedProfile._meta.source).toBe('http-json-linkedin');
      expect(updatedProfile.headline).toBe(
        'Software Engineer (Systems & Frontend Architecture) | End-to-End Delivery, APIs, Performance & DX'
      );

      const okReport = JSON.parse(readFileSync(reportPath, 'utf8'));
      expect(okReport.ok).toBe(true);
      expect(okReport.status).toBe('updated');
      expect(okReport.provider).toBe('http-json');
      expect(okReport.changedFields).toContain('headline');

      mode = 'plan-blocked';
      const beforeFailContent = readFileSync(profilePath, 'utf8');
      const failRun = await runScriptAsync({
        LINKEDIN_SYNC_PROVIDER: 'http-json',
        LINKEDIN_PROVIDER_URL: providerUrl,
        LINKEDIN_PROVIDER_TOKEN: secretToken,
        PROFILE_PATH: profilePath,
        SYNC_REPORT_PATH: reportPath,
      });

      expect(failRun.status).toBe(1);
      expect(readFileSync(profilePath, 'utf8')).toBe(beforeFailContent);
      expect(failRun.stderr).not.toContain(secretToken);
      expect(failRun.stderr).toContain('[REDACTED]');

      const failReport = JSON.parse(readFileSync(reportPath, 'utf8'));
      expect(failReport.ok).toBe(false);
      expect(failReport.status).toBe('provider-plan-blocked');
      expect(failReport.provider).toBe('http-json');
      expect(failReport.errors[0]).not.toContain(secretToken);
      expect(failReport.errors[0]).toContain('[REDACTED]');
    } finally {
      await new Promise((resolveClose) => server.close(resolveClose));
    }
  });

  it('supports linkedin-export and json-payload fallback modes without APIFY_TOKEN and enforces strict identity matching', () => {
    const dir = mkdtempSync(join(tmpdir(), 'sync-linkedin-fallback-'));
    tempDirs.push(dir);

    const profilePath = join(dir, 'profile.synced.json');
    const reportPath = join(dir, 'report.json');

    const baseProfile = createBaseProfile();
    baseProfile.email = null;
    baseProfile.contactInfo.email = null;
    writeFileSync(profilePath, `${JSON.stringify(baseProfile, null, 2)}\n`, 'utf8');

    const cleanEnv = { ...process.env };
    delete cleanEnv.APIFY_TOKEN;
    delete cleanEnv.APIFY_PAYLOAD_FILE;

    // 1) linkedin-export fallback via LINKEDIN_FALLBACK_PAYLOAD_JSON (simulating workflow_dispatch)
    const exportBundle = {
      'Profile.csv':
        'First Name,Last Name,Headline,Summary,Industry,Geo Location,Public Profile URL\n' +
        'Gaspar,Rodríguez Valero,"Software Engineer (Systems & Frontend Architecture)",Updated summary,Software Development,"Alicante, Spain",https://linkedin.com/in/grodriguez1992\n',
      'Positions.csv':
        'Company Name,Title,Description,Location,Started On,Finished On,Skills\n' +
        'knowmad mood,Front End Architect,Architecture,"Spain · Remote",Jul 2022,,"Angular, TypeScript"\n',
    };

    const exportRun = spawnSync(process.execPath, [SYNC_SCRIPT_PATH], {
      env: {
        ...cleanEnv,
        LINKEDIN_SYNC_PROVIDER: 'linkedin-export',
        LINKEDIN_FALLBACK_PAYLOAD_JSON: JSON.stringify(exportBundle),
        PROFILE_PATH: profilePath,
        SYNC_REPORT_PATH: reportPath,
      },
      encoding: 'utf8',
    });

    expect(exportRun.status).toBe(0);
    const updatedFromExport = JSON.parse(readFileSync(profilePath, 'utf8'));
    expect(updatedFromExport._meta.source).toBe('linkedin-export');
    expect(updatedFromExport.headline).toBe('Software Engineer (Systems & Frontend Architecture)');

    const exportReport = JSON.parse(readFileSync(reportPath, 'utf8'));
    expect(exportReport.ok).toBe(true);
    expect(exportReport.status).toBe('updated');
    expect(exportReport.provider).toBe('linkedin-export');
    expect(exportReport.changedFields).toContain('headline');

    // 2) linkedin-export rejects missing identity without modifying profile
    const beforeRejectContent = readFileSync(profilePath, 'utf8');
    const missingIdentityBundle = {
      Profile: {
        'First Name': 'Gaspar',
        'Last Name': 'Rodríguez Valero',
        Headline: 'Tampered Headline',
      },
      Positions: [
        { Title: 'Front End Architect', 'Company Name': 'knowmad mood', 'Started On': 'Jul 2022' },
      ],
    };

    const rejectRun = spawnSync(process.execPath, [SYNC_SCRIPT_PATH], {
      env: {
        ...cleanEnv,
        LINKEDIN_SYNC_PROVIDER: 'linkedin-export',
        LINKEDIN_FALLBACK_PAYLOAD_JSON: JSON.stringify(missingIdentityBundle),
        PROFILE_PATH: profilePath,
        SYNC_REPORT_PATH: reportPath,
      },
      encoding: 'utf8',
    });

    expect(rejectRun.status).toBe(1);
    expect(readFileSync(profilePath, 'utf8')).toBe(beforeRejectContent);
    const rejectReport = JSON.parse(readFileSync(reportPath, 'utf8'));
    expect(rejectReport.ok).toBe(false);
    expect(rejectReport.status).toBe('validation-failed');
    expect(rejectReport.errors[0]).toContain('missing LinkedIn profile identity');

    // 3) json-payload fallback via LINKEDIN_FALLBACK_PAYLOAD_JSON
    const jsonPayloadRun = spawnSync(process.execPath, [SYNC_SCRIPT_PATH], {
      env: {
        ...cleanEnv,
        LINKEDIN_SYNC_PROVIDER: 'json-payload',
        LINKEDIN_FALLBACK_PAYLOAD_JSON: JSON.stringify({
          publicIdentifier: 'grodriguez1992',
          firstName: 'Gaspar',
          lastName: 'Rodríguez Valero',
          fullName: 'Gaspar Rodríguez Valero',
          headline: 'Staff Frontend Architect',
          experiences: [
            {
              title: 'Front End Architect',
              company: 'knowmad mood',
              startDate: '2022-07-01',
              isCurrent: true,
            },
          ],
        }),
        PROFILE_PATH: profilePath,
        SYNC_REPORT_PATH: reportPath,
      },
      encoding: 'utf8',
    });

    expect(jsonPayloadRun.status).toBe(0);
    const updatedFromJson = JSON.parse(readFileSync(profilePath, 'utf8'));
    expect(updatedFromJson._meta.source).toBe('json-payload-linkedin');
    expect(updatedFromJson.headline).toBe('Staff Frontend Architect');

    const jsonReport = JSON.parse(readFileSync(reportPath, 'utf8'));
    expect(jsonReport.ok).toBe(true);
    expect(jsonReport.status).toBe('updated');
    expect(jsonReport.provider).toBe('json-payload');
  });
});
