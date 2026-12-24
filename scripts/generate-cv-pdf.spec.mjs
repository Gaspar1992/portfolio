import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { mergeProfileData } from '../src/app/core/utils/profile-merge.mjs';
import { buildCvHtml, resolveCvEmail } from './generate-cv-pdf.mjs';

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
    expect(html).toContain('<dt>Challenge</dt>');
    expect(html).toContain(editorialProfile.projects[0].narrative.challenge);
    expect(html).toContain('<dt>Architecture</dt>');
    expect(html).toContain(editorialProfile.projects[0].narrative.architecture);
    expect(html).toContain('<dt>Impact</dt>');
    expect(html).toContain(editorialProfile.projects[0].narrative.impact);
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
  });
});
