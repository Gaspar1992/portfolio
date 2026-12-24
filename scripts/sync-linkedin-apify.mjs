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
import { parseLinkedInProfile } from '../src/app/core/schemas/profile.schema.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const PROFILE_PATH = join(__dirname, '..', 'src', 'assets', 'data', 'profile.json');
const DEFAULT_ACTOR_ID = 'dev_fusion~linkedin-profile-scraper';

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

export function normalizeLocation(raw, fallback) {
  if (!raw) return fallback;
  if (typeof raw === 'string') {
    const [city, ...rest] = raw.split(',').map((part) => part.trim());
    return {
      city: city || fallback.city,
      country: rest.join(', ') || fallback.country,
      countryCode: fallback.countryCode ?? null,
    };
  }
  return {
    city: raw.city ?? raw.addressLocality ?? fallback.city ?? null,
    country: raw.country ?? raw.countryName ?? raw.addressCountry ?? fallback.country ?? null,
    countryCode: raw.countryCode ?? fallback.countryCode ?? null,
  };
}

export function normalizeExperience(rawList, fallback) {
  if (!Array.isArray(rawList) || rawList.length === 0) return fallback;
  return rawList.map((item, index) => {
    const startDate =
      toIsoDate(item.startDate ?? item.startsAt ?? item.timePeriod?.startDate) ?? '1970-01-01';
    const endDate = toIsoDate(item.endDate ?? item.endsAt ?? item.timePeriod?.endDate);
    const isCurrent = Boolean(item.isCurrent ?? item.current ?? endDate === null);

    return {
      id: item.id ?? `exp-${String(index + 1).padStart(3, '0')}`,
      title: item.title ?? item.position ?? item.role ?? '',
      company: item.company ?? item.companyName ?? item.organization ?? null,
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
  return rawList.map((item, index) => ({
    id: item.id ?? `edu-${String(index + 1).padStart(3, '0')}`,
    school: item.school ?? item.schoolName ?? item.institution ?? '',
    degree: item.degree ?? item.degreeName ?? null,
    fieldOfStudy: item.fieldOfStudy ?? item.field ?? null,
    startDate: toIsoDate(item.startDate ?? item.startsAt) ?? '1970-01-01',
    endDate: toIsoDate(item.endDate ?? item.endsAt),
    grade: item.grade ?? null,
    activities: item.activities ?? item.description ?? null,
  }));
}

export function normalizeSkills(rawList, fallback) {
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
  return rawList.map((item, index) => ({
    id: item.id ?? `cert-${String(index + 1).padStart(3, '0')}`,
    name: item.name ?? item.title ?? '',
    issuingOrganization: item.issuingOrganization ?? item.authority ?? item.issuer ?? '',
    issueDate: toIsoDate(item.issueDate ?? item.issuedAt ?? item.startsAt) ?? '1970-01-01',
    expirationDate: toIsoDate(item.expirationDate ?? item.expiresAt ?? item.endsAt),
    credentialUrl: item.credentialUrl ?? item.url ?? null,
  }));
}

export function normalizeProjects(rawList, fallback) {
  if (!Array.isArray(rawList) || rawList.length === 0) return fallback;

  const fallbackById = new Map((fallback ?? []).map((proj) => [proj.id, proj]));
  const fallbackByName = new Map(
    (fallback ?? []).map((proj) => [proj.name.trim().toLowerCase(), proj])
  );

  return rawList.map((item, index) => {
    const name = item.name ?? item.title ?? '';
    const existingProject =
      (item.id ? fallbackById.get(item.id) : undefined) ??
      fallbackByName.get(name.trim().toLowerCase());

    const rawTechnologies = Array.isArray(item.technologies)
      ? item.technologies.filter((tech) => typeof tech === 'string' && tech.trim().length > 0)
      : [];
    const technologies =
      rawTechnologies.length > 0 ? rawTechnologies : (existingProject?.technologies ?? []);

    const project = {
      id: item.id ?? existingProject?.id ?? `proj-${String(index + 1).padStart(3, '0')}`,
      name,
      description: item.description ?? existingProject?.description ?? null,
      url: item.url ?? existingProject?.url ?? null,
      technologies,
      startDate:
        toIsoDate(item.startDate ?? item.startsAt) ?? existingProject?.startDate ?? '1970-01-01',
      endDate: toIsoDate(item.endDate ?? item.endsAt),
    };

    const associatedWith = item.associatedWith ?? existingProject?.associatedWith;
    if (associatedWith !== undefined) {
      project.associatedWith = associatedWith;
    }

    const images = Array.isArray(item.images)
      ? item.images.filter((img) => typeof img === 'string' && img.trim().length > 0)
      : existingProject?.images;
    if (images !== undefined) {
      project.images = images;
    }

    return project;
  });
}

export function normalizeLanguages(rawList, fallback) {
  if (!Array.isArray(rawList) || rawList.length === 0) return fallback;
  return rawList.map((item) => ({
    language: item.language ?? item.name ?? '',
    proficiency: item.proficiency ?? item.level ?? '',
  }));
}

export function normalizeHonors(rawList, fallback) {
  if (!Array.isArray(rawList) || rawList.length === 0) return fallback;

  const normalized = rawList
    .map((item) => {
      if (typeof item === 'string') {
        const title = item.trim();
        return title ? { title, description: '' } : null;
      }
      if (!item || typeof item !== 'object') {
        return null;
      }
      const title =
        typeof item.title === 'string'
          ? item.title.trim()
          : typeof item.name === 'string'
            ? item.name.trim()
            : '';
      if (!title) {
        return null;
      }
      const rawDescription = item.description ?? item.summary ?? '';
      const description = typeof rawDescription === 'string' ? rawDescription.trim() : '';
      return { title, description };
    })
    .filter(Boolean);

  return normalized.length > 0 ? normalized : fallback;
}

export function mapApifyProfile(raw, existing) {
  const firstName = raw.firstName ?? existing.firstName;
  const lastName = raw.lastName ?? existing.lastName;
  const fullName =
    raw.fullName ??
    (typeof firstName === 'string' && typeof lastName === 'string'
      ? `${firstName} ${lastName}`.trim() || existing.fullName
      : existing.fullName);

  const meta = {
    source: 'apify-linkedin',
    syncedAt: new Date().toISOString(),
    profileId: existing._meta?.profileId,
    note: 'Synced from LinkedIn public profile via Apify',
  };
  if (existing._meta?.endorsementsCalculatedAt !== undefined) {
    meta.endorsementsCalculatedAt = existing._meta.endorsementsCalculatedAt;
  }

  const merged = {
    ...existing,
    _meta: meta,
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
    honors: normalizeHonors(raw.honors ?? raw.honorsAndAwards, existing.honors),
  };

  return parseLinkedInProfile(merged);
}

export function stripSyncTimestamp(profile) {
  const clone = structuredClone(profile);
  if (clone._meta) {
    delete clone._meta.syncedAt;
    delete clone._meta.source;
    delete clone._meta.note;
  }
  return clone;
}

export async function main() {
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

  const validated = parseLinkedInProfile(merged);
  writeFileSync(PROFILE_PATH, `${JSON.stringify(validated, null, 2)}\n`, 'utf8');
  console.log(`Updated ${PROFILE_PATH} successfully.`);
}

if (process.argv[1] && resolve(process.argv[1]) === __filename) {
  main().catch((err) => {
    console.error('LinkedIn sync failed:', err.message);
    process.exit(1);
  });
}
