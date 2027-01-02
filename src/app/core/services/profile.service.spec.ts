import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import editorialProfileData from '../../../assets/data/profile.editorial.json';
import rawProfileData from '../../../assets/data/profile.synced.json';
import type { Locale } from '../i18n/ui-copy';
import { linkedInProfileSchema, parseLinkedInProfile } from '../schemas/profile.schema';
import { mergeProfileData, type ProfileEditorialOverrides } from '../utils/profile-merge.mjs';
import { LOCALE_STORAGE_KEY, LocaleService } from './locale.service';
import {
  type LinkedInProfile,
  mergeProjectWithBlueprint,
  PROFILE_BLUEPRINTS_LOCALE_LOADER,
  PROFILE_LOCALE_LOADER,
  type ProfileProjectBlueprintsMap,
  ProfileService,
} from './profile.service';

describe('ProfileService', () => {
  let service: ProfileService;

  const mockProfile: LinkedInProfile = {
    _meta: {
      source: 'linkedin',
      syncedAt: '2024-01-15T10:00:00Z',
      profileId: 'test-id',
    },
    firstName: 'John',
    lastName: 'Doe',
    fullName: 'John Doe',
    headline: 'Senior Developer',
    email: 'john@example.com',
    linkedInUrl: 'https://linkedin.com/in/johndoe',
    vanityName: 'johndoe',
    profilePictureUrl: null,
    location: {
      city: 'Madrid',
      country: 'Spain',
      countryCode: 'ES',
    },
    summary: 'Developer',
    industry: 'Technology',
    experience: [
      {
        id: 'exp1',
        title: 'Senior Developer',
        company: 'Tech Corp',
        companyLogoUrl: null,
        location: 'Madrid',
        employmentType: 'Full-time',
        startDate: '2022-01-01',
        endDate: null,
        isCurrent: true,
        description: 'Leading development',
        skills: ['Angular', 'Node.js'],
      },
      {
        id: 'exp2',
        title: 'Developer',
        company: 'Startup',
        companyLogoUrl: null,
        location: 'Barcelona',
        employmentType: 'Full-time',
        startDate: '2020-01-01',
        endDate: '2021-12-31',
        isCurrent: false,
        description: 'Full stack development',
        skills: ['React', 'Python'],
      },
    ],
    education: [
      {
        id: 'edu1',
        school: 'MIT',
        degree: 'Master of Science',
        fieldOfStudy: 'Computer Science',
        startDate: '2018-09-01',
        endDate: '2020-06-30',
        grade: '3.9 GPA',
        activities: 'Research',
      },
    ],
    skills: [
      { name: 'Angular', expert: true },
      { name: 'TypeScript', expert: true },
    ],
    certifications: [],
    projects: [],
    languages: [],
    contactInfo: {
      email: 'john@example.com',
      website: null,
      github: null,
      twitter: null,
    },
    interests: [],
    honors: [],
  };

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(ProfileService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should initialize shell synchronously and keep full profile lazy until requested', () => {
    const shell = service.shell();
    expect(shell.fullName).toBe('Gaspar Rodríguez Valero');
    expect(shell.careerStartYear).toBe(2016);
    expect(shell.architectSince).toBe(2022);
    expect(shell.featuredProjectsCount).toBe(3);
    expect(shell.featuredProjects).toEqual([
      'Angular-helpers',
      'Angular & Nx Platform',
      'AI Systems & MCPs',
    ]);
    expect(shell.contactInfo.email).toBeNull();

    expect(service.profile()).toBeNull();
    expect(service.getLastSyncedAt()).toBeNull();
  });

  it('should switch shell synchronously when LocaleService switches to es without loading full profile', () => {
    const localeService = TestBed.inject(LocaleService);
    localeService.setLocale('es');
    TestBed.flushEffects();

    const esShell = service.shell();
    expect(esShell.headline).toContain('Arquitecto Front End');
    expect(esShell.location.country).toBe('España');
    expect(esShell.careerStartYear).toBe(2016);
    expect(esShell.architectSince).toBe(2022);
    expect(esShell.featuredProjectsCount).toBe(3);
    expect(esShell.featuredProjects).toEqual([
      'Angular-helpers',
      'Plataforma Angular y Nx',
      'Sistemas de IA y MCPs',
    ]);
    expect(service.profile()).toBeNull();

    localeService.setLocale('en');
    TestBed.flushEffects();
  });

  it('should format last synced date', async () => {
    service.profile.set(mockProfile);

    const syncedAt = service.getLastSyncedAt();
    expect(syncedAt).toContain('2024');
    expect(syncedAt).toContain('January'); // English (en-US) locale
  });

  it('should load profile from JSON on first call', async () => {
    const data = await service.loadProfile();
    expect(data).toBeDefined();
    expect(service.profile()).toEqual(data);
  });

  it('should return cached profile on subsequent calls', async () => {
    service.profile.set(mockProfile);
    const data = await service.loadProfile();
    expect(data).toEqual(mockProfile);
  });

  it('should compose synced and editorial data without personal email', async () => {
    const data = await service.ensureFullProfileLoaded();
    expect(data).not.toBeNull();
    expect(data.email).toBeNull();
    expect(data.contactInfo.email).toBeNull();
    expect(data.contactInfo.github).toBe('https://github.com/Gaspar1992');
    expect(data.profilePictureUrl).toBe('profile-photo-medium.webp');
    expect(data.experience[0].skills.length).toBeGreaterThan(0);
    expect(data.projects.some((p) => p.id === 'proj-angular-helpers')).toBe(true);
  });

  it('should expose slim core profile + lazy blueprints recombining identically to parseLinkedInProfile(mergeProfileData(synced, editorial))', async () => {
    const expected = parseLinkedInProfile(
      mergeProfileData(
        rawProfileData as unknown as LinkedInProfile,
        editorialProfileData as ProfileEditorialOverrides
      )
    );
    const core = await service.ensureFullProfileLoaded();
    expect(service.projectBlueprints()).toBeNull();
    for (const project of core.projects) {
      expect(project.narrative).toBeUndefined();
      expect(project.layers).toBeUndefined();
      expect(project.decisions).toBeUndefined();
      expect(project.artifacts).toBeUndefined();
    }

    const blueprints = await service.ensureProjectBlueprintsLoaded();
    const recombined: LinkedInProfile = {
      ...core,
      projects: core.projects.map((project) => mergeProjectWithBlueprint(project, blueprints)),
    };
    expect(recombined).toEqual(expected);
  });

  it('should validate the real src/assets/data/profile.synced.json against the shared Zod schema', async () => {
    const result = linkedInProfileSchema.safeParse(rawProfileData);
    expect(result.success).toBe(true);

    const loaded = await service.ensureFullProfileLoaded();
    expect(loaded).not.toBeNull();
    expect(loaded._meta.profileId).toBe('grodriguez1992');
    expect(loaded.skills.length).toBeGreaterThan(0);
    expect(loaded.skills.every((skill) => typeof skill.expert === 'boolean')).toBe(true);
    expect(loaded.projects.some((proj) => Array.isArray(proj.images))).toBe(true);
    expect(loaded.projects.some((proj) => Boolean(proj.associatedWith))).toBe(true);
  });

  it('should reject invalid profile payloads via parseLinkedInProfile', () => {
    const missingExpert = {
      ...structuredClone(mockProfile),
      skills: [{ name: 'Angular' }],
    };
    expect(() => parseLinkedInProfile(missingExpert)).toThrow(/skills\.0\.expert/);

    const nullStartDate = {
      ...structuredClone(mockProfile),
      experience: [
        {
          ...mockProfile.experience[0],
          startDate: null,
        },
      ],
    };
    expect(() => parseLinkedInProfile(nullStartDate)).not.toThrow();

    const invalidStartDate = {
      ...structuredClone(mockProfile),
      experience: [
        {
          ...mockProfile.experience[0],
          startDate: 'not-a-date',
        },
      ],
    };
    expect(() => parseLinkedInProfile(invalidStartDate)).toThrow(/experience\.0\.startDate/);

    const unmodeledKey = {
      ...structuredClone(mockProfile),
      unexpectedField: 'should-fail',
    };
    expect(() => parseLinkedInProfile(unmodeledKey)).toThrow(/unexpectedField|Unrecognized key/i);

    const validExperienceNarrative = {
      ...structuredClone(mockProfile),
      experience: [
        {
          ...mockProfile.experience[0],
          summary: 'Curated executive summary.',
          highlights: ['Highlight one', 'Highlight two'],
          scope: 'Enterprise Angular platforms.',
          impact: 'Improved cross-team consistency.',
        },
      ],
    };
    expect(() => parseLinkedInProfile(validExperienceNarrative)).not.toThrow();

    const emptyHighlightEntry = {
      ...structuredClone(mockProfile),
      experience: [
        {
          ...mockProfile.experience[0],
          highlights: [''],
        },
      ],
    };
    expect(() => parseLinkedInProfile(emptyHighlightEntry)).toThrow(/experience\.0\.highlights/);
  });

  it('should enforce HTTP(S) allowlist on external URLs and safe relative paths on asset fields', () => {
    const validWithUrlsAndAssets = {
      ...structuredClone(mockProfile),
      linkedInUrl: 'https://linkedin.com/in/johndoe',
      profilePictureUrl: 'profile-photo-medium.webp',
      experience: [
        {
          ...mockProfile.experience[0],
          companyLogoUrl: 'https://cdn.example.com/company.png',
        },
      ],
      certifications: [
        {
          id: 'cert-1',
          name: 'Angular Cert',
          issuingOrganization: 'Udemy',
          issueDate: '2020-03-01',
          expirationDate: null,
          credentialUrl: 'https://www.udemy.com/certificate/UC-123',
        },
      ],
      projects: [
        {
          id: 'proj-1',
          name: 'Portfolio',
          description: 'Site',
          url: 'http://example.com/project',
          technologies: ['Angular'],
          startDate: '2025-01-01',
          endDate: null,
          images: ['https://example.com/shot.png'],
          preview: {
            src: 'images/projects/angular-helpers-architecture.svg',
            srcNoir: 'images/projects/angular-helpers-architecture-noir.svg',
            alt: 'Architecture diagram',
            width: 480,
            height: 540,
          },
        },
      ],
      contactInfo: {
        email: null,
        website: 'https://example.com',
        github: 'https://github.com/johndoe',
        twitter: 'https://twitter.com/johndoe',
      },
    };
    expect(() => parseLinkedInProfile(validWithUrlsAndAssets)).not.toThrow();

    const unsafeSchemes = [
      'javascript:alert(1)',
      'data:text/plain,inert-marker',
      'file:///etc/passwd',
      'invalid-scheme:inert-marker',
    ];

    for (const badUrl of unsafeSchemes) {
      expect(() =>
        parseLinkedInProfile({ ...structuredClone(validWithUrlsAndAssets), linkedInUrl: badUrl })
      ).toThrow(/linkedInUrl/);

      const badContact = structuredClone(validWithUrlsAndAssets);
      badContact.contactInfo.website = badUrl;
      expect(() => parseLinkedInProfile(badContact)).toThrow(/contactInfo\.website/);

      const badProjectImage = structuredClone(validWithUrlsAndAssets);
      badProjectImage.projects[0].images = [badUrl];
      expect(() => parseLinkedInProfile(badProjectImage)).toThrow(/projects\.0\.images/);

      const badPreviewSrc = structuredClone(validWithUrlsAndAssets);
      badPreviewSrc.projects[0].preview.src = badUrl;
      expect(() => parseLinkedInProfile(badPreviewSrc)).toThrow(/projects\.0\.preview\.src/);
    }

    const traversalPicture = structuredClone(validWithUrlsAndAssets);
    traversalPicture.profilePictureUrl = '../escape.webp';
    expect(() => parseLinkedInProfile(traversalPicture)).toThrow(/profilePictureUrl/);

    const traversalPreviewNoir = structuredClone(validWithUrlsAndAssets);
    traversalPreviewNoir.projects[0].preview.srcNoir = '/leading-slash.svg';
    expect(() => parseLinkedInProfile(traversalPreviewNoir)).toThrow(
      /projects\.0\.preview\.srcNoir/
    );
  });

  afterEach(() => {
    if (typeof globalThis.localStorage?.removeItem === 'function') {
      localStorage.removeItem(LOCALE_STORAGE_KEY);
    }
  });

  it('should lazy-load Spanish editorial overrides when LocaleService switches to es and format dates in es-ES', async () => {
    const localeService = TestBed.inject(LocaleService);
    localeService.setLocale('es');
    TestBed.flushEffects();

    const spanishProfile = await service.loadProfile();
    expect(spanishProfile.headline).toContain('Arquitecto Front End');
    expect(spanishProfile.email).toBeNull();
    expect(spanishProfile.contactInfo.email).toBeNull();
    expect(spanishProfile.location.country).toBe('España');

    service.profile.set(mockProfile);
    const syncedAtEs = service.getLastSyncedAt();
    expect(syncedAtEs).toContain('2024');
    expect(syncedAtEs?.toLowerCase()).toContain('enero');

    localeService.setLocale('en');
    TestBed.flushEffects();
  });

  describe('resilience: loading, error, retryLoad, and localeSwitchError', () => {
    const enProfile: LinkedInProfile = {
      ...mockProfile,
      headline: 'Front End Architect',
      location: { city: 'Madrid', country: 'Spain', countryCode: 'ES' },
    };
    const esProfile: LinkedInProfile = {
      ...mockProfile,
      headline: 'Arquitecto Front End',
      location: { city: 'Madrid', country: 'España', countryCode: 'ES' },
    };

    function setupWithLoader(loader: (locale: Locale) => Promise<LinkedInProfile>) {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          {
            provide: PROFILE_LOCALE_LOADER,
            useValue: loader,
          },
        ],
      });
      return {
        resilientService: TestBed.inject(ProfileService),
        localeService: TestBed.inject(LocaleService),
      };
    }

    it('should track loading state while chunk is pending and clear it on resolve', async () => {
      let resolveEn!: (value: LinkedInProfile) => void;
      const pendingPromise = new Promise<LinkedInProfile>((resolve) => {
        resolveEn = resolve;
      });
      const { resilientService } = setupWithLoader(() => pendingPromise);

      const loadPromise = resilientService.ensureFullProfileLoaded();
      expect(resilientService.isLoading()).toBe(true);
      expect(resilientService.error()).toBeNull();
      expect(resilientService.profile()).toBeNull();

      resolveEn(enProfile);
      await loadPromise;

      expect(resilientService.isLoading()).toBe(false);
      expect(resilientService.error()).toBeNull();
      expect(resilientService.profile()).toEqual(enProfile);
      expect(resilientService.loadedLocale()).toBe('en');
    });

    it('should record error on initial load failure and recover via retryLoad()', async () => {
      let shouldFail = true;
      const loader = vi.fn((locale: Locale) => {
        if (shouldFail) {
          return Promise.reject(new Error(`Network aborted for ${locale}`));
        }
        return Promise.resolve(enProfile);
      });
      const { resilientService } = setupWithLoader(loader);

      // requestFullProfile() must not produce an unhandled rejection
      resilientService.requestFullProfile();
      await vi.waitFor(() => {
        expect(resilientService.error()).toBeInstanceOf(Error);
      });

      expect(resilientService.profile()).toBeNull();
      expect(resilientService.isLoading()).toBe(false);
      expect(resilientService.localeSwitchError()).toBeNull();
      expect(resilientService.error()?.message).toContain('Network aborted');

      // Retry succeeds
      shouldFail = false;
      const recovered = await resilientService.retryLoad();
      expect(recovered).toEqual(enProfile);
      expect(resilientService.profile()).toEqual(enProfile);
      expect(resilientService.error()).toBeNull();
      expect(resilientService.localeSwitchError()).toBeNull();
      expect(loader).toHaveBeenCalledTimes(2);
    });

    it('should keep English profile readable and expose localeSwitchError when Spanish chunk fails, then recover on retryLoad()', async () => {
      let failSpanish = true;
      const loader = vi.fn((locale: Locale) => {
        if (locale === 'en') {
          return Promise.resolve(enProfile);
        }
        if (failSpanish) {
          return Promise.reject(new Error('Failed to fetch es chunk'));
        }
        return Promise.resolve(esProfile);
      });
      const { resilientService, localeService } = setupWithLoader(loader);

      // Load English first
      await resilientService.ensureFullProfileLoaded();
      expect(resilientService.profile()?.headline).toBe('Front End Architect');
      expect(resilientService.loadedLocale()).toBe('en');

      // Switch to Spanish while Spanish chunk fails
      localeService.setLocale('es');
      TestBed.flushEffects();
      await vi.waitFor(() => {
        expect(resilientService.localeSwitchError()).toBeInstanceOf(Error);
      });

      // English content stays visible while error & localeSwitchError are active for 'es'
      expect(resilientService.profile()?.headline).toBe('Front End Architect');
      expect(resilientService.error()?.message).toContain('Failed to fetch es chunk');
      expect(resilientService.localeSwitchError()?.message).toContain('Failed to fetch es chunk');

      // Switching back to English clears active error immediately (tracked per locale)
      localeService.setLocale('en');
      TestBed.flushEffects();
      expect(resilientService.error()).toBeNull();
      expect(resilientService.localeSwitchError()).toBeNull();

      // Switch to Spanish again, then allow retryLoad() to succeed
      localeService.setLocale('es');
      TestBed.flushEffects();
      await vi.waitFor(() => {
        expect(resilientService.localeSwitchError()).toBeInstanceOf(Error);
      });

      failSpanish = false;
      const recoveredEs = await resilientService.retryLoad();
      expect(recoveredEs?.headline).toBe('Arquitecto Front End');
      expect(resilientService.profile()?.headline).toBe('Arquitecto Front End');
      expect(resilientService.loadedLocale()).toBe('es');
      expect(resilientService.error()).toBeNull();
      expect(resilientService.localeSwitchError()).toBeNull();

      localeService.setLocale('en');
      TestBed.flushEffects();
    });

    it('should load and cache locale-scoped profiles via loadProfileForLocale without mutating LocaleService or active profile', async () => {
      const loader = vi.fn((locale: Locale) =>
        Promise.resolve(locale === 'es' ? esProfile : enProfile)
      );
      const { resilientService, localeService } = setupWithLoader(loader);

      expect(localeService.locale()).toBe('en');
      expect(resilientService.getShellForLocale('es').headline).toContain('Arquitecto Front End');
      expect(resilientService.getCachedProfileForLocale('es')).toBeNull();

      const loadedEs = await resilientService.loadProfileForLocale('es');
      expect(loadedEs).toEqual(esProfile);
      expect(resilientService.getCachedProfileForLocale('es')).toEqual(esProfile);
      expect(localeService.locale()).toBe('en');
      expect(resilientService.profile()).toBeNull();
      expect(resilientService.loadedLocale()).toBeNull();

      // Second call reuses cache without invoking loader again
      const cachedEs = await resilientService.loadProfileForLocale('es');
      expect(cachedEs).toEqual(esProfile);
      expect(loader).toHaveBeenCalledTimes(1);
    });

    it('should propagate errors from loadProfileForLocale without mutating global locale error state', async () => {
      const loader = vi.fn(() => Promise.reject(new Error('ES chunk offline')));
      const { resilientService, localeService } = setupWithLoader(loader);

      await expect(resilientService.loadProfileForLocale('es')).rejects.toThrow('ES chunk offline');
      expect(localeService.locale()).toBe('en');
      expect(resilientService.error()).toBeNull();
      expect(resilientService.localeSwitchError()).toBeNull();
    });
  });

  describe('lazy project blueprint chunk loading', () => {
    const enBlueprints: ProfileProjectBlueprintsMap = {
      'proj-1': {
        narrative: {
          challenge: 'Challenge EN',
          architecture: 'Architecture EN',
          impact: 'Impact EN',
        },
        layers: [
          {
            id: 'layer-1',
            order: 1,
            code: '01',
            title: 'Layer EN',
            subtitle: 'Subtitle EN',
            decisionId: 'adr-1',
          },
        ],
        decisions: [
          {
            id: 'adr-1',
            layerId: 'layer-1',
            code: 'ADR-01',
            title: 'Decision EN',
            context: 'Context EN',
            decision: 'Decision body EN',
            tradeoff: 'Tradeoff EN',
            alternatives: ['Alt EN'],
            evidence: 'Evidence EN',
          },
        ],
        artifacts: [],
      },
    };

    const esBlueprints: ProfileProjectBlueprintsMap = {
      'proj-1': {
        narrative: {
          challenge: 'Reto ES',
          architecture: 'Arquitectura ES',
          impact: 'Impacto ES',
        },
        layers: [
          {
            id: 'layer-1',
            order: 1,
            code: '01',
            title: 'Capa ES',
            subtitle: 'Subtítulo ES',
            decisionId: 'adr-1',
          },
        ],
        decisions: [
          {
            id: 'adr-1',
            layerId: 'layer-1',
            code: 'ADR-01',
            title: 'Decisión ES',
            context: 'Contexto ES',
            decision: 'Cuerpo ES',
            tradeoff: 'Compromiso ES',
            alternatives: ['Alt ES'],
            evidence: 'Evidencia ES',
          },
        ],
        artifacts: [],
      },
    };

    function setupWithBothLoaders(
      profileLoader: (locale: Locale) => Promise<LinkedInProfile>,
      blueprintsLoader: (locale: Locale) => Promise<ProfileProjectBlueprintsMap>
    ) {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          { provide: PROFILE_LOCALE_LOADER, useValue: profileLoader },
          { provide: PROFILE_BLUEPRINTS_LOCALE_LOADER, useValue: blueprintsLoader },
        ],
      });
      return {
        svc: TestBed.inject(ProfileService),
        localeService: TestBed.inject(LocaleService),
      };
    }

    it('should not invoke blueprint loader when ensureFullProfileLoaded() or locale switch runs without blueprint request', async () => {
      const profileLoader = vi.fn((_locale: Locale) => Promise.resolve(mockProfile));
      const blueprintsLoader = vi.fn((locale: Locale) =>
        Promise.resolve(locale === 'es' ? esBlueprints : enBlueprints)
      );
      const { svc, localeService } = setupWithBothLoaders(profileLoader, blueprintsLoader);

      await svc.ensureFullProfileLoaded();
      expect(profileLoader).toHaveBeenCalledTimes(1);
      expect(blueprintsLoader).not.toHaveBeenCalled();
      expect(svc.projectBlueprints()).toBeNull();

      localeService.setLocale('es');
      TestBed.flushEffects();
      await vi.waitFor(() => {
        expect(profileLoader).toHaveBeenCalledTimes(2);
      });
      expect(blueprintsLoader).not.toHaveBeenCalled();

      localeService.setLocale('en');
      TestBed.flushEffects();
    });

    it('should load, deduplicate in-flight promises, cache, and synchronize blueprints on locale switch', async () => {
      let resolveEn!: (value: ProfileProjectBlueprintsMap) => void;
      const enPromise = new Promise<ProfileProjectBlueprintsMap>((resolve) => {
        resolveEn = resolve;
      });
      const blueprintsLoader = vi.fn((locale: Locale) =>
        locale === 'en' ? enPromise : Promise.resolve(esBlueprints)
      );
      const { svc, localeService } = setupWithBothLoaders(
        () => Promise.resolve(mockProfile),
        blueprintsLoader
      );

      const first = svc.ensureProjectBlueprintsLoaded();
      const second = svc.ensureProjectBlueprintsLoaded();
      expect(svc.isLoadingBlueprints()).toBe(true);
      expect(blueprintsLoader).toHaveBeenCalledTimes(1);

      resolveEn(enBlueprints);
      const [r1, r2] = await Promise.all([first, second]);
      expect(r1).toEqual(enBlueprints);
      expect(r2).toEqual(enBlueprints);
      expect(svc.isLoadingBlueprints()).toBe(false);
      expect(svc.loadedBlueprintsLocale()).toBe('en');
      expect(svc.projectBlueprints()).toEqual(enBlueprints);

      // Cached hit does not invoke loader again
      await svc.ensureProjectBlueprintsLoaded();
      expect(blueprintsLoader).toHaveBeenCalledTimes(1);

      // Switching locale synchronizes blueprints automatically once requested
      localeService.setLocale('es');
      TestBed.flushEffects();
      await vi.waitFor(() => {
        expect(svc.loadedBlueprintsLocale()).toBe('es');
      });
      expect(svc.projectBlueprints()).toEqual(esBlueprints);
      expect(blueprintsLoader).toHaveBeenCalledTimes(2);

      // Switching back to English reuses cached EN blueprints
      localeService.setLocale('en');
      TestBed.flushEffects();
      await vi.waitFor(() => {
        expect(svc.loadedBlueprintsLocale()).toBe('en');
      });
      expect(blueprintsLoader).toHaveBeenCalledTimes(2);
    });

    it('should record blueprint chunk error, expose blueprintsLocaleSwitchError, and recover via retryBlueprintsLoad()', async () => {
      let failEn = true;
      let failEs = true;
      const blueprintsLoader = vi.fn((locale: Locale) => {
        if (locale === 'en') {
          return failEn
            ? Promise.reject(new Error('EN blueprints chunk failed'))
            : Promise.resolve(enBlueprints);
        }
        return failEs
          ? Promise.reject(new Error('ES blueprints chunk failed'))
          : Promise.resolve(esBlueprints);
      });
      const { svc, localeService } = setupWithBothLoaders(
        () => Promise.resolve(mockProfile),
        blueprintsLoader
      );

      svc.requestProjectBlueprints();
      await vi.waitFor(() => {
        expect(svc.blueprintsError()).toBeInstanceOf(Error);
      });
      expect(svc.projectBlueprints()).toBeNull();
      expect(svc.blueprintsLocaleSwitchError()).toBeNull();

      failEn = false;
      const recoveredEn = await svc.retryBlueprintsLoad();
      expect(recoveredEn).toEqual(enBlueprints);
      expect(svc.blueprintsError()).toBeNull();
      expect(svc.loadedBlueprintsLocale()).toBe('en');

      localeService.setLocale('es');
      TestBed.flushEffects();
      await vi.waitFor(() => {
        expect(svc.blueprintsLocaleSwitchError()).toBeInstanceOf(Error);
      });
      expect(svc.projectBlueprints()).toEqual(enBlueprints);

      failEs = false;
      const recoveredEs = await svc.retryBlueprintsLoad();
      expect(recoveredEs).toEqual(esBlueprints);
      expect(svc.loadedBlueprintsLocale()).toBe('es');
      expect(svc.blueprintsError()).toBeNull();
      expect(svc.blueprintsLocaleSwitchError()).toBeNull();

      localeService.setLocale('en');
      TestBed.flushEffects();
    });
  });
});
