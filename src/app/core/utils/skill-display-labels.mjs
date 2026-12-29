/**
 * Pure, dependency-free locale-aware skill display label mapping.
 * Kept separate from profile-curation.mjs so eager callers (e.g. recruiter-brief.ts)
 * can format skill labels without hoisting deferred-only curation helpers into main.js.
 */

/** Aliases para unificar nombres que varían entre profile.skills y experience.skills */
export const SKILL_ALIASES = Object.freeze({
  ia: 'ai',
  'cascading style sheets': 'css',
  'front-end engineering': 'front-end development',
});

/** Etiquetas canónicas de visualización para alias, abreviaturas y categorías duplicadas */
export const CANONICAL_SKILL_LABELS = Object.freeze({
  ai: 'AI',
  css: 'CSS',
  'front-end development': 'Front-End Development',
});

/** Etiquetas localizadas al español para habilidades conceptuales (preservando nombres propios) */
export const SPANISH_SKILL_LABELS = Object.freeze({
  ai: 'IA',
  'architectural design': 'Diseño Arquitectónico',
  'design patterns': 'Patrones de Diseño',
  'front-end development': 'Desarrollo Front-End',
  'team management': 'Gestión de Equipos',
  mentoring: 'Mentoría',
  'browser apis': 'APIs del Navegador',
  'application security': 'Seguridad de Aplicaciones',
  'nx monorepo': 'Monorrepo Nx',
  'ai workflows': 'Flujos de IA',
  subagents: 'Subagentes',
  'custom skills': 'Skills Personalizadas',
});

/**
 * Normaliza un nombre de habilidad para comparaciones consistentes.
 * Extrae alias entre paréntesis al final (ej. "Cascading Style Sheets (CSS)" -> "css")
 * y aplica SKILL_ALIASES (ej. "IA" -> "ai").
 */
export function normalizeSkillName(raw) {
  if (!raw) return '';
  let value = String(raw).toLowerCase().trim();
  const parenAtEnd = value.match(/\(([^)]+)\)\s*$/);
  if (parenAtEnd) {
    value = parenAtEnd[1].trim();
  } else {
    value = value.replace(/\s*\([^)]*\)\s*/g, '').trim();
  }
  return SKILL_ALIASES[value] ?? value;
}

/**
 * Devuelve la etiqueta canónica de visualización para una habilidad.
 * Normaliza alias en español ("IA" -> "AI"), etiquetas verbosas ("Cascading Style Sheets (CSS)" -> "CSS")
 * y categorías genéricas duplicadas ("Front-end Engineering" / "Front-End Development").
 */
export function normalizeSkillDisplayLabel(raw) {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const normalized = normalizeSkillName(trimmed);
  if (Object.hasOwn(CANONICAL_SKILL_LABELS, normalized)) {
    return CANONICAL_SKILL_LABELS[normalized];
  }
  return trimmed;
}

/**
 * Devuelve la etiqueta visible de una habilidad adaptada al idioma solicitado.
 * En español ('es') traduce habilidades conceptuales manteniendo nombres propios y acrónimos técnicos.
 * En inglés ('en' u otros valores) devuelve la etiqueta canónica normalizada.
 */
export function formatSkillDisplayLabel(raw, locale = 'en') {
  if (typeof raw !== 'string') return '';
  const trimmed = raw.trim();
  if (!trimmed) return '';

  const normalized = normalizeSkillName(trimmed);
  if (locale === 'es' && Object.hasOwn(SPANISH_SKILL_LABELS, normalized)) {
    return SPANISH_SKILL_LABELS[normalized];
  }

  return normalizeSkillDisplayLabel(trimmed);
}
