import { DestroyRef, DOCUMENT, Injectable, inject, signal } from '@angular/core';
import { KeyboardNavigationService } from './keyboard-navigation.service';

export type HighlightSection = 'experience' | 'projects';

export interface HighlightTargetRequest {
  section: HighlightSection;
  itemIds: readonly string[];
  focusItemId?: string;
  skillName?: string;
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

  private clearTimerId: ReturnType<typeof setTimeout> | null = null;
  private focusTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private focusObserver: MutationObserver | null = null;
  private skillSelectionRequestId = 0;

  readonly highlightedExperienceIds = signal<ReadonlySet<string>>(new Set());
  readonly highlightedProjectIds = signal<ReadonlySet<string>>(new Set());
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
    } else {
      this.highlightedProjectIds.set(idSet);
      this.highlightedExperienceIds.set(new Set());
    }

    const behavior: ScrollBehavior = this.prefersReducedMotion() ? 'instant' : 'smooth';
    this.keyboardNav.navigateToSectionById(request.section, behavior);

    const targetItemId = request.focusItemId ?? request.itemIds[0];
    if (targetItemId) {
      const candidateIds =
        request.section === 'experience'
          ? [`experience-item-${targetItemId}`]
          : [`project-panel-${targetItemId}`, `project-item-${targetItemId}`];
      this.focusElementWhenAvailable(candidateIds, behavior);
    }

    this.clearTimerId = setTimeout(() => {
      this.clearHighlights();
    }, HIGHLIGHT_DURATION_MS);
  }

  selectSkillAndNavigate(skillName: string): void {
    const trimmed = skillName.trim();
    if (!trimmed) return;

    this.skillSelectionRequestId += 1;
    this.pendingSkillSelection.set({
      skillName: trimmed,
      requestId: this.skillSelectionRequestId,
    });

    const behavior: ScrollBehavior = this.prefersReducedMotion() ? 'instant' : 'smooth';
    this.keyboardNav.navigateToSectionById('skills', behavior);
  }

  clearPendingSkillSelection(): void {
    this.pendingSkillSelection.set(null);
  }

  clearHighlights(): void {
    this.clearTimersAndObserver();
    this.highlightedExperienceIds.set(new Set());
    this.highlightedProjectIds.set(new Set());
    this.activeSkillName.set(null);
  }

  private findTargetElement(elementIds: readonly string[]): HTMLElement | null {
    for (const id of elementIds) {
      const el = this.document.getElementById(id);
      if (el) return el;
    }
    return null;
  }

  private focusElementWhenAvailable(elementIds: readonly string[], behavior: ScrollBehavior): void {
    const existing = this.findTargetElement(elementIds);
    if (existing) {
      this.scrollAndFocusElement(existing, behavior);
      return;
    }

    if (typeof MutationObserver === 'undefined' || !this.document.body) {
      return;
    }

    this.focusObserver = new MutationObserver(() => {
      const target = this.findTargetElement(elementIds);
      if (target) {
        this.disconnectFocusObserver();
        this.scrollAndFocusElement(target, behavior);
      }
    });

    this.focusObserver.observe(this.document.body, {
      childList: true,
      subtree: true,
    });

    this.focusTimeoutId = setTimeout(() => {
      this.disconnectFocusObserver();
    }, FOCUS_OBSERVER_TIMEOUT_MS);
  }

  private scrollAndFocusElement(element: HTMLElement, behavior: ScrollBehavior): void {
    if (typeof element.scrollIntoView === 'function') {
      element.scrollIntoView({ behavior, block: 'nearest' });
    }
    if (!element.hasAttribute('tabindex')) {
      element.setAttribute('tabindex', '-1');
    }
    if (typeof element.focus === 'function') {
      element.focus({ preventScroll: true });
    }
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
