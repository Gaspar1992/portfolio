#!/usr/bin/env node
/**
 * Genera los CV en PDF (EN y ES) a partir de profile.synced.json + profile.editorial(.es).json.
 * Usa Playwright (Chromium headless) para renderizar HTML y exportar A4 en 2 páginas.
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
import { inflateSync } from 'node:zlib';
import {
  formatSkillDisplayLabel,
  getAchievements,
  getFirstParagraph,
  isFeaturedProject,
  sortSkillsByPriority,
} from '../src/app/core/utils/profile-curation.mjs';
/**
 * Genera el CV en PDF a partir de profile.synced.json + profile.editorial.json.
 * Usa Playwright (Chromium headless) para renderizar HTML y exportar A4 en 2 páginas.
 * Output: public/cv-gaspar-rodriguez.pdf
 *
 * Uso:
 *   pnpm run cv
 *   pnpm run check:cv
 *   CV_CONTACT_EMAIL=you@example.com pnpm run cv
 */
import { formatUtcMonthYear } from '../src/app/core/utils/profile-formatting.mjs';
import { mergeProfileData } from '../src/app/core/utils/profile-merge.mjs';
import { resolveProjectUrl } from '../src/app/core/utils/project-deep-link.mjs';
import { isSafeHttpUrl } from '../src/app/core/utils/url-validation.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = resolve(__dirname, '..');
const SYNCED_PROFILE_PATH = join(ROOT, 'src/assets/data/profile.synced.json');
const EDITORIAL_PROFILE_PATH = join(ROOT, 'src/assets/data/profile.editorial.json');
const EDITORIAL_ES_PROFILE_PATH = join(ROOT, 'src/assets/data/profile.editorial.es.json');
const INDEX_HTML_PATH = join(ROOT, 'src/index.html');
const OUTPUT_PATH = join(ROOT, 'public/cv-gaspar-rodriguez.pdf');
const OUTPUT_ES_PATH = join(ROOT, 'public/cv-gaspar-rodriguez-es.pdf');
const MANIFEST_PATH = join(ROOT, 'public/cv-manifest.json');
const FALLBACK_PORTFOLIO_URL = 'https://gaspar1992.github.io/portfolio/';
const MAX_CV_PAGES = 2;
const RECENT_ROLES_COUNT = 3;
const FALLBACK_CERTS_LIMIT = 4;
const MIN_SUBSTANTIVE_PAGE_TEXT_OPS = 30;

