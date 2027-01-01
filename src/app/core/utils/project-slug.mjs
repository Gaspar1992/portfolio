/**
 * Pure runtime-agnostic project slug resolution helpers.
 * Kept free of deferred-only dependencies so eager hash navigation never hoists
 * deferred URL validators into the initial bundle.
 */

/**
 * Converts a display string into a deterministic ASCII kebab-case hash segment.
 */
export function slugifyHashSegment(raw) {
  if (typeof raw !== 'string' || !raw) return '';
  return raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Resolves a stable slug for any featured or archived project.
 */
export function resolveProjectSlug(project) {
  if (!project || typeof project !== 'object') return '';
  const explicit = typeof project.slug === 'string' ? project.slug.trim() : '';
  if (explicit) return explicit.toLowerCase();
  const fromName = typeof project.name === 'string' ? slugifyHashSegment(project.name) : '';
  if (fromName) return fromName;
  return typeof project.id === 'string' ? project.id.trim().toLowerCase() : '';
}
