/**
 * Shared runtime-agnostic project `#projects/<slug>` deep-link helpers.
 * Used by deferred Angular utilities (Recruiter Brief) and Node.js CV/llms generators.
 */
import { resolveProjectSlug, slugifyHashSegment } from './project-slug.mjs';
import { isSafeHttpUrl } from './url-validation.mjs';

export { resolveProjectSlug, slugifyHashSegment };

/**
 * Builds a validated `<baseUrl>#projects/<slug>` deep link, preserving or applying
 * `?lang=es` when `locale === 'es'`. Returns `null` if the base URL, slug, or
 * resulting URL is invalid.
 */
export function buildProjectDeepLink(baseUrl, projectOrSlug, locale) {
  if (!isSafeHttpUrl(baseUrl)) return null;

  const slug =
    typeof projectOrSlug === 'string'
      ? projectOrSlug.trim().toLowerCase()
      : resolveProjectSlug(projectOrSlug);
  if (!slug) return null;

  try {
    const parsed = new URL(baseUrl.trim());
    if (!parsed.pathname.endsWith('/')) {
      parsed.pathname = `${parsed.pathname}/`;
    }
    if (locale === 'es') {
      parsed.searchParams.set('lang', 'es');
    }
    parsed.hash = `projects/${encodeURIComponent(slug)}`;
    const candidate = parsed.toString();
    return isSafeHttpUrl(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

/**
 * Resolves a project's clickable URL: prefers a validated external `project.url`
 * and falls back to the localized `#projects/<slug>` deep link when absent or unsafe.
 */
export function resolveProjectUrl(project, baseUrl, locale) {
  if (isSafeHttpUrl(project?.url)) {
    return project.url.trim();
  }
  return buildProjectDeepLink(baseUrl, project, locale);
}
