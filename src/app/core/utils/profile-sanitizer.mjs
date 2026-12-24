/**
 * Shared privacy sanitizer for LinkedIn sync/import pipelines.
 * Strips personal email addresses and non-public contact fields before
 * writing src/assets/data/profile.synced.json.
 */

import { isSafeHttpUrl, isSafeImageUrlOrAssetPath } from './url-validation.mjs';

const PRIVATE_TOP_LEVEL_KEYS = [
  'Email Address',
  'emailAddress',
  'emails',
  'phone',
  'phoneNumber',
  'phoneNumbers',
  'Phone Numbers',
  'mobile',
  'address',
  'Address',
  'streetAddress',
  'birthDate',
  'Birth Date',
  'birthday',
  'instantMessengers',
  'Instant Messengers',
  'twitterHandles',
  'Twitter Handles',
];

const PUBLIC_CONTACT_KEYS = new Set(['website', 'github', 'twitter']);
const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;

function sanitizeExternalUrl(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return isSafeHttpUrl(trimmed) ? trimmed : null;
}

function sanitizeImageAssetUrl(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  return isSafeImageUrlOrAssetPath(trimmed) ? trimmed : null;
}

function sanitizePublicContactValue(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^mailto:/i.test(trimmed)) return null;
  if (EMAIL_PATTERN.test(trimmed)) return null;
  if (!isSafeHttpUrl(trimmed)) return null;
  return trimmed;
}

/**
 * Returns a deep-cloned, privacy-sanitized copy of a synced LinkedIn profile.
 * Always enforces `email: null` and `contactInfo.email: null`, removes
 * non-public contact or export fields, and strips unsafe URL schemes.
 */
export function sanitizeSyncedProfile(profile) {
  const sanitized = structuredClone(profile ?? {});

  for (const key of PRIVATE_TOP_LEVEL_KEYS) {
    delete sanitized[key];
  }

  sanitized.email = null;

  if ('linkedInUrl' in sanitized) {
    sanitized.linkedInUrl = sanitizeExternalUrl(sanitized.linkedInUrl);
  }

  if ('profilePictureUrl' in sanitized) {
    sanitized.profilePictureUrl = sanitizeImageAssetUrl(sanitized.profilePictureUrl);
  }

  if (Array.isArray(sanitized.experience)) {
    sanitized.experience = sanitized.experience.map((entry) => {
      if (!entry || typeof entry !== 'object') return entry;
      if ('companyLogoUrl' in entry) {
        entry.companyLogoUrl = sanitizeExternalUrl(entry.companyLogoUrl);
      }
      return entry;
    });
  }

  if (Array.isArray(sanitized.certifications)) {
    sanitized.certifications = sanitized.certifications.map((entry) => {
      if (!entry || typeof entry !== 'object') return entry;
      if ('credentialUrl' in entry) {
        entry.credentialUrl = sanitizeExternalUrl(entry.credentialUrl);
      }
      return entry;
    });
  }

  if (Array.isArray(sanitized.projects)) {
    sanitized.projects = sanitized.projects.map((entry) => {
      if (!entry || typeof entry !== 'object') return entry;
      if ('url' in entry) {
        entry.url = sanitizeExternalUrl(entry.url);
      }
      if (Array.isArray(entry.images)) {
        entry.images = entry.images.map(sanitizeExternalUrl).filter((url) => url !== null);
      }
      return entry;
    });
  }

  const rawContactInfo =
    sanitized.contactInfo && typeof sanitized.contactInfo === 'object' ? sanitized.contactInfo : {};

  const cleanContactInfo = {
    email: null,
    website: null,
    github: null,
    twitter: null,
  };

  for (const key of PUBLIC_CONTACT_KEYS) {
    if (key in rawContactInfo) {
      cleanContactInfo[key] = sanitizePublicContactValue(rawContactInfo[key]);
    }
  }

  sanitized.contactInfo = cleanContactInfo;

  return sanitized;
}
