import type { Locale } from '../i18n/ui-copy';
import type { LinkedInProfile, ProfileShell } from '../schemas/profile.schema';
import type { ContactInquiryContext } from '../services/contact-context.service';
import { formatSkillDisplayLabel } from './skill-display-labels.mjs';
import { isSafeHttpUrl } from './url-validation.mjs';

export type ProfileSummarySource = ProfileShell | LinkedInProfile;

export interface HeroProofMetric {
  id: 'experience-years' | 'architect-since' | 'featured-productions';
  value: string;
  label: string;
}

const PORTFOLIO_URL_EN = 'https://gaspar1992.github.io/portfolio/';
const PORTFOLIO_URL_ES = 'https://gaspar1992.github.io/portfolio/?lang=es';
const CV_URL_EN = 'https://gaspar1992.github.io/portfolio/cv-gaspar-rodriguez.pdf';
const CV_URL_ES = 'https://gaspar1992.github.io/portfolio/cv-gaspar-rodriguez-es.pdf';

export function getPortfolioUrl(locale: Locale = 'en'): string {
  return locale === 'es' ? PORTFOLIO_URL_ES : PORTFOLIO_URL_EN;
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
    portfolioUrl: string;
    cvUrl: string;
    inquiryContext: string;
    layer: string;
    decision: string;
    inquiryBrief: string;
  }
