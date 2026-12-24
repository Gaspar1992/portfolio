/**
 * Shared privacy sanitizer for LinkedIn sync/import pipelines.
 * Strips personal email addresses and non-public contact fields before
 * writing src/assets/data/profile.synced.json.
 */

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

function sanitizePublicContactValue(value) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (/^mailto:/i.test(trimmed)) return null;
  if (EMAIL_PATTERN.test(trimmed)) return null;
  return trimmed;
}

/**
 * Returns a deep-cloned, privacy-sanitized copy of a synced LinkedIn profile.
 * Always enforces `email: null` and `contactInfo.email: null`, and removes
 * non-public contact or export fields.
 */
export function sanitizeSyncedProfile(profile) {
  const sanitized = structuredClone(profile ?? {});

  for (const key of PRIVATE_TOP_LEVEL_KEYS) {
    delete sanitized[key];
  }

  sanitized.email = null;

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
