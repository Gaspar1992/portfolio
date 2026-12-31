import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  formatSkillDisplayLabel,
  normalizeSkillName,
  resolveSkillEvidenceKeys,
  SPANISH_SKILL_LABELS,
} from '../src/app/core/utils/profile-curation.mjs';
import { mergeProfileData } from '../src/app/core/utils/profile-merge.mjs';
import { buildRecruiterBriefPreview } from '../src/app/core/utils/recruiter-brief';
import { buildCvHtml } from './generate-cv-pdf.mjs';
import { deriveProfileShell } from './validate-profile.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..');

const SYNCED_PROFILE_PATH = join(ROOT, 'src', 'assets', 'data', 'profile.synced.json');
const EDITORIAL_EN_PATH = join(ROOT, 'src', 'assets', 'data', 'profile.editorial.json');
const EDITORIAL_ES_PATH = join(ROOT, 'src', 'assets', 'data', 'profile.editorial.es.json');

const CONCEPTUAL_SKILLS_REQUIRED_IN_ES = [
  'AI',
  'Architectural Design',
  'Design Patterns',
  'Front-End Development',
  'Team Management',
  'Mentoring',
  'Browser APIs',
  'Application Security',
  'Nx monorepo',
  'Nx Monorepo',
  'AI Workflows',
  'Subagents',
  'Custom Skills',
];

const PROPER_NOUNS_PRESERVED_IN_ES = [
  'Angular',
  'TypeScript',
  'JavaScript',
  'HTML',
  'CSS',
  'Git',
  'RxJS',
  'Playwright',
  'MCPs',
  'Node.js',
  'Web Workers',
  'Tailwind CSS',
];

