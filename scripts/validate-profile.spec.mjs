import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { parseMergedLinkedInProfile } from '../src/app/core/schemas/profile.schema.ts';
import {
  buildEducationKey,
  buildExperienceKey,
  mergeProfileData,
} from '../src/app/core/utils/profile-merge.mjs';
import {
  buildGeneratedProfile,
  buildGeneratedProfileShell,
  checkGeneratedProfile,
  checkGeneratedProfileShell,
  DEFAULT_EDITORIAL_ES_PATH,
  DEFAULT_EDITORIAL_PATH,
  DEFAULT_GENERATED_BLUEPRINTS_ES_PATH,
  DEFAULT_GENERATED_BLUEPRINTS_PATH,
  DEFAULT_GENERATED_ES_PATH,
  DEFAULT_GENERATED_PATH,
  DEFAULT_GENERATED_SHELL_PATH,
  DEFAULT_PROFILE_PATH,
  deriveProfileShell,
  PROJECT_BLUEPRINT_KEYS,
  splitProfileBlueprints,
  validateBilingualBlueprintParity,
  validateEditorialFile,
  validateGeneratedBlueprintsFile,
  validateGeneratedProfileFile,
  validateMergedProfile,
  validateProfileFile,
} from './validate-profile.mjs';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function collectTsFiles(dir) {
  const results = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsFiles(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.ts') && !entry.name.endsWith('.spec.ts')) {
      results.push(fullPath);
    }
  }
  return results;
}

const tempDirs = [];

function writeTempJson(data, filename = 'profile.json') {
  const dir = mkdtempSync(join(tmpdir(), 'validate-profile-test-'));
  tempDirs.push(dir);
  const filePath = join(dir, filename);
  writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  return filePath;
}

function writeTempProfile(data) {
  return writeTempJson(data, 'profile.json');
}

