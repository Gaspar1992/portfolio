/**
 * Shared runtime-agnostic URL and relative asset path validators.
 * Used by both Angular TypeScript schemas and Node.js sync/metadata scripts.
 */

const HTTP_URL_PREFIX_PATTERN = /^https?:\/\//i;

function hasControlCharacters(value) {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

/**
 * Returns true only for valid absolute HTTP(S) URLs using the standard URL parser.
 */
export function isSafeHttpUrl(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || hasControlCharacters(trimmed)) return false;
  if (!HTTP_URL_PREFIX_PATTERN.test(trimmed)) return false;

  try {
    const parsed = new URL(trimmed);
    return (
      (parsed.protocol === 'https:' || parsed.protocol === 'http:') && Boolean(parsed.hostname)
    );
  } catch {
    return false;
  }
}

/**
 * Returns true only for clean relative local asset paths without scheme prefixes (:),
 * leading slashes (/), protocol-relative prefixes (//), backslashes (\), or path traversal (..).
 */
export function isSafeRelativeAssetPath(value) {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed !== value || hasControlCharacters(trimmed)) return false;
  if (trimmed.startsWith('/')) return false;
  if (
    trimmed.includes(':') ||
    trimmed.includes('//') ||
    trimmed.includes('\\') ||
    trimmed.includes('..')
  ) {
    return false;
  }

  const segments = trimmed.split('/');
  return segments.every((segment) => segment.length > 0 && segment !== '.' && segment !== '..');
}

/**
 * Returns true if the value is either a safe HTTP(S) URL or a safe relative asset path.
 */
export function isSafeImageUrlOrAssetPath(value) {
  return isSafeHttpUrl(value) || isSafeRelativeAssetPath(value);
}
