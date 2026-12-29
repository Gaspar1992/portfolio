export declare const SKILL_ALIASES: Readonly<Record<string, string>>;
export declare const CANONICAL_SKILL_LABELS: Readonly<Record<string, string>>;
export declare const SPANISH_SKILL_LABELS: Readonly<Record<string, string>>;

export declare function normalizeSkillName(raw: string): string;
export declare function normalizeSkillDisplayLabel(raw: string): string;
export declare function formatSkillDisplayLabel(raw: string, locale?: 'en' | 'es'): string;
