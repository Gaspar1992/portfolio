import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  allocateUniqueProjectId,
  buildDeterministicProjectId,
  normalizeLocation,
  parseLinkedInDate,
  slugifyProjectName,
} from './linkedin-normalizers.mjs';
import {
  mapApifyProfile,
  normalizeCertifications,
  normalizeEducation,
  normalizeExperience,
  normalizeProjects,
} from './sync-linkedin-apify.mjs';

describe('parseLinkedInDate', () => {
  it('parses ISO dates, ISO datetimes, YYYY-MM, and year-only strings', () => {
    assert.equal(parseLinkedInDate('2022-07-01'), '2022-07-01');
    assert.equal(parseLinkedInDate('2022-07-01T12:30:00Z'), '2022-07-01');
    assert.equal(parseLinkedInDate('2022-07'), '2022-07-01');
    assert.equal(parseLinkedInDate('2022'), '2022-01-01');
    assert.equal(parseLinkedInDate(2020), '2020-01-01');
  });

  it('parses structured date objects and Date instances', () => {
    assert.equal(parseLinkedInDate({ year: 2021, month: 3, day: 15 }), '2021-03-15');
    assert.equal(parseLinkedInDate({ year: 2021, month: 3 }), '2021-03-01');
    assert.equal(parseLinkedInDate({ year: 2021 }), '2021-01-01');
    assert.equal(parseLinkedInDate({ year: 2021, month: 'ene.' }), '2021-01-01');
    assert.equal(parseLinkedInDate(new Date('2023-05-10T00:00:00Z')), '2023-05-10');
  });

  it('parses English month names (abbreviated, full, dotted, and with days)', () => {
    assert.equal(parseLinkedInDate('Jan 2020'), '2020-01-01');
    assert.equal(parseLinkedInDate('January 2020'), '2020-01-01');
    assert.equal(parseLinkedInDate('Sept. 2019'), '2019-09-01');
    assert.equal(parseLinkedInDate('Dec 2023'), '2023-12-01');
    assert.equal(parseLinkedInDate('Mar 15, 2020'), '2020-03-15');
    assert.equal(parseLinkedInDate('15 Mar 2020'), '2020-03-15');
  });

  it('parses Spanish month names with optional dots, accents, and "de" connectors', () => {
    assert.equal(parseLinkedInDate('ene 2021'), '2021-01-01');
    assert.equal(parseLinkedInDate('ene. 2021'), '2021-01-01');
    assert.equal(parseLinkedInDate('Enero 2021'), '2021-01-01');
    assert.equal(parseLinkedInDate('abr. 2019'), '2019-04-01');
    assert.equal(parseLinkedInDate('ago. 2018'), '2018-08-01');
    assert.equal(parseLinkedInDate('sept. 2020'), '2020-09-01');
    assert.equal(parseLinkedInDate('dic. 2022'), '2022-12-01');
    assert.equal(parseLinkedInDate('marzo de 2020'), '2020-03-01');
    assert.equal(parseLinkedInDate('febréro 2020'), '2020-02-01');
    assert.equal(parseLinkedInDate('15 de marzo de 2020'), '2020-03-15');
  });

  it('treats empty values and ongoing terms as null', () => {
    assert.equal(parseLinkedInDate(null), null);
    assert.equal(parseLinkedInDate(undefined), null);
    assert.equal(parseLinkedInDate(''), null);
    assert.equal(parseLinkedInDate('   '), null);
    assert.equal(parseLinkedInDate('Present'), null);
    assert.equal(parseLinkedInDate('present'), null);
    assert.equal(parseLinkedInDate('Actualidad'), null);
    assert.equal(parseLinkedInDate('presente'), null);
    assert.equal(parseLinkedInDate('Current'), null);
  });

  it('returns null for invalid or unparseable inputs', () => {
    assert.equal(parseLinkedInDate('not a date'), null);
    assert.equal(parseLinkedInDate('Foo 2020'), null);
    assert.equal(parseLinkedInDate('2020-13-01'), null);
    assert.equal(parseLinkedInDate('2020-02-30'), null);
    assert.equal(parseLinkedInDate('2021-02-29'), null);
    assert.equal(parseLinkedInDate({ year: 'invalid' }), null);
    assert.equal(parseLinkedInDate({ year: 2020, month: 15 }), null);
    assert.equal(parseLinkedInDate(new Date('invalid')), null);
  });
});

describe('normalizeLocation', () => {
  const fallback = { city: 'Alicante', country: 'Spain', countryCode: 'ES' };

  it('maps three-part comma strings to first segment city and last segment country', () => {
    assert.deepEqual(normalizeLocation('Alicante, Valencian Community, Spain', fallback), {
      city: 'Alicante',
      country: 'Spain',
      countryCode: 'ES',
    });
    assert.deepEqual(normalizeLocation('Alicante, Valencian Community, Spain'), {
      city: 'Alicante',
      country: 'Spain',
      countryCode: null,
    });
  });

  it('maps two-part comma strings to city and country', () => {
    assert.deepEqual(normalizeLocation('Madrid, Spain', fallback), {
      city: 'Madrid',
      country: 'Spain',
      countryCode: 'ES',
    });
  });

  it('preserves fallback country for one-part location strings', () => {
    assert.deepEqual(normalizeLocation('Valencia', fallback), {
      city: 'Valencia',
      country: 'Spain',
      countryCode: 'ES',
    });
    assert.deepEqual(normalizeLocation('Valencia'), {
      city: 'Valencia',
      country: null,
      countryCode: null,
    });
  });

  it('handles object locations and empty inputs with fallback preservation', () => {
    assert.deepEqual(
      normalizeLocation({ city: 'Barcelona', countryName: 'Spain', countryCode: 'ES' }, fallback),
      {
        city: 'Barcelona',
        country: 'Spain',
        countryCode: 'ES',
      }
    );
    assert.deepEqual(normalizeLocation('', fallback), fallback);
    assert.deepEqual(normalizeLocation(null, fallback), fallback);
  });
});

