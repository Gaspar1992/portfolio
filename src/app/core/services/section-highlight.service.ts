import { DestroyRef, DOCUMENT, Injectable, inject, signal } from '@angular/core';
import type { HashParamInput } from '../utils/hash-navigation';
import { resolveSkillSlug } from '../utils/skill-slug';
import { KeyboardNavigationService } from './keyboard-navigation.service';
import { ViewModeService } from './view-mode.service';

export type HighlightSection = 'experience' | 'projects' | 'certifications';

export interface HighlightTargetRequest {
  section: HighlightSection;
  itemIds: readonly string[];
  focusItemId?: string;
  skillName?: string;
  subPath?: string;
  params?: HashParamInput | null;
}

export interface SkillSelectionRequest {
  skillName: string;
  requestId: number;
}

const HIGHLIGHT_DURATION_MS = 3200;
const FOCUS_OBSERVER_TIMEOUT_MS = 2000;

@Injectable({
  providedIn: 'root',
})
export class SectionHighlightService {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly keyboardNav = inject(KeyboardNavigationService);
  private readonly viewModeService = inject(ViewModeService);

  private clearTimerId: ReturnType<typeof setTimeout> | null = null;
  private focusTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private focusObserver: MutationObserver | null = null;
  private skillSelectionRequestId = 0;

  readonly highlightedExperienceIds = signal<ReadonlySet<string>>(new Set());
  readonly highlightedProjectIds = signal<ReadonlySet<string>>(new Set());
  readonly highlightedCertificationIds = signal<ReadonlySet<string>>(new Set());
  readonly activeSkillName = signal<string | null>(null);
  readonly pendingSkillSelection = signal<SkillSelectionRequest | null>(null);

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.clearTimersAndObserver();
    });
  }

  highlightAndNavigate(request: HighlightTargetRequest): void {
    this.clearTimersAndObserver();

    const idSet = new Set(request.itemIds);
    this.activeSkillName.set(request.skillName ?? null);

    if (request.section === 'experience') {
      this.highlightedExperienceIds.set(idSet);
      this.highlightedProjectIds.set(new Set());
      this.highlightedCertificationIds.set(new Set());
    } else if (request.section === 'projects') {
      this.highlightedProjectIds.set(idSet);
      this.highlightedExperienceIds.set(new Set());
      this.highlightedCertificationIds.set(new Set());
    } else {
      this.highlightedCertificationIds.set(idSet);
      this.highlightedExperienceIds.set(new Set());
      this.highlightedProjectIds.set(new Set());
    }

    const behavior: ScrollBehavior = this.shouldUseInstantScroll() ? 'instant' : 'smooth';
    const targetItemId = request.focusItemId ?? request.itemIds[0];
    const candidateIds = targetItemId
      ? request.section === 'experience'
        ? [`experience-item-${targetItemId}`]
        : request.section === 'projects'
          ? [`project-panel-${targetItemId}`, `project-item-${targetItemId}`]
          : [`cert-item-${targetItemId}`]
      : undefined;

    this.keyboardNav.navigateToSectionById(
      request.section,
      behavior,
      candidateIds,
      'push',
      request.subPath ?? undefined,
      { focusTarget: !candidateIds, params: request.params ?? undefined }
    );

    if (candidateIds) {
      this.focusElementWhenAvailable(
        request.section,
        candidateIds,
        behavior,
        request.subPath,
        request.params
      );
    } else {
      this.scheduleHighlightClear();
    }
  }

  selectSkillAndNavigate(skillName: string): void {
    const trimmed = skillName.trim();
    if (!trimmed) return;

    this.skillSelectionRequestId += 1;
    this.pendingSkillSelection.set({
      skillName: trimmed,
      requestId: this.skillSelectionRequestId,
    });

    const behavior: ScrollBehavior = this.shouldUseInstantScroll() ? 'instant' : 'smooth';
    const skillSlug = resolveSkillSlug(trimmed) || undefined;
    this.keyboardNav.navigateToSectionById('skills', behavior, undefined, 'push', skillSlug);
  }

  clearPendingSkillSelection(): void {
    this.pendingSkillSelection.set(null);
  }

  clearHighlights(): void {
    this.clearTimersAndObserver();
    this.highlightedExperienceIds.set(new Set());
    this.highlightedProjectIds.set(new Set());
    this.highlightedCertificationIds.set(new Set());
    this.activeSkillName.set(null);
  }

  private findTargetElement(elementIds: readonly string[]): HTMLElement | null {
    for (const id of elementIds) {
      const el = this.document.getElementById(id);
      if (el) return el;
    }
    return null;
  }

  private focusElementWhenAvailable(
    section: HighlightSection,
    elementIds: readonly string[],
    behavior: ScrollBehavior,
    subPath?: string,
    params?: HashParamInput | null
  ): void {
    const existing = this.findTargetElement(elementIds);
    if (existing) {
      this.focusElement(existing);
      this.scheduleHighlightClear();
      return;
    }

    if (typeof MutationObserver === 'undefined' || !this.document.body) {
      this.scheduleHighlightClear();
      return;
    }

    this.focusObserver = new MutationObserver(() => {
      const target = this.findTargetElement(elementIds);
      if (target) {
        this.disconnectFocusObserver();
        this.keyboardNav.navigateToSectionById(
          section,
          behavior,
          target,
          subPath ? 'replace' : 'push',
          subPath ?? undefined,
          { focusTarget: false, params: params ?? undefined }
        );
        this.focusElement(target);
        this.scheduleHighlightClear();
      }
    });

    this.focusObserver.observe(this.document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['id'],
    });

    this.focusTimeoutId = setTimeout(() => {
      this.disconnectFocusObserver();
      this.scheduleHighlightClear();
    }, FOCUS_OBSERVER_TIMEOUT_MS);
  }

  private focusElement(element: HTMLElement): void {
    if (!element.hasAttribute('tabindex')) {
      element.setAttribute('tabindex', '-1');
    }
    if (typeof element.focus === 'function') {
      element.focus({ preventScroll: true });
    }
  }

  private scheduleHighlightClear(): void {
    if (this.clearTimerId !== null) {
      clearTimeout(this.clearTimerId);
    }
    this.clearTimerId = setTimeout(() => {
      this.clearHighlights();
    }, HIGHLIGHT_DURATION_MS);
  }

  private shouldUseInstantScroll(): boolean {
    return this.prefersReducedMotion() || Boolean(this.viewModeService.effectsPaused?.());
  }

  private prefersReducedMotion(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }

  private disconnectFocusObserver(): void {
    this.focusObserver?.disconnect();
    this.focusObserver = null;
    if (this.focusTimeoutId !== null) {
      clearTimeout(this.focusTimeoutId);
      this.focusTimeoutId = null;
    }
  }

  private clearTimersAndObserver(): void {
    if (this.clearTimerId !== null) {
      clearTimeout(this.clearTimerId);
      this.clearTimerId = null;
    }
    this.disconnectFocusObserver();
  }
}
