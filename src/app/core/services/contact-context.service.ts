import { computed, effect, Injectable, inject, signal, untracked } from '@angular/core';
import {
  formatArchitectureBrief,
  resolveProjectDecision,
  resolveProjectLayer,
} from '../utils/architecture-brief';
import {
  CONTACT_INQUIRY_TOPICS,
  type ContactCorrespondenceDraft,
  type ContactDraftContext,
  type ContactInquiryTopic,
  composeCorrespondenceDraft,
  DEFAULT_CONTACT_TOPIC,
} from '../utils/contact-correspondence';
import { resolveProjectSlug } from '../utils/hash-navigation';
import { KeyboardNavigationService } from './keyboard-navigation.service';
import { LocaleService } from './locale.service';
import {
  mergeProjectWithBlueprint,
  type ProfileProjectBlueprintsMap,
  ProfileService,
} from './profile.service';

export interface ContactInquirySelection {
  projectId: string;
  layerId?: string | null;
  adrId?: string | null;
}

export interface ContactInquiryContext {
  projectId: string;
  projectSlug: string | null;
  projectName: string;
  projectCategory: string | null;
  layerId: string | null;
  layerCode: string | null;
  layerTitle: string | null;
  adrId: string | null;
  adrCode: string | null;
  adrTitle: string | null;
  briefText: string;
}

@Injectable({
  providedIn: 'root',
})
export class ContactContextService {
  private readonly profileService = inject(ProfileService);
  private readonly localeService = inject(LocaleService);
  private readonly keyboardNav = inject(KeyboardNavigationService);
  private hydratedFromHash = false;
  private hydratedTopicFromHash = false;

  readonly selection = signal<ContactInquirySelection | null>(null);
  readonly topic = signal<ContactInquiryTopic>(DEFAULT_CONTACT_TOPIC);
  readonly senderCompany = signal<string>('');
  readonly roleOrFocus = signal<string>('');
  readonly customNote = signal<string>('');
  readonly subjectOverride = signal<string | null>(null);
  readonly bodyOverride = signal<string | null>(null);

  readonly hasManualEdits = computed(
    () => this.subjectOverride() !== null || this.bodyOverride() !== null
  );
  readonly hasDraftContext = computed(() =>
    Boolean(this.senderCompany().trim() || this.roleOrFocus().trim() || this.customNote().trim())
  );
  readonly isDraftModified = computed(() => this.hasManualEdits() || this.hasDraftContext());

  constructor() {
    effect(() => {
      const section = this.keyboardNav.activeHashSection?.();
      const params = this.keyboardNav.activeHashParams?.() ?? {};
      const profile = this.profileService.profile();
      const blueprints = this.getActiveBlueprints();

      if (section !== 'contact') {
        return;
      }

      const projectParam = params['project']?.trim().toLowerCase() || null;
      if (!projectParam) {
        if (this.hydratedFromHash) {
          this.hydratedFromHash = false;
          untracked(() => {
            if (this.selection() !== null) {
              this.selection.set(null);
            }
          });
        }
        this.hydrateTopicFromParams(params);
        return;
      }

      untracked(() => {
        this.requestProjectBlueprints();
      });

      if (!profile?.projects?.length) {
        return;
      }

      const foundProject = profile.projects.find(
        (item) =>
          item.slug?.toLowerCase() === projectParam ||
          resolveProjectSlug(item) === projectParam ||
          item.id.toLowerCase() === projectParam
      );

      if (!foundProject) {
        if (this.hydratedFromHash) {
          this.hydratedFromHash = false;
          untracked(() => {
            if (this.selection() !== null) {
              this.selection.set(null);
            }
          });
        }
        this.hydrateTopicFromParams(params);
        return;
      }

      const matchedProject = mergeProjectWithBlueprint(foundProject, blueprints);

      const layerParam = params['layer']?.trim().toLowerCase() || null;
      const adrParam = params['adr']?.trim().toLowerCase() || null;

      const matchedDecision = adrParam
        ? (matchedProject.decisions?.find(
            (decision) =>
              decision.code.toLowerCase() === adrParam || decision.id.toLowerCase() === adrParam
          ) ?? null)
        : null;

      const matchedLayer = layerParam
        ? (matchedProject.layers?.find(
            (layer) =>
              layer.id.toLowerCase() === layerParam || layer.code.toLowerCase() === layerParam
          ) ?? null)
        : matchedDecision
          ? (matchedProject.layers?.find(
              (layer) =>
                layer.id === matchedDecision.layerId || layer.decisionId === matchedDecision.id
            ) ?? null)
          : null;

      const resolvedLayer = resolveProjectLayer(matchedProject, matchedLayer?.id ?? null);
      const resolvedAdr = resolveProjectDecision(matchedProject, {
        layerId: resolvedLayer?.id ?? null,
        adrId: matchedDecision?.id ?? null,
      });

      const nextSelection: ContactInquirySelection = {
        projectId: matchedProject.id,
        layerId: resolvedLayer?.id ?? null,
        adrId: resolvedAdr?.id ?? null,
      };

      this.hydratedFromHash = true;
      untracked(() => {
        const current = this.selection();
        if (
          current?.projectId !== nextSelection.projectId ||
          (current?.layerId ?? null) !== nextSelection.layerId ||
          (current?.adrId ?? null) !== nextSelection.adrId
        ) {
          this.selection.set(nextSelection);
        }
      });
    });
  }

