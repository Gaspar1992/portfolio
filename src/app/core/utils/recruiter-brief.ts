import type { Locale } from '../i18n/ui-copy';
import type { LinkedInProfile, ProfileProject, ProfileShell } from '../schemas/profile.schema';
import type { ContactInquiryContext } from '../services/contact-context.service';
import {
  computeShellHeroProofMetrics,
  HERO_PROOF_METRIC_LABELS,
  type HeroProofMetric,
} from './hero-proof-metrics';
import { getPortfolioUrl, PORTFOLIO_URL_EN, PORTFOLIO_URL_ES } from './portfolio-url';
import { isFeaturedProject } from './profile-curation.mjs';
import { isArchitectRoleTitle } from './profile-formatting.mjs';
import { buildProjectDeepLink, resolveProjectSlug } from './project-deep-link.mjs';
import { formatSkillDisplayLabel } from './skill-display-labels.mjs';
import { isSafeHttpUrl } from './url-validation.mjs';

export { getPortfolioUrl, type HeroProofMetric };

export type ProfileSummarySource = ProfileShell | LinkedInProfile;

export type RecruiterRoleFocus = 'frontend-architecture' | 'staff-engineering' | 'ai-mcp-systems';

export interface RecruiterRoleOption {
  id: RecruiterRoleFocus;
  label: string;
}

export type RecruiterBriefLinkId =
  | 'linkedin'
  | 'github'
  | 'website'
  | 'portfolio'
  | 'cv'
  | `project:${string}`;

export interface RecruiterBriefLink {
  id: RecruiterBriefLinkId;
  label: string;
  url: string;
}

export interface RecruiterBriefInquiryPreview {
  heading: string;
  layer: string | null;
  decision: string | null;
  context: string | null;
}

export interface RecruiterBriefPreview {
  roleFocus: RecruiterRoleFocus;
  roleFocusLabel: string;
  headline: string;
  location: string | null;
  focus: string | null;
  skills: string[];
  links: RecruiterBriefLink[];
  inquiry: RecruiterBriefInquiryPreview | null;
  plainText: string;
}

const CV_URL_EN = 'https://gaspar1992.github.io/portfolio/cv-gaspar-rodriguez.pdf';
const CV_URL_ES = 'https://gaspar1992.github.io/portfolio/cv-gaspar-rodriguez-es.pdf';

export function getCvPathForLocale(locale: Locale = 'en'): string {
  return locale === 'es' ? 'cv-gaspar-rodriguez-es.pdf' : 'cv-gaspar-rodriguez.pdf';
}

const ROLE_FOCUS_LABELS: Record<Locale, Record<RecruiterRoleFocus, string>> = {
  en: {
    'frontend-architecture': 'Frontend Architecture',
    'staff-engineering': 'Staff Engineering',
    'ai-mcp-systems': 'AI & MCP Systems',
  },
  es: {
    'frontend-architecture': 'Arquitectura Frontend',
    'staff-engineering': 'Ingeniería Staff',
    'ai-mcp-systems': 'Sistemas IA y MCP',
  },
};

const ROLE_SKILL_PRIORITIES: Record<RecruiterRoleFocus, readonly string[]> = {
  'frontend-architecture': [
    'architectural design',
    'angular',
    'typescript',
    'nx monorepo',
    'design patterns',
    'ai',
  ],
  'staff-engineering': [
    'architectural design',
    'nx monorepo',
    'design patterns',
    'team management',
    'mentoring',
    'angular',
    'typescript',
    'ai',
  ],
  'ai-mcp-systems': [
    'ai',
    'architectural design',
    'typescript',
    'angular',
    'nx monorepo',
    'design patterns',
  ],
};

export function getRoleFocusOptions(locale: Locale = 'en'): readonly RecruiterRoleOption[] {
  const labels = ROLE_FOCUS_LABELS[locale] ?? ROLE_FOCUS_LABELS.en;
  return [
    { id: 'frontend-architecture', label: labels['frontend-architecture'] },
    { id: 'staff-engineering', label: labels['staff-engineering'] },
    { id: 'ai-mcp-systems', label: labels['ai-mcp-systems'] },
  ];
}

