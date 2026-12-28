import { describe, expect, it } from 'vitest';
import editorialProfileData from '../../../assets/data/profile.editorial.json';
import syncedProfileData from '../../../assets/data/profile.synced.json';
import type { LinkedInProfile } from '../services/profile.service';
import {
  buildCertificationKey,
  buildExperienceKey,
  buildProjectKey,
  mergeProfileData,
  type ProfileEditorialOverrides,
} from './profile-merge.mjs';
import { sanitizeSyncedProfile } from './profile-sanitizer.mjs';

const EMAIL_REGEX = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i;

describe('profile-merge and profile-sanitizer', () => {
  describe('composite keys', () => {
    it('builds normalized experience keys from company and YYYY-MM startDate', () => {
      expect(buildExperienceKey({ company: '  Knowmad   Mood ', startDate: '2022-07-01' })).toBe(
        'knowmad mood::2022-07'
      );
      expect(buildExperienceKey({ company: 'knowmad mood', startDate: '2022-07-15' })).toBe(
        'knowmad mood::2022-07'
      );
    });

    it('falls back to title when company is null', () => {
      expect(
        buildExperienceKey({ company: null, title: 'Freelance Architect', startDate: '2024-01-01' })
      ).toBe('freelance architect::2024-01');
    });

    it('builds normalized project keys from project name', () => {
      expect(buildProjectKey({ name: '  Tradams -  RetroGame ' })).toBe('tradams - retrogame');
    });

    it('builds normalized certification keys from certification name', () => {
      expect(buildCertificationKey({ name: '  Node:  De Cero a Experto ' })).toBe(
        'node: de cero a experto'
      );
    });
  });

  describe('mergeProfileData', () => {
    const baseSynced: LinkedInProfile = {
      _meta: {
        source: 'apify-linkedin',
        syncedAt: '2026-04-01T06:00:00.000Z',
        profileId: 'grodriguez1992',
      },
      firstName: 'Gaspar',
      lastName: 'Rodríguez Valero',
      fullName: 'Gaspar Rodríguez Valero',
      headline: 'Frontend Engineer',
      email: null,
      linkedInUrl: 'https://linkedin.com/in/grodriguez1992',
      vanityName: 'grodriguez1992',
      profilePictureUrl: null,
      location: { city: 'Alicante', country: 'Spain', countryCode: 'ES' },
      summary: 'LinkedIn auto summary',
      industry: 'Software',
      experience: [
        {
          id: 'exp-reordered-1',
          title: 'Senior Software Developer',
          company: 'Tasafy',
          companyLogoUrl: null,
          location: 'Alicante',
          employmentType: 'Full-time',
          startDate: '2021-11-01',
          endDate: '2022-07-01',
          isCurrent: false,
          description: 'Frontend role',
          skills: [],
        },
        {
          id: 'exp-reordered-2',
          title: 'Front End Architect',
          company: '  KNOWMAD MOOD ',
          companyLogoUrl: null,
          location: 'Remote',
          employmentType: 'Full-time',
          startDate: '2022-07-01',
          endDate: null,
          isCurrent: true,
          description: 'Architecture role',
          skills: ['Angular'],
        },
      ],
      education: [],
      skills: [
        { name: 'Angular', expert: false },
        { name: 'TypeScript', expert: false },
        { name: 'jQuery', expert: false },
      ],
      certifications: [],
      projects: [
        {
          id: 'proj-reordered-1',
          name: 'Vesper',
          description: 'University game',
          url: null,
          technologies: [],
          startDate: '2016-09-01',
          endDate: '2017-06-01',
        },
        {
          id: 'proj-reordered-2',
          name: 'Tradams - RetroGame',
          description: 'CPC game',
          url: 'https://example.com/tradams',
          technologies: [],
          startDate: '2017-01-01',
          endDate: '2018-01-01',
        },
      ],
      languages: [],
      contactInfo: {
        email: null,
        website: null,
        github: null,
        twitter: null,
      },
      interests: [],
      honors: [],
    };

    const editorial: ProfileEditorialOverrides = {
      profilePictureUrl: 'profile-photo-medium.webp',
      summary: 'Curated editorial summary',
      contactInfo: {
        website: null,
        github: 'https://github.com/Gaspar1992',
        twitter: null,
      },
      skills: {
        Angular: true,
        typescript: true,
        jQuery: false,
      },
      experienceEnrichments: [
        {
          match: { company: 'knowmad mood', startDate: '2022-07-01' },
          summary: 'Leading enterprise Angular architecture and AI workflows.',
          highlights: ['Designed modular Nx libraries.', 'Standardized AI engineering workflows.'],
          scope: 'Enterprise Angular platforms and Nx monorepos.',
          impact: 'Accelerated cross-team delivery consistency.',
          skills: ['Angular', 'TypeScript', 'Nx monorepo'],
        },
        {
          match: { company: 'Tasafy', startDate: '2021-11-01' },
          skills: ['Angular', 'TypeScript'],
        },
      ],
      projectEnrichments: [
        {
          match: { name: 'Tradams - RetroGame' },
          technologies: ['Assembly language', 'CPCTelera'],
          images: ['https://example.com/tradams-img'],
        },
        {
          match: { name: 'Vesper' },
          technologies: ['C++', 'OpenGL'],
          associatedWith: "Universitat d'Alacant",
          images: [],
        },
      ],
      projects: [
        {
          id: 'proj-004',
          name: 'Angular-helpers',
          description: 'Local curated project',
          technologies: ['Angular', 'TypeScript', 'Web Workers', 'Playwright'],
          startDate: '2026-03-22',
          endDate: null,
          url: 'https://github.com/Gaspar1992/angular-helpers',
          images: [],
        },
      ],
    };

    it('matches experience and project enrichments by composite key regardless of array order', () => {
      const merged = mergeProfileData(baseSynced, editorial);

      expect(merged.profilePictureUrl).toBe('profile-photo-medium.webp');
      expect(merged.summary).toBe('Curated editorial summary');
      expect(merged.contactInfo.github).toBe('https://github.com/Gaspar1992');
      expect(merged.email).toBeNull();
      expect(merged.contactInfo.email).toBeNull();

      // Reordered experience still receives correct skills and deduplicates case-insensitively
      expect(merged.experience[0].skills).toEqual(['Angular', 'TypeScript']);
      expect(merged.experience[0].summary).toBeUndefined();
      expect(merged.experience[0].highlights).toBeUndefined();
      expect(merged.experience[1].skills).toEqual(['Angular', 'TypeScript', 'Nx monorepo']);
      expect(merged.experience[1].summary).toBe(
        'Leading enterprise Angular architecture and AI workflows.'
      );
      expect(merged.experience[1].highlights).toEqual([
        'Designed modular Nx libraries.',
        'Standardized AI engineering workflows.',
      ]);
      expect(merged.experience[1].scope).toBe('Enterprise Angular platforms and Nx monorepos.');
      expect(merged.experience[1].impact).toBe('Accelerated cross-team delivery consistency.');

      // Skills expert flags applied case-insensitively
      expect(merged.skills).toEqual([
        { name: 'Angular', expert: true },
        { name: 'TypeScript', expert: true },
        { name: 'jQuery', expert: false },
      ]);

      // Reordered projects receive enrichments + local proj-004 is appended
      expect(merged.projects.length).toBe(3);
      expect(merged.projects[0].technologies).toEqual(['C++', 'OpenGL']);
      expect(merged.projects[0].associatedWith).toBe("Universitat d'Alacant");
      expect(merged.projects[1].technologies).toEqual(['Assembly language', 'CPCTelera']);
      expect(merged.projects[1].images).toEqual(['https://example.com/tradams-img']);
      expect(merged.projects[2].id).toBe('proj-004');
      expect(merged.projects[2].name).toBe('Angular-helpers');
    });

    it('does not duplicate a curated project if LinkedIn later syncs a project with the same name', () => {
      const syncedWithAngularHelpers: LinkedInProfile = {
        ...baseSynced,
        projects: [
          ...baseSynced.projects,
          {
            id: 'proj-linkedin-99',
            name: 'angular-helpers',
            description: 'Synced from LinkedIn',
            url: null,
            technologies: [],
            startDate: '2026-03-22',
            endDate: null,
          },
        ],
      };

      const merged = mergeProfileData(syncedWithAngularHelpers, editorial);
      const matches = merged.projects.filter((p) => p.name.toLowerCase() === 'angular-helpers');
      expect(matches.length).toBe(1);
      expect(matches[0].technologies).toEqual([
        'Angular',
        'TypeScript',
        'Web Workers',
        'Playwright',
      ]);
      expect(matches[0].url).toBe('https://github.com/Gaspar1992/angular-helpers');
    });

    it('falls back to synced summary when editorial summary is omitted', () => {
      const merged = mergeProfileData(baseSynced, { ...editorial, summary: null });
      expect(merged.summary).toBe('LinkedIn auto summary');
    });

    it('resolves email and contactInfo.email consistently when configured in editorial', () => {
      const fromContactInfo = mergeProfileData(baseSynced, {
        ...editorial,
        contactInfo: { ...editorial.contactInfo, email: 'contact@example.com' },
      });
      expect(fromContactInfo.email).toBe('contact@example.com');
      expect(fromContactInfo.contactInfo.email).toBe('contact@example.com');

      const fromTopLevel = mergeProfileData(baseSynced, {
        ...editorial,
        email: 'top@example.com',
        contactInfo: { ...editorial.contactInfo, email: null },
      });
      expect(fromTopLevel.email).toBe('top@example.com');
      expect(fromTopLevel.contactInfo.email).toBe('top@example.com');
    });

    it('normalizes and deduplicates raw experience skills during merge', () => {
      const syncedWithRawSkills: LinkedInProfile = {
        ...baseSynced,
        experience: [
          {
            ...baseSynced.experience[0],
            skills: ['IA', 'Cascading Style Sheets (CSS)', 'Front-end Engineering'],
          },
          {
            ...baseSynced.experience[1],
            skills: ['Angular', 'Front-End Development', 'Front-end Engineering'],
          },
        ],
      };

      const merged = mergeProfileData(syncedWithRawSkills, {
        experienceEnrichments: [
          {
            match: { company: 'knowmad mood', startDate: '2022-07-01' },
            skills: ['IA', 'Cascading Style Sheets (CSS)', 'CSS', 'Front-end Engineering'],
          },
        ],
      });

      expect(merged.experience[0].skills).toEqual(['AI', 'CSS', 'Front-End Development']);
      expect(merged.experience[1].skills).toEqual([
        'Angular',
        'Front-End Development',
        'AI',
        'CSS',
      ]);
    });

    it('normalizes and deduplicates top-level profile.skills with canonical editorial expert lookup', () => {
      const syncedWithAliasSkills: LinkedInProfile = {
        ...baseSynced,
        skills: [
          { name: 'IA', expert: false },
          { name: 'AI', expert: false },
          { name: 'Cascading Style Sheets (CSS)', expert: false },
          { name: 'Front-end Engineering', expert: false },
          { name: 'Front-End Development', expert: false },
          { name: '  Angular  ', expert: false },
          { name: 'angular', expert: true },
          { name: '   ', expert: true },
          { name: '' as string, expert: true },
          { name: null as unknown as string, expert: true },
        ],
      };

      const merged = mergeProfileData(syncedWithAliasSkills, {
        skills: {
          AI: true,
          CSS: true,
          'Front-End Development': true,
        },
      });

      expect(merged.skills).toEqual([
        { name: 'AI', expert: true },
        { name: 'CSS', expert: true },
        { name: 'Front-End Development', expert: true },
        { name: 'Angular', expert: true },
      ]);

      // Editorial false override takes precedence over duplicate synced expert: true flags
      const mergedWithFalseOverride = mergeProfileData(syncedWithAliasSkills, {
        skills: {
          Angular: false,
        },
      });
      expect(mergedWithFalseOverride.skills).toEqual([
        { name: 'AI', expert: false },
        { name: 'CSS', expert: false },
        { name: 'Front-End Development', expert: false },
        { name: 'Angular', expert: false },
      ]);
    });

    it('curates certifications with English titles, featured flags, and deterministic ordering', () => {
      const syncedWithCerts: LinkedInProfile = {
        ...baseSynced,
        certifications: [
          {
            id: 'cert-001',
            name: 'Curso Antiguo en Español',
            issuingOrganization: 'Udemy',
            issueDate: '2020-03-01',
            expirationDate: null,
            credentialUrl: null,
          },
          {
            id: 'cert-002',
            name: 'REDUX en Angular con NGRX',
            issuingOrganization: 'Udemy',
            issueDate: '2019-09-01',
            expirationDate: null,
            credentialUrl: null,
          },
          {
            id: 'cert-003',
            name: 'Angular Avanzado',
            issuingOrganization: 'Udemy',
            issueDate: '2019-07-01',
            expirationDate: null,
            credentialUrl: null,
          },
        ],
      };

      const merged = mergeProfileData(syncedWithCerts, {
        certificationEnrichments: [
          {
            match: { name: 'Angular Avanzado' },
            name: 'Advanced Angular Architecture',
            featured: true,
            order: 1,
          },
          {
            match: { name: 'REDUX en Angular con NGRX' },
            name: 'Redux in Angular with NgRx',
            featured: true,
            order: 2,
          },
          {
            match: { id: 'cert-001' },
            name: 'Legacy Course in English',
            featured: false,
            order: 5,
          },
        ],
      });

      expect(merged.certifications.map((c) => c.id)).toEqual(['cert-003', 'cert-002', 'cert-001']);
      expect(merged.certifications.map((c) => c.name)).toEqual([
        'Advanced Angular Architecture',
        'Redux in Angular with NgRx',
        'Legacy Course in English',
      ]);
      expect(merged.certifications.map((c) => c.featured)).toEqual([true, true, false]);
      expect(merged.certifications.map((c) => c.order)).toEqual([1, 2, 5]);
    });

    it('merges and deduplicates optional relatedSkills on synced and editorial projects', () => {
      const merged = mergeProfileData(baseSynced, {
        projectEnrichments: [
          {
            match: { name: 'Vesper' },
            relatedSkills: ['Architectural Design', 'architectural design'],
          },
        ],
        projects: [
          {
            id: 'proj-006',
            name: 'AI Systems & MCPs',
            description: 'AI workflows',
            technologies: ['AI Workflows', 'MCPs'],
            relatedSkills: ['AI', 'ai', 'Architectural Design'],
            startDate: '2025-01-01',
            endDate: null,
            url: null,
            images: [],
          },
        ],
      });

      const vesper = merged.projects.find((p) => p.name === 'Vesper');
      expect(vesper?.relatedSkills).toEqual(['Architectural Design']);

      const aiProj = merged.projects.find((p) => p.id === 'proj-006');
      expect(aiProj?.technologies).toEqual(['AI Workflows', 'MCPs']);
      expect(aiProj?.relatedSkills).toEqual(['AI', 'Architectural Design']);
    });

    it('does not mutate input objects', () => {
      const syncedSnapshot = structuredClone(baseSynced);
      const editorialSnapshot = structuredClone(editorial);

      mergeProfileData(baseSynced, editorial);

      expect(baseSynced).toEqual(syncedSnapshot);
      expect(editorial).toEqual(editorialSnapshot);
    });
  });

  describe('sanitizeSyncedProfile', () => {
    it('strips personal email and non-public contact fields from synced payloads', () => {
      const dirty = {
        firstName: 'Gaspar',
        email: 'personal@gmail.com',
        'Email Address': 'personal@gmail.com',
        phone: '+34 600 000 000',
        phoneNumbers: ['+34 600 000 000'],
        address: 'Private Street 123',
        birthDate: '1992-01-01',
        instantMessengers: ['skype:user'],
        contactInfo: {
          email: 'personal@gmail.com',
          'Email Address': 'personal@gmail.com',
          phone: '+34 600 000 000',
          website: 'mailto:personal@gmail.com',
          github: 'https://github.com/Gaspar1992',
          twitter: 'personal@gmail.com',
        },
      };

      const clean = sanitizeSyncedProfile(dirty);

      expect(clean.email).toBeNull();
      expect(clean.contactInfo).toEqual({
        email: null,
        website: null,
        github: 'https://github.com/Gaspar1992',
        twitter: null,
      });
      expect('Email Address' in clean).toBe(false);
      expect('phone' in clean).toBe(false);
      expect('phoneNumbers' in clean).toBe(false);
      expect('address' in clean).toBe(false);
      expect('birthDate' in clean).toBe(false);
      expect('instantMessengers' in clean).toBe(false);
      expect(EMAIL_REGEX.test(JSON.stringify(clean))).toBe(false);
    });

    it('strips non-HTTP(S) schemes from contactInfo and synced profile URL fields while preserving valid URLs and relative asset paths', () => {
      const dirty = {
        linkedInUrl: 'javascript:alert(1)',
        profilePictureUrl: 'profile-photo-medium.webp',
        experience: [
          { id: 'exp-1', companyLogoUrl: 'https://cdn.example.com/logo.png' },
          { id: 'exp-2', companyLogoUrl: 'data:image/svg+xml,<svg/>' },
        ],
        certifications: [
          { id: 'cert-1', credentialUrl: 'https://www.udemy.com/certificate/UC-123' },
          { id: 'cert-2', credentialUrl: 'file:///etc/passwd' },
        ],
        projects: [
          {
            id: 'proj-1',
            url: 'invalid-scheme:inert-marker',
            images: [
              'https://example.com/preview.png',
              'javascript:alert(1)',
              'data:text/plain,inert-marker',
              'file:///tmp/img.png',
            ],
          },
        ],
        contactInfo: {
          website: 'invalid-scheme:inert-marker',
          github: 'data:text/plain,inert-marker',
          twitter: 'https://twitter.com/example',
        },
      };

      const clean = sanitizeSyncedProfile(dirty);

      expect(clean.linkedInUrl).toBeNull();
      expect(clean.profilePictureUrl).toBe('profile-photo-medium.webp');
      expect(clean.experience[0].companyLogoUrl).toBe('https://cdn.example.com/logo.png');
      expect(clean.experience[1].companyLogoUrl).toBeNull();
      expect(clean.certifications[0].credentialUrl).toBe(
        'https://www.udemy.com/certificate/UC-123'
      );
      expect(clean.certifications[1].credentialUrl).toBeNull();
      expect(clean.projects[0].url).toBeNull();
      expect(clean.projects[0].images).toEqual(['https://example.com/preview.png']);
      expect(clean.contactInfo).toEqual({
        email: null,
        website: null,
        github: null,
        twitter: 'https://twitter.com/example',
      });

      const unsafePicture = sanitizeSyncedProfile({
        profilePictureUrl: '../secret-photo.webp',
      });
      expect(unsafePicture.profilePictureUrl).toBeNull();

      const jsPicture = sanitizeSyncedProfile({
        profilePictureUrl: 'javascript:alert(1)',
      });
      expect(jsPicture.profilePictureUrl).toBeNull();
    });
  });

  describe('committed profile data files privacy & completeness', () => {
    it('contains zero personal email addresses in profile.synced.json and profile.editorial.json', () => {
      const syncedJson = JSON.stringify(syncedProfileData);
      const editorialJson = JSON.stringify(editorialProfileData);

      expect(syncedProfileData.email).toBeNull();
      expect(syncedProfileData.contactInfo.email).toBeNull();
      expect(EMAIL_REGEX.test(syncedJson)).toBe(false);
      expect(EMAIL_REGEX.test(editorialJson)).toBe(false);
    });

    it('merges committed synced and editorial files with all curated data intact', () => {
      const merged = mergeProfileData(
        syncedProfileData as LinkedInProfile,
        editorialProfileData as ProfileEditorialOverrides
      );

      expect(merged.email).toBeNull();
      expect(merged.contactInfo.email).toBeNull();
      expect(merged.profilePictureUrl).toBe('profile-photo-medium.webp');
      expect(merged.contactInfo.github).toBe('https://github.com/Gaspar1992');
      expect(merged.summary).toContain('Front End Architect leading scalable Angular platforms');
      expect(merged.locationDisplay).toContain('CET');
      expect(merged.experience.length).toBe(6);
      for (const exp of merged.experience) {
        expect(exp.skills.length).toBeGreaterThan(0);
        expect(exp.skills).not.toContain('IA');
        expect(exp.skills).not.toContain('Cascading Style Sheets (CSS)');
        expect(exp.skills).not.toContain('Front-end Engineering');
        expect(exp.skills.filter((s) => s === 'Front-End Development').length).toBeLessThanOrEqual(
          1
        );
        expect(typeof exp.summary).toBe('string');
        expect(exp.summary?.length).toBeGreaterThan(0);
        expect(Array.isArray(exp.highlights)).toBe(true);
        expect(exp.highlights?.length).toBeGreaterThanOrEqual(2);
        expect(typeof exp.scope).toBe('string');
        expect(exp.scope?.length).toBeGreaterThan(0);
        expect(typeof exp.impact).toBe('string');
        expect(exp.impact?.length).toBeGreaterThan(0);
      }
      expect(merged.experience[0].skills).toContain('AI');
      expect(merged.experience[0].skills).toContain('CSS');
      expect(merged.experience[0].relatedProjectIds).toEqual(['proj-005', 'proj-006']);

      const mergedSkillNames = merged.skills.map((s) => s.name);
      expect(mergedSkillNames).not.toContain('Front-end Engineering');
      expect(mergedSkillNames.filter((name) => name === 'Front-End Development')).toHaveLength(1);
      expect(merged.skills.find((s) => s.name === 'Front-End Development')?.expert).toBe(true);
      expect(new Set(mergedSkillNames.map((name) => name.toLowerCase())).size).toBe(
        mergedSkillNames.length
      );

      const featuredCerts = merged.certifications.filter((c) => c.featured === true);
      expect(featuredCerts.length).toBe(4);
      expect(featuredCerts.map((c) => c.name)).toEqual([
        'Advanced Angular Architecture (MEAN Stack)',
        'Redux State Management in Angular with NgRx',
        'Angular: Building Applications from Zero to Expert',
        'Scrum, Lean & Kanban: Agile Project Management',
      ]);
      expect(
        merged.certifications.some((c) => /De cero a experto|Metodologías ágiles/i.test(c.name))
      ).toBe(false);
      expect(merged.projects.find((p) => p.id === 'proj-004')).toBeTruthy();
      expect(merged.projects.find((p) => p.name === 'Vesper')?.associatedWith).toBe(
        "Universitat d'Alacant"
      );
      expect(merged.projects.find((p) => p.name === 'Tradams - RetroGame')?.images?.length).toBe(1);
    });
  });
});
