import type { Locale } from '../i18n/ui-copy';
import type { ProfileShell } from '../schemas/profile.schema';

export interface HeroProofMetric {
  id: 'experience-years' | 'architect-since' | 'featured-productions';
  value: string;
  label: string;
}

export const HERO_PROOF_METRIC_LABELS: Record<
  Locale,
  {
    yearsExperience: string;
    architectSince: string;
    featuredProductions: string;
  }
> = {
  en: {
    yearsExperience: 'Years Experience',
    architectSince: 'Architect Since',
    featuredProductions: 'Featured Productions',
  },
  es: {
    yearsExperience: 'Años de experiencia',
    architectSince: 'Arquitecto desde',
    featuredProductions: 'Proyectos destacados',
  },
};

/**
 * Computes hero proof metrics from precomputed ProfileShell scalars without
 * pulling the full recruiter-brief module graph into the initial bundle.
 */
export function computeShellHeroProofMetrics(
  profile: ProfileShell | null | undefined,
  referenceDate: Date = new Date(),
  locale: Locale = 'en'
): HeroProofMetric[] {
  if (!profile) {
    return [];
  }

  const labels = HERO_PROOF_METRIC_LABELS[locale] ?? HERO_PROOF_METRIC_LABELS.en;
  const metrics: HeroProofMetric[] = [];

  if (typeof profile.careerStartYear === 'number') {
    const totalYears = Math.max(1, referenceDate.getUTCFullYear() - profile.careerStartYear);
    metrics.push({
      id: 'experience-years',
      value: `${totalYears}+`,
      label: labels.yearsExperience,
    });
  }

  if (typeof profile.architectSince === 'number') {
    metrics.push({
      id: 'architect-since',
      value: String(profile.architectSince),
      label: labels.architectSince,
    });
  }

  if (typeof profile.featuredProjectsCount === 'number' && profile.featuredProjectsCount > 0) {
    metrics.push({
      id: 'featured-productions',
      value: String(profile.featuredProjectsCount),
      label: labels.featuredProductions,
    });
  }

  return metrics;
}
