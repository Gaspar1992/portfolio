import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  normalizeSkillName,
  resolveSkillEvidenceKeys,
} from '../src/app/core/utils/profile-curation.mjs';
import { mergeProfileData } from '../src/app/core/utils/profile-merge.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const SYNCED_PROFILE_PATH = join(__dirname, '..', 'src', 'assets', 'data', 'profile.synced.json');
const EDITORIAL_PROFILE_PATH = join(
  __dirname,
  '..',
  'src',
  'assets',
  'data',
  'profile.editorial.json'
);
const EDITORIAL_ES_PROFILE_PATH = join(
  __dirname,
  '..',
  'src',
  'assets',
  'data',
  'profile.editorial.es.json'
);

function buildEvidenceIndex(profile) {
  const index = new Map();

  const getOrCreate = (key) => {
    let entry = index.get(key);
    if (!entry) {
      entry = { experiences: [], projects: [], certifications: [] };
      index.set(key, entry);
    }
    return entry;
  };

  for (const exp of profile.experience ?? []) {
    const seen = new Set();
    for (const skillName of exp.skills ?? []) {
      for (const key of resolveSkillEvidenceKeys(skillName)) {
        if (seen.has(key)) continue;
        seen.add(key);
        getOrCreate(key).experiences.push(exp);
      }
    }
  }

  for (const project of profile.projects ?? []) {
    const seen = new Set();
    const tags = [...(project.technologies ?? []), ...(project.relatedSkills ?? [])];
    for (const tag of tags) {
      for (const key of resolveSkillEvidenceKeys(tag)) {
        if (seen.has(key)) continue;
        seen.add(key);
        getOrCreate(key).projects.push(project);
      }
    }
  }

  for (const cert of profile.certifications ?? []) {
    const seen = new Set();
    for (const skillName of cert.relatedSkills ?? []) {
      for (const key of resolveSkillEvidenceKeys(skillName)) {
        if (seen.has(key)) continue;
        seen.add(key);
        getOrCreate(key).certifications.push(cert);
      }
    }
  }

  return index;
}

function collectCuratedSkillKeys(editorial) {
  const keys = new Set();
  for (const name of editorial?.featuredSkills ?? []) {
    const key = normalizeSkillName(name);
    if (key) keys.add(key);
  }
  if (Array.isArray(editorial?.skills)) {
    for (const item of editorial.skills) {
      const key = normalizeSkillName(item?.name);
      if (key) keys.add(key);
    }
  } else if (editorial?.skills && typeof editorial.skills === 'object') {
    for (const name of Object.keys(editorial.skills)) {
      const key = normalizeSkillName(name);
      if (key) keys.add(key);
    }
  }
  return keys;
}

function findUnlinkedCuratedSkills(mergedProfile, editorialProfile, index) {
  const curatedSkillKeys = collectCuratedSkillKeys(editorialProfile);
  const unlinkedSkills = [];
  for (const skill of mergedProfile.skills ?? []) {
    const key = normalizeSkillName(skill.name);
    if (!curatedSkillKeys.has(key)) continue;
    const evidence = index.get(key) ?? {
      experiences: [],
      projects: [],
    };
    if (evidence.experiences.length === 0 && evidence.projects.length === 0) {
      unlinkedSkills.push(skill.name);
    }
  }
  return unlinkedSkills;
}

