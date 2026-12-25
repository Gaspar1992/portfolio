import type { LinkedInProfile } from '../schemas/profile.schema';
import { isSafeHttpUrl } from './url-validation.mjs';

export interface HeroProofMetric {
  id: 'experience-years' | 'architect-since' | 'featured-productions';
  value: string;
  label: string;
}

const PORTFOLIO_URL = 'https://gaspar1992.github.io/portfolio/';
const CV_URL = 'https://gaspar1992.github.io/portfolio/cv-gaspar-rodriguez.pdf';

function parseStartYear(dateStr: string | null | undefined): number | null {
  if (!dateStr || typeof dateStr !== 'string' || !dateStr.trim()) {
    return null;
  }
  const parsed = new Date(dateStr);
  return Number.isNaN(parsed.getTime()) ? null : parsed.getUTCFullYear();
}

/**
 * Computes hero proof metrics strictly from merged profile data without
 * inventing values when underlying experience or project data is absent.
 */
export function computeHeroProofMetrics(
  profile: LinkedInProfile | null | undefined,
  referenceDate: Date = new Date()
): HeroProofMetric[] {
  if (!profile) {
    return [];
  }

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
      label: 'Years Experience',
    });
  }

  const architectYears = experience
    .filter((exp) => typeof exp.title === 'string' && /architect/i.test(exp.title))
    .map((exp) => parseStartYear(exp.startDate))
    .filter((year): year is number => year !== null);

  if (architectYears.length > 0) {
    const architectSince = Math.min(...architectYears);
    metrics.push({
      id: 'architect-since',
      value: String(architectSince),
      label: 'Architect Since',
    });
  }

  const projects = Array.isArray(profile.projects) ? profile.projects : [];
  const featuredCount = projects.filter((proj) => proj.featured === true).length;
  if (featuredCount > 0) {
    metrics.push({
      id: 'featured-productions',
      value: String(featuredCount),
      label: 'Featured Productions',
    });
  }

  return metrics;
}

/**
 * Builds a structured plain-text recruiter brief suitable for pasting into
 * ATS notes, hiring threads, or internal emails.
 */
export function buildRecruiterBrief(profile: LinkedInProfile | null | undefined): string {
  if (!profile) {
    return '';
  }

  const lines: string[] = [];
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
    lines.push(`Location: ${location}`);
  }

  const summary = profile.valueProposition?.trim() || profile.summary?.trim();
  if (summary) {
    lines.push(`Focus: ${summary}`);
  }

  const keySkills =
    profile.featuredSkills && profile.featuredSkills.length > 0
      ? profile.featuredSkills
      : (profile.skills ?? [])
          .filter((skill) => skill.expert)
          .slice(0, 6)
          .map((skill) => skill.name);

  const normalizedSkills = keySkills
    .map((skill) => skill.trim())
    .filter((skill) => skill.length > 0);

  if (normalizedSkills.length > 0) {
    lines.push(`Key Skills: ${normalizedSkills.join(', ')}`);
  }

  const verifiedLinks: string[] = [];
  if (profile.linkedInUrl && isSafeHttpUrl(profile.linkedInUrl)) {
    verifiedLinks.push(`LinkedIn: ${profile.linkedInUrl}`);
  }
  if (profile.contactInfo?.github && isSafeHttpUrl(profile.contactInfo.github)) {
    verifiedLinks.push(`GitHub: ${profile.contactInfo.github}`);
  }
  if (profile.contactInfo?.website && isSafeHttpUrl(profile.contactInfo.website)) {
    verifiedLinks.push(`Website: ${profile.contactInfo.website}`);
  }
  verifiedLinks.push(`Portfolio: ${PORTFOLIO_URL}`);
  verifiedLinks.push(`CV (PDF): ${CV_URL}`);

  if (verifiedLinks.length > 0) {
    lines.push(...verifiedLinks);
  }

  return lines.join('\n');
}
