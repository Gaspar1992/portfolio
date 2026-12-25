#!/usr/bin/env node
/**
 * Genera los CV en PDF (EN y ES) a partir de profile.synced.json + profile.editorial(.es).json.
 * Usa Playwright (Chromium headless) para renderizar HTML y exportar A4.
 * Output:
 *   - public/cv-gaspar-rodriguez.pdf (EN)
 *   - public/cv-gaspar-rodriguez-es.pdf (ES)
 *
 * Uso:
 *   pnpm run cv
 *   pnpm run check:cv
 *   CV_CONTACT_EMAIL=you@example.com pnpm run cv
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import {
  getAchievements,
  getFirstParagraph,
  sortSkillsByPriority,
} from '../src/app/core/utils/profile-curation.mjs';
import { mergeProfileData } from '../src/app/core/utils/profile-merge.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '..');
const SYNCED_PROFILE_PATH = join(ROOT, 'src/assets/data/profile.synced.json');
const EDITORIAL_PROFILE_PATH = join(ROOT, 'src/assets/data/profile.editorial.json');
const EDITORIAL_ES_PROFILE_PATH = join(ROOT, 'src/assets/data/profile.editorial.es.json');
const OUTPUT_PATH = join(ROOT, 'public/cv-gaspar-rodriguez.pdf');
const OUTPUT_ES_PATH = join(ROOT, 'public/cv-gaspar-rodriguez-es.pdf');
const MANIFEST_PATH = join(ROOT, 'public/cv-manifest.json');

const CV_COPY = {
  en: {
    lang: 'en',
    intlLocale: 'en-US',
    present: 'Present',
    careerStart: 'Career start:',
    experienceHeading: 'Professional Credits',
    educationHeading: 'Education',
    languagesHeading: 'Languages',
    credentialsHeading: 'Credentials',
    honorsHeading: 'Honors &amp; Awards',
    projectsHeading: 'Selected Productions',
    scopeLabel: 'Scope:',
    impactLabel: 'Impact:',
    challengeLabel: 'Challenge',
    architectureLabel: 'Architecture',
    impactDtLabel: 'Impact',
    footer: '★ END OF REEL ★ FIN ★',
  },
  es: {
    lang: 'es',
    intlLocale: 'es-ES',
    present: 'Actualidad',
    careerStart: 'Inicio de trayectoria:',
    experienceHeading: 'Experiencia Profesional',
    educationHeading: 'Formación',
    languagesHeading: 'Idiomas',
    credentialsHeading: 'Certificaciones',
    honorsHeading: 'Reconocimientos y Premios',
    projectsHeading: 'Proyectos Destacados',
    scopeLabel: 'Alcance:',
    impactLabel: 'Impacto:',
    challengeLabel: 'Reto',
    architectureLabel: 'Arquitectura',
    impactDtLabel: 'Impacto',
    footer: '★ FIN DE CARRETE ★ FIN ★',
  },
};

// ========================================================================
// 1. Helpers
// ========================================================================
export const resolveCvEmail = (profile) =>
  process.env.CV_CONTACT_EMAIL?.trim() ||
  process.env.CV_EMAIL?.trim() ||
  profile?.contactInfo?.email?.trim() ||
  profile?.email?.trim() ||
  null;

const formatDisplayUrl = (url = '') =>
  String(url)
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/^www\./i, '')
    .replace(/\/+$/, '');
const fmtDate = (iso, isCurrent, locale = 'en') => {
  const copy = CV_COPY[locale] ?? CV_COPY.en;
  if (isCurrent) return copy.present;
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString(copy.intlLocale, { month: 'short', year: 'numeric' });
};

const escapeHtml = (s = '') =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

// ========================================================================
// 2. Construir HTML con estética Art-Decó
// ========================================================================
export function buildCvHtml(profile, locale = 'en') {
  const copy = CV_COPY[locale] ?? CV_COPY.en;
  const experienceHtml = (profile.experience || [])
    .map((exp) => {
      const summary = exp.summary?.trim() || getFirstParagraph(exp.description);
      const achievements = Array.isArray(exp.highlights)
        ? exp.highlights.filter((item) => typeof item === 'string' && item.trim().length > 0)
        : getAchievements(exp.description);
      const scope = exp.scope?.trim() || '';
      const impact = exp.impact?.trim() || '';
      const prioritizedSkills = sortSkillsByPriority(exp.skills || []).slice(0, 8);
      return `
      <article class="exp">
        <header class="exp-header">
          <h3>${escapeHtml(exp.title)}</h3>
          <span class="exp-company">${escapeHtml(exp.company)}</span>
          <time>${fmtDate(exp.startDate, false, locale)} — ${fmtDate(exp.endDate, exp.isCurrent, locale)}</time>
        </header>
        ${summary ? `<p class="exp-desc">${escapeHtml(summary)}</p>` : ''}
        ${
          achievements.length
            ? `<ul class="exp-achievements">${achievements
                .map((a) => `<li>${escapeHtml(a)}</li>`)
                .join('')}</ul>`
            : ''
        }
        ${
          scope || impact
            ? `<div class="exp-notes">
                ${scope ? `<p class="exp-note"><strong>${copy.scopeLabel}</strong> ${escapeHtml(scope)}</p>` : ''}
                ${impact ? `<p class="exp-note"><strong>${copy.impactLabel}</strong> ${escapeHtml(impact)}</p>` : ''}
              </div>`
            : ''
        }
        <div class="exp-skills">${prioritizedSkills
          .map((s) => `<span>${escapeHtml(s)}</span>`)
          .join('')}</div>
      </article>`;
    })
    .join('');

  const educationHtml = (profile.education || [])
    .map(
      (ed) => `
      <article class="edu">
        <h3>${escapeHtml(ed.degree || ed.fieldOfStudy || '')}</h3>
        <span class="edu-school">${escapeHtml(ed.school || '')}</span>
        <time>${fmtDate(ed.startDate, false, locale)} — ${fmtDate(ed.endDate, false, locale)}</time>
      </article>`
    )
    .join('');

  const allCerts = profile.certifications || [];
  const hasFeaturedCerts = allCerts.some((c) => c?.featured === true);
  const selectedCerts = hasFeaturedCerts
    ? allCerts.filter((c) => c?.featured === true)
    : allCerts.slice(0, 8);

  const certsHtml = selectedCerts
    .map(
      (c) => `
      <li>
        <strong>${escapeHtml(c.name)}</strong>
        <span>${escapeHtml(c.issuingOrganization)} · ${fmtDate(c.issueDate, false, locale)}</span>
      </li>`
    )
    .join('');

  const cvEmail = resolveCvEmail(profile);
  const githubDisplay = profile.contactInfo?.github
    ? formatDisplayUrl(profile.contactInfo.github)
    : '';
  const languagesHtml = (profile.languages || [])
    .filter((l) => l?.language?.trim())
    .map(
      (l) => `
        <li>
          <strong>${escapeHtml(l.language)}</strong>
          ${l.proficiency ? `<span>${escapeHtml(l.proficiency)}</span>` : ''}
        </li>`
    )
    .join('');

  const honorsHtml = (profile.honors || [])
    .filter((h) => h?.title?.trim())
    .map((h) => {
      const desc = h.description ? h.description.trim() : '';
      return `
        <li>
          <strong>${escapeHtml(h.title)}</strong>
          ${desc ? `<p>${escapeHtml(desc)}</p>` : ''}
        </li>`;
    })
    .join('');

  const featuredProjectsHtml = (profile.projects || [])
    .filter((p) => p?.featured !== false && p?.name?.trim())
    .map((p) => {
      const narrative = p.narrative;
      const hasNarrative =
        narrative &&
        (narrative.challenge?.trim() || narrative.architecture?.trim() || narrative.impact?.trim());
      const narrativeHtml = hasNarrative
        ? `<dl class="project-narrative">
            ${
              narrative.challenge?.trim()
                ? `<div class="project-narrative-item"><dt>${copy.challengeLabel}</dt><dd>${escapeHtml(narrative.challenge)}</dd></div>`
                : ''
            }
            ${
              narrative.architecture?.trim()
                ? `<div class="project-narrative-item"><dt>${copy.architectureLabel}</dt><dd>${escapeHtml(narrative.architecture)}</dd></div>`
                : ''
            }
            ${
              narrative.impact?.trim()
                ? `<div class="project-narrative-item"><dt>${copy.impactDtLabel}</dt><dd>${escapeHtml(narrative.impact)}</dd></div>`
                : ''
            }
          </dl>`
        : '';

      return `
        <li class="project-item">
          <strong>${escapeHtml(p.name)}</strong>
          ${p.description ? `<p class="project-desc">${escapeHtml(p.description)}</p>` : ''}
          ${narrativeHtml}
          ${p.technologies?.length ? `<span class="project-tech">${escapeHtml(p.technologies.slice(0, 5).join(' · '))}</span>` : ''}
        </li>`;
    })
    .join('');

  return /* html */ `
<!doctype html>
<html lang="${copy.lang}">
  <head>
    <meta charset="utf-8">
    <title>${escapeHtml(profile.fullName)} — CV</title>
    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cinzel:wght@400;600;900&family=Libre+Baskerville:ital,wght@0,400;0,700;1,400&family=Playfair+Display:ital,wght@0,400;0,700;0,900;1,400&display=swap">
    <style>
      :root {
        --cream: #f5e6d3;
        --cream-light: #fff8f0;
        --gold: #9a7b2d;
        --gold-light: #c9a962;
        --bronze: #6b5a3e;
        --black: #0d0d0d;
        --black-soft: #2a2a2a;
      }
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body {
        background: var(--cream-light);
        color: var(--black);
        font-family: 'Libre Baskerville', Georgia, serif;
        font-size: 10.5pt;
        line-height: 1.55;
      }
      body { padding: 20mm 18mm; }
      h1, h2, h3, .display { font-family: 'Cinzel', serif; }

      /* Header "film title" */
      .header {
        text-align: center;
        border-top: 3px double var(--gold);
        border-bottom: 3px double var(--gold);
        padding: 14pt 0;
        margin-bottom: 18pt;
      }
      .header .year {
        font-family: 'Cinzel', serif;
        font-size: 9pt;
        letter-spacing: 0.3em;
        color: var(--gold);
        border: 1px solid var(--gold);
        display: inline-block;
        padding: 2pt 10pt;
        margin-bottom: 6pt;
      }
      .header h1 {
        font-size: 28pt;
        letter-spacing: 0.15em;
        font-weight: 900;
        color: var(--black);
      }
      .header .accent { color: var(--gold); }
      .header .headline {
        font-family: 'Playfair Display', serif;
        font-style: italic;
        font-size: 12pt;
        color: var(--black-soft);
        margin-top: 6pt;
      }
      .header .value-proposition {
        font-size: 9.5pt;
        color: var(--black-soft);
        max-width: 155mm;
        margin: 5pt auto 0;
      }
      .header .contact {
        font-family: 'Cinzel', serif;
        font-size: 8.5pt;
        letter-spacing: 0.12em;
        color: var(--bronze);
        margin-top: 8pt;
      }
      .header .contact span + span::before { content: ' · '; color: var(--gold); }

      /* Section titles */
      h2 {
        font-size: 13pt;
        letter-spacing: 0.2em;
        color: var(--gold);
        text-align: center;
        margin: 18pt 0 10pt;
        position: relative;
      }
      h2::before, h2::after {
        content: '';
        display: inline-block;
        width: 40pt;
        height: 1px;
        background: var(--gold);
        vertical-align: middle;
        margin: 0 8pt;
      }

      /* Summary */
      .summary {
        font-style: italic;
        text-align: center;
        color: var(--black-soft);
        max-width: 160mm;
        margin: 0 auto 6pt;
      }

      /* Experience */
      .exp { margin-bottom: 14pt; page-break-inside: avoid; }
      .exp-header {
        border-bottom: 1px dashed var(--gold);
        padding-bottom: 4pt;
        margin-bottom: 5pt;
      }
      .exp-header h3 {
        font-size: 12pt;
        font-weight: 600;
        letter-spacing: 0.08em;
      }
      .exp-company {
        display: inline-block;
        font-family: 'Cinzel', serif;
        font-size: 9pt;
        letter-spacing: 0.12em;
        color: var(--gold);
      }
      .exp-header time {
        float: right;
        font-family: 'Cinzel', serif;
        font-size: 8.5pt;
        color: var(--bronze);
      }
      .exp-desc { margin-bottom: 4pt; }
      .exp-achievements { padding-left: 14pt; margin-bottom: 4pt; }
      .exp-achievements li { margin-bottom: 2pt; font-size: 9.8pt; }
      .exp-achievements li::marker { color: var(--gold); content: '▸ '; }
      .exp-notes {
        border-left: 2px solid var(--gold);
        padding-left: 7pt;
        margin: 3pt 0 5pt;
      }
      .exp-note {
        font-size: 9.2pt;
        line-height: 1.4;
        color: var(--black-soft);
        margin-bottom: 1.5pt;
      }
      .exp-note strong {
        font-family: 'Cinzel', serif;
        font-size: 8pt;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--gold);
      }
      .exp-skills { margin-top: 3pt; }
      .exp-skills span {
        display: inline-block;
        font-family: 'Cinzel', serif;
        font-size: 7.5pt;
        letter-spacing: 0.08em;
        border: 1px solid var(--bronze);
        color: var(--black-soft);
        padding: 1pt 5pt;
        margin: 1pt 2pt 1pt 0;
      }

      /* Education */
      .edu { margin-bottom: 8pt; }
      .edu h3 { font-size: 11pt; }
      .edu-school { color: var(--gold); font-family: 'Cinzel', serif; font-size: 9pt; letter-spacing: 0.1em; }
      .edu time { float: right; font-family: 'Cinzel', serif; font-size: 8.5pt; color: var(--bronze); }

      /* Certifications */
      .certs { list-style: none; }
      .certs li { margin-bottom: 4pt; font-size: 9.5pt; }
      .certs strong { display: block; }
      .certs span { color: var(--bronze); font-family: 'Cinzel', serif; font-size: 8.5pt; letter-spacing: 0.1em; }

      /* Honors */
      .honors { list-style: none; }
      .honors li { margin-bottom: 4pt; font-size: 9.5pt; }
      .honors strong { display: block; }
      .honors p { color: var(--bronze); font-size: 9pt; margin-top: 1pt; }

      /* Languages */
      .languages {
        list-style: none;
        display: flex;
        flex-wrap: wrap;
        gap: 6pt 16pt;
      }
      .languages li { font-size: 9.5pt; }
      .languages strong { margin-right: 4pt; }
      .languages span { color: var(--bronze); font-family: 'Cinzel', serif; font-size: 8.2pt; letter-spacing: 0.08em; }

      /* Selected Productions */
      .projects { list-style: none; }
      .project-item { margin-bottom: 8pt; page-break-inside: avoid; }
      .project-item strong { display: block; font-family: 'Cinzel', serif; font-size: 10.5pt; letter-spacing: 0.06em; }
      .project-desc { font-size: 9.5pt; margin-top: 2pt; color: var(--black-soft); }
      .project-narrative { margin: 4pt 0 3pt 6pt; border-left: 1.5pt solid var(--gold-light); padding-left: 8pt; }
      .project-narrative-item { margin-bottom: 2.5pt; font-size: 9pt; }
      .project-narrative-item dt {
        display: inline;
        font-family: 'Cinzel', serif;
        font-size: 8pt;
        font-weight: 600;
        letter-spacing: 0.08em;
        color: var(--gold);
      }
      .project-narrative-item dt::after { content: ': '; }
      .project-narrative-item dd { display: inline; color: var(--black-soft); }
      .project-tech { display: block; margin-top: 2pt; color: var(--bronze); font-family: 'Cinzel', serif; font-size: 8pt; letter-spacing: 0.1em; }

      /* Footer */
      .footer {
        margin-top: 14pt;
        padding-top: 10pt;
        border-top: 3px double var(--gold);
        text-align: center;
        font-family: 'Cinzel', serif;
        font-size: 8pt;
        letter-spacing: 0.3em;
        color: var(--gold);
      }
    </style>
  </head>
  <body>
    <header class="header">
      <div class="year">MCMXCII · ${copy.careerStart} ${new Date(profile.experience?.[profile.experience.length - 1]?.startDate || Date.now()).getFullYear()}</div>
      <h1>
        <span>${escapeHtml(profile.firstName?.toUpperCase() || '')}</span>
        <span class="accent">${escapeHtml(profile.lastName?.toUpperCase() || '')}</span>
      </h1>
      <div class="headline">${escapeHtml(profile.headline || '')}</div>
      ${profile.valueProposition?.trim() ? `<p class="value-proposition">${escapeHtml(profile.valueProposition.trim())}</p>` : ''}
      <div class="contact">
        ${cvEmail ? `<span>${escapeHtml(cvEmail)}</span>` : ''}
        ${profile.location?.city ? `<span>${escapeHtml(profile.location.city)}, ${escapeHtml(profile.location.country || '')}</span>` : ''}
        ${profile.linkedInUrl ? `<span>linkedin.com/in/${escapeHtml(profile.vanityName || '')}</span>` : ''}
        ${githubDisplay ? `<span>${escapeHtml(githubDisplay)}</span>` : ''}
      </div>
    </header>

    ${profile.summary ? `<p class="summary">&ldquo; ${escapeHtml(profile.summary)} &rdquo;</p>` : ''}

    <h2>${copy.experienceHeading}</h2>
    ${experienceHtml}

    ${educationHtml ? `<h2>${copy.educationHeading}</h2>${educationHtml}` : ''}

    ${languagesHtml ? `<h2>${copy.languagesHeading}</h2><ul class="languages">${languagesHtml}</ul>` : ''}

    ${certsHtml ? `<h2>${copy.credentialsHeading}</h2><ul class="certs">${certsHtml}</ul>` : ''}

    ${honorsHtml ? `<h2>${copy.honorsHeading}</h2><ul class="honors">${honorsHtml}</ul>` : ''}

    ${featuredProjectsHtml ? `<h2>${copy.projectsHeading}</h2><ul class="projects">${featuredProjectsHtml}</ul>` : ''}

    <footer class="footer">${copy.footer}</footer>
  </body>
</html>`;
}

