/**
 * Shared deterministic merge utility for composing LinkedIn-synced career data
 * (profile.synced.json) with author-curated editorial overrides (profile.editorial.json).
 *
 * Consumed statically by Angular's ProfileService and directly by Node scripts
 * such as scripts/generate-cv-pdf.mjs.
 */

import {
  isFeaturedProject,
  normalizeSkillDisplayLabel,
  normalizeSkillName,
} from './profile-curation.mjs';

export function normalizeKeyPart(value) {
  if (typeof value !== 'string') return '';
  return value.trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizeStartDateKey(startDate) {
  if (typeof startDate !== 'string') return '';
  const trimmed = startDate.trim();
  const ymMatch = trimmed.match(/^(\d{4}-\d{2})/);
  if (ymMatch) return ymMatch[1];
  const yMatch = trimmed.match(/^(\d{4})/);
  if (yMatch) return yMatch[1];
  return trimmed.toLowerCase();
}

export function buildExperienceKey(exp) {
  const primary = normalizeKeyPart(exp?.company) || normalizeKeyPart(exp?.title);
  const datePart = normalizeStartDateKey(exp?.startDate);
  return `${primary}::${datePart}`;
}

export function buildEducationKey(edu) {
  const schoolKey = normalizeKeyPart(edu?.school);
  const dateKey = normalizeStartDateKey(edu?.startDate);
  if (!schoolKey || !dateKey) return '';
  return `${schoolKey}::${dateKey}`;
}

export function buildProjectKey(project) {
  return normalizeKeyPart(project?.name);
}

export function buildCertificationKey(cert) {
  return normalizeKeyPart(cert?.name);
}

export function buildLanguageKey(lang) {
  return normalizeKeyPart(lang?.language);
}

/**
 * Compares editorial override keys (`experienceEnrichments`, `educationEnrichments`,
 * `certificationEnrichments`, `projectEnrichments`, `languageEnrichments`, and `skills`)
 * against synced LinkedIn data and returns any unmatched keys.
 */
export function findOrphanedEditorialKeys(synced, editorial = {}) {
  const syncedExperienceKeys = new Set(
    (synced?.experience ?? [])
      .map((exp) => buildExperienceKey(exp))
      .filter((key) => key && key !== '::')
  );
  const syncedEducationIds = new Set(
    (synced?.education ?? []).map((edu) => normalizeKeyPart(edu?.id)).filter(Boolean)
  );
  const syncedEducationKeys = new Set(
    (synced?.education ?? []).map((edu) => buildEducationKey(edu)).filter(Boolean)
  );
  const syncedCertificationIds = new Set(
    (synced?.certifications ?? []).map((cert) => normalizeKeyPart(cert?.id)).filter(Boolean)
  );
  const syncedCertificationKeys = new Set(
    (synced?.certifications ?? []).map((cert) => buildCertificationKey(cert)).filter(Boolean)
  );
  const syncedProjectKeys = new Set(
    (synced?.projects ?? []).map((proj) => buildProjectKey(proj)).filter(Boolean)
  );
  const syncedLanguageKeys = new Set(
    (synced?.languages ?? []).map((lang) => buildLanguageKey(lang)).filter(Boolean)
  );
  const syncedSkillKeys = new Set(
    (synced?.skills ?? []).map((skill) => normalizeSkillName(skill?.name)).filter(Boolean)
  );

  const experienceEnrichments = [];
  for (const entry of editorial?.experienceEnrichments ?? []) {
    const key = buildExperienceKey(entry?.match ?? entry);
    if (!key || key === '::' || !syncedExperienceKeys.has(key)) {
      experienceEnrichments.push(key && key !== '::' ? key : '<empty>');
    }
  }

  const educationEnrichments = [];
  for (const entry of editorial?.educationEnrichments ?? []) {
    const match = entry?.match ?? entry;
    const idKey = normalizeKeyPart(match?.id);
    const schoolDateKey = buildEducationKey(match);
    const matched =
      (Boolean(idKey) && syncedEducationIds.has(idKey)) ||
      (Boolean(schoolDateKey) && syncedEducationKeys.has(schoolDateKey));
    if (!matched) {
      const label =
        schoolDateKey ||
        idKey ||
        (typeof match?.school === 'string' && match.school.trim() ? match.school.trim() : '') ||
        '<empty>';
      educationEnrichments.push(label);
    }
  }

  const certificationEnrichments = [];
  for (const entry of editorial?.certificationEnrichments ?? []) {
    const match = entry?.match ?? entry;
    const idKey = normalizeKeyPart(match?.id);
    const nameKey = buildCertificationKey(match);
    const matched =
      (Boolean(idKey) && syncedCertificationIds.has(idKey)) ||
      (Boolean(nameKey) && syncedCertificationKeys.has(nameKey));
    if (!matched) {
      const label =
        (typeof match?.name === 'string' && match.name.trim() ? match.name.trim() : '') ||
        (typeof match?.id === 'string' && match.id.trim() ? match.id.trim() : '') ||
        '<empty>';
      certificationEnrichments.push(label);
    }
  }

  const projectEnrichments = [];
  for (const entry of editorial?.projectEnrichments ?? []) {
    const key = buildProjectKey(entry?.match ?? entry);
    if (!key || !syncedProjectKeys.has(key)) {
      const label =
        typeof entry?.match?.name === 'string' && entry.match.name.trim()
          ? entry.match.name.trim()
          : typeof entry?.name === 'string' && entry.name.trim()
            ? entry.name.trim()
            : '<empty>';
      projectEnrichments.push(label);
    }
  }

  const languageEnrichments = [];
  for (const entry of editorial?.languageEnrichments ?? []) {
    const match = entry?.match ?? entry;
    const key = buildLanguageKey(match);
    if (!key || !syncedLanguageKeys.has(key)) {
      const label =
        typeof match?.language === 'string' && match.language.trim()
          ? match.language.trim()
          : '<empty>';
      languageEnrichments.push(label);
    }
  }

  const skills = [];
  if (Array.isArray(editorial?.skills)) {
    for (const item of editorial.skills) {
      const key = normalizeSkillName(item?.name);
      if (!key || !syncedSkillKeys.has(key)) {
        skills.push(
          typeof item?.name === 'string' && item.name.trim() ? item.name.trim() : '<empty>'
        );
      }
    }
  } else if (editorial?.skills && typeof editorial.skills === 'object') {
    for (const name of Object.keys(editorial.skills)) {
      const key = normalizeSkillName(name);
      if (!key || !syncedSkillKeys.has(key)) {
        skills.push(name);
      }
    }
  }

  const totalCount =
    experienceEnrichments.length +
    educationEnrichments.length +
    certificationEnrichments.length +
    projectEnrichments.length +
    languageEnrichments.length +
    skills.length;

  return {
    experienceEnrichments,
    educationEnrichments,
    certificationEnrichments,
    projectEnrichments,
    languageEnrichments,
    skills,
    totalCount,
    hasOrphans: totalCount > 0,
  };
}

/**
 * Formats orphaned editorial keys into a readable bulleted error list.
 */
export function formatOrphanedEditorialKeys(orphans) {
  const lines = [];
  for (const key of orphans?.experienceEnrichments ?? []) {
    lines.push(`  - experienceEnrichments: unmatched key "${key}"`);
  }
  for (const key of orphans?.educationEnrichments ?? []) {
    lines.push(`  - educationEnrichments: unmatched key "${key}"`);
  }
  for (const key of orphans?.certificationEnrichments ?? []) {
    lines.push(`  - certificationEnrichments: unmatched key "${key}"`);
  }
  for (const key of orphans?.projectEnrichments ?? []) {
    lines.push(`  - projectEnrichments: unmatched key "${key}"`);
  }
  for (const key of orphans?.languageEnrichments ?? []) {
    lines.push(`  - languageEnrichments: unmatched key "${key}"`);
  }
  for (const key of orphans?.skills ?? []) {
    lines.push(`  - skills: unmatched key "${key}"`);
  }
  return lines.join('\n');
}

/**
 * Checks a merged profile for duplicate `project.id` values, unresolved
 * `relatedProjectIds` entries on `experience` or `education`, invalid
 * `aboutManifesto.pillars[].targetSubPath` project targets, and unresolved
 * `certifications[].relatedSkills` entries.
 */
export function findProjectIntegrityIssues(profile) {
  const projects = Array.isArray(profile?.projects) ? profile.projects : [];
  const namesById = new Map();
  const validProjectIds = new Set();
  const validProjectTargets = new Set();

  for (const project of projects) {
    const id = typeof project?.id === 'string' ? project.id.trim() : '';
    if (id) {
      validProjectIds.add(id);
      validProjectTargets.add(id.toLowerCase());
    }
    const slug = typeof project?.slug === 'string' ? project.slug.trim() : '';
    if (slug) {
      validProjectTargets.add(slug.toLowerCase());
    }
    if (!id) continue;
    const label =
      typeof project?.name === 'string' && project.name.trim().length > 0
        ? project.name.trim()
        : '<unnamed>';
    const names = namesById.get(id);
    if (names) {
      names.push(label);
    } else {
      namesById.set(id, [label]);
    }
  }

  const duplicateProjectIds = [];
  for (const [id, names] of namesById.entries()) {
    if (names.length > 1) {
      duplicateProjectIds.push({ id, names });
    }
  }

  const unresolvedRelatedProjectIds = [];
  for (const exp of profile?.experience ?? []) {
    const ownerId = typeof exp?.id === 'string' ? exp.id : '<unknown>';
    const ownerLabel =
      [exp?.title, exp?.company]
        .filter((part) => typeof part === 'string' && part.trim().length > 0)
        .join(' @ ') || ownerId;
    for (const refId of exp?.relatedProjectIds ?? []) {
      const normalizedRef = typeof refId === 'string' ? refId.trim() : '';
      if (!normalizedRef || !validProjectIds.has(normalizedRef)) {
        unresolvedRelatedProjectIds.push({
          section: 'experience',
          ownerId,
          ownerLabel,
          projectId: normalizedRef || '<empty>',
        });
      }
    }
  }

  for (const edu of profile?.education ?? []) {
    const ownerId = typeof edu?.id === 'string' ? edu.id : '<unknown>';
    const ownerLabel =
      typeof edu?.school === 'string' && edu.school.trim().length > 0 ? edu.school.trim() : ownerId;
    for (const refId of edu?.relatedProjectIds ?? []) {
      const normalizedRef = typeof refId === 'string' ? refId.trim() : '';
      if (!normalizedRef || !validProjectIds.has(normalizedRef)) {
        unresolvedRelatedProjectIds.push({
          section: 'education',
          ownerId,
          ownerLabel,
          projectId: normalizedRef || '<empty>',
        });
      }
    }
  }

  const unresolvedManifestoSubPaths = [];
  const pillars = Array.isArray(profile?.aboutManifesto?.pillars)
    ? profile.aboutManifesto.pillars
    : [];
  for (let index = 0; index < pillars.length; index++) {
    const pillar = pillars[index];
    if (pillar?.targetSection !== 'projects' || pillar?.targetSubPath === undefined) {
      continue;
    }
    const normalizedSubPath =
      typeof pillar.targetSubPath === 'string'
        ? pillar.targetSubPath.replace(/^[\s/]+/, '').trim()
        : '';
    if (!normalizedSubPath || !validProjectTargets.has(normalizedSubPath.toLowerCase())) {
      unresolvedManifestoSubPaths.push({
        pillarIndex: index,
        pillarTitle:
          typeof pillar?.title === 'string' && pillar.title.trim().length > 0
            ? pillar.title.trim()
            : `pillar[${index}]`,
        targetSubPath: normalizedSubPath || '<empty>',
      });
    }
  }

  const validSkillKeys = new Set(
    (profile?.skills ?? []).map((skill) => normalizeSkillName(skill?.name)).filter(Boolean)
  );
  const unresolvedCertificationSkills = [];
  for (const cert of profile?.certifications ?? []) {
    const certId = typeof cert?.id === 'string' ? cert.id : '<unknown>';
    const certName =
      typeof cert?.name === 'string' && cert.name.trim().length > 0 ? cert.name.trim() : certId;
    for (const rawSkill of cert?.relatedSkills ?? []) {
      const normalizedSkill = normalizeSkillName(rawSkill);
      if (!normalizedSkill || !validSkillKeys.has(normalizedSkill)) {
        unresolvedCertificationSkills.push({
          certId,
          certName,
          skill: typeof rawSkill === 'string' && rawSkill.trim() ? rawSkill.trim() : '<empty>',
        });
      }
    }
  }

  const totalCount =
    duplicateProjectIds.length +
    unresolvedRelatedProjectIds.length +
    unresolvedManifestoSubPaths.length +
    unresolvedCertificationSkills.length;
  return {
    duplicateProjectIds,
    unresolvedRelatedProjectIds,
    unresolvedManifestoSubPaths,
    unresolvedCertificationSkills,
    totalCount,
    hasIssues: totalCount > 0,
  };
}

/**
 * Formats project ID uniqueness and referential integrity issues into a readable bulleted list.
 */
export function formatProjectIntegrityIssues(issues) {
  const lines = [];
  for (const dup of issues?.duplicateProjectIds ?? []) {
    lines.push(
      `  - duplicate project.id "${dup.id}" shared by ${dup.names.length} projects (${dup.names.join(', ')})`
    );
  }
  for (const ref of issues?.unresolvedRelatedProjectIds ?? []) {
    lines.push(
      `  - ${ref.section}[${ref.ownerId}] (${ref.ownerLabel}): unresolved relatedProjectIds entry "${ref.projectId}"`
    );
  }
  for (const ref of issues?.unresolvedManifestoSubPaths ?? []) {
    lines.push(
      `  - aboutManifesto.pillars[${ref.pillarIndex}] (${ref.pillarTitle}): unresolved targetSubPath "${ref.targetSubPath}"`
    );
  }
  for (const ref of issues?.unresolvedCertificationSkills ?? []) {
    lines.push(
      `  - certifications[${ref.certId}] (${ref.certName}): unresolved relatedSkills entry "${ref.skill}"`
    );
  }
  return lines.join('\n');
}

function mergeUniqueStrings(primaryList, enrichmentList, normalizeLabel = (value) => value.trim()) {
  const result = [];
  const seen = new Set();

  for (const item of [...(primaryList ?? []), ...(enrichmentList ?? [])]) {
    if (typeof item !== 'string') continue;
    const normalized = normalizeLabel(item);
    if (!normalized) continue;
    const key = normalizeKeyPart(normalized);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(normalized);
  }

  return result;
}

function buildSkillExpertMap(editorialSkills) {
  const map = new Map();
  if (!editorialSkills) return map;

  if (Array.isArray(editorialSkills)) {
    for (const item of editorialSkills) {
      if (!item || typeof item.name !== 'string') continue;
      const key = normalizeSkillName(item.name);
      if (key) {
        map.set(key, Boolean(item.expert));
      }
    }
    return map;
  }

  if (typeof editorialSkills === 'object') {
    for (const [name, value] of Object.entries(editorialSkills)) {
      const key = normalizeSkillName(name);
      if (!key) continue;
      const expert = typeof value === 'boolean' ? value : Boolean(value?.expert);
      map.set(key, expert);
    }
  }

  return map;
}

function mergeExperience(syncedExperience, experienceEnrichments) {
  const enrichmentMap = new Map();

  for (const entry of experienceEnrichments ?? []) {
    const key = buildExperienceKey(entry?.match ?? entry);
    if (key && key !== '::') {
      enrichmentMap.set(key, entry);
    }
  }

  return (syncedExperience ?? []).map((exp) => {
    const cloned = structuredClone(exp);
    const key = buildExperienceKey(cloned);
    const enrichment = enrichmentMap.get(key);
    const baseSkills = Array.isArray(cloned.skills) ? cloned.skills : [];

    if (!enrichment) {
      return {
        ...cloned,
        skills: mergeUniqueStrings(baseSkills, [], normalizeSkillDisplayLabel),
      };
    }

    const merged = {
      ...cloned,
      skills: mergeUniqueStrings(baseSkills, enrichment.skills, normalizeSkillDisplayLabel),
    };

    if (typeof enrichment.title === 'string' && enrichment.title.trim().length > 0) {
      merged.title = enrichment.title.trim();
    }

    if (typeof enrichment.location === 'string' && enrichment.location.trim().length > 0) {
      merged.location = enrichment.location.trim();
    }

    if (
      typeof enrichment.employmentType === 'string' &&
      enrichment.employmentType.trim().length > 0
    ) {
      merged.employmentType = enrichment.employmentType.trim();
    }

    if (enrichment.summary !== undefined) {
      merged.summary =
        typeof enrichment.summary === 'string'
          ? enrichment.summary.trim() || null
          : enrichment.summary;
    }

    if (Array.isArray(enrichment.highlights)) {
      merged.highlights = enrichment.highlights
        .filter((item) => typeof item === 'string')
        .map((item) => item.trim())
        .filter((item) => item.length > 0);
    }

    if (enrichment.scope !== undefined) {
      merged.scope =
        typeof enrichment.scope === 'string' ? enrichment.scope.trim() || null : enrichment.scope;
    }

    if (enrichment.impact !== undefined) {
      merged.impact =
        typeof enrichment.impact === 'string'
          ? enrichment.impact.trim() || null
          : enrichment.impact;
    }

    const baseRelatedProjectIds = Array.isArray(cloned.relatedProjectIds)
      ? cloned.relatedProjectIds
      : [];
    const mergedRelatedProjectIds = mergeUniqueStrings(
      baseRelatedProjectIds,
      enrichment.relatedProjectIds
    );
    if (mergedRelatedProjectIds.length > 0) {
      merged.relatedProjectIds = mergedRelatedProjectIds;
    }

    return merged;
  });
}

function mergeProjects(syncedProjects, projectEnrichments, editorialProjects) {
  const enrichmentMap = new Map();
  for (const entry of projectEnrichments ?? []) {
    const key = buildProjectKey(entry?.match ?? entry);
    if (key) {
      enrichmentMap.set(key, entry);
    }
  }

  const editorialProjectMap = new Map();
  for (const proj of editorialProjects ?? []) {
    const key = buildProjectKey(proj);
    if (key) {
      editorialProjectMap.set(key, proj);
    }
  }

  const seenProjectKeys = new Set();

  const mergedSynced = (syncedProjects ?? []).map((proj) => {
    const cloned = structuredClone(proj);
    const key = buildProjectKey(cloned);
    if (key) {
      seenProjectKeys.add(key);
    }

    const enrichment = enrichmentMap.get(key) ?? editorialProjectMap.get(key);
    const baseTech = Array.isArray(cloned.technologies) ? cloned.technologies : [];
    const baseRelatedSkills = Array.isArray(cloned.relatedSkills) ? cloned.relatedSkills : [];

    if (!enrichment) {
      const result = {
        ...cloned,
        technologies: [...baseTech],
        featured: isFeaturedProject(cloned),
      };
      if (baseRelatedSkills.length > 0) {
        result.relatedSkills = mergeUniqueStrings(baseRelatedSkills, []);
      }
      return result;
    }

    const merged = {
      ...cloned,
      technologies: mergeUniqueStrings(baseTech, enrichment.technologies),
    };

    const mergedRelatedSkills = mergeUniqueStrings(baseRelatedSkills, enrichment.relatedSkills);
    if (mergedRelatedSkills.length > 0) {
      merged.relatedSkills = mergedRelatedSkills;
    }

    if (Array.isArray(enrichment.images)) {
      merged.images = [...enrichment.images];
    }

    if (enrichment.associatedWith !== undefined) {
      merged.associatedWith = enrichment.associatedWith;
    }

    if (enrichment.url !== undefined && !merged.url) {
      merged.url = enrichment.url;
    }

    if (typeof enrichment.description === 'string' && enrichment.description.trim().length > 0) {
      merged.description = enrichment.description.trim();
    } else if (enrichment.description !== undefined && !merged.description) {
      merged.description = enrichment.description;
    }

    merged.featured =
      enrichment.featured !== undefined ? Boolean(enrichment.featured) : isFeaturedProject(cloned);

    if (enrichment.badge !== undefined) {
      merged.badge = enrichment.badge;
    }

    if (enrichment.category !== undefined) {
      merged.category = enrichment.category;
    }

    if (enrichment.ctaLabel !== undefined) {
      merged.ctaLabel = enrichment.ctaLabel;
    }

    if (enrichment.narrative !== undefined) {
      merged.narrative = enrichment.narrative ? structuredClone(enrichment.narrative) : null;
    }

    if (enrichment.preview !== undefined) {
      merged.preview = enrichment.preview ? structuredClone(enrichment.preview) : null;
    }

    if (enrichment.slug !== undefined) {
      merged.slug = enrichment.slug;
    }

    if (enrichment.blueprintVariant !== undefined) {
      merged.blueprintVariant = enrichment.blueprintVariant;
    }

    if (enrichment.blueprintSubtitle !== undefined) {
      merged.blueprintSubtitle = enrichment.blueprintSubtitle;
    }

    if (enrichment.defaultLayerId !== undefined) {
      merged.defaultLayerId = enrichment.defaultLayerId;
    }

    if (Array.isArray(enrichment.layers)) {
      merged.layers = structuredClone(enrichment.layers);
    }

    if (Array.isArray(enrichment.decisions)) {
      merged.decisions = structuredClone(enrichment.decisions);
    }

    if (Array.isArray(enrichment.artifacts)) {
      merged.artifacts = structuredClone(enrichment.artifacts);
    }

    return merged;
  });

  const appendedEditorial = [];
  for (const proj of editorialProjects ?? []) {
    const key = buildProjectKey(proj);
    if (key && seenProjectKeys.has(key)) continue;
    if (key) seenProjectKeys.add(key);

    const cloned = structuredClone(proj);
    cloned.technologies = Array.isArray(cloned.technologies) ? [...cloned.technologies] : [];
    if (Array.isArray(cloned.relatedSkills)) {
      cloned.relatedSkills = mergeUniqueStrings(cloned.relatedSkills, []);
    }
    cloned.featured = isFeaturedProject(cloned);
    appendedEditorial.push(cloned);
  }

  return [...mergedSynced, ...appendedEditorial];
}

function mergeEducation(syncedEducation, educationEnrichments) {
  if (!Array.isArray(educationEnrichments) || educationEnrichments.length === 0) {
    return (syncedEducation ?? []).map((edu) => structuredClone(edu));
  }

  const byId = new Map();
  const bySchoolDate = new Map();

  for (const entry of educationEnrichments) {
    const match = entry?.match ?? entry;
    const idKey = normalizeKeyPart(match?.id);
    if (idKey) byId.set(idKey, entry);
    const schoolDateKey = buildEducationKey(match);
    if (schoolDateKey) {
      bySchoolDate.set(schoolDateKey, entry);
    }
  }

  return (syncedEducation ?? []).map((edu) => {
    const cloned = structuredClone(edu);
    const idKey = normalizeKeyPart(cloned.id);
    const schoolDateKey = buildEducationKey(cloned);
    const enrichment =
      (idKey ? byId.get(idKey) : undefined) ??
      (schoolDateKey ? bySchoolDate.get(schoolDateKey) : undefined);

    if (!enrichment) return cloned;

    const merged = { ...cloned };
    if (typeof enrichment.degree === 'string' && enrichment.degree.trim().length > 0) {
      merged.degree = enrichment.degree.trim();
    }
    if (typeof enrichment.fieldOfStudy === 'string' && enrichment.fieldOfStudy.trim().length > 0) {
      merged.fieldOfStudy = enrichment.fieldOfStudy.trim();
    }
    if (enrichment.activities !== undefined) {
      merged.activities =
        typeof enrichment.activities === 'string'
          ? enrichment.activities.trim() || null
          : enrichment.activities;
    }
    if (enrichment.grade !== undefined) {
      merged.grade =
        typeof enrichment.grade === 'string' ? enrichment.grade.trim() || null : enrichment.grade;
    }
    const baseRelatedProjectIds = Array.isArray(cloned.relatedProjectIds)
      ? cloned.relatedProjectIds
      : [];
    const mergedRelatedProjectIds = mergeUniqueStrings(
      baseRelatedProjectIds,
      enrichment.relatedProjectIds
    );
    if (mergedRelatedProjectIds.length > 0) {
      merged.relatedProjectIds = mergedRelatedProjectIds;
    }
    return merged;
  });
}

function mergeCertifications(syncedCertifications, certificationEnrichments) {
  const enrichmentById = new Map();
  const enrichmentByName = new Map();

  for (const entry of certificationEnrichments ?? []) {
    const match = entry?.match ?? entry;
    const idKey = normalizeKeyPart(match?.id);
    if (idKey) {
      enrichmentById.set(idKey, entry);
    }
    const nameKey = buildCertificationKey(match);
    if (nameKey) {
      enrichmentByName.set(nameKey, entry);
    }
  }

  const mergedWithIndex = (syncedCertifications ?? []).map((cert, index) => {
    const cloned = structuredClone(cert);
    const idKey = normalizeKeyPart(cloned.id);
    const nameKey = buildCertificationKey(cloned);
    const enrichment =
      (idKey ? enrichmentById.get(idKey) : undefined) ??
      (nameKey ? enrichmentByName.get(nameKey) : undefined);

    if (!enrichment) {
      const baseRelatedSkills = Array.isArray(cloned.relatedSkills) ? cloned.relatedSkills : [];
      if (baseRelatedSkills.length > 0) {
        cloned.relatedSkills = mergeUniqueStrings(
          baseRelatedSkills,
          [],
          normalizeSkillDisplayLabel
        );
      }
      return { cert: cloned, index };
    }

    const merged = { ...cloned };

    if (typeof enrichment.name === 'string' && enrichment.name.trim().length > 0) {
      merged.name = enrichment.name.trim();
    }

    if (enrichment.featured !== undefined) {
      merged.featured = Boolean(enrichment.featured);
    }

    if (
      typeof enrichment.order === 'number' &&
      Number.isInteger(enrichment.order) &&
      enrichment.order >= 0
    ) {
      merged.order = enrichment.order;
    }

    const baseRelatedSkills = Array.isArray(cloned.relatedSkills) ? cloned.relatedSkills : [];
    const mergedRelatedSkills = mergeUniqueStrings(
      baseRelatedSkills,
      enrichment.relatedSkills,
      normalizeSkillDisplayLabel
    );
    if (mergedRelatedSkills.length > 0) {
      merged.relatedSkills = mergedRelatedSkills;
    }

    return { cert: merged, index };
  });

  mergedWithIndex.sort((a, b) => {
    const featuredDiff = Number(b.cert.featured === true) - Number(a.cert.featured === true);
    if (featuredDiff !== 0) return featuredDiff;

    const orderA = typeof a.cert.order === 'number' ? a.cert.order : Number.POSITIVE_INFINITY;
    const orderB = typeof b.cert.order === 'number' ? b.cert.order : Number.POSITIVE_INFINITY;
    if (orderA !== orderB) return orderA - orderB;

    return a.index - b.index;
  });

  return mergedWithIndex.map((entry) => entry.cert);
}

function mergeLanguages(syncedLanguages, languageEnrichments, editorialLanguages) {
  if (Array.isArray(languageEnrichments)) {
    const enrichmentMap = new Map();
    for (const entry of languageEnrichments) {
      const key = buildLanguageKey(entry?.match ?? entry);
      if (key) {
        enrichmentMap.set(key, entry);
      }
    }

    return (syncedLanguages ?? []).map((lang) => {
      const cloned = structuredClone(lang);
      const key = buildLanguageKey(cloned);
      const enrichment = key ? enrichmentMap.get(key) : undefined;
      if (!enrichment) return cloned;

      const merged = { ...cloned };
      if (typeof enrichment.language === 'string' && enrichment.language.trim().length > 0) {
        merged.language = enrichment.language.trim();
      }
      if (typeof enrichment.proficiency === 'string' && enrichment.proficiency.trim().length > 0) {
        merged.proficiency = enrichment.proficiency.trim();
      }
      return merged;
    });
  }

  if (Array.isArray(editorialLanguages)) {
    return structuredClone(editorialLanguages);
  }

  return (syncedLanguages ?? []).map((lang) => structuredClone(lang));
}

/**
 * Deterministically merges synced LinkedIn data and curated editorial overrides
 * into the LinkedInProfile structure consumed by Angular and CV generation.
 */
export function mergeProfileData(synced, editorial = {}) {
  const base = structuredClone(synced ?? {});
  const overrides = editorial ?? {};

  const skillExpertMap = buildSkillExpertMap(overrides.skills);
  const mergedSkills = [];
  const seenSkills = new Map();

  for (const skill of base.skills ?? []) {
    if (!skill || typeof skill.name !== 'string') continue;
    const key = normalizeSkillName(skill.name);
    const displayName = normalizeSkillDisplayLabel(skill.name);
    if (!key || !displayName) continue;

    const existing = seenSkills.get(key);
    if (existing) {
      if (!skillExpertMap.has(key)) {
        existing.expert = existing.expert || Boolean(skill.expert);
      }
      continue;
    }

    const entry = {
      name: displayName,
      expert: skillExpertMap.has(key) ? skillExpertMap.get(key) : Boolean(skill.expert),
    };
    seenSkills.set(key, entry);
    mergedSkills.push(entry);
  }

  const baseContact = base.contactInfo ?? {};
  const editorialContact = overrides.contactInfo ?? {};
  const normalizeEmail = (value) =>
    typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
  const resolvedEmail =
    normalizeEmail(editorialContact.email) ??
    normalizeEmail(overrides.email) ??
    normalizeEmail(baseContact.email) ??
    normalizeEmail(base.email);

  const mergedLocation =
    overrides.location && typeof overrides.location === 'object'
      ? {
          city: overrides.location.city ?? base.location?.city ?? null,
          country: overrides.location.country ?? base.location?.country ?? null,
          countryCode: overrides.location.countryCode ?? base.location?.countryCode ?? null,
        }
      : base.location;

  const cloneAboutManifesto = (manifesto) => {
    if (!manifesto || typeof manifesto !== 'object') {
      return undefined;
    }
    return {
      pillars: Array.isArray(manifesto.pillars)
        ? manifesto.pillars.map((pillar) => ({ ...pillar }))
        : [],
      collaboration:
        manifesto.collaboration && typeof manifesto.collaboration === 'object'
          ? {
              ...manifesto.collaboration,
              modes: Array.isArray(manifesto.collaboration.modes)
                ? [...manifesto.collaboration.modes]
                : [],
            }
          : manifesto.collaboration,
    };
  };

  const mergedAboutManifesto =
    overrides.aboutManifesto !== undefined
      ? overrides.aboutManifesto === null
        ? null
        : cloneAboutManifesto(overrides.aboutManifesto)
      : base.aboutManifesto !== undefined
        ? base.aboutManifesto === null
          ? null
          : cloneAboutManifesto(base.aboutManifesto)
        : undefined;

  return {
    ...base,
    email: resolvedEmail,
    profilePictureUrl: overrides.profilePictureUrl ?? base.profilePictureUrl ?? null,
    location: mergedLocation,
    headline:
      typeof overrides.headline === 'string' && overrides.headline.trim().length > 0
        ? overrides.headline
        : (base.headline ?? null),
    ...(typeof overrides.valueProposition === 'string' &&
    overrides.valueProposition.trim().length > 0
      ? { valueProposition: overrides.valueProposition }
      : {}),
    ...(typeof overrides.locationDisplay === 'string' && overrides.locationDisplay.trim().length > 0
      ? { locationDisplay: overrides.locationDisplay }
      : {}),
    ...(Array.isArray(overrides.featuredSkills) && overrides.featuredSkills.length > 0
      ? { featuredSkills: [...overrides.featuredSkills] }
      : {}),
    summary:
      typeof overrides.summary === 'string' && overrides.summary.trim().length > 0
        ? overrides.summary
        : (base.summary ?? null),
    ...(mergedAboutManifesto !== undefined ? { aboutManifesto: mergedAboutManifesto } : {}),
    experience: mergeExperience(base.experience, overrides.experienceEnrichments),
    education: mergeEducation(base.education, overrides.educationEnrichments),
    skills: mergedSkills,
    certifications: mergeCertifications(base.certifications, overrides.certificationEnrichments),
    projects: mergeProjects(base.projects, overrides.projectEnrichments, overrides.projects),
    languages: mergeLanguages(base.languages, overrides.languageEnrichments, overrides.languages),
    contactInfo: {
      email: resolvedEmail,
      website: editorialContact.website ?? baseContact.website ?? null,
      github: editorialContact.github ?? baseContact.github ?? null,
      twitter: editorialContact.twitter ?? baseContact.twitter ?? null,
    },
    interests: Array.isArray(overrides.interests)
      ? [...overrides.interests]
      : (base.interests ?? []),
    honors: Array.isArray(overrides.honors) ? [...overrides.honors] : (base.honors ?? []),
  };
}