const BRIEF_LABELS: Record<
  Locale,
  {
    yearsExperience: string;
    architectSince: string;
    featuredProductions: string;
    location: string;
    focus: string;
    keySkills: string;
    website: string;
    portfolio: string;
    portfolioUrl: string;
    cvUrl: string;
    inquiryContext: string;
    layer: string;
    decision: string;
    inquiryBrief: string;
    roleFocusPrefix: string;
    featuredPrefix: string;
    staffTrackSummary: (years: string | null, architectSince: string | null) => string;
    aiTrackSummary: (aiProject: string | null) => string;
  }
> = {
  en: {
    ...HERO_PROOF_METRIC_LABELS.en,
    location: 'Location',
    focus: 'Focus',
    keySkills: 'Key Skills',
    website: 'Website',
    portfolio: 'Portfolio',
    portfolioUrl: PORTFOLIO_URL_EN,
    cvUrl: CV_URL_EN,
    inquiryContext: 'Architecture Inquiry',
    layer: 'Layer',
    decision: 'Decision',
    inquiryBrief: 'Context',
    roleFocusPrefix: 'Role Focus',
    featuredPrefix: 'Featured',
    staffTrackSummary: (years, architectSince) => {
      const parts: string[] = [];
      if (years) parts.push(`${years} years experience`);
      if (architectSince) parts.push(`Architect since ${architectSince}`);
      return parts.join(' · ');
    },
    aiTrackSummary: (aiProject) =>
      aiProject ? `AI & MCP Systems (${aiProject})` : 'AI & MCP Systems',
  },
  es: {
    ...HERO_PROOF_METRIC_LABELS.es,
    location: 'Ubicación',
    focus: 'Enfoque',
    keySkills: 'Habilidades clave',
    website: 'Web',
    portfolio: 'Portafolio',
    portfolioUrl: PORTFOLIO_URL_ES,
    cvUrl: CV_URL_ES,
    inquiryContext: 'Consulta de Arquitectura',
    layer: 'Capa',
    decision: 'Decisión',
    inquiryBrief: 'Contexto',
    roleFocusPrefix: 'Enfoque de rol',
    featuredPrefix: 'Destacados',
    staffTrackSummary: (years, architectSince) => {
      const parts: string[] = [];
      if (years) parts.push(`${years} años de experiencia`);
      if (architectSince) parts.push(`Arquitecto desde ${architectSince}`);
      return parts.join(' · ');
    },
    aiTrackSummary: (aiProject) =>
      aiProject ? `Sistemas IA y MCP (${aiProject})` : 'Sistemas IA y MCP',
  },
};

function parseStartYear(dateStr: string | null | undefined): number | null {
  if (!dateStr || typeof dateStr !== 'string' || !dateStr.trim()) {
    return null;
  }
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? null : parsed.getUTCFullYear();
}

function isProfileShell(profile: ProfileSummarySource): profile is ProfileShell {
  return 'careerStartYear' in profile && 'featuredProjectsCount' in profile;
}

/**
 * Computes hero proof metrics strictly from precomputed shell scalars or merged
 * profile data without inventing values when underlying data is absent.
 */
export function computeHeroProofMetrics(
  profile: ProfileSummarySource | null | undefined,
  referenceDate: Date = new Date(),
  locale: Locale = 'en'
): HeroProofMetric[] {
  if (!profile) {
    return [];
  }

  if (isProfileShell(profile)) {
    return computeShellHeroProofMetrics(profile, referenceDate, locale);
  }

  const labels = BRIEF_LABELS[locale] ?? BRIEF_LABELS.en;
  const metrics: HeroProofMetric[] = [];

  const experience = Array.isArray(profile.experience) ? profile.experience : [];

  const experienceYears = experience
    .map((exp) => parseStartYear(exp.startDate))
    .filter((year): year is number => year !== null);

  if (experienceYears.length > 0) {
    const earliestYear = Math.min(...experienceYears);
    const totalYears = Math.max(1, referenceDate.getUTCFullYear() - earliestYear);
    metrics.push({
      id: 'experience-years',
      value: `${totalYears}+`,
      label: labels.yearsExperience,
    });
  }

  const architectYears = experience
    .filter((exp) => isArchitectRoleTitle(exp.title))
    .map((exp) => parseStartYear(exp.startDate))
    .filter((year): year is number => year !== null);

  if (architectYears.length > 0) {
    const architectSince = Math.min(...architectYears);
    metrics.push({
      id: 'architect-since',
      value: String(architectSince),
      label: labels.architectSince,
    });
  }

  const projects = Array.isArray(profile.projects) ? profile.projects : [];
  const featuredCount = projects.filter((proj) => isFeaturedProject(proj)).length;
  if (featuredCount > 0) {
    metrics.push({
      id: 'featured-productions',
      value: String(featuredCount),
      label: labels.featuredProductions,
    });
  }

  return metrics;
}

