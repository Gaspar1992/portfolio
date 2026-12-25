import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { mergeProfileData } from '../src/app/core/utils/profile-merge.mjs';
import {
  buildCvHtml,
  buildCvManifest,
  computeCvContentHash,
  resolveCvEmail,
  verifyCvFreshness,
} from './generate-cv-pdf.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '..');

const syncedProfile = JSON.parse(
  readFileSync(join(ROOT, 'src/assets/data/profile.synced.json'), 'utf8')
);
const editorialProfile = JSON.parse(
  readFileSync(join(ROOT, 'src/assets/data/profile.editorial.json'), 'utf8')
);

describe('generate-cv-pdf', () => {
  const originalCvContactEmail = process.env.CV_CONTACT_EMAIL;
  const originalCvEmail = process.env.CV_EMAIL;

  const baseProfile = {
    firstName: 'Gaspar',
    lastName: 'Rodríguez Valero',
    fullName: 'Gaspar Rodríguez Valero',
    headline: 'Front End Architect · Angular & AI Systems',
    email: null,
    linkedInUrl: 'https://linkedin.com/in/grodriguez1992',
    vanityName: 'grodriguez1992',
    location: { city: 'Alicante', country: 'Spain' },
    summary: 'Front End Architect summary.',
    experience: [
      {
        id: 'exp-1',
        title: 'Front End Architect',
        company: 'knowmad mood',
        startDate: '2022-07-01',
        endDate: null,
        isCurrent: true,
        description: 'Raw line 1\nRaw line 2',
        summary: 'Curated editorial summary for CV.',
        highlights: ['Curated highlight 1', 'Curated highlight 2'],
        scope: 'Enterprise Angular platforms and Nx monorepos.',
        impact: 'Accelerated cross-team delivery consistency.',
        skills: ['Angular', 'TypeScript'],
      },
      {
        id: 'exp-2',
        title: 'Legacy Role',
        company: 'Legacy Co',
        startDate: '2020-01-01',
        endDate: '2021-01-01',
        isCurrent: false,
        description: 'Fallback paragraph\n- Fallback item A\n- Fallback item B',
        skills: ['JavaScript'],
      },
    ],
    education: [],
    certifications: [],
    honors: [],
    languages: [],
    projects: [],
    contactInfo: { email: null, website: null, github: null, twitter: null },
  };

  afterEach(() => {
    if (originalCvContactEmail === undefined) {
      delete process.env.CV_CONTACT_EMAIL;
    } else {
      process.env.CV_CONTACT_EMAIL = originalCvContactEmail;
    }

    if (originalCvEmail === undefined) {
      delete process.env.CV_EMAIL;
    } else {
      process.env.CV_EMAIL = originalCvEmail;
    }
  });

  it('renders structured summary, highlights, scope, and impact over raw description', () => {
    const html = buildCvHtml(baseProfile);

    expect(html).toContain('Curated editorial summary for CV.');
    expect(html).toContain('Curated highlight 1');
    expect(html).toContain('Curated highlight 2');
    expect(html).toContain(
      '<strong>Scope:</strong> Enterprise Angular platforms and Nx monorepos.'
    );
    expect(html).toContain('<strong>Impact:</strong> Accelerated cross-team delivery consistency.');
    expect(html).not.toContain('Raw line 1');
    expect(html).not.toContain('Raw line 2');
  });

  it('falls back to getFirstParagraph and getAchievements when editorial fields are absent', () => {
    const html = buildCvHtml(baseProfile);

    expect(html).toContain('<p class="exp-desc">Fallback paragraph</p>');
    expect(html).toContain('<li>Fallback item A</li>');
    expect(html).toContain('<li>Fallback item B</li>');
  });

  it('renders the real merged profile with English editorial narrative and no raw Spanish fragments', () => {
    const merged = mergeProfileData(syncedProfile, editorialProfile);
    const html = buildCvHtml(merged);

    expect(html).toContain(
      'Leading enterprise Angular platform architecture, Nx monorepo governance, and AI-assisted frontend engineering workflows across multi-team delivery.'
    );
    expect(html).toContain('<strong>Scope:</strong>');
    expect(html).toContain('<strong>Impact:</strong>');
    expect(html).not.toContain('MySQL y Prestashop');
  });

  it('renders valueProposition, GitHub link, Languages, and Angular-helpers narrative in buildCvHtml', () => {
    const merged = mergeProfileData(syncedProfile, editorialProfile);
    const html = buildCvHtml(merged);

    expect(html).toContain(editorialProfile.headline.replaceAll('&', '&amp;'));
    expect(html).toContain(editorialProfile.valueProposition);
    expect(html).toContain('github.com/Gaspar1992');

    expect(html).toContain('<h2>Languages</h2>');
    expect(html).toContain('Spanish');
    expect(html).toContain('Native or bilingual proficiency');
    expect(html).toContain('English');

    expect(html).toContain('<h2>Selected Productions</h2>');
    expect(html).toContain('Angular-helpers');
    expect(html).toContain('Angular &amp; Nx Platform');
    expect(html).toContain('AI Systems &amp; MCPs');
    expect(html).toContain('<dt>Challenge</dt>');
    expect(html).toContain(editorialProfile.projects[0].narrative.challenge);
    expect(html).toContain('<dt>Architecture</dt>');
    expect(html).toContain(editorialProfile.projects[0].narrative.architecture);
    expect(html).toContain('<dt>Impact</dt>');
    expect(html).toContain(editorialProfile.projects[0].narrative.impact);

    expect(html).toContain('<h2>Credentials</h2>');
    expect(html).toContain('Advanced Angular Architecture (MEAN Stack)');
    expect(html).toContain('Redux State Management in Angular with NgRx');
    expect(html).toContain('Angular: Building Applications from Zero to Expert');
    expect(html).toContain('Scrum, Lean &amp; Kanban: Agile Project Management');
    expect(html).not.toContain('Node: De Cero a Experto');
    expect(html).not.toContain('Angular Avanzado');
    expect(html).not.toContain('<span>IA</span>');
    expect(html).toContain('<span>AI</span>');
  });

  it('resolves CV email with priority CV_CONTACT_EMAIL > CV_EMAIL > contactInfo.email > email', () => {
    delete process.env.CV_CONTACT_EMAIL;
    delete process.env.CV_EMAIL;

    expect(
      resolveCvEmail({ email: 'root@example.com', contactInfo: { email: 'contact@example.com' } })
    ).toBe('contact@example.com');
    expect(resolveCvEmail({ email: 'root@example.com', contactInfo: { email: null } })).toBe(
      'root@example.com'
    );
    expect(resolveCvEmail({ email: null, contactInfo: { email: null } })).toBeNull();

    process.env.CV_EMAIL = 'env-fallback@example.com';
    expect(
      resolveCvEmail({ email: 'root@example.com', contactInfo: { email: 'contact@example.com' } })
    ).toBe('env-fallback@example.com');

    process.env.CV_CONTACT_EMAIL = 'env-primary@example.com';
    expect(
      resolveCvEmail({ email: 'root@example.com', contactInfo: { email: 'contact@example.com' } })
    ).toBe('env-primary@example.com');
  });

  it('omits optional sections gracefully when fields are missing', () => {
    const minimalProfile = {
      firstName: 'Jane',
      lastName: 'Doe',
      fullName: 'Jane Doe',
      headline: 'Engineer',
      email: null,
      linkedInUrl: null,
      vanityName: null,
      location: { city: 'Madrid', country: 'Spain' },
      summary: null,
      experience: [],
      education: [],
      certifications: [],
      honors: [],
      languages: [],
      projects: [],
      contactInfo: { email: null, website: null, github: null, twitter: null },
    };

    const html = buildCvHtml(minimalProfile);
    expect(html).not.toContain('class="value-proposition"');
    expect(html).not.toContain('<h2>Languages</h2>');
    expect(html).not.toContain('<h2>Selected Productions</h2>');
    expect(html).not.toContain('github.com/');
    expect(html).toContain('Career start: 2017');
    expect(html).toContain('<span>Madrid, Spain</span>');
  });

  it('formats UTC dates deterministically and renders locationDisplay and full education fields', () => {
    const merged = mergeProfileData(syncedProfile, editorialProfile);
    const html = buildCvHtml(merged);

    expect(html).toContain('<time>Jul 2022 — Present</time>');
    expect(html).toContain('Career start: 2016');
    expect(html).toContain(`<span>${editorialProfile.locationDisplay}</span>`);

    expect(html).toContain('<h3>Master&#39;s degree</h3>');
    expect(html).toContain('<p class="edu-field">Application Development and Web Services</p>');
    expect(html).toContain(
      '<strong>Coursework &amp; Activities:</strong> Product Management (SCRUM, Lean Model), SEO and WEB technologies'
    );
    expect(html).toContain('<h3>Degree</h3>');
    expect(html).toContain(
      '<p class="edu-field">Multimedia Engineering, Graphic Design and Programming</p>'
    );
    expect(html).toContain('<time>Sep 2018 — Sep 2020</time>');
    expect(html).toContain('<time>Sep 2012 — Jun 2018</time>');
  });

  it('computes earliest Career start year regardless of experience order and falls back to 2017', () => {
    const outOfOrderProfile = {
      ...baseProfile,
      experience: [
        { ...baseProfile.experience[0], startDate: '2022-07-01' },
        { ...baseProfile.experience[1], startDate: '2016-01-01' },
        { ...baseProfile.experience[1], id: 'exp-3', startDate: '2019-05-01' },
      ],
    };

    const outOfOrderHtml = buildCvHtml(outOfOrderProfile);
    expect(outOfOrderHtml).toContain('Career start: 2016');

    const invalidDatesProfile = {
      ...baseProfile,
      experience: [
        { ...baseProfile.experience[0], startDate: null },
        { ...baseProfile.experience[1], startDate: 'not-a-date' },
      ],
    };

    const fallbackHtml = buildCvHtml(invalidDatesProfile);
    expect(fallbackHtml).toContain('Career start: 2017');
  });

  it('renders optional education grade and activities when present and avoids duplicating fieldOfStudy when degree is absent', () => {
    const html = buildCvHtml({
      ...baseProfile,
      locationDisplay: 'Alicante, Spain · Remote',
      education: [
        {
          id: 'edu-a',
          school: 'Test University',
          degree: 'BSc',
          fieldOfStudy: 'Computer Science',
          startDate: '2014-01-01',
          endDate: '2018-06-01',
          grade: '9.4 / 10',
          activities: 'ACM ICPC Team',
        },
        {
          id: 'edu-b',
          school: 'Open Institute',
          degree: '',
          fieldOfStudy: 'Distributed Systems',
          startDate: '2019-01-01',
          endDate: '2020-01-01',
          grade: null,
          activities: null,
        },
      ],
    });

    expect(html).toContain('<span>Alicante, Spain · Remote</span>');
    expect(html).toContain('<h3>BSc</h3>');
    expect(html).toContain('<p class="edu-field">Computer Science</p>');
    expect(html).toContain('<p class="edu-note"><strong>Grade:</strong> 9.4 / 10</p>');
    expect(html).toContain(
      '<p class="edu-note"><strong>Coursework &amp; Activities:</strong> ACM ICPC Team</p>'
    );
    expect(html).toContain('<time>Jan 2014 — Jun 2018</time>');
    expect(html).toContain('<h3>Distributed Systems</h3>');
    expect(html).not.toContain('<p class="edu-field">Distributed Systems</p>');
  });

  it('verifies CV freshness against committed PDF and manifest and detects drift', () => {
    const repoCheck = verifyCvFreshness();
    expect(repoCheck.ok).toBe(true);
    expect(repoCheck.errors).toEqual([]);
    expect(repoCheck.expectedManifest.featuredProjects).toEqual([
      'Angular-helpers',
      'Angular & Nx Platform',
      'AI Systems & MCPs',
    ]);

    const tempDir = mkdtempSync(join(tmpdir(), 'cv-check-'));
    try {
      const pdfPath = join(tempDir, 'cv.pdf');
      const manifestPath = join(tempDir, 'cv-manifest.json');
      writeFileSync(pdfPath, '%PDF-1.4\n%%EOF\n', 'utf8');
      writeFileSync(
        manifestPath,
        JSON.stringify({ contentHash: 'stale-hash', featuredProjects: [] }),
        'utf8'
      );

      const staleCheck = verifyCvFreshness({ outputPath: pdfPath, manifestPath });
      expect(staleCheck.ok).toBe(false);
      expect(staleCheck.errors.some((err) => err.includes('content hash mismatch'))).toBe(true);

      const merged = mergeProfileData(syncedProfile, editorialProfile);
      const html = buildCvHtml(merged);
      const freshManifest = buildCvManifest(merged, html);
      expect(freshManifest.contentHash).toBe(computeCvContentHash(html));
      writeFileSync(manifestPath, JSON.stringify(freshManifest), 'utf8');

      const freshCheck = verifyCvFreshness({ outputPath: pdfPath, manifestPath });
      expect(freshCheck.ok).toBe(true);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});
