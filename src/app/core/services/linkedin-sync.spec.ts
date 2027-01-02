import { describe, expect, it } from 'vitest';
import {
  ALERT_ISSUE_MARKER,
  evaluateProfileFreshness,
  extractLinkedInHandle,
  formatAlertIssueBody,
  formatSyncSummary,
  isProviderPlanBlockedError,
  mapApifyProfile,
  processApifySync,
  sanitizeSecret,
  TRACKED_FIELDS,
  validateApifyPayload,
} from '../../../../scripts/linkedin-sync-core.mjs';
import type { LinkedInProfile } from './profile.service';

function createExistingProfile() {
  return {
    _meta: {
      source: 'linkedin-export',
      syncedAt: '2026-03-16T21:23:05.107Z',
      profileId: 'grodriguez1992',
      note: 'Official export',
    },
    firstName: 'Gaspar',
    lastName: 'Rodríguez Valero',
    fullName: 'Gaspar Rodríguez Valero',
    headline: 'Frontend Engineer',
    email: null,
    linkedInUrl: 'https://linkedin.com/in/grodriguez1992',
    vanityName: 'grodriguez1992',
    profilePictureUrl: 'profile-photo-medium.webp',
    location: {
      city: 'Alicante',
      country: 'Valencian Community',
      countryCode: null,
    },
    summary: 'Frontend Engineer specialized in Angular architecture.',
    industry: 'Strategic Management Services',
    experience: [
      {
        id: 'exp-001',
        title: 'Front End Architect',
        company: 'knowmad mood',
        companyLogoUrl: null,
        location: 'Spain · Remote',
        employmentType: 'Full-time',
        startDate: '2022-07-01',
        endDate: null,
        isCurrent: true,
        description: 'Front-End Architecture Solutions',
        skills: ['Angular', 'TypeScript'],
      },
    ],
    education: [
      {
        id: 'edu-001',
        school: "Universitat d'Alacant",
        degree: "Master's degree",
        fieldOfStudy: 'Application Development and Web Services',
        startDate: '2018-09-01',
        endDate: '2020-09-01',
        grade: null,
        activities: null,
      },
    ],
    skills: [
      { name: 'Angular', expert: true },
      { name: 'TypeScript', expert: true },
      { name: 'RxJS', expert: false },
    ],
    certifications: [
      {
        id: 'cert-001',
        name: 'Node: De Cero a Experto',
        issuingOrganization: 'Udemy',
        issueDate: '2020-03-01',
        expirationDate: null,
        credentialUrl: 'https://www.udemy.com/certificate/UC-123',
      },
    ],
    projects: [
      {
        id: 'proj-001',
        name: 'Angular-helpers',
        description: 'Monorepo of Angular helper libraries',
        technologies: ['Angular', 'TypeScript'],
        startDate: '2026-03-22',
        endDate: null,
        url: 'https://github.com/Gaspar1992/angular-helpers',
      },
    ],
    languages: [{ language: 'Spanish', proficiency: 'Native or bilingual proficiency' }],
    contactInfo: {
      email: null,
      website: null,
      github: 'https://github.com/Gaspar1992',
      twitter: null,
    },
    interests: ['Architecture', 'Open Source'],
    honors: [],
  };
}

function createValidApifyItem(overrides: Record<string, unknown> = {}) {
  return {
    publicIdentifier: 'grodriguez1992',
    linkedinUrl: 'https://www.linkedin.com/in/grodriguez1992/',
    firstName: 'Gaspar',
    lastName: 'Rodríguez Valero',
    fullName: 'Gaspar Rodríguez Valero',
    headline:
      'Software Engineer (Systems & Frontend Architecture) | End-to-End Delivery, APIs, Performance & DX',
    summary: 'Frontend Engineer specialized in Angular architecture.',
    industry: 'Strategic Management Services',
    location: {
      city: 'Alicante',
      country: 'Valencian Community',
      countryCode: null,
    },
    experiences: [
      {
        id: 'exp-001',
        title: 'Front End Architect',
        company: 'knowmad mood',
        location: 'Spain · Remote',
        employmentType: 'Full-time',
        startDate: '2022-07-01',
        endDate: null,
        isCurrent: true,
        description: 'Front-End Architecture Solutions',
        skills: ['Angular', 'TypeScript'],
      },
    ],
    skills: ['Angular', 'TypeScript', 'RxJS', 'Playwright'],
    ...overrides,
  };
}

