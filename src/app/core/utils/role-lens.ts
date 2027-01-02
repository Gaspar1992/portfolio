import type { Locale } from '../i18n/ui-copy';

export type RecruiterRoleFocus = 'frontend-architecture' | 'staff-engineering' | 'ai-mcp-systems';

export interface RecruiterRoleOption {
  id: RecruiterRoleFocus;
  label: string;
}

export interface RoleLensProjectCandidate {
  name?: string | null;
  slug?: string | null;
  category?: string | null;
  technologies?: readonly string[] | null;
}

export const DEFAULT_ROLE_FOCUS: RecruiterRoleFocus = 'frontend-architecture';
export const ROLE_FOCUS_QUERY_PARAM = 'focus';

const VALID_ROLE_FOCUSES: ReadonlySet<RecruiterRoleFocus> = new Set([
  'frontend-architecture',
  'staff-engineering',
  'ai-mcp-systems',
]);

export const ROLE_FOCUS_LABELS: Record<Locale, Record<RecruiterRoleFocus, string>> = {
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

export const ROLE_SKILL_PRIORITIES: Record<RecruiterRoleFocus, readonly string[]> = {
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

const ROLE_PROJECT_PATTERNS: Partial<Record<RecruiterRoleFocus, RegExp>> = {
  'ai-mcp-systems': /\b(?:ai|ia|mcps?)\b/i,
  'staff-engineering': /\b(?:platform|plataforma|nx|monorepo|architecture|arquitectura)\b/i,
};

export function normalizeRoleFocus(raw: string | null | undefined): RecruiterRoleFocus | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const normalized = raw.trim().toLowerCase() as RecruiterRoleFocus;
  return VALID_ROLE_FOCUSES.has(normalized) ? normalized : null;
}

export function getRoleFocusOptions(locale: Locale = 'en'): readonly RecruiterRoleOption[] {
  const labels = ROLE_FOCUS_LABELS[locale] ?? ROLE_FOCUS_LABELS.en;
  return [
    { id: 'frontend-architecture', label: labels['frontend-architecture'] },
    { id: 'staff-engineering', label: labels['staff-engineering'] },
    { id: 'ai-mcp-systems', label: labels['ai-mcp-systems'] },
  ];
}

export function getRoleFocusLabel(roleFocus: RecruiterRoleFocus, locale: Locale = 'en'): string {
  return ROLE_FOCUS_LABELS[locale]?.[roleFocus] ?? ROLE_FOCUS_LABELS.en[roleFocus];
}

export function matchesRoleFocusProject(
  project: RoleLensProjectCandidate,
  roleFocus: RecruiterRoleFocus
): boolean {
  const pattern = ROLE_PROJECT_PATTERNS[roleFocus];
  if (!pattern) {
    return false;
  }
  const haystack = [
    project.name ?? '',
    project.slug ?? '',
    project.category ?? '',
    ...(project.technologies ?? []),
  ].join(' ');
  return pattern.test(haystack);
}

export function prioritizeProjectsForRoleFocus<T extends RoleLensProjectCandidate>(
  projects: readonly T[],
  roleFocus?: RecruiterRoleFocus
): T[] {
  if (projects.length <= 1 || !roleFocus || roleFocus === DEFAULT_ROLE_FOCUS) {
    return [...projects];
  }

  const prioritized: T[] = [];
  const remaining: T[] = [];
  for (const project of projects) {
    if (matchesRoleFocusProject(project, roleFocus)) {
      prioritized.push(project);
    } else {
      remaining.push(project);
    }
  }
  return [...prioritized, ...remaining];
}

export function getRoleSkillPriorityIndex(
  skillName: string,
  roleFocus: RecruiterRoleFocus
): number {
  const normalized = skillName.trim().toLowerCase();
  if (!normalized) {
    return -1;
  }
  return ROLE_SKILL_PRIORITIES[roleFocus].indexOf(normalized);
}

export function isPrioritySkillForRoleFocus(
  skillName: string,
  roleFocus: RecruiterRoleFocus
): boolean {
  return getRoleSkillPriorityIndex(skillName, roleFocus) !== -1;
}

export function appendRoleFocusToUrl(
  urlString: string,
  roleFocus: RecruiterRoleFocus | undefined,
  options?: { includeDefault?: boolean }
): string {
  const resolved = roleFocus ?? DEFAULT_ROLE_FOCUS;
  const shouldInclude = resolved !== DEFAULT_ROLE_FOCUS || Boolean(options?.includeDefault);

  try {
    const parsed = new URL(urlString);
    if (shouldInclude) {
      parsed.searchParams.set(ROLE_FOCUS_QUERY_PARAM, resolved);
    } else {
      parsed.searchParams.delete(ROLE_FOCUS_QUERY_PARAM);
    }
    return parsed.toString();
  } catch {
    return urlString;
  }
}