> = {
  en: {
    yearsExperience: 'Years Experience',
    architectSince: 'Architect Since',
    featuredProductions: 'Featured Productions',
    location: 'Location',
    focus: 'Focus',
    keySkills: 'Key Skills',
    website: 'Website',
    portfolioUrl: PORTFOLIO_URL_EN,
    cvUrl: CV_URL_EN,
    inquiryContext: 'Architecture Inquiry',
    layer: 'Layer',
    decision: 'Decision',
    inquiryBrief: 'Context',
  },
  es: {
    yearsExperience: 'Años de experiencia',
    architectSince: 'Arquitecto desde',
    featuredProductions: 'Proyectos destacados',
    location: 'Ubicación',
    focus: 'Enfoque',
    keySkills: 'Habilidades clave',
    website: 'Web',
    portfolioUrl: PORTFOLIO_URL_ES,
    cvUrl: CV_URL_ES,
    inquiryContext: 'Consulta de Arquitectura',
    layer: 'Capa',
    decision: 'Decisión',
    inquiryBrief: 'Contexto',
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

  const labels = BRIEF_LABELS[locale] ?? BRIEF_LABELS.en;
  const metrics: HeroProofMetric[] = [];

  if (isProfileShell(profile)) {
    if (profile.careerStartYear !== null) {
      const totalYears = Math.max(1, referenceDate.getUTCFullYear() - profile.careerStartYear);
      metrics.push({
        id: 'experience-years',
        value: `${totalYears}+`,
        label: labels.yearsExperience,
      });
    }

    if (profile.architectSince !== null) {
      metrics.push({
        id: 'architect-since',
        value: String(profile.architectSince),
        label: labels.architectSince,
      });
    }

    if (profile.featuredProjectsCount > 0) {
      metrics.push({
        id: 'featured-productions',
        value: String(profile.featuredProjectsCount),
        label: labels.featuredProductions,
      });
    }

    return metrics;
  }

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
    .filter(
      (exp) => typeof exp.title === 'string' && /\b(?:architect|arquitect[oa])\b/i.test(exp.title)
    )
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
  const featuredCount = projects.filter((proj) => proj.featured === true).length;
  if (featuredCount > 0) {
    metrics.push({
      id: 'featured-productions',
      value: String(featuredCount),
      label: labels.featuredProductions,
    });
  }

  return metrics;
}

/**
 * Builds a structured plain-text recruiter brief suitable for pasting into
 * ATS notes, hiring threads, or internal emails.
 */
export function buildRecruiterBrief(
  profile: ProfileSummarySource | null | undefined,
  locale: Locale = 'en',
  inquiryContext?: ContactInquiryContext | null
): string {
  if (!profile && !inquiryContext) {
    return '';
  }

  const labels = BRIEF_LABELS[locale] ?? BRIEF_LABELS.en;
  const lines: string[] = [];

  if (profile) {
    const fullName = profile.fullName?.trim() || `${profile.firstName} ${profile.lastName}`.trim();
    const headline = profile.headline?.trim();

    if (fullName && headline) {
      lines.push(`${fullName} — ${headline}`);
    } else if (fullName) {
      lines.push(fullName);
    }

    const location =
      profile.locationDisplay?.trim() ||
      [profile.location?.city, profile.location?.country]
        .filter((part): part is string => Boolean(part?.trim()))
        .join(', ');

    if (location) {
      lines.push(`${labels.location}: ${location}`);
    }

    const fallbackSummary = 'summary' in profile ? profile.summary?.trim() : undefined;
    const summary = profile.valueProposition?.trim() || fallbackSummary;
    if (summary) {
      lines.push(`${labels.focus}: ${summary}`);
    }

    const keySkills =
      profile.featuredSkills && profile.featuredSkills.length > 0
        ? profile.featuredSkills
        : 'skills' in profile
          ? (profile.skills ?? [])
              .filter((skill) => skill.expert)
              .slice(0, 6)
              .map((skill) => skill.name)
          : [];

    const normalizedSkills = keySkills
      .map((skill) => formatSkillDisplayLabel(skill, locale))
      .filter((skill) => skill.length > 0);

    if (normalizedSkills.length > 0) {
      lines.push(`${labels.keySkills}: ${normalizedSkills.join(', ')}`);
    }

    const verifiedLinks: string[] = [];
    if (profile.linkedInUrl && isSafeHttpUrl(profile.linkedInUrl)) {
      verifiedLinks.push(`LinkedIn: ${profile.linkedInUrl}`);
    }
    if (profile.contactInfo?.github && isSafeHttpUrl(profile.contactInfo.github)) {
      verifiedLinks.push(`GitHub: ${profile.contactInfo.github}`);
    }
    if (profile.contactInfo?.website && isSafeHttpUrl(profile.contactInfo.website)) {
      verifiedLinks.push(`${labels.website}: ${profile.contactInfo.website}`);
    }
    verifiedLinks.push(`Portfolio: ${labels.portfolioUrl}`);
    verifiedLinks.push(`CV (PDF): ${labels.cvUrl}`);

    if (verifiedLinks.length > 0) {
      lines.push(...verifiedLinks);
    }
  }

  if (inquiryContext) {
    const inquiryLines: string[] = [];
    const projectName = inquiryContext.projectName?.trim();
    const projectCategory = inquiryContext.projectCategory?.trim();
    if (projectName) {
      inquiryLines.push(
        projectCategory
          ? `${labels.inquiryContext}: ${projectName} (${projectCategory})`
          : `${labels.inquiryContext}: ${projectName}`
      );
    }

    const layerParts = [inquiryContext.layerCode?.trim(), inquiryContext.layerTitle?.trim()].filter(
      (part): part is string => Boolean(part)
    );
    if (layerParts.length > 0) {
      inquiryLines.push(`${labels.layer}: ${layerParts.join(' — ')}`);
    }

    const adrParts = [inquiryContext.adrCode?.trim(), inquiryContext.adrTitle?.trim()].filter(
      (part): part is string => Boolean(part)
    );
    if (adrParts.length > 0) {
      inquiryLines.push(`${labels.decision}: ${adrParts.join(': ')}`);
    }

    const briefText = inquiryContext.briefText?.trim();
    if (briefText) {
      inquiryLines.push(`${labels.inquiryBrief}: ${briefText}`);
    }

    if (inquiryLines.length > 0) {
      if (lines.length > 0) {
        lines.push('');
      }
      lines.push(...inquiryLines);
    }
  }

  return lines.join('\n');
}
