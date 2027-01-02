/**
 * Pluggable LinkedIn profile sync provider adapters.
 *
 * Each provider adapter implements:
 * - id: canonical provider identifier
 * - displayName: human-readable label for diagnostics
 * - metaSource: value stored in profile._meta.source
 * - metaNote: value stored in profile._meta.note
 * - requiresApifyToken: whether APIFY_TOKEN is required
 * - getSecrets(env): list of secret values to redact from logs and reports
 * - validateConfig(context): returns { ok, status?, errors? }
 * - fetchPayload(context): async () => raw items array for strict core validation
 */

import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseCSV, transformLinkedInExport } from './import-linkedin-export.mjs';
import {
  cleanString,
  isProviderPlanBlockedError,
  sanitizeDiagnosticText,
  sanitizeSecret,
} from './linkedin-sync-core.mjs';

export const DEFAULT_SYNC_PROVIDER = 'apify';
export const DEFAULT_ACTOR_ID = 'dev_fusion~linkedin-profile-scraper';
export const SUPPORTED_SYNC_PROVIDERS = ['apify', 'http-json', 'linkedin-export', 'json-payload'];

const EXPORT_SECTION_NAMES = [
  'Profile',
  'Positions',
  'Education',
  'Skills',
  'Certifications',
  'Projects',
  'Languages',
  'Honors',
];

const EXPORT_SECTION_LOOKUP = new Map(
  EXPORT_SECTION_NAMES.map((name) => [name.toLowerCase(), name])
);

function isPlainObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function normalizeProviderName(rawValue) {
  const cleaned = cleanString(rawValue);
  if (!cleaned) return DEFAULT_SYNC_PROVIDER;
  const normalized = cleaned.toLowerCase();
  return normalized === 'auto' ? DEFAULT_SYNC_PROVIDER : normalized;
}

export function redactSecrets(text, secrets = []) {
  let result = typeof text === 'string' ? text : String(text ?? '');
  for (const secret of secrets) {
    if (typeof secret === 'string' && secret.trim()) {
      result = sanitizeSecret(result, secret);
    }
  }
  return result;
}

export function createProviderError(message, syncStatus = 'fetch-failed') {
  const error = new Error(message);
  error.syncStatus = syncStatus;
  return error;
}

export function normalizeProviderPayloadItems(payload) {
  if (Array.isArray(payload)) {
    return payload;
  }
  if (!isPlainObject(payload)) {
    return payload;
  }
  if (Array.isArray(payload.items)) {
    return payload.items;
  }
  if (Array.isArray(payload.data)) {
    return payload.data;
  }
  if (isPlainObject(payload.data)) {
    return [payload.data];
  }
  if (isPlainObject(payload.profile)) {
    return [payload.profile];
  }
  return [payload];
}

function isValidHttpUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function readRawJsonSource({ inlineJson, payloadFile, label }) {
  if (inlineJson) {
    try {
      return JSON.parse(inlineJson);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw createProviderError(`Invalid JSON in ${label}: ${msg}`, 'validation-failed');
    }
  }
  if (payloadFile) {
    let rawText;
    try {
      rawText = readFileSync(payloadFile, 'utf8');
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw createProviderError(`Could not read ${label} file: ${msg}`, 'fetch-failed');
    }
    try {
      return JSON.parse(rawText);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw createProviderError(`Invalid JSON in ${label} file: ${msg}`, 'validation-failed');
    }
  }
  return null;
}

function resolveExportSectionFile(rawKey, value) {
  const trimmed = cleanString(rawKey);
  if (!trimmed || trimmed.includes('/') || trimmed.includes('\\') || trimmed.includes('..')) {
    return null;
  }
  const match = trimmed.match(/^([a-z]+)(?:\.(json|csv))?$/i);
  if (!match) return null;

  const canonicalSection = EXPORT_SECTION_LOOKUP.get(match[1].toLowerCase());
  if (!canonicalSection) return null;

  const explicitExt = match[2]?.toLowerCase() ?? null;
  if (explicitExt === 'csv') {
    return typeof value === 'string'
      ? { filename: `${canonicalSection}.csv`, content: value }
      : null;
  }
  if (explicitExt === 'json') {
    const content = typeof value === 'string' ? value : JSON.stringify(value, null, 2);
    return { filename: `${canonicalSection}.json`, content };
  }
  if (typeof value === 'string') {
    return { filename: `${canonicalSection}.csv`, content: value };
  }
  if (typeof value === 'object' && value !== null) {
    return { filename: `${canonicalSection}.json`, content: JSON.stringify(value, null, 2) };
  }
  return null;
}

