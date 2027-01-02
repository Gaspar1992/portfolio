import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LinkedInProfile, ProfileProjectBlueprintsMap } from '../schemas/profile.schema';
import { formatArchitectureBrief } from '../utils/architecture-brief';
import { ContactContextService } from './contact-context.service';
import { KeyboardNavigationService } from './keyboard-navigation.service';
import { LOCALE_STORAGE_KEY, LocaleService } from './locale.service';
import { ProfileService } from './profile.service';

const baseProfile = {
  _meta: {
    source: 'test',
    syncedAt: '2026-03-16T21:23:05.107Z',
    profileId: 'test',
  },
  firstName: 'Gaspar',
  lastName: 'Rodríguez Valero',
  fullName: 'Gaspar Rodríguez Valero',
  headline: 'Front End Architect',
  email: null,
  linkedInUrl: null,
  vanityName: null,
  profilePictureUrl: null,
  location: { city: 'Alicante', country: 'Spain', countryCode: 'ES' },
  summary: 'Summary',
  industry: 'Software',
  experience: [],
  education: [],
  skills: [],
  certifications: [],
  languages: [],
  contactInfo: { email: null, website: null, github: null, twitter: null },
  interests: [],
  honors: [],
};

const englishProfile: LinkedInProfile = {
  ...baseProfile,
  projects: [
    {
      id: 'proj-004',
      slug: 'angular-helpers',
      name: 'Angular-helpers',
      category: 'Open Source',
      description: 'Typed Angular utilities',
      url: 'https://github.com/Gaspar1992/angular-helpers',
      technologies: ['Angular'],
      startDate: '2026-03-22',
      endDate: null,
      defaultLayerId: 'ah-layer-1',
      layers: [
        {
          id: 'ah-layer-1',
          order: 1,
          code: 'L1',
          title: 'Worker Sandbox',
          subtitle: 'Isolated execution',
          decisionId: 'ah-adr-01',
        },
      ],
      decisions: [
        {
          id: 'ah-adr-01',
          layerId: 'ah-layer-1',
          code: 'ADR-01',
          title: 'Zero-dependency worker isolation',
          context: 'Prevent main-thread jank',
          decision: 'Run heavy helpers inside dedicated Web Workers.',
          tradeoff: 'Requires structured-clone payloads.',
          alternatives: ['Main thread'],
          evidence: 'Benchmarks',
        },
      ],
    },
  ],
};

const spanishProfile: LinkedInProfile = {
  ...baseProfile,
  projects: [
    {
      ...englishProfile.projects[0],
      name: 'Angular-helpers (ES)',
      category: 'Código abierto',
      description: 'Utilidades tipadas de Angular',
      layers: [
        {
          id: 'ah-layer-1',
          order: 1,
          code: 'L1',
          title: 'Sandbox de Workers',
          subtitle: 'Ejecución aislada',
          decisionId: 'ah-adr-01',
        },
      ],
      decisions: [
        {
          id: 'ah-adr-01',
          layerId: 'ah-layer-1',
          code: 'ADR-01',
          title: 'Aislamiento en workers sin dependencias',
          context: 'Evitar bloqueos del hilo principal',
          decision: 'Ejecutar tareas pesadas en Web Workers dedicados.',
          tradeoff: 'Requiere payloads clonables.',
          alternatives: ['Hilo principal'],
          evidence: 'Benchmarks',
        },
      ],
    },
  ],
};

