import { describe, expect, it } from 'vitest';
import editorialEsProfileData from '../../../assets/data/profile.editorial.es.json';
import editorialProfileData from '../../../assets/data/profile.editorial.json';
import syncedProfileData from '../../../assets/data/profile.synced.json';
import type { LinkedInProfile } from '../services/profile.service';
import {
  buildCertificationKey,
  buildEducationKey,
  buildExperienceKey,
  buildLanguageKey,
  buildProjectKey,
  findOrphanedEditorialKeys,
  findProjectIntegrityIssues,
  formatOrphanedEditorialKeys,
  formatProjectIntegrityIssues,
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

    it('builds normalized education keys from school and YYYY-MM startDate', () => {
      expect(
        buildEducationKey({ school: "  Universitat  d'Alacant ", startDate: '2018-09-01' })
      ).toBe("universitat d'alacant::2018-09");
      expect(buildEducationKey({ school: "Universitat d'Alacant", startDate: '2018-09' })).toBe(
        "universitat d'alacant::2018-09"
      );
      expect(buildEducationKey({ school: "Universitat d'Alacant", startDate: null })).toBe('');
    });

    it('builds normalized language keys from language name', () => {
      expect(buildLanguageKey({ language: '  Spanish ' })).toBe('spanish');
      expect(buildLanguageKey({ language: null })).toBe('');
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

    it('normalizes missing featured flags to false for unenriched synced projects and editorial projects without featured', () => {
      const syncedWithUnenriched: LinkedInProfile = {
        ...baseSynced,
        projects: [
          ...baseSynced.projects,
          {
            id: 'proj-synced-unenriched',
            name: 'Fresh LinkedIn Synced Project',
            description: 'Synced directly from LinkedIn without editorial overlay',
            url: null,
            technologies: ['TypeScript'],
            startDate: '2026-04-01',
            endDate: null,
          },
          {
            id: 'proj-synced-featured-true',
            name: 'Synced Project Explicitly Featured',
            description: 'Already featured in synced payload',
            url: null,
            technologies: ['Angular'],
            startDate: '2026-03-01',
            endDate: null,
            featured: true,
          },
        ],
      };

      const merged = mergeProfileData(syncedWithUnenriched, {
        ...editorial,
        projectEnrichments: [
          ...(editorial.projectEnrichments ?? []),
          {
            match: { name: 'Synced Project Explicitly Featured' },
            featured: false,
          },
        ],
        projects: [
          ...(editorial.projects ?? []),
          {
            id: 'proj-editorial-featured',
            name: 'Featured Editorial Project',
            description: 'Explicitly featured editorial project',
            technologies: ['Angular'],
            startDate: '2026-05-01',
            endDate: null,
            url: null,
            featured: true,
          },
        ],
      });

      const unenriched = merged.projects.find((p) => p.id === 'proj-synced-unenriched');
      const enrichedWithoutFlag = merged.projects.find((p) => p.name === 'Vesper');
      const editorialWithoutFlag = merged.projects.find((p) => p.id === 'proj-004');
      const overriddenToFalse = merged.projects.find((p) => p.id === 'proj-synced-featured-true');
      const editorialFeatured = merged.projects.find((p) => p.id === 'proj-editorial-featured');

      expect(unenriched?.featured).toBe(false);
      expect(enrichedWithoutFlag?.featured).toBe(false);
      expect(editorialWithoutFlag?.featured).toBe(false);
      expect(overriddenToFalse?.featured).toBe(false);
      expect(editorialFeatured?.featured).toBe(true);
      for (const project of merged.projects) {
        expect(typeof project.featured).toBe('boolean');
      }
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

    it('matches educationEnrichments by school and startDate when new items are prepended or IDs change, while preserving id fallback', () => {
      const syncedWithPrependedEducation: LinkedInProfile = {
        ...baseSynced,
        education: [
          {
            id: 'edu-001',
            school: 'MIT Professional Education',
            degree: 'Executive Certificate',
            fieldOfStudy: 'AI Systems',
            startDate: '2026-01-01',
            endDate: null,
            grade: null,
            activities: null,
          },
          {
            id: 'edu-002',
            school: "Universitat d'Alacant",
            degree: "Master's degree",
            fieldOfStudy: 'Application Development and Web Services',
            startDate: '2018-09-01',
            endDate: '2020-09-01',
            grade: null,
            activities: 'Product Management',
          },
          {
            id: 'edu-legacy-id',
            school: 'Legacy School',
            degree: 'Diploma',
            fieldOfStudy: 'Software',
            startDate: null,
            endDate: null,
            grade: null,
            activities: null,
          },
        ],
      };

      const merged = mergeProfileData(syncedWithPrependedEducation, {
        educationEnrichments: [
          {
            match: { school: "Universitat d'Alacant", startDate: '2018-09-01' },
            degree: 'Máster Universitario',
            fieldOfStudy: 'Desarrollo de Aplicaciones y Servicios Web',
          },
          {
            match: { id: 'edu-legacy-id' },
            degree: 'Diploma Localizado',
          },
        ],
      });

      expect(merged.education[0].degree).toBe('Executive Certificate');
      expect(merged.education[1].degree).toBe('Máster Universitario');
      expect(merged.education[1].fieldOfStudy).toBe('Desarrollo de Aplicaciones y Servicios Web');
      expect(merged.education[2].degree).toBe('Diploma Localizado');
    });

    it('merges languageEnrichments non-destructively so new synced languages pass through while preserving legacy overrides.languages fallback', () => {
      const syncedWithFourLanguages: LinkedInProfile = {
        ...baseSynced,
        languages: [
          { language: 'Spanish', proficiency: 'Native or bilingual proficiency' },
          { language: 'Catalan', proficiency: 'Limited working proficiency' },
          { language: 'English', proficiency: 'Limited working proficiency' },
          { language: 'French', proficiency: 'Elementary proficiency' },
        ],
      };

      const mergedEn = mergeProfileData(
        syncedWithFourLanguages,
        editorialProfileData as ProfileEditorialOverrides
      );
      expect(mergedEn.languages).toHaveLength(4);
      expect(mergedEn.languages[3]).toEqual({
        language: 'French',
        proficiency: 'Elementary proficiency',
      });

      const mergedEs = mergeProfileData(
        syncedWithFourLanguages,
        editorialEsProfileData as ProfileEditorialOverrides
      );
      expect(mergedEs.languages).toEqual([
        { language: 'Español', proficiency: 'Competencia bilingüe o nativa' },
        { language: 'Catalán', proficiency: 'Competencia básica profesional' },
        { language: 'Inglés', proficiency: 'Competencia básica profesional' },
        { language: 'French', proficiency: 'Elementary proficiency' },
      ]);

      const mergedLegacy = mergeProfileData(syncedWithFourLanguages, {
        languages: [{ language: 'Legacy Only', proficiency: 'Native' }],
      });
      expect(mergedLegacy.languages).toEqual([{ language: 'Legacy Only', proficiency: 'Native' }]);
    });

    it('detects and formats orphaned educationEnrichments, certificationEnrichments, and languageEnrichments', () => {
      const orphans = findOrphanedEditorialKeys(syncedProfileData as LinkedInProfile, {
        educationEnrichments: [
          { match: { school: 'Unknown University', startDate: '2018-09-01' }, degree: 'Test' },
        ],
        certificationEnrichments: [{ match: { name: 'Unknown Cert' }, featured: true }],
        languageEnrichments: [{ match: { language: 'Japanese' }, language: 'Japonés' }],
      });

      expect(orphans.hasOrphans).toBe(true);
      expect(orphans.totalCount).toBe(3);
      expect(orphans.educationEnrichments).toEqual(['unknown university::2018-09']);
      expect(orphans.certificationEnrichments).toEqual(['Unknown Cert']);
      expect(orphans.languageEnrichments).toEqual(['Japanese']);

      const formatted = formatOrphanedEditorialKeys(orphans);
      expect(formatted).toContain(
        'educationEnrichments: unmatched key "unknown university::2018-09"'
      );
      expect(formatted).toContain('certificationEnrichments: unmatched key "Unknown Cert"');
      expect(formatted).toContain('languageEnrichments: unmatched key "Japanese"');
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
    it('contains zero personal email addresses in profile.synced.json, profile.editorial.json, and profile.editorial.es.json', () => {
      const syncedJson = JSON.stringify(syncedProfileData);
      const editorialJson = JSON.stringify(editorialProfileData);
      const editorialEsJson = JSON.stringify(editorialEsProfileData);

      expect(syncedProfileData.email).toBeNull();
      expect(syncedProfileData.contactInfo.email).toBeNull();
      expect(EMAIL_REGEX.test(syncedJson)).toBe(false);
      expect(EMAIL_REGEX.test(editorialJson)).toBe(false);
      expect(EMAIL_REGEX.test(editorialEsJson)).toBe(false);
    });

    it('merges committed synced and Spanish editorial files with natural-key education, languages, and zero orphans', () => {
      const orphans = findOrphanedEditorialKeys(
        syncedProfileData as LinkedInProfile,
        editorialEsProfileData as ProfileEditorialOverrides
      );
      expect(orphans.hasOrphans).toBe(false);
      expect(orphans.totalCount).toBe(0);

      const mergedEs = mergeProfileData(
        syncedProfileData as LinkedInProfile,
        editorialEsProfileData as ProfileEditorialOverrides
      );

      expect(mergedEs.email).toBeNull();
      expect(mergedEs.contactInfo.email).toBeNull();
      expect(mergedEs.aboutManifesto?.pillars).toHaveLength(3);
      expect(mergedEs.aboutManifesto?.pillars[2].targetSection).toBe('projects');
      expect(mergedEs.aboutManifesto?.pillars[2].targetSubPath).toBe('ai-systems-mcps');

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
      expect(mergedEs.languages.length).toBeGreaterThanOrEqual(
        editorialEsProfileData.languageEnrichments.length
      );
      expect(mergedEs.languages).toEqual(
        expect.arrayContaining([
          { language: 'Español', proficiency: 'Competencia bilingüe o nativa' },
          { language: 'Catalán', proficiency: 'Competencia básica profesional' },
          { language: 'Inglés', proficiency: 'Competencia básica profesional' },
        ])
      );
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
      expect(merged.summary).toContain('Architecture is how teams keep moving fast');
      expect(merged.summary?.split('\n\n').length).toBeGreaterThanOrEqual(2);
      expect(merged.aboutManifesto?.pillars).toHaveLength(3);
      expect(merged.aboutManifesto?.pillars[0].targetSection).toBe('projects');
      expect(merged.aboutManifesto?.pillars[0].targetSubPath).toBe('angular-nx-platform');
      expect(merged.aboutManifesto?.pillars[1].targetSection).toBe('projects');
      expect(merged.aboutManifesto?.pillars[1].targetSubPath).toBe('angular-helpers');
      expect(merged.aboutManifesto?.pillars[2].targetSection).toBe('projects');
      expect(merged.aboutManifesto?.pillars[2].targetSubPath).toBe('ai-systems-mcps');
      expect(merged.aboutManifesto?.collaboration.targetSection).toBe('contact');
      expect(merged.locationDisplay).toContain('CET');

      const curatedExperienceKeys = new Set(
        (editorialProfileData.experienceEnrichments ?? []).map((entry) =>
          buildExperienceKey(entry.match)
        )
      );
      expect(curatedExperienceKeys.size).toBeGreaterThan(0);
      expect(merged.experience.length).toBeGreaterThanOrEqual(curatedExperienceKeys.size);

      const matchedCuratedExperienceKeys = new Set<string>();
      for (const exp of merged.experience) {
        expect(exp.skills).not.toContain('IA');
        expect(exp.skills).not.toContain('Cascading Style Sheets (CSS)');
        expect(exp.skills).not.toContain('Front-end Engineering');
        expect(exp.skills.filter((s) => s === 'Front-End Development').length).toBeLessThanOrEqual(
          1
        );

        const expKey = buildExperienceKey(exp);
        if (curatedExperienceKeys.has(expKey)) {
          matchedCuratedExperienceKeys.add(expKey);
          expect(exp.skills.length).toBeGreaterThan(0);
          expect(typeof exp.summary).toBe('string');
          expect(exp.summary?.length).toBeGreaterThan(0);
          expect(Array.isArray(exp.highlights)).toBe(true);
          expect(exp.highlights?.length).toBeGreaterThanOrEqual(2);
          expect(typeof exp.scope).toBe('string');
          expect(exp.scope?.length).toBeGreaterThan(0);
          expect(typeof exp.impact).toBe('string');
          expect(exp.impact?.length).toBeGreaterThan(0);
        }
      }
      expect(matchedCuratedExperienceKeys.size).toBe(curatedExperienceKeys.size);

      const knowmadKey = buildExperienceKey({
        company: 'knowmad mood',
        startDate: '2022-07-01',
      });
      const knowmadRole = merged.experience.find((exp) => buildExperienceKey(exp) === knowmadKey);
      expect(knowmadRole).toBeDefined();
      expect(knowmadRole?.skills).toContain('AI');
      expect(knowmadRole?.skills).toContain('CSS');
      expect(knowmadRole?.relatedProjectIds).toEqual([
        'proj-angular-nx-platform',
        'proj-ai-systems-mcps',
      ]);
      const tasafyRole = merged.experience.find((exp) => exp.company === 'Tasafy');
      expect(tasafyRole?.relatedProjectIds).toEqual([
        'proj-angular-nx-platform',
        'proj-angular-helpers',
      ]);
      const accentureRole = merged.experience.find((exp) => exp.company === 'Accenture España');
      expect(accentureRole?.relatedProjectIds).toEqual(['proj-angular-nx-platform']);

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
      expect(merged.projects.find((p) => p.id === 'proj-angular-helpers')).toBeTruthy();
      expect(merged.projects.find((p) => p.name === 'Vesper')?.associatedWith).toBe(
        "Universitat d'Alacant"
      );
      expect(merged.projects.find((p) => p.name === 'Tradams - RetroGame')?.images?.length).toBe(1);

      const degreeKey = buildEducationKey({
        school: "Universitat d'Alacant",
        startDate: '2012-09-01',
      });
      const degreeEn = merged.education.find((edu) => buildEducationKey(edu) === degreeKey);
      expect(degreeEn?.activities).toBe(
        'C++ & OpenGL game programming, Z80 assembly systems, graphic design and software engineering'
      );
      expect(degreeEn?.relatedProjectIds).toEqual([
        'proj-tradams-retrogame',
        'proj-vesper',
        'proj-dangerous-dave',
      ]);

      const mergedEs = mergeProfileData(
        syncedProfileData as LinkedInProfile,
        editorialEsProfileData as ProfileEditorialOverrides
      );
      const degreeEs = mergedEs.education.find((edu) => buildEducationKey(edu) === degreeKey);
      expect(degreeEs?.activities).toBe(
        'Programación de videojuegos en C++ y OpenGL, sistemas en ensamblador Z80, diseño gráfico e ingeniería de software'
      );
      expect(degreeEs?.relatedProjectIds).toEqual([
        'proj-tradams-retrogame',
        'proj-vesper',
        'proj-dangerous-dave',
      ]);
    });

    it('keeps curated invariants intact when a routine LinkedIn sync adds a role, project, skill, education, and language', () => {
      const expandedSynced: LinkedInProfile = structuredClone(syncedProfileData as LinkedInProfile);
      expandedSynced.experience.unshift({
        id: 'exp-new-sync',
        title: 'Principal Frontend Advisor',
        company: 'New Sync Advisory',
        companyLogoUrl: null,
        location: 'Remote',
        employmentType: 'Contract',
        startDate: '2026-04-01',
        endDate: null,
        isCurrent: true,
        description: 'Advising on modular frontend architecture',
        skills: [],
      });
      expandedSynced.projects.push({
        id: 'proj-new-sync',
        name: 'Synced Telemetry Lab',
        description: 'Experimental telemetry dashboard synced from LinkedIn.',
        technologies: [],
        startDate: '2026-03-01',
        endDate: null,
        url: 'https://example.com/telemetry-lab',
      });
      expandedSynced.skills.push({ name: 'WebAssembly', expert: false });
      expandedSynced.education.unshift({
        id: 'edu-new-sync',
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

      for (const editorial of [
        editorialProfileData as ProfileEditorialOverrides,
        editorialEsProfileData as ProfileEditorialOverrides,
      ]) {
        const orphans = findOrphanedEditorialKeys(expandedSynced, editorial);
        expect(orphans.hasOrphans).toBe(false);
        expect(orphans.totalCount).toBe(0);

        const merged = mergeProfileData(expandedSynced, editorial);
        const curatedExperienceKeys = new Set(
          (editorial.experienceEnrichments ?? []).map((entry) => buildExperienceKey(entry.match))
        );
        expect(merged.experience.length).toBe(syncedProfileData.experience.length + 1);

        const newRole = merged.experience.find((exp) => exp.company === 'New Sync Advisory');
        expect(newRole).toBeDefined();
        expect(newRole?.skills).toEqual([]);
        expect(newRole?.summary).toBeUndefined();

        for (const exp of merged.experience) {
          if (curatedExperienceKeys.has(buildExperienceKey(exp))) {
            expect(exp.skills.length).toBeGreaterThan(0);
            expect(exp.summary?.length).toBeGreaterThan(0);
            expect(exp.highlights?.length).toBeGreaterThanOrEqual(2);
            expect(exp.scope?.length).toBeGreaterThan(0);
            expect(exp.impact?.length).toBeGreaterThan(0);
          }
        }

        expect(merged.projects.some((p) => p.name === 'Synced Telemetry Lab')).toBe(true);
        expect(merged.skills.some((s) => s.name === 'WebAssembly')).toBe(true);
        expect(merged.education.some((e) => e.school === 'Open Systems Institute')).toBe(true);
        expect(merged.languages.some((l) => l.language === 'French')).toBe(true);
      }
    });

    it('merges and deduplicates relatedProjectIds in educationEnrichments', () => {
      const syncedWithEdu: LinkedInProfile = {
        ...(syncedProfileData as LinkedInProfile),
        education: [
          {
            id: 'edu-002',
            school: "Universitat d'Alacant",
            degree: 'Degree',
            fieldOfStudy: 'Multimedia Engineering',
            startDate: '2012-09-01',
            endDate: '2018-06-01',
            grade: null,
            activities: null,
            relatedProjectIds: ['proj-001'],
          },
        ],
      };

      const merged = mergeProfileData(syncedWithEdu, {
        educationEnrichments: [
          {
            match: { school: "Universitat d'Alacant", startDate: '2012-09-01' },
            activities: 'C++ & OpenGL',
            relatedProjectIds: ['proj-001', 'proj-002', 'proj-003'],
          },
        ],
      });

      expect(merged.education[0].activities).toBe('C++ & OpenGL');
      expect(merged.education[0].relatedProjectIds).toEqual(['proj-001', 'proj-002', 'proj-003']);
    });

    it('detects duplicate merged project IDs and unresolved relatedProjectIds', () => {
      const merged = mergeProfileData(
        syncedProfileData as LinkedInProfile,
        editorialProfileData as ProfileEditorialOverrides
      );
      expect(findProjectIntegrityIssues(merged).hasIssues).toBe(false);

      const brokenProfile: LinkedInProfile = {
        ...merged,
        projects: [
          ...merged.projects,
          {
            ...merged.projects[0],
            id: 'proj-vesper',
            name: 'Colliding Project',
          },
        ],
        experience: [
          {
            ...merged.experience[0],
            relatedProjectIds: ['proj-angular-nx-platform', 'proj-missing-exp'],
          },
        ],
        education: [
          {
            ...merged.education[0],
            relatedProjectIds: ['proj-missing-edu'],
          },
        ],
        aboutManifesto: merged.aboutManifesto
          ? {
              ...merged.aboutManifesto,
              pillars: [
                {
                  ...merged.aboutManifesto.pillars[0],
                  targetSection: 'projects',
                  targetSubPath: 'missing-pillar-slug',
                },
              ],
            }
          : undefined,
        certifications: [
          {
            ...merged.certifications[0],
            relatedSkills: ['Angular', 'NonExistentCertSkill'],
          },
        ],
      };

      const issues = findProjectIntegrityIssues(brokenProfile);
      expect(issues.hasIssues).toBe(true);
      expect(issues.duplicateProjectIds).toEqual([
        { id: 'proj-vesper', names: ['Vesper', 'Colliding Project'] },
      ]);
      expect(issues.unresolvedRelatedProjectIds).toHaveLength(2);
      expect(issues.unresolvedManifestoSubPaths).toHaveLength(1);
      expect(issues.unresolvedCertificationSkills).toHaveLength(1);

      const formatted = formatProjectIntegrityIssues(issues);
      expect(formatted).toContain('duplicate project.id "proj-vesper"');
      expect(formatted).toContain('proj-missing-exp');
      expect(formatted).toContain('proj-missing-edu');
      expect(formatted).toContain('missing-pillar-slug');
      expect(formatted).toContain('NonExistentCertSkill');
    });
  });
});