function extractRawExportIdentity(exportDir) {
  const jsonPath = join(exportDir, 'Profile.json');
  const csvPath = join(exportDir, 'Profile.csv');
  let rawProfile = null;

  if (existsSync(jsonPath)) {
    try {
      rawProfile = JSON.parse(readFileSync(jsonPath, 'utf8'));
    } catch {
      rawProfile = null;
    }
  } else if (existsSync(csvPath)) {
    try {
      rawProfile = parseCSV(readFileSync(csvPath, 'utf8'));
    } catch {
      rawProfile = null;
    }
  }

  if (!isPlainObject(rawProfile)) {
    return { hasExplicitIdentity: false, identityFields: {} };
  }

  const publicProfileUrl =
    cleanString(rawProfile['Public Profile URL']) ??
    cleanString(rawProfile.publicProfileUrl) ??
    cleanString(rawProfile['URL To Your Public Profile']) ??
    cleanString(rawProfile.linkedinUrl) ??
    cleanString(rawProfile.linkedInUrl);
  const publicIdentifier =
    cleanString(rawProfile.publicIdentifier) ?? cleanString(rawProfile.vanityName);

  const hasExplicitIdentity = Boolean(publicProfileUrl || publicIdentifier);
  const identityFields = {};
  if (publicProfileUrl) {
    identityFields.linkedInUrl = publicProfileUrl;
  }
  if (publicIdentifier) {
    identityFields.publicIdentifier = publicIdentifier;
  }
  return { hasExplicitIdentity, identityFields };
}

function loadLinkedInExportAsPayload({ exportDir, existing }) {
  const { hasExplicitIdentity, identityFields } = extractRawExportIdentity(exportDir);
  let transformed;
  try {
    transformed = transformLinkedInExport({ exportDir, existingProfile: existing });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    throw createProviderError(`LinkedIn export transformation failed: ${msg}`, 'validation-failed');
  }

  const item = {
    ...transformed,
    ...identityFields,
  };

  // Preserve strict identity verification: do not allow fallback vanityName from existingProfile
  // to bypass identity checks when the export itself omits any identity field.
  if (!hasExplicitIdentity) {
    delete item.linkedInUrl;
    delete item.linkedinUrl;
    delete item.vanityName;
    delete item.publicIdentifier;
  }

  return [item];
}

export const apifyProvider = {
  id: 'apify',
  displayName: 'Apify',
  metaSource: 'apify-linkedin',
  metaNote: 'Synced from LinkedIn public profile via Apify',
  requiresApifyToken: true,
  getSecrets(env = process.env) {
    return [env.APIFY_TOKEN].filter(
      (value) => typeof value === 'string' && value.trim().length > 0
    );
  },
  validateConfig({ env = process.env }) {
    const token = cleanString(env.APIFY_TOKEN);
    const payloadFile = cleanString(env.APIFY_PAYLOAD_FILE);
    if (!token && !payloadFile) {
      return {
        ok: false,
        status: 'missing-credentials',
        errors: ['Missing APIFY_TOKEN environment variable.'],
      };
    }
    return { ok: true };
  },
  async fetchPayload({ env = process.env, profileUrl, fetchImpl = fetch }) {
    const token = cleanString(env.APIFY_TOKEN);
    const payloadFile = cleanString(env.APIFY_PAYLOAD_FILE);
    const actorId = cleanString(env.APIFY_ACTOR_ID) || DEFAULT_ACTOR_ID;

    if (payloadFile) {
      const rawText = readFileSync(payloadFile, 'utf8');
      return JSON.parse(rawText);
    }

    const endpoint = `https://api.apify.com/v2/acts/${encodeURIComponent(actorId)}/run-sync-get-dataset-items`;
    console.log(`Running Apify actor "${actorId}" for ${profileUrl}...`);

    const response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ profileUrls: [profileUrl] }),
    });

    if (!response.ok) {
      const rawErrorText = await response.text();
      const safeErrorText = sanitizeDiagnosticText(sanitizeSecret(rawErrorText, token));
      const message = `Apify API error (${response.status}): ${safeErrorText || 'Empty error response'}`;
      const isPlanBlocked =
        response.status === 402 ||
        isProviderPlanBlockedError(safeErrorText, { statusCode: response.status });
      throw createProviderError(message, isPlanBlocked ? 'provider-plan-blocked' : 'fetch-failed');
    }

    return response.json();
  },
};

