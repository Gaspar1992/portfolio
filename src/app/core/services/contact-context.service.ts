import { computed, Injectable, inject, signal } from '@angular/core';
import {
  formatArchitectureBrief,
  resolveProjectDecision,
  resolveProjectLayer,
} from '../utils/architecture-brief';
import {
  type ContactCorrespondenceDraft,
  type ContactInquiryTopic,
  composeCorrespondenceDraft,
  DEFAULT_CONTACT_TOPIC,
} from '../utils/contact-correspondence';
import { LocaleService } from './locale.service';
import { ProfileService } from './profile.service';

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

  readonly selection = signal<ContactInquirySelection | null>(null);
  readonly topic = signal<ContactInquiryTopic>(DEFAULT_CONTACT_TOPIC);

  readonly context = computed<ContactInquiryContext | null>(() => {
    const selected = this.selection();
    if (!selected) {
      return null;
    }

    const profile = this.profileService.profile();
    const project = profile?.projects?.find((item) => item.id === selected.projectId);
    if (!project) {
      return null;
    }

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
    })
  );

  setContext(selection: ContactInquirySelection): void {
    this.selection.set({
      projectId: selection.projectId,
      layerId: selection.layerId ?? null,
      adrId: selection.adrId ?? null,
    });
  }

  clearContext(): void {
    this.selection.set(null);
  }

  selectTopic(topic: ContactInquiryTopic): void {
    this.selection.set(null);
    this.topic.set(topic);
  }

  resetTopic(): void {
    this.selection.set(null);
    this.topic.set(DEFAULT_CONTACT_TOPIC);
  }
}
