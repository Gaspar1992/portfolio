import { DOCUMENT, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { LinkedInProfile, ProfileShell } from '../schemas/profile.schema';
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
      startDate: '2024-01-01',
      endDate: null,
      featured: true,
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
}) {
  const localeSignal = signal<'en' | 'es'>(options?.locale ?? 'en');
  const shellSignal = signal<ProfileShell>(options?.shell ?? mockShell);
  const profileSignal = signal<LinkedInProfile | null>(options?.profile ?? null);
  const loadProfile = vi.fn(async () => {
    const resolved = options?.profile ?? mockProfile;
    profileSignal.set(resolved);
    return resolved;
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
          loadProfile,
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
    expect(fake.registerTool).toHaveBeenCalledTimes(5);
    expect(service.getRegisteredToolNames()).toEqual([
      'get_profile_summary',
      'get_experience',
      'get_skills',
      'get_contact_channels',
      'prepare_contact_inquiry',
    ]);

    service.unregisterTools();
    expect(fake.unregisterTool).toHaveBeenCalledTimes(5);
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
    expect(fake.registerTool).toHaveBeenCalledTimes(5);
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
  });
});
