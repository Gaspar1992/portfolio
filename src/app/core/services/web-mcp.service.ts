import { isPlatformBrowser } from '@angular/common';
import { DestroyRef, DOCUMENT, Injectable, Injector, inject, PLATFORM_ID } from '@angular/core';
import type { ProfileProject } from '../schemas/profile.schema';
import {
  buildMailtoHref,
  CONTACT_INQUIRY_TOPICS,
  type ContactInquiryTopic,
  DEFAULT_CONTACT_TOPIC,
  MAX_CONTACT_CONTEXT_FIELD_LENGTH,
  MAX_CONTACT_CUSTOM_NOTE_LENGTH,
  sanitizeDraftContextText,
} from '../utils/contact-correspondence';
import { formatSectionHash, resolveProjectSlug } from '../utils/hash-navigation';
import { getPortfolioUrl } from '../utils/portfolio-url';
import { isFeaturedProject } from '../utils/profile-curation.mjs';
import { formatLocationDisplay } from '../utils/profile-formatting.mjs';
import { isSafeHttpUrl } from '../utils/url-validation.mjs';
import { KeyboardNavigationService } from './keyboard-navigation.service';
import { LocaleService } from './locale.service';
import { mergeProjectWithBlueprint, ProfileService } from './profile.service';

const DEFAULT_CV_EN_PATH = 'cv-gaspar-rodriguez.pdf';
const DEFAULT_CV_ES_PATH = 'cv-gaspar-rodriguez-es.pdf';
const DEFAULT_GITHUB_URL = 'https://github.com/Gaspar1992';
const MAX_STRING_INPUT_LENGTH = 120;
const SAFE_EMAIL_PATTERN = /^[^\s@?&%;,<>]+@[^\s@?&%;,<>]+\.[^\s@?&%;,<>]+$/;

function hasControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) {
      return true;
    }
  }
  return false;
}

export interface WebMcpToolAnnotations {
  readOnlyHint?: boolean;
}

export interface WebMcpToolTextContent {
  type: 'text';
  text: string;
}

export interface WebMcpToolResult<T = Record<string, unknown>> {
  content: WebMcpToolTextContent[];
  structuredContent: T;
}

export interface WebMcpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations?: WebMcpToolAnnotations;
  execute: (input?: Record<string, unknown>) => Promise<WebMcpToolResult> | WebMcpToolResult;
}

export interface WebMcpToolCatalogEntry {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
  annotations: WebMcpToolAnnotations;
  readOnly: boolean;
}

export interface WebMcpModelContext {
  registerTool: (tool: WebMcpToolDefinition) => void;
  unregisterTool?: (name: string) => void;
}

type DocumentWithModelContext = Document & { modelContext?: unknown };
type NavigatorWithModelContext = Navigator & { modelContext?: unknown };

function toToolResult<T extends Record<string, unknown>>(payload: T): WebMcpToolResult<T> {
  return {
    content: [{ type: 'text', text: JSON.stringify(payload, null, 2) }],
    structuredContent: payload,
  };
}

function asPlainInput(input: unknown): Record<string, unknown> {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return {};
  }
  return input as Record<string, unknown>;
}

function getOwnProp(obj: Record<string, unknown>, key: string): unknown {
  return Object.hasOwn(obj, key) ? obj[key] : undefined;
}

const PREPARE_CONTACT_INQUIRY_ALLOWED_KEYS = new Set([
  'topic',
  'projectSlugOrId',
  'navigateToContact',
  'senderCompany',
  'roleOrFocus',
  'customNote',
]);

function readBoundedText(
  obj: Record<string, unknown>,
  key: string,
  maxLength: number,
  allowNewlines = false
): string {
  const raw = getOwnProp(obj, key);
  if (typeof raw !== 'string') {
    return '';
  }
  return sanitizeDraftContextText(raw, maxLength, allowNewlines);
}

