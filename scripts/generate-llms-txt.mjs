#!/usr/bin/env node
/**
 * Generates public/llms.txt from merged profile sources
 * (src/assets/data/profile.synced.json + src/assets/data/profile.editorial.json)
 * and public/cv-manifest.json so LLM crawlers and AI agents can discover profile
 * context, CVs, contact channels, and WebMCP browser tools without scraping the DOM.
 *
 * Usage:
 *   pnpm run generate:llms
 *   pnpm run check:llms
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isFeaturedProject } from '../src/app/core/utils/profile-curation.mjs';
import {
  formatLocationDisplay,
  formatUtcMonthYear,
} from '../src/app/core/utils/profile-formatting.mjs';
import { mergeProfileData } from '../src/app/core/utils/profile-merge.mjs';
import { isSafeHttpUrl, isSafeRelativeAssetPath } from '../src/app/core/utils/url-validation.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
export const ROOT_DIR = resolve(__dirname, '..');

export const PORTFOLIO_BASE_URL = 'https://gaspar1992.github.io/portfolio/';
const DEFAULT_GITHUB_URL = 'https://github.com/Gaspar1992';
const DEFAULT_CV_EN = 'cv-gaspar-rodriguez.pdf';
const DEFAULT_CV_ES = 'cv-gaspar-rodriguez-es.pdf';
const SAFE_EMAIL_PATTERN = /^[^\s@?&%;,<>]+@[^\s@?&%;,<>]+\.[^\s@?&%;,<>]+$/;

function hasControlChar(value) {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

function stripInvisibleAndControlChars(value) {
  let result = '';
  for (const ch of value) {
    const code = ch.codePointAt(0);
    if (
      code === undefined ||
      code <= 0x1f ||
      (code >= 0x7f && code <= 0x9f) ||
      (code >= 0x202a && code <= 0x202e) ||
      (code >= 0x2066 && code <= 0x2069) ||
      (code >= 0xe0000 && code <= 0xe007f)
    ) {
      result += ' ';
    } else {
      result += ch;
    }
  }
  return result;
}

export const DEFAULT_LLMS_PATHS = {
  syncedProfile: join(ROOT_DIR, 'src/assets/data/profile.synced.json'),
  editorialProfile: join(ROOT_DIR, 'src/assets/data/profile.editorial.json'),
  cvManifest: join(ROOT_DIR, 'public/cv-manifest.json'),
  output: join(ROOT_DIR, 'public/llms.txt'),
};

function sanitizeSafeEmail(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed || hasControlChar(trimmed)) return null;
  return SAFE_EMAIL_PATTERN.test(trimmed) ? trimmed : null;
}

function sanitizeSafeHttpUrl(raw) {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed && isSafeHttpUrl(trimmed) ? trimmed : null;
}

function normalizePublicFilename(rawPath, fallback) {
  if (typeof rawPath !== 'string' || !rawPath.trim()) {
    return fallback;
  }
  const normalized = rawPath
    .trim()
    .replace(/^public\//, '')
    .replace(/^\/+/, '');
  return isSafeRelativeAssetPath(normalized) ? normalized : fallback;
}

function buildAbsoluteUrl(baseUrl, path) {
  const base = new URL(baseUrl);
  base.search = '';
  base.hash = '';
  if (!base.pathname.endsWith('/')) {
    base.pathname = `${base.pathname}/`;
  }
  return new URL(path.replace(/^\/+/, ''), base).toString();
}

function slugifyProject(project) {
  if (typeof project?.slug === 'string' && project.slug.trim()) {
    return project.slug.trim();
  }
  return String(project?.name ?? project?.id ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function formatDateRange(startDate, endDate, isCurrent) {
  const start = formatUtcMonthYear(startDate, false);
  const end = formatUtcMonthYear(endDate, Boolean(isCurrent));
  if (start && end) return `${start} – ${end}`;
  return start || end || '';
}

function cleanInlineText(value) {
  if (typeof value !== 'string') return '';
  return stripInvisibleAndControlChars(value).replace(/\s+/g, ' ').trim();
}

export function buildLlmsTxt(profile, options = {}) {
  const baseUrl = sanitizeSafeHttpUrl(options.baseUrl) ?? PORTFOLIO_BASE_URL;
  const cvManifest = options.cvManifest ?? null;

  const fullName = cleanInlineText(profile?.fullName) || 'Portfolio';
  const headline = cleanInlineText(profile?.headline);
  const valueProposition = cleanInlineText(profile?.valueProposition);
  const summary = cleanInlineText(profile?.summary);
  const location = cleanInlineText(formatLocationDisplay(profile));

  const email = sanitizeSafeEmail(profile?.contactInfo?.email) ?? sanitizeSafeEmail(profile?.email);
  const linkedInUrl = sanitizeSafeHttpUrl(profile?.linkedInUrl);
  const githubUrl = sanitizeSafeHttpUrl(profile?.contactInfo?.github) ?? DEFAULT_GITHUB_URL;
  const websiteUrl = sanitizeSafeHttpUrl(profile?.contactInfo?.website);

  const cvEnFile = normalizePublicFilename(cvManifest?.output, DEFAULT_CV_EN);
  const cvEsFile = normalizePublicFilename(cvManifest?.outputEs, DEFAULT_CV_ES);
  const cvEnUrl = buildAbsoluteUrl(baseUrl, cvEnFile);
  const cvEsUrl = buildAbsoluteUrl(baseUrl, cvEsFile);
  const contactUrl = `${baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`}#contact`;

  const lines = [`# ${fullName}`];

  const blockquoteParts = [headline, valueProposition].filter(Boolean);
  if (blockquoteParts.length > 0) {
    lines.push('', `> ${blockquoteParts.join(' — ')}`);
  }

  if (summary) {
    lines.push('', summary);
  }
  if (location) {
    lines.push('', `Location: ${location}`);
  }

  // Contact & Channels
  lines.push('', '## Contact & Channels');
  lines.push(`- Portfolio: ${baseUrl}`);
  if (linkedInUrl) {
    lines.push(`- LinkedIn: ${linkedInUrl}`);
  }
  if (githubUrl) {
    lines.push(`- GitHub: ${githubUrl}`);
  }
  if (websiteUrl) {
    lines.push(`- Website: ${websiteUrl}`);
  }
  if (email) {
    lines.push(`- Email: mailto:${email}`);
  } else {
    lines.push(
      `- Email: Not published directly for privacy. Reach out via LinkedIn or use the interactive correspondence desk at ${contactUrl}`
    );
  }

  // Resume / CV
  lines.push('', '## Resume / CV');
  lines.push(`- [CV (English, PDF)](${cvEnUrl})`);
  lines.push(`- [CV (Spanish, PDF)](${cvEsUrl})`);

  // Core Skills
  const featuredSkills = Array.isArray(profile?.featuredSkills)
    ? profile.featuredSkills.map(cleanInlineText).filter(Boolean)
    : [];
  const allSkills = Array.isArray(profile?.skills) ? profile.skills : [];
  const expertSkills = allSkills
    .filter((skill) => skill?.expert && typeof skill?.name === 'string')
    .map((skill) => cleanInlineText(skill.name))
    .filter(Boolean);
  const otherSkills = allSkills
    .filter((skill) => !skill?.expert && typeof skill?.name === 'string')
    .map((skill) => cleanInlineText(skill.name))
    .filter(Boolean);

  if (featuredSkills.length > 0 || expertSkills.length > 0 || otherSkills.length > 0) {
    lines.push('', '## Core Skills');
    if (featuredSkills.length > 0) {
      lines.push(`- Featured: ${featuredSkills.join(', ')}`);
    }
    if (expertSkills.length > 0) {
      lines.push(`- Expert: ${expertSkills.join(', ')}`);
    }
    if (otherSkills.length > 0) {
      lines.push(`- Additional: ${otherSkills.slice(0, 20).join(', ')}`);
    }
  }

  // Experience
  const experience = Array.isArray(profile?.experience) ? profile.experience : [];
  if (experience.length > 0) {
    lines.push('', '## Experience');
    for (const role of experience) {
      const title = cleanInlineText(role?.title);
      const company = cleanInlineText(role?.company);
      const range = formatDateRange(role?.startDate, role?.endDate, role?.isCurrent);
      const roleSummary = cleanInlineText(role?.summary) || cleanInlineText(role?.description);
      const heading = [title, company ? `at ${company}` : ''].filter(Boolean).join(' ');
      const meta = range ? ` (${range})` : '';
      if (heading) {
        lines.push(`- **${heading}**${meta}${roleSummary ? `: ${roleSummary}` : ''}`);
      }
    }
  }

  // Featured Projects
  const projects = Array.isArray(profile?.projects) ? profile.projects : [];
  if (projects.length > 0) {
    const featuredProjects = projects.filter((project) => isFeaturedProject(project));
    const list = featuredProjects.length > 0 ? featuredProjects : projects;

    lines.push('', '## Featured Projects');
    for (const project of list) {
      const name = cleanInlineText(project?.name);
      if (!name) continue;
      const category = cleanInlineText(project?.category);
      const description =
        cleanInlineText(project?.description) || cleanInlineText(project?.narrative?.impact);
      const technologies = Array.isArray(project?.technologies)
        ? project.technologies.map(cleanInlineText).filter(Boolean)
        : [];
      const slug = slugifyProject(project);
      const deepLink = slug
        ? `${baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`}#projects/${encodeURIComponent(slug)}`
        : null;
      const url = sanitizeSafeHttpUrl(project?.url);

      const parts = [];
      if (category) parts.push(`[${category}]`);
      if (description) parts.push(description);
      if (technologies.length > 0) parts.push(`Tech: ${technologies.join(', ')}.`);
      const links = [url ? `Repo/Link: ${url}` : '', deepLink ? `Details: ${deepLink}` : ''].filter(
        Boolean
      );
      if (links.length > 0) parts.push(links.join(' · '));

      lines.push(`- **${name}**: ${parts.join(' ')}`);
    }
  }

  // Browser Agents (WebMCP)
  lines.push('', '## Browser Agents (WebMCP)');
  lines.push(
    'When opened in a browser that supports WebMCP (`document.modelContext` or `navigator.modelContext`), this portfolio registers the following structured tools:'
  );
  lines.push(
    '- `get_profile_summary` (read-only): Returns name, headline, value proposition, location, locale, CV URLs, and public contact channels.'
  );
  lines.push(
    '- `get_experience` (read-only): Returns professional experience entries (including `relatedProjectIds`) with optional `limit`.'
  );
  lines.push(
    '- `get_skills` (read-only): Returns featured and full skill lists with optional `category` and `expertOnly` filters.'
  );
  lines.push(
    '- `get_projects` (read-only): Returns portfolio projects with slugs, `#projects/<slug>` deep links, narratives, architecture layers, ADRs, and artifacts, with optional `featured`, `skill`, and `slugOrId` filters.'
  );
  lines.push(
    '- `get_contact_channels` (read-only): Returns direct email availability, LinkedIn, GitHub, CV URLs, and supported inquiry topics.'
  );
  lines.push(
    '- `prepare_contact_inquiry`: Selects a topic (`advisory`, `role`, `ai`) or project slug/id in the interactive correspondence desk, optionally navigates to `#contact`, and returns the prepared subject, body, clipboard text, and `mailto:` link (when available).'
  );

  return `${lines.join('\n')}\n`;
}

export function generateLlmsTxt(options = {}) {
  const paths = { ...DEFAULT_LLMS_PATHS, ...options.paths };
  const check = Boolean(options.check);
  const baseUrl = options.baseUrl ?? PORTFOLIO_BASE_URL;

  if (!existsSync(paths.syncedProfile)) {
    return {
      ok: false,
      content: '',
      error: `Missing synced profile source: ${paths.syncedProfile}.`,
    };
  }

  if (!existsSync(paths.editorialProfile)) {
    return {
      ok: false,
      content: '',
      error: `Missing editorial profile source: ${paths.editorialProfile}.`,
    };
  }

  const syncedProfile = JSON.parse(readFileSync(paths.syncedProfile, 'utf8'));
  const editorialProfile = JSON.parse(readFileSync(paths.editorialProfile, 'utf8'));
  const profile = mergeProfileData(syncedProfile, editorialProfile);
  const cvManifest = existsSync(paths.cvManifest)
    ? JSON.parse(readFileSync(paths.cvManifest, 'utf8'))
    : null;

  const content = buildLlmsTxt(profile, { baseUrl, cvManifest });

  if (check) {
    if (!existsSync(paths.output)) {
      return {
        ok: false,
        content,
        error: `Missing ${paths.output}. Run "pnpm run generate:llms" to generate it.`,
      };
    }
    const existing = readFileSync(paths.output, 'utf8');
    if (existing !== content) {
      return {
        ok: false,
        content,
        error: `${paths.output} is out of sync with profile data. Run "pnpm run generate:llms" to update it.`,
      };
    }
    return { ok: true, content, error: null };
  }

  writeFileSync(paths.output, content, 'utf8');
  return { ok: true, content, error: null };
}

const isCliEntry = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCliEntry) {
  const checkOnly = process.argv.includes('--check');
  const result = generateLlmsTxt({ check: checkOnly });
  if (!result.ok) {
    console.error(`❌ ${result.error}`);
    process.exit(1);
  }
  if (checkOnly) {
    console.log('llms.txt check passed: public/llms.txt is in sync with profile data.');
  } else {
    console.log(`Generated public/llms.txt (${Buffer.byteLength(result.content, 'utf8')} bytes).`);
  }
}
