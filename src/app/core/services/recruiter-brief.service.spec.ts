import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LinkedInProfile } from '../schemas/profile.schema';
import { RecruiterBriefService } from './recruiter-brief.service';

describe('RecruiterBriefService', () => {
  let service: RecruiterBriefService;

  const sampleProfile: LinkedInProfile = {
    _meta: { source: 'test', syncedAt: '2026-01-01', profileId: 'test' },
    firstName: 'Gaspar',
    lastName: 'Rodríguez Valero',
    fullName: 'Gaspar Rodríguez Valero',
    headline: 'Front End Architect · Angular & AI Systems',
    email: null,
    linkedInUrl: 'https://linkedin.com/in/grodriguez1992',
    vanityName: 'grodriguez1992',
    profilePictureUrl: null,
    location: { city: 'Alicante', country: 'Spain', countryCode: 'ES' },
    summary: 'Architect summary',
    industry: 'Software',
    featuredSkills: ['Angular', 'TypeScript'],
    experience: [],
    education: [],
    skills: [],
    certifications: [],
    projects: [],
    languages: [],
    contactInfo: {
      email: null,
      website: null,
      github: 'https://github.com/Gaspar1992',
      twitter: null,
    },
    interests: [],
    honors: [],
  };

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(RecruiterBriefService);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('copies the formatted recruiter brief to navigator.clipboard and returns true', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const result = await service.copyBrief(sampleProfile);
    expect(result).toBe(true);
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0][0]).toContain('Gaspar Rodríguez Valero');
    expect(writeText.mock.calls[0][0]).toContain('https://linkedin.com/in/grodriguez1992');
  });

  it('degrades safely and returns false when navigator.clipboard is unavailable', async () => {
    Object.defineProperty(navigator, 'clipboard', {
      value: undefined,
      configurable: true,
    });

    const result = await service.copyBrief(sampleProfile);
    expect(result).toBe(false);
  });

  it('degrades safely and returns false when clipboard.writeText rejects', async () => {
    const writeText = vi.fn().mockRejectedValue(new Error('Permission denied'));
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const result = await service.copyBrief(sampleProfile);
    expect(result).toBe(false);
  });

  it('includes active ContactInquiryContext when copying unified brief', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const result = await service.copyBrief(sampleProfile, 'en', {
      projectId: 'proj-004',
      projectSlug: 'angular-helpers',
      projectName: 'Angular-helpers',
      projectCategory: null,
      layerId: 'ah-layer-2',
      layerCode: 'L2',
      layerTitle: 'Worker Sandbox',
      adrId: 'ah-adr-02',
      adrCode: 'ADR-02',
      adrTitle: 'Web Worker ReDoS Sandbox',
      briefText: 'Timeout watchdog protects the main thread.',
    });

    expect(result).toBe(true);
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0][0]).toContain('Gaspar Rodríguez Valero');
    expect(writeText.mock.calls[0][0]).toContain('Angular-helpers');
    expect(writeText.mock.calls[0][0]).toContain('ADR-02');
  });
});