function readBoundedString(obj: Record<string, unknown>, key: string): string {
  const raw = getOwnProp(obj, key);
  if (typeof raw !== 'string') {
    return '';
  }
  return raw.slice(0, MAX_STRING_INPUT_LENGTH).trim().toLowerCase();
}

function isContactTopic(value: unknown): value is ContactInquiryTopic {
  if (typeof value !== 'string') {
    return false;
  }
  const normalized = value.slice(0, MAX_STRING_INPUT_LENGTH).trim().toLowerCase();
  return (CONTACT_INQUIRY_TOPICS as readonly string[]).includes(normalized);
}

function sanitizeSafeEmail(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  if (!trimmed || hasControlChar(trimmed)) {
    return null;
  }
  return SAFE_EMAIL_PATTERN.test(trimmed) ? trimmed : null;
}

function sanitizeSafeHttpUrl(raw: string | null | undefined): string | null {
  if (typeof raw !== 'string') {
    return null;
  }
  const trimmed = raw.trim();
  return trimmed && isSafeHttpUrl(trimmed) ? trimmed : null;
}

function buildAbsoluteAssetUrl(baseUrl: string, assetPath: string): string {
  const base = new URL(baseUrl);
  base.search = '';
  base.hash = '';
  if (!base.pathname.endsWith('/')) {
    base.pathname = `${base.pathname}/`;
  }
  return new URL(assetPath.replace(/^\/+/, ''), base).toString();
}

function buildProjectDeepLink(portfolioUrl: string, slug: string): string {
  const url = new URL(portfolioUrl);
  url.hash = formatSectionHash('projects', slug);
  return url.toString();
}

function serializeProjectForWebMcp(
  project: ProfileProject,
  portfolioUrl: string
): Record<string, unknown> {
  const slug = resolveProjectSlug(project);

  return {
    id: project.id,
    slug,
    name: project.name,
    featured: isFeaturedProject(project),
    category: project.category ?? null,
    badge: project.badge ?? null,
    description: project.description ?? null,
    startDate: project.startDate ?? null,
    endDate: project.endDate ?? null,
    url: sanitizeSafeHttpUrl(project.url),
    deepLink: buildProjectDeepLink(portfolioUrl, slug),
    technologies: [...(project.technologies ?? [])],
    relatedSkills: [...(project.relatedSkills ?? [])],
    narrative: project.narrative
      ? {
          challenge: project.narrative.challenge,
          architecture: project.narrative.architecture,
          impact: project.narrative.impact,
        }
      : null,
    blueprintVariant: project.blueprintVariant ?? null,
    blueprintSubtitle: project.blueprintSubtitle ?? null,
    defaultLayerId: project.defaultLayerId ?? null,
    architectureLayers: (project.layers ?? []).map((layer) => ({
      id: layer.id,
      order: layer.order,
      code: layer.code,
      title: layer.title,
      subtitle: layer.subtitle,
      decisionId: layer.decisionId,
      nodes: (layer.nodes ?? []).map((node) => ({
        title: node.title,
        subtitle: node.subtitle ?? null,
        role: node.role ?? null,
        detail: node.detail ?? null,
      })),
    })),
    architectureDecisions: (project.decisions ?? []).map((decision) => ({
      id: decision.id,
      layerId: decision.layerId,
      code: decision.code,
      title: decision.title,
      context: decision.context,
      decision: decision.decision,
      tradeoff: decision.tradeoff,
      alternatives: [...(decision.alternatives ?? [])],
      evidence: decision.evidence,
      evidenceUrl: sanitizeSafeHttpUrl(decision.evidenceUrl),
    })),
    artifacts: (project.artifacts ?? []).map((artifact) => ({
      label: artifact.label,
      summary: artifact.summary,
      url: sanitizeSafeHttpUrl(artifact.url),
      specNote: artifact.specNote ?? null,
      proofBadge: artifact.proofBadge ?? null,
    })),
  };
}