function collectVerifiedSkills(profile: ProfileSummarySource): string[] {
  const seen = new Set<string>();
  const collected: string[] = [];

  const addSkill = (raw: string | null | undefined) => {
    const trimmed = raw?.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    collected.push(trimmed);
  };

  for (const skill of profile.featuredSkills ?? []) {
    addSkill(skill);
  }

  if ('skills' in profile && Array.isArray(profile.skills)) {
    for (const skill of profile.skills) {
      if (skill.expert) {
        addSkill(skill.name);
      }
    }
  }

  if ('experience' in profile && Array.isArray(profile.experience)) {
    for (const exp of profile.experience) {
      for (const skill of exp.skills ?? []) {
        addSkill(skill);
      }
    }
  }

  return collected;
}

function selectRoleFocusedSkills(
  profile: ProfileSummarySource,
  roleFocus?: RecruiterRoleFocus
): string[] {
  const defaultSkills = (
    profile.featuredSkills && profile.featuredSkills.length > 0
      ? profile.featuredSkills
      : 'skills' in profile
        ? (profile.skills ?? [])
            .filter((skill) => skill.expert)
            .slice(0, 6)
            .map((skill) => skill.name)
        : []
  )
    .map((skill) => skill.trim())
    .filter((skill) => skill.length > 0);

  if (!roleFocus || roleFocus === 'frontend-architecture') {
    return defaultSkills;
  }

  const allVerified = collectVerifiedSkills(profile);
  const priorityOrder = ROLE_SKILL_PRIORITIES[roleFocus];
  const prioritized: string[] = [];
  const used = new Set<string>();

  for (const target of priorityOrder) {
    const match = allVerified.find((skill) => skill.toLowerCase() === target);
    if (match && !used.has(match.toLowerCase())) {
      prioritized.push(match);
      used.add(match.toLowerCase());
    }
  }

  for (const skill of defaultSkills) {
    if (!used.has(skill.toLowerCase())) {
      prioritized.push(skill);
      used.add(skill.toLowerCase());
    }
  }

  return prioritized.slice(0, 6);
}

function resolveRoleHeadline(
  fullName: string,
  baseHeadline: string | undefined,
  roleFocus: RecruiterRoleFocus | undefined,
  locale: Locale
): string {
  const defaultHeadline =
    fullName && baseHeadline ? `${fullName} — ${baseHeadline}` : fullName || baseHeadline || '';

  if (!roleFocus || roleFocus === 'frontend-architecture') {
    return defaultHeadline;
  }

  const roleLabel = ROLE_FOCUS_LABELS[locale]?.[roleFocus] ?? ROLE_FOCUS_LABELS.en[roleFocus];
  if (!fullName) {
    return baseHeadline ? `${baseHeadline} · ${roleLabel}` : roleLabel;
  }
  return baseHeadline
    ? `${fullName} — ${baseHeadline} (${roleLabel})`
    : `${fullName} — ${roleLabel}`;
}

function matchesProjectKeywords(project: ProfileProject, pattern: RegExp): boolean {
  const haystack = [
    project.name,
    project.slug ?? '',
    project.category ?? '',
    ...(project.technologies ?? []),
  ].join(' ');
  return pattern.test(haystack);
}

function selectRoleFocusedFeaturedProjects(
  profile: ProfileSummarySource,
  roleFocus?: RecruiterRoleFocus
): ProfileProject[] {
  if (!('projects' in profile) || !Array.isArray(profile.projects)) {
    return [];
  }

  const featured = profile.projects.filter(
    (project) => isFeaturedProject(project) && project.name.trim().length > 0
  );

  if (featured.length <= 1 || !roleFocus || roleFocus === 'frontend-architecture') {
    return featured;
  }

  const priorityPattern =
    roleFocus === 'ai-mcp-systems'
      ? /\b(?:ai|ia|mcps?)\b/i
      : /\b(?:platform|plataforma|nx|monorepo|architecture|arquitectura)\b/i;

  const prioritized = featured.filter((project) =>
    matchesProjectKeywords(project, priorityPattern)
  );
  const remaining = featured.filter((project) => !matchesProjectKeywords(project, priorityPattern));
  return [...prioritized, ...remaining];
}

