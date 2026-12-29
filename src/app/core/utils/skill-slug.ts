import { slugifyHashSegment } from './hash-navigation';
import { normalizeSkillName } from './profile-curation.mjs';

/**
 * Resolves a stable, normalized hash slug for a skill name.
 * Kept outside the eager `@core` barrel so `profile-curation.mjs` stays in deferred chunks.
 */
export function resolveSkillSlug(skillName: string): string {
  const normalized = normalizeSkillName(skillName);
  return slugifyHashSegment(normalized || skillName);
}
