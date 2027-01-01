export interface SkillScoreCandidate {
  name: string;
  count: number;
  totalYears: number;
  lastYear: number;
  isCurrent: boolean;
  isExpert: boolean;
  isHeadliner: boolean;
}

export declare const HEADLINER_COUNT: number;
export declare const SKILL_ALIASES: Readonly<Record<string, string>>;
export declare const SKILL_TAXONOMY_ALIASES: Readonly<Record<string, readonly string[]>>;
export declare const CANONICAL_SKILL_LABELS: Readonly<Record<string, string>>;
export declare const SPANISH_SKILL_LABELS: Readonly<Record<string, string>>;
export declare const GENERIC_PODIUM_SKILLS: ReadonlySet<string>;
export declare const SKILL_PRIORITY_WEIGHTS: Readonly<Record<string, number>>;

export declare function normalizeSkillName(raw: string): string;
export declare function resolveSkillEvidenceKeys(raw: string): string[];
export declare function normalizeSkillDisplayLabel(raw: string): string;
export declare function formatSkillDisplayLabel(raw: string, locale?: 'en' | 'es'): string;
export declare function isFeaturedProject(
  project: { readonly featured?: boolean | null } | null | undefined
): boolean;
export declare function isGenericSkill(name: string): boolean;
export declare function getSkillPriority(name: string): number;
export declare function sortSkillsByPriority(skills: readonly string[]): string[];
export declare function compareHeadlinerSkills(
  a: Pick<SkillScoreCandidate, 'name' | 'count' | 'totalYears'>,
  b: Pick<SkillScoreCandidate, 'name' | 'count' | 'totalYears'>
): number;
export declare function compareExpertSkills(
  a: Pick<SkillScoreCandidate, 'name' | 'count' | 'totalYears'>,
  b: Pick<SkillScoreCandidate, 'name' | 'count' | 'totalYears'>
): number;
export declare function markHeadliners<T extends SkillScoreCandidate>(
  scored: readonly T[],
  maxCount?: number
): T[];
export declare function getFirstParagraph(description: string | null | undefined): string;
export declare function getAchievements(description: string | null | undefined): string[];