  readonly context = computed<ContactInquiryContext | null>(() => {
    const selected = this.selection();
    if (!selected) {
      return null;
    }

    const profile = this.profileService.profile();
    const foundProject = profile?.projects?.find((item) => item.id === selected.projectId);
    if (!foundProject) {
      return null;
    }

    const project = mergeProjectWithBlueprint(foundProject, this.getActiveBlueprints());
    const layer = resolveProjectLayer(project, selected.layerId);
    const adr = resolveProjectDecision(project, {
      layerId: selected.layerId,
      adrId: selected.adrId,
    });
    const locale = this.localeService.locale();

    return {
      projectId: project.id,
      projectSlug: project.slug ?? null,
      projectName: project.name,
      projectCategory: project.category ?? null,
      layerId: layer?.id ?? null,
      layerCode: layer?.code ?? null,
      layerTitle: layer?.title ?? null,
      adrId: adr?.id ?? null,
      adrCode: adr?.code ?? null,
      adrTitle: adr?.title ?? null,
      briefText: formatArchitectureBrief(project, layer, adr, locale),
    };
  });

  readonly draft = computed<ContactCorrespondenceDraft>(() =>
    composeCorrespondenceDraft({
      locale: this.localeService.locale(),
      topic: this.topic(),
      inquiryContext: this.context(),
      draftContext: {
        senderCompany: this.senderCompany(),
        roleOrFocus: this.roleOrFocus(),
        customNote: this.customNote(),
      },
      subjectOverride: this.subjectOverride(),
      bodyOverride: this.bodyOverride(),
    })
  );

  setDraftSubject(subject: string): void {
    this.subjectOverride.set(subject);
  }

  setDraftBody(body: string): void {
    this.bodyOverride.set(body);
  }

  setDraftContext(partial: ContactDraftContext): void {
    if (partial.senderCompany !== undefined) {
      this.senderCompany.set(partial.senderCompany ?? '');
    }
    if (partial.roleOrFocus !== undefined) {
      this.roleOrFocus.set(partial.roleOrFocus ?? '');
    }
    if (partial.customNote !== undefined) {
      this.customNote.set(partial.customNote ?? '');
    }
  }

  clearDraftEdits(): void {
    this.senderCompany.set('');
    this.roleOrFocus.set('');
    this.customNote.set('');
    this.subjectOverride.set(null);
    this.bodyOverride.set(null);
  }

  setContext(selection: ContactInquirySelection): void {
    this.hydratedFromHash = false;
    this.requestProjectBlueprints();
    this.subjectOverride.set(null);
    this.bodyOverride.set(null);
    this.selection.set({
      projectId: selection.projectId,
      layerId: selection.layerId ?? null,
      adrId: selection.adrId ?? null,
    });
  }

  clearContext(): void {
    this.hydratedFromHash = false;
    this.subjectOverride.set(null);
    this.bodyOverride.set(null);
    this.selection.set(null);
    if (this.keyboardNav.activeHashSection?.() === 'contact') {
      this.keyboardNav.setSectionHashState?.('contact', null, null, 'replace');
    }
  }

  selectTopic(topic: ContactInquiryTopic): void {
    this.hydratedFromHash = false;
    this.hydratedTopicFromHash = false;
    this.subjectOverride.set(null);
    this.bodyOverride.set(null);
    this.selection.set(null);
    this.topic.set(topic);
    if (this.keyboardNav.activeHashSection?.() === 'contact') {
      const nextParams = topic === DEFAULT_CONTACT_TOPIC ? null : { topic };
      this.keyboardNav.setSectionHashState?.('contact', null, nextParams, 'replace');
    }
  }

  resetTopic(): void {
    this.hydratedFromHash = false;
    this.hydratedTopicFromHash = false;
    this.clearDraftEdits();
    this.selection.set(null);
    this.topic.set(DEFAULT_CONTACT_TOPIC);
    if (this.keyboardNav.activeHashSection?.() === 'contact') {
      this.keyboardNav.setSectionHashState?.('contact', null, null, 'replace');
    }
  }

  private getActiveBlueprints(): ProfileProjectBlueprintsMap | null {
    const blueprints = this.profileService.projectBlueprints?.() ?? null;
    if (!blueprints) {
      return null;
    }
    const blueprintsLocale = this.profileService.loadedBlueprintsLocale?.() ?? null;
    const profileLocale = this.profileService.loadedLocale?.() ?? null;
    if (blueprintsLocale !== null && profileLocale !== null && blueprintsLocale !== profileLocale) {
      return null;
    }
    return blueprints;
  }

  private requestProjectBlueprints(): void {
    if (this.profileService.requestProjectBlueprints) {
      this.profileService.requestProjectBlueprints();
    } else {
      void this.profileService.ensureProjectBlueprintsLoaded?.().catch(() => {
        // Inquiry context falls back gracefully to core project description
      });
    }
  }

  private hydrateTopicFromParams(params: Record<string, string>): void {
    const topicParam = params['topic']?.trim().toLowerCase() || null;
    if (!topicParam) {
      if (this.hydratedTopicFromHash) {
        this.hydratedTopicFromHash = false;
        untracked(() => {
          if (this.topic() !== DEFAULT_CONTACT_TOPIC) {
            this.topic.set(DEFAULT_CONTACT_TOPIC);
          }
        });
      }
      return;
    }

    const nextTopic: ContactInquiryTopic = CONTACT_INQUIRY_TOPICS.includes(
      topicParam as ContactInquiryTopic
    )
      ? (topicParam as ContactInquiryTopic)
      : DEFAULT_CONTACT_TOPIC;

    this.hydratedTopicFromHash = true;
    untracked(() => {
      if (this.topic() !== nextTopic) {
        this.topic.set(nextTopic);
      }
    });
  }
}