export function computeCvContentHash(html) {
  return createHash('sha256').update(html, 'utf8').digest('hex');
}

export function buildCvManifest(profile, html, esHtml = null) {
  const featuredProjects = (profile.projects || [])
    .filter((project) => project.featured !== false)
    .map((project) => project.name);

  const manifest = {
    output: 'public/cv-gaspar-rodriguez.pdf',
    contentHash: computeCvContentHash(html),
    featuredProjects,
  };

  if (esHtml) {
    manifest.outputEs = 'public/cv-gaspar-rodriguez-es.pdf';
    manifest.contentHashEs = computeCvContentHash(esHtml);
  }

  return manifest;
}

function validatePdfFile(pdfPath, errors) {
  if (!existsSync(pdfPath)) {
    errors.push(`Missing generated CV PDF at ${pdfPath}`);
    return;
  }
  const pdfBuffer = readFileSync(pdfPath);
  if (pdfBuffer.length === 0 || !pdfBuffer.subarray(0, 5).equals(Buffer.from('%PDF-'))) {
    errors.push(`Invalid or empty PDF file at ${pdfPath}`);
  }
}

export function verifyCvFreshness({
  syncedProfilePath = SYNCED_PROFILE_PATH,
  editorialProfilePath = EDITORIAL_PROFILE_PATH,
  editorialEsProfilePath = EDITORIAL_ES_PROFILE_PATH,
  outputPath = OUTPUT_PATH,
  outputEsPath,
  manifestPath = MANIFEST_PATH,
} = {}) {
  const errors = [];
  const checkEs = outputEsPath !== undefined || outputPath === OUTPUT_PATH;
  const resolvedEsOutputPath = outputEsPath ?? OUTPUT_ES_PATH;

  validatePdfFile(outputPath, errors);
  if (checkEs) {
    validatePdfFile(resolvedEsOutputPath, errors);
  }

  const syncedProfile = JSON.parse(readFileSync(syncedProfilePath, 'utf-8'));
  const editorialProfile = JSON.parse(readFileSync(editorialProfilePath, 'utf-8'));
  const profile = mergeProfileData(syncedProfile, editorialProfile);
  const expectedHtml = buildCvHtml(profile, 'en');

  let expectedEsHtml = null;
  if (checkEs) {
    const editorialEsProfile = JSON.parse(readFileSync(editorialEsProfilePath, 'utf-8'));
    const profileEs = mergeProfileData(syncedProfile, editorialEsProfile);
    expectedEsHtml = buildCvHtml(profileEs, 'es');
  }

  const expectedManifest = buildCvManifest(profile, expectedHtml, expectedEsHtml);

  if (!existsSync(manifestPath)) {
    errors.push(`Missing CV freshness manifest at ${manifestPath}`);
  } else {
    try {
      const actualManifest = JSON.parse(readFileSync(manifestPath, 'utf-8'));
      if (actualManifest.contentHash !== expectedManifest.contentHash) {
        errors.push(
          `CV PDF content hash mismatch (expected ${expectedManifest.contentHash.slice(0, 12)}, got ${String(actualManifest.contentHash || 'none').slice(0, 12)})`
        );
      }
      if (checkEs && actualManifest.contentHashEs !== expectedManifest.contentHashEs) {
        errors.push(
          `CV PDF (ES) content hash mismatch (expected ${expectedManifest.contentHashEs.slice(0, 12)}, got ${String(actualManifest.contentHashEs || 'none').slice(0, 12)})`
        );
      }
    } catch (error) {
      errors.push(`Failed to parse CV manifest at ${manifestPath}: ${error.message}`);
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    expectedManifest,
  };
}

// ========================================================================
// 3. Renderizar con Chromium headless y exportar PDF (solo ejecución CLI)
// ========================================================================
async function generateCvPdf() {
  const syncedProfile = JSON.parse(readFileSync(SYNCED_PROFILE_PATH, 'utf-8'));
  const editorialProfile = JSON.parse(readFileSync(EDITORIAL_PROFILE_PATH, 'utf-8'));
  const editorialEsProfile = JSON.parse(readFileSync(EDITORIAL_ES_PROFILE_PATH, 'utf-8'));

  const profileEn = mergeProfileData(syncedProfile, editorialProfile);
  const profileEs = mergeProfileData(syncedProfile, editorialEsProfile);

  const htmlEn = buildCvHtml(profileEn, 'en');
  const htmlEs = buildCvHtml(profileEs, 'es');
  const manifest = buildCvManifest(profileEn, htmlEn, htmlEs);

  console.log('[cv-pdf] Launching Chromium…');
  const executablePath = process.env.CHROME_PATH || undefined;
  const args = executablePath ? ['--no-sandbox'] : [];
  const browser = await chromium.launch({ executablePath, args });

  try {
    const page = await browser.newPage();

    await page.setContent(htmlEn, { waitUntil: 'networkidle' });
    await page.emulateMedia({ media: 'print' });
    console.log(`[cv-pdf] Writing ${OUTPUT_PATH}`);
    await page.pdf({
      path: OUTPUT_PATH,
      format: 'A4',
      printBackground: true,
      margin: { top: '0mm', bottom: '0mm', left: '0mm', right: '0mm' },
    });

    await page.setContent(htmlEs, { waitUntil: 'networkidle' });
    await page.emulateMedia({ media: 'print' });
    console.log(`[cv-pdf] Writing ${OUTPUT_ES_PATH}`);
    await page.pdf({
      path: OUTPUT_ES_PATH,
      format: 'A4',
      printBackground: true,
      margin: { top: '0mm', bottom: '0mm', left: '0mm', right: '0mm' },
    });
  } finally {
    await browser.close();
  }

  writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf-8');
  console.log(`[cv-pdf] Freshness manifest: ${MANIFEST_PATH}`);

  // Snapshot HTML para debug (fuera de public/)
  const DEBUG_PATH = join(ROOT, 'scripts/.cv-debug.html');
  writeFileSync(DEBUG_PATH, htmlEn, 'utf-8');
  console.log(`[cv-pdf] Debug HTML: ${DEBUG_PATH}`);
  console.log('[cv-pdf] Done.');
}

const isMainModule = Boolean(process.argv[1]) && resolve(process.argv[1]) === resolve(__filename);

if (isMainModule) {
  if (process.argv.includes('--check')) {
    const result = verifyCvFreshness();
    if (!result.ok) {
      console.error('[cv-pdf] CV PDF is out of sync with profile data:');
      for (const err of result.errors) {
        console.error(`  - ${err}`);
      }
      console.error(
        '[cv-pdf] Run `pnpm run cv` to regenerate public/cv-gaspar-rodriguez.pdf and public/cv-gaspar-rodriguez-es.pdf.'
      );
      process.exit(1);
    }
    console.log(
      '[cv-pdf] Freshness check passed: public/cv-gaspar-rodriguez.pdf and public/cv-gaspar-rodriguez-es.pdf are in sync with profile data.'
    );
  } else {
    await generateCvPdf();
  }
}
