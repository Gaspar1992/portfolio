/**
 * Shared LinkedIn date and location normalization helpers used by both
 * sync-linkedin-apify.mjs and import-linkedin-export.mjs.
 */

const ONGOING_TERMS = new Set(['present', 'actualidad', 'presente', 'current']);

const MONTH_MAP = {
  // English
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
  // Spanish
  ene: 1,
  enero: 1,
  febrero: 2,
  marzo: 3,
  abr: 4,
  abril: 4,
  mayo: 5,
  junio: 6,
  julio: 7,
  ago: 8,
  agosto: 8,
  set: 9,
  septiembre: 9,
  setiembre: 9,
  octubre: 10,
  noviembre: 11,
  dic: 12,
  diciembre: 12,
};

function stripAccents(value) {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function isValidCalendarDate(year, month, day) {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return false;
  }
  if (year < 1000 || year > 9999 || month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

function formatIsoDate(year, month = 1, day = 1) {
  if (!isValidCalendarDate(year, month, day)) {
    return null;
  }
  const yyyy = String(year).padStart(4, '0');
  const mm = String(month).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

function resolveMonth(token) {
  if (!token) return null;
  const cleaned = stripAccents(token.toLowerCase()).replace(/\.$/, '').trim();
  return MONTH_MAP[cleaned] ?? null;
}

/**
 * Parses LinkedIn date values into canonical YYYY-MM-DD strings.
 *
 * Supports:
 * - ISO dates (YYYY-MM-DD and YYYY-MM-DDTHH:mm:ss...)
 * - Year-month (YYYY-MM) and year-only (YYYY)
 * - Date instances and structured objects ({ year, month?, day? })
 * - English and Spanish month names with optional dots, accents, or "de" connectors
 *
 * Returns null for empty values, ongoing terms (present, actualidad, presente, current),
 * or invalid/unparseable inputs.
 */
export function parseLinkedInDate(value) {
  if (value === null || value === undefined) return null;

  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    return value.toISOString().slice(0, 10);
  }

  if (typeof value === 'number') {
    if (!Number.isInteger(value) || value < 1000 || value > 9999) return null;
    return formatIsoDate(value, 1, 1);
  }

  if (typeof value === 'object') {
    if (value.year === undefined || value.year === null || value.year === '') {
      return null;
    }
    const year = Number(value.year);
    let month = 1;
    if (value.month !== undefined && value.month !== null && value.month !== '') {
      month =
        typeof value.month === 'string' && Number.isNaN(Number(value.month))
          ? resolveMonth(value.month)
          : Number(value.month);
    }
    const day =
      value.day !== undefined && value.day !== null && value.day !== '' ? Number(value.day) : 1;
    return formatIsoDate(year, month, day);
  }

  if (typeof value !== 'string') return null;

  const trimmed = value.trim();
  if (!trimmed) return null;

  const normalizedTerm = stripAccents(trimmed.toLowerCase());
  if (ONGOING_TERMS.has(normalizedTerm)) return null;

  // ISO date or ISO datetime: YYYY-MM-DD or YYYY-MM-DDT...
  const isoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})(?:$|T)/);
  if (isoMatch) {
    return formatIsoDate(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
  }

  // Year-month: YYYY-MM
  const yearMonthMatch = trimmed.match(/^(\d{4})-(\d{2})$/);
  if (yearMonthMatch) {
    return formatIsoDate(Number(yearMonthMatch[1]), Number(yearMonthMatch[2]), 1);
  }

  // Year-only: YYYY
  const yearOnlyMatch = trimmed.match(/^(\d{4})$/);
  if (yearOnlyMatch) {
    return formatIsoDate(Number(yearOnlyMatch[1]), 1, 1);
  }

  const normalizedText = stripAccents(trimmed).replace(/\s+/g, ' ');

  // Month YYYY or Month. de YYYY (e.g. "Mar 2020", "ene. 2021", "marzo de 2020", "Sept., 2019")
  const monthYearMatch = normalizedText.match(/^([A-Za-z]+\.?)(?:\s+de|,)?\s+(\d{4})$/i);
  if (monthYearMatch) {
    const month = resolveMonth(monthYearMatch[1]);
    if (month !== null) {
      return formatIsoDate(Number(monthYearMatch[2]), month, 1);
    }
  }

  // DD Month YYYY or DD de Month de YYYY (e.g. "15 mar 2020", "15 de marzo de 2020")
  const dayMonthYearMatch = normalizedText.match(
    /^(\d{1,2})\s+(?:de\s+)?([A-Za-z]+\.?)(?:\s+de|,)?\s+(\d{4})$/i
  );
  if (dayMonthYearMatch) {
    const month = resolveMonth(dayMonthYearMatch[2]);
    if (month !== null) {
      return formatIsoDate(Number(dayMonthYearMatch[3]), month, Number(dayMonthYearMatch[1]));
    }
  }

  // Month DD, YYYY (e.g. "Mar 15, 2020", "January 5 2021")
  const monthDayYearMatch = normalizedText.match(/^([A-Za-z]+\.?)\s+(\d{1,2}),?\s+(\d{4})$/i);
  if (monthDayYearMatch) {
    const month = resolveMonth(monthDayYearMatch[1]);
    if (month !== null) {
      return formatIsoDate(Number(monthDayYearMatch[3]), month, Number(monthDayYearMatch[2]));
    }
  }

  return null;
}

