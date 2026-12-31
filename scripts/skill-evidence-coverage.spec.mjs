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

function buildEvidenceIndex(profile) {
  const index = new Map();

  const getOrCreate = (key) => {
    let entry = index.get(key);
    if (!entry) {
      entry = { experiences: [], projects: [] };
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

  return index;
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

  it('links every catalog skill to at least 1 role or 1 project', () => {
    expect(merged.skills.length).toBeGreaterThan(0);

    const unlinkedSkills = [];
    for (const skill of merged.skills) {
      const evidence = evidenceIndex.get(normalizeSkillName(skill.name)) ?? {
        experiences: [],
        projects: [],
      };
      if (evidence.experiences.length === 0 && evidence.projects.length === 0) {
        unlinkedSkills.push(skill.name);
      }
    }

    expect(unlinkedSkills).toEqual([]);
  });

  it('verifies key taxonomy links without removing specific project technology labels', () => {
    const aiEvidence = evidenceIndex.get(normalizeSkillName('AI'));
    expect(aiEvidence?.experiences.map((e) => e.company)).toContain('knowmad mood');
    expect(aiEvidence?.projects.map((p) => p.id)).toEqual(['proj-ai-systems-mcps']);

    const archEvidence = evidenceIndex.get(normalizeSkillName('Architectural Design'));
    expect(archEvidence?.experiences.length).toBe(2);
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
});