describe('skill evidence coverage guard', () => {
  const synced = JSON.parse(readFileSync(SYNCED_PROFILE_PATH, 'utf8'));
  const editorial = JSON.parse(readFileSync(EDITORIAL_PROFILE_PATH, 'utf8'));
  const merged = mergeProfileData(synced, editorial);
  const evidenceIndex = buildEvidenceIndex(merged);

  it('links every featured skill to at least 1 project and at least 1 role', () => {
    const featuredSkills = merged.featuredSkills ?? [];
    expect(featuredSkills.length).toBe(6);

    const missingProjects = [];
    const missingExperiences = [];

    for (const skillName of featuredSkills) {
      const evidence = evidenceIndex.get(normalizeSkillName(skillName)) ?? {
        experiences: [],
        projects: [],
      };
      if (evidence.projects.length === 0) {
        missingProjects.push(skillName);
      }
      if (evidence.experiences.length === 0) {
        missingExperiences.push(skillName);
      }
    }

    expect(missingProjects).toEqual([]);
    expect(missingExperiences).toEqual([]);
  });

  it('links every featured and editorially curated catalog skill to at least 1 role or 1 project', () => {
    const curatedSkillKeys = collectCuratedSkillKeys(editorial);
    expect(curatedSkillKeys.size).toBeGreaterThan(0);

    const curatedCatalogSkills = merged.skills.filter((skill) =>
      curatedSkillKeys.has(normalizeSkillName(skill.name))
    );
    expect(curatedCatalogSkills.length).toBeGreaterThan(0);

    expect(findUnlinkedCuratedSkills(merged, editorial, evidenceIndex)).toEqual([]);
  });

  it('verifies key taxonomy links without removing specific project technology labels', () => {
    const aiEvidence = evidenceIndex.get(normalizeSkillName('AI'));
    expect(aiEvidence?.experiences.map((e) => e.company)).toContain('knowmad mood');
    expect(aiEvidence?.projects.map((p) => p.id)).toEqual(['proj-ai-systems-mcps']);

    const archEvidence = evidenceIndex.get(normalizeSkillName('Architectural Design'));
    expect(archEvidence?.experiences.length).toBeGreaterThanOrEqual(2);
    expect(archEvidence?.projects.map((p) => p.id)).toEqual(['proj-angular-nx-platform']);

    const browserApisEvidence = evidenceIndex.get(normalizeSkillName('Browser APIs'));
    expect(browserApisEvidence?.projects.map((p) => p.id)).toEqual(['proj-angular-helpers']);

    const appSecEvidence = evidenceIndex.get(normalizeSkillName('Application Security'));
    expect(appSecEvidence?.projects.map((p) => p.id)).toEqual(['proj-angular-helpers']);

    const rxjsEvidence = evidenceIndex.get(normalizeSkillName('RxJS'));
    expect(rxjsEvidence?.experiences.length).toBeGreaterThanOrEqual(1);

    const nodeEvidence = evidenceIndex.get(normalizeSkillName('Node.js'));
    expect(nodeEvidence?.experiences.length).toBeGreaterThanOrEqual(1);

    const aiProject = merged.projects.find((p) => p.id === 'proj-ai-systems-mcps');
    expect(aiProject?.technologies).toEqual(['AI Workflows', 'MCPs', 'Subagents', 'Custom Skills']);
  });

  it('allows newly synced uncurated skills while still catching unlinked curated skills', () => {
    const expandedSynced = structuredClone(synced);
    expandedSynced.skills.push({ name: 'WebAssembly', expert: false });
    expandedSynced.experience.unshift({
      id: 'exp-sync-new',
      title: 'Principal Frontend Advisor',
      company: 'Sync Verification Co',
      companyLogoUrl: null,
      location: 'Remote',
      employmentType: 'Contract',
      startDate: '2026-04-01',
      endDate: null,
      isCurrent: true,
      description: 'Advising on enterprise frontend architecture.',
      skills: [],
    });
    expandedSynced.projects.push({
      id: 'proj-sync-new',
      name: 'Synced Telemetry Lab',
      description: 'Experimental telemetry dashboard synced from LinkedIn.',
      technologies: [],
      startDate: '2026-03-01',
      endDate: null,
      url: null,
    });

    const expandedMerged = mergeProfileData(expandedSynced, editorial);
    const expandedIndex = buildEvidenceIndex(expandedMerged);
    expect(findUnlinkedCuratedSkills(expandedMerged, editorial, expandedIndex)).toEqual([]);

    // Removing all evidence for a curated skill must still be detected
    const brokenMerged = structuredClone(merged);
    for (const exp of brokenMerged.experience) {
      exp.skills = exp.skills.filter((s) => normalizeSkillName(s) !== 'rxjs');
    }
    for (const project of brokenMerged.projects) {
      project.technologies = (project.technologies ?? []).filter(
        (t) => normalizeSkillName(t) !== 'rxjs'
      );
      project.relatedSkills = (project.relatedSkills ?? []).filter(
        (t) => normalizeSkillName(t) !== 'rxjs'
      );
    }
    for (const cert of brokenMerged.certifications) {
      cert.relatedSkills = (cert.relatedSkills ?? []).filter(
        (s) => normalizeSkillName(s) !== 'rxjs'
      );
    }
    const brokenIndex = buildEvidenceIndex(brokenMerged);
    expect(findUnlinkedCuratedSkills(brokenMerged, editorial, brokenIndex)).toContain('RxJS');
  });

  it('verifies bidirectional evidence graph across EN and ES (relatedProjectIds, manifesto targetSubPath, and certification relatedSkills)', () => {
    const editorialEs = JSON.parse(readFileSync(EDITORIAL_ES_PROFILE_PATH, 'utf8'));

    for (const [locale, ed] of [
      ['en', editorial],
      ['es', editorialEs],
    ]) {
      const profile = mergeProfileData(synced, ed);
      const idx = buildEvidenceIndex(profile);

      // Senior architecture roles link verifiable featured projects and proj-angular-helpers is not orphaned
      const byCompany = new Map(profile.experience.map((exp) => [exp.company, exp]));
      expect(byCompany.get('knowmad mood')?.relatedProjectIds, `${locale} knowmad mood`).toEqual([
        'proj-angular-nx-platform',
        'proj-ai-systems-mcps',
      ]);
      expect(byCompany.get('Tasafy')?.relatedProjectIds, `${locale} Tasafy`).toEqual([
        'proj-angular-nx-platform',
        'proj-angular-helpers',
      ]);
      expect(
        byCompany.get('Accenture España')?.relatedProjectIds,
        `${locale} Accenture España`
      ).toEqual(['proj-angular-nx-platform']);

      const linkedProjectIds = new Set(
        profile.experience.flatMap((exp) => exp.relatedProjectIds ?? [])
      );
      for (const project of profile.projects.filter((p) => p.featured === true)) {
        expect(linkedProjectIds.has(project.id), `${locale} featured project ${project.id}`).toBe(
          true
        );
      }

      // All 3 About Manifesto pillars define valid deep-link targetSubPaths
      const pillars = profile.aboutManifesto?.pillars ?? [];
      expect(pillars, `${locale} pillars`).toHaveLength(3);
      expect(pillars.map((p) => `${p.targetSection}/${p.targetSubPath}`)).toEqual([
        'projects/angular-nx-platform',
        'projects/angular-helpers',
        'projects/ai-systems-mcps',
      ]);

      // All 11 certificationEnrichments declare relatedSkills and key skills resolve to certifications
      expect(ed.certificationEnrichments).toHaveLength(11);
      for (const entry of ed.certificationEnrichments) {
        expect(Array.isArray(entry.relatedSkills), `${locale} cert ${entry.match?.name}`).toBe(
          true
        );
      }
      expect(idx.get(normalizeSkillName('Angular'))?.certifications.length).toBeGreaterThanOrEqual(
        4
      );
      expect(idx.get(normalizeSkillName('RxJS'))?.certifications.length).toBeGreaterThanOrEqual(1);
      expect(idx.get(normalizeSkillName('Node.js'))?.certifications.length).toBeGreaterThanOrEqual(
        2
      );
      expect(
        idx.get(normalizeSkillName('Ionic Framework'))?.certifications.length
      ).toBeGreaterThanOrEqual(1);
    }
  });
});
