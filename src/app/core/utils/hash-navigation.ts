import type { ProfileProject } from '../schemas/profile.schema';

export type HashParamValue = string | null | undefined;
export type HashParamInput = Readonly<Record<string, HashParamValue>>;

export interface ParsedSectionHash {
  sectionId: string;
  subPath: string | null;
  params: Record<string, string>;
}

/**
 * Normalizes a hash parameter map, keeping only trimmed non-empty keys and values.
 */
export function normalizeHashParams(params?: HashParamInput | null): Record<string, string> {
  if (!params) return {};
  const normalized: Record<string, string> = {};
  for (const [rawKey, rawValue] of Object.entries(params)) {
    const key = rawKey.trim();
    if (!key || rawValue === null || rawValue === undefined) continue;
    const value = String(rawValue).trim();
    if (!value) continue;
    normalized[key] = value;
  }
  return normalized;
}

/**
 * Shallow equality check for normalized hash parameter records.
 */
export function areHashParamsEqual(
  a: Readonly<Record<string, string>>,
  b: Readonly<Record<string, string>>
): boolean {
  const keysA = Object.keys(a);
  const keysB = Object.keys(b);
  if (keysA.length !== keysB.length) return false;
  for (const key of keysA) {
    if (a[key] !== b[key]) return false;
  }
  return true;
}

/**
 * Parses a URL hash fragment in the unified format `#sectionId[/subPath][?k=v&...]`.
 */
export function parseSectionHash(rawHash: string | undefined): ParsedSectionHash | null {
  const cleaned = rawHash?.replace(/^#/, '').trim();
  if (!cleaned) return null;

  const queryIndex = cleaned.indexOf('?');
  const pathPart = (queryIndex === -1 ? cleaned : cleaned.slice(0, queryIndex)).trim();
  const queryPart = queryIndex === -1 ? '' : cleaned.slice(queryIndex + 1).trim();

  if (!pathPart) return null;

  const slashIndex = pathPart.indexOf('/');
  let sectionId: string;
  let subPath: string | null = null;

  if (slashIndex === -1) {
    sectionId = pathPart;
  } else {
    sectionId = pathPart.slice(0, slashIndex).trim();
    const rawSubPath = pathPart
      .slice(slashIndex + 1)
      .replace(/^\/+/, '')
      .trim();
    subPath = rawSubPath.length > 0 ? rawSubPath : null;
  }

  if (!sectionId) return null;

  const params: Record<string, string> = {};
  if (queryPart) {
    const searchParams = new URLSearchParams(queryPart);
    searchParams.forEach((rawValue, rawKey) => {
      const key = rawKey.trim();
      const value = rawValue.trim();
      if (key && value) {
        params[key] = value;
      }
    });
  }

  return { sectionId, subPath, params };
}

/**
 * Serializes `#sectionId[/subPath][?k=v&...]` deterministically using native `URLSearchParams`.
 */
export function formatSectionHash(
  sectionId: string,
  subPath?: string | null,
  params?: HashParamInput | null
): string {
  const cleanSection = sectionId.replace(/^#/, '').trim();
  if (!cleanSection) return '';

  const normalizedSubPath = subPath?.replace(/^\/+/, '').trim() || null;
  const normalizedParams = normalizeHashParams(params);
  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(normalizedParams)) {
    searchParams.set(key, value);
  }
  const query = searchParams.toString();

  const base = normalizedSubPath ? `#${cleanSection}/${normalizedSubPath}` : `#${cleanSection}`;
  return query ? `${base}?${query}` : base;
}

/**
 * Converts a display string into a deterministic ASCII kebab-case hash segment.
 */
export function slugifyHashSegment(raw: string): string {
  if (!raw) return '';
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Resolves a stable slug for any featured or archived project.
 */
export function resolveProjectSlug(project: Pick<ProfileProject, 'id' | 'name' | 'slug'>): string {
  const explicit = project.slug?.trim();
  if (explicit) return explicit.toLowerCase();
  const fromName = slugifyHashSegment(project.name);
  return fromName || project.id.toLowerCase();
}
