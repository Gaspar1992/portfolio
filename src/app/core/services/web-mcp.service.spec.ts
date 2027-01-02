import { DOCUMENT, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import generatedBlueprintsJson from '../../../assets/data/profile.blueprints.generated.json';
import generatedProfileJson from '../../../assets/data/profile.generated.json';
import type {
  LinkedInProfile,
  ProfileProjectBlueprintsMap,
  ProfileShell,
} from '../schemas/profile.schema';
import { ContactContextService } from './contact-context.service';
import { KeyboardNavigationService } from './keyboard-navigation.service';
import { LocaleService } from './locale.service';
import { ProfileService } from './profile.service';
import {
  type WebMcpModelContext,
  WebMcpService,
  type WebMcpToolDefinition,
} from './web-mcp.service';

const mockShell: ProfileShell = {
  firstName: 'Gaspar',
  lastName: 'Rodríguez Valero',
  fullName: 'Gaspar Rodríguez Valero',
  headline: 'Front End Architect · Angular & AI Systems',
  valueProposition: 'Designing scalable Angular platforms and AI-assisted workflows.',
  locationDisplay: 'Alicante, Spain · Remote',
  location: { city: 'Alicante', country: 'Spain', countryCode: 'ES' },
  linkedInUrl: 'https://linkedin.com/in/grodriguez1992',
  featuredSkills: ['Angular', 'TypeScript', 'AI'],
  contactInfo: {
    email: null,
    website: null,
    github: 'https://github.com/Gaspar1992',
    twitter: null,
  },
  careerStartYear: 2016,
  architectSince: 2022,
  featuredProjects: ['Angular-helpers'],
  featuredProjectsCount: 1,
};

const mockProfile: LinkedInProfile = {
  _meta: {
    source: 'linkedin-export',
    syncedAt: '2026-03-16T21:23:05.107Z',
    profileId: 'grodriguez1992',
  },
  firstName: 'Gaspar',
  lastName: 'Rodríguez Valero',
  fullName: 'Gaspar Rodríguez Valero',
  headline: 'Front End Architect · Angular & AI Systems',
  valueProposition: 'Designing scalable Angular platforms and AI-assisted workflows.',
  locationDisplay: 'Alicante, Spain · Remote',
  featuredSkills: ['Angular', 'TypeScript', 'AI'],
  email: null,
  linkedInUrl: 'https://linkedin.com/in/grodriguez1992',
  vanityName: 'grodriguez1992',
  profilePictureUrl: 'profile-photo-medium.webp',
  location: { city: 'Alicante', country: 'Spain', countryCode: 'ES' },
  summary: 'Front End Architect leading scalable Angular platforms.',
  industry: 'Software',
  experience: [
    {
      id: 'exp-1',
      title: 'Front End Architect',
      company: 'Knowmad Mood',
      companyLogoUrl: null,
      location: 'Remote',
      employmentType: 'Full-time',
      startDate: '2022-07-01',
      endDate: null,
      isCurrent: true,
      description: 'Leading frontend architecture.',
      skills: ['Angular', 'Nx'],
      relatedProjectIds: ['proj-1'],
    },
    {
      id: 'exp-2',
      title: 'Senior Frontend Engineer',
      company: 'Acme Corp',
      companyLogoUrl: null,
      location: 'Remote',
      employmentType: 'Full-time',
      startDate: '2019-01-01',
      endDate: '2022-06-01',
      isCurrent: false,
      description: 'Built enterprise SPAs.',
      skills: ['TypeScript'],
    },
  ],
  education: [],
  skills: [
    { name: 'Angular', expert: true },
    { name: 'TypeScript', expert: true },
    { name: 'Nx Monorepo', expert: false },
  ],
  certifications: [],
  projects: [
    {
      id: 'proj-1',
      slug: 'ai-systems-mcps',
      name: 'AI Systems & MCPs',
      description: 'Agentic engineering tooling.',
      url: 'https://github.com/Gaspar1992/portfolio',
      technologies: ['MCP', 'TypeScript'],
      relatedSkills: ['AI', 'Application Security'],
      startDate: '2024-01-01',
      endDate: null,
      featured: true,
      badge: 'AI Engineering',
      category: 'AI Workflows',
      narrative: {
        challenge: 'Standardizing agent workflows.',
        architecture: 'Skills + MCP servers + subagents.',
        impact: 'Repeatable quality gates.',
      },
      blueprintVariant: 'agentic-mcp',
      blueprintSubtitle: 'Skills & MCP Tooling',
      defaultLayerId: 'ai-layer-1',
      layers: [
        {
          id: 'ai-layer-1',
          order: 1,
          code: '01',
          title: 'SKILLS LAYER',
          subtitle: 'Versioned Playbooks',
          decisionId: 'ai-adr-01',
          nodes: [
            {
              title: 'ANGULAR SKILLS',
              subtitle: 'Signals',
              role: 'Playbook',
              detail: 'Codifies standalone patterns.',
            },
          ],
        },
      ],
      decisions: [
        {
          id: 'ai-adr-01',
          layerId: 'ai-layer-1',
          code: 'ADR-01',
          title: 'VERSIONED SKILLS',
          context: 'Prompts drift across developers.',
          decision: 'Store skills in git.',
          tradeoff: 'Requires maintenance.',
          alternatives: ['Ad-hoc prompts'],
          evidence: 'Verified in CI.',
          evidenceUrl: 'https://github.com/Gaspar1992/portfolio',
        },
      ],
      artifacts: [
        {
          label: 'Verification Workflow',
          summary: 'Automated CI gates.',
          url: 'https://github.com/Gaspar1992/portfolio',
          specNote: 'Lint + Test + E2E',
          proofBadge: 'Open Source',
        },
      ],
    },
    {
      id: 'proj-2',
      name: 'Retro Archive Demo',
      description: 'Non-featured archive project.',
      url: null,
      technologies: ['C++'],
      startDate: '2016-06-01',
      endDate: '2016-07-01',
      featured: false,
    },
  ],
  languages: [],
  contactInfo: {
    email: null,
    website: null,
    github: 'https://github.com/Gaspar1992',
    twitter: null,
  },
  honors: [],
  interests: [],
};

function createFakeModelContext() {
  const tools = new Map<string, WebMcpToolDefinition>();
  const registerTool = vi.fn((tool: WebMcpToolDefinition) => {
    tools.set(tool.name, tool);
  });
  const unregisterTool = vi.fn((name: string) => {
    tools.delete(name);
  });
  const context: WebMcpModelContext = { registerTool, unregisterTool };
  return { context, tools, registerTool, unregisterTool };
}

function setupService(options?: {
  locale?: 'en' | 'es';
  shell?: ProfileShell;
  profile?: LinkedInProfile | null;
  blueprints?: ProfileProjectBlueprintsMap | null;
}) {
  const localeSignal = signal<'en' | 'es'>(options?.locale ?? 'en');
  const shellSignal = signal<ProfileShell>(options?.shell ?? mockShell);
  const profileSignal = signal<LinkedInProfile | null>(options?.profile ?? null);
  const blueprintsSignal = signal<ProfileProjectBlueprintsMap | null>(null);
  const loadProfile = vi.fn(async () => {
    const resolved = options?.profile ?? mockProfile;
    profileSignal.set(resolved);
    return resolved;
  });
  const ensureProjectBlueprintsLoaded = vi.fn(async () => {
    const resolved = options?.blueprints ?? {};
    blueprintsSignal.set(resolved);
    return resolved;
  });
  const requestProjectBlueprints = vi.fn(() => {
    void ensureProjectBlueprintsLoaded();
  });

  const navigateToSection = vi.fn();
  const setSectionHashState = vi.fn();
  const activeHashSection = signal<string | null>(null);
  const mockKeyboardNav = {
    activeHashSection,
    activeHashParams: signal<Record<string, string>>({}),
    setSectionHashState,
    getAllSections: () => [
      { id: 'hero', label: 'Hero' },
      { id: 'contact', label: 'Contact' },
    ],
    navigateToSection,
  };

  TestBed.configureTestingModule({
    providers: [
      WebMcpService,
      ContactContextService,
      {
        provide: LocaleService,
        useValue: {
          locale: localeSignal,
        },
      },
      {
        provide: ProfileService,
        useValue: {
          shell: shellSignal,
          profile: profileSignal,
          projectBlueprints: blueprintsSignal,
          loadProfile,
          ensureProjectBlueprintsLoaded,
          requestProjectBlueprints,
        },
      },
      {
        provide: KeyboardNavigationService,
        useValue: mockKeyboardNav,
      },
    ],
  });

  return {
    service: TestBed.inject(WebMcpService),
    contactContext: TestBed.inject(ContactContextService),
    document: TestBed.inject(DOCUMENT),
    localeSignal,
    activeHashSection,
    loadProfile,
    ensureProjectBlueprintsLoaded,
    requestProjectBlueprints,
    navigateToSection,
    setSectionHashState,
  };
}

describe('WebMcpService', () => {
  const cleanupTargets: Array<() => void> = [];

  afterEach(() => {
    for (const cleanup of cleanupTargets.splice(0)) {
      cleanup();
    }
    TestBed.resetTestingModule();
  });

  it('returns false gracefully when neither document.modelContext nor navigator.modelContext exists', () => {
    const { service } = setupService();
    expect(service.registerTools()).toBe(false);
    expect(service.getRegisteredToolNames()).toEqual([]);
  });

  it('handles DOM-clobbered or throwing document.modelContext without crashing', () => {
    const { service, document } = setupService();
    const clobbered = document.createElement('div');
    Object.defineProperty(document, 'modelContext', {
      value: clobbered,
      configurable: true,
    });
    cleanupTargets.push(() => {
      delete (document as Document & { modelContext?: unknown }).modelContext;
    });
    expect(service.registerTools()).toBe(false);

    Object.defineProperty(document, 'modelContext', {
      get() {
        throw new DOMException('Blocked', 'SecurityError');
      },
      configurable: true,
    });
    expect(service.registerTools()).toBe(false);
  });

  it('registers idempotently via document.modelContext and unregisters on cleanup', () => {
    const { service, document } = setupService();
    const fake = createFakeModelContext();
    Object.defineProperty(document, 'modelContext', {
      value: fake.context,
      configurable: true,
    });
    cleanupTargets.push(() => {
      delete (document as Document & { modelContext?: WebMcpModelContext }).modelContext;
    });

    expect(service.registerTools()).toBe(true);
    expect(service.registerTools()).toBe(true);
    expect(fake.registerTool).toHaveBeenCalledTimes(6);
    expect(service.getRegisteredToolNames()).toEqual([
      'get_profile_summary',
      'get_experience',
      'get_skills',
      'get_projects',
      'get_contact_channels',
      'prepare_contact_inquiry',
    ]);

    service.unregisterTools();
    expect(fake.unregisterTool).toHaveBeenCalledTimes(6);
    expect(service.getRegisteredToolNames()).toEqual([]);
  });

  it('falls back to navigator.modelContext when document.modelContext is unavailable', () => {
    const { service } = setupService();
    const fake = createFakeModelContext();
    Object.defineProperty(navigator, 'modelContext', {
      value: fake.context,
      configurable: true,
    });
    cleanupTargets.push(() => {
      delete (navigator as Navigator & { modelContext?: WebMcpModelContext }).modelContext;
    });

    expect(service.registerTools()).toBe(true);
    expect(fake.registerTool).toHaveBeenCalledTimes(6);
  });

  it('produces clean CV URLs without query corruption in Spanish locale', async () => {
    const { service, document } = setupService({ locale: 'es' });
    const fake = createFakeModelContext();
    Object.defineProperty(document, 'modelContext', {
      value: fake.context,
      configurable: true,
    });
    cleanupTargets.push(() => {
      delete (document as Document & { modelContext?: WebMcpModelContext }).modelContext;
    });

    expect(service.registerTools()).toBe(true);
    const summary = await fake.tools.get('get_profile_summary')?.execute();
    const cvUrls = summary?.structuredContent['cvUrls'] as { en: string; es: string };
    expect(cvUrls.en).toBe('https://gaspar1992.github.io/portfolio/cv-gaspar-rodriguez.pdf');
    expect(cvUrls.es).toBe('https://gaspar1992.github.io/portfolio/cv-gaspar-rodriguez-es.pdf');
  });

  it('rejects unsafe email addresses and unsafe URLs', async () => {
    const unsafeShell: ProfileShell = {
      ...mockShell,
      linkedInUrl: 'javascript:alert(1)',
      contactInfo: {
        ...mockShell.contactInfo,
        email: 'user@example.com?bcc=attacker@evil.tld',
        github: 'javascript:alert(2)',
      },
    };
    const { service, document } = setupService({ shell: unsafeShell });
    const fake = createFakeModelContext();
    Object.defineProperty(document, 'modelContext', {
      value: fake.context,
      configurable: true,
    });
    cleanupTargets.push(() => {
      delete (document as Document & { modelContext?: WebMcpModelContext }).modelContext;
    });

    expect(service.registerTools()).toBe(true);
    const contacts = await fake.tools.get('get_contact_channels')?.execute();
    expect(contacts?.structuredContent['directEmailAvailable']).toBe(false);
    expect(contacts?.structuredContent['email']).toBeNull();
    expect(contacts?.structuredContent['linkedInUrl']).toBeNull();
    expect(contacts?.structuredContent['githubUrl']).toBe('https://github.com/Gaspar1992');
  });

  it('executes read-only tools and prepare_contact_inquiry with safe replace navigation and copies', async () => {
    const {
      service,
      document,
      contactContext,
      activeHashSection,
      loadProfile,
      navigateToSection,
      setSectionHashState,
    } = setupService();
    const fake = createFakeModelContext();
    Object.defineProperty(document, 'modelContext', {
      value: fake.context,
      configurable: true,
    });
    cleanupTargets.push(() => {
      delete (document as Document & { modelContext?: WebMcpModelContext }).modelContext;
    });

    expect(service.registerTools()).toBe(true);

    const summary = await fake.tools.get('get_profile_summary')?.execute();
    expect(summary?.structuredContent['fullName']).toBe('Gaspar Rodríguez Valero');
    expect(loadProfile).not.toHaveBeenCalled();

    const exp = await fake.tools.get('get_experience')?.execute({ limit: 1 });
    expect(exp?.structuredContent['count']).toBe(1);
    expect(exp?.structuredContent['total']).toBe(2);
    const expItems = exp?.structuredContent['items'] as Array<{ relatedProjectIds: string[] }>;
    expect(expItems[0].relatedProjectIds).toEqual(['proj-1']);
    expItems[0].relatedProjectIds.push('mutated-id');
    expect(mockProfile.experience[0].relatedProjectIds).toEqual(['proj-1']);

    const fractionalLimitExp = await fake.tools.get('get_experience')?.execute({ limit: 0.5 });
    expect(fractionalLimitExp?.structuredContent['count']).toBe(2);

    const expertSkills = await fake.tools.get('get_skills')?.execute({ expertOnly: true });
    expect(expertSkills?.structuredContent['count']).toBe(2);

    // Mutating returned skills must not mutate the cached profile object
    const returnedSkills = expertSkills?.structuredContent['skills'] as Array<{
      name: string;
      expert: boolean;
    }>;
    returnedSkills[0].name = 'MUTATED';
    expect(mockProfile.skills[0].name).toBe('Angular');

    const filteredSkills = await fake.tools.get('get_skills')?.execute({ category: 'monorepo' });
    expect(filteredSkills?.structuredContent['count']).toBe(1);

    const oversizedFilter = await fake.tools
      .get('get_skills')
      ?.execute({ category: 'a'.repeat(500) });
    expect(oversizedFilter?.structuredContent['count']).toBe(0);

    const topicInquiry = await fake.tools
      .get('prepare_contact_inquiry')
      ?.execute({ topic: 'ai', navigateToContact: true });
    expect(contactContext.topic()).toBe('ai');
    expect(topicInquiry?.structuredContent['source']).toBe('topic');
    expect(topicInquiry?.structuredContent['mailtoHref']).toBeNull();
    expect(navigateToSection).toHaveBeenCalledWith(1, 'smooth', undefined, undefined, 'replace', {
      params: { topic: 'ai' },
    });

    activeHashSection.set('contact');
    await fake.tools
      .get('prepare_contact_inquiry')
      ?.execute({ topic: 'advisory', navigateToContact: false });
    expect(setSectionHashState).toHaveBeenCalledWith('contact', null, {}, 'replace');

    const projectInquiry = await fake.tools
      .get('prepare_contact_inquiry')
      ?.execute({ projectSlugOrId: 'ai-systems-mcps', navigateToContact: false });
    expect(projectInquiry?.structuredContent['source']).toBe('project');
    expect(projectInquiry?.structuredContent['projectName']).toBe('AI Systems & MCPs');
    expect(setSectionHashState).toHaveBeenCalledWith(
      'contact',
      null,
      { project: 'ai-systems-mcps' },
      'replace'
    );

    // Optional bounded context fields interpolate into the prepared draft while preserving casing
    const enrichedInquiry = await fake.tools.get('prepare_contact_inquiry')?.execute({
      topic: 'role',
      senderCompany: 'Acme FinTech',
      roleOrFocus: 'Principal Frontend Architect',
      customNote: 'Excited to discuss our design system roadmap.',
      navigateToContact: false,
    });
    expect(contactContext.senderCompany()).toBe('Acme FinTech');
    expect(contactContext.roleOrFocus()).toBe('Principal Frontend Architect');
    expect(enrichedInquiry?.structuredContent['subject']).toBe(
      'Staff / Principal Role Inquiry — Acme FinTech'
    );
    expect(enrichedInquiry?.structuredContent['body']).toContain(
      'Context: Principal Frontend Architect at Acme FinTech.'
    );
    expect(enrichedInquiry?.structuredContent['body']).toContain(
      'Excited to discuss our design system roadmap.'
    );

    // Undeclared properties are rejected without mutating existing draft state
    const rejectedInquiry = await fake.tools.get('prepare_contact_inquiry')?.execute({
      topic: 'ai',
      unknownField: 'should-be-rejected',
      navigateToContact: false,
    });
    expect(rejectedInquiry?.structuredContent['error']).toContain('unknownField');
    expect(contactContext.topic()).toBe('role');
    expect(contactContext.senderCompany()).toBe('Acme FinTech');
  });

  it('exposes all generated projects, layers, ADRs, and artifacts via get_projects with filters and deep links', async () => {
    const realProfile = generatedProfileJson as unknown as LinkedInProfile;
    const realBlueprints = generatedBlueprintsJson as unknown as ProfileProjectBlueprintsMap;
    const { service, document, localeSignal, ensureProjectBlueprintsLoaded } = setupService({
      profile: realProfile,
      blueprints: realBlueprints,
    });
    const fake = createFakeModelContext();
    Object.defineProperty(document, 'modelContext', {
      value: fake.context,
      configurable: true,
    });
    cleanupTargets.push(() => {
      delete (document as Document & { modelContext?: WebMcpModelContext }).modelContext;
    });

    expect(service.registerTools()).toBe(true);

    const allResult = await fake.tools.get('get_projects')?.execute();
    expect(ensureProjectBlueprintsLoaded).toHaveBeenCalled();
    expect(allResult?.structuredContent['count']).toBe(6);
    expect(allResult?.structuredContent['total']).toBe(6);
    const allItems = allResult?.structuredContent['items'] as Array<{
      id: string;
      slug: string;
      featured: boolean;
      deepLink: string;
      architectureLayers: unknown[];
      architectureDecisions: unknown[];
      artifacts: unknown[];
    }>;

    const totalLayers = allItems.reduce((sum, item) => sum + item.architectureLayers.length, 0);
    const totalDecisions = allItems.reduce(
      (sum, item) => sum + item.architectureDecisions.length,
      0
    );
    const totalArtifacts = allItems.reduce((sum, item) => sum + item.artifacts.length, 0);
    expect(totalLayers).toBe(9);
    expect(totalDecisions).toBe(9);
    expect(totalArtifacts).toBe(5);

    const featuredResult = await fake.tools.get('get_projects')?.execute({ featured: true });
    expect(featuredResult?.structuredContent['count']).toBe(3);
    expect(featuredResult?.structuredContent['total']).toBe(6);
    const featuredItems = featuredResult?.structuredContent['items'] as Array<{
      slug: string;
      deepLink: string;
    }>;
    expect(featuredItems.map((item) => item.slug)).toEqual([
      'angular-helpers',
      'angular-nx-platform',
      'ai-systems-mcps',
    ]);
    expect(featuredItems[0].deepLink).toBe(
      'https://gaspar1992.github.io/portfolio/#projects/angular-helpers'
    );

    // Spanish locale preserves ?lang=es before canonical #projects/<slug> hash
    localeSignal.set('es');
    const esFiltered = await fake.tools
      .get('get_projects')
      ?.execute({ slugOrId: 'PROJ-ANGULAR-HELPERS' });
    expect(esFiltered?.structuredContent['count']).toBe(1);
    const esItems = (esFiltered?.structuredContent['items'] ?? []) as Array<{ deepLink: string }>;
    expect(esItems[0].deepLink).toBe(
      'https://gaspar1992.github.io/portfolio/?lang=es#projects/angular-helpers'
    );

    // Filter by skill across technologies and relatedSkills (case-insensitive)
    const mcpResult = await fake.tools.get('get_projects')?.execute({ skill: 'MCP' });
    expect(mcpResult?.structuredContent['count']).toBe(1);
    const mcpItems = (mcpResult?.structuredContent['items'] ?? []) as Array<{ slug: string }>;
    const mcpSlug = mcpItems[0].slug;
    expect(mcpSlug).toBe('ai-systems-mcps');

    const securityResult = await fake.tools
      .get('get_projects')
      ?.execute({ skill: 'application security' });
    expect(securityResult?.structuredContent['count']).toBe(1);
    const securityItems = (securityResult?.structuredContent['items'] ?? []) as Array<{
      slug: string;
    }>;
    expect(securityItems[0].slug).toBe('angular-helpers');

    // Returned slug integrates directly with prepare_contact_inquiry
    const inquiry = await fake.tools
      .get('prepare_contact_inquiry')
      ?.execute({ projectSlugOrId: mcpSlug, navigateToContact: false });
    expect(inquiry?.structuredContent['source']).toBe('project');
    expect(inquiry?.structuredContent['projectName']).toBe('AI Systems & MCPs');
  });

  it('defensively clones nested project structures and sanitizes unsafe URLs in get_projects', async () => {
    const baseProject = mockProfile.projects[0];
    const baseDecision = baseProject.decisions?.[0];
    const baseArtifact = baseProject.artifacts?.[0];
    expect(baseDecision).toBeDefined();
    expect(baseArtifact).toBeDefined();

    const profileWithUnsafeUrls: LinkedInProfile = {
      ...mockProfile,
      projects: [
        {
          ...baseProject,
          url: 'javascript:alert(1)',
          decisions: baseDecision
            ? [
                {
                  ...baseDecision,
                  evidenceUrl: 'javascript:alert(2)',
                },
              ]
            : [],
          artifacts: baseArtifact
            ? [
                {
                  ...baseArtifact,
                  url: 'data:text/html,<script>alert(3)</script>',
                },
              ]
            : [],
        },
        mockProfile.projects[1],
      ],
    };

    const { service, document } = setupService({ profile: profileWithUnsafeUrls });
    const fake = createFakeModelContext();
    Object.defineProperty(document, 'modelContext', {
      value: fake.context,
      configurable: true,
    });
    cleanupTargets.push(() => {
      delete (document as Document & { modelContext?: WebMcpModelContext }).modelContext;
    });

    expect(service.registerTools()).toBe(true);

    const res = await fake.tools.get('get_projects')?.execute({ slugOrId: 'ai-systems-mcps' });
    expect(res?.structuredContent['count']).toBe(1);
    const items = (res?.structuredContent['items'] ?? []) as Array<{
      url: string | null;
      technologies: string[];
      relatedSkills: string[];
      narrative: { challenge: string };
      architectureLayers: Array<{ nodes: Array<{ title: string }> }>;
      architectureDecisions: Array<{ alternatives: string[]; evidenceUrl: string | null }>;
      artifacts: Array<{ url: string | null }>;
    }>;
    const item = items[0];

    // Unsafe URLs are sanitized to null
    expect(item.url).toBeNull();
    expect(item.architectureDecisions[0].evidenceUrl).toBeNull();
    expect(item.artifacts[0].url).toBeNull();

    // Mutating returned structures must not mutate the cached profile
    item.technologies.push('MUTATED');
    item.relatedSkills.push('MUTATED');
    item.narrative.challenge = 'MUTATED';
    item.architectureLayers[0].nodes[0].title = 'MUTATED';
    item.architectureDecisions[0].alternatives.push('MUTATED');

    expect(profileWithUnsafeUrls.projects[0].technologies).toEqual(['MCP', 'TypeScript']);
    expect(profileWithUnsafeUrls.projects[0].relatedSkills).toEqual(['AI', 'Application Security']);
    expect(profileWithUnsafeUrls.projects[0].narrative?.challenge).toBe(
      'Standardizing agent workflows.'
    );
    expect(profileWithUnsafeUrls.projects[0].layers?.[0].nodes?.[0].title).toBe('ANGULAR SKILLS');
    expect(profileWithUnsafeUrls.projects[0].decisions?.[0].alternatives).toEqual([
      'Ad-hoc prompts',
    ]);
  });

  it('hardens get_projects against oversized strings, inherited properties, and destroyed service state', async () => {
    let resolveLoad!: (profile: LinkedInProfile) => void;
    const deferredProfile = new Promise<LinkedInProfile>((resolve) => {
      resolveLoad = resolve;
    });

    const { service, document, loadProfile } = setupService();
    const fake = createFakeModelContext();
    Object.defineProperty(document, 'modelContext', {
      value: fake.context,
      configurable: true,
    });
    cleanupTargets.push(() => {
      delete (document as Document & { modelContext?: WebMcpModelContext }).modelContext;
    });

    expect(service.registerTools()).toBe(true);

    // Oversized strings are bounded and return empty results cleanly
    const oversized = await fake.tools
      .get('get_projects')
      ?.execute({ skill: 'x'.repeat(500), slugOrId: 'y'.repeat(500) });
    expect(oversized?.structuredContent['count']).toBe(0);
    expect(oversized?.structuredContent['items']).toEqual([]);

    // Inherited prototype properties are ignored by getOwnProp
    const inheritedInput = Object.create({
      featured: false,
      skill: 'nonexistent',
      slugOrId: 'nonexistent',
    }) as Record<string, unknown>;
    const inheritedResult = await fake.tools.get('get_projects')?.execute(inheritedInput);
    expect(inheritedResult?.structuredContent['count']).toBe(2);

    // Match derived slug for project without explicit slug
    const derivedSlugResult = await fake.tools
      .get('get_projects')
      ?.execute({ slugOrId: 'retro-archive-demo' });
    expect(derivedSlugResult?.structuredContent['count']).toBe(1);

    // Service destroyed while loadProfile is in flight returns inactiveResult
    const getProjectsTool = fake.tools.get('get_projects');
    expect(getProjectsTool).toBeDefined();
    loadProfile.mockImplementationOnce(() => deferredProfile);
    const inFlightPromise = getProjectsTool?.execute();
    TestBed.resetTestingModule();
    expect(fake.tools.has('get_projects')).toBe(false);
    resolveLoad(mockProfile);
    const inFlightResult = await inFlightPromise;
    expect(inFlightResult?.structuredContent['error']).toBe('WebMCP service is no longer active.');

    // Service already destroyed before execute returns inactiveResult immediately
    const postDestroyResult = await getProjectsTool?.execute();
    expect(postDestroyResult?.structuredContent['error']).toBe(
      'WebMCP service is no longer active.'
    );
  });

  it('serializes and filters projects consistently when featured is true, false, or undefined', async () => {
    const profileWithMixedFeatured: LinkedInProfile = {
      ...mockProfile,
      projects: [
        {
          id: 'proj-true',
          slug: 'featured-true',
          name: 'Featured True Project',
          description: 'Curated',
          url: null,
          technologies: ['Angular'],
          startDate: '2026-01-01',
          endDate: null,
          featured: true,
        },
        {
          id: 'proj-false',
          slug: 'featured-false',
          name: 'Featured False Project',
          description: 'Archived',
          url: null,
          technologies: ['C++'],
          startDate: '2024-01-01',
          endDate: null,
          featured: false,
        },
        {
          id: 'proj-undef',
          slug: 'featured-undef',
          name: 'Featured Undefined Project',
          description: 'Synced without featured flag',
          url: null,
          technologies: ['TypeScript'],
          startDate: '2025-01-01',
          endDate: null,
        },
      ],
    };

    const { service, document } = setupService({ profile: profileWithMixedFeatured });
    const fake = createFakeModelContext();
    Object.defineProperty(document, 'modelContext', {
      value: fake.context,
      configurable: true,
    });
    cleanupTargets.push(() => {
      delete (document as Document & { modelContext?: WebMcpModelContext }).modelContext;
    });

    expect(service.registerTools()).toBe(true);

    const allResult = await fake.tools.get('get_projects')?.execute({});
    const allItems = allResult?.structuredContent['items'] as Array<{
      id: string;
      featured: boolean;
    }>;
    expect(allItems.map((item) => ({ id: item.id, featured: item.featured }))).toEqual([
      { id: 'proj-true', featured: true },
      { id: 'proj-false', featured: false },
      { id: 'proj-undef', featured: false },
    ]);

    const featuredOnly = await fake.tools.get('get_projects')?.execute({ featured: true });
    const featuredItems = featuredOnly?.structuredContent['items'] as Array<{ id: string }>;
    expect(featuredItems.map((item) => item.id)).toEqual(['proj-true']);

    const nonFeaturedOnly = await fake.tools.get('get_projects')?.execute({ featured: false });
    const nonFeaturedItems = nonFeaturedOnly?.structuredContent['items'] as Array<{ id: string }>;
    expect(nonFeaturedItems.map((item) => item.id)).toEqual(['proj-false', 'proj-undef']);
  });

  it('exposes public getToolCatalog(), invokeTool(), and hasModelContextSupport() without modelContext', async () => {
    const { service } = setupService();

    expect(service.hasModelContextSupport()).toBe(false);

    const catalog = service.getToolCatalog();
    expect(catalog.map((tool) => tool.name)).toEqual([
      'get_profile_summary',
      'get_experience',
      'get_skills',
      'get_projects',
      'get_contact_channels',
      'prepare_contact_inquiry',
    ]);
    expect(catalog.filter((tool) => tool.readOnly).length).toBe(5);
    expect(catalog.find((tool) => tool.name === 'prepare_contact_inquiry')?.readOnly).toBe(false);

    const summaryResult = await service.invokeTool('get_profile_summary');
    expect(summaryResult.structuredContent['fullName']).toBe('Gaspar Rodríguez Valero');

    const projectsResult = await service.invokeTool('get_projects', { featured: true });
    expect(projectsResult.structuredContent['count']).toBe(1);

    const draftResult = await service.invokeTool('prepare_contact_inquiry', {
      topic: 'ai',
      navigateToContact: false,
    });
    expect(draftResult.structuredContent['topic']).toBe('ai');
    expect(typeof draftResult.structuredContent['subject']).toBe('string');

    const unknownResult = await service.invokeTool('non_existent_tool');
    expect(unknownResult.structuredContent['error']).toContain('Unknown WebMCP tool');
  });

  it('loads project blueprints only for get_projects and project-scoped prepare_contact_inquiry', async () => {
    const realProfile = generatedProfileJson as unknown as LinkedInProfile;
    const realBlueprints = generatedBlueprintsJson as unknown as ProfileProjectBlueprintsMap;
    const { service, ensureProjectBlueprintsLoaded } = setupService({
      profile: realProfile,
      blueprints: realBlueprints,
    });

    await service.invokeTool('get_profile_summary');
    await service.invokeTool('get_contact_channels');
    await service.invokeTool('get_experience', { limit: 1 });
    await service.invokeTool('get_skills', { expertOnly: true });
    await service.invokeTool('prepare_contact_inquiry', {
      topic: 'ai',
      navigateToContact: false,
    });
    expect(ensureProjectBlueprintsLoaded).not.toHaveBeenCalled();

    const projectInquiry = await service.invokeTool('prepare_contact_inquiry', {
      projectSlugOrId: 'angular-helpers',
      navigateToContact: false,
    });
    expect(ensureProjectBlueprintsLoaded).toHaveBeenCalled();
    expect(projectInquiry.structuredContent['source']).toBe('project');
    expect(String(projectInquiry.structuredContent['body'])).toContain('ADR-02');

    ensureProjectBlueprintsLoaded.mockClear();
    const projectsResult = await service.invokeTool('get_projects', {
      slugOrId: 'angular-helpers',
    });
    expect(ensureProjectBlueprintsLoaded).toHaveBeenCalledTimes(1);
    const items = projectsResult.structuredContent['items'] as Array<{
      architectureLayers: unknown[];
      architectureDecisions: unknown[];
      narrative: { challenge: string } | null;
    }>;
    expect(items[0].architectureLayers.length).toBeGreaterThan(0);
    expect(items[0].architectureDecisions.length).toBeGreaterThan(0);
    expect(items[0].narrative?.challenge).toBeTruthy();
  });
});