function resolveFeaturedProjectNames(profile: ProfileSummarySource): string[] {
  if ('projects' in profile && Array.isArray(profile.projects)) {
    return profile.projects
      .filter((project) => isFeaturedProject(project))
      .map((project) => project.name.trim())
      .filter((name) => name.length > 0);
  }
  if ('featuredProjects' in profile && Array.isArray(profile.featuredProjects)) {
    return profile.featuredProjects.map((name) => name.trim()).filter((name) => name.length > 0);
  }
  return [];
}

function resolveRoleFocusSummary(
  profile: ProfileSummarySource,
  baseSummary: string | undefined,
  roleFocus: RecruiterRoleFocus | undefined,
  locale: Locale
): string | null {
  const labels = BRIEF_LABELS[locale] ?? BRIEF_LABELS.en;
  if (!roleFocus || roleFocus === 'frontend-architecture') {
    return baseSummary ?? null;
  }

  const featuredProjects = resolveFeaturedProjectNames(profile);

  if (roleFocus === 'staff-engineering') {
    const metrics = computeHeroProofMetrics(profile, new Date(), locale);
    const years = metrics.find((m) => m.id === 'experience-years')?.value ?? null;
    const architectSince = metrics.find((m) => m.id === 'architect-since')?.value ?? null;
    const trackLine = labels.staffTrackSummary(years, architectSince);
    const featuredLine =
      featuredProjects.length > 0
        ? `${labels.featuredPrefix}: ${featuredProjects.join(', ')}.`
        : '';
    const parts = [trackLine ? `${trackLine}.` : '', baseSummary ?? '', featuredLine].filter(
      Boolean
    );
    return parts.join(' ').trim() || null;
  }

  // ai-mcp-systems
  const aiProject = featuredProjects.find((name) => /\b(?:ai|ia|mcps?)\b/i.test(name)) ?? null;
  const aiTrack = labels.aiTrackSummary(aiProject);
  const parts = [`${aiTrack}.`, baseSummary ?? ''].filter(Boolean);
  return parts.join(' ').trim() || null;
}

/**
 * Builds a structured preview model of the recruiter brief for interactive
 * display and exact plain-text clipboard copying.
 */