describe('sync-linkedin-apify normalizers', () => {
  it('parses Spanish dates and never fabricates 1970-01-01', () => {
    const warnings = [];
    const originalWarn = console.warn;
    console.warn = (...args) => warnings.push(args.join(' '));

    try {
      const existingExp = [
        {
          id: 'exp-001',
          title: 'Front End Architect',
          company: 'knowmad mood',
          startDate: '2022-07-01',
          endDate: null,
          isCurrent: true,
        },
      ];

      const experiences = normalizeExperience(
        [
          {
            title: 'Front End Architect',
            company: 'knowmad mood',
            startDate: 'unparseable-date',
            endDate: 'Actualidad',
          },
          {
            title: 'New Role',
            company: 'New Co',
            startDate: 'not-a-date',
            endDate: 'dic. 2023',
          },
          {
            title: 'Spanish Role',
            company: 'Spanish Co',
            startDate: 'ene. 2021',
            endDate: 'ago. 2022',
          },
        ],
        existingExp
      );

      assert.equal(experiences[0].startDate, '2022-07-01');
      assert.equal(experiences[0].endDate, null);
      assert.equal(experiences[0].isCurrent, true);

      assert.equal(experiences[1].startDate, null);
      assert.notEqual(experiences[1].startDate, '1970-01-01');
      assert.equal(experiences[1].endDate, '2023-12-01');

      assert.equal(experiences[2].startDate, '2021-01-01');
      assert.equal(experiences[2].endDate, '2022-08-01');

      const education = normalizeEducation(
        [{ school: 'University', degree: 'CS', startDate: 'invalid', endDate: '2018' }],
        []
      );
      assert.equal(education[0].startDate, null);
      assert.equal(education[0].endDate, '2018-01-01');

      const certs = normalizeCertifications(
        [{ name: 'Angular Cert', authority: 'Google', issueDate: 'invalid' }],
        []
      );
      assert.equal(certs[0].issueDate, null);

      const projects = normalizeProjects([{ name: 'Portfolio', startDate: 'invalid' }], []);
      assert.equal(projects[0].startDate, null);

      assert.ok(warnings.length >= 4);
    } finally {
      console.warn = originalWarn;
    }
  });

  it('normalizes three-part locations in mapApifyProfile', () => {
    const existing = {
      _meta: { source: 'linkedin-export', profileId: 'test' },
      firstName: 'Gaspar',
      lastName: 'Rodriguez',
      fullName: 'Gaspar Rodriguez',
      headline: 'Frontend Engineer',
      email: null,
      linkedInUrl: null,
      vanityName: null,
      profilePictureUrl: null,
      summary: 'Summary',
      industry: 'Tech',
      location: { city: 'Alicante', country: 'Spain', countryCode: 'ES' },
      experience: [],
      education: [],
      skills: [],
      certifications: [],
      projects: [],
      languages: [],
      contactInfo: { email: null, website: null, github: null, twitter: null },
      interests: [],
      honors: [],
    };

    const mapped = mapApifyProfile({ location: 'Alicante, Valencian Community, Spain' }, existing);

    assert.deepEqual(mapped.location, {
      city: 'Alicante',
      country: 'Spain',
      countryCode: 'ES',
    });
  });
});

describe('deterministic project slug IDs', () => {
  it('slugifies project names consistently with punctuation, casing, and diacritics', () => {
    assert.equal(slugifyProjectName('Tradams - RetroGame'), 'tradams-retrogame');
    assert.equal(slugifyProjectName('Vesper'), 'vesper');
    assert.equal(slugifyProjectName('Dangerous Dave'), 'dangerous-dave');
    assert.equal(slugifyProjectName('Angular & Nx Platform'), 'angular-nx-platform');
    assert.equal(slugifyProjectName('Diseño & Café App!'), 'diseno-cafe-app');
    assert.equal(slugifyProjectName('   !!!   '), '');
  });

  it('builds canonical proj-<slug> IDs with safe fallback for non-alphanumeric names', () => {
    assert.equal(buildDeterministicProjectId('Tradams - RetroGame'), 'proj-tradams-retrogame');
    assert.equal(buildDeterministicProjectId('Vesper'), 'proj-vesper');
    assert.equal(buildDeterministicProjectId('Dangerous Dave'), 'proj-dangerous-dave');
    assert.equal(buildDeterministicProjectId('!!!'), 'proj-project');
    assert.equal(buildDeterministicProjectId(''), 'proj-project');
  });

  it('disambiguates duplicate IDs in a batch using deterministic numeric suffixes', () => {
    const usedIds = new Set();
    assert.equal(allocateUniqueProjectId('proj-vesper', usedIds), 'proj-vesper');
    assert.equal(allocateUniqueProjectId('proj-vesper', usedIds), 'proj-vesper-2');
    assert.equal(allocateUniqueProjectId('proj-vesper', usedIds), 'proj-vesper-3');
    assert.equal(allocateUniqueProjectId('proj-dangerous-dave', usedIds), 'proj-dangerous-dave');
  });
});
