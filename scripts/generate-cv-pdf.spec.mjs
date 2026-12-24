import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { mergeProfileData } from '../src/app/core/utils/profile-merge.mjs';
import { buildCvHtml } from './generate-cv-pdf.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..');

describe('generate-cv-pdf buildCvHtml', () => {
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
    projects: [],
  };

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
    const synced = JSON.parse(
      readFileSync(join(ROOT, 'src/assets/data/profile.synced.json'), 'utf8')
    );
    const editorial = JSON.parse(
      readFileSync(join(ROOT, 'src/assets/data/profile.editorial.json'), 'utf8')
    );
    const merged = mergeProfileData(synced, editorial);
    const html = buildCvHtml(merged);

    expect(html).toContain(
      'Leading enterprise Angular platform architecture, Nx monorepo governance, and AI-assisted frontend engineering workflows across multi-team delivery.'
    );
    expect(html).toContain('<strong>Scope:</strong>');
    expect(html).toContain('<strong>Impact:</strong>');
    expect(html).not.toContain('MySQL y Prestashop');
  });
});
