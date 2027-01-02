/**
 * Pure, runtime-agnostic LinkedIn Apify sync validation, mapping, freshness,
 * and reporting logic. Shared by scripts/sync-linkedin-apify.mjs and Vitest unit tests.
 */

import { findOrphanedEditorialKeys } from '../src/app/core/utils/profile-merge.mjs';
import { sanitizeSyncedProfile } from '../src/app/core/utils/profile-sanitizer.mjs';
import {
  allocateUniqueProjectId,
  buildDeterministicProjectId,
  normalizeLocation as normalizeLocationCore,
  parseLinkedInDate,
} from './linkedin-normalizers.mjs';

export const DEFAULT_MAX_PROFILE_AGE_DAYS = 45;
export const ALERT_ISSUE_TITLE = '[Alert] LinkedIn profile sync failed or stale';
export const ALERT_ISSUE_MARKER = '<!-- linkedin-sync-alert -->';

export const TRACKED_FIELDS = [
  'firstName',
  'lastName',
  'fullName',
  'headline',
  'summary',
  'industry',
  'location',
  'experience',
  'education',
  'skills',
  'certifications',
  'projects',
  'languages',
  'honors',
];

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function cleanString(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

export function sanitizeSecret(text, secret) {
  if (typeof text !== 'string') return '';
  if (!secret || typeof secret !== 'string') return text;
  const trimmed = secret.trim();
  if (!trimmed) return text;
  const encoded = encodeURIComponent(trimmed);
  return text.split(trimmed).join('[REDACTED]').split(encoded).join('[REDACTED]');
}

const DEFAULT_MAX_DIAGNOSTIC_LENGTH = 300;

function stringifyDiagnosticInput(value) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') {
    return String(value);
  }
  try {
    const serialized = JSON.stringify(value);
    return typeof serialized === 'string' ? serialized : String(value);
  } catch {
    return String(value);
  }
}