export const httpJsonProvider = {
  id: 'http-json',
  displayName: 'HTTP JSON API',
  metaSource: 'http-json-linkedin',
  metaNote: 'Synced from LinkedIn public profile via HTTP JSON provider',
  requiresApifyToken: false,
  getSecrets(env = process.env) {
    return [env.LINKEDIN_PROVIDER_TOKEN, env.APIFY_TOKEN].filter(
      (value) => typeof value === 'string' && value.trim().length > 0
    );
  },
  validateConfig({ env = process.env }) {
    const providerUrl = cleanString(env.LINKEDIN_PROVIDER_URL);
    const payloadFile = cleanString(env.LINKEDIN_PROVIDER_PAYLOAD_FILE);
    const method = (cleanString(env.LINKEDIN_PROVIDER_METHOD) || 'GET').toUpperCase();

    if (!providerUrl && !payloadFile) {
      return {
        ok: false,
        status: 'missing-credentials',
        errors: ['Missing LINKEDIN_PROVIDER_URL environment variable for http-json provider.'],
      };
    }

    if (
      providerUrl &&
      !isValidHttpUrl(providerUrl.replace('{profileUrl}', 'https://linkedin.com/in/example'))
    ) {
      return {
        ok: false,
        status: 'configuration-error',
        errors: ['LINKEDIN_PROVIDER_URL must be a valid http:// or https:// URL.'],
      };
    }

    if (method !== 'GET' && method !== 'POST') {
      return {
        ok: false,
        status: 'configuration-error',
        errors: [`Unsupported LINKEDIN_PROVIDER_METHOD "${method}". Supported methods: GET, POST.`],
      };
    }

    return { ok: true };
  },
  async fetchPayload({ env = process.env, profileUrl, fetchImpl = fetch }) {
    const payloadFile = cleanString(env.LINKEDIN_PROVIDER_PAYLOAD_FILE);
    if (payloadFile) {
      const parsed = readRawJsonSource({
        payloadFile,
        label: 'LINKEDIN_PROVIDER_PAYLOAD_FILE',
      });
      return normalizeProviderPayloadItems(parsed);
    }

    const rawUrl = cleanString(env.LINKEDIN_PROVIDER_URL);
    const token = cleanString(env.LINKEDIN_PROVIDER_TOKEN);
    const method = (cleanString(env.LINKEDIN_PROVIDER_METHOD) || 'GET').toUpperCase();
    const authHeader = cleanString(env.LINKEDIN_PROVIDER_AUTH_HEADER) || 'Authorization';

    let endpoint = rawUrl;
    if (endpoint.includes('{profileUrl}')) {
      endpoint = endpoint.replaceAll('{profileUrl}', encodeURIComponent(profileUrl));
    } else if (method === 'GET' && profileUrl) {
      const parsedUrl = new URL(endpoint);
      if (
        env.LINKEDIN_PROVIDER_APPEND_URL !== 'false' &&
        !parsedUrl.searchParams.has('url') &&
        !parsedUrl.searchParams.has('profileUrl')
      ) {
        parsedUrl.searchParams.set('url', profileUrl);
      }
      endpoint = parsedUrl.toString();
    }

    const headers = {
      Accept: 'application/json',
    };
    if (token) {
      headers[authHeader] =
        authHeader.toLowerCase() === 'authorization' ? `Bearer ${token}` : token;
    }

    const requestInit = {
      method,
      headers,
    };
    if (method === 'POST') {
      headers['Content-Type'] = 'application/json';
      requestInit.body = JSON.stringify({ profileUrl });
    }

    console.log(`Fetching LinkedIn profile via HTTP JSON provider (${method})...`);
    const response = await fetchImpl(endpoint, requestInit);

    if (!response.ok) {
      const rawErrorText = await response.text();
      const safeErrorText = sanitizeDiagnosticText(redactSecrets(rawErrorText, [token]));
      const message = `HTTP JSON provider API error (${response.status}): ${safeErrorText || 'Empty error response'}`;
      const isPlanBlocked =
        response.status === 402 ||
        isProviderPlanBlockedError(safeErrorText, { statusCode: response.status });
      throw createProviderError(message, isPlanBlocked ? 'provider-plan-blocked' : 'fetch-failed');
    }

    const data = await response.json();
    return normalizeProviderPayloadItems(data);
  },
};

export const jsonPayloadProvider = {
  id: 'json-payload',
  displayName: 'JSON Payload',
  metaSource: 'json-payload-linkedin',
  metaNote: 'Synced from LinkedIn profile JSON fallback payload',
  requiresApifyToken: false,
  getSecrets(env = process.env) {
    return [env.APIFY_TOKEN, env.LINKEDIN_PROVIDER_TOKEN].filter(
      (value) => typeof value === 'string' && value.trim().length > 0
    );
  },
  validateConfig({ env = process.env }) {
    const inlineJson = cleanString(env.LINKEDIN_FALLBACK_PAYLOAD_JSON);
    const payloadFile =
      cleanString(env.LINKEDIN_PAYLOAD_FILE) || cleanString(env.APIFY_PAYLOAD_FILE);
    if (!inlineJson && !payloadFile) {
      return {
        ok: false,
        status: 'missing-credentials',
        errors: [
          'Missing LINKEDIN_FALLBACK_PAYLOAD_JSON or LINKEDIN_PAYLOAD_FILE for json-payload fallback provider.',
        ],
      };
    }
    return { ok: true };
  },
  async fetchPayload({ env = process.env }) {
    const inlineJson = cleanString(env.LINKEDIN_FALLBACK_PAYLOAD_JSON);
    const payloadFile =
      cleanString(env.LINKEDIN_PAYLOAD_FILE) || cleanString(env.APIFY_PAYLOAD_FILE);
    const parsed = readRawJsonSource({
      inlineJson,
      payloadFile,
      label: inlineJson ? 'LINKEDIN_FALLBACK_PAYLOAD_JSON' : 'LINKEDIN_PAYLOAD_FILE',
    });
    return normalizeProviderPayloadItems(parsed);
  },
};