function writeTempEditorial(data) {
  return writeTempJson(data, 'profile.editorial.json');
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('validate-profile', () => {
  it('succeeds on the real src/assets/data/profile.synced.json', () => {
    const profile = validateProfileFile(DEFAULT_PROFILE_PATH);
    expect(profile.fullName).toBe('Gaspar Rodríguez Valero');
    expect(profile._meta.profileId).toBe('grodriguez1992');
  });

  it('succeeds on the real src/assets/data/profile.editorial.json', () => {
    const editorial = validateEditorialFile(DEFAULT_EDITORIAL_PATH);
    expect(editorial.experienceEnrichments?.length).toBeGreaterThan(0);
    expect(editorial.projectEnrichments?.length).toBeGreaterThan(0);
  });

  it('succeeds on the real src/assets/data/profile.editorial.es.json and validates merged Spanish output', () => {
    const editorialEs = validateEditorialFile(DEFAULT_EDITORIAL_ES_PATH);
    expect(editorialEs.educationEnrichments).toHaveLength(2);
    expect(editorialEs.educationEnrichments?.[0].match).toEqual({
      school: "Universitat d'Alacant",
      startDate: '2018-09-01',
    });
    expect(editorialEs.languageEnrichments).toHaveLength(3);

    const mergedEs = validateMergedProfile(DEFAULT_PROFILE_PATH, DEFAULT_EDITORIAL_ES_PATH);
    const masterKey = buildEducationKey({
      school: "Universitat d'Alacant",
      startDate: '2018-09-01',
    });
    const degreeKey = buildEducationKey({
      school: "Universitat d'Alacant",
      startDate: '2012-09-01',
    });
    const masterEs = mergedEs.education.find((edu) => buildEducationKey(edu) === masterKey);
    const degreeEs = mergedEs.education.find((edu) => buildEducationKey(edu) === degreeKey);

    expect(masterEs?.degree).toBe('Máster Universitario');
    expect(degreeEs?.degree).toBe('Grado Universitario');
    expect(degreeEs?.activities).toBeTruthy();
    expect(degreeEs?.relatedProjectIds).toEqual([
      'proj-tradams-retrogame',
      'proj-vesper',
      'proj-dangerous-dave',
    ]);

    const mergedEn = validateMergedProfile(DEFAULT_PROFILE_PATH, DEFAULT_EDITORIAL_PATH);
    const degreeEn = mergedEn.education.find((edu) => buildEducationKey(edu) === degreeKey);
    expect(degreeEn?.activities).toBeTruthy();
    expect(degreeEn?.relatedProjectIds).toEqual([
      'proj-tradams-retrogame',
      'proj-vesper',
      'proj-dangerous-dave',
    ]);
    expect(mergedEs.languages.length).toBeGreaterThanOrEqual(
      editorialEs.languageEnrichments?.length ?? 3
    );
    expect(mergedEs.languages).toEqual(
      expect.arrayContaining([
        { language: 'Español', proficiency: 'Competencia bilingüe o nativa' },
        { language: 'Catalán', proficiency: 'Competencia básica profesional' },
        { language: 'Inglés', proficiency: 'Competencia básica profesional' },
      ])
    );
    expect(mergedEs.email).toBeNull();
    expect(mergedEs.contactInfo.email).toBeNull();

    buildGeneratedProfile({
      syncedPath: DEFAULT_PROFILE_PATH,
      editorialPath: DEFAULT_EDITORIAL_ES_PATH,
      outputPath: DEFAULT_GENERATED_ES_PATH,
    });
    expect(existsSync(DEFAULT_GENERATED_ES_PATH)).toBe(true);
    expect(() =>
      checkGeneratedProfile({
        syncedPath: DEFAULT_PROFILE_PATH,
        editorialPath: DEFAULT_EDITORIAL_ES_PATH,
        outputPath: DEFAULT_GENERATED_ES_PATH,
      })
    ).not.toThrow();
  });

  it('accepts YYYY-MM startDate in educationEnrichments and rejects unknown keys in education/language enrichments', () => {
    const editorialEs = JSON.parse(readFileSync(DEFAULT_EDITORIAL_ES_PATH, 'utf8'));
    editorialEs.educationEnrichments[0].match.startDate = '2018-09';
    expect(() =>
      validateMergedProfile(DEFAULT_PROFILE_PATH, writeTempEditorial(editorialEs))
    ).not.toThrow();

    const badEducationMatch = JSON.parse(readFileSync(DEFAULT_EDITORIAL_ES_PATH, 'utf8'));
    badEducationMatch.educationEnrichments[0].match.unknownField = 'drift';
    expect(() => validateEditorialFile(writeTempEditorial(badEducationMatch))).toThrow(
      /educationEnrichments\.0\.match|Unrecognized key/i
    );

    const badLanguageEnrichment = JSON.parse(readFileSync(DEFAULT_EDITORIAL_ES_PATH, 'utf8'));
    badLanguageEnrichment.languageEnrichments[0].unknownField = 'drift';
    expect(() => validateEditorialFile(writeTempEditorial(badLanguageEnrichment))).toThrow(
      /languageEnrichments\.0|Unrecognized key/i
    );
  });

  it('validates the merged synced + editorial profile with structured experience narratives on curated roles', () => {
    const editorial = validateEditorialFile(DEFAULT_EDITORIAL_PATH);
    const curatedExperienceKeys = new Set(
      (editorial.experienceEnrichments ?? []).map((entry) => buildExperienceKey(entry.match))
    );
    const merged = validateMergedProfile(DEFAULT_PROFILE_PATH, DEFAULT_EDITORIAL_PATH);

    expect(curatedExperienceKeys.size).toBeGreaterThan(0);
    expect(merged.experience.length).toBeGreaterThanOrEqual(curatedExperienceKeys.size);

    const matchedCuratedKeys = new Set();
    for (const exp of merged.experience) {
      const expKey = buildExperienceKey(exp);
      if (curatedExperienceKeys.has(expKey)) {
        matchedCuratedKeys.add(expKey);
        expect(exp.summary).toBeTruthy();
        expect(exp.highlights?.length).toBeGreaterThanOrEqual(2);
        expect(exp.scope).toBeTruthy();
        expect(exp.impact).toBeTruthy();
      }
    }
    expect(matchedCuratedKeys.size).toBe(curatedExperienceKeys.size);
  });

  it('passes validation and artifact generation when a routine LinkedIn sync appends a role, project, skill, education, and language', () => {
    const expandedSynced = JSON.parse(readFileSync(DEFAULT_PROFILE_PATH, 'utf8'));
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
      name: 'Synced Architecture Benchmark',
      description: 'Benchmark suite synced from LinkedIn.',
      technologies: [],
      startDate: '2026-03-01',
      endDate: null,
      url: 'https://example.com/benchmark',
    });
    expandedSynced.skills.push({ name: 'WebAssembly', expert: false });
    expandedSynced.education.unshift({
      id: 'edu-sync-new',
      school: 'Open Systems Institute',
      degree: 'Postgraduate Certificate',
      fieldOfStudy: 'Distributed Systems',
      startDate: '2025-09-01',
      endDate: '2026-02-01',
      grade: null,
      activities: null,
    });
    expandedSynced.languages.push({
      language: 'French',
      proficiency: 'Elementary proficiency',
    });

    const syncedPath = writeTempProfile(expandedSynced);
    expect(() => validateProfileFile(syncedPath)).not.toThrow();

    const mergedEn = validateMergedProfile(syncedPath, DEFAULT_EDITORIAL_PATH);
    const mergedEs = validateMergedProfile(syncedPath, DEFAULT_EDITORIAL_ES_PATH);

    expect(mergedEn.experience.some((exp) => exp.company === 'Sync Verification Co')).toBe(true);
    expect(mergedEs.languages).toEqual(
      expect.arrayContaining([
        { language: 'Español', proficiency: 'Competencia bilingüe o nativa' },
        { language: 'French', proficiency: 'Elementary proficiency' },
      ])
    );

    const outDir = mkdtempSync(join(tmpdir(), 'validate-profile-sync-addition-'));
    tempDirs.push(outDir);
    const outEn = join(outDir, 'profile.generated.json');
    const outEs = join(outDir, 'profile.generated.es.json');
    const outShell = join(outDir, 'profile.shell.generated.json');

    expect(() =>
      buildGeneratedProfile({
        syncedPath,
        editorialPath: DEFAULT_EDITORIAL_PATH,
        outputPath: outEn,
      })
    ).not.toThrow();
    expect(() =>
      buildGeneratedProfile({
        syncedPath,
        editorialPath: DEFAULT_EDITORIAL_ES_PATH,
        outputPath: outEs,
      })
    ).not.toThrow();
    expect(() =>
      buildGeneratedProfileShell({
        syncedPath,
        editorialPath: DEFAULT_EDITORIAL_PATH,
        editorialEsPath: DEFAULT_EDITORIAL_ES_PATH,
        outputPath: outShell,
      })
    ).not.toThrow();
  });

  it('fails when a required field is missing', () => {
    const data = JSON.parse(readFileSync(DEFAULT_PROFILE_PATH, 'utf8'));
    delete data.firstName;
    const filePath = writeTempProfile(data);

    expect(() => validateProfileFile(filePath)).toThrow(/firstName/);
  });

  it('allows null startDate and fails when a date is malformed', () => {
    const nullData = JSON.parse(readFileSync(DEFAULT_PROFILE_PATH, 'utf8'));
    nullData.experience[0].startDate = null;
    expect(() => validateProfileFile(writeTempProfile(nullData))).not.toThrow();

    const badData = JSON.parse(readFileSync(DEFAULT_PROFILE_PATH, 'utf8'));
    badData.experience[0].startDate = 'not-a-date';
    expect(() => validateProfileFile(writeTempProfile(badData))).toThrow(
      /experience\.0\.startDate/
    );
  });

  it('fails when skill.expert is omitted', () => {
    const data = JSON.parse(readFileSync(DEFAULT_PROFILE_PATH, 'utf8'));
    delete data.skills[0].expert;
    const filePath = writeTempProfile(data);

    expect(() => validateProfileFile(filePath)).toThrow(/skills\.0\.expert/);
  });

  it('fails when an unmodeled key is present', () => {
    const data = JSON.parse(readFileSync(DEFAULT_PROFILE_PATH, 'utf8'));
    data._meta.unexpectedMetaKey = 'drift';
    const filePath = writeTempProfile(data);

    expect(() => validateProfileFile(filePath)).toThrow(/_meta|Unrecognized key/i);
  });

  it('rejects non-HTTP(S) URL schemes in external URL fields and unsafe asset paths', () => {
    const badWebsite = JSON.parse(readFileSync(DEFAULT_PROFILE_PATH, 'utf8'));
    badWebsite.contactInfo.website = 'javascript:alert(1)';
    expect(() => validateProfileFile(writeTempProfile(badWebsite))).toThrow(/contactInfo\.website/);

    const badLogo = JSON.parse(readFileSync(DEFAULT_PROFILE_PATH, 'utf8'));
    badLogo.experience[0].companyLogoUrl = 'data:image/svg+xml,<svg/>';
    expect(() => validateProfileFile(writeTempProfile(badLogo))).toThrow(
      /experience\.0\.companyLogoUrl/
    );

    const badCredential = JSON.parse(readFileSync(DEFAULT_PROFILE_PATH, 'utf8'));
    badCredential.certifications[0].credentialUrl = 'file:///etc/passwd';
    expect(() => validateProfileFile(writeTempProfile(badCredential))).toThrow(
      /certifications\.0\.credentialUrl/
    );

    const badProjectUrl = JSON.parse(readFileSync(DEFAULT_PROFILE_PATH, 'utf8'));
    badProjectUrl.projects[0].url = 'invalid-scheme:inert-marker';
    expect(() => validateProfileFile(writeTempProfile(badProjectUrl))).toThrow(/projects\.0\.url/);

    const badProfilePicture = JSON.parse(readFileSync(DEFAULT_PROFILE_PATH, 'utf8'));
    badProfilePicture.profilePictureUrl = '../outside.webp';
    expect(() => validateProfileFile(writeTempProfile(badProfilePicture))).toThrow(
      /profilePictureUrl/
    );
  });

  it('rejects unknown keys in profile.editorial.json', () => {
    const badTopLevel = JSON.parse(readFileSync(DEFAULT_EDITORIAL_PATH, 'utf8'));
    badTopLevel.unexpectedEditorialField = 'drift';
    expect(() => validateEditorialFile(writeTempEditorial(badTopLevel))).toThrow(
      /Unrecognized key|unexpectedEditorialField/i
    );

    const badExperienceEnrichment = JSON.parse(readFileSync(DEFAULT_EDITORIAL_PATH, 'utf8'));
    badExperienceEnrichment.experienceEnrichments[0].typoField = 'oops';
    expect(() =>
      validateMergedProfile(DEFAULT_PROFILE_PATH, writeTempEditorial(badExperienceEnrichment))
    ).toThrow(/experienceEnrichments\.0|Unrecognized key/i);
  });

  it('rejects invalid URLs and unsafe asset paths in profile.editorial.json', () => {
    const badPicture = JSON.parse(readFileSync(DEFAULT_EDITORIAL_PATH, 'utf8'));
    badPicture.profilePictureUrl = '../secret.png';
    expect(() => validateEditorialFile(writeTempEditorial(badPicture))).toThrow(
      /profilePictureUrl/
    );

    const badGithub = JSON.parse(readFileSync(DEFAULT_EDITORIAL_PATH, 'utf8'));
    badGithub.contactInfo.github = 'javascript:alert(1)';
    expect(() => validateEditorialFile(writeTempEditorial(badGithub))).toThrow(
      /contactInfo\.github/
    );

    const badProjectUrl = JSON.parse(readFileSync(DEFAULT_EDITORIAL_PATH, 'utf8'));
    badProjectUrl.projectEnrichments[0].url = 'ftp://example.com/project';
    expect(() => validateEditorialFile(writeTempEditorial(badProjectUrl))).toThrow(
      /projectEnrichments\.0\.url/
    );

    const badProjectImage = JSON.parse(readFileSync(DEFAULT_EDITORIAL_PATH, 'utf8'));
    badProjectImage.projectEnrichments[0].images = ['data:image/svg+xml,<svg/>'];
    expect(() => validateEditorialFile(writeTempEditorial(badProjectImage))).toThrow(
      /projectEnrichments\.0\.images\.0/
    );

    const badPreviewSrc = JSON.parse(readFileSync(DEFAULT_EDITORIAL_PATH, 'utf8'));
    badPreviewSrc.projects[0].preview.src = '../outside.svg';
    expect(() => validateEditorialFile(writeTempEditorial(badPreviewSrc))).toThrow(
      /projects\.0\.preview\.src/
    );
  });

  it('fails validation when experienceEnrichments contains an orphaned key', () => {
    const editorial = JSON.parse(readFileSync(DEFAULT_EDITORIAL_PATH, 'utf8'));
    editorial.experienceEnrichments[0].match.company = 'Renamed Company S.L.';

    expect(() =>
      validateMergedProfile(DEFAULT_PROFILE_PATH, writeTempEditorial(editorial))
    ).toThrow(/experienceEnrichments.*renamed company s\.l\.::2022-07/i);
  });

  it('fails validation when projectEnrichments contains an orphaned key', () => {
    const editorial = JSON.parse(readFileSync(DEFAULT_EDITORIAL_PATH, 'utf8'));
    editorial.projectEnrichments[0].match.name = 'Nonexistent Project';

    expect(() =>
      validateMergedProfile(DEFAULT_PROFILE_PATH, writeTempEditorial(editorial))
    ).toThrow(/projectEnrichments.*Nonexistent Project/);
  });

  it('fails validation when editorial skills contains an orphaned key', () => {
    const editorial = JSON.parse(readFileSync(DEFAULT_EDITORIAL_PATH, 'utf8'));
    editorial.skills['Deleted LinkedIn Skill'] = true;

    expect(() =>
      validateMergedProfile(DEFAULT_PROFILE_PATH, writeTempEditorial(editorial))
    ).toThrow(/skills.*Deleted LinkedIn Skill/);
  });

  it('fails validation when educationEnrichments, certificationEnrichments, or languageEnrichments contain orphaned keys', () => {
    const orphanedEduEs = JSON.parse(readFileSync(DEFAULT_EDITORIAL_ES_PATH, 'utf8'));
    orphanedEduEs.educationEnrichments[0].match.school = 'Renamed University';
    expect(() =>
      validateMergedProfile(
        DEFAULT_PROFILE_PATH,
        writeTempJson(orphanedEduEs, 'profile.editorial.es.json')
      )
    ).toThrow(
      /profile\.editorial\.es\.json[\s\S]*educationEnrichments.*renamed university::2018-09/i
    );

    const orphanedCertEn = JSON.parse(readFileSync(DEFAULT_EDITORIAL_PATH, 'utf8'));
    orphanedCertEn.certificationEnrichments[0].match.name = 'Nonexistent Certification';
    expect(() =>
      validateMergedProfile(DEFAULT_PROFILE_PATH, writeTempEditorial(orphanedCertEn))
    ).toThrow(/certificationEnrichments.*Nonexistent Certification/);

    const orphanedLangEs = JSON.parse(readFileSync(DEFAULT_EDITORIAL_ES_PATH, 'utf8'));
    orphanedLangEs.languageEnrichments[0].match.language = 'Klingon';
    expect(() =>
      validateMergedProfile(
        DEFAULT_PROFILE_PATH,
        writeTempJson(orphanedLangEs, 'profile.editorial.es.json')
      )
    ).toThrow(/profile\.editorial\.es\.json[\s\S]*languageEnrichments.*Klingon/);
  });

  it('generates slim profile.generated*.json without blueprint fields (>=44% raw reduction) and companion profile.blueprints.generated*.json', () => {
    const synced = JSON.parse(readFileSync(DEFAULT_PROFILE_PATH, 'utf8'));
    const editorialEn = JSON.parse(readFileSync(DEFAULT_EDITORIAL_PATH, 'utf8'));
    const editorialEs = JSON.parse(readFileSync(DEFAULT_EDITORIAL_ES_PATH, 'utf8'));
    const expectedFullEn = parseMergedLinkedInProfile(mergeProfileData(synced, editorialEn));
    const expectedFullEs = parseMergedLinkedInProfile(mergeProfileData(synced, editorialEs));

    buildGeneratedProfile();
    buildGeneratedProfile({
      syncedPath: DEFAULT_PROFILE_PATH,
      editorialPath: DEFAULT_EDITORIAL_ES_PATH,
      outputPath: DEFAULT_GENERATED_ES_PATH,
      blueprintsOutputPath: DEFAULT_GENERATED_BLUEPRINTS_ES_PATH,
    });

    expect(existsSync(DEFAULT_GENERATED_PATH)).toBe(true);
    expect(existsSync(DEFAULT_GENERATED_ES_PATH)).toBe(true);
    expect(existsSync(DEFAULT_GENERATED_BLUEPRINTS_PATH)).toBe(true);
    expect(existsSync(DEFAULT_GENERATED_BLUEPRINTS_ES_PATH)).toBe(true);

    const generatedEn = JSON.parse(readFileSync(DEFAULT_GENERATED_PATH, 'utf8'));
    const generatedEs = JSON.parse(readFileSync(DEFAULT_GENERATED_ES_PATH, 'utf8'));
    const blueprintsEn = JSON.parse(readFileSync(DEFAULT_GENERATED_BLUEPRINTS_PATH, 'utf8'));
    const blueprintsEs = JSON.parse(readFileSync(DEFAULT_GENERATED_BLUEPRINTS_ES_PATH, 'utf8'));

    // Slim core profiles must omit all blueprint keys on every project
    for (const coreProfile of [generatedEn, generatedEs]) {
      expect(coreProfile.email).toBeNull();
      expect(coreProfile.contactInfo.email).toBeNull();
      for (const project of coreProfile.projects) {
        for (const key of PROJECT_BLUEPRINT_KEYS) {
          expect(project[key]).toBeUndefined();
        }
      }
    }

    // Recombining core + blueprints matches the full merged profile identically
    const recombinedEn = {
      ...generatedEn,
      projects: generatedEn.projects.map((project) => ({
        ...project,
        ...(blueprintsEn[project.id] ?? {}),
      })),
    };
    const recombinedEs = {
      ...generatedEs,
      projects: generatedEs.projects.map((project) => ({
        ...project,
        ...(blueprintsEs[project.id] ?? {}),
      })),
    };
    expect(recombinedEn).toEqual(expectedFullEn);
    expect(recombinedEs).toEqual(expectedFullEs);

    // Minified raw byte reduction is at least 44% in both EN and ES
    const fullEnBytes = Buffer.byteLength(JSON.stringify(expectedFullEn), 'utf8');
    const coreEnBytes = Buffer.byteLength(JSON.stringify(generatedEn), 'utf8');
    const enReduction = (fullEnBytes - coreEnBytes) / fullEnBytes;
    expect(enReduction).toBeGreaterThanOrEqual(0.44);

    const fullEsBytes = Buffer.byteLength(JSON.stringify(expectedFullEs), 'utf8');
    const coreEsBytes = Buffer.byteLength(JSON.stringify(generatedEs), 'utf8');
    const esReduction = (fullEsBytes - coreEsBytes) / fullEsBytes;
    expect(esReduction).toBeGreaterThanOrEqual(0.44);

    expect(() => validateGeneratedBlueprintsFile(DEFAULT_GENERATED_BLUEPRINTS_PATH)).not.toThrow();
    expect(() =>
      validateGeneratedBlueprintsFile(DEFAULT_GENERATED_BLUEPRINTS_ES_PATH)
    ).not.toThrow();
    expect(() => validateBilingualBlueprintParity(blueprintsEn, blueprintsEs)).not.toThrow();
    expect(() => checkGeneratedProfile()).not.toThrow();
    expect(() =>
      checkGeneratedProfile({
        syncedPath: DEFAULT_PROFILE_PATH,
        editorialPath: DEFAULT_EDITORIAL_ES_PATH,
        outputPath: DEFAULT_GENERATED_ES_PATH,
        blueprintsOutputPath: DEFAULT_GENERATED_BLUEPRINTS_ES_PATH,
      })
    ).not.toThrow();
  });

  it('detects missing or out-of-date generated profile and blueprint artifacts in checkGeneratedProfile', () => {
    const dir = mkdtempSync(join(tmpdir(), 'validate-profile-gen-'));
    tempDirs.push(dir);
    const outputPath = join(dir, 'profile.generated.json');
    const blueprintsOutputPath = join(dir, 'profile.blueprints.generated.json');

    expect(() =>
      checkGeneratedProfile({
        syncedPath: DEFAULT_PROFILE_PATH,
        editorialPath: DEFAULT_EDITORIAL_PATH,
        outputPath,
        blueprintsOutputPath,
      })
    ).toThrow(/missing/i);

    buildGeneratedProfile({
      syncedPath: DEFAULT_PROFILE_PATH,
      editorialPath: DEFAULT_EDITORIAL_PATH,
      outputPath,
      blueprintsOutputPath,
    });
    expect(() =>
      checkGeneratedProfile({
        syncedPath: DEFAULT_PROFILE_PATH,
        editorialPath: DEFAULT_EDITORIAL_PATH,
        outputPath,
        blueprintsOutputPath,
      })
    ).not.toThrow();

    writeFileSync(blueprintsOutputPath, '{"stale": true}\n', 'utf8');
    expect(() =>
      checkGeneratedProfile({
        syncedPath: DEFAULT_PROFILE_PATH,
        editorialPath: DEFAULT_EDITORIAL_PATH,
        outputPath,
        blueprintsOutputPath,
      })
    ).toThrow(/blueprints.*out of date/i);

    rmSync(blueprintsOutputPath);
    expect(() =>
      checkGeneratedProfile({
        syncedPath: DEFAULT_PROFILE_PATH,
        editorialPath: DEFAULT_EDITORIAL_PATH,
        outputPath,
        blueprintsOutputPath,
      })
    ).toThrow(/blueprints.*missing/i);

    writeFileSync(outputPath, '{"stale": true}\n', 'utf8');
    expect(() =>
      checkGeneratedProfile({
        syncedPath: DEFAULT_PROFILE_PATH,
        editorialPath: DEFAULT_EDITORIAL_PATH,
        outputPath,
        blueprintsOutputPath,
      })
    ).toThrow(/out of date/i);
  });

  it('rejects personal emails in blueprints and detects bilingual blueprint parity mismatches', () => {
    const mergedEn = validateMergedProfile(DEFAULT_PROFILE_PATH, DEFAULT_EDITORIAL_PATH);
    const mergedEs = validateMergedProfile(DEFAULT_PROFILE_PATH, DEFAULT_EDITORIAL_ES_PATH);
    const { blueprints: enBp } = splitProfileBlueprints(mergedEn);
    const { blueprints: esBp } = splitProfileBlueprints(mergedEs);

    const leakedEmailProfile = structuredClone(mergedEn);
    const featuredProject = leakedEmailProfile.projects.find((p) => p.narrative);
    featuredProject.narrative.impact = 'Contact leak@example.com for details';
    expect(() => splitProfileBlueprints(leakedEmailProfile)).toThrow(/email/i);

    const missingProjectEs = structuredClone(esBp);
    delete missingProjectEs['proj-angular-helpers'];
    expect(() => validateBilingualBlueprintParity(enBp, missingProjectEs)).toThrow(
      /project ID mismatch/i
    );

    const mismatchedLayerEs = structuredClone(esBp);
    mismatchedLayerEs['proj-angular-helpers'].layers = mismatchedLayerEs[
      'proj-angular-helpers'
    ].layers.slice(0, 1);
    expect(() => validateBilingualBlueprintParity(enBp, mismatchedLayerEs)).toThrow(
      /layer ID mismatch/i
    );
  });

  it('blocks build-time generation on invalid URLs, path traversal, unknown keys, or personal emails', () => {
    const dir = mkdtempSync(join(tmpdir(), 'validate-profile-fail-'));
    tempDirs.push(dir);
    const outputPath = join(dir, 'profile.generated.json');

    const badUrlEditorial = JSON.parse(readFileSync(DEFAULT_EDITORIAL_PATH, 'utf8'));
    badUrlEditorial.contactInfo.github = 'javascript:alert(1)';
    const badUrlEditorialPath = join(dir, 'editorial-bad-url.json');
    writeFileSync(badUrlEditorialPath, JSON.stringify(badUrlEditorial, null, 2), 'utf8');
    expect(() =>
      buildGeneratedProfile({
        syncedPath: DEFAULT_PROFILE_PATH,
        editorialPath: badUrlEditorialPath,
        outputPath,
      })
    ).toThrow(/contactInfo\.github/);
    expect(existsSync(outputPath)).toBe(false);

    const traversalEditorial = JSON.parse(readFileSync(DEFAULT_EDITORIAL_PATH, 'utf8'));
    traversalEditorial.profilePictureUrl = '../secret.webp';
    const traversalPath = join(dir, 'editorial-traversal.json');
    writeFileSync(traversalPath, JSON.stringify(traversalEditorial, null, 2), 'utf8');
    expect(() =>
      buildGeneratedProfile({
        syncedPath: DEFAULT_PROFILE_PATH,
        editorialPath: traversalPath,
        outputPath,
      })
    ).toThrow(/profilePictureUrl/);
    expect(existsSync(outputPath)).toBe(false);

    const unknownKeySynced = JSON.parse(readFileSync(DEFAULT_PROFILE_PATH, 'utf8'));
    unknownKeySynced.unexpectedField = 'drift';
    const unknownKeyPath = writeTempProfile(unknownKeySynced);
    expect(() =>
      buildGeneratedProfile({
        syncedPath: unknownKeyPath,
        editorialPath: DEFAULT_EDITORIAL_PATH,
        outputPath,
      })
    ).toThrow(/unexpectedField|Unrecognized key/i);
    expect(existsSync(outputPath)).toBe(false);

    const personalEmailEditorial = JSON.parse(readFileSync(DEFAULT_EDITORIAL_PATH, 'utf8'));
    personalEmailEditorial.contactInfo.email = 'private@example.com';
    const emailPath = join(dir, 'editorial-email.json');
    writeFileSync(emailPath, JSON.stringify(personalEmailEditorial, null, 2), 'utf8');
    expect(() =>
      buildGeneratedProfile({
        syncedPath: DEFAULT_PROFILE_PATH,
        editorialPath: emailPath,
        outputPath,
      })
    ).toThrow(/email/i);
    expect(existsSync(outputPath)).toBe(false);

    const shellOutputPath = join(dir, 'profile.shell.generated.json');
    expect(() =>
      buildGeneratedProfileShell({
        syncedPath: DEFAULT_PROFILE_PATH,
        editorialPath: emailPath,
        editorialEsPath: DEFAULT_EDITORIAL_ES_PATH,
        outputPath: shellOutputPath,
      })
    ).toThrow(/email/i);
    expect(existsSync(shellOutputPath)).toBe(false);
  });

  it('generates and checks profile.shell.generated.json under 2 kB with precomputed proof scalars and no personal email', () => {
    const dir = mkdtempSync(join(tmpdir(), 'validate-profile-shell-'));
    tempDirs.push(dir);
    const shellOutputPath = join(dir, 'profile.shell.generated.json');

    expect(() =>
      checkGeneratedProfileShell({
        syncedPath: DEFAULT_PROFILE_PATH,
        editorialPath: DEFAULT_EDITORIAL_PATH,
        editorialEsPath: DEFAULT_EDITORIAL_ES_PATH,
        outputPath: shellOutputPath,
      })
    ).toThrow(/missing/i);

    const bundle = buildGeneratedProfileShell({
      syncedPath: DEFAULT_PROFILE_PATH,
      editorialPath: DEFAULT_EDITORIAL_PATH,
      editorialEsPath: DEFAULT_EDITORIAL_ES_PATH,
      outputPath: shellOutputPath,
    });

    expect(existsSync(shellOutputPath)).toBe(true);
    const raw = readFileSync(shellOutputPath, 'utf8');
    expect(Buffer.byteLength(raw, 'utf8')).toBeLessThan(2048);

    const allowedKeys = [
      'architectSince',
      'careerStartYear',
      'contactInfo',
      'featuredProjects',
      'featuredProjectsCount',
      'featuredSkills',
      'firstName',
      'fullName',
      'headline',
      'lastName',
      'linkedInUrl',
      'location',
      'locationDisplay',
      'valueProposition',
    ];

    for (const locale of ['en', 'es']) {
      expect(Object.keys(bundle[locale]).sort()).toEqual(allowedKeys);
      expect(bundle[locale].contactInfo.email).toBeNull();
      expect(bundle[locale].careerStartYear).toBeLessThanOrEqual(2016);
      expect(bundle[locale].architectSince).toBeLessThanOrEqual(2022);
      expect(bundle[locale].featuredProjectsCount).toBe(3);
      expect(bundle[locale].featuredProjects).toHaveLength(3);
      expect(bundle[locale].featuredSkills.length).toBeGreaterThan(0);
    }

    expect(bundle.en.featuredProjects).toEqual([
      'Angular-helpers',
      'Angular & Nx Platform',
      'AI Systems & MCPs',
    ]);
    expect(bundle.es.featuredProjects).toEqual([
      'Angular-helpers',
      'Plataforma Angular y Nx',
      'Sistemas de IA y MCPs',
    ]);

    expect(() =>
      checkGeneratedProfileShell({
        syncedPath: DEFAULT_PROFILE_PATH,
        editorialPath: DEFAULT_EDITORIAL_PATH,
        editorialEsPath: DEFAULT_EDITORIAL_ES_PATH,
        outputPath: shellOutputPath,
      })
    ).not.toThrow();

    writeFileSync(shellOutputPath, '{"en": {}, "es": {}}\n', 'utf8');
    expect(() =>
      checkGeneratedProfileShell({
        syncedPath: DEFAULT_PROFILE_PATH,
        editorialPath: DEFAULT_EDITORIAL_PATH,
        editorialEsPath: DEFAULT_EDITORIAL_ES_PATH,
        outputPath: shellOutputPath,
      })
    ).toThrow(/out of date/i);

    // Ensure default generated shell artifact is also built and valid
    buildGeneratedProfileShell();
    expect(existsSync(DEFAULT_GENERATED_SHELL_PATH)).toBe(true);
    expect(() => checkGeneratedProfileShell()).not.toThrow();

    const enProfile = validateMergedProfile(DEFAULT_PROFILE_PATH, DEFAULT_EDITORIAL_PATH);
    expect(deriveProfileShell(enProfile)).toEqual(bundle.en);
  });

  it('prevents static imports of full generated profile JSON files in application source code', () => {
    const appDir = join(REPO_ROOT, 'src', 'app');
    const sourceFiles = collectTsFiles(appDir);
    const staticFullProfileImportRegex =
      /^\s*import\s+(?!type\b)[^;\n]*from\s+['"][^'"]*profile\.generated(?:\.es)?\.json['"]/m;

    for (const filePath of sourceFiles) {
      const content = readFileSync(filePath, 'utf8');
      expect(
        staticFullProfileImportRegex.test(content),
        `Found forbidden static import of full generated profile JSON in ${filePath}`
      ).toBe(false);
    }

    const profileServiceSource = readFileSync(
      join(appDir, 'core', 'services', 'profile.service.ts'),
      'utf8'
    );
    expect(profileServiceSource).toMatch(/from\s+['"][^'"]*profile\.shell\.generated\.json['"]/);
    expect(profileServiceSource).toMatch(/import\(\s*['"][^'"]*profile\.generated\.json['"]\s*\)/);
    expect(profileServiceSource).toMatch(
      /import\(\s*['"][^'"]*profile\.generated\.es\.json['"]\s*\)/
    );
  });

  it('validates optional role and detail metadata on all 12 blueprint subnodes in EN and ES profiles', () => {
    for (const editorialPath of [DEFAULT_EDITORIAL_PATH, DEFAULT_EDITORIAL_ES_PATH]) {
      const merged = validateMergedProfile(DEFAULT_PROFILE_PATH, editorialPath);
      const featuredWithLayers = merged.projects.filter(
        (project) => project.featured !== false && Array.isArray(project.layers)
      );
      expect(featuredWithLayers).toHaveLength(3);

      const allSubnodes = featuredWithLayers.flatMap((project) =>
        (project.layers ?? []).flatMap((layer) => layer.nodes ?? [])
      );
      expect(allSubnodes).toHaveLength(12);
      for (const node of allSubnodes) {
        expect(node.role?.trim().length).toBeGreaterThan(0);
        expect(node.detail?.trim().length).toBeGreaterThan(0);
      }
    }

    // Backward compatibility: omitting optional role/detail still passes schema validation
    const legacyEditorial = JSON.parse(readFileSync(DEFAULT_EDITORIAL_PATH, 'utf8'));
    for (const project of legacyEditorial.projects ?? []) {
      for (const layer of project.layers ?? []) {
        for (const node of layer.nodes ?? []) {
          delete node.role;
          delete node.detail;
        }
      }
    }
    expect(() => validateEditorialFile(writeTempEditorial(legacyEditorial))).not.toThrow();
  });

  it('validates aboutManifesto in EN and ES profiles, rejects invalid sections/keys, and keeps profile shell untouched', () => {
    for (const editorialPath of [DEFAULT_EDITORIAL_PATH, DEFAULT_EDITORIAL_ES_PATH]) {
      const merged = validateMergedProfile(DEFAULT_PROFILE_PATH, editorialPath);
      expect(merged.summary?.split('\n\n').length).toBeGreaterThanOrEqual(2);
      expect(merged.aboutManifesto?.pillars).toHaveLength(3);
      expect(merged.aboutManifesto?.pillars[0].targetSection).toBe('projects');
      expect(merged.aboutManifesto?.pillars[0].targetSubPath).toBe('angular-nx-platform');
      expect(merged.aboutManifesto?.pillars[1].targetSection).toBe('projects');
      expect(merged.aboutManifesto?.pillars[1].targetSubPath).toBe('angular-helpers');
      expect(merged.aboutManifesto?.pillars[2].targetSection).toBe('projects');
      expect(merged.aboutManifesto?.pillars[2].targetSubPath).toBe('ai-systems-mcps');
      expect(merged.aboutManifesto?.collaboration.modes.length).toBeGreaterThanOrEqual(3);
      expect(merged.aboutManifesto?.collaboration.targetSection).toBe('contact');

      const shell = deriveProfileShell(merged);
      expect('aboutManifesto' in shell).toBe(false);
    }

    // Backward compatibility: omitting aboutManifesto still passes validation
    const withoutManifesto = JSON.parse(readFileSync(DEFAULT_EDITORIAL_PATH, 'utf8'));
    delete withoutManifesto.aboutManifesto;
    expect(() => validateEditorialFile(writeTempEditorial(withoutManifesto))).not.toThrow();

    // Rejects invalid targetSection
    const badSection = JSON.parse(readFileSync(DEFAULT_EDITORIAL_PATH, 'utf8'));
    badSection.aboutManifesto.pillars[0].targetSection = 'nonexistent';
    expect(() => validateEditorialFile(writeTempEditorial(badSection))).toThrow(
      /aboutManifesto\.pillars\.0\.targetSection/
    );

    // Rejects empty targetSubPath
    const emptySubPath = JSON.parse(readFileSync(DEFAULT_EDITORIAL_PATH, 'utf8'));
    emptySubPath.aboutManifesto.pillars[2].targetSubPath = '';
    expect(() => validateEditorialFile(writeTempEditorial(emptySubPath))).toThrow(
      /aboutManifesto\.pillars\.2\.targetSubPath/
    );

    // Rejects unknown keys in aboutManifesto
    const badKey = JSON.parse(readFileSync(DEFAULT_EDITORIAL_PATH, 'utf8'));
    badKey.aboutManifesto.unexpectedKey = 'drift';
    expect(() => validateEditorialFile(writeTempEditorial(badKey))).toThrow(
      /aboutManifesto|Unrecognized key/i
    );
  });

  it('requires boolean featured on merged generated profiles while accepting raw synced profiles without featured', () => {
    // Raw profile.synced.json omits featured on synced projects and must still validate
    const rawSynced = validateProfileFile(DEFAULT_PROFILE_PATH);
    expect(rawSynced.projects.length).toBeGreaterThan(0);
    expect(rawSynced.projects.some((project) => project.featured === undefined)).toBe(true);

    // Merged generated profiles enforce explicit boolean featured on every project
    const merged = validateMergedProfile(DEFAULT_PROFILE_PATH, DEFAULT_EDITORIAL_PATH);
    for (const project of merged.projects) {
      expect(typeof project.featured).toBe('boolean');
    }

    const missingFeatured = structuredClone(merged);
    delete missingFeatured.projects[0].featured;
    expect(() => parseMergedLinkedInProfile(missingFeatured)).toThrow(/projects\.0\.featured/);

    const tempDir = mkdtempSync(join(tmpdir(), 'validate-profile-featured-'));
    try {
      const badGeneratedPath = join(tempDir, 'profile.generated.json');
      writeFileSync(badGeneratedPath, JSON.stringify(missingFeatured, null, 2), 'utf8');
      expect(() => validateGeneratedProfileFile(badGeneratedPath)).toThrow(/projects\.0\.featured/);

      const nonBooleanFeatured = structuredClone(merged);
      nonBooleanFeatured.projects[0].featured = 'yes';
      const badTypePath = join(tempDir, 'profile.generated.es.json');
      writeFileSync(badTypePath, JSON.stringify(nonBooleanFeatured, null, 2), 'utf8');
      expect(() => validateGeneratedProfileFile(badTypePath)).toThrow(/projects\.0\.featured/);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }

    // deriveProfileShell treats featured: true as featured and false/undefined identically as non-featured
    const shell = deriveProfileShell({
      ...merged,
      projects: [
        { ...merged.projects[0], id: 'p-true', name: 'Featured True', featured: true },
        { ...merged.projects[0], id: 'p-false', name: 'Featured False', featured: false },
        { ...merged.projects[0], id: 'p-undef', name: 'Featured Undefined', featured: undefined },
      ],
    });
    expect(shell.featuredProjects).toEqual(['Featured True']);
    expect(shell.featuredProjectsCount).toBe(1);
  });

  it('rejects duplicate merged project.id values and reports the offending ID', () => {
    const collidingEditorial = JSON.parse(readFileSync(DEFAULT_EDITORIAL_PATH, 'utf8'));
    collidingEditorial.projects[0].id = 'proj-vesper';

    expect(() =>
      validateMergedProfile(DEFAULT_PROFILE_PATH, writeTempEditorial(collidingEditorial))
    ).toThrow(/duplicate project\.id "proj-vesper"/i);
  });

  it('rejects unresolved relatedProjectIds in education and experience enrichments', () => {
    const badEduEditorial = JSON.parse(readFileSync(DEFAULT_EDITORIAL_PATH, 'utf8'));
    badEduEditorial.educationEnrichments[0].relatedProjectIds = [
      'proj-tradams-retrogame',
      'proj-nonexistent-edu',
    ];

    expect(() =>
      validateMergedProfile(DEFAULT_PROFILE_PATH, writeTempEditorial(badEduEditorial))
    ).toThrow(/education.*unresolved relatedProjectIds entry "proj-nonexistent-edu"/i);

    const badExpEditorial = JSON.parse(readFileSync(DEFAULT_EDITORIAL_PATH, 'utf8'));
    badExpEditorial.experienceEnrichments[0].relatedProjectIds = [
      'proj-angular-nx-platform',
      'proj-nonexistent-exp',
    ];

    expect(() =>
      validateMergedProfile(DEFAULT_PROFILE_PATH, writeTempEditorial(badExpEditorial))
    ).toThrow(/experience.*unresolved relatedProjectIds entry "proj-nonexistent-exp"/i);
  });

  it('rejects unresolved aboutManifesto targetSubPath and unknown certification relatedSkills', () => {
    const badPillarEditorial = JSON.parse(readFileSync(DEFAULT_EDITORIAL_PATH, 'utf8'));
    badPillarEditorial.aboutManifesto.pillars[0].targetSubPath = 'nonexistent-project-slug';

    expect(() =>
      validateMergedProfile(DEFAULT_PROFILE_PATH, writeTempEditorial(badPillarEditorial))
    ).toThrow(/aboutManifesto\.pillars\[0\].*unresolved targetSubPath "nonexistent-project-slug"/i);

    const badCertEditorial = JSON.parse(readFileSync(DEFAULT_EDITORIAL_PATH, 'utf8'));
    badCertEditorial.certificationEnrichments[0].relatedSkills = ['Angular', 'UnknownSkillXYZ'];

    expect(() =>
      validateMergedProfile(DEFAULT_PROFILE_PATH, writeTempEditorial(badCertEditorial))
    ).toThrow(/certifications\[.*\].*unresolved relatedSkills entry "UnknownSkillXYZ"/i);
  });
});
