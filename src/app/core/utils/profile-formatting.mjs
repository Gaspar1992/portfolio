/**
 * Shared UTC date, career start year, and location display formatting helpers.
 * Pure dependency-free ESM so both Angular app code and Node.js build scripts
 * produce identical, timezone-independent output.
 */

/**
 * Parses a date string and returns its UTC year, or null if missing/invalid.
 *
 * @param {string | null | undefined} dateStr
 * @returns {number | null}
 */
export function parseValidUtcYear(dateStr) {
  if (!dateStr || typeof dateStr !== 'string') {
    return null;
  }
  const trimmed = dateStr.trim();
  if (!trimmed) {
    return null;
  }
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? null : parsed.getUTCFullYear();
}

/**
 * Formats an ISO date string as "Mon YYYY" in UTC (e.g. "Jul 2022"),
 * returning "Present" when isCurrent is true and "" for missing/invalid input.
 *
 * @param {string | null | undefined} iso
 * @param {boolean} [isCurrent=false]
 * @returns {string}
 */
export function formatUtcMonthYear(iso, isCurrent = false) {
  if (isCurrent) {
    return 'Present';
  }
  if (!iso || typeof iso !== 'string') {
    return '';
  }
  const trimmed = iso.trim();
  if (!trimmed) {
    return '';
  }
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return '';
  }
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

/**
 * Computes the earliest valid UTC career start year across all experience entries.
 *
 * @param {readonly { startDate?: string | null }[] | null | undefined} experience
 * @param {string} [fallback='2017']
 * @returns {string}
 */
export function getCareerStartYear(experience, fallback = '2017') {
  if (!Array.isArray(experience) || experience.length === 0) {
    return String(fallback);
  }

  const validYears = experience
    .map((exp) => parseValidUtcYear(exp?.startDate))
    .filter((year) => year !== null);

  if (validYears.length === 0) {
    return String(fallback);
  }

  return String(Math.min(...validYears));
}

/**
 * Formats a profile's display location, preferring trimmed locationDisplay and
 * falling back to joining non-empty location.city and location.country with ", ".
 *
 * @param {{ locationDisplay?: string | null, location?: { city?: string | null, country?: string | null } | null } | null | undefined} profile
 * @returns {string}
 */
export function formatLocationDisplay(profile) {
  if (!profile || typeof profile !== 'object') {
    return '';
  }

  const customDisplay =
    typeof profile.locationDisplay === 'string' ? profile.locationDisplay.trim() : '';
  if (customDisplay) {
    return customDisplay;
  }

  const parts = [profile.location?.city, profile.location?.country]
    .map((part) => (typeof part === 'string' ? part.trim() : ''))
    .filter(Boolean);

  return parts.join(', ');
}

export const ARCHITECT_TITLE_REGEX = /\b(?:architect|arquitect[oa])\b/i;

/**
 * Returns true when a role title matches an architect role in English or Spanish.
 *
 * @param {string | null | undefined} title
 * @returns {boolean}
 */
export function isArchitectRoleTitle(title) {
  return typeof title === 'string' && ARCHITECT_TITLE_REGEX.test(title);
}
