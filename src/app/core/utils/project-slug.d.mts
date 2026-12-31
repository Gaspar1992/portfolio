export interface ProjectSlugInput {
  id?: string | null;
  name?: string | null;
  slug?: string | null;
  url?: string | null;
}

export function slugifyHashSegment(raw: string): string;
export function resolveProjectSlug(project: ProjectSlugInput | null | undefined): string;