describe('Spanish skill localization and editorial parity guard', () => {
  const synced = JSON.parse(readFileSync(SYNCED_PROFILE_PATH, 'utf8'));
  const editorialEn = JSON.parse(readFileSync(EDITORIAL_EN_PATH, 'utf8'));
  const editorialEs = JSON.parse(readFileSync(EDITORIAL_ES_PATH, 'utf8'));
  const mergedEs = mergeProfileData(synced, editorialEs);

  it('maps every conceptual skill in the Spanish merged profile to a localized Spanish display label', () => {
    const allProfileSkillLabels = new Set([
      ...(mergedEs.featuredSkills ?? []),
      ...(mergedEs.skills ?? []).map((skill) => skill.name),
      ...(mergedEs.experience ?? []).flatMap((exp) => exp.skills ?? []),
      ...(mergedEs.projects ?? []).flatMap((project) => [
        ...(project.technologies ?? []),
        ...(project.relatedSkills ?? []),
      ]),
    ]);

    for (const raw of CONCEPTUAL_SKILLS_REQUIRED_IN_ES) {
      expect(allProfileSkillLabels.has(raw)).toBe(true);
      const localized = formatSkillDisplayLabel(raw, 'es');
      expect(localized).not.toBe(raw);
      expect(localized.length).toBeGreaterThan(0);
      expect(Object.hasOwn(SPANISH_SKILL_LABELS, normalizeSkillName(raw))).toBe(true);
    }

    for (const properNoun of PROPER_NOUNS_PRESERVED_IN_ES) {
      expect(formatSkillDisplayLabel(properNoun, 'es')).toBe(properNoun);
    }
  });

  it('preserves canonical evidence matching for all Spanish merged featured and catalog skills', () => {
    const evidenceIndex = new Map();
    const record = (key, kind, id) => {
      let entry = evidenceIndex.get(key);
      if (!entry) {
        entry = { experiences: new Set(), projects: new Set() };
        evidenceIndex.set(key, entry);
      }
      entry[kind].add(id);
    };

    for (const exp of mergedEs.experience ?? []) {
      for (const skill of exp.skills ?? []) {
        for (const key of resolveSkillEvidenceKeys(skill)) {
          record(key, 'experiences', exp.id);
        }
      }
    }
    for (const project of mergedEs.projects ?? []) {
      const tags = [...(project.technologies ?? []), ...(project.relatedSkills ?? [])];
      for (const tag of tags) {
        for (const key of resolveSkillEvidenceKeys(tag)) {
          record(key, 'projects', project.id);
        }
      }
    }

    for (const featured of mergedEs.featuredSkills ?? []) {
      const entry = evidenceIndex.get(normalizeSkillName(featured));
      expect(entry?.experiences.size).toBeGreaterThan(0);
      expect(entry?.projects.size).toBeGreaterThan(0);
    }

    for (const skill of mergedEs.skills ?? []) {
      const entry = evidenceIndex.get(normalizeSkillName(skill.name));
      expect((entry?.experiences.size ?? 0) + (entry?.projects.size ?? 0)).toBeGreaterThan(0);
    }
  });

  it('prevents untranslated conceptual skills and English project titles from leaking into buildCvHtml(profileEs, "es")', () => {
    const htmlEs = buildCvHtml(mergedEs, 'es');
    const bodyEs = htmlEs.slice(htmlEs.indexOf('<body>'));

    // Localized conceptual skills and Spanish featured project titles must be present
    expect(bodyEs).toContain('Diseño Arquitectónico');
    expect(bodyEs).toContain('Patrones de Diseño');
    expect(bodyEs).toContain('Monorrepo Nx');
    expect(bodyEs).toContain('<li>IA</li>');
    expect(bodyEs).toContain('Flujos de IA');
    expect(bodyEs).toContain('Subagentes');
    expect(bodyEs).toContain('Skills Personalizadas');
    expect(bodyEs).toContain('Plataforma Angular y Nx');
    expect(bodyEs).toContain('Sistemas de IA y MCPs');
    expect(bodyEs).toContain(
      'href="https://gaspar1992.github.io/portfolio/?lang=es#projects/angular-nx-platform"'
    );
    expect(bodyEs).toContain(
      'href="https://gaspar1992.github.io/portfolio/?lang=es#projects/ai-systems-mcps"'
    );

    // Untranslated English conceptual skills and featured project titles must not leak
    const forbiddenLeaks = [
      'Architectural Design',
      'Design Patterns',
      'Front-End Development',
      'Team Management',
      'Mentoring',
      'Browser APIs',
      'Application Security',
      'Nx monorepo',
      'Nx Monorepo',
      'AI Workflows',
      'Subagents',
      'Custom Skills',
      '<li>AI</li>',
      '<span>AI</span>',
      'Angular &amp; Nx Platform',
      'AI Systems &amp; MCPs',
    ];

    for (const leak of forbiddenLeaks) {
      expect(bodyEs).not.toContain(leak);
    }
  });

  it('removes duplicate 03 · prefixes from nx-layer-3 in both locales and eliminates Spanglish blueprint/ADR leaks in es', () => {
    const findNxLayer3 = (editorial) =>
      editorial.projects
        ?.find((project) => project.id === 'proj-005')
        ?.layers?.find((layer) => layer.id === 'nx-layer-3');

    const enLayer3 = findNxLayer3(editorialEn);
    const esLayer3 = findNxLayer3(editorialEs);

    expect(enLayer3?.nodes?.[0]?.title).toBe('SHARED UI');
    expect(esLayer3?.nodes?.[0]?.title).toBe('UI COMPARTIDA');

    const proj005Es = editorialEs.projects.find((project) => project.id === 'proj-005');
    const proj006Es = editorialEs.projects.find((project) => project.id === 'proj-006');
    expect(proj005Es?.name).toBe('Plataforma Angular y Nx');
    expect(proj006Es?.name).toBe('Sistemas de IA y MCPs');

    const serializedFeaturedEs = JSON.stringify([proj005Es, proj006Es]);
    for (const forbidden of [
      'PLAN Y BUILD',
      'VERIFY Y AUDIT',
      'Tests y Lint Gates',
      'Mergear',
      'Blueprint de Pipeline Afectado',
    ]) {
      expect(serializedFeaturedEs).not.toContain(forbidden);
    }
  });

  it('derives Spanish featured projects and localized skills without English leaks in ProfileShell and recruiter briefs', () => {
    const shellEs = deriveProfileShell(mergedEs);

    expect(shellEs.featuredProjects).toEqual([
      'Angular-helpers',
      'Plataforma Angular y Nx',
      'Sistemas de IA y MCPs',
    ]);
    expect(shellEs.featuredProjects).not.toContain('Angular & Nx Platform');
    expect(shellEs.featuredProjects).not.toContain('AI Systems & MCPs');

    const localizedShellSkills = shellEs.featuredSkills.map((skill) =>
      formatSkillDisplayLabel(skill, 'es')
    );
    expect(localizedShellSkills).toContain('Diseño Arquitectónico');
    expect(localizedShellSkills).toContain('Monorrepo Nx');
    expect(localizedShellSkills).toContain('IA');
    for (const forbiddenSkill of ['Architectural Design', 'Nx monorepo', 'Design Patterns', 'AI']) {
      expect(localizedShellSkills).not.toContain(forbiddenSkill);
    }

    for (const source of [shellEs, mergedEs]) {
      const staffBrief = buildRecruiterBriefPreview(source, 'es', null, 'staff-engineering');
      const aiBrief = buildRecruiterBriefPreview(source, 'es', null, 'ai-mcp-systems');

      expect(staffBrief.focus).toContain('Plataforma Angular y Nx');
      expect(staffBrief.focus).toContain('Sistemas de IA y MCPs');
      expect(staffBrief.plainText).not.toContain('Angular & Nx Platform');
      expect(staffBrief.plainText).not.toContain('AI Systems & MCPs');

      expect(aiBrief.focus).toContain('Sistemas IA y MCP (Sistemas de IA y MCPs)');
      expect(aiBrief.plainText).not.toContain('AI Systems & MCPs');

      for (const brief of [staffBrief, aiBrief]) {
        for (const forbiddenSkill of ['Architectural Design', 'Nx monorepo', 'Design Patterns']) {
          expect(brief.skills).not.toContain(forbiddenSkill);
          expect(brief.plainText).not.toContain(forbiddenSkill);
        }
      }
    }

    const fullStaffEs = buildRecruiterBriefPreview(mergedEs, 'es', null, 'staff-engineering');
    expect(fullStaffEs.links.filter((l) => l.id.startsWith('project:'))).toEqual([
      {
        id: 'project:angular-nx-platform',
        label: 'Plataforma Angular y Nx',
        url: 'https://gaspar1992.github.io/portfolio/?lang=es#projects/angular-nx-platform',
      },
      {
        id: 'project:angular-helpers',
        label: 'Angular-helpers',
        url: 'https://gaspar1992.github.io/portfolio/?lang=es#projects/angular-helpers',
      },
      {
        id: 'project:ai-systems-mcps',
        label: 'Sistemas de IA y MCPs',
        url: 'https://gaspar1992.github.io/portfolio/?lang=es#projects/ai-systems-mcps',
      },
    ]);
    expect(fullStaffEs.plainText).toContain(
      'Plataforma Angular y Nx: https://gaspar1992.github.io/portfolio/?lang=es#projects/angular-nx-platform'
    );

    const shellStaffEs = buildRecruiterBriefPreview(shellEs, 'es', null, 'staff-engineering');
    expect(shellStaffEs.links.some((l) => l.id.startsWith('project:'))).toBe(false);
    expect(shellStaffEs.plainText).not.toContain('#projects/');
  });
});