export function sanitizeDiagnosticText(text, maxLength = DEFAULT_MAX_DIAGNOSTIC_LENGTH) {
  const raw = stringifyDiagnosticInput(text);
  if (!raw) return '';

  const normalized = raw
    // biome-ignore lint/suspicious/noControlCharactersInRegex: intentionally stripping ASCII control characters from untrusted diagnostics
    .replace(/[\u0000-\u001f\u007f\u2028\u2029]/g, ' ')
    .replace(/`+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!normalized) return '';

  const limit =
    Number.isFinite(maxLength) && maxLength > 0
      ? Math.floor(maxLength)
      : DEFAULT_MAX_DIAGNOSTIC_LENGTH;

  if (normalized.length <= limit) return normalized;
  if (limit <= 3) return normalized.slice(0, limit);
  return `${normalized.slice(0, limit - 3).trimEnd()}...`;
}

export function wrapInCodeFence(text, language = 'text') {
  const content = typeof text === 'string' ? text : String(text ?? '');
  let maxFenceRun = 0;
  for (const match of content.matchAll(/`+|~+/g)) {
    if (match[0].length > maxFenceRun) {
      maxFenceRun = match[0].length;
    }
  }
  const fence = '`'.repeat(Math.max(3, maxFenceRun + 1));
  const safeLanguage = typeof language === 'string' ? language.replace(/[`~\r\n]/g, '').trim() : '';
  return `${fence}${safeLanguage}\n${content}\n${fence}`;
}

export function extractLinkedInHandle(value) {
  const str = cleanString(value);
  if (!str) return null;

  const urlMatch = str.match(/linkedin\.com\/in\/([^/?#]+)/i);
  if (urlMatch?.[1]) {
    try {
      return decodeURIComponent(urlMatch[1]).replace(/\/+$/, '').toLowerCase();
    } catch {
      return urlMatch[1].replace(/\/+$/, '').toLowerCase();
    }
  }

  // Treat plain slug (no protocol/whitespace/slashes) as a direct handle
  if (!/[\s/?#:]/.test(str)) {
    return str.toLowerCase();
  }

  return null;
}

function normalizeKeyPart(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function findMatchingItem(fallbackList, id, matcher) {
  if (!Array.isArray(fallbackList) || fallbackList.length === 0) return null;
  if (id) {
    const byId = fallbackList.find((entry) => entry?.id === id);
    if (byId) return byId;
  }
  return fallbackList.find(matcher) ?? null;
}

function resolveDateWithFallback(rawDate, existingDate, contextLabel) {
  const parsed = parseLinkedInDate(rawDate);
  if (parsed) return parsed;
  const preserved =
    existingDate && existingDate !== '1970-01-01' ? parseLinkedInDate(existingDate) : null;
  if (preserved) return preserved;
  console.warn(
    `[sync-linkedin-apify] Could not parse date for ${contextLabel}: ${JSON.stringify(rawDate ?? null)}. Storing null.`
  );
  return null;
}

export function toIsoDate(value) {
  return parseLinkedInDate(value);
}

function getRawExperienceList(raw) {
  const candidates = [raw.experiences, raw.positions, raw.experience];
  return candidates.find((candidate) => Array.isArray(candidate)) ?? null;
}

function getRawHeadline(raw) {
  return (
    cleanString(raw.headline) ?? cleanString(raw.jobTitle) ?? cleanString(raw.localizedHeadline)
  );
}

function getRawErrorReason(item) {
  if (item.error) {
    if (typeof item.error === 'string') {
      return sanitizeDiagnosticText(item.error) || 'Unknown Apify error';
    }
    if (isPlainObject(item.error) && typeof item.error.message === 'string') {
      return (
        sanitizeDiagnosticText(item.error.message) ||
        sanitizeDiagnosticText(item.error) ||
        'Unknown Apify error'
      );
    }
    return sanitizeDiagnosticText(item.error) || 'Unknown Apify error';
  }
  if (cleanString(item.errorMessage)) {
    return sanitizeDiagnosticText(item.errorMessage) || 'Unknown Apify error';
  }
  if (cleanString(item.errorDescription)) {
    return sanitizeDiagnosticText(item.errorDescription) || 'Unknown Apify error';
  }
  if (typeof item.status === 'string' && /^(error|failed)$/i.test(item.status.trim())) {
    return (
      sanitizeDiagnosticText(
        cleanString(item.message) ?? `Apify item status is "${item.status.trim()}"`
      ) || 'Apify item reported error status'
    );
  }
  if (typeof item.statusCode === 'number' && item.statusCode >= 400) {
    return (
      sanitizeDiagnosticText(
        cleanString(item.message) ?? `Apify item returned HTTP status ${item.statusCode}`
      ) || `Apify item returned HTTP status ${item.statusCode}`
    );
  }
  if (item.success === false) {
    return (
      sanitizeDiagnosticText(cleanString(item.message) ?? 'Apify item reported success=false') ||
      'Apify item reported success=false'
    );
  }
  return null;
}

function collectCandidateHandles(raw) {
  const identityKeys = [
    'publicIdentifier',
    'vanityName',
    'username',
    'profileId',
    'linkedinUrl',
    'linkedInUrl',
    'profileUrl',
    'linkedinPublicUrl',
    'url',
    'inputUrl',
  ];

  const handles = new Set();
  for (const key of identityKeys) {
    const handle = extractLinkedInHandle(raw[key]);
    if (handle) {
      handles.add(handle);
    }
  }
  return [...handles];
}

function resolveExpectedHandles(existing, expectedProfileUrl) {
  const handles = new Set();
  for (const candidate of [
    expectedProfileUrl,
    existing?.linkedInUrl,
    existing?.vanityName,
    existing?._meta?.profileId,
  ]) {
    const handle = extractLinkedInHandle(candidate);
    if (handle) {
      handles.add(handle);
    }
  }
  return [...handles];
}

export function validateApifyPayload(items, existing, expectedProfileUrl) {
  const errors = [];

  if (!Array.isArray(items) || items.length === 0) {
    return {
      valid: false,
      item: null,
      matchedHandle: null,
      errors: ['Apify dataset response is empty or not an array.'],
    };
  }

  const item = items[0];
  if (!isPlainObject(item)) {
    return {
      valid: false,
      item: null,
      matchedHandle: null,
      errors: ['First Apify dataset item is not a JSON object.'],
    };
  }

  const errorReason = getRawErrorReason(item);
  if (errorReason) {
    return {
      valid: false,
      item: null,
      matchedHandle: null,
      errors: [`Apify returned an error payload: ${errorReason}`],
    };
  }

  const expectedHandles = resolveExpectedHandles(existing, expectedProfileUrl);
  const candidateHandles = collectCandidateHandles(item);
  let matchedHandle = null;

  if (expectedHandles.length === 0) {
    errors.push('Cannot verify LinkedIn profile identity: no expected profile handle configured.');
  } else if (candidateHandles.length === 0) {
    const safeExpected = expectedHandles.map((handle) => sanitizeDiagnosticText(handle, 100));
    errors.push(
      `Scraped payload is missing LinkedIn profile identity fields (expected one of: ${safeExpected.join(', ')}).`
    );
  } else {
    matchedHandle = candidateHandles.find((handle) => expectedHandles.includes(handle)) ?? null;
    if (!matchedHandle) {
      const safeExpected = expectedHandles.map((handle) => sanitizeDiagnosticText(handle, 100));
      const safeCandidates = candidateHandles.map((handle) => sanitizeDiagnosticText(handle, 100));
      errors.push(
        sanitizeDiagnosticText(
          `Scraped profile identity mismatch: expected "${safeExpected.join('" or "')}", got "${safeCandidates.join('", "')}".`
        )
      );
    }
  }

  const liveFirstName = cleanString(item.firstName);
  const liveLastName = cleanString(item.lastName);
  const liveFullName = cleanString(item.fullName);
  const hasLiveName = Boolean(liveFullName || liveFirstName || liveLastName);
  if (!hasLiveName) {
    errors.push('Scraped payload is missing required core field: name (fullName or firstName).');
  }

  const liveHeadline = getRawHeadline(item);
  if (!liveHeadline) {
    errors.push(
      'Scraped payload is missing required core field: headline (headline, jobTitle, or localizedHeadline).'
    );
  }

  const rawExperience = getRawExperienceList(item);
  const validExperienceEntries = Array.isArray(rawExperience)
    ? rawExperience.filter(
        (entry) =>
          isPlainObject(entry) &&
          Boolean(
            cleanString(entry.title) ??
              cleanString(entry.position) ??
              cleanString(entry.role) ??
              cleanString(entry.company) ??
              cleanString(entry.companyName) ??
              cleanString(entry.organization)
          )
      )
    : [];

  if (validExperienceEntries.length === 0) {
    errors.push(
      'Scraped payload is missing required core field: non-empty experience list with valid entries.'
    );
  }

  return {
    valid: errors.length === 0,
    item: errors.length === 0 ? item : null,
    matchedHandle,
    errors,
  };
}

export function normalizeLocation(raw, fallback) {
  if (!raw) return { value: fallback, fromLive: false };
  if (typeof raw === 'string' && !cleanString(raw)) {
    return { value: fallback, fromLive: false };
  }
  if (typeof raw === 'object' && !isPlainObject(raw)) {
    return { value: fallback, fromLive: false };
  }
  if (isPlainObject(raw)) {
    const hasAny =
      cleanString(raw.city) ??
      cleanString(raw.addressLocality) ??
      cleanString(raw.country) ??
      cleanString(raw.countryName) ??
      cleanString(raw.addressCountry) ??
      cleanString(raw.countryCode);
    if (!hasAny) return { value: fallback, fromLive: false };
  }
  return { value: normalizeLocationCore(raw, fallback), fromLive: true };
}

export function normalizeExperience(rawList, fallback) {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return { value: fallback, fromLive: false };
  }
  const validItems = rawList.filter(
    (item) =>
      isPlainObject(item) &&
      Boolean(
        cleanString(item.title) ??
          cleanString(item.position) ??
          cleanString(item.role) ??
          cleanString(item.company) ??
          cleanString(item.companyName) ??
          cleanString(item.organization)
      )
  );
  if (validItems.length === 0) {
    return { value: fallback, fromLive: false };
  }
  return {
    value: validItems.map((item, index) => {
      const id = cleanString(item.id) ?? `exp-${String(index + 1).padStart(3, '0')}`;
      const title =
        cleanString(item.title) ?? cleanString(item.position) ?? cleanString(item.role) ?? '';
      const company =
        cleanString(item.company) ??
        cleanString(item.companyName) ??
        cleanString(item.organization) ??
        null;
      const existing = findMatchingItem(
        fallback,
        item.id,
        (entry) =>
          normalizeKeyPart(entry?.title) === normalizeKeyPart(title) &&
          normalizeKeyPart(entry?.company) === normalizeKeyPart(company)
      );
      const startDate = resolveDateWithFallback(
        item.startDate ?? item.startsAt ?? item.timePeriod?.startDate,
        existing?.startDate,
        `experience "${title || id}"`
      );
      const endDate = parseLinkedInDate(item.endDate ?? item.endsAt ?? item.timePeriod?.endDate);
      const isCurrent = Boolean(item.isCurrent ?? item.current ?? endDate === null);

      return {
        id,
        title,
        company,
        companyLogoUrl: cleanString(item.companyLogoUrl) ?? cleanString(item.logo) ?? null,
        location: cleanString(item.location) ?? cleanString(item.locationName) ?? null,
        employmentType: cleanString(item.employmentType) ?? cleanString(item.type) ?? null,
        startDate,
        endDate: isCurrent ? null : endDate,
        isCurrent,
        description: cleanString(item.description) ?? cleanString(item.summary) ?? null,
        skills: Array.isArray(item.skills)
          ? item.skills
              .map((s) => (typeof s === 'string' ? cleanString(s) : cleanString(s?.name)))
              .filter(Boolean)
          : [],
      };
    }),
    fromLive: true,
  };
}

export function normalizeEducation(rawList, fallback) {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return { value: fallback, fromLive: false };
  }
  const validItems = rawList.filter(
    (item) =>
      isPlainObject(item) &&
      Boolean(
        cleanString(item.school) ?? cleanString(item.schoolName) ?? cleanString(item.institution)
      )
  );
  if (validItems.length === 0) {
    return { value: fallback, fromLive: false };
  }
  return {
    value: validItems.map((item, index) => {
      const id = cleanString(item.id) ?? `edu-${String(index + 1).padStart(3, '0')}`;
      const school =
        cleanString(item.school) ??
        cleanString(item.schoolName) ??
        cleanString(item.institution) ??
        '';
      const degree = cleanString(item.degree) ?? cleanString(item.degreeName) ?? null;
      const existing = findMatchingItem(
        fallback,
        item.id,
        (entry) =>
          normalizeKeyPart(entry?.school) === normalizeKeyPart(school) &&
          normalizeKeyPart(entry?.degree) === normalizeKeyPart(degree)
      );
      return {
        id,
        school,
        degree,
        fieldOfStudy: cleanString(item.fieldOfStudy) ?? cleanString(item.field) ?? null,
        startDate: resolveDateWithFallback(
          item.startDate ?? item.startsAt,
          existing?.startDate,
          `education "${school || id}"`
        ),
        endDate: parseLinkedInDate(item.endDate ?? item.endsAt),
        grade: cleanString(item.grade) ?? null,
        activities: cleanString(item.activities) ?? cleanString(item.description) ?? null,
      };
    }),
    fromLive: true,
  };
}

export function normalizeSkills(rawList, fallback) {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return { value: fallback, fromLive: false };
  }
  const expertMap = new Map((fallback ?? []).map((s) => [s.name.toLowerCase(), Boolean(s.expert)]));
  const seen = new Set();
  const normalized = [];

  for (const item of rawList) {
    const name =
      typeof item === 'string'
        ? cleanString(item)
        : (cleanString(item?.name) ?? cleanString(item?.title));
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    normalized.push({
      name,
      expert: expertMap.get(key) ?? Boolean(item?.expert),
    });
  }

  return normalized.length > 0
    ? { value: normalized, fromLive: true }
    : { value: fallback, fromLive: false };
}

export function normalizeCertifications(rawList, fallback) {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return { value: fallback, fromLive: false };
  }
  const validItems = rawList.filter(
    (item) => isPlainObject(item) && Boolean(cleanString(item.name) ?? cleanString(item.title))
  );
  if (validItems.length === 0) {
    return { value: fallback, fromLive: false };
  }
  return {
    value: validItems.map((item, index) => {
      const id = cleanString(item.id) ?? `cert-${String(index + 1).padStart(3, '0')}`;
      const name = cleanString(item.name) ?? cleanString(item.title) ?? '';
      const issuingOrganization =
        cleanString(item.issuingOrganization) ??
        cleanString(item.authority) ??
        cleanString(item.issuer) ??
        '';
      const existing = findMatchingItem(
        fallback,
        item.id,
        (entry) =>
          normalizeKeyPart(entry?.name) === normalizeKeyPart(name) &&
          normalizeKeyPart(entry?.issuingOrganization) === normalizeKeyPart(issuingOrganization)
      );
      return {
        id,
        name,
        issuingOrganization,
        issueDate: resolveDateWithFallback(
          item.issueDate ?? item.issuedAt ?? item.startsAt,
          existing?.issueDate,
          `certification "${name || id}"`
        ),
        expirationDate: parseLinkedInDate(item.expirationDate ?? item.expiresAt ?? item.endsAt),
        credentialUrl: cleanString(item.credentialUrl) ?? cleanString(item.url) ?? null,
      };
    }),
    fromLive: true,
  };
}

export function normalizeProjects(rawList, fallback) {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return { value: fallback, fromLive: false };
  }
  const validItems = rawList.filter(
    (item) => isPlainObject(item) && Boolean(cleanString(item.name) ?? cleanString(item.title))
  );
  if (validItems.length === 0) {
    return { value: fallback, fromLive: false };
  }
  const usedProjectIds = new Set();
  return {
    value: validItems.map((item) => {
      const name = cleanString(item.name) ?? cleanString(item.title) ?? '';
      const existingProject = findMatchingItem(
        fallback,
        item.id,
        (entry) => normalizeKeyPart(entry?.name) === normalizeKeyPart(name)
      );
      const baseId =
        cleanString(item.id) ?? existingProject?.id ?? buildDeterministicProjectId(name);
      const id = allocateUniqueProjectId(baseId, usedProjectIds);
      const rawTechnologies = Array.isArray(item.technologies)
        ? item.technologies.map((tech) => cleanString(tech)).filter(Boolean)
        : [];
      const technologies =
        rawTechnologies.length > 0 ? rawTechnologies : (existingProject?.technologies ?? []);

      const project = {
        id,
        name,
        description: cleanString(item.description) ?? existingProject?.description ?? null,
        url: cleanString(item.url) ?? existingProject?.url ?? null,
        technologies,
        startDate: resolveDateWithFallback(
          item.startDate ?? item.startsAt,
          existingProject?.startDate,
          `project "${name || id}"`
        ),
        endDate: parseLinkedInDate(item.endDate ?? item.endsAt),
      };

      const liveAssociatedWith =
        typeof item.associatedWith === 'string'
          ? cleanString(item.associatedWith)
          : isPlainObject(item.associatedWith)
            ? cleanString(item.associatedWith.name)
            : null;
      const associatedWith = liveAssociatedWith ?? existingProject?.associatedWith;
      if (associatedWith !== undefined) {
        project.associatedWith = associatedWith;
      }

      const images = Array.isArray(item.images)
        ? item.images.map((img) => cleanString(img)).filter(Boolean)
        : existingProject?.images;
      if (images !== undefined) {
        project.images = images;
      }

      return project;
    }),
    fromLive: true,
  };
}

export function normalizeLanguages(rawList, fallback) {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return { value: fallback, fromLive: false };
  }
  const validItems = rawList.filter(
    (item) => isPlainObject(item) && Boolean(cleanString(item.language) ?? cleanString(item.name))
  );
  if (validItems.length === 0) {
    return { value: fallback, fromLive: false };
  }
  return {
    value: validItems.map((item) => ({
      language: cleanString(item.language) ?? cleanString(item.name) ?? '',
      proficiency: cleanString(item.proficiency) ?? cleanString(item.level) ?? '',
    })),
    fromLive: true,
  };
}

export function normalizeHonors(rawList, fallback) {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return { value: fallback, fromLive: false };
  }
  const normalized = rawList
    .map((item) => {
      if (typeof item === 'string') {
        const title = cleanString(item);
        return title ? { title, description: '' } : null;
      }
      if (!isPlainObject(item)) return null;
      const title = cleanString(item.title) ?? cleanString(item.name);
      if (!title) return null;
      return {
        title,
        description: cleanString(item.description) ?? cleanString(item.summary) ?? '',
      };
    })
    .filter(Boolean);
  return normalized.length > 0
    ? { value: normalized, fromLive: true }
    : { value: fallback, fromLive: false };
}

export function stripSyncTimestamp(profile) {
  const clone = structuredClone(profile);
  if (clone._meta) {
    delete clone._meta.syncedAt;
    delete clone._meta.lastVerifiedAt;
    delete clone._meta.source;
    delete clone._meta.note;
  }
  return clone;
}

export function mapApifyProfile(raw, existing, options = {}) {
  const nowIso = (options.now instanceof Date ? options.now : new Date()).toISOString();
  const liveFields = [];
  const fallbackFields = [];

  const track = (fieldName, fromLive) => {
    if (fromLive) {
      liveFields.push(fieldName);
    } else {
      fallbackFields.push(fieldName);
    }
  };

  const liveFirstName = cleanString(raw?.firstName);
  const firstName = liveFirstName ?? existing.firstName;
  track('firstName', Boolean(liveFirstName));

  const liveLastName = cleanString(raw?.lastName);
  const lastName = liveLastName ?? existing.lastName;
  track('lastName', Boolean(liveLastName));

  const liveFullName = cleanString(raw?.fullName);
  const derivedFromLiveParts =
    !liveFullName && (Boolean(liveFirstName) || Boolean(liveLastName))
      ? `${firstName} ${lastName}`.trim()
      : null;
  const fullName = liveFullName ?? derivedFromLiveParts ?? existing.fullName;
  track('fullName', Boolean(liveFullName || derivedFromLiveParts));

  const liveHeadline = raw ? getRawHeadline(raw) : null;
  const headline = liveHeadline ?? existing.headline;
  track('headline', Boolean(liveHeadline));

  const liveSummary = cleanString(raw?.summary) ?? cleanString(raw?.about);
  const summary = liveSummary ?? existing.summary;
  track('summary', Boolean(liveSummary));

  const liveIndustry = cleanString(raw?.industry) ?? cleanString(raw?.industryName);
  const industry = liveIndustry ?? existing.industry;
  track('industry', Boolean(liveIndustry));

  const locationResult = normalizeLocation(raw?.location ?? raw?.geoLocation, existing.location);
  track('location', locationResult.fromLive);

  const experienceResult = normalizeExperience(
    raw ? getRawExperienceList(raw) : null,
    existing.experience
  );
  track('experience', experienceResult.fromLive);

  const educationResult = normalizeEducation(raw?.educations ?? raw?.education, existing.education);
  track('education', educationResult.fromLive);

  const skillsResult = normalizeSkills(raw?.skills, existing.skills);
  track('skills', skillsResult.fromLive);

  const certificationsResult = normalizeCertifications(
    raw?.licensesAndCertifications ?? raw?.certifications,
    existing.certifications
  );
  track('certifications', certificationsResult.fromLive);

  const projectsResult = normalizeProjects(raw?.projects, existing.projects);
  track('projects', projectsResult.fromLive);

  const languagesResult = normalizeLanguages(raw?.languages, existing.languages);
  track('languages', languagesResult.fromLive);

  const honorsResult = normalizeHonors(raw?.honors, existing.honors);
  track('honors', honorsResult.fromLive);

  // Explicitly preserve local curated fields and never spread untrusted raw properties.
  const profile = sanitizeSyncedProfile({
    ...existing,
    _meta: {
      ...existing._meta,
      source: 'apify-linkedin',
      syncedAt: nowIso,
      lastVerifiedAt: nowIso,
      note: 'Synced from LinkedIn public profile via Apify',
    },
    firstName,
    lastName,
    fullName,
    headline,
    email: existing.email,
    linkedInUrl: existing.linkedInUrl,
    vanityName: existing.vanityName,
    profilePictureUrl: existing.profilePictureUrl,
    location: locationResult.value,
    summary,
    industry,
    experience: experienceResult.value,
    education: educationResult.value,
    skills: skillsResult.value,
    certifications: certificationsResult.value,
    projects: projectsResult.value,
    languages: languagesResult.value,
    contactInfo: structuredClone(existing.contactInfo),
    interests: structuredClone(existing.interests),
    honors: honorsResult.value,
  });

  const changedFields = TRACKED_FIELDS.filter(
    (field) => JSON.stringify(existing[field]) !== JSON.stringify(profile[field])
  );

  const prevComparable = JSON.stringify(stripSyncTimestamp(existing));
  const nextComparable = JSON.stringify(stripSyncTimestamp(profile));
  const hasChanges = prevComparable !== nextComparable;

  return {
    profile,
    hasChanges,
    changedFields,
    telemetry: {
      liveFields,
      fallbackFields,
      liveCount: liveFields.length,
      fallbackCount: fallbackFields.length,
      totalTrackedFields: TRACKED_FIELDS.length,
    },
  };
}

export function evaluateProfileFreshness(profile, options = {}) {
  const now = options.now instanceof Date ? options.now : new Date();
  const maxAgeDays =
    typeof options.maxAgeDays === 'number' &&
    Number.isFinite(options.maxAgeDays) &&
    options.maxAgeDays > 0
      ? options.maxAgeDays
      : DEFAULT_MAX_PROFILE_AGE_DAYS;

  const overrideVerifiedAt = cleanString(options.verifiedAt);
  const metaVerifiedAt = cleanString(profile?._meta?.lastVerifiedAt);
  const metaSyncedAt = cleanString(profile?._meta?.syncedAt);
  const referenceTimestamp = overrideVerifiedAt ?? metaVerifiedAt ?? metaSyncedAt ?? null;

  if (!referenceTimestamp) {
    return {
      referenceTimestamp: null,
      profileSyncedAt: metaSyncedAt,
      ageDays: null,
      maxAgeDays,
      isStale: true,
      reason: 'Profile is missing both _meta.lastVerifiedAt and _meta.syncedAt timestamps.',
    };
  }

  const parsedMs = Date.parse(referenceTimestamp);
  if (Number.isNaN(parsedMs)) {
    return {
      referenceTimestamp,
      profileSyncedAt: metaSyncedAt,
      ageDays: null,
      maxAgeDays,
      isStale: true,
      reason: `Profile timestamp "${referenceTimestamp}" is not a valid ISO date.`,
    };
  }

  const diffMs = Math.max(0, now.getTime() - parsedMs);
  const ageDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));
  const isStale = ageDays > maxAgeDays;

  return {
    referenceTimestamp,
    profileSyncedAt: metaSyncedAt,
    ageDays,
    maxAgeDays,
    isStale,
    reason: isStale
      ? `Profile age (${ageDays} days since ${referenceTimestamp}) exceeds threshold (${maxAgeDays} days).`
      : null,
  };
}

const ORPHAN_SECTIONS = [
  'experienceEnrichments',
  'educationEnrichments',
  'certificationEnrichments',
  'projectEnrichments',
  'languageEnrichments',
  'skills',
];

function createEmptyOrphans() {
  return {
    experienceEnrichments: [],
    educationEnrichments: [],
    certificationEnrichments: [],
    projectEnrichments: [],
    languageEnrichments: [],
    skills: [],
    byLocale: {},
    totalCount: 0,
    hasOrphans: false,
  };
}

function collectOrphanedEditorialKeys(profile, options = {}) {
  const editorialMap = new Map();
  if (options.editorials && typeof options.editorials === 'object') {
    for (const [locale, editorial] of Object.entries(options.editorials)) {
      if (editorial) {
        editorialMap.set(locale, editorial);
      }
    }
  } else {
    if (options.editorial) {
      editorialMap.set('en', options.editorial);
    }
    if (options.editorialEs) {
      editorialMap.set('es', options.editorialEs);
    }
  }

  if (editorialMap.size === 0) {
    return createEmptyOrphans();
  }

  const byLocale = {};
  const aggregated = {
    experienceEnrichments: new Set(),
    educationEnrichments: new Set(),
    certificationEnrichments: new Set(),
    projectEnrichments: new Set(),
    languageEnrichments: new Set(),
    skills: new Set(),
  };
  let totalCount = 0;

  for (const [locale, editorial] of editorialMap.entries()) {
    const localeOrphans = findOrphanedEditorialKeys(profile, editorial);
    byLocale[locale] = localeOrphans;
    totalCount += localeOrphans.totalCount;
    for (const section of ORPHAN_SECTIONS) {
      for (const key of localeOrphans[section] ?? []) {
        aggregated[section].add(key);
      }
    }
  }

  return {
    experienceEnrichments: [...aggregated.experienceEnrichments],
    educationEnrichments: [...aggregated.educationEnrichments],
    certificationEnrichments: [...aggregated.certificationEnrichments],
    projectEnrichments: [...aggregated.projectEnrichments],
    languageEnrichments: [...aggregated.languageEnrichments],
    skills: [...aggregated.skills],
    byLocale,
    totalCount,
    hasOrphans: totalCount > 0,
  };
}

export function processApifySync(items, existing, options = {}) {
  const now = options.now instanceof Date ? options.now : new Date();
  const nowIso = now.toISOString();
  const maxAgeDays = options.maxAgeDays ?? DEFAULT_MAX_PROFILE_AGE_DAYS;
  const expectedProfileUrl = options.expectedProfileUrl ?? existing?.linkedInUrl ?? null;

  const emptyTelemetry = {
    liveFields: [],
    fallbackFields: [...TRACKED_FIELDS],
    liveCount: 0,
    fallbackCount: TRACKED_FIELDS.length,
    totalTrackedFields: TRACKED_FIELDS.length,
  };

  const emptyOrphans = createEmptyOrphans();

  const validation = validateApifyPayload(items, existing, expectedProfileUrl);
  if (!validation.valid) {
    const freshness = evaluateProfileFreshness(existing, { now, maxAgeDays });
    return {
      ok: false,
      status: 'validation-failed',
      profile: null,
      hasChanges: false,
      changedFields: [],
      matchedHandle: validation.matchedHandle,
      telemetry: emptyTelemetry,
      freshness,
      verifiedAt: null,
      orphanedEditorialKeys: emptyOrphans,
      errors: validation.errors,
    };
  }

  const mapped = mapApifyProfile(validation.item, existing, { now });
  if (mapped.telemetry.liveCount === 0) {
    const freshness = evaluateProfileFreshness(existing, { now, maxAgeDays });
    return {
      ok: false,
      status: 'fallback-only',
      profile: null,
      hasChanges: false,
      changedFields: [],
      matchedHandle: validation.matchedHandle,
      telemetry: mapped.telemetry,
      freshness,
      verifiedAt: null,
      orphanedEditorialKeys: emptyOrphans,
      errors: ['Scraped payload fell back to local values across all mapped sections.'],
    };
  }

  const freshness = evaluateProfileFreshness(mapped.profile, {
    now,
    maxAgeDays,
    verifiedAt: nowIso,
  });

  const orphanedEditorialKeys = collectOrphanedEditorialKeys(mapped.profile, options);

  return {
    ok: true,
    status: mapped.hasChanges ? 'updated' : 'healthy-no-change',
    profile: mapped.profile,
    hasChanges: mapped.hasChanges,
    changedFields: mapped.changedFields,
    matchedHandle: validation.matchedHandle,
    telemetry: mapped.telemetry,
    freshness,
    verifiedAt: nowIso,
    orphanedEditorialKeys,
    errors: [],
  };
}

function formatOrphanedEditorialSummaryParts(orphanedEditorialKeys) {
  if (!orphanedEditorialKeys) return [];
  const parts = [];
  const byLocale = orphanedEditorialKeys.byLocale;
  if (byLocale && typeof byLocale === 'object' && Object.keys(byLocale).length > 0) {
    for (const [locale, localeOrphans] of Object.entries(byLocale)) {
      if (!localeOrphans) continue;
      for (const section of ORPHAN_SECTIONS) {
        const keys = localeOrphans[section];
        if (Array.isArray(keys) && keys.length > 0) {
          parts.push(`[${locale}] ${section}: ${keys.join(', ')}`);
        }
      }
    }
    return parts;
  }

  for (const section of ORPHAN_SECTIONS) {
    const keys = orphanedEditorialKeys[section];
    if (Array.isArray(keys) && keys.length > 0) {
      parts.push(`${section}: ${keys.join(', ')}`);
    }
  }
  return parts;
}

function formatAlertActionSummary(alertAction) {
  if (!alertAction) return '';
  if (typeof alertAction === 'string') {
    return sanitizeDiagnosticText(alertAction);
  }
  if (isPlainObject(alertAction)) {
    const parts = [];
    for (const [channel, status] of Object.entries(alertAction)) {
      const safeChannel = sanitizeDiagnosticText(channel, 64);
      const safeStatus = sanitizeDiagnosticText(status);
      if (safeChannel && safeStatus) {
        parts.push(`${safeChannel}: ${safeStatus}`);
      }
    }
    return parts.join('; ');
  }
  return sanitizeDiagnosticText(alertAction);
}

export function formatSyncSummary(report) {
  const telemetry = report.telemetry ?? {
    liveCount: 0,
    fallbackCount: TRACKED_FIELDS.length,
    totalTrackedFields: TRACKED_FIELDS.length,
  };
  const freshness = report.freshness ?? {
    ageDays: null,
    maxAgeDays: DEFAULT_MAX_PROFILE_AGE_DAYS,
    isStale: true,
    referenceTimestamp: null,
  };

  const freshnessAgeText =
    freshness.ageDays === null
      ? `unknown (threshold: ${freshness.maxAgeDays} days, STALE)`
      : `${freshness.ageDays} day(s) (reference: ${freshness.referenceTimestamp}, threshold: ${freshness.maxAgeDays} days, ${freshness.isStale ? 'STALE' : 'FRESH'})`;

  const changedFieldsText =
    Array.isArray(report.changedFields) && report.changedFields.length > 0
      ? report.changedFields.join(', ')
      : 'none';

  const prStatus = report.pullRequestOpened
    ? report.pullRequestNumber
      ? `yes (#${report.pullRequestNumber})`
      : 'yes'
    : 'no';

  const lines = [
    'LinkedIn Profile Sync Summary',
    '=============================',
    `Source status: ${report.status ?? 'unknown'}`,
    `Validated field counts: ${telemetry.liveCount}/${telemetry.totalTrackedFields} live, ${telemetry.fallbackCount}/${telemetry.totalTrackedFields} fallback`,
    `Freshness age: ${freshnessAgeText}`,
    `Changed fields: ${changedFieldsText}`,
    `Pull request opened: ${prStatus}`,
  ];

  if (report.verifiedAt) {
    lines.push(`Last verified at: ${report.verifiedAt}`);
  }
  const orphanParts = formatOrphanedEditorialSummaryParts(report.orphanedEditorialKeys);
  if (orphanParts.length > 0) {
    lines.push(`Orphaned editorial keys (warning): ${orphanParts.join(' | ')}`);
  }
  const safeAlertAction = formatAlertActionSummary(report.alertAction);
  if (safeAlertAction) {
    lines.push(`Alert delivery: ${safeAlertAction}`);
  }
  if (Array.isArray(report.errors) && report.errors.length > 0) {
    const safeErrors = report.errors.map((err) => sanitizeDiagnosticText(err)).filter(Boolean);
    if (safeErrors.length > 0) {
      lines.push(`Errors: ${safeErrors.join(' | ')}`);
    }
  }

  return lines.join('\n');
}

export function formatAlertIssueBody(report, options = {}) {
  const runUrl = cleanString(options.runUrl);
  const summaryText = formatSyncSummary(report);
  const diagnosticItems = [];
  if (Array.isArray(report.errors) && report.errors.length > 0) {
    for (const err of report.errors) {
      const safeErr = sanitizeDiagnosticText(err);
      if (safeErr) {
        diagnosticItems.push(`- ${safeErr}`);
      }
    }
  } else if (report.freshness?.reason) {
    const safeReason = sanitizeDiagnosticText(report.freshness.reason);
    if (safeReason) {
      diagnosticItems.push(`- ${safeReason}`);
    }
  }
  const orphanParts = formatOrphanedEditorialSummaryParts(report.orphanedEditorialKeys);
  for (const part of orphanParts) {
    const safePart = sanitizeDiagnosticText(part);
    if (safePart) {
      diagnosticItems.push(`- Orphaned editorial keys (${safePart})`);
    }
  }
  const errorLines =
    diagnosticItems.length > 0
      ? diagnosticItems.join('\n')
      : '- Sync failed or profile exceeded freshness threshold.';

  const sections = [
    ALERT_ISSUE_MARKER,
    '## LinkedIn Profile Sync Alert',
    '',
    'The automated LinkedIn profile sync detected a failure or stale profile state.',
    '',
    '### Diagnostics',
    wrapInCodeFence(errorLines, 'text'),
    '',
    '### Run Summary',
    wrapInCodeFence(summaryText, 'text'),
  ];

  if (runUrl) {
    sections.push('', `**Workflow run:** ${runUrl}`);
  }

  sections.push(
    '',
    '### How to Resolve',
    '1. Verify that the `APIFY_TOKEN` repository secret is configured and valid.',
    '2. Confirm the configured Apify actor (`APIFY_ACTOR_ID`, default `dev_fusion~linkedin-profile-scraper`) returns public profile fields (`publicIdentifier`/`linkedinUrl`, name, `headline`, and `experiences`).',
    '3. Re-run the **Sync LinkedIn Profile (Apify)** workflow via `workflow_dispatch` to confirm a healthy sync.'
  );

  return sections.join('\n');
}