export const linkedinExportProvider = {
  id: 'linkedin-export',
  displayName: 'LinkedIn Export',
  metaSource: 'linkedin-export',
  metaNote: 'Synced from official LinkedIn export',
  requiresApifyToken: false,
  getSecrets(env = process.env) {
    return [env.APIFY_TOKEN, env.LINKEDIN_PROVIDER_TOKEN].filter(
      (value) => typeof value === 'string' && value.trim().length > 0
    );
  },
  validateConfig({ env = process.env }) {
    const inlineJson = cleanString(env.LINKEDIN_FALLBACK_PAYLOAD_JSON);
    const payloadFile = cleanString(env.LINKEDIN_PAYLOAD_FILE);
    const exportDir = cleanString(env.LINKEDIN_EXPORT_DIR);

    if (!inlineJson && !payloadFile && !exportDir) {
      return {
        ok: false,
        status: 'missing-credentials',
        errors: [
          'Missing LINKEDIN_EXPORT_DIR, LINKEDIN_FALLBACK_PAYLOAD_JSON, or LINKEDIN_PAYLOAD_FILE for linkedin-export fallback provider.',
        ],
      };
    }

    if (!inlineJson && !payloadFile && exportDir) {
      if (!existsSync(exportDir) || !statSync(exportDir).isDirectory()) {
        return {
          ok: false,
          status: 'configuration-error',
          errors: [`LINKEDIN_EXPORT_DIR does not exist or is not a directory: ${exportDir}`],
        };
      }
    }

    return { ok: true };
  },
  async fetchPayload({ env = process.env, existing }) {
    const inlineJson = cleanString(env.LINKEDIN_FALLBACK_PAYLOAD_JSON);
    const payloadFile = cleanString(env.LINKEDIN_PAYLOAD_FILE);
    const exportDir = cleanString(env.LINKEDIN_EXPORT_DIR);

    if (inlineJson || payloadFile) {
      const bundle = readRawJsonSource({
        inlineJson,
        payloadFile,
        label: inlineJson ? 'LINKEDIN_FALLBACK_PAYLOAD_JSON' : 'LINKEDIN_PAYLOAD_FILE',
      });

      if (!isPlainObject(bundle)) {
        throw createProviderError(
          'LinkedIn export fallback payload must be a JSON object mapping export sections or filenames (e.g. Profile, Positions).',
          'validation-failed'
        );
      }

      const tempExportDir = mkdtempSync(join(tmpdir(), 'linkedin-export-fallback-'));
      try {
        let writtenFiles = 0;
        for (const [key, value] of Object.entries(bundle)) {
          const resolved = resolveExportSectionFile(key, value);
          if (!resolved) continue;
          writeFileSync(join(tempExportDir, resolved.filename), resolved.content, 'utf8');
          writtenFiles += 1;
        }

        if (writtenFiles === 0) {
          throw createProviderError(
            'LinkedIn export fallback payload contained no recognized export sections (Profile, Positions, Education, Skills, Certifications, Projects, Languages, Honors).',
            'validation-failed'
          );
        }

        return loadLinkedInExportAsPayload({ exportDir: tempExportDir, existing });
      } finally {
        rmSync(tempExportDir, { recursive: true, force: true });
      }
    }

    return loadLinkedInExportAsPayload({ exportDir, existing });
  },
};

export const BUILT_IN_PROVIDERS = Object.freeze({
  apify: apifyProvider,
  'http-json': httpJsonProvider,
  'linkedin-export': linkedinExportProvider,
  'json-payload': jsonPayloadProvider,
});

export function resolveSyncProvider(rawProviderName, customProviders = null) {
  const providerName = normalizeProviderName(rawProviderName);
  if (customProviders && typeof customProviders === 'object' && providerName in customProviders) {
    return customProviders[providerName];
  }
  return BUILT_IN_PROVIDERS[providerName] ?? null;
}