describe('LinkedIn Apify sync core', () => {
  const fixedNow = new Date('2026-12-23T12:00:00.000Z');

  describe('extractLinkedInHandle', () => {
    it('extracts normalized handle from full LinkedIn profile URLs and raw slugs', () => {
      expect(extractLinkedInHandle('https://www.linkedin.com/in/GRodriguez1992/?trk=abc')).toBe(
        'grodriguez1992'
      );
      expect(extractLinkedInHandle('https://linkedin.com/in/grodriguez1992/')).toBe(
        'grodriguez1992'
      );
      expect(extractLinkedInHandle('grodriguez1992')).toBe('grodriguez1992');
      expect(extractLinkedInHandle('   ')).toBeNull();
      expect(extractLinkedInHandle('https://example.com/profile')).toBeNull();
    });
  });

  describe('valid payloads', () => {
    it('updates profile fields, preserves curated local fields, and excludes private fields', () => {
      const existing = createExistingProfile();
      const rawItem = createValidApifyItem({
        email: 'leaked-private@example.com',
        phone: '+34 600 000 000',
        birthDate: '1992-01-01',
        profilePictureUrl: 'https://media.licdn.com/temp-expiring.jpg',
        contactInfo: { email: 'other@example.com' },
        interests: ['Should not overwrite'],
      });

      const result = processApifySync([rawItem], existing, {
        now: fixedNow,
        maxAgeDays: 45,
      });

      expect(result.ok).toBe(true);
      expect(result.status).toBe('updated');
      expect(result.hasChanges).toBe(true);
      expect(result.matchedHandle).toBe('grodriguez1992');
      expect(result.changedFields).toContain('headline');
      expect(result.changedFields).toContain('skills');
      expect(result.verifiedAt).toBe(fixedNow.toISOString());
      expect(result.freshness.isStale).toBe(false);
      expect(result.freshness.ageDays).toBe(0);

      expect(result.telemetry.liveCount).toBeGreaterThanOrEqual(8);
      expect(result.telemetry.liveFields).toContain('headline');
      expect(result.telemetry.liveFields).toContain('experience');
      expect(result.telemetry.totalTrackedFields).toBe(TRACKED_FIELDS.length);

      const updated = result.profile as unknown as LinkedInProfile;
      expect(updated.headline).toBe(
        'Software Engineer (Systems & Frontend Architecture) | End-to-End Delivery, APIs, Performance & DX'
      );

      // Local curated fields are preserved and personal email is sanitized
      expect(updated.profilePictureUrl).toBe('profile-photo-medium.webp');
      expect(updated.email).toBeNull();
      expect(updated.contactInfo).toEqual(existing.contactInfo);
      expect(updated.interests).toEqual(['Architecture', 'Open Source']);
      expect(updated._meta.profileId).toBe('grodriguez1992');
      expect(updated._meta.lastVerifiedAt).toBe(fixedNow.toISOString());

      // Expert flags preserved for existing skills
      expect(updated.skills.find((s) => s.name === 'Angular')?.expert).toBe(true);
      expect(updated.skills.find((s) => s.name === 'RxJS')?.expert).toBe(false);
      expect(updated.skills.find((s) => s.name === 'Playwright')?.expert).toBe(false);

      // Private/non-public fields are never copied
      expect('phone' in updated).toBe(false);
      expect('birthDate' in updated).toBe(false);
    });

    it('distinguishes a healthy no-change verification from a broken sync', () => {
      const existing = createExistingProfile();
      const matchingItem = createValidApifyItem({
        headline: existing.headline,
        skills: ['Angular', 'TypeScript', 'RxJS'],
      });

      const result = processApifySync([matchingItem], existing, {
        now: fixedNow,
        maxAgeDays: 45,
      });

      expect(result.ok).toBe(true);
      expect(result.status).toBe('healthy-no-change');
      expect(result.hasChanges).toBe(false);
      expect(result.changedFields).toEqual([]);
      expect(result.verifiedAt).toBe(fixedNow.toISOString());
      expect(result.freshness.isStale).toBe(false);
      expect(result.freshness.ageDays).toBe(0);
    });
  });

  describe('malformed and error payloads', () => {
    it('rejects null, non-array, empty array, and empty object payloads', () => {
      const existing = createExistingProfile();

      for (const payload of [null, undefined, {}, [], ['not-an-object'], [{}]]) {
        const result = processApifySync(payload, existing, { now: fixedNow });
        expect(result.ok).toBe(false);
        expect(result.status).toBe('validation-failed');
        expect(result.profile).toBeNull();
        expect(result.errors.length).toBeGreaterThan(0);
      }
    });

    it('rejects Apify error payloads', () => {
      const existing = createExistingProfile();
      const errorPayloads = [
        [{ error: 'Profile blocked by LinkedIn auth wall' }],
        [{ errorMessage: 'Rate limit exceeded' }],
        [{ status: 'failed', message: 'Actor timed out' }],
        [{ statusCode: 403, message: 'Forbidden' }],
        [{ success: false, message: 'Scrape failed' }],
      ];

      for (const payload of errorPayloads) {
        const result = processApifySync(payload, existing, { now: fixedNow });
        expect(result.ok).toBe(false);
        expect(result.status).toBe('validation-failed');
        expect(result.errors[0]).toContain('error payload');
      }
    });

    it('classifies plan, billing, and API-access rejections as provider-plan-blocked', () => {
      const existing = createExistingProfile();
      const planBlockedPayloads = [
        [
          {
            error:
              '❌ Users on the free Apify plan can run the actor through the UI and not via other methods.',
          },
        ],
        [{ statusCode: 402, message: 'Payment required' }],
        [{ error: 'API access is restricted on your current plan. Upgrade your billing tier.' }],
        [{ errorCode: 'INSUFFICIENT_CREDITS', error: 'Out of credits' }],
      ];

      for (const payload of planBlockedPayloads) {
        const result = processApifySync(payload, existing, { now: fixedNow, provider: 'apify' });
        expect(result.ok).toBe(false);
        expect(result.status).toBe('provider-plan-blocked');
        expect(result.provider).toBe('apify');
      }

      expect(isProviderPlanBlockedError('Profile blocked by LinkedIn auth wall')).toBe(false);
      expect(isProviderPlanBlockedError('Rate limit exceeded')).toBe(false);

      const alertBody = formatAlertIssueBody(
        processApifySync(planBlockedPayloads[0], existing, { now: fixedNow, provider: 'apify' }),
        { runUrl: 'https://github.com/Gaspar1992/portfolio/actions/runs/53151907541' }
      );
      expect(alertBody).toContain('Source status: provider-plan-blocked');
      expect(alertBody).toContain('LINKEDIN_SYNC_PROVIDER');
      expect(alertBody).toContain('provider=linkedin-export');
    });
  });

  describe('unmapped schemas and missing core fields', () => {
    it('rejects payloads with unrecognized keys (unmapped schema)', () => {
      const existing = createExistingProfile();
      const unmappedPayload = [
        {
          profile_slug: 'grodriguez1992',
          display_name: 'Gaspar Rodríguez Valero',
          tagline: 'Staff Engineer',
          work_history: [{ role_title: 'Architect' }],
        },
      ];

      const result = processApifySync(unmappedPayload, existing, { now: fixedNow });
      expect(result.ok).toBe(false);
      expect(result.status).toBe('validation-failed');
      expect(result.profile).toBeNull();
      expect(result.errors.length).toBeGreaterThanOrEqual(3);
    });

    it('rejects payloads with a mismatched LinkedIn profile identity', () => {
      const existing = createExistingProfile();
      const wrongPerson = createValidApifyItem({
        publicIdentifier: 'someone-else-999',
        linkedinUrl: 'https://www.linkedin.com/in/someone-else-999/',
      });

      const result = processApifySync([wrongPerson], existing, { now: fixedNow });
      expect(result.ok).toBe(false);
      expect(result.errors.some((err) => err.includes('identity mismatch'))).toBe(true);
    });

    it('rejects payloads missing name, headline, or valid experience entries', () => {
      const existing = createExistingProfile();

      const missingHeadline = createValidApifyItem({ headline: '   ' });
      expect(validateApifyPayload([missingHeadline], existing).valid).toBe(false);

      const missingName = createValidApifyItem({ firstName: '', lastName: '', fullName: '' });
      expect(validateApifyPayload([missingName], existing).valid).toBe(false);

      const emptyExperience = createValidApifyItem({ experiences: [] });
      expect(validateApifyPayload([emptyExperience], existing).valid).toBe(false);

      const blankExperienceEntries = createValidApifyItem({ experiences: [{}] });
      expect(validateApifyPayload([blankExperienceEntries], existing).valid).toBe(false);
    });
  });

  describe('fallback-only detection', () => {
    it('tracks live vs. fallback counts and identifies fallback-only responses', () => {
      const existing = createExistingProfile();
      const mapped = mapApifyProfile({ unknownKey: 'value' }, existing, { now: fixedNow });

      expect(mapped.telemetry.liveCount).toBe(0);
      expect(mapped.telemetry.fallbackCount).toBe(TRACKED_FIELDS.length);
      expect(mapped.telemetry.fallbackFields).toEqual([...TRACKED_FIELDS]);

      const syncResult = processApifySync([{ unknownKey: 'value' }], existing, { now: fixedNow });
      expect(syncResult.ok).toBe(false);
      expect(syncResult.telemetry.liveCount).toBe(0);
    });
  });

  describe('freshness evaluation and reporting', () => {
    it('flags profiles exceeding the staleness threshold and respects lastVerifiedAt', () => {
      const existing = createExistingProfile();

      const staleResult = evaluateProfileFreshness(existing, {
        now: fixedNow,
        maxAgeDays: 45,
      });
      expect(staleResult.isStale).toBe(true);
      expect(staleResult.ageDays).toBe(281);

      const verifiedProfile = {
        ...existing,
        _meta: {
          ...existing._meta,
          lastVerifiedAt: '2026-12-20T00:00:00.000Z',
        },
      };
      const freshResult = evaluateProfileFreshness(verifiedProfile, {
        now: fixedNow,
        maxAgeDays: 45,
      });
      expect(freshResult.isStale).toBe(false);
      expect(freshResult.ageDays).toBe(3);

      const missingTimestamp = evaluateProfileFreshness({ _meta: {} }, { now: fixedNow });
      expect(missingTimestamp.isStale).toBe(true);
      expect(missingTimestamp.ageDays).toBeNull();
    });

    it('formats plain-text status summary, idempotent alert issue body, and redacts secrets', () => {
      const existing = createExistingProfile();
      const result = processApifySync([createValidApifyItem()], existing, {
        now: fixedNow,
        maxAgeDays: 45,
      });

      const summary = formatSyncSummary({
        ...result,
        pullRequestOpened: true,
        pullRequestNumber: 42,
        alertAction: 'none',
      });

      expect(summary).toContain('Source status: updated');
      expect(summary).toContain('Validated field counts:');
      expect(summary).toContain('Freshness age: 0 day(s)');
      expect(summary).toContain('Pull request opened: yes (#42)');

      const alertBody = formatAlertIssueBody(
        {
          ...result,
          ok: false,
          status: 'missing-credentials',
          errors: ['Missing APIFY_TOKEN secret.'],
        },
        { runUrl: 'https://github.com/Gaspar1992/portfolio/actions/runs/12345' }
      );
      expect(alertBody).toContain(ALERT_ISSUE_MARKER);
      expect(alertBody).toContain('Missing APIFY_TOKEN secret.');
      expect(alertBody).toContain('https://github.com/Gaspar1992/portfolio/actions/runs/12345');

      expect(sanitizeSecret('Error with token apify_secret_123!', 'apify_secret_123')).toBe(
        'Error with token [REDACTED]!'
      );
    });
  });
});
