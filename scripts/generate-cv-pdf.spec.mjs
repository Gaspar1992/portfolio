import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { mergeProfileData } from '../src/app/core/utils/profile-merge.mjs';
import {
  buildCvHtml,
  buildCvManifest,
  computeCvContentHash,
  getExpectedCvUrls,
  inspectCvPdf,
  renderCvPdfs,
  resolveCvEmail,
  resolvePortfolioUrl,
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
const editorialEsProfile = JSON.parse(
  readFileSync(join(ROOT, 'src/assets/data/profile.editorial.es.json'), 'utf8')
);

/**
 * Builds a minimal synthetic PDF buffer with configurable pages, per-page text ops,
 * and clickable /Subtype /Link URI annotations for regression testing.
 */
function buildSyntheticPdf({ pageTextOps = [60, 60], links = [] } = {}) {
  const parts = ['%PDF-1.4\n'];
  let nextId = 1;
  const pageIds = [];
  const objBlocks = [];

  for (const opCount of pageTextOps) {
    const contentId = nextId++;
    const pageId = nextId++;
    pageIds.push(pageId);

    const lines = Array.from({ length: opCount }, (_, i) => `(Line ${i + 1}) Tj`).join('\n');
    const stream = `BT\n${lines}\nET`;
    objBlocks.push(
      `${contentId} 0 obj\n<< /Length ${stream.length} >>\nstream\n${stream}\nendstream\nendobj\n`
    );
    objBlocks.push(`${pageId} 0 obj\n<< /Type /Page /Contents ${contentId} 0 R >>\nendobj\n`);
  }

  for (const url of links) {
    const annotId = nextId++;
    objBlocks.push(
      `${annotId} 0 obj\n<< /Type /Annot /Subtype /Link /A << /S /URI /URI (${url}) >> >>\nendobj\n`
    );
  }

  parts.push(...objBlocks, '%%EOF\n');
  return Buffer.from(parts.join(''), 'latin1');
}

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

  it('renders MCMXXVI emblem, clickable links, featuredSkills, Selected Productions on page 1, and full Education fields', () => {
    const merged = mergeProfileData(syncedProfile, editorialProfile);
    const html = buildCvHtml(merged);

    // Unified Art Deco emblem
    expect(html).toContain('MCMXXVI · Career start: 2016');
    expect(html).not.toContain('MCMXCII');

    // Clickable contact links (LinkedIn, GitHub, canonical portfolio URL)
    expect(html).toContain(editorialProfile.headline.replaceAll('&', '&amp;'));
    expect(html).toContain(editorialProfile.valueProposition);
    expect(html).toContain('href="https://linkedin.com/in/grodriguez1992"');
    expect(html).toContain('href="https://github.com/Gaspar1992"');
    expect(html).toContain('href="https://gaspar1992.github.io/portfolio/"');
    expect(html).toContain('github.com/Gaspar1992');

    // Featured skills strip (all 6 skills)
    expect(html).toContain('class="featured-skills"');
    for (const skill of editorialProfile.featuredSkills) {
      expect(html).toContain(`<li>${skill}</li>`);
    }

    // Selected Productions with clickable project links on Page 1
    expect(html).toContain('<h2>Selected Productions</h2>');
    expect(html).toContain('href="https://github.com/Gaspar1992/angular-helpers"');
    expect(html).toContain(
      'href="https://gaspar1992.github.io/portfolio/#projects/angular-nx-platform"'
    );
    expect(html).toContain(
      'href="https://gaspar1992.github.io/portfolio/#projects/ai-systems-mcps"'
    );
    expect(html).toContain('Angular-helpers');
    expect(html).toContain('Angular &amp; Nx Platform');
    expect(html).toContain('AI Systems &amp; MCPs');
    expect(html).toContain('<dt>Challenge</dt>');
    expect(html).toContain(editorialProfile.projects[0].narrative.challenge);
    expect(html).toContain('<dt>Architecture</dt>');
    expect(html).toContain(editorialProfile.projects[0].narrative.architecture);
    expect(html).toContain('<dt>Impact</dt>');
    expect(html).toContain(editorialProfile.projects[0].narrative.impact);

    // Page 1 vs Page 2 ordering: Selected Productions & recent roles before Page 2 Earlier Career
    const pageTwoIdx = html.indexOf('class="cv-page cv-page--two"');
    expect(pageTwoIdx).toBeGreaterThan(0);
    expect(html.indexOf('<h2>Selected Productions</h2>')).toBeLessThan(pageTwoIdx);
    expect(html.indexOf('knowmad mood')).toBeLessThan(pageTwoIdx);
    expect(html.indexOf('Tasafy')).toBeLessThan(pageTwoIdx);
    expect(html.indexOf('Accenture España')).toBeLessThan(pageTwoIdx);
    expect(html.indexOf('Teralco (CONVOTIS Iberia)')).toBeGreaterThan(pageTwoIdx);

    // Education renders both degree and fieldOfStudy
    expect(html).toContain('<h2>Education</h2>');
    expect(html).toContain('Master&#39;s degree — Application Development and Web Services');
    expect(html).toContain('Degree — Multimedia Engineering, Graphic Design and Programming');

    // Languages & curated Credentials
    expect(html).toContain('<h2>Languages</h2>');
    expect(html).toContain('Spanish');
    expect(html).toContain('Native or bilingual proficiency');
    expect(html).toContain('English');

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

  it('renders mailto link when email is configured and prefers contactInfo.website over canonical fallback', () => {
    const profileWithEmailAndWebsite = {
      ...baseProfile,
      contactInfo: {
        email: 'gaspar@example.com',
        website: 'https://custom-portfolio.example.com/',
        github: 'https://github.com/Gaspar1992',
        twitter: null,
      },
    };

    const html = buildCvHtml(profileWithEmailAndWebsite);
    expect(html).toContain('href="mailto:gaspar@example.com"');
    expect(html).toContain('href="https://custom-portfolio.example.com/"');
    expect(resolvePortfolioUrl(profileWithEmailAndWebsite)).toBe(
      'https://custom-portfolio.example.com/'
    );
    expect(resolvePortfolioUrl(profileWithEmailAndWebsite, 'es')).toBe(
      'https://custom-portfolio.example.com/?lang=es'
    );
    expect(resolvePortfolioUrl(baseProfile)).toBe('https://gaspar1992.github.io/portfolio/');
    expect(resolvePortfolioUrl(baseProfile, 'es')).toBe(
      'https://gaspar1992.github.io/portfolio/?lang=es'
    );
    expect(getExpectedCvUrls(baseProfile, 'es')).toContain(
      'https://gaspar1992.github.io/portfolio/?lang=es'
    );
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
    expect(html).not.toContain('class="featured-skills"');
    expect(html).not.toContain('<h2>Languages</h2>');
    expect(html).not.toContain('<h2>Selected Productions</h2>');
    expect(html).not.toContain('<h2>Honors &amp; Awards</h2>');
    expect(html).not.toContain('class="cv-page cv-page--two"');
    expect(html).not.toContain('github.com/');
    expect(html).toContain('★ END OF REEL ★ FIN ★');
  });

  it('verifies committed CV PDF has exact 2 pages, no orphan final page, and all clickable link annotations', () => {
    const repoCheck = verifyCvFreshness();
    expect(repoCheck.ok).toBe(true);
    expect(repoCheck.errors).toEqual([]);
    expect(repoCheck.pdfInspection.pageCount).toBe(2);
    expect(repoCheck.pdfInspection.hasOrphanFinalPage).toBe(false);
    expect(repoCheck.pdfInspection.linkAnnotationCount).toBeGreaterThanOrEqual(4);
    expect(repoCheck.pdfInspection.links).toEqual(
      expect.arrayContaining([
        'https://linkedin.com/in/grodriguez1992',
        'https://github.com/Gaspar1992',
        'https://gaspar1992.github.io/portfolio/',
        'https://github.com/Gaspar1992/angular-helpers',
        'https://gaspar1992.github.io/portfolio/#projects/angular-nx-platform',
        'https://gaspar1992.github.io/portfolio/#projects/ai-systems-mcps',
      ])
    );
    expect(repoCheck.pdfInspectionEs.pageCount).toBe(2);
    expect(repoCheck.pdfInspectionEs.hasOrphanFinalPage).toBe(false);
    expect(repoCheck.pdfInspectionEs.linkAnnotationCount).toBeGreaterThanOrEqual(6);
    expect(repoCheck.pdfInspectionEs.links).toEqual(
      expect.arrayContaining([
        'https://linkedin.com/in/grodriguez1992',
        'https://github.com/Gaspar1992',
        'https://gaspar1992.github.io/portfolio/?lang=es',
        'https://github.com/Gaspar1992/angular-helpers',
        'https://gaspar1992.github.io/portfolio/?lang=es#projects/angular-nx-platform',
        'https://gaspar1992.github.io/portfolio/?lang=es#projects/ai-systems-mcps',
      ])
    );
    expect(repoCheck.expectedManifest.featuredProjects).toEqual([
      'Angular-helpers',
      'Angular & Nx Platform',
      'AI Systems & MCPs',
    ]);
  });

  it('detects stale manifest, >2 pages, orphan final page, and missing clickable links in verifyCvFreshness', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'cv-check-'));
    try {
      const pdfPath = join(tempDir, 'cv.pdf');
      const manifestPath = join(tempDir, 'cv-manifest.json');
      const merged = mergeProfileData(syncedProfile, editorialProfile);
      const html = buildCvHtml(merged);
      const freshManifest = buildCvManifest(merged, html);
      expect(freshManifest.contentHash).toBe(computeCvContentHash(html));

      const requiredLinks = [
        'https://linkedin.com/in/grodriguez1992',
        'https://github.com/Gaspar1992',
        'https://gaspar1992.github.io/portfolio/',
        'https://github.com/Gaspar1992/angular-helpers',
        'https://gaspar1992.github.io/portfolio/#projects/angular-nx-platform',
        'https://gaspar1992.github.io/portfolio/#projects/ai-systems-mcps',
      ];

      // 1. Stale manifest hash
      writeFileSync(pdfPath, buildSyntheticPdf({ pageTextOps: [80, 80], links: requiredLinks }));
      writeFileSync(
        manifestPath,
        JSON.stringify({ contentHash: 'stale-hash', featuredProjects: [] }),
        'utf8'
      );
      const staleCheck = verifyCvFreshness({ outputPath: pdfPath, manifestPath });
      expect(staleCheck.ok).toBe(false);
      expect(staleCheck.errors.some((err) => err.includes('content hash mismatch'))).toBe(true);

      // Write fresh manifest for subsequent structural PDF regression checks
      writeFileSync(manifestPath, JSON.stringify(freshManifest), 'utf8');

      // 2. Valid 2-page PDF with all links passes
      const freshCheck = verifyCvFreshness({ outputPath: pdfPath, manifestPath });
      expect(freshCheck.ok).toBe(true);

      // 3. Exceeding 2-page budget fails
      writeFileSync(
        pdfPath,
        buildSyntheticPdf({ pageTextOps: [80, 80, 80], links: requiredLinks })
      );
      const overflowCheck = verifyCvFreshness({ outputPath: pdfPath, manifestPath });
      expect(overflowCheck.ok).toBe(false);
      expect(overflowCheck.errors.some((err) => err.includes('exceeds maximum page budget'))).toBe(
        true
      );

      // 4. Orphan/nearly empty final page fails
      writeFileSync(pdfPath, buildSyntheticPdf({ pageTextOps: [80, 3], links: requiredLinks }));
      const orphanCheck = verifyCvFreshness({ outputPath: pdfPath, manifestPath });
      expect(orphanCheck.ok).toBe(false);
      expect(
        orphanCheck.errors.some((err) => err.includes('orphan or nearly empty final page'))
      ).toBe(true);
      expect(inspectCvPdf(readFileSync(pdfPath)).hasOrphanFinalPage).toBe(true);

      // 5. Missing clickable /Subtype /Link annotations fails
      writeFileSync(pdfPath, buildSyntheticPdf({ pageTextOps: [80, 80], links: [] }));
      const noLinksCheck = verifyCvFreshness({ outputPath: pdfPath, manifestPath });
      expect(noLinksCheck.ok).toBe(false);
      expect(
        noLinksCheck.errors.some((err) => err.includes('0 clickable /Subtype /Link annotations'))
      ).toBe(true);
      expect(noLinksCheck.errors).toContain(
        'CV PDF is missing clickable link annotation for https://github.com/Gaspar1992/angular-helpers'
      );
      expect(noLinksCheck.errors).toContain(
        'CV PDF is missing clickable link annotation for https://gaspar1992.github.io/portfolio/#projects/angular-nx-platform'
      );
      expect(noLinksCheck.errors).toContain(
        'CV PDF is missing clickable link annotation for https://gaspar1992.github.io/portfolio/#projects/ai-systems-mcps'
      );
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('renders localized Spanish CV HTML with lang="es", Actualidad, Spanish headings, ?lang=es link, and zero hardcoded English labels', () => {
    const mergedEs = {
      ...mergeProfileData(syncedProfile, editorialEsProfile),
      honors: [{ title: 'Premio Extraordinario', description: 'Reconocimiento académico.' }],
    };
    const htmlEs = buildCvHtml(mergedEs, 'es');

    expect(htmlEs).toContain('<html lang="es">');
    expect(htmlEs).toContain('aria-label="Curriculum Vitae — Página 1"');
    expect(htmlEs).toContain('aria-label="Curriculum Vitae — Página 2"');
    expect(htmlEs).toContain('aria-label="Stack Principal"');
    expect(htmlEs).toContain('<span class="featured-skills-label">Stack Principal</span>');
    expect(htmlEs).toContain('<span>CURRICULUM VITAE · CARRETE II / II</span>');
    expect(htmlEs).toContain('<h2>Experiencia Profesional</h2>');
    expect(htmlEs).toContain('<h2>Trayectoria Anterior</h2>');
    expect(htmlEs).toContain('<h2>Formación</h2>');
    expect(htmlEs).toContain('<h2>Idiomas</h2>');
    expect(htmlEs).toContain('<h2>Certificaciones</h2>');
    expect(htmlEs).toContain('<h2>Reconocimientos y Premios</h2>');
    expect(htmlEs).toContain('<h2>Proyectos Destacados</h2>');
    expect(htmlEs).toContain('Actualidad');
    expect(htmlEs).toContain('<strong>Alcance:</strong>');
    expect(htmlEs).toContain('<strong>Impacto:</strong>');
    expect(htmlEs).toContain('<dt>Reto</dt>');
    expect(htmlEs).toContain('<dt>Arquitectura</dt>');
    expect(htmlEs).toContain('<dt>Impacto</dt>');
    expect(htmlEs).toContain('Arquitecto Front End');
    expect(htmlEs).toContain('href="https://gaspar1992.github.io/portfolio/?lang=es"');
    expect(htmlEs).toContain(
      'href="https://gaspar1992.github.io/portfolio/?lang=es#projects/angular-nx-platform"'
    );
    expect(htmlEs).toContain(
      'href="https://gaspar1992.github.io/portfolio/?lang=es#projects/ai-systems-mcps"'
    );

    // Ensure no hardcoded English labels leak into Spanish HTML body
    const bodyEs = htmlEs.slice(htmlEs.indexOf('<body>'));
    expect(bodyEs).not.toContain('Core Stack');
    expect(bodyEs).not.toContain('Earlier Career');
    expect(bodyEs).not.toContain('REEL II / II');
    expect(bodyEs).not.toContain('Page 1');
    expect(bodyEs).not.toContain('Page 2');
  });

  it('verifies dual EN and ES CV freshness and detects ES drift and structural PDF regressions', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'cv-dual-check-'));
    try {
      const pdfEnPath = join(tempDir, 'cv-en.pdf');
      const pdfEsPath = join(tempDir, 'cv-es.pdf');
      const manifestPath = join(tempDir, 'cv-manifest.json');
      const realPdfEn = readFileSync(join(ROOT, 'public/cv-gaspar-rodriguez.pdf'));
      const realPdfEs = readFileSync(join(ROOT, 'public/cv-gaspar-rodriguez-es.pdf'));
      writeFileSync(pdfEnPath, realPdfEn);
      writeFileSync(pdfEsPath, realPdfEs);

      const mergedEn = mergeProfileData(syncedProfile, editorialProfile);
      const mergedEs = mergeProfileData(syncedProfile, editorialEsProfile);
      const htmlEn = buildCvHtml(mergedEn, 'en');
      const htmlEs = buildCvHtml(mergedEs, 'es');

      const requiredEsLinks = [
        'https://linkedin.com/in/grodriguez1992',
        'https://github.com/Gaspar1992',
        'https://gaspar1992.github.io/portfolio/?lang=es',
        'https://github.com/Gaspar1992/angular-helpers',
        'https://gaspar1992.github.io/portfolio/?lang=es#projects/angular-nx-platform',
        'https://gaspar1992.github.io/portfolio/?lang=es#projects/ai-systems-mcps',
      ];

      const staleEsManifest = {
        ...buildCvManifest(mergedEn, htmlEn, htmlEs),
        contentHashEs: 'stale-es-hash',
      };
      writeFileSync(manifestPath, JSON.stringify(staleEsManifest), 'utf8');

      const staleCheck = verifyCvFreshness({
        outputPath: pdfEnPath,
        outputEsPath: pdfEsPath,
        manifestPath,
      });
      expect(staleCheck.ok).toBe(false);
      expect(
        staleCheck.errors.some((err) => err.includes('CV PDF (ES) content hash mismatch'))
      ).toBe(true);

      const freshManifest = buildCvManifest(mergedEn, htmlEn, htmlEs);
      writeFileSync(manifestPath, JSON.stringify(freshManifest), 'utf8');

      const freshCheck = verifyCvFreshness({
        outputPath: pdfEnPath,
        outputEsPath: pdfEsPath,
        manifestPath,
      });
      expect(freshCheck.ok).toBe(true);

      // Missing ES PDF fails
      const missingEsCheck = verifyCvFreshness({
        outputPath: pdfEnPath,
        outputEsPath: join(tempDir, 'cv-es-missing.pdf'),
        manifestPath,
      });
      expect(missingEsCheck.ok).toBe(false);
      expect(missingEsCheck.errors.some((err) => err.includes('Missing generated ES CV PDF'))).toBe(
        true
      );

      // Corrupt ES PDF fails
      writeFileSync(pdfEsPath, 'not-a-pdf', 'utf8');
      const corruptEsCheck = verifyCvFreshness({
        outputPath: pdfEnPath,
        outputEsPath: pdfEsPath,
        manifestPath,
      });
      expect(corruptEsCheck.ok).toBe(false);
      expect(
        corruptEsCheck.errors.some((err) => err.includes('Invalid or empty CV PDF (ES) file'))
      ).toBe(true);

      // Spanish PDF exceeding 2-page budget fails
      writeFileSync(
        pdfEsPath,
        buildSyntheticPdf({ pageTextOps: [80, 80, 80], links: requiredEsLinks })
      );
      const overflowEsCheck = verifyCvFreshness({
        outputPath: pdfEnPath,
        outputEsPath: pdfEsPath,
        manifestPath,
      });
      expect(overflowEsCheck.ok).toBe(false);
      expect(
        overflowEsCheck.errors.some((err) =>
          err.includes('CV PDF (ES) exceeds maximum page budget')
        )
      ).toBe(true);

      // Spanish PDF with orphan final page fails
      writeFileSync(pdfEsPath, buildSyntheticPdf({ pageTextOps: [80, 3], links: requiredEsLinks }));
      const orphanEsCheck = verifyCvFreshness({
        outputPath: pdfEnPath,
        outputEsPath: pdfEsPath,
        manifestPath,
      });
      expect(orphanEsCheck.ok).toBe(false);
      expect(
        orphanEsCheck.errors.some((err) =>
          err.includes('CV PDF (ES) has an orphan or nearly empty final page')
        )
      ).toBe(true);

      // Spanish PDF missing ?lang=es portfolio link fails
      writeFileSync(
        pdfEsPath,
        buildSyntheticPdf({
          pageTextOps: [80, 80],
          links: [
            'https://linkedin.com/in/grodriguez1992',
            'https://github.com/Gaspar1992',
            'https://gaspar1992.github.io/portfolio/',
            'https://github.com/Gaspar1992/angular-helpers',
          ],
        })
      );
      const missingLocalizedLinkCheck = verifyCvFreshness({
        outputPath: pdfEnPath,
        outputEsPath: pdfEsPath,
        manifestPath,
      });
      expect(missingLocalizedLinkCheck.ok).toBe(false);
      expect(missingLocalizedLinkCheck.errors).toContain(
        'CV PDF (ES) is missing clickable link annotation for https://gaspar1992.github.io/portfolio/?lang=es'
      );
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('exits 0 when running CLI --check against committed CV files', () => {
    const result = spawnSync(
      process.execPath,
      [join(ROOT, 'scripts/generate-cv-pdf.mjs'), '--check'],
      {
        cwd: ROOT,
        encoding: 'utf8',
      }
    );

    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('[cv-pdf] Freshness check passed:');
  });

  it('fails verifyCvFreshness when EN or ES CV PDF is missing', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'cv-missing-pdf-'));
    try {
      const missingEnPath = join(tempDir, 'missing-en.pdf');
      const missingEsPath = join(tempDir, 'missing-es.pdf');
      const manifestPath = join(tempDir, 'cv-manifest.json');
      const mergedEn = mergeProfileData(syncedProfile, editorialProfile);
      const mergedEs = mergeProfileData(syncedProfile, editorialEsProfile);
      const htmlEn = buildCvHtml(mergedEn, 'en');
      const htmlEs = buildCvHtml(mergedEs, 'es');
      writeFileSync(
        manifestPath,
        JSON.stringify(buildCvManifest(mergedEn, htmlEn, htmlEs)),
        'utf8'
      );

      const result = verifyCvFreshness({
        outputPath: missingEnPath,
        outputEsPath: missingEsPath,
        manifestPath,
      });

      expect(result.ok).toBe(false);
      expect(result.errors).toContain(`Missing generated CV PDF at ${missingEnPath}`);
      expect(result.errors).toContain(`Missing generated ES CV PDF at ${missingEsPath}`);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('does not load @playwright/test when importing generate-cv-pdf.mjs', () => {
    const moduleUrl = pathToFileURL(join(ROOT, 'scripts/generate-cv-pdf.mjs')).href;
    const loaderSource = `
      export async function resolve(specifier, context, nextResolve) {
        if (specifier === '@playwright/test' || specifier.startsWith('@playwright/')) {
          throw new Error('Unexpected eager import of ' + specifier);
        }
        return nextResolve(specifier, context);
      }
    `;
    const script = `
      import { register } from 'node:module';
      register('data:text/javascript,' + encodeURIComponent(${JSON.stringify(loaderSource)}));
      const mod = await import(${JSON.stringify(moduleUrl)});
      const check = mod.verifyCvFreshness();
      if (!check.ok) {
        console.error(check.errors.join('\\n'));
        process.exit(1);
      }
    `;

    const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
      cwd: ROOT,
      encoding: 'utf8',
    });

    expect(result.status, result.stderr).toBe(0);
  });

  it('includes only projects with featured: true in CV HTML, manifest, and expected URLs (excluding false and undefined)', () => {
    const baseMerged = mergeProfileData(syncedProfile, editorialProfile);
    const profileWithMixedFeatured = {
      ...baseMerged,
      projects: [
        {
          id: 'proj-true',
          name: 'Featured True Project',
          description: 'Explicitly featured project',
          url: 'https://example.com/featured-true',
          technologies: ['Angular'],
          startDate: '2026-01-01',
          endDate: null,
          featured: true,
        },
        {
          id: 'proj-false',
          name: 'Featured False Project',
          description: 'Explicitly archived project',
          url: 'https://example.com/featured-false',
          technologies: ['C++'],
          startDate: '2025-01-01',
          endDate: null,
          featured: false,
        },
        {
          id: 'proj-undefined',
          name: 'Featured Undefined Project',
          description: 'Unenriched synced project without featured flag',
          url: 'https://example.com/featured-undefined',
          technologies: ['TypeScript'],
          startDate: '2025-06-01',
          endDate: null,
        },
      ],
    };

    const html = buildCvHtml(profileWithMixedFeatured, 'en');
    expect(html).toContain('Featured True Project');
    expect(html).not.toContain('Featured False Project');
    expect(html).not.toContain('Featured Undefined Project');

    const manifest = buildCvManifest(profileWithMixedFeatured, html);
    expect(manifest.featuredProjects).toEqual(['Featured True Project']);

    const expectedUrls = getExpectedCvUrls(profileWithMixedFeatured, { locale: 'en' });
    expect(expectedUrls).toContain('https://example.com/featured-true');
    expect(expectedUrls).not.toContain('https://example.com/featured-false');
    expect(expectedUrls).not.toContain('https://example.com/featured-undefined');
  });

  describe('renderCvPdfs', () => {
    function createDeferred() {
      let resolveDeferred;
      let rejectDeferred;
      const promise = new Promise((res, rej) => {
        resolveDeferred = res;
        rejectDeferred = rej;
      });
      return { promise, resolve: resolveDeferred, reject: rejectDeferred };
    }

    it('renders locales concurrently in one shared BrowserContext with waitUntil load and document.fonts.ready', async () => {
      const events = [];
      const setContentDeferreds = [createDeferred(), createDeferred()];
      const pages = [];

      const createMockPage = (index) => {
        const page = {
          setContent: vi.fn(async (html, options) => {
            events.push(`page${index}:setContent:start`);
            expect(options).toEqual({ waitUntil: 'load' });
            expect(html).toContain(`<html lang="${index === 0 ? 'en' : 'es'}">`);
            await setContentDeferreds[index].promise;
            events.push(`page${index}:setContent:end`);
          }),
          evaluate: vi.fn(async (fn) => {
            events.push(`page${index}:evaluate`);
            const originalDocument = globalThis.document;
            const fontsReady = Promise.resolve('fonts-ready');
            globalThis.document = { fonts: { ready: fontsReady } };
            try {
              const evaluated = fn();
              expect(evaluated).toBe(fontsReady);
              return await evaluated;
            } finally {
              if (originalDocument === undefined) {
                delete globalThis.document;
              } else {
                globalThis.document = originalDocument;
              }
            }
          }),
          emulateMedia: vi.fn(async (options) => {
            events.push(`page${index}:emulateMedia`);
            expect(options).toEqual({ media: 'print' });
          }),
          pdf: vi.fn(async () => {
            events.push(`page${index}:pdf`);
          }),
          close: vi.fn(async () => {
            events.push(`page${index}:close`);
          }),
        };
        pages.push(page);
        return page;
      };

      const context = {
        newPage: vi.fn(async () => createMockPage(pages.length)),
        close: vi.fn(async () => {
          events.push('context:close');
        }),
      };

      const browser = {
        newContext: vi.fn(async () => {
          events.push('browser:newContext');
          return context;
        }),
        newPage: vi.fn(),
      };

      const logger = vi.fn();
      const jobs = [
        { html: '<html lang="en"><body>EN</body></html>', path: '/tmp/cv-en.pdf' },
        { html: '<html lang="es"><body>ES</body></html>', path: '/tmp/cv-es.pdf' },
      ];

      const renderPromise = renderCvPdfs(browser, jobs, { logger });

      // Wait until both pages have started setContent concurrently before resolving either.
      await vi.waitFor(() => {
        expect(events).toContain('page0:setContent:start');
        expect(events).toContain('page1:setContent:start');
      });

      expect(browser.newContext).toHaveBeenCalledTimes(1);
      expect(browser.newPage).not.toHaveBeenCalled();
      expect(context.newPage).toHaveBeenCalledTimes(2);
      expect(context.close).not.toHaveBeenCalled();

      setContentDeferreds[1].resolve();
      setContentDeferreds[0].resolve();
      await renderPromise;

      for (const [index, job] of jobs.entries()) {
        const page = pages[index];
        expect(page.setContent).toHaveBeenCalledWith(job.html, { waitUntil: 'load' });
        expect(page.evaluate).toHaveBeenCalledTimes(1);
        expect(page.emulateMedia).toHaveBeenCalledWith({ media: 'print' });
        expect(page.pdf).toHaveBeenCalledWith({
          path: job.path,
          format: 'A4',
          printBackground: true,
          margin: { top: '0mm', bottom: '0mm', left: '0mm', right: '0mm' },
        });
        expect(page.close).toHaveBeenCalledTimes(1);
        expect(logger).toHaveBeenCalledWith(`[cv-pdf] Writing ${job.path}`);

        const setContentEndIdx = events.indexOf(`page${index}:setContent:end`);
        const evaluateIdx = events.indexOf(`page${index}:evaluate`);
        const emulateIdx = events.indexOf(`page${index}:emulateMedia`);
        const pdfIdx = events.indexOf(`page${index}:pdf`);
        const closeIdx = events.indexOf(`page${index}:close`);
        const contextCloseIdx = events.indexOf('context:close');

        expect(setContentEndIdx).toBeLessThan(evaluateIdx);
        expect(evaluateIdx).toBeLessThan(emulateIdx);
        expect(emulateIdx).toBeLessThan(pdfIdx);
        expect(pdfIdx).toBeLessThan(closeIdx);
        expect(closeIdx).toBeLessThan(contextCloseIdx);
      }

      expect(context.close).toHaveBeenCalledTimes(1);
    });

    it('closes both pages and the shared BrowserContext when one locale fails', async () => {
      const siblingDeferred = createDeferred();
      const pages = [];

      const context = {
        newPage: vi.fn(async () => {
          const index = pages.length;
          const page = {
            setContent: vi.fn(async () => {
              if (index === 0) {
                throw new Error('EN render failed');
              }
              await siblingDeferred.promise;
            }),
            evaluate: vi.fn(async () => {}),
            emulateMedia: vi.fn(async () => {}),
            pdf: vi.fn(async () => {}),
            close: vi.fn(async () => {}),
          };
          pages.push(page);
          return page;
        }),
        close: vi.fn(async () => {}),
      };

      const browser = {
        newContext: vi.fn(async () => context),
      };

      const renderPromise = renderCvPdfs(
        browser,
        [
          { html: '<html lang="en"></html>', path: '/tmp/cv-en.pdf' },
          { html: '<html lang="es"></html>', path: '/tmp/cv-es.pdf' },
        ],
        { logger: vi.fn() }
      );

      // Allow the sibling page to finish after the first page fails.
      siblingDeferred.resolve();

      await expect(renderPromise).rejects.toThrow('EN render failed');

      expect(pages).toHaveLength(2);
      expect(pages[0].close).toHaveBeenCalledTimes(1);
      expect(pages[1].close).toHaveBeenCalledTimes(1);
      expect(context.close).toHaveBeenCalledTimes(1);
    });
  });
});
