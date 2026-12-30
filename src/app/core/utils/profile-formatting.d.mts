export interface ProfileLocationLike {
  city?: string | null;
  country?: string | null;
}

export interface ProfileLocationSource {
  locationDisplay?: string | null;
  location?: ProfileLocationLike | null;
}

export interface CareerExperienceLike {
  startDate?: string | null;
}

export declare function parseValidUtcYear(dateStr: string | null | undefined): number | null;
export declare function formatUtcMonthYear(
  iso: string | null | undefined,
  isCurrent?: boolean
): string;
export declare function getCareerStartYear(
  experience: readonly CareerExperienceLike[] | null | undefined,
  fallback?: string
): string;
export declare function formatLocationDisplay(
  profile: ProfileLocationSource | null | undefined
): string;
export declare const ARCHITECT_TITLE_REGEX: RegExp;
export declare function isArchitectRoleTitle(title: string | null | undefined): boolean;
