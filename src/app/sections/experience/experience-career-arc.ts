import type { CareerStage, Locale, ProfileExperience } from '@core';

export type CareerStageFilter = 'all' | CareerStage;

export interface CareerArcSegment {
  readonly stage: CareerStage;
  readonly actNumeral: 'III' | 'II' | 'I';
  readonly count: number;
  readonly months: number;
  readonly yearsFormatted: string;
  readonly percentage: number;
  readonly startYear: number | null;
  readonly endYear: number | null;
  readonly isCurrent: boolean;
  readonly rangeLabel: string;
}

export interface CareerArcTake {
  readonly id: string;
  readonly takeNumber: string;
  readonly shortCompany: string;
  readonly fullLabel: string;
  readonly stage: CareerStage;
}

export interface CareerArcModel {
  readonly totalRoles: number;
  readonly totalMonths: number;
  readonly rangeLabel: string;
  readonly segments: readonly CareerArcSegment[];
  readonly takes: readonly CareerArcTake[];
}

const ORDERED_STAGES: readonly { stage: CareerStage; actNumeral: 'III' | 'II' | 'I' }[] = [
  { stage: 'architecture', actNumeral: 'III' },
  { stage: 'engineering', actNumeral: 'II' },
  { stage: 'foundations', actNumeral: 'I' },
];

const ARCHITECT_ROLE_REGEX = /\b(?:architect|arquitect[oa]|principal|staff)\b/i;
const ARCHITECT_CONTEXT_REGEX = /\bfront[- ]?end\s+architect\b|\barquitect[oa]\s+front[- ]?end\b/i;
const FOUNDATIONS_ROLE_REGEX =
  /\b(?:intern|internship|becari[oa]|pr[áa]cticas|junior|analyst\s*-\s*programmer|analista\s*-\s*programador|web\s+developer|desarrollador\s+web)\b/i;

function parseUtcYearMonth(
  dateStr: string | null | undefined
): { year: number; month: number } | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const trimmed = dateStr.trim();
  if (!trimmed) return null;
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return {
    year: parsed.getUTCFullYear(),
    month: parsed.getUTCMonth(),
  };
}

/**
 * Resolves a role's career stage from explicit editorial metadata with a
 * deterministic fallback based on title, employment type, and narrative.
 */
export function resolveCareerStage(exp: ProfileExperience): CareerStage {
  if (
    exp.careerStage === 'architecture' ||
    exp.careerStage === 'engineering' ||
    exp.careerStage === 'foundations'
  ) {
    return exp.careerStage;
  }

  const title = exp.title ?? '';
  const description = exp.description ?? '';
  const summary = exp.summary ?? '';
  const employmentType = exp.employmentType ?? '';

  if (
    ARCHITECT_ROLE_REGEX.test(title) ||
    ARCHITECT_CONTEXT_REGEX.test(description) ||
    ARCHITECT_CONTEXT_REGEX.test(summary)
  ) {
    return 'architecture';
  }

  if (FOUNDATIONS_ROLE_REGEX.test(title) || FOUNDATIONS_ROLE_REGEX.test(employmentType)) {
    return 'foundations';
  }

  return 'engineering';
}

/**
 * Computes a role's duration in UTC months using startDate, endDate, and isCurrent.
 */
export function computeRoleDurationMonths(exp: ProfileExperience, now: Date = new Date()): number {
  const start = parseUtcYearMonth(exp.startDate);
  if (!start) return 1;

  const end =
    exp.isCurrent || !exp.endDate
      ? { year: now.getUTCFullYear(), month: now.getUTCMonth() }
      : parseUtcYearMonth(exp.endDate);

  if (!end) return 1;

  const diff = (end.year - start.year) * 12 + (end.month - start.month);
  return Math.max(1, diff);
}

/**
 * Formats a compact company label for take-jump chips (e.g. "Teralco (CONVOTIS Iberia)" -> "Teralco").
 */
export function abbreviateCompanyName(company: string | null | undefined): string {
  const raw = (company ?? '').trim();
  if (!raw) return '';

  const withoutParens = raw.replace(/\s*\([^)]*\)\s*/g, ' ').trim();
  const withoutRegion = withoutParens.replace(/\s+(?:España|Spain|Iberia)$/i, '').trim();
  const withoutPrefix = withoutRegion.replace(/^Grupo\s+/i, '').trim();
  const candidate = withoutPrefix || withoutParens || raw;

  if (candidate.length <= 14) {
    return candidate;
  }

  const firstWord = candidate.split(/\s+/)[0];
  return firstWord || candidate.slice(0, 14);
}

