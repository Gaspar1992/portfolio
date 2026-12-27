/**
 * Módulo puro compartido de curación de perfil y habilidades.
 * Usado por SkillsComponent, ExperienceComponent y scripts/generate-cv-pdf.mjs.
 */

export const HEADLINER_COUNT = 3;

/** Aliases para unificar nombres que varían entre profile.skills y experience.skills */
export const SKILL_ALIASES = Object.freeze({
  ia: 'ai',
  'cascading style sheets': 'css',
});

/**
 * Mapa de taxonomía para vincular etiquetas específicas de proyectos o roles
 * con sus habilidades canónicas sin alterar las etiquetas visibles.
 */
export const SKILL_TAXONOMY_ALIASES = Object.freeze({
  'ai workflows': Object.freeze(['ai']),
  mcps: Object.freeze(['ai']),
  subagents: Object.freeze(['ai']),
  'custom skills': Object.freeze(['ai']),
  'front-end engineering': Object.freeze(['front-end development']),
  'front-end development': Object.freeze(['front-end engineering']),
});

/** Etiquetas canónicas de visualización para alias, abreviaturas y categorías duplicadas */
export const CANONICAL_SKILL_LABELS = Object.freeze({
  ai: 'AI',
  css: 'CSS',
  'front-end development': 'Front-End Development',
  'front-end engineering': 'Front-End Development',
});

/** Etiquetas genéricas de LinkedIn excluidas del podio LEADING ROLES */
export const GENERIC_PODIUM_SKILLS = new Set([
  'front-end development',
  'front-end engineering',
  'html',
  'css',
  'git',
]);

/** Pesos de prioridad para tecnologías diferenciadoras de arquitectura front-end */
export const SKILL_PRIORITY_WEIGHTS = Object.freeze({
  angular: 100,
  typescript: 95,
  'nx monorepo': 90,
  'architectural design': 85,
  'design patterns': 80,
  ai: 75,
});

const GENERIC_SKILL_PRIORITY = -10;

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
 * Resuelve todas las claves canónicas de evidencia asociadas a una etiqueta de habilidad o tecnología.
 * Incluye siempre la clave normalizada propia y cualquier alias de taxonomía en SKILL_TAXONOMY_ALIASES,
 * sin duplicados y en orden determinista.
 */
export function resolveSkillEvidenceKeys(raw) {
  const normalized = normalizeSkillName(raw);
  if (!normalized) return [];

  const keys = [normalized];
  if (Object.hasOwn(SKILL_TAXONOMY_ALIASES, normalized)) {
    for (const alias of SKILL_TAXONOMY_ALIASES[normalized]) {
      const normalizedAlias = normalizeSkillName(alias);
      if (normalizedAlias && !keys.includes(normalizedAlias)) {
        keys.push(normalizedAlias);
      }
    }
  }
  return keys;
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

/** Indica si una habilidad es una categoría genérica excluida del podio */
export function isGenericSkill(name) {
  return GENERIC_PODIUM_SKILLS.has(normalizeSkillName(name));
}

/** Devuelve el peso de prioridad de una habilidad (mayor = más prioritaria) */
export function getSkillPriority(name) {
  const normalized = normalizeSkillName(name);
  if (Object.hasOwn(SKILL_PRIORITY_WEIGHTS, normalized)) {
    return SKILL_PRIORITY_WEIGHTS[normalized];
  }
  if (GENERIC_PODIUM_SKILLS.has(normalized)) {
    return GENERIC_SKILL_PRIORITY;
  }
  return 0;
}

/** Ordena de forma estable e inmutable una lista de habilidades según la taxonomía de prioridad */
export function sortSkillsByPriority(skills) {
  if (!Array.isArray(skills)) return [];
  return [...skills].sort((a, b) => getSkillPriority(b) - getSkillPriority(a));
}

/** Comparador para el podio LEADING ROLES: prioridad técnica, nº de roles, años totales */
export function compareHeadlinerSkills(a, b) {
  return (
    getSkillPriority(b.name) - getSkillPriority(a.name) ||
    b.count - a.count ||
    b.totalYears - a.totalYears
  );
}

/** Comparador para la sección STARRING: prioridad técnica, años totales, nº de roles */
export function compareExpertSkills(a, b) {
  return (
    getSkillPriority(b.name) - getSkillPriority(a.name) ||
    b.totalYears - a.totalYears ||
    b.count - a.count
  );
}

/**
 * Marca las top N habilidades protagonistas (LEADING ROLES), excluyendo categorías genéricas
 * y priorizando tecnologías diferenciadoras.
 */
export function markHeadliners(scored, maxCount = HEADLINER_COUNT) {
  const headliners = [...scored]
    .filter((s) => s.isExpert && s.isCurrent && !isGenericSkill(s.name))
    .sort(compareHeadlinerSkills)
    .slice(0, maxCount);
  const headlinerNames = new Set(headliners.map((s) => s.name));
  return scored.map((s) => ({ ...s, isHeadliner: headlinerNames.has(s.name) }));
}

/**
 * Extrae el primer párrafo o línea resumen de una descripción de experiencia.
 * Soporta saltos dobles (\n\n) y saltos simples (\n).
 */
export function getFirstParagraph(description) {
  if (!description) return '';
  const normalized = String(description).replace(/\r\n/g, '\n');
  if (normalized.includes('\n\n')) {
    return normalized.split('\n\n')[0].trim() || normalized.trim();
  }
  if (normalized.includes('\n')) {
    const firstLine = normalized
      .split('\n')
      .map((line) => line.trim())
      .find((line) => line.length > 0);
    return firstLine ?? normalized.trim();
  }
  return normalized.trim();
}

/**
 * Extrae los logros (viñetas) de una descripción de experiencia.
 * Soporta bloques separados por \n\n con prefijo '-' y líneas separadas por \n simple.
 */
export function getAchievements(description) {
  if (!description) return [];
  const normalized = String(description).replace(/\r\n/g, '\n');

  if (normalized.includes('\n\n')) {
    const parts = normalized.split('\n\n');
    return (parts[1] ?? '')
      .split('\n')
      .filter((line) => line.trim().startsWith('-'))
      .map((line) => line.trim().substring(1).trim())
      .filter((line) => line.length > 0);
  }

  if (normalized.includes('\n')) {
    const lines = normalized
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.length > 0);
    return lines
      .slice(1)
      .map((line) => line.replace(/^[-•]\s*/, '').trim())
      .filter((line) => line.length > 0);
  }

  return [];
}
