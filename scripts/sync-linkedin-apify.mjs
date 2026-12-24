#!/usr/bin/env node

/**
 * Syncs LinkedIn public profile data via Apify into src/assets/data/profile.json.
 * Preserves local curated fields (profilePictureUrl, email, contactInfo, interests, skill.expert)
 * and skips writing if no meaningful profile fields changed.
 *
 * Usage:
 *   APIFY_TOKEN=apify_api_xxx pnpm run sync:linkedin
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeLocation, parseLinkedInDate } from './linkedin-normalizers.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const PROFILE_PATH = join(__dirname, '..', 'src', 'assets', 'data', 'profile.json');
const DEFAULT_ACTOR_ID = 'dev_fusion~linkedin-profile-scraper';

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

export function normalizeExperience(rawList, fallback) {
  if (!Array.isArray(rawList) || rawList.length === 0) return fallback;
  return rawList.map((item, index) => {
    const id = item.id ?? `exp-${String(index + 1).padStart(3, '0')}`;
    const title = item.title ?? item.position ?? item.role ?? '';
    const company = item.company ?? item.companyName ?? item.organization ?? null;
    const existing = findMatchingItem(
      fallback,
      item.id,
      (entry) =>
        normalizeKeyPart(entry?.title) === normalizeKeyPart(title) &&
        normalizeKeyPart(entry?.company) === normalizeKeyPart(company)
    );
    const rawStartDate = item.startDate ?? item.startsAt ?? item.timePeriod?.startDate;
    const startDate = resolveDateWithFallback(
      rawStartDate,
      existing?.startDate,
      `experience "${title || id}"`
    );
    const endDate = parseLinkedInDate(item.endDate ?? item.endsAt ?? item.timePeriod?.endDate);
    const isCurrent = Boolean(item.isCurrent ?? item.current ?? endDate === null);

    return {
      id,
      title,
      company,
      companyLogoUrl: item.companyLogoUrl ?? item.logo ?? null,
      location: item.location ?? item.locationName ?? null,
      employmentType: item.employmentType ?? item.type ?? null,
      startDate,
      endDate: isCurrent ? null : endDate,
      isCurrent,
      description: item.description ?? item.summary ?? null,
      skills: Array.isArray(item.skills)
        ? item.skills.map((s) => (typeof s === 'string' ? s : s?.name)).filter(Boolean)
        : [],
    };
  });
}

export function normalizeEducation(rawList, fallback) {
  if (!Array.isArray(rawList) || rawList.length === 0) return fallback;
  return rawList.map((item, index) => {
    const id = item.id ?? `edu-${String(index + 1).padStart(3, '0')}`;
    const school = item.school ?? item.schoolName ?? item.institution ?? '';
    const degree = item.degree ?? item.degreeName ?? null;
    const existing = findMatchingItem(
      fallback,
      item.id,
      (entry) =>
        normalizeKeyPart(entry?.school) === normalizeKeyPart(school) &&
        normalizeKeyPart(entry?.degree) === normalizeKeyPart(degree)
    );
    const rawStartDate = item.startDate ?? item.startsAt;
    const startDate = resolveDateWithFallback(
      rawStartDate,
      existing?.startDate,
      `education "${school || id}"`
    );

    return {
      id,
      school,
      degree,
      fieldOfStudy: item.fieldOfStudy ?? item.field ?? null,
      startDate,
      endDate: parseLinkedInDate(item.endDate ?? item.endsAt),
      grade: item.grade ?? null,
      activities: item.activities ?? item.description ?? null,
    };
  });
}

function normalizeSkills(rawList, fallback) {
  if (!Array.isArray(rawList) || rawList.length === 0) return fallback;
  const expertMap = new Map((fallback ?? []).map((s) => [s.name.toLowerCase(), Boolean(s.expert)]));
  const seen = new Set();
  const normalized = [];

  for (const item of rawList) {
    const name = typeof item === 'string' ? item.trim() : (item?.name ?? item?.title ?? '').trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    normalized.push({
      name,
      expert: expertMap.get(key) ?? Boolean(item?.expert),
    });
  }

  return normalized.length > 0 ? normalized : fallback;
}

export function normalizeCertifications(rawList, fallback) {
  if (!Array.isArray(rawList) || rawList.length === 0) return fallback;
  return rawList.map((item, index) => {
    const id = item.id ?? `cert-${String(index + 1).padStart(3, '0')}`;
    const name = item.name ?? item.title ?? '';
    const issuingOrganization = item.issuingOrganization ?? item.authority ?? item.issuer ?? '';
    const existing = findMatchingItem(
      fallback,
      item.id,
      (entry) =>
        normalizeKeyPart(entry?.name) === normalizeKeyPart(name) &&
        normalizeKeyPart(entry?.issuingOrganization) === normalizeKeyPart(issuingOrganization)
    );
    const rawIssueDate = item.issueDate ?? item.issuedAt ?? item.startsAt;
    const issueDate = resolveDateWithFallback(
      rawIssueDate,
      existing?.issueDate,
      `certification "${name || id}"`
    );

    return {
      id,
      name,
      issuingOrganization,
      issueDate,
      expirationDate: parseLinkedInDate(item.expirationDate ?? item.expiresAt ?? item.endsAt),
      credentialUrl: item.credentialUrl ?? item.url ?? null,
    };
  });
}

export function normalizeProjects(rawList, fallback) {
  if (!Array.isArray(rawList) || rawList.length === 0) return fallback;
  return rawList.map((item, index) => {
    const id = item.id ?? `proj-${String(index + 1).padStart(3, '0')}`;
    const name = item.name ?? item.title ?? '';
    const existing = findMatchingItem(
      fallback,
      item.id,
      (entry) => normalizeKeyPart(entry?.name) === normalizeKeyPart(name)
    );
    const rawStartDate = item.startDate ?? item.startsAt;
    const startDate = resolveDateWithFallback(
      rawStartDate,
      existing?.startDate,
      `project "${name || id}"`
    );

    return {
      id,
      name,
      description: item.description ?? null,
      url: item.url ?? null,
      technologies: Array.isArray(item.technologies) ? item.technologies.filter(Boolean) : [],
      startDate,
      endDate: parseLinkedInDate(item.endDate ?? item.endsAt),
    };
  });
}

function normalizeLanguages(rawList, fallback) {
  if (!Array.isArray(rawList) || rawList.length === 0) return fallback;
  return rawList.map((item) => ({
    language: item.language ?? item.name ?? '',
    proficiency: item.proficiency ?? item.level ?? '',
  }));
}

export function mapApifyProfile(raw, existing) {
  const firstName = raw.firstName ?? existing.firstName;
  const lastName = raw.lastName ?? existing.lastName;
  const fullName = raw.fullName ?? (`${firstName} ${lastName}`.trim() || existing.fullName);

  return {
    ...existing,
    _meta: {
      ...existing._meta,
      source: 'apify-linkedin',
      syncedAt: new Date().toISOString(),
      note: 'Synced from LinkedIn public profile via Apify',
    },
    firstName,
    lastName,
    fullName,
    headline: raw.headline ?? raw.jobTitle ?? existing.headline,
    summary: raw.summary ?? raw.about ?? existing.summary,
    industry: raw.industry ?? raw.industryName ?? existing.industry,
    location: normalizeLocation(raw.location ?? raw.geoLocation, existing.location),
    experience: normalizeExperience(
      raw.experiences ?? raw.positions ?? raw.experience,
      existing.experience
    ),
    education: normalizeEducation(raw.educations ?? raw.education, existing.education),
    skills: normalizeSkills(raw.skills, existing.skills),
    certifications: normalizeCertifications(
      raw.licensesAndCertifications ?? raw.certifications,
      existing.certifications
    ),
    projects: normalizeProjects(raw.projects, existing.projects),
    languages: normalizeLanguages(raw.languages, existing.languages),
    honors: Array.isArray(raw.honors) && raw.honors.length > 0 ? raw.honors : existing.honors,
  };
}

function stripSyncTimestamp(profile) {
  const clone = structuredClone(profile);
  if (clone._meta) {
    delete clone._meta.syncedAt;
    delete clone._meta.source;
    delete clone._meta.note;
  }
  return clone;
}

async function main() {
  const token = process.env.APIFY_TOKEN?.trim();
  if (!token) {
    console.error('Missing APIFY_TOKEN environment variable.');
    process.exit(1);
  }

  const existing = JSON.parse(readFileSync(PROFILE_PATH, 'utf8'));
  const actorId = process.env.APIFY_ACTOR_ID?.trim() || DEFAULT_ACTOR_ID;
  const profileUrl = process.env.LINKEDIN_PROFILE_URL?.trim() || existing.linkedInUrl;

  if (!profileUrl) {
    console.error('Missing LINKEDIN_PROFILE_URL and existing linkedInUrl in profile.json.');
    process.exit(1);
  }

  const endpoint = `https://api.apify.com/v2/acts/${encodeURIComponent(actorId)}/run-sync-get-dataset-items?token=${encodeURIComponent(token)}`;
  console.log(`Running Apify actor "${actorId}" for ${profileUrl}...`);

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ profileUrls: [profileUrl] }),
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Apify API error (${response.status}): ${errorText}`);
  }

  const items = await response.json();
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Apify actor returned no dataset items.');
  }

  const merged = mapApifyProfile(items[0], existing);
  const prevComparable = JSON.stringify(stripSyncTimestamp(existing));
  const nextComparable = JSON.stringify(stripSyncTimestamp(merged));

  if (prevComparable === nextComparable) {
    console.log('No profile changes detected. Skipping profile.json update.');
    return;
  }

  writeFileSync(PROFILE_PATH, `${JSON.stringify(merged, null, 2)}\n`, 'utf8');
  console.log(`Updated ${PROFILE_PATH} successfully.`);
}

const isMainModule = process.argv[1] && resolve(process.argv[1]) === __filename;
if (isMainModule) {
  main().catch((err) => {
    console.error('LinkedIn sync failed:', err.message);
    process.exit(1);
  });
}