function formatCompactYearRange(
  startYear: number | null,
  endYear: number | null,
  isCurrent: boolean,
  nowLabel: string
): string {
  if (startYear === null) return isCurrent ? nowLabel : '';
  if (isCurrent) return `${startYear}–${nowLabel}`;
  if (endYear === null || endYear === startYear) return String(startYear);

  const sameCentury = Math.floor(startYear / 100) === Math.floor(endYear / 100);
  const endDisplay = sameCentury ? String(endYear).slice(-2) : String(endYear);
  return `${startYear}–${endDisplay}`;
}

function formatHeaderYearRange(
  startYear: number | null,
  endYear: number | null,
  isCurrent: boolean,
  presentLabel: string
): string {
  if (startYear === null) return isCurrent ? presentLabel : '';
  if (isCurrent) return `${startYear}–${presentLabel}`;
  if (endYear === null || endYear === startYear) return String(startYear);
  return `${startYear}–${endYear}`;
}

/**
 * Builds the 35mm career arc summary, proportional 3-act segments, and take-jump strip.
 */
export function buildCareerArcModel(
  experiences: readonly ProfileExperience[],
  locale: Locale,
  now: Date = new Date()
): CareerArcModel {
  const nowLabel = locale === 'es' ? 'HOY' : 'NOW';
  const presentLabel = locale === 'es' ? 'ACTUALIDAD' : 'PRESENT';

  const stageBuckets = new Map<
    CareerStage,
    {
      count: number;
      months: number;
      startYears: number[];
      endYears: number[];
      isCurrent: boolean;
    }
  >();

  for (const { stage } of ORDERED_STAGES) {
    stageBuckets.set(stage, {
      count: 0,
      months: 0,
      startYears: [],
      endYears: [],
      isCurrent: false,
    });
  }

  const allStartYears: number[] = [];
  const allEndYears: number[] = [];
  let anyCurrent = false;

  const takes: CareerArcTake[] = experiences.map((exp, index) => {
    const stage = resolveCareerStage(exp);
    const months = computeRoleDurationMonths(exp, now);
    const start = parseUtcYearMonth(exp.startDate);
    const end =
      exp.isCurrent || !exp.endDate
        ? { year: now.getUTCFullYear(), month: now.getUTCMonth() }
        : parseUtcYearMonth(exp.endDate);

    const bucket = stageBuckets.get(stage);
    if (bucket) {
      bucket.count += 1;
      bucket.months += months;
      if (start) {
        bucket.startYears.push(start.year);
        allStartYears.push(start.year);
      }
      if (end) {
        bucket.endYears.push(end.year);
        allEndYears.push(end.year);
      }
      if (exp.isCurrent) {
        bucket.isCurrent = true;
        anyCurrent = true;
      }
    }

    const takeNumber = String(index + 1).padStart(2, '0');
    const shortCompany = abbreviateCompanyName(exp.company) || exp.title;
    return {
      id: exp.id,
      takeNumber,
      shortCompany,
      fullLabel: exp.company ? `${exp.title} (${exp.company})` : exp.title,
      stage,
    };
  });

  const totalMonths = Array.from(stageBuckets.values()).reduce((sum, b) => sum + b.months, 0);

  const segments: CareerArcSegment[] = ORDERED_STAGES.map(({ stage, actNumeral }) => {
    const bucket = stageBuckets.get(stage)!;
    const startYear = bucket.startYears.length > 0 ? Math.min(...bucket.startYears) : null;
    const endYear = bucket.endYears.length > 0 ? Math.max(...bucket.endYears) : null;
    const years = bucket.months / 12;
    const percentage = totalMonths > 0 ? Math.round((bucket.months / totalMonths) * 1000) / 10 : 0;

    return {
      stage,
      actNumeral,
      count: bucket.count,
      months: bucket.months,
      yearsFormatted: years.toFixed(1),
      percentage,
      startYear,
      endYear,
      isCurrent: bucket.isCurrent,
      rangeLabel: formatCompactYearRange(startYear, endYear, bucket.isCurrent, nowLabel),
    };
  }).filter((segment) => segment.count > 0);

  const careerStartYear = allStartYears.length > 0 ? Math.min(...allStartYears) : null;
  const careerEndYear = allEndYears.length > 0 ? Math.max(...allEndYears) : null;

  return {
    totalRoles: experiences.length,
    totalMonths,
    rangeLabel: formatHeaderYearRange(careerStartYear, careerEndYear, anyCurrent, presentLabel),
    segments,
    takes,
  };
}
