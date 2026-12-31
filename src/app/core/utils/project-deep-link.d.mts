export interface ProjectSlugInput {
  id?: string | null;
  name?: string | null;
  slug?: string | null;
  url?: string | null;
}

export function slugifyHashSegment(raw: string): string;
export function resolveProjectSlug(project: ProjectSlugInput | null | undefined): string;
export function buildProjectDeepLink(
  baseUrl: string | null | undefined,
  projectOrSlug: ProjectSlugInput | string | null | undefined,
  locale?: string
): string | null;
export function resolveProjectUrl(
  project: ProjectSlugInput | null | undefined,
  baseUrl: string | null | undefined,
  locale?: string
): string | null;
