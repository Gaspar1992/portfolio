/**
 * Pure, runtime-agnostic LinkedIn Apify sync validation, mapping, freshness,
 * and reporting logic. Shared by scripts/sync-linkedin-apify.mjs and Vitest unit tests.
 */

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

export function toIsoDate(value) {
  if (!value) return null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed || /^present$/i.test(trimmed)) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
    if (/^\d{4}-\d{2}$/.test(trimmed)) return `${trimmed}-01`;
    if (/^\d{4}$/.test(trimmed)) return `${trimmed}-01-01`;
    const parsed = new Date(trimmed);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed.toISOString().slice(0, 10);
    }
    return null;
  }
  if (typeof value === 'object' && value.year) {
    const year = String(value.year).padStart(4, '0');
    const month = String(value.month ?? 1).padStart(2, '0');
    const day = String(value.day ?? 1).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }
  return null;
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
    if (typeof item.error === 'string') return item.error;
    if (isPlainObject(item.error) && typeof item.error.message === 'string') {
      return item.error.message;
    }
    return JSON.stringify(item.error);
  }
  if (cleanString(item.errorMessage)) return cleanString(item.errorMessage);
  if (cleanString(item.errorDescription)) return cleanString(item.errorDescription);
  if (typeof item.status === 'string' && /^(error|failed)$/i.test(item.status.trim())) {
    return cleanString(item.message) ?? `Apify item status is "${item.status}"`;
  }
  if (typeof item.statusCode === 'number' && item.statusCode >= 400) {
    return cleanString(item.message) ?? `Apify item returned HTTP status ${item.statusCode}`;
  }
  if (item.success === false) {
    return cleanString(item.message) ?? 'Apify item reported success=false';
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
    errors.push(
      `Scraped payload is missing LinkedIn profile identity fields (expected one of: ${expectedHandles.join(', ')}).`
    );
  } else {
    matchedHandle = candidateHandles.find((handle) => expectedHandles.includes(handle)) ?? null;
    if (!matchedHandle) {
      errors.push(
        `Scraped profile identity mismatch: expected "${expectedHandles.join('" or "')}", got "${candidateHandles.join('", "')}".`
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

function normalizeLocation(raw, fallback) {
  if (!raw) return { value: fallback, fromLive: false };
  if (typeof raw === 'string') {
    const trimmed = cleanString(raw);
    if (!trimmed) return { value: fallback, fromLive: false };
    const [city, ...rest] = trimmed.split(',').map((part) => part.trim());
    return {
      value: {
        city: city || fallback.city,
        country: rest.join(', ') || fallback.country,
        countryCode: fallback.countryCode ?? null,
      },
      fromLive: true,
    };
  }
  if (!isPlainObject(raw)) {
    return { value: fallback, fromLive: false };
  }
  const city = cleanString(raw.city) ?? cleanString(raw.addressLocality);
  const country =
    cleanString(raw.country) ?? cleanString(raw.countryName) ?? cleanString(raw.addressCountry);
  const countryCode = cleanString(raw.countryCode);

  if (!city && !country && !countryCode) {
    return { value: fallback, fromLive: false };
  }

  return {
    value: {
      city: city ?? fallback.city ?? null,
      country: country ?? fallback.country ?? null,
      countryCode: countryCode ?? fallback.countryCode ?? null,
    },
    fromLive: true,
  };
}

function normalizeExperience(rawList, fallback) {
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
      const startDate =
        toIsoDate(item.startDate ?? item.startsAt ?? item.timePeriod?.startDate) ?? '1970-01-01';
      const endDate = toIsoDate(item.endDate ?? item.endsAt ?? item.timePeriod?.endDate);
      const isCurrent = Boolean(item.isCurrent ?? item.current ?? endDate === null);

      return {
        id: cleanString(item.id) ?? `exp-${String(index + 1).padStart(3, '0')}`,
        title:
          cleanString(item.title) ?? cleanString(item.position) ?? cleanString(item.role) ?? '',
        company:
          cleanString(item.company) ??
          cleanString(item.companyName) ??
          cleanString(item.organization) ??
          null,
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

function normalizeEducation(rawList, fallback) {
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
    value: validItems.map((item, index) => ({
      id: cleanString(item.id) ?? `edu-${String(index + 1).padStart(3, '0')}`,
      school:
        cleanString(item.school) ??
        cleanString(item.schoolName) ??
        cleanString(item.institution) ??
        '',
      degree: cleanString(item.degree) ?? cleanString(item.degreeName) ?? null,
      fieldOfStudy: cleanString(item.fieldOfStudy) ?? cleanString(item.field) ?? null,
      startDate: toIsoDate(item.startDate ?? item.startsAt) ?? '1970-01-01',
      endDate: toIsoDate(item.endDate ?? item.endsAt),
      grade: cleanString(item.grade) ?? null,
      activities: cleanString(item.activities) ?? cleanString(item.description) ?? null,
    })),
    fromLive: true,
  };
}

function normalizeSkills(rawList, fallback) {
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

function normalizeCertifications(rawList, fallback) {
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
    value: validItems.map((item, index) => ({
      id: cleanString(item.id) ?? `cert-${String(index + 1).padStart(3, '0')}`,
      name: cleanString(item.name) ?? cleanString(item.title) ?? '',
      issuingOrganization:
        cleanString(item.issuingOrganization) ??
        cleanString(item.authority) ??
        cleanString(item.issuer) ??
        '',
      issueDate: toIsoDate(item.issueDate ?? item.issuedAt ?? item.startsAt) ?? '1970-01-01',
      expirationDate: toIsoDate(item.expirationDate ?? item.expiresAt ?? item.endsAt),
      credentialUrl: cleanString(item.credentialUrl) ?? cleanString(item.url) ?? null,
    })),
    fromLive: true,
  };
}

function normalizeProjects(rawList, fallback) {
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
    value: validItems.map((item, index) => ({
      id: cleanString(item.id) ?? `proj-${String(index + 1).padStart(3, '0')}`,
      name: cleanString(item.name) ?? cleanString(item.title) ?? '',
      description: cleanString(item.description) ?? null,
      url: cleanString(item.url) ?? null,
      technologies: Array.isArray(item.technologies)
        ? item.technologies.map((tech) => cleanString(tech)).filter(Boolean)
        : [],
      startDate: toIsoDate(item.startDate ?? item.startsAt) ?? '1970-01-01',
      endDate: toIsoDate(item.endDate ?? item.endsAt),
    })),
    fromLive: true,
  };
}

function normalizeLanguages(rawList, fallback) {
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

function normalizeHonors(rawList, fallback) {
  if (!Array.isArray(rawList) || rawList.length === 0) {
    return { value: fallback, fromLive: false };
  }
  const validItems = rawList.filter(
    (item) => isPlainObject(item) && Boolean(cleanString(item.title) ?? cleanString(item.name))
  );
  if (validItems.length === 0) {
    return { value: fallback, fromLive: false };
  }
  return {
    value: validItems.map((item) => ({
      title: cleanString(item.title) ?? cleanString(item.name) ?? '',
      description: cleanString(item.description) ?? '',
    })),
    fromLive: true,
  };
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
  const profile = {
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
  };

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
      errors: ['Scraped payload fell back to local values across all mapped sections.'],
    };
  }

  const freshness = evaluateProfileFreshness(mapped.profile, {
    now,
    maxAgeDays,
    verifiedAt: nowIso,
  });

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
    errors: [],
  };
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
  if (report.alertAction) {
    lines.push(`Alert issue: ${report.alertAction}`);
  }
  if (Array.isArray(report.errors) && report.errors.length > 0) {
    lines.push(`Errors: ${report.errors.join(' | ')}`);
  }

  return lines.join('\n');
}

export function formatAlertIssueBody(report, options = {}) {
  const runUrl = cleanString(options.runUrl);
  const summaryText = formatSyncSummary(report);
  const errorLines =
    Array.isArray(report.errors) && report.errors.length > 0
      ? report.errors.map((err) => `- ${err}`).join('\n')
      : report.freshness?.reason
        ? `- ${report.freshness.reason}`
        : '- Sync failed or profile exceeded freshness threshold.';

  const sections = [
    ALERT_ISSUE_MARKER,
    '## LinkedIn Profile Sync Alert',
    '',
    'The automated LinkedIn profile sync detected a failure or stale profile state.',
    '',
    '### Diagnostics',
    errorLines,
    '',
    '### Run Summary',
    '```text',
    summaryText,
    '```',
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
