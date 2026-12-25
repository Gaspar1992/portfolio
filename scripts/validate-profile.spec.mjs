import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_EDITORIAL_PATH,
  DEFAULT_PROFILE_PATH,
  validateMergedProfile,
  validateProfileFile,
} from './validate-profile.mjs';

const tempDirs = [];

function writeTempProfile(data) {
  const dir = mkdtempSync(join(tmpdir(), 'validate-profile-test-'));
  tempDirs.push(dir);
  const filePath = join(dir, 'profile.json');
  writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
  return filePath;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    rmSync(dir, { recursive: true, force: true });
  }
});

describe('validate-profile', () => {
  it('succeeds on the real src/assets/data/profile.json', () => {
    const profile = validateProfileFile(DEFAULT_PROFILE_PATH);
    expect(profile.fullName).toBe('Gaspar Rodríguez Valero');
    expect(profile._meta.endorsementsCalculatedAt).toBeDefined();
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

    const featuredProjects = merged.projects.filter((project) => project.featured === true);
    expect(featuredProjects).toHaveLength(3);
    const slugs = new Set();
    for (const project of featuredProjects) {
      expect(project.slug).toBeTruthy();
      slugs.add(project.slug);
      expect(project.blueprintVariant).toBeTruthy();
      expect(project.layers?.length).toBeGreaterThanOrEqual(3);
      expect(project.decisions?.length).toBeGreaterThanOrEqual(3);
      expect(project.artifacts?.length).toBeGreaterThanOrEqual(1);
    }
    expect(slugs.size).toBe(3);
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
});
