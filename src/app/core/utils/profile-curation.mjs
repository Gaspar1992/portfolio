/**
 * Módulo puro compartido de curación de perfil y habilidades.
 * Usado por SkillsComponent, ExperienceComponent y scripts/generate-cv-pdf.mjs.
 */

import {
  CANONICAL_SKILL_LABELS,
  formatSkillDisplayLabel,
  normalizeSkillDisplayLabel,
  normalizeSkillName,
  SKILL_ALIASES,
  SPANISH_SKILL_LABELS,
} from './skill-display-labels.mjs';

export {
  CANONICAL_SKILL_LABELS,
  formatSkillDisplayLabel,
  normalizeSkillDisplayLabel,
  normalizeSkillName,
  SKILL_ALIASES,
  SPANISH_SKILL_LABELS,
};

export const HEADLINER_COUNT = 3;

/**
 * Mapa de taxonomía para vincular etiquetas específicas de proyectos o roles
 * con sus habilidades canónicas sin alterar las etiquetas visibles.
 */
export const SKILL_TAXONOMY_ALIASES = Object.freeze({
  'ai workflows': Object.freeze(['ai']),
  mcps: Object.freeze(['ai']),
  subagents: Object.freeze(['ai']),
  'custom skills': Object.freeze(['ai']),
  'assembly language': Object.freeze(['architectural design']),
  ensamblador: Object.freeze(['architectural design']),
  'machine language': Object.freeze(['architectural design']),
  'lenguaje máquina': Object.freeze(['architectural design']),
  'c++': Object.freeze(['design patterns', 'architectural design']),
  opengl: Object.freeze(['architectural design']),
  sfml: Object.freeze(['design patterns']),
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
 * Indica si un proyecto está marcado explícitamente como destacado (`featured: true`).
 * Trata `false`, `undefined` o valores ausentes como no destacados para mantener
 * una semántica única en todos los consumidores del portfolio y scripts de build.
 */
export function isFeaturedProject(project) {
  return project?.featured === true;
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