const CV_COPY = {
  en: {
    lang: 'en',
    intlLocale: 'en-US',
    present: 'Present',
    careerStart: 'Career start:',
    coreStackLabel: 'Core Stack',
    experienceHeading: 'Professional Credits',
    earlierCareerHeading: 'Earlier Career',
    educationHeading: 'Education',
    languagesHeading: 'Languages',
    credentialsHeading: 'Credentials',
    honorsHeading: 'Honors &amp; Awards',
    projectsHeading: 'Selected Productions',
    pageTwoFolio: 'CURRICULUM VITAE · REEL II / II',
    pageOneAriaLabel: 'Curriculum Vitae — Page 1',
    pageTwoAriaLabel: 'Curriculum Vitae — Page 2',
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
    coreStackLabel: 'Stack Principal',
    experienceHeading: 'Experiencia Profesional',
    earlierCareerHeading: 'Trayectoria Anterior',
    educationHeading: 'Formación',
    languagesHeading: 'Idiomas',
    credentialsHeading: 'Certificaciones',
    honorsHeading: 'Reconocimientos y Premios',
    projectsHeading: 'Proyectos Destacados',
    pageTwoFolio: 'CURRICULUM VITAE · CARRETE II / II',
    pageOneAriaLabel: 'Curriculum Vitae — Página 1',
    pageTwoAriaLabel: 'Curriculum Vitae — Página 2',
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

export const readCanonicalPortfolioUrl = (indexHtmlPath = INDEX_HTML_PATH) => {
  try {
    if (existsSync(indexHtmlPath)) {
      const html = readFileSync(indexHtmlPath, 'utf-8');
      const match = html.match(/<link\s+rel=["']canonical["']\s+href=["']([^"']+)["']/i);
      if (match && isSafeHttpUrl(match[1])) {
        return match[1].trim();
      }
    }
  } catch {
    // Fall back to default canonical URL
  }
  return FALLBACK_PORTFOLIO_URL;
};

const localizePortfolioUrl = (baseUrl, locale = 'en') => {
  if (locale !== 'es') {
    return baseUrl;
  }
  try {
    const parsed = new URL(baseUrl);
    parsed.searchParams.set('lang', 'es');
    return parsed.toString();
  } catch {
    return baseUrl.includes('?') ? `${baseUrl}&lang=es` : `${baseUrl}?lang=es`;
  }
};

export const resolvePortfolioUrl = (
  profile,
  indexHtmlPathOrLocale = INDEX_HTML_PATH,
  locale = 'en'
) => {
  let indexHtmlPath = INDEX_HTML_PATH;
  let resolvedLocale = locale;
  if (indexHtmlPathOrLocale === 'en' || indexHtmlPathOrLocale === 'es') {
    resolvedLocale = indexHtmlPathOrLocale;
  } else if (typeof indexHtmlPathOrLocale === 'string') {
    indexHtmlPath = indexHtmlPathOrLocale;
  }

  const website = profile?.contactInfo?.website?.trim();
  const baseUrl = isSafeHttpUrl(website) ? website : readCanonicalPortfolioUrl(indexHtmlPath);
  return localizePortfolioUrl(baseUrl, resolvedLocale);
};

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
  if (locale === 'en') {
    return formatUtcMonthYear(iso, isCurrent);
  }
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString(copy.intlLocale, {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
};

const escapeHtml = (s = '') =>
  String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

const formatEducationHeading = (ed) => {
  const degree = ed?.degree?.trim() || '';
  const fieldOfStudy = ed?.fieldOfStudy?.trim() || '';
  if (degree && fieldOfStudy) {
    return `${degree} — ${fieldOfStudy}`;
  }
  return degree || fieldOfStudy || '';
};

const renderExperienceArticle = (exp, { compact = false, locale = 'en' } = {}) => {
  const copy = CV_COPY[locale] ?? CV_COPY.en;
  const summary = exp.summary?.trim() || getFirstParagraph(exp.description);
  const achievements = Array.isArray(exp.highlights)
    ? exp.highlights.filter((item) => typeof item === 'string' && item.trim().length > 0)
    : getAchievements(exp.description);
  const scope = exp.scope?.trim() || '';
  const impact = exp.impact?.trim() || '';
  const maxSkills = compact ? 6 : 7;
  const prioritizedSkills = sortSkillsByPriority(exp.skills || []).slice(0, maxSkills);

  return `
      <article class="exp${compact ? ' exp--compact' : ''}">
        <header class="exp-header">
          <div class="exp-title-group">
            <h3>${escapeHtml(exp.title)}</h3>
            <span class="exp-company">${escapeHtml(exp.company)}</span>
          </div>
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
          !compact && (scope || impact)
            ? `<div class="exp-notes">
                ${scope ? `<p class="exp-note"><strong>${copy.scopeLabel}</strong> ${escapeHtml(scope)}</p>` : ''}
                ${impact ? `<p class="exp-note"><strong>${copy.impactLabel}</strong> ${escapeHtml(impact)}</p>` : ''}
              </div>`
            : compact && impact
              ? `<div class="exp-notes exp-notes--compact">
                  <p class="exp-note"><strong>${copy.impactLabel}</strong> ${escapeHtml(impact)}</p>
                </div>`
              : ''
        }
        ${
          prioritizedSkills.length
            ? `<div class="exp-skills">${prioritizedSkills
                .map((s) => `<span>${escapeHtml(formatSkillDisplayLabel(s, locale))}</span>`)
                .join('')}</div>`
            : ''
        }
      </article>`;
};

// ========================================================================
// 2. Construir HTML con estética Art-Decó ejecutiva en 2 páginas A4
// ========================================================================
export function buildCvHtml(profile, locale = 'en') {
  const copy = CV_COPY[locale] ?? CV_COPY.en;
  const experiences = profile.experience || [];
  const recentExperience = experiences.slice(0, RECENT_ROLES_COUNT);
  const earlierExperience = experiences.slice(RECENT_ROLES_COUNT);

  const recentExperienceHtml = recentExperience
    .map((exp) => renderExperienceArticle(exp, { compact: false, locale }))
    .join('');

  const earlierExperienceHtml = earlierExperience
    .map((exp) => renderExperienceArticle(exp, { compact: true, locale }))
    .join('');

  const featuredSkills = Array.isArray(profile.featuredSkills)
    ? profile.featuredSkills
        .filter((skill) => typeof skill === 'string' && skill.trim().length > 0)
        .map((skill) => skill.trim())
    : [];

  const featuredSkillsHtml = featuredSkills.length
    ? `<section class="featured-skills" aria-label="${copy.coreStackLabel}">
        <span class="featured-skills-label">${copy.coreStackLabel}</span>
        <ul class="featured-skills-list">
          ${featuredSkills
            .map((skill) => `<li>${escapeHtml(formatSkillDisplayLabel(skill, locale))}</li>`)
            .join('')}
        </ul>
      </section>`
    : '';

  const educationHtml = (profile.education || [])
    .map((ed) => {
      const heading = formatEducationHeading(ed);
      const activities = ed?.activities?.trim() || '';
      return `
      <article class="edu">
        <div class="edu-header">
          <div>
            <h3>${escapeHtml(heading)}</h3>
            <span class="edu-school">${escapeHtml(ed.school || '')}</span>
          </div>
          <time>${fmtDate(ed.startDate, false, locale)} — ${fmtDate(ed.endDate, false, locale)}</time>
        </div>
        ${activities ? `<p class="edu-activities">${escapeHtml(activities)}</p>` : ''}
      </article>`;
    })
    .join('');

  const allCerts = profile.certifications || [];
  const hasFeaturedCerts = allCerts.some((c) => c?.featured === true);
  const selectedCerts = hasFeaturedCerts
    ? allCerts.filter((c) => c?.featured === true)
    : allCerts.slice(0, FALLBACK_CERTS_LIMIT);

  const certsHtml = selectedCerts
    .map((c) => {
      const certTitle = isSafeHttpUrl(c.credentialUrl)
        ? `<a href="${escapeHtml(c.credentialUrl.trim())}">${escapeHtml(c.name)}</a>`
        : escapeHtml(c.name);
      return `
      <li>
        <strong>${certTitle}</strong>
        <span>${escapeHtml(c.issuingOrganization)} · ${fmtDate(c.issueDate, false, locale)}</span>
      </li>`;
    })
    .join('');

  const cvEmail = resolveCvEmail(profile);
  const linkedInUrl = isSafeHttpUrl(profile.linkedInUrl) ? profile.linkedInUrl.trim() : null;
  const linkedInDisplay = profile.vanityName?.trim()
    ? `linkedin.com/in/${profile.vanityName.trim()}`
    : linkedInUrl
      ? formatDisplayUrl(linkedInUrl)
      : '';
  const githubUrl = isSafeHttpUrl(profile.contactInfo?.github)
    ? profile.contactInfo.github.trim()
    : null;
  const githubDisplay = githubUrl ? formatDisplayUrl(githubUrl) : '';
  const portfolioUrl = resolvePortfolioUrl(profile, INDEX_HTML_PATH, locale);
  const portfolioDisplay = formatDisplayUrl(portfolioUrl);

  const contactItems = [];
  if (cvEmail) {
    contactItems.push(
      `<a class="contact-link" href="mailto:${escapeHtml(cvEmail)}">${escapeHtml(cvEmail)}</a>`
    );
  }
  if (profile.location?.city) {
    const locationText = profile.location.country
      ? `${profile.location.city}, ${profile.location.country}`
      : profile.location.city;
    contactItems.push(`<span class="contact-item">${escapeHtml(locationText)}</span>`);
  }
  if (linkedInUrl) {
    contactItems.push(
      `<a class="contact-link" href="${escapeHtml(linkedInUrl)}">${escapeHtml(linkedInDisplay)}</a>`
    );
  }
  if (githubUrl) {
    contactItems.push(
      `<a class="contact-link" href="${escapeHtml(githubUrl)}">${escapeHtml(githubDisplay)}</a>`
    );
  }
  if (portfolioUrl) {
    contactItems.push(
      `<a class="contact-link" href="${escapeHtml(portfolioUrl)}">${escapeHtml(portfolioDisplay)}</a>`
    );
  }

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
    .filter((p) => isFeaturedProject(p) && p?.name?.trim())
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

      const projectUrl = resolveProjectUrl(p, portfolioUrl, locale);
      const projectTitleHtml = projectUrl
        ? `<a class="project-link" href="${escapeHtml(projectUrl)}">${escapeHtml(p.name)}</a>`
        : escapeHtml(p.name);
      const projectUrlBadge = projectUrl
        ? `<a class="project-url" href="${escapeHtml(projectUrl)}">${escapeHtml(formatDisplayUrl(projectUrl))}</a>`
        : '';

      return `
        <li class="project-item">
          <div class="project-head">
            <strong>${projectTitleHtml}</strong>
            ${projectUrlBadge}
          </div>
          ${p.description ? `<p class="project-desc">${escapeHtml(p.description)}</p>` : ''}
          ${narrativeHtml}
          ${
            p.technologies?.length
              ? `<span class="project-tech">${escapeHtml(
                  p.technologies
                    .slice(0, 5)
                    .map((tech) => formatSkillDisplayLabel(tech, locale))
                    .join(' · ')
                )}</span>`
              : ''
          }
        </li>`;
    })
    .join('');

  const hasPageTwoContent = Boolean(
    earlierExperienceHtml || educationHtml || certsHtml || languagesHtml || honorsHtml
  );

  const careerStartYear = new Date(
    experiences[experiences.length - 1]?.startDate || Date.now()
  ).getFullYear();

  const footerHtml = `<footer class="footer">${copy.footer}</footer>`;

  const pageTwoHtml = hasPageTwoContent
    ? `
    <section class="cv-page cv-page--two" aria-label="${copy.pageTwoAriaLabel}">
      <div class="page-folio">
        <span>${escapeHtml((profile.fullName || '').toUpperCase())}</span>
        <span>${copy.pageTwoFolio}</span>
      </div>

      <div class="page-two-content">
        ${earlierExperienceHtml ? `<h2>${copy.earlierCareerHeading}</h2>${earlierExperienceHtml}` : ''}

        ${educationHtml ? `<h2>${copy.educationHeading}</h2>${educationHtml}` : ''}

        ${certsHtml ? `<h2>${copy.credentialsHeading}</h2><ul class="certs">${certsHtml}</ul>` : ''}

        ${languagesHtml ? `<h2>${copy.languagesHeading}</h2><ul class="languages">${languagesHtml}</ul>` : ''}

        ${honorsHtml ? `<h2>${copy.honorsHeading}</h2><ul class="honors">${honorsHtml}</ul>` : ''}
      </div>

      ${footerHtml}
    </section>`
    : '';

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
        --cream-card: #fcf2e6;
        --gold: #9a7b2d;
        --gold-light: #c9a962;
        --bronze: #6b5a3e;
        --black: #0d0d0d;
        --black-soft: #2a2a2a;
      }
      @page {
        size: A4;
        margin: 0;
      }
      * { box-sizing: border-box; margin: 0; padding: 0; }
      html, body {
        background: var(--cream-light);
        color: var(--black);
        font-family: 'Libre Baskerville', Georgia, serif;
        font-size: 8.2pt;
        line-height: 1.38;
        -webkit-print-color-adjust: exact;
        print-color-adjust: exact;
      }
      h1, h2, h3, .display { font-family: 'Cinzel', serif; }
      a {
        color: inherit;
        text-decoration: none;
      }

      /* Strict A4 page framing */
      .cv-page {
        width: 210mm;
        min-height: 297mm;
        padding: 8.5mm 12mm 8mm;
        background: var(--cream-light);
        display: flex;
        flex-direction: column;
      }
      .cv-page--one.has-next-page {
        height: 297mm;
        break-after: page;
        page-break-after: always;
      }
      .cv-page--two {
        height: 297mm;
        padding: 10mm 13mm 9mm;
      }
      .page-two-content {
        flex: 1 1 auto;
      }

      /* Page 2 subtle running folio */
      .page-folio {
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-family: 'Cinzel', serif;
        font-size: 7.2pt;
        letter-spacing: 0.18em;
        color: var(--bronze);
        border-bottom: 1.5px double var(--gold);
        padding-bottom: 4pt;
        margin-bottom: 6pt;
      }

      /* Header "film title" */
      .header {
        text-align: center;
        border-top: 3px double var(--gold);
        border-bottom: 3px double var(--gold);
        padding: 6pt 0 5.5pt;
        margin-bottom: 5.5pt;
      }
      .header .year {
        font-family: 'Cinzel', serif;
        font-size: 7.2pt;
        letter-spacing: 0.26em;
        color: var(--gold);
        border: 1px solid var(--gold);
        display: inline-block;
        padding: 1pt 8pt;
        margin-bottom: 3.5pt;
      }
      .header h1 {
        font-size: 19.5pt;
        letter-spacing: 0.14em;
        font-weight: 900;
        color: var(--black);
        line-height: 1.1;
      }
      .header .accent { color: var(--gold); }
      .header .headline {
        font-family: 'Playfair Display', serif;
        font-style: italic;
        font-size: 10pt;
        color: var(--black-soft);
        margin-top: 2pt;
      }
      .header .value-proposition {
        font-size: 7.8pt;
        color: var(--black-soft);
        max-width: 170mm;
        margin: 2pt auto 0;
      }
      .header .contact {
        font-family: 'Cinzel', serif;
        font-size: 7.1pt;
        letter-spacing: 0.08em;
        color: var(--bronze);
        margin-top: 4.5pt;
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        align-items: center;
        gap: 2pt 0;
      }
      .header .contact > * + *::before {
        content: ' · ';
        color: var(--gold);
        margin: 0 3.5pt;
        text-decoration: none;
        display: inline-block;
      }
      .header .contact a.contact-link {
        color: var(--bronze);
        border-bottom: 0.5pt solid var(--gold-light);
        padding-bottom: 0.5pt;
      }

      /* Summary */
      .summary {
        font-style: italic;
        text-align: center;
        color: var(--black-soft);
        font-size: 7.6pt;
        line-height: 1.34;
        max-width: 184mm;
        margin: 0 auto 5pt;
      }

      /* Core Stack (featuredSkills) */
      .featured-skills {
        display: flex;
        align-items: center;
        justify-content: center;
        flex-wrap: wrap;
        gap: 3.5pt 5.5pt;
        padding: 4pt 8pt;
        margin-bottom: 5pt;
        background: var(--cream-card);
        border-top: 1px solid var(--gold-light);
        border-bottom: 1px solid var(--gold-light);
      }
      .featured-skills-label {
        font-family: 'Cinzel', serif;
        font-size: 7pt;
        font-weight: 600;
        letter-spacing: 0.16em;
        text-transform: uppercase;
        color: var(--gold);
        margin-right: 2pt;
      }
      .featured-skills-list {
        list-style: none;
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 3pt 4pt;
      }
      .featured-skills-list li {
        font-family: 'Cinzel', serif;
        font-size: 6.9pt;
        font-weight: 600;
        letter-spacing: 0.08em;
        color: var(--black);
        border: 0.8pt solid var(--gold);
        background: var(--cream-light);
        padding: 1pt 5pt;
      }

      /* Section titles */
      h2 {
        font-size: 9.8pt;
        letter-spacing: 0.2em;
        color: var(--gold);
        text-align: center;
        margin: 5.5pt 0 4.5pt;
        position: relative;
      }
      h2::before, h2::after {
        content: '';
        display: inline-block;
        width: 34pt;
        height: 1px;
        background: var(--gold);
        vertical-align: middle;
        margin: 0 7pt;
      }

      /* Selected Productions (3-column executive playbill grid) */
      .projects {
        list-style: none;
        display: grid;
        grid-template-columns: repeat(3, 1fr);
        gap: 5.5pt;
        margin-bottom: 4.5pt;
      }
      .project-item {
        background: var(--cream-card);
        border: 0.75pt solid var(--gold-light);
        border-top: 2pt solid var(--gold);
        padding: 4.5pt 5.5pt;
        display: flex;
        flex-direction: column;
        break-inside: avoid;
        page-break-inside: avoid;
      }
      .project-head {
        margin-bottom: 2pt;
      }
      .project-item strong {
        display: block;
        font-family: 'Cinzel', serif;
        font-size: 8.1pt;
        letter-spacing: 0.05em;
        color: var(--black);
        line-height: 1.18;
      }
      .project-link {
        color: var(--black);
        border-bottom: 0.6pt solid var(--gold);
      }
      .project-url {
        display: block;
        font-family: 'Cinzel', serif;
        font-size: 6pt;
        letter-spacing: 0.04em;
        color: var(--gold);
        margin-top: 1pt;
        word-break: break-all;
      }
      .project-desc {
        font-size: 6.7pt;
        line-height: 1.24;
        color: var(--black-soft);
        margin-bottom: 2.5pt;
      }
      .project-narrative {
        margin: 0 0 3pt;
        border-left: 1.2pt solid var(--gold-light);
        padding-left: 4pt;
        flex: 1 1 auto;
      }
      .project-narrative-item {
        margin-bottom: 1.6pt;
        font-size: 6.45pt;
        line-height: 1.22;
      }
      .project-narrative-item:last-child { margin-bottom: 0; }
      .project-narrative-item dt {
        display: inline;
        font-family: 'Cinzel', serif;
        font-size: 6.2pt;
        font-weight: 600;
        letter-spacing: 0.06em;
        color: var(--gold);
      }
      .project-narrative-item dt::after { content: ': '; }
      .project-narrative-item dd { display: inline; color: var(--black-soft); }
      .project-tech {
        display: block;
        margin-top: auto;
        padding-top: 2pt;
        border-top: 0.5pt dashed var(--gold-light);
        color: var(--bronze);
        font-family: 'Cinzel', serif;
        font-size: 6pt;
        letter-spacing: 0.05em;
      }

      /* Experience */
      .exp {
        margin-bottom: 5.5pt;
        break-inside: avoid;
        page-break-inside: avoid;
      }
      .exp:last-of-type {
        margin-bottom: 0;
      }
      .exp--compact {
        margin-bottom: 7pt;
      }
      .exp-header {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 8pt;
        border-bottom: 1px dashed var(--gold);
        padding-bottom: 1.5pt;
        margin-bottom: 2.5pt;
      }
      .exp-title-group {
        display: flex;
        align-items: baseline;
        flex-wrap: wrap;
        gap: 0 6pt;
      }
      .exp-header h3 {
        font-size: 9pt;
        font-weight: 600;
        letter-spacing: 0.06em;
      }
      .exp-company {
        font-family: 'Cinzel', serif;
        font-size: 7.6pt;
        letter-spacing: 0.1em;
        color: var(--gold);
      }
      .exp-company::before {
        content: '· ';
        color: var(--bronze);
      }
      .exp-header time {
        font-family: 'Cinzel', serif;
        font-size: 7.3pt;
        color: var(--bronze);
        white-space: nowrap;
      }
      .exp-desc {
        font-size: 7.45pt;
        line-height: 1.3;
        margin-bottom: 2pt;
      }
      .exp-achievements {
        padding-left: 11pt;
        margin-bottom: 2pt;
      }
      .exp-achievements li {
        margin-bottom: 1pt;
        font-size: 7.25pt;
        line-height: 1.28;
      }
      .exp-achievements li::marker { color: var(--gold); content: '▸ '; }
      .exp-notes {
        border-left: 1.5pt solid var(--gold);
        padding-left: 5.5pt;
        margin: 1.5pt 0 2.5pt;
      }
      .exp-note {
        font-size: 7.05pt;
        line-height: 1.26;
        color: var(--black-soft);
        margin-bottom: 0.8pt;
      }
      .exp-note:last-child { margin-bottom: 0; }
      .exp-note strong {
        font-family: 'Cinzel', serif;
        font-size: 6.5pt;
        letter-spacing: 0.07em;
        text-transform: uppercase;
        color: var(--gold);
      }
      .exp-skills { margin-top: 1.5pt; }
      .exp-skills span {
        display: inline-block;
        font-family: 'Cinzel', serif;
        font-size: 6.3pt;
        letter-spacing: 0.06em;
        border: 0.6pt solid var(--bronze);
        color: var(--black-soft);
        padding: 0.6pt 3.8pt;
        margin: 1pt 2pt 0 0;
      }

      /* Education */
      .edu {
        margin-bottom: 7pt;
        padding: 5pt 7pt;
        background: var(--cream-card);
        border-left: 2pt solid var(--gold);
        break-inside: avoid;
        page-break-inside: avoid;
      }
      .edu-header {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 8pt;
      }
      .edu h3 {
        font-size: 8.8pt;
        font-weight: 600;
        letter-spacing: 0.04em;
        color: var(--black);
      }
      .edu-school {
        display: block;
        color: var(--gold);
        font-family: 'Cinzel', serif;
        font-size: 7.6pt;
        letter-spacing: 0.09em;
        margin-top: 1pt;
      }
      .edu time {
        font-family: 'Cinzel', serif;
        font-size: 7.4pt;
        color: var(--bronze);
        white-space: nowrap;
      }
      .edu-activities {
        font-size: 7.3pt;
        color: var(--black-soft);
        margin-top: 2.5pt;
      }

      /* Certifications (2-column curated grid) */
      .certs {
        list-style: none;
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 5pt 10pt;
        margin-bottom: 4pt;
      }
      .certs li {
        font-size: 7.8pt;
        padding: 4pt 6pt;
        border: 0.6pt solid var(--gold-light);
        background: var(--cream-card);
        break-inside: avoid;
        page-break-inside: avoid;
      }
      .certs strong {
        display: block;
        font-size: 7.8pt;
        line-height: 1.3;
      }
      .certs strong a {
        border-bottom: 0.5pt solid var(--gold-light);
      }
      .certs span {
        display: block;
        color: var(--bronze);
        font-family: 'Cinzel', serif;
        font-size: 6.9pt;
        letter-spacing: 0.08em;
        margin-top: 1.5pt;
      }

      /* Languages */
      .languages {
        list-style: none;
        display: flex;
        flex-wrap: wrap;
        justify-content: center;
        gap: 4pt 11pt;
        padding: 5pt 6pt;
        background: var(--cream-card);
        border-top: 0.75pt solid var(--gold-light);
        border-bottom: 0.75pt solid var(--gold-light);
      }
      .languages li { font-size: 7.6pt; white-space: nowrap; }
      .languages strong { margin-right: 3pt; }
      .languages span {
        color: var(--bronze);
        font-family: 'Cinzel', serif;
        font-size: 6.4pt;
        letter-spacing: 0.04em;
      }

      /* Honors */
      .honors { list-style: none; }
      .honors li { margin-bottom: 4pt; font-size: 8pt; }
      .honors strong { display: block; }
      .honors p { color: var(--bronze); font-size: 7.5pt; margin-top: 1pt; }

      /* Footer anchored at the bottom of the final page */
      .footer {
        margin-top: auto;
        padding-top: 7pt;
        border-top: 3px double var(--gold);
        text-align: center;
        font-family: 'Cinzel', serif;
        font-size: 7.5pt;
        letter-spacing: 0.28em;
        color: var(--gold);
      }
    </style>
  </head>
  <body>
    <section class="cv-page cv-page--one${hasPageTwoContent ? ' has-next-page' : ''}" aria-label="${copy.pageOneAriaLabel}">
      <header class="header">
        <div class="year">MCMXXVI · ${copy.careerStart} ${careerStartYear}</div>
        <h1>
          <span>${escapeHtml(profile.firstName?.toUpperCase() || '')}</span>
          <span class="accent">${escapeHtml(profile.lastName?.toUpperCase() || '')}</span>
        </h1>
        <div class="headline">${escapeHtml(profile.headline || '')}</div>
        ${profile.valueProposition?.trim() ? `<p class="value-proposition">${escapeHtml(profile.valueProposition.trim())}</p>` : ''}
        <div class="contact">${contactItems.join('')}</div>
      </header>

      ${profile.summary ? `<p class="summary">&ldquo; ${escapeHtml(profile.summary)} &rdquo;</p>` : ''}

      ${featuredSkillsHtml}

      ${featuredProjectsHtml ? `<h2>${copy.projectsHeading}</h2><ul class="projects">${featuredProjectsHtml}</ul>` : ''}

      ${recentExperienceHtml ? `<h2>${copy.experienceHeading}</h2>${recentExperienceHtml}` : ''}

      ${hasPageTwoContent ? '' : footerHtml}
    </section>
    ${pageTwoHtml}
  </body>
</html>`;
}

export function computeCvContentHash(html) {
  return createHash('sha256').update(html, 'utf8').digest('hex');
}

export function buildCvManifest(profile, html, esHtml = null) {
  const featuredProjects = (profile.projects || [])
    .filter((project) => isFeaturedProject(project))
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

// ========================================================================
// 3. Inspección ligera de PDF sin dependencias externas
// ========================================================================
const extractStreamBody = (objectBody) => {
  const match = objectBody.match(/stream\r?\n([\s\S]*?)\r?\n?endstream/);
  if (!match) return '';
  const rawStream = match[1];
  if (/\/FlateDecode\b/.test(objectBody)) {
    try {
      return inflateSync(Buffer.from(rawStream, 'latin1')).toString('latin1');
    } catch {
      return rawStream;
    }
  }
  return rawStream;
};

const unescapePdfString = (value = '') =>
  value.replaceAll('\\(', '(').replaceAll('\\)', ')').replaceAll('\\\\', '\\');

export function inspectCvPdf(pdfBuffer) {
  const buf = Buffer.isBuffer(pdfBuffer) ? pdfBuffer : Buffer.from(pdfBuffer);
  const isValidHeader = buf.length >= 5 && buf.subarray(0, 5).equals(Buffer.from('%PDF-'));
  const raw = buf.toString('latin1');

  const objects = new Map();
  const objRegex = /(\d+)\s+0\s+obj\b([\s\S]*?)endobj/g;
  for (const match of raw.matchAll(objRegex)) {
    objects.set(Number(match[1]), match[2]);
  }

  const pages = [];
  for (const [id, body] of objects) {
    if (!/\/Type\s*\/Page\b(?!s)/.test(body)) continue;

    const contentIds = [];
    const singleRef = body.match(/\/Contents\s+(\d+)\s+0\s+R/);
    const arrayRef = body.match(/\/Contents\s*\[([^\]]+)\]/);
    if (singleRef) {
      contentIds.push(Number(singleRef[1]));
    } else if (arrayRef) {
      for (const refMatch of arrayRef[1].matchAll(/(\d+)\s+0\s+R/g)) {
        contentIds.push(Number(refMatch[1]));
      }
    }

    let inflatedBytes = 0;
    let textOpCount = 0;
    for (const cid of contentIds) {
      const contentObj = objects.get(cid);
      if (!contentObj) continue;
      const decoded = extractStreamBody(contentObj);
      inflatedBytes += decoded.length;
      textOpCount += (decoded.match(/\bTJ\b|\bTj\b/g) || []).length;
    }

    pages.push({ pageObj: id, inflatedBytes, textOpCount });
  }

  // Fallback page count for minimal/non-standard PDFs without numbered obj wrappers
  const regexPageCount = (raw.match(/\/Type\s*\/Page\b(?!s)/g) || []).length;
  const pageCount = pages.length > 0 ? pages.length : regexPageCount;

  const linkAnnotationCount = (raw.match(/\/Subtype\s*\/Link\b/g) || []).length;
  const links = [];
  const uriRegex = /\/URI\s*\(((?:\\.|[^\\)])+)\)/g;
  for (const match of raw.matchAll(uriRegex)) {
    links.push(unescapePdfString(match[1]));
  }

  const lastPage = pages.length > 0 ? pages[pages.length - 1] : null;
  const hasOrphanFinalPage =
    pageCount > 1 && lastPage !== null && lastPage.textOpCount < MIN_SUBSTANTIVE_PAGE_TEXT_OPS;

  return {
    isValidHeader,
    pageCount,
    pages,
    linkAnnotationCount,
    links,
    hasOrphanFinalPage,
  };
}

export function getExpectedCvUrls(profile, indexHtmlPathOrLocale = INDEX_HTML_PATH, locale = 'en') {
  let indexHtmlPath = INDEX_HTML_PATH;
  let resolvedLocale = locale;
  if (indexHtmlPathOrLocale === 'en' || indexHtmlPathOrLocale === 'es') {
    resolvedLocale = indexHtmlPathOrLocale;
  } else if (typeof indexHtmlPathOrLocale === 'string') {
    indexHtmlPath = indexHtmlPathOrLocale;
  }

  const expected = new Set();
  const cvEmail = resolveCvEmail(profile);
  if (cvEmail) {
    expected.add(`mailto:${cvEmail}`);
  }
  if (isSafeHttpUrl(profile?.linkedInUrl)) {
    expected.add(profile.linkedInUrl.trim());
  }
  if (isSafeHttpUrl(profile?.contactInfo?.github)) {
    expected.add(profile.contactInfo.github.trim());
  }
  const portfolioUrl = resolvePortfolioUrl(profile, indexHtmlPath, resolvedLocale);
  if (portfolioUrl) {
    expected.add(portfolioUrl);
  }
  for (const project of profile?.projects || []) {
    if (isFeaturedProject(project) && project?.name?.trim()) {
      const projectUrl = resolveProjectUrl(project, portfolioUrl, resolvedLocale);
      if (projectUrl) {
        expected.add(projectUrl);
      }
    }
  }
  return [...expected];
}

function validateCvLocale({
  locale,
  profile,
  expectedHtml,
  pdfPath,
  indexHtmlPath,
  maxPages,
  errors,
}) {
  const label = locale === 'es' ? 'CV PDF (ES)' : 'CV PDF';
  const htmlLabel = locale === 'es' ? 'Generated CV HTML (ES)' : 'Generated CV HTML';

  // HTML content checks: education fieldOfStudy & featuredSkills
  for (const ed of profile.education || []) {
    const fieldOfStudy = ed?.fieldOfStudy?.trim();
    if (fieldOfStudy && !expectedHtml.includes(escapeHtml(fieldOfStudy))) {
      errors.push(`${htmlLabel} is missing education fieldOfStudy: "${fieldOfStudy}"`);
    }
  }

  for (const skill of profile.featuredSkills || []) {
    const formatted = typeof skill === 'string' ? formatSkillDisplayLabel(skill, locale) : '';
    if (formatted && !expectedHtml.includes(escapeHtml(formatted))) {
      errors.push(`${htmlLabel} is missing featuredSkill: "${formatted}"`);
    }
  }

  if (!existsSync(pdfPath)) {
    errors.push(
      locale === 'es'
        ? `Missing generated ES CV PDF at ${pdfPath}`
        : `Missing generated CV PDF at ${pdfPath}`
    );
    return null;
  }

  const pdfBuffer = readFileSync(pdfPath);
  const pdfInspection = inspectCvPdf(pdfBuffer);

  if (!pdfInspection.isValidHeader) {
    errors.push(`Invalid or empty ${label} file at ${pdfPath}`);
    return pdfInspection;
  }

  if (pdfInspection.pageCount === 0) {
    errors.push(`${label} contains 0 pages at ${pdfPath}`);
  } else if (pdfInspection.pageCount > maxPages) {
    errors.push(
      `${label} exceeds maximum page budget of ${maxPages} pages (got ${pdfInspection.pageCount})`
    );
  }

  if (pdfInspection.hasOrphanFinalPage) {
    const last = pdfInspection.pages[pdfInspection.pages.length - 1];
    errors.push(
      `${label} has an orphan or nearly empty final page (page ${pdfInspection.pageCount}: ${last.textOpCount} text ops)`
    );
  }

  const expectedUrls = getExpectedCvUrls(profile, indexHtmlPath, locale);
  if (expectedUrls.length > 0 && pdfInspection.linkAnnotationCount === 0) {
    errors.push(`${label} contains 0 clickable /Subtype /Link annotations`);
  }
  for (const expectedUrl of expectedUrls) {
    const normalizedExpected = expectedUrl.replace(/\/+$/, '');
    const found = pdfInspection.links.some(
      (link) => link === expectedUrl || link.replace(/\/+$/, '') === normalizedExpected
    );
    if (!found) {
      errors.push(`${label} is missing clickable link annotation for ${expectedUrl}`);
    }
  }

  return pdfInspection;
}

export function verifyCvFreshness({
  syncedProfilePath = SYNCED_PROFILE_PATH,
  editorialProfilePath = EDITORIAL_PROFILE_PATH,
  editorialEsProfilePath = EDITORIAL_ES_PROFILE_PATH,
  outputPath = OUTPUT_PATH,
  outputEsPath,
  manifestPath = MANIFEST_PATH,
  indexHtmlPath = INDEX_HTML_PATH,
  maxPages = MAX_CV_PAGES,
} = {}) {
  const errors = [];
  const checkEs = outputEsPath !== undefined || outputPath === OUTPUT_PATH;
  const resolvedEsOutputPath = outputEsPath ?? OUTPUT_ES_PATH;

  const syncedProfile = JSON.parse(readFileSync(syncedProfilePath, 'utf-8'));
  const editorialProfile = JSON.parse(readFileSync(editorialProfilePath, 'utf-8'));
  const profile = mergeProfileData(syncedProfile, editorialProfile);
  const expectedHtml = buildCvHtml(profile, 'en');
  let profileEs = null;
  let expectedEsHtml = null;
  if (checkEs) {
    const editorialEsProfile = JSON.parse(readFileSync(editorialEsProfilePath, 'utf-8'));
    profileEs = mergeProfileData(syncedProfile, editorialEsProfile);
    expectedEsHtml = buildCvHtml(profileEs, 'es');
  }
  const expectedManifest = buildCvManifest(profile, expectedHtml, expectedEsHtml);

  const pdfInspection = validateCvLocale({
    locale: 'en',
    profile,
    expectedHtml,
    pdfPath: outputPath,
    indexHtmlPath,
    maxPages,
    errors,
  });

  const pdfInspectionEs = checkEs
    ? validateCvLocale({
        locale: 'es',
        profile: profileEs,
        expectedHtml: expectedEsHtml,
        pdfPath: resolvedEsOutputPath,
        indexHtmlPath,
        maxPages,
        errors,
      })
    : null;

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
    pdfInspection,
    pdfInspectionEs,
  };
}

// ========================================================================
// 4. Renderizar con Chromium headless y exportar PDF (solo ejecución CLI)
// ========================================================================
const CV_PDF_OPTIONS = {
  format: 'A4',
  printBackground: true,
  margin: { top: '0mm', bottom: '0mm', left: '0mm', right: '0mm' },
};

/**
 * Renders one or more CV HTML documents to PDF concurrently inside a single
 * shared Playwright BrowserContext so remote font responses are cached across
 * locales while avoiding serial networkidle waits.
 */
export async function renderCvPdfs(browser, jobs, { logger = console.log } = {}) {
  const context = await browser.newContext();
  try {
    const results = await Promise.allSettled(
      jobs.map(async ({ html, path }) => {
        const page = await context.newPage();
        try {
          await page.setContent(html, { waitUntil: 'load' });
          await page.evaluate(() => document.fonts.ready);
          await page.emulateMedia({ media: 'print' });
          logger(`[cv-pdf] Writing ${path}`);
          await page.pdf({
            path,
            ...CV_PDF_OPTIONS,
          });
        } finally {
          await page.close();
        }
      })
    );

    const firstFailure = results.find((result) => result.status === 'rejected');
    if (firstFailure) {
      throw firstFailure.reason;
    }
  } finally {
    await context.close();
  }
}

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
  const { chromium } = await import('@playwright/test');
  const executablePath = process.env.CHROME_PATH || undefined;
  const args = executablePath ? ['--no-sandbox'] : [];
  const browser = await chromium.launch({ executablePath, args });

  try {
    await renderCvPdfs(browser, [
      { html: htmlEn, path: OUTPUT_PATH },
      { html: htmlEs, path: OUTPUT_ES_PATH },
    ]);
  } finally {
    await browser.close();
  }

  writeFileSync(MANIFEST_PATH, `${JSON.stringify(manifest, null, 2)}\n`, 'utf-8');
  console.log(`[cv-pdf] Freshness manifest: ${MANIFEST_PATH}`);

  // Snapshot HTML para debug (fuera de public/)
  const DEBUG_PATH = join(ROOT, 'scripts/.cv-debug.html');
  writeFileSync(DEBUG_PATH, htmlEn, 'utf-8');
  console.log(`[cv-pdf] Debug HTML: ${DEBUG_PATH}`);

  const inspections = [
    { label: 'EN', inspection: inspectCvPdf(readFileSync(OUTPUT_PATH)) },
    { label: 'ES', inspection: inspectCvPdf(readFileSync(OUTPUT_ES_PATH)) },
  ];

  let hasLayoutViolation = false;
  for (const { label, inspection } of inspections) {
    console.log(
      `[cv-pdf] Verified PDF (${label}): ${inspection.pageCount} page(s), ${inspection.linkAnnotationCount} clickable link(s).`
    );
    if (
      !inspection.isValidHeader ||
      inspection.pageCount === 0 ||
      inspection.pageCount > MAX_CV_PAGES ||
      inspection.hasOrphanFinalPage
    ) {
      console.error(
        `[cv-pdf] Layout budget violation (${label}): ${inspection.pageCount} page(s), orphanFinalPage=${inspection.hasOrphanFinalPage}`
      );
      hasLayoutViolation = true;
    }
  }
  if (hasLayoutViolation) {
    process.exit(1);
  }
  console.log('[cv-pdf] Done.');
}

const isMainModule = Boolean(process.argv[1]) && resolve(process.argv[1]) === resolve(__filename);

if (isMainModule) {
  if (process.argv.includes('--check')) {
    const result = verifyCvFreshness();
    if (!result.ok) {
      console.error('[cv-pdf] CV PDF is out of sync or failed structural verification:');
      for (const err of result.errors) {
        console.error(`  - ${err}`);
      }
      console.error(
        '[cv-pdf] Run `pnpm run cv` to regenerate public/cv-gaspar-rodriguez.pdf and public/cv-gaspar-rodriguez-es.pdf.'
      );
      process.exit(1);
    }
    console.log(
      `[cv-pdf] Freshness check passed: public/cv-gaspar-rodriguez.pdf (${result.pdfInspection.pageCount} pages, ${result.pdfInspection.linkAnnotationCount} links) and public/cv-gaspar-rodriguez-es.pdf (${result.pdfInspectionEs.pageCount} pages, ${result.pdfInspectionEs.linkAnnotationCount} links) are in sync with profile data.`
    );
  } else {
    await generateCvPdf();
  }
}