export function buildRecruiterBriefPreview(
  profile: ProfileSummarySource | null | undefined,
  locale: Locale = 'en',
  inquiryContext?: ContactInquiryContext | null,
  roleFocus?: RecruiterRoleFocus
): RecruiterBriefPreview {
  const resolvedRoleFocus: RecruiterRoleFocus = roleFocus ?? 'frontend-architecture';
  const roleFocusLabel =
    ROLE_FOCUS_LABELS[locale]?.[resolvedRoleFocus] ?? ROLE_FOCUS_LABELS.en[resolvedRoleFocus];

  if (!profile && !inquiryContext) {
    return {
      roleFocus: resolvedRoleFocus,
      roleFocusLabel,
      headline: '',
      location: null,
      focus: null,
      skills: [],
      links: [],
      inquiry: null,
      plainText: '',
    };
  }

  const labels = BRIEF_LABELS[locale] ?? BRIEF_LABELS.en;
  const lines: string[] = [];

  let headline = '';
  let location: string | null = null;
  let focus: string | null = null;
  let skills: string[] = [];
  const links: RecruiterBriefLink[] = [];

  if (profile) {
    const fullName = profile.fullName?.trim() || `${profile.firstName} ${profile.lastName}`.trim();
    const baseHeadline = profile.headline?.trim();
    headline = resolveRoleHeadline(fullName, baseHeadline, roleFocus, locale);

    if (headline) {
      lines.push(headline);
    }

    const resolvedLocation =
      profile.locationDisplay?.trim() ||
      [profile.location?.city, profile.location?.country]
        .filter((part): part is string => Boolean(part?.trim()))
        .join(', ');

    if (resolvedLocation) {
      location = resolvedLocation;
      lines.push(`${labels.location}: ${resolvedLocation}`);
    }

    const fallbackSummary = 'summary' in profile ? profile.summary?.trim() : undefined;
    const baseSummary = profile.valueProposition?.trim() || fallbackSummary;
    focus = resolveRoleFocusSummary(profile, baseSummary, roleFocus, locale);
    if (focus) {
      lines.push(`${labels.focus}: ${focus}`);
    }

    skills = selectRoleFocusedSkills(profile, roleFocus)
      .map((skill) => formatSkillDisplayLabel(skill, locale))
      .filter((skill) => skill.length > 0);
    if (skills.length > 0) {
      lines.push(`${labels.keySkills}: ${skills.join(', ')}`);
    }

    if (profile.linkedInUrl && isSafeHttpUrl(profile.linkedInUrl)) {
      links.push({ id: 'linkedin', label: 'LinkedIn', url: profile.linkedInUrl });
    }
    if (profile.contactInfo?.github && isSafeHttpUrl(profile.contactInfo.github)) {
      links.push({ id: 'github', label: 'GitHub', url: profile.contactInfo.github });
    }
    if (profile.contactInfo?.website && isSafeHttpUrl(profile.contactInfo.website)) {
      links.push({ id: 'website', label: labels.website, url: profile.contactInfo.website });
    }
    links.push({ id: 'portfolio', label: labels.portfolio, url: labels.portfolioUrl });
    links.push({ id: 'cv', label: 'CV (PDF)', url: labels.cvUrl });

    const featuredProjects = selectRoleFocusedFeaturedProjects(profile, roleFocus);
    const seenProjectSlugs = new Set<string>();
    for (const project of featuredProjects) {
      const slug = resolveProjectSlug(project);
      if (!slug || seenProjectSlugs.has(slug)) continue;
      const deepLink = buildProjectDeepLink(labels.portfolioUrl, project, locale);
      if (!deepLink || !isSafeHttpUrl(deepLink)) continue;
      seenProjectSlugs.add(slug);
      links.push({
        id: `project:${slug}`,
        label: project.name.trim(),
        url: deepLink,
      });
    }

    for (const link of links) {
      lines.push(`${link.label}: ${link.url}`);
    }
  }

  let inquiry: RecruiterBriefInquiryPreview | null = null;

  if (inquiryContext) {
    const inquiryLines: string[] = [];
    const projectName = inquiryContext.projectName?.trim();
    const projectCategory = inquiryContext.projectCategory?.trim();
    const heading = projectName
      ? projectCategory
        ? `${labels.inquiryContext}: ${projectName} (${projectCategory})`
        : `${labels.inquiryContext}: ${projectName}`
      : '';
    if (heading) {
      inquiryLines.push(heading);
    }

    const layerParts = [inquiryContext.layerCode?.trim(), inquiryContext.layerTitle?.trim()].filter(
      (part): part is string => Boolean(part)
    );
    const layer = layerParts.length > 0 ? `${labels.layer}: ${layerParts.join(' — ')}` : null;
    if (layer) {
      inquiryLines.push(layer);
    }

    const adrParts = [inquiryContext.adrCode?.trim(), inquiryContext.adrTitle?.trim()].filter(
      (part): part is string => Boolean(part)
    );
    const decision = adrParts.length > 0 ? `${labels.decision}: ${adrParts.join(': ')}` : null;
    if (decision) {
      inquiryLines.push(decision);
    }

    const briefText = inquiryContext.briefText?.trim();
    const context = briefText ? `${labels.inquiryBrief}: ${briefText}` : null;
    if (context) {
      inquiryLines.push(context);
    }

    if (inquiryLines.length > 0) {
      inquiry = {
        heading: heading || labels.inquiryContext,
        layer,
        decision,
        context,
      };
      if (lines.length > 0) {
        lines.push('');
      }
      lines.push(...inquiryLines);
    }
  }

  return {
    roleFocus: resolvedRoleFocus,
    roleFocusLabel,
    headline,
    location,
    focus,
    skills,
    links,
    inquiry,
    plainText: lines.join('\n'),
  };
}

/**
 * Builds a structured plain-text recruiter brief suitable for pasting into
 * ATS notes, hiring threads, or internal emails.
 */
export function buildRecruiterBrief(
  profile: ProfileSummarySource | null | undefined,
  locale: Locale = 'en',
  inquiryContext?: ContactInquiryContext | null,
  roleFocus?: RecruiterRoleFocus
): string {
  return buildRecruiterBriefPreview(profile, locale, inquiryContext, roleFocus).plainText;
}
