import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_EDITORIAL_ES_PATH,
  DEFAULT_EDITORIAL_PATH,
  DEFAULT_PROFILE_PATH,
  validateEditorialFile,
  validateMergedProfile,
  validateProfileFile,
} from './validate-profile.mjs';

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

  it('succeeds on the real src/assets/data/profile.editorial.es.json', () => {
    const editorial = validateEditorialFile(DEFAULT_EDITORIAL_ES_PATH);
    expect(editorial.experienceEnrichments?.length).toBeGreaterThan(0);
    expect(editorial.educationEnrichments?.length).toBeGreaterThan(0);
    const merged = validateMergedProfile(DEFAULT_PROFILE_PATH, DEFAULT_EDITORIAL_ES_PATH);
    expect(merged.experience).toHaveLength(6);
    expect(merged.location.country).toBe('España');
  });

  it('validates the merged synced + editorial profile with structured experience narratives', () => {
    const merged = validateMergedProfile(DEFAULT_PROFILE_PATH, DEFAULT_EDITORIAL_PATH);
    expect(merged.experience).toHaveLength(6);
    for (const exp of merged.experience) {
      expect(exp.summary).toBeTruthy();
      expect(exp.highlights?.length).toBeGreaterThanOrEqual(2);
      expect(exp.scope).toBeTruthy();
      expect(exp.impact).toBeTruthy();
    }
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
});