function isModelContextCandidate(candidate: unknown): candidate is WebMcpModelContext {
  if (typeof candidate !== 'object' || candidate === null) {
    return false;
  }
  if (typeof Node !== 'undefined' && candidate instanceof Node) {
    return false;
  }
  if (typeof Window !== 'undefined' && candidate instanceof Window) {
    return false;
  }
  return typeof (candidate as WebMcpModelContext).registerTool === 'function';
}

@Injectable({
  providedIn: 'root',
})
export class WebMcpService {
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly profileService = inject(ProfileService);
  private readonly localeService = inject(LocaleService);
  private readonly keyboardNav = inject(KeyboardNavigationService);

  private registeredToolNames: string[] = [];
  private activeContext: WebMcpModelContext | null = null;
  private isDestroyed = false;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.isDestroyed = true;
      this.unregisterTools();
    });
  }

  /**
   * Registers WebMCP tools when the browser exposes `navigator.modelContext`
   * or `document.modelContext`. Idempotent and safe in SSR/unsupported browsers.
   */
  registerTools(): boolean {
    if (this.isDestroyed || !isPlatformBrowser(this.platformId)) {
      return false;
    }

    const modelContext = this.resolveModelContext();
    if (!modelContext) {
      return false;
    }

    if (this.registeredToolNames.length > 0 && this.activeContext === modelContext) {
      return true;
    }

    if (this.registeredToolNames.length > 0 && this.activeContext !== modelContext) {
      this.unregisterTools();
    }

    const tools = this.buildToolDefinitions();
    const registered: string[] = [];

    for (const tool of tools) {
      try {
        modelContext.registerTool(tool);
        registered.push(tool.name);
      } catch {
        // Ignore individual tool registration errors in experimental browser runtimes
      }
    }

    if (registered.length === 0) {
      return false;
    }

    this.activeContext = modelContext;
    this.registeredToolNames = registered;
    return true;
  }

  /**
   * Unregisters any previously registered WebMCP tools.
   */
  unregisterTools(): void {
    const context = this.activeContext;
    const names = this.registeredToolNames;
    this.activeContext = null;
    this.registeredToolNames = [];

    if (!context || typeof context.unregisterTool !== 'function') {
      return;
    }

    for (const name of names) {
      try {
        context.unregisterTool(name);
      } catch {
        // Best-effort cleanup
      }
    }
  }

  getRegisteredToolNames(): readonly string[] {
    return [...this.registeredToolNames];
  }

  /**
   * Reports whether the current browser exposes a valid `modelContext` runtime.
   */
  hasModelContextSupport(): boolean {
    if (this.isDestroyed || !isPlatformBrowser(this.platformId)) {
      return false;
    }
    return this.resolveModelContext() !== null;
  }

  /**
   * Returns read-only metadata for all WebMCP tools using the canonical
   * definitions from `buildToolDefinitions()` without duplicating schemas.
   */
  getToolCatalog(): readonly WebMcpToolCatalogEntry[] {
    return this.buildToolDefinitions().map((tool) => ({
      name: tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
      annotations: { ...tool.annotations },
      readOnly: tool.annotations?.readOnlyHint !== false,
    }));
  }

  /**
   * Executes a WebMCP tool by name using the canonical tool definitions.
   */
  async invokeTool(name: string, input?: Record<string, unknown>): Promise<WebMcpToolResult> {
    if (this.isDestroyed) {
      return this.inactiveResult();
    }

    const normalizedName = typeof name === 'string' ? name.trim() : '';
    const tool = this.buildToolDefinitions().find((candidate) => candidate.name === normalizedName);
    if (!tool) {
      return toToolResult({
        error: `Unknown WebMCP tool: "${normalizedName}"`,
      });
    }

    return await tool.execute(input);
  }

  private resolveModelContext(): WebMcpModelContext | null {
    try {
      const docContext = (this.document as DocumentWithModelContext)?.modelContext;
      if (isModelContextCandidate(docContext)) {
        return docContext;
      }
    } catch {
      // Guard against DOM clobbering or throwing property getters
    }

    try {
      if (typeof navigator !== 'undefined') {
        const navContext = (navigator as NavigatorWithModelContext)?.modelContext;
        if (isModelContextCandidate(navContext)) {
          return navContext;
        }
      }
    } catch {
      // Guard against privacy extensions or throwing property getters
    }

    return null;
  }

  private buildCvUrls(portfolioUrl: string): { en: string; es: string } {
    return {
      en: buildAbsoluteAssetUrl(portfolioUrl, DEFAULT_CV_EN_PATH),
      es: buildAbsoluteAssetUrl(portfolioUrl, DEFAULT_CV_ES_PATH),
    };
  }

  private buildContactChannelsPayload(): Record<string, unknown> {
    const shell = this.profileService.shell();
    const profile = this.profileService.profile();
    const portfolioUrl = getPortfolioUrl(this.localeService.locale());
    const email = sanitizeSafeEmail(profile?.contactInfo?.email ?? shell.contactInfo?.email);
    const linkedInUrl = sanitizeSafeHttpUrl(profile?.linkedInUrl ?? shell.linkedInUrl);
    const githubUrl =
      sanitizeSafeHttpUrl(profile?.contactInfo?.github ?? shell.contactInfo?.github) ??
      DEFAULT_GITHUB_URL;

    return {
      directEmailAvailable: Boolean(email),
      email,
      linkedInUrl,
      githubUrl,
      portfolioUrl,
      cvUrls: this.buildCvUrls(portfolioUrl),
      supportedTopics: [...CONTACT_INQUIRY_TOPICS],
      note: email
        ? 'Direct email is available; you can also prepare a message draft with prepare_contact_inquiry.'
        : 'Direct email is not published for privacy. Use LinkedIn or call prepare_contact_inquiry to draft a message in the correspondence desk.',
    };
  }

  private inactiveResult(): WebMcpToolResult {
    return toToolResult({ error: 'WebMCP service is no longer active.' });
  }

  private buildToolDefinitions(): WebMcpToolDefinition[] {
    return [
      {
        name: 'get_profile_summary',
        description:
          'Returns the portfolio owner summary including name, headline, value proposition, location, active locale, CV URLs, and public contact channels.',
        inputSchema: {
          type: 'object',
          properties: {},
          additionalProperties: false,
        },
        annotations: { readOnlyHint: true },
        execute: () => {
          if (this.isDestroyed) {
            return this.inactiveResult();
          }
          const shell = this.profileService.shell();
          const locale = this.localeService.locale();
          const portfolioUrl = getPortfolioUrl(locale);

          return toToolResult({
            fullName: shell.fullName,
            headline: shell.headline,
            valueProposition: shell.valueProposition ?? null,
            location: formatLocationDisplay(shell),
            locale,
            portfolioUrl,
            cvUrls: this.buildCvUrls(portfolioUrl),
            contactChannels: this.buildContactChannelsPayload(),
          });
        },
      },
      {
        name: 'get_experience',
        description:
          'Returns professional experience entries from the full portfolio profile, optionally limited to the most recent entries.',
        inputSchema: {
          type: 'object',
          properties: {
            limit: {
              type: 'integer',
              minimum: 1,
              description: 'Optional maximum number of experience entries to return.',
            },
          },
          additionalProperties: false,
        },
        annotations: { readOnlyHint: true },
        execute: async (input) => {
          if (this.isDestroyed) {
            return this.inactiveResult();
          }
          const safeInput = asPlainInput(input);
          const profile = await this.profileService.loadProfile();
          if (this.isDestroyed) {
            return this.inactiveResult();
          }

          const rawLimit = getOwnProp(safeInput, 'limit');
          const limit =
            typeof rawLimit === 'number' && Number.isFinite(rawLimit) && rawLimit >= 1
              ? Math.floor(rawLimit)
              : null;

          const allItems = profile.experience ?? [];
          const sliced = limit ? allItems.slice(0, limit) : allItems;

          return toToolResult({
            count: sliced.length,
            total: allItems.length,
            items: sliced.map((item) => ({
              id: item.id,
              title: item.title,
              company: item.company,
              location: item.location,
              startDate: item.startDate,
              endDate: item.endDate,
              isCurrent: item.isCurrent,
              summary: item.summary ?? item.description ?? null,
              skills: [...(item.skills ?? [])],
              relatedProjectIds: [...(item.relatedProjectIds ?? [])],
            })),
          });
        },
      },
      {
        name: 'get_skills',
        description:
          'Returns featured skills and the full skill list, optionally filtered by keyword/category or expert status.',
        inputSchema: {
          type: 'object',
          properties: {
            category: {
              type: 'string',
              maxLength: MAX_STRING_INPUT_LENGTH,
              description: 'Optional case-insensitive filter matched against skill names.',
            },
            expertOnly: {
              type: 'boolean',
              description: 'When true, returns only skills marked as expert.',
            },
          },
          additionalProperties: false,
        },
        annotations: { readOnlyHint: true },
        execute: async (input) => {
          if (this.isDestroyed) {
            return this.inactiveResult();
          }
          const safeInput = asPlainInput(input);
          const profile = await this.profileService.loadProfile();
          if (this.isDestroyed) {
            return this.inactiveResult();
          }

          const expertOnly = getOwnProp(safeInput, 'expertOnly') === true;
          const categoryFilter = readBoundedString(safeInput, 'category');

          const filtered = (profile.skills ?? []).filter((skill) => {
            if (expertOnly && !skill.expert) {
              return false;
            }
            if (categoryFilter && !skill.name.toLowerCase().includes(categoryFilter)) {
              return false;
            }
            return true;
          });

          return toToolResult({
            featuredSkills: [...(profile.featuredSkills ?? [])],
            count: filtered.length,
            skills: filtered.map(({ name, expert }) => ({ name, expert })),
          });
        },
      },
      {
        name: 'get_projects',
        description:
          'Returns portfolio projects including canonical #projects/<slug> deep links, narratives, architecture layers, architecture decisions (ADRs), and technical artifacts, with optional featured, skill, and slugOrId filters.',
        inputSchema: {
          type: 'object',
          properties: {
            featured: {
              type: 'boolean',
              description:
                'Optional filter to return only featured projects (true) or archive projects (false).',
            },
            skill: {
              type: 'string',
              maxLength: MAX_STRING_INPUT_LENGTH,
              description:
                'Optional case-insensitive filter matched against project technologies and related skills.',
            },
            slugOrId: {
              type: 'string',
              maxLength: MAX_STRING_INPUT_LENGTH,
              description:
                'Optional exact case-insensitive filter matched against a project slug or ID.',
            },
          },
          additionalProperties: false,
        },
        annotations: { readOnlyHint: true },
        execute: async (input) => {
          if (this.isDestroyed) {
            return this.inactiveResult();
          }
          const safeInput = asPlainInput(input);
          const [profile, blueprints] = await Promise.all([
            this.profileService.loadProfile(),
            this.profileService.ensureProjectBlueprintsLoaded?.() ?? Promise.resolve(null),
          ]);
          if (this.isDestroyed) {
            return this.inactiveResult();
          }

          const rawFeatured = getOwnProp(safeInput, 'featured');
          const featuredFilter = typeof rawFeatured === 'boolean' ? rawFeatured : null;
          const skillFilter = readBoundedString(safeInput, 'skill');
          const slugOrIdFilter = readBoundedString(safeInput, 'slugOrId');

          const allProjects = profile.projects ?? [];
          const filtered = allProjects.filter((project) => {
            if (featuredFilter !== null && isFeaturedProject(project) !== featuredFilter) {
              return false;
            }
            if (slugOrIdFilter) {
              const resolvedSlug = resolveProjectSlug(project);
              const matchesSlugOrId =
                project.slug?.trim().toLowerCase() === slugOrIdFilter ||
                resolvedSlug === slugOrIdFilter ||
                project.id.trim().toLowerCase() === slugOrIdFilter;
              if (!matchesSlugOrId) {
                return false;
              }
            }
            if (skillFilter) {
              const searchableSkills = [
                ...(project.technologies ?? []),
                ...(project.relatedSkills ?? []),
              ];
              const matchesSkill = searchableSkills.some((entry) =>
                entry.toLowerCase().includes(skillFilter)
              );
              if (!matchesSkill) {
                return false;
              }
            }
            return true;
          });

          const portfolioUrl = getPortfolioUrl(this.localeService.locale());
          return toToolResult({
            count: filtered.length,
            total: allProjects.length,
            items: filtered.map((project) =>
              serializeProjectForWebMcp(
                mergeProjectWithBlueprint(project, blueprints),
                portfolioUrl
              )
            ),
          });
        },
      },
      {
        name: 'get_contact_channels',
        description:
          'Returns public contact channels, direct email availability, CV URLs, and supported correspondence inquiry topics.',
        inputSchema: {
          type: 'object',
          properties: {},
          additionalProperties: false,
        },
        annotations: { readOnlyHint: true },
        execute: () => {
          if (this.isDestroyed) {
            return this.inactiveResult();
          }
          return toToolResult(this.buildContactChannelsPayload());
        },
      },
      {
        name: 'prepare_contact_inquiry',
        description:
          'Prepares a structured contact inquiry draft in the interactive correspondence desk for a topic (advisory, role, ai) or specific project, and optionally navigates to the #contact section.',
        inputSchema: {
          type: 'object',
          properties: {
            topic: {
              type: 'string',
              maxLength: MAX_STRING_INPUT_LENGTH,
              enum: [...CONTACT_INQUIRY_TOPICS],
              description: 'Inquiry topic template when no projectSlugOrId is supplied.',
            },
            projectSlugOrId: {
              type: 'string',
              maxLength: MAX_STRING_INPUT_LENGTH,
              description: 'Optional project slug or ID to prefill an architecture inquiry brief.',
            },
            navigateToContact: {
              type: 'boolean',
              description: 'Whether to navigate the page to the #contact section (default: true).',
            },
            senderCompany: {
              type: 'string',
              maxLength: MAX_CONTACT_CONTEXT_FIELD_LENGTH,
              description:
                'Optional sender company or organization name to interpolate into the correspondence draft.',
            },
            roleOrFocus: {
              type: 'string',
              maxLength: MAX_CONTACT_CONTEXT_FIELD_LENGTH,
              description:
                'Optional role title or focus area to interpolate into the correspondence draft.',
            },
            customNote: {
              type: 'string',
              maxLength: MAX_CONTACT_CUSTOM_NOTE_LENGTH,
              description:
                'Optional short introductory note to append to the prepared correspondence draft.',
            },
          },
          additionalProperties: false,
        },
        annotations: { readOnlyHint: false },
        execute: async (input) => {
          if (this.isDestroyed) {
            return this.inactiveResult();
          }
          const safeInput = asPlainInput(input);
          const unexpectedKeys = Object.keys(safeInput).filter(
            (key) => !PREPARE_CONTACT_INQUIRY_ALLOWED_KEYS.has(key)
          );
          if (unexpectedKeys.length > 0) {
            return toToolResult({
              error: `Unsupported parameter(s): ${unexpectedKeys.join(', ')}`,
              allowedParameters: [...PREPARE_CONTACT_INQUIRY_ALLOWED_KEYS],
            });
          }

          const rawProject = readBoundedString(safeInput, 'projectSlugOrId');
          const rawTopic = getOwnProp(safeInput, 'topic');
          const shouldNavigate = getOwnProp(safeInput, 'navigateToContact') !== false;
          const senderCompany = readBoundedText(
            safeInput,
            'senderCompany',
            MAX_CONTACT_CONTEXT_FIELD_LENGTH
          );
          const roleOrFocus = readBoundedText(
            safeInput,
            'roleOrFocus',
            MAX_CONTACT_CONTEXT_FIELD_LENGTH
          );
          const customNote = readBoundedText(
            safeInput,
            'customNote',
            MAX_CONTACT_CUSTOM_NOTE_LENGTH,
            true
          );
          let matchedProjectName: string | null = null;
          let matchedProjectSlug: string | null = null;

          const { ContactContextService } = await import('./contact-context.service');
          if (this.isDestroyed) {
            return this.inactiveResult();
          }
          const contactContext = this.injector.get(ContactContextService);

          if (rawProject) {
            const [profile] = await Promise.all([
              this.profileService.loadProfile(),
              this.profileService.ensureProjectBlueprintsLoaded?.() ?? Promise.resolve(null),
            ]);
            if (this.isDestroyed) {
              return this.inactiveResult();
            }
            const match = (profile.projects ?? []).find(
              (project) =>
                project.slug?.toLowerCase() === rawProject ||
                resolveProjectSlug(project) === rawProject ||
                project.id.toLowerCase() === rawProject
            );

            if (match) {
              matchedProjectName = match.name;
              matchedProjectSlug = resolveProjectSlug(match);
              contactContext.setContext({ projectId: match.id });
            } else {
              const fallbackTopic = isContactTopic(rawTopic)
                ? (rawTopic
                    .slice(0, MAX_STRING_INPUT_LENGTH)
                    .trim()
                    .toLowerCase() as ContactInquiryTopic)
                : DEFAULT_CONTACT_TOPIC;
              contactContext.selectTopic(fallbackTopic);
            }
          } else {
            const topic = isContactTopic(rawTopic)
              ? (rawTopic
                  .slice(0, MAX_STRING_INPUT_LENGTH)
                  .trim()
                  .toLowerCase() as ContactInquiryTopic)
              : DEFAULT_CONTACT_TOPIC;
            contactContext.selectTopic(topic);
          }

          contactContext.setDraftContext({
            senderCompany,
            roleOrFocus,
            customNote,
          });

          const activeTopic = contactContext.topic();
          const nextParams = matchedProjectSlug
            ? { project: matchedProjectSlug }
            : activeTopic !== DEFAULT_CONTACT_TOPIC
              ? { topic: activeTopic }
              : {};
          if (shouldNavigate) {
            const sections = this.keyboardNav.getAllSections();
            const contactIndex = sections.findIndex((section) => section.id === 'contact');
            if (contactIndex >= 0) {
              this.keyboardNav.navigateToSection(
                contactIndex,
                'smooth',
                undefined,
                undefined,
                'replace',
                { params: nextParams }
              );
            }
          } else if (this.keyboardNav.activeHashSection?.() === 'contact') {
            this.keyboardNav.setSectionHashState?.('contact', null, nextParams, 'replace');
          }

          const draft = contactContext.draft();
          const shell = this.profileService.shell();
          const profile = this.profileService.profile();
          const email = sanitizeSafeEmail(profile?.contactInfo?.email ?? shell.contactInfo?.email);
          const linkedInUrl = sanitizeSafeHttpUrl(profile?.linkedInUrl ?? shell.linkedInUrl);
          const mailtoHref = buildMailtoHref(email, draft.subject, draft.body);

          return toToolResult({
            source: draft.source,
            topic: draft.topic,
            projectName: matchedProjectName,
            subject: draft.subject,
            body: draft.body,
            clipboardText: draft.clipboardText,
            linkedInUrl,
            mailtoHref,
            note: mailtoHref
              ? 'Inquiry draft prepared in the correspondence desk. Review and send using the mailto link or clipboard text.'
              : 'Inquiry draft prepared in the correspondence desk. Direct email is private, so share the prepared text via LinkedIn.',
          });
        },
      },
    ];
  }
}