function nonEmptyString(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * Normalizes a LinkedIn location (string or structured object) into
 * `{ city, country, countryCode }`.
 *
 * For comma-separated strings:
 * - 1 part:  maps to `city`, preserving `fallback.country`
 * - 2 parts: maps first to `city` and second to `country`
 * - 3+ parts: maps first to `city` and last to `country`
 */
export function normalizeLocation(raw, fallback = {}) {
  const safeFallback = {
    city: nonEmptyString(fallback?.city) ?? null,
    country: nonEmptyString(fallback?.country) ?? null,
    countryCode: nonEmptyString(fallback?.countryCode) ?? null,
  };

  if (!raw) return safeFallback;

  if (typeof raw === 'string') {
    const parts = raw
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean);

    if (parts.length === 0) {
      return safeFallback;
    }

    if (parts.length === 1) {
      return {
        city: parts[0],
        country: safeFallback.country,
        countryCode: safeFallback.countryCode,
      };
    }

    return {
      city: parts[0],
      country: parts[parts.length - 1],
      countryCode: safeFallback.countryCode,
    };
  }

  if (typeof raw === 'object') {
    return {
      city: nonEmptyString(raw.city ?? raw.addressLocality) ?? safeFallback.city,
      country:
        nonEmptyString(raw.country ?? raw.countryName ?? raw.addressCountry) ??
        safeFallback.country,
      countryCode: nonEmptyString(raw.countryCode) ?? safeFallback.countryCode,
    };
  }

  return safeFallback;
}

/**
 * Normalizes a project name into a canonical lowercase hyphenated slug,
 * matching the convention in scripts/generate-llms-txt.mjs.
 */
export function slugifyProjectName(name) {
  if (typeof name !== 'string') return '';
  return stripAccents(name)
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Builds a canonical deterministic project ID (`proj-<slug>`) from a project name.
 */
export function buildDeterministicProjectId(name) {
  const slug = slugifyProjectName(name);
  return `proj-${slug || 'project'}`;
}

/**
 * Allocates a unique project ID within a sync/import batch, appending deterministic
 * numeric suffixes (`-2`, `-3`, ...) when a normalized base ID collides.
 */
export function allocateUniqueProjectId(baseId, usedIds) {
  const normalizedBase =
    typeof baseId === 'string' && baseId.trim().length > 0 ? baseId.trim() : 'proj-project';
  if (!(usedIds instanceof Set)) {
    return normalizedBase;
  }

  let candidate = normalizedBase;
  let suffix = 2;
  while (usedIds.has(candidate)) {
    candidate = `${normalizedBase}-${suffix}`;
    suffix += 1;
  }
  usedIds.add(candidate);
  return candidate;
}