describe('ContactContextService', () => {
  const profileSignal = signal<LinkedInProfile | null>(englishProfile);
  let service: ContactContextService;
  let localeService: LocaleService;

  beforeEach(() => {
    profileSignal.set(englishProfile);
    TestBed.configureTestingModule({
      providers: [
        {
          provide: ProfileService,
          useValue: {
            profile: profileSignal,
          },
        },
      ],
    });
    service = TestBed.inject(ContactContextService);
    localeService = TestBed.inject(LocaleService);
    localeService.locale.set('en');
  });

  afterEach(() => {
    if (typeof globalThis.localStorage?.removeItem === 'function') {
      localStorage.removeItem(LOCALE_STORAGE_KEY);
    }
    window.history.replaceState({}, '', window.location.pathname);
  });

  it('stores structured IDs and reactively resolves localized project, layer, ADR, and brief text', () => {
    service.setContext({
      projectId: 'proj-004',
      layerId: 'ah-layer-1',
      adrId: 'ah-adr-01',
    });

    expect(service.selection()).toEqual({
      projectId: 'proj-004',
      layerId: 'ah-layer-1',
      adrId: 'ah-adr-01',
    });

    const enCtx = service.context();
    expect(enCtx).not.toBeNull();
    expect(enCtx?.projectName).toBe('Angular-helpers');
    expect(enCtx?.adrCode).toBe('ADR-01');
    expect(enCtx?.adrTitle).toBe('Zero-dependency worker isolation');
    expect(enCtx?.briefText).toContain('Tradeoff: Requires structured-clone payloads.');
    expect(enCtx?.briefText).toBe(
      formatArchitectureBrief(
        englishProfile.projects[0],
        englishProfile.projects[0].layers?.[0] ?? null,
        englishProfile.projects[0].decisions?.[0] ?? null,
        'en'
      )
    );

    // Switch to Spanish locale and Spanish profile
    localeService.locale.set('es');
    profileSignal.set(spanishProfile);

    const esCtx = service.context();
    expect(esCtx).not.toBeNull();
    expect(esCtx?.projectName).toBe('Angular-helpers (ES)');
    expect(esCtx?.layerTitle).toBe('Sandbox de Workers');
    expect(esCtx?.adrTitle).toBe('Aislamiento en workers sin dependencias');
    expect(esCtx?.briefText).toContain('Compromiso: Requiere payloads clonables.');
    expect(esCtx?.briefText).toBe(
      formatArchitectureBrief(
        spanishProfile.projects[0],
        spanishProfile.projects[0].layers?.[0] ?? null,
        spanishProfile.projects[0].decisions?.[0] ?? null,
        'es'
      )
    );
  });

  it('falls back safely to null when projectId is not found or cleared', () => {
    service.setContext({ projectId: 'missing-project-id' });
    expect(service.context()).toBeNull();

    service.setContext({ projectId: 'proj-004' });
    expect(service.context()?.projectId).toBe('proj-004');

    service.clearContext();
    expect(service.selection()).toBeNull();
    expect(service.context()).toBeNull();
  });

  it('localizes Layer label when a project has layers but no ADR decisions', () => {
    const layerOnlyProject = {
      ...spanishProfile.projects[0],
      decisions: [],
    };
    const briefEs = formatArchitectureBrief(
      layerOnlyProject,
      layerOnlyProject.layers?.[0] ?? null,
      null,
      'es'
    );
    expect(briefEs).toContain('Capa L1 (Sandbox de Workers)');
  });

  it('defaults to advisory topic and updates draft reactively across topics and locales', () => {
    expect(service.topic()).toBe('advisory');
    expect(service.draft().source).toBe('topic');
    expect(service.draft().subject).toBe('Architecture Advisory Inquiry');

    service.selectTopic('role');
    expect(service.topic()).toBe('role');
    expect(service.draft().subject).toBe('Staff / Principal Role Inquiry');

    service.selectTopic('ai');
    expect(service.topic()).toBe('ai');
    expect(service.draft().subject).toBe('AI & MCP Systems Inquiry');

    localeService.locale.set('es');
    expect(service.draft().subject).toBe('Consulta sobre sistemas de IA y MCP');

    service.resetTopic();
    expect(service.topic()).toBe('advisory');
    expect(service.draft().subject).toBe('Consulta sobre consultoría de arquitectura');
  });

  it('prioritizes project and ADR context in draft and clears project context when selecting a topic', () => {
    service.setContext({
      projectId: 'proj-004',
      layerId: 'ah-layer-1',
      adrId: 'ah-adr-01',
    });

    const projectDraft = service.draft();
    expect(projectDraft.source).toBe('project');
    expect(projectDraft.topic).toBeNull();
    expect(projectDraft.subject).toContain('Angular-helpers');
    expect(projectDraft.subject).toContain('ADR-01');
    expect(projectDraft.body).toContain('Tradeoff: Requires structured-clone payloads.');

    service.selectTopic('ai');
    expect(service.selection()).toBeNull();
    expect(service.context()).toBeNull();
    expect(service.draft().source).toBe('topic');
    expect(service.draft().topic).toBe('ai');
  });

  it('hydrates inquiry context from #contact hash params after deferred profile load and clears hash on clearContext', () => {
    const keyboardNav = TestBed.inject(KeyboardNavigationService);
    profileSignal.set(null);
    keyboardNav.setSectionHashState(
      'contact',
      null,
      { project: 'angular-helpers', layer: 'ah-layer-1', adr: 'ADR-01' },
      'replace'
    );
    TestBed.flushEffects();

    // Still null while profile is not yet loaded
    expect(service.context()).toBeNull();

    // Once profile loads, inquiry context hydrates deterministically
    profileSignal.set(englishProfile);
    TestBed.flushEffects();

    expect(service.selection()).toEqual({
      projectId: 'proj-004',
      layerId: 'ah-layer-1',
      adrId: 'ah-adr-01',
    });
    expect(service.context()?.adrCode).toBe('ADR-01');

    // Clearing context resets the hash back to #contact
    service.clearContext();
    expect(service.selection()).toBeNull();
    expect(keyboardNav.activeHashSection()).toBe('contact');
    expect(keyboardNav.activeHashParams()).toEqual({});
    expect(window.location.hash).toBe('#contact');
  });

  it('falls back safely when #contact hash contains invalid layer/adr or unknown project', () => {
    const keyboardNav = TestBed.inject(KeyboardNavigationService);
    keyboardNav.setSectionHashState(
      'contact',
      null,
      { project: 'angular-helpers', layer: 'does-not-exist', adr: 'ADR-99' },
      'replace'
    );
    TestBed.flushEffects();

    // Valid project with invalid layer/adr falls back to default layer/ADR
    expect(service.context()?.projectId).toBe('proj-004');
    expect(service.context()?.layerId).toBe('ah-layer-1');
    expect(service.context()?.adrCode).toBe('ADR-01');

    // Unknown project clears hydrated context without throwing
    keyboardNav.setSectionHashState('contact', null, { project: 'unknown-slug' }, 'replace');
    TestBed.flushEffects();
    expect(service.context()).toBeNull();
  });

  it('hydrates valid topic params from #contact hash even before profile loads and falls back safely for invalid topics', () => {
    const keyboardNav = TestBed.inject(KeyboardNavigationService);
    profileSignal.set(null);

    keyboardNav.setSectionHashState('contact', null, { topic: 'ai' }, 'replace');
    TestBed.flushEffects();
    expect(service.topic()).toBe('ai');
    expect(service.draft().source).toBe('topic');
    expect(service.draft().subject).toBe('AI & MCP Systems Inquiry');

    keyboardNav.setSectionHashState('contact', null, { topic: 'role' }, 'replace');
    TestBed.flushEffects();
    expect(service.topic()).toBe('role');
    expect(service.draft().subject).toBe('Staff / Principal Role Inquiry');

    keyboardNav.setSectionHashState('contact', null, { topic: 'unknown' }, 'replace');
    TestBed.flushEffects();
    expect(service.topic()).toBe('advisory');
    expect(service.draft().subject).toBe('Architecture Advisory Inquiry');

    // Removing the topic param resets a hash-hydrated topic back to default
    keyboardNav.setSectionHashState('contact', null, { topic: 'ai' }, 'replace');
    TestBed.flushEffects();
    expect(service.topic()).toBe('ai');
    keyboardNav.setSectionHashState('contact', null, null, 'replace');
    TestBed.flushEffects();
    expect(service.topic()).toBe('advisory');
  });

  it('keeps project higher priority than topic when both appear, and falls back to topic if project does not match', () => {
    const keyboardNav = TestBed.inject(KeyboardNavigationService);
    keyboardNav.setSectionHashState(
      'contact',
      null,
      { project: 'angular-helpers', adr: 'ADR-01', topic: 'ai' },
      'replace'
    );
    TestBed.flushEffects();

    expect(service.context()?.projectId).toBe('proj-004');
    expect(service.draft().source).toBe('project');

    keyboardNav.setSectionHashState(
      'contact',
      null,
      { project: 'unknown-slug', topic: 'role' },
      'replace'
    );
    TestBed.flushEffects();

    expect(service.context()).toBeNull();
    expect(service.topic()).toBe('role');
    expect(service.draft().source).toBe('topic');
  });

  it('clears stale project/layer/adr params on selectTopic and resetTopic while on #contact without resurrecting project on locale switch', () => {
    const keyboardNav = TestBed.inject(KeyboardNavigationService);
    keyboardNav.setSectionHashState(
      'contact',
      null,
      { project: 'angular-helpers', layer: 'ah-layer-1', adr: 'ADR-01' },
      'replace'
    );
    TestBed.flushEffects();
    expect(service.context()?.projectId).toBe('proj-004');

    // Switching to a non-default topic replaces hash with #contact?topic=ai
    service.selectTopic('ai');
    TestBed.flushEffects();
    expect(service.selection()).toBeNull();
    expect(service.context()).toBeNull();
    expect(service.topic()).toBe('ai');
    expect(keyboardNav.activeHashParams()).toEqual({ topic: 'ai' });
    expect(window.location.hash).toBe('#contact?topic=ai');

    // Locale and profile update must NOT resurrect the dismissed project inquiry
    localeService.locale.set('es');
    profileSignal.set(spanishProfile);
    TestBed.flushEffects();
    expect(service.context()).toBeNull();
    expect(service.topic()).toBe('ai');
    expect(service.draft().subject).toBe('Consulta sobre sistemas de IA y MCP');

    // Selecting default advisory topic strips topic param back to #contact
    service.selectTopic('advisory');
    TestBed.flushEffects();
    expect(keyboardNav.activeHashParams()).toEqual({});
    expect(window.location.hash).toBe('#contact');

    // Resetting draft from a project inquiry also strips stale params back to #contact
    keyboardNav.setSectionHashState(
      'contact',
      null,
      { project: 'angular-helpers', adr: 'ADR-01' },
      'replace'
    );
    TestBed.flushEffects();
    expect(service.context()?.projectId).toBe('proj-004');

    service.resetTopic();
    TestBed.flushEffects();
    expect(service.selection()).toBeNull();
    expect(service.topic()).toBe('advisory');
    expect(keyboardNav.activeHashParams()).toEqual({});
    expect(window.location.hash).toBe('#contact');
  });

  it('does not overwrite non-contact section hashes when selectTopic or resetTopic runs outside #contact', () => {
    const keyboardNav = TestBed.inject(KeyboardNavigationService);
    keyboardNav.setSectionHashState('projects', 'angular-helpers', null, 'replace');
    TestBed.flushEffects();

    service.selectTopic('ai');
    expect(service.topic()).toBe('ai');
    expect(keyboardNav.activeHashSection()).toBe('projects');
    expect(window.location.hash).toBe('#projects/angular-helpers');

    service.resetTopic();
    expect(service.topic()).toBe('advisory');
    expect(keyboardNav.activeHashSection()).toBe('projects');
    expect(window.location.hash).toBe('#projects/angular-helpers');
  });

  describe('lazy project blueprint loading', () => {
    it('requests blueprints only for #contact?project=... or setContext(), and recomputes context/draft once blueprints arrive', () => {
      const slimEnglishProfile: LinkedInProfile = {
        ...englishProfile,
        projects: englishProfile.projects.map(
          ({ layers, decisions, narrative, artifacts, ...rest }) => rest
        ),
      };
      const enBlueprints: ProfileProjectBlueprintsMap = {
        'proj-004': {
          layers: englishProfile.projects[0].layers,
          decisions: englishProfile.projects[0].decisions,
        },
      };

      const slimProfileSignal = signal<LinkedInProfile | null>(slimEnglishProfile);
      const blueprintsSignal = signal<ProfileProjectBlueprintsMap | null>(null);
      const requestProjectBlueprints = vi.fn();

      TestBed.resetTestingModule();
      TestBed.configureTestingModule({
        providers: [
          {
            provide: ProfileService,
            useValue: {
              profile: slimProfileSignal,
              projectBlueprints: blueprintsSignal,
              requestProjectBlueprints,
            },
          },
        ],
      });

      const lazyService = TestBed.inject(ContactContextService);
      const keyboardNav = TestBed.inject(KeyboardNavigationService);

      // Default #contact and #contact?topic=ai must NOT request blueprints
      keyboardNav.setSectionHashState('contact', null, null, 'replace');
      TestBed.flushEffects();
      keyboardNav.setSectionHashState('contact', null, { topic: 'ai' }, 'replace');
      TestBed.flushEffects();
      lazyService.selectTopic('role');
      lazyService.resetTopic();
      expect(requestProjectBlueprints).not.toHaveBeenCalled();

      // Deep link #contact?project=angular-helpers requests blueprints
      keyboardNav.setSectionHashState(
        'contact',
        null,
        { project: 'angular-helpers', layer: 'ah-layer-1', adr: 'ADR-01' },
        'replace'
      );
      TestBed.flushEffects();
      expect(requestProjectBlueprints).toHaveBeenCalledTimes(1);
      expect(lazyService.context()?.projectId).toBe('proj-004');
      expect(lazyService.context()?.adrCode).toBeNull();

      // Once blueprints arrive, selection, context, and draft recompute with full ADR details
      blueprintsSignal.set(enBlueprints);
      TestBed.flushEffects();
      expect(lazyService.context()?.layerId).toBe('ah-layer-1');
      expect(lazyService.context()?.adrCode).toBe('ADR-01');
      expect(lazyService.draft().body).toContain('Tradeoff: Requires structured-clone payloads.');

      // Programmatic setContext() also requests blueprints
      requestProjectBlueprints.mockClear();
      lazyService.setContext({ projectId: 'proj-004' });
      expect(requestProjectBlueprints).toHaveBeenCalledTimes(1);
    });
  });

  it('tracks draft context and manual overrides, preserving manual edits across locale switches and clearing on reset', () => {
    expect(service.isDraftModified()).toBe(false);

    service.setDraftContext({ senderCompany: 'Acme FinTech', roleOrFocus: 'Principal UI' });
    expect(service.isDraftModified()).toBe(true);
    expect(service.draft().subject).toBe('Architecture Advisory Inquiry — Acme FinTech');
    expect(service.draft().body).toContain('Context: Principal UI at Acme FinTech.');

    // Without manual overrides, switching locale re-renders the localized template with context
    localeService.locale.set('es');
    expect(service.draft().subject).toBe(
      'Consulta sobre consultoría de arquitectura — Acme FinTech'
    );
    expect(service.draft().body).toContain('Contexto: Principal UI en Acme FinTech.');

    // Manual overrides are preserved across locale switches
    service.setDraftSubject('My Custom Subject');
    service.setDraftBody('My custom message body.');
    expect(service.hasManualEdits()).toBe(true);

    localeService.locale.set('en');
    expect(service.draft().subject).toBe('My Custom Subject');
    expect(service.draft().body).toBe('My custom message body.');
    expect(service.draft().clipboardText).toBe(
      'Subject: My Custom Subject\n\nMy custom message body.'
    );

    // Reset clears both overrides and context metadata
    service.resetTopic();
    expect(service.isDraftModified()).toBe(false);
    expect(service.senderCompany()).toBe('');
    expect(service.roleOrFocus()).toBe('');
    expect(service.draft().subject).toBe('Architecture Advisory Inquiry');
  });
});
