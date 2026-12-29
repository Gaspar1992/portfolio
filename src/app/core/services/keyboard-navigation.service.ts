import {
  afterNextRender,
  computed,
  DestroyRef,
  DOCUMENT,
  effect,
  Injectable,
  inject,
  signal,
  untracked,
} from '@angular/core';
import {
  areHashParamsEqual,
  formatSectionHash,
  type HashParamInput,
  normalizeHashParams,
  type ParsedSectionHash,
  parseSectionHash as parseUnifiedSectionHash,
} from '../utils/hash-navigation';
import { LocaleService } from './locale.service';
import { ViewModeService } from './view-mode.service';

export interface Section {
  id: string;
  label: string;
}

export type HistoryMode = 'push' | 'replace' | 'none';

export interface NavigateToSectionOptions {
  focusTarget?: boolean;
  params?: HashParamInput | null;
}

const DESKTOP_MEDIA_QUERY = '(min-width: 1024px)';
const REDUCED_MOTION_MEDIA_QUERY = '(prefers-reduced-motion: reduce)';
const SINGLE_KEY_SHORTCUTS_STORAGE_KEY = 'portfolio_single_key_shortcuts_enabled';
const SCROLL_BOUNDARY_EPSILON = 2;
const SCROLL_SHIFT_TOLERANCE = 8;
const CINEMA_TARGET_SCROLL_PADDING_PX = 24;
const CINEMA_INTERACTIVE_INTERSECTION_RATIO = 0.25;
const PENDING_FOCUS_TIMEOUT_MS = 5000;
const FOCUSED_SECTION_RESIZE_GUARD_MS = 350;
const PENDING_NAV_TIMEOUT_MS = 1000;
const PENDING_NAV_MAX_PLACEHOLDER_WAIT_MS = 10000;
const INTERSECTION_THRESHOLDS = Array.from({ length: 21 }, (_, index) => index / 20);

const BASE_SECTION_IDS = [
  'hero',
  'about',
  'experience',
  'projects',
  'skills',
  'education',
  'certifications',
  'contact',
] as const;

const DEFERRED_SECTION_IDS: ReadonlySet<string> = new Set([
  'about',
  'experience',
  'projects',
  'skills',
  'education',
  'certifications',
  'contact',
]);

@Injectable({
  providedIn: 'root',
})
export class KeyboardNavigationService {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly localeService = inject(LocaleService);
  private readonly viewModeService = inject(ViewModeService);
  private readonly sectionElements = new Map<string, HTMLElement>();
  private readonly observedSections = new Map<string, Element>();
  private readonly observedResizeTargets = new Map<string, Element>();
  private readonly intersectionEntries = new Map<string, IntersectionObserverEntry>();
  private arrowTimerId: ReturnType<typeof setTimeout> | null = null;
  private tabFocusTimerId: ReturnType<typeof setTimeout> | null = null;
  private tabResetTimerId: ReturnType<typeof setTimeout> | null = null;
  private pendingNavSectionId: string | null = null;
  private pendingNavTimerId: ReturnType<typeof setTimeout> | null = null;
  private pendingNavStartedAt = 0;
  private pendingNavAwaitingPlaceholder = false;
  private pendingNavElement: HTMLElement | null = null;
  private pendingNavTargetElement: HTMLElement | null = null;
  private pendingNavTargetIds: readonly string[] | null = null;
  private pendingNavTargetScrollTop: number | null = null;
  private pendingNavLastScrollTop: number | null = null;
  private pendingNavDirection: 1 | -1 | 0 = 0;
  private pendingNavBehavior: ScrollBehavior | null = null;
  private pendingNavRealignRafId: number | null = null;
  private pendingFocusSectionId: string | null = null;
  private pendingFocusPlaceholderElement: HTMLElement | null = null;
  private pendingFocusTimerId: ReturnType<typeof setTimeout> | null = null;
  private overflowUpdateRafId: number | null = null;
  private initialHashRafId: number | null = null;
  private focusedSectionResizeUntil = 0;
  private focusedSectionResizeId: string | null = null;
  private focusedSectionResizeScrollTop: number | null = null;

  private readonly hasRendered = signal(false);
  private readonly isDesktopViewport = signal(this.getInitialDesktopMatch());
  private readonly isDesktopCinema = computed(
    () => this.viewModeService.mode() === 'cinema' && this.isDesktopViewport()
  );

  readonly sections = computed<Section[]>(() => {
    const labels = this.localeService.copy().sections;
    const baseSections: Section[] = BASE_SECTION_IDS.map((id) => ({
      id,
      label: labels[id],
    }));
    return this.isDesktopCinema()
      ? [...baseSections, { id: 'the-end', label: labels.theEnd }]
      : baseSections;
  });

  private readonly sectionIndexById = computed(
    () => new Map<string, number>(this.sections().map((section, index) => [section.id, index]))
  );

  currentSectionIndex = signal(0);
  isNavigatingWithKeyboard = signal(false);
  isKeyboardPanelOpen = signal(false);
  isMobileMenuOpen = signal(false);
  readonly singleKeyShortcutsEnabled = signal<boolean>(this.getInitialSingleKeyShortcutsEnabled());
  readonly activeSlideOverflowTop = signal(false);
  readonly activeSlideOverflowBottom = signal(false);
  private readonly _activeHashSection = signal<string | null>(null);
  private readonly _activeHashSubPath = signal<string | null>(null);
  private readonly _activeHashParams = signal<Readonly<Record<string, string>>>({});
  readonly activeHashSection = this._activeHashSection.asReadonly();
  readonly activeHashSubPath = this._activeHashSubPath.asReadonly();
  readonly activeHashParams = this._activeHashParams.asReadonly();
  private readonly requestedPrefetchSections = signal<ReadonlySet<string>>(new Set());
  readonly prefetchedSections = this.requestedPrefetchSections.asReadonly();

  constructor() {
    this.setupKeyboardNavigation();
    this.setupViewportMediaQuery();
    this.setupHashNavigation();

    const unregisterAfterModeRender = this.viewModeService.registerAfterModeRender?.(() => {
      this.restoreActiveSectionPosition();
    });
    if (unregisterAfterModeRender) {
      this.destroyRef.onDestroy(unregisterAfterModeRender);
    }

    this.destroyRef.onDestroy(() => {
      this.cancelScheduledActiveSlideOverflowUpdate();
    });

    afterNextRender(() => {
      this.cacheSectionElements();
      this.hasRendered.set(true);
    });

    this.destroyRef.onDestroy(() => {
      this.clearPendingNavigation();
    });

    effect(() => {
      const maxIndex = Math.max(0, this.sections().length - 1);
      if (untracked(() => this.currentSectionIndex()) > maxIndex) {
        this.currentSectionIndex.set(maxIndex);
      }
    });

    effect(() => {
      if (!this.isDesktopCinema()) return;
      const currentIndex = this.currentSectionIndex();
      if (currentIndex <= 0) return;
      const nextSection = this.sections()[currentIndex + 1];
      if (nextSection) {
        untracked(() => this.requestSectionPrefetch(nextSection.id));
      }
    });

    effect(() => {
      this.viewModeService.cinemaStylesLoaded?.();
      this.isDesktopCinema();
      if (!this.hasRendered()) return;
      untracked(() => {
        this.syncCinemaSlideInertState();
        this.scheduleActiveSlideOverflowUpdate();
      });
    });

    let previousIsDesktop: boolean | null = null;
    effect((onCleanup) => {
      if (!this.hasRendered()) return;

      const mode = this.viewModeService.mode();
      const isDesktop = this.isDesktopViewport();
      const activeSections = this.sections();

      const { observer, mutationObserver, resizeObserver, viewportScrollCleanup } = untracked(
        () => {
          const maxIndex = Math.max(0, activeSections.length - 1);
          if (this.currentSectionIndex() > maxIndex) {
            this.currentSectionIndex.set(maxIndex);
          }

          const observers = this.createScrollObserver(mode, isDesktop);
          this.scheduleActiveSlideOverflowUpdate();
          return observers;
        }
      );

      let breakpointRestoreRafId: number | null = null;
      if (previousIsDesktop !== null && previousIsDesktop !== isDesktop) {
        const currentSection = untracked(() => this.getCurrentSection());
        if (currentSection) {
          this.setPendingNavigation(currentSection.id);
        }
        if (typeof requestAnimationFrame === 'function') {
          breakpointRestoreRafId = requestAnimationFrame(() => {
            breakpointRestoreRafId = null;
            this.restoreActiveSectionPosition();
          });
        } else {
          this.restoreActiveSectionPosition();
        }
      }
      previousIsDesktop = isDesktop;

      onCleanup(() => {
        if (breakpointRestoreRafId !== null && typeof cancelAnimationFrame === 'function') {
          cancelAnimationFrame(breakpointRestoreRafId);
        }
        this.cancelScheduledActiveSlideOverflowUpdate();
        observer?.disconnect();
        mutationObserver?.disconnect();
        resizeObserver?.disconnect();
        viewportScrollCleanup?.();
        this.observedSections.clear();
        this.observedResizeTargets.clear();
        this.intersectionEntries.clear();
        this.clearPendingNavigation();
        this.clearPendingFocus();
        this.activeSlideOverflowTop.set(false);
        this.activeSlideOverflowBottom.set(false);
      });
    });
  }

  requestSectionPrefetch(sectionId: string): void {
    if (!DEFERRED_SECTION_IDS.has(sectionId)) {
      return;
    }
    const current = this.requestedPrefetchSections();
    if (current.has(sectionId)) {
      return;
    }
    const next = new Set(current);
    next.add(sectionId);
    this.requestedPrefetchSections.set(next);
  }

  shouldPrefetchSection(sectionId: string): boolean {
    return this.requestedPrefetchSections().has(sectionId);
  }

  setSingleKeyShortcutsEnabled(enabled: boolean): void {
    this.singleKeyShortcutsEnabled.set(enabled);
    this.writeStorage(SINGLE_KEY_SHORTCUTS_STORAGE_KEY, String(enabled));
  }

  toggleSingleKeyShortcuts(): void {
    this.setSingleKeyShortcutsEnabled(!this.singleKeyShortcutsEnabled());
  }

  private getInitialSingleKeyShortcutsEnabled(): boolean {
    return this.readStorage(SINGLE_KEY_SHORTCUTS_STORAGE_KEY) !== 'false';
  }

  private prefersReducedMotion(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return Boolean(window.matchMedia(REDUCED_MOTION_MEDIA_QUERY)?.matches);
  }

  private readStorage(key: string): string | null {
    try {
      if (
        typeof window !== 'undefined' &&
        window.localStorage &&
        typeof window.localStorage.getItem === 'function'
      ) {
        return window.localStorage.getItem(key);
      }
    } catch {
      // Environments where localStorage is blocked or restricted
    }
    return null;
  }

  private writeStorage(key: string, value: string): void {
    try {
      if (
        typeof window !== 'undefined' &&
        window.localStorage &&
        typeof window.localStorage.setItem === 'function'
      ) {
        window.localStorage.setItem(key, value);
      }
    } catch {
      // Ignore private/restricted storage errors
    }
  }

  private isSectionPlaceholder(sectionId: string): boolean {
    const element = this.getSectionElement(sectionId);
    if (!element) {
      return false;
    }
    if (element.classList?.contains('section-placeholder')) {
      return true;
    }
    if (typeof element.closest === 'function' && element.closest('.section-placeholder')) {
      return true;
    }
    return false;
  }

  private schedulePendingNavigationCleanup(): void {
    if (this.pendingNavTimerId !== null) {
      clearTimeout(this.pendingNavTimerId);
      this.pendingNavTimerId = null;
    }
    this.pendingNavTimerId = setTimeout(() => {
      this.pendingNavTimerId = null;
      if (
        this.pendingNavSectionId &&
        this.isSectionPlaceholder(this.pendingNavSectionId) &&
        Date.now() - this.pendingNavStartedAt < PENDING_NAV_MAX_PLACEHOLDER_WAIT_MS
      ) {
        this.pendingNavAwaitingPlaceholder = true;
        this.schedulePendingNavigationCleanup();
        return;
      }
      this.clearPendingNavigation();
      this.syncCinemaSlideInertState();
    }, PENDING_NAV_TIMEOUT_MS);
  }

  private setPendingFocus(sectionId: string, placeholderElement: HTMLElement | null): void {
    this.clearPendingFocus();
    this.pendingFocusSectionId = sectionId;
    this.pendingFocusPlaceholderElement = placeholderElement;
    this.pendingFocusTimerId = setTimeout(() => {
      this.clearPendingFocus();
    }, PENDING_FOCUS_TIMEOUT_MS);
  }

  private clearPendingFocus(): void {
    if (this.pendingFocusTimerId !== null) {
      clearTimeout(this.pendingFocusTimerId);
      this.pendingFocusTimerId = null;
    }
    this.pendingFocusSectionId = null;
    this.pendingFocusPlaceholderElement = null;
  }

  private setPendingNavigation(sectionId: string, target?: HTMLElement | readonly string[]): void {
    this.clearPendingNavigation();
    this.pendingNavSectionId = sectionId;
    this.pendingNavStartedAt = Date.now();
    this.pendingNavAwaitingPlaceholder = this.isSectionPlaceholder(sectionId);
    if (Array.isArray(target)) {
      this.pendingNavTargetIds = target;
    } else if (target) {
      const targetElement = target as HTMLElement;
      this.pendingNavTargetElement = targetElement;
      if (targetElement.id) {
        this.pendingNavTargetIds = [targetElement.id];
      }
    }
    this.schedulePendingNavigationCleanup();
  }

  private clearPendingNavigation(): void {
    if (this.pendingNavTimerId !== null) {
      clearTimeout(this.pendingNavTimerId);
      this.pendingNavTimerId = null;
    }
    if (this.pendingNavRealignRafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.pendingNavRealignRafId);
      this.pendingNavRealignRafId = null;
    }
    this.pendingNavSectionId = null;
    this.pendingNavStartedAt = 0;
    this.pendingNavAwaitingPlaceholder = false;
    this.pendingNavElement = null;
    this.pendingNavTargetElement = null;
    this.pendingNavTargetIds = null;
    this.pendingNavTargetScrollTop = null;
    this.pendingNavLastScrollTop = null;
    this.pendingNavDirection = 0;
    this.pendingNavBehavior = null;
  }

  private restoreActiveSectionPosition(): void {
    const activeSections = this.sections();
    const maxIndex = Math.max(0, activeSections.length - 1);
    const targetIndex = Math.min(this.currentSectionIndex(), maxIndex);

    if (targetIndex !== this.currentSectionIndex()) {
      this.currentSectionIndex.set(targetIndex);
    }

    const activeSection = activeSections[targetIndex];
    if (!activeSection) return;

    this.setPendingNavigation(activeSection.id);
    this.scrollToSectionElement(activeSection.id, 'instant');
    this.syncCinemaSlideInertState();
    this.scheduleActiveSlideOverflowUpdate();
  }

  private getInitialDesktopMatch(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return window.matchMedia(DESKTOP_MEDIA_QUERY).matches;
  }

  private setupViewportMediaQuery(): void {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }

    const mediaQuery = window.matchMedia(DESKTOP_MEDIA_QUERY);
    this.isDesktopViewport.set(mediaQuery.matches);

    const handleChange = (event: MediaQueryListEvent) => {
      this.isDesktopViewport.set(event.matches);
    };

    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleChange);
      this.destroyRef.onDestroy(() => {
        mediaQuery.removeEventListener('change', handleChange);
      });
    }
  }

  private setupKeyboardNavigation(): void {
    if (typeof window === 'undefined') return;

    const handleKeyDown = (event: KeyboardEvent) => {
      // Handle Tab for intra-section navigation
      if (event.key === 'Tab') {
        this.clearPendingFocus();
        this.isNavigatingWithKeyboard.set(true);
        // Let default Tab behavior work, but show indicator
        if (this.tabFocusTimerId !== null) {
          clearTimeout(this.tabFocusTimerId);
        }
        this.tabFocusTimerId = setTimeout(() => {
          this.updateCurrentSectionFromFocus();
          this.tabFocusTimerId = null;
        }, 0);

        if (this.tabResetTimerId !== null) {
          clearTimeout(this.tabResetTimerId);
        }
        this.tabResetTimerId = setTimeout(() => {
          this.isNavigatingWithKeyboard.set(false);
          this.tabResetTimerId = null;
        }, 500);
        return;
      }

      if (event.ctrlKey || event.metaKey || event.altKey) {
        return;
      }

      if (this.isEditableTarget(event.target)) {
        return;
      }

      if (this.isMobileMenuOpen()) {
        return;
      }

      const singleKeyEnabled = this.singleKeyShortcutsEnabled();

      // Handle global shortcuts panel toggle (single-character shortcut)
      if (event.key === '?') {
        if (!singleKeyEnabled) {
          return;
        }
        event.preventDefault();
        this.isKeyboardPanelOpen.update((open) => !open);
        return;
      }

      if (this.isKeyboardPanelOpen()) {
        return;
      }

      // Handle arrow keys for section navigation when container/slide cannot scroll natively
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        const direction = event.key === 'ArrowDown' ? 1 : -1;
        if (this.canScrollVertically(event.target, direction)) {
          return;
        }

        event.preventDefault();
        this.triggerKeyboardNavigation(() => {
          if (direction === 1) {
            this.navigateToNext();
          } else {
            this.navigateToPrevious();
          }
        });
        return;
      }

      // Handle Home / End for first and last section
      if (event.key === 'Home') {
        event.preventDefault();
        this.triggerKeyboardNavigation(() => this.navigateToSection(0));
        return;
      }

      if (event.key === 'End') {
        event.preventDefault();
        this.triggerKeyboardNavigation(() => this.navigateToSection(this.sections().length - 1));
        return;
      }

      if (!singleKeyEnabled) {
        return;
      }

      // Handle direct section jump keys 1-N (1-9 in Desktop Cinema Mode, 1-8 otherwise)
      const activeSectionCount = this.sections().length;
      if (event.key >= '1' && event.key <= String(Math.min(activeSectionCount, 9))) {
        const targetIndex = Number(event.key) - 1;
        event.preventDefault();
        this.triggerKeyboardNavigation(() => this.navigateToSection(targetIndex));
        return;
      }

      // Handle global projection controls
      const lowerKey = event.key.toLowerCase();
      if (lowerKey === 'c') {
        if (!this.isDesktopViewport()) {
          return;
        }
        event.preventDefault();
        this.viewModeService.toggleMode();
        return;
      }

      if (lowerKey === 't') {
        event.preventDefault();
        this.viewModeService.toggleTheme();
        return;
      }

      if (lowerKey === 'p') {
        event.preventDefault();
        this.viewModeService.toggleEffects();
      }
    };

    const handleFocusIn = (event: FocusEvent) => {
      if (!this.pendingFocusSectionId) return;
      const target = event.target as Node | null;
      if (target && target !== this.pendingFocusPlaceholderElement) {
        this.clearPendingFocus();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    const hasDocFocusIn = typeof this.document?.addEventListener === 'function';
    if (hasDocFocusIn) {
      this.document.addEventListener('focusin', handleFocusIn);
    }

    this.destroyRef.onDestroy(() => {
      window.removeEventListener('keydown', handleKeyDown);
      if (hasDocFocusIn && typeof this.document?.removeEventListener === 'function') {
        this.document.removeEventListener('focusin', handleFocusIn);
      }
      if (this.arrowTimerId !== null) clearTimeout(this.arrowTimerId);
      if (this.tabFocusTimerId !== null) clearTimeout(this.tabFocusTimerId);
      if (this.tabResetTimerId !== null) clearTimeout(this.tabResetTimerId);
      this.clearPendingFocus();
    });
  }

  private triggerKeyboardNavigation(action: () => void): void {
    this.isNavigatingWithKeyboard.set(true);
    action();

    if (this.arrowTimerId !== null) {
      clearTimeout(this.arrowTimerId);
    }
    this.arrowTimerId = setTimeout(() => {
      this.isNavigatingWithKeyboard.set(false);
      this.arrowTimerId = null;
    }, 1000);
  }

  private isEditableTarget(target: EventTarget | null): boolean {
    const element = target as Partial<HTMLElement> | null;
    if (!element) return false;
    const tag = element.tagName?.toUpperCase();
    return (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      Boolean(element.isContentEditable)
    );
  }

  private isActiveCinemaViewport(
    cinemaViewport: HTMLElement | null
  ): cinemaViewport is HTMLElement {
    return Boolean(
      cinemaViewport &&
        typeof getComputedStyle === 'function' &&
        getComputedStyle(cinemaViewport).display !== 'contents' &&
        cinemaViewport.scrollHeight > cinemaViewport.clientHeight
    );
  }

  private canElementScrollInDirection(element: HTMLElement, direction: 1 | -1): boolean {
    if (element.scrollHeight <= element.clientHeight + SCROLL_BOUNDARY_EPSILON) {
      return false;
    }

    if (typeof getComputedStyle === 'function') {
      const overflowY = getComputedStyle(element).overflowY;
      if (overflowY !== 'auto' && overflowY !== 'scroll' && overflowY !== 'overlay') {
        return false;
      }
    }

    return direction === 1
      ? element.scrollTop + element.clientHeight < element.scrollHeight - SCROLL_BOUNDARY_EPSILON
      : element.scrollTop > SCROLL_BOUNDARY_EPSILON;
  }

  private canScrollVertically(target: EventTarget | null, direction: 1 | -1): boolean {
    const cinemaViewport = this.document.querySelector<HTMLElement>('.cinema-screen-viewport');

    // 1. Check any nested scrollable ancestor of the event target (excluding the cinema viewport itself)
    let current =
      target && typeof (target as HTMLElement).nodeType === 'number'
        ? (target as HTMLElement)
        : null;
    while (current && current !== this.document.body && current !== this.document.documentElement) {
      if (current !== cinemaViewport && this.canElementScrollInDirection(current, direction)) {
        return true;
      }
      current = current.parentElement;
    }

    const activeSection = this.getCurrentSection();
    const activeElement = activeSection ? this.getSectionElement(activeSection.id) : null;
    if (!activeElement) {
      return false;
    }

    // 2. Desktop Cinema Mode: check if the active slide extends beyond the visible cinema viewport
    if (this.isActiveCinemaViewport(cinemaViewport) && cinemaViewport.contains(activeElement)) {
      const targetElement =
        target && typeof (target as HTMLElement).nodeType === 'number'
          ? (target as HTMLElement)
          : null;
      const isTargetInCinemaViewport = Boolean(
        target === cinemaViewport || (targetElement && cinemaViewport.contains(targetElement))
      );
      if (!isTargetInCinemaViewport) {
        return false;
      }

      const slide =
        typeof activeElement.closest === 'function'
          ? (activeElement.closest<HTMLElement>('.cinema-slide') ?? activeElement)
          : activeElement;
      const slideTop = this.getOffsetTopRelativeTo(slide, cinemaViewport);
      const slideHeight = Math.max(slide.offsetHeight || 0, slide.scrollHeight || 0);
      if (slideHeight > cinemaViewport.clientHeight + SCROLL_BOUNDARY_EPSILON) {
        const viewportTop = cinemaViewport.scrollTop;
        const viewportBottom = viewportTop + cinemaViewport.clientHeight;
        const slideBottom = slideTop + slideHeight;
        return direction === 1
          ? viewportBottom < slideBottom - SCROLL_BOUNDARY_EPSILON
          : viewportTop > slideTop + SCROLL_BOUNDARY_EPSILON;
      }
      return false;
    }

    // 3. Classic / Mobile Mode: check if the active section extends beyond the window viewport
    if (
      typeof activeElement.getBoundingClientRect === 'function' &&
      typeof window !== 'undefined'
    ) {
      const rect = activeElement.getBoundingClientRect();
      const viewportHeight = window.innerHeight || 0;
      if (viewportHeight > 0 && rect.height > viewportHeight + SCROLL_BOUNDARY_EPSILON) {
        return direction === 1
          ? rect.bottom > viewportHeight + SCROLL_BOUNDARY_EPSILON
          : rect.top < -SCROLL_BOUNDARY_EPSILON;
      }
    }

    return false;
  }

  private cacheSectionElements(): void {
    this.sections().forEach((section) => {
      const element = this.document.getElementById(section.id);
      if (element?.isConnected) {
        this.sectionElements.set(section.id, element);
      }
    });
  }

  private getSectionElement(id: string): HTMLElement | null {
    const cached = this.sectionElements.get(id);
    if (cached?.isConnected) {
      return cached;
    }

    const element = this.document.getElementById(id);
    if (element) {
      if (element.isConnected) {
        this.sectionElements.set(id, element);
      } else {
        this.sectionElements.delete(id);
      }
      return element;
    }

    this.sectionElements.delete(id);
    return null;
  }

  private createScrollObserver(
    mode: 'cinema' | 'standard',
    isDesktop: boolean
  ): {
    observer: IntersectionObserver | null;
    mutationObserver: MutationObserver | null;
    resizeObserver: ResizeObserver | null;
    viewportScrollCleanup: (() => void) | null;
  } {
    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
      return {
        observer: null,
        mutationObserver: null,
        resizeObserver: null,
        viewportScrollCleanup: null,
      };
    }

    const root =
      mode === 'cinema' && isDesktop
        ? this.document.querySelector<HTMLElement>('.cinema-screen-viewport')
        : null;

    const observer = new IntersectionObserver(
      (entries) => {
        const indexMap = this.sectionIndexById();
        for (const entry of entries) {
          const sectionId = (entry.target as HTMLElement | undefined)?.id;
          if (!sectionId || !indexMap.has(sectionId)) {
            continue;
          }

          if (entry.isIntersecting) {
            this.intersectionEntries.set(sectionId, entry);
          } else {
            this.intersectionEntries.delete(sectionId);
          }
        }

        // Always keep visible slides interactive even during programmatic jumps
        if (this.isDesktopCinema()) {
          this.syncCinemaSlideInertState();
        }

        // Only update active index if not currently navigating programmatically or with keyboard
        if (this.isNavigatingWithKeyboard() || this.pendingNavSectionId !== null) return;

        this.updateCurrentSectionFromEntries();
      },
      {
        root,
        threshold: INTERSECTION_THRESHOLDS,
      }
    );

    const resizeObserver =
      mode === 'cinema' && isDesktop && typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver((entries) => {
            if (this.pendingNavSectionId !== null) {
              this.realignPendingNavigation();
            } else {
              this.handleActiveSectionResize(entries);
            }
            this.scheduleActiveSlideOverflowUpdate();
          })
        : null;

    this.observeAvailableSections(observer, resizeObserver);

    const mutationRoot =
      this.document.querySelector<HTMLElement>('.cinema-screen-viewport') ?? this.document.body;
    const mutationObserver =
      typeof MutationObserver !== 'undefined' && mutationRoot
        ? new MutationObserver((records) => {
            this.observeAvailableSections(observer, resizeObserver);
            if (this.pendingNavSectionId !== null) {
              this.realignPendingNavigation();
            } else {
              this.handleActiveSectionMutation(records);
            }
            if (this.isDesktopCinema()) {
              this.scheduleActiveSlideOverflowUpdate();
            }
          })
        : null;

    mutationObserver?.observe(mutationRoot, {
      childList: true,
      subtree: true,
    });

    let viewportScrollCleanup: (() => void) | null = null;
    if (root && typeof root.addEventListener === 'function') {
      const handleViewportScroll = () => {
        this.handlePendingNavigationViewportScroll(root);
        this.scheduleActiveSlideOverflowUpdate();
      };
      root.addEventListener('scroll', handleViewportScroll, { passive: true });
      viewportScrollCleanup = () => {
        root.removeEventListener('scroll', handleViewportScroll);
      };
    }

    return { observer, mutationObserver, resizeObserver, viewportScrollCleanup };
  }

  private observeAvailableSections(
    observer: IntersectionObserver,
    resizeObserver: ResizeObserver | null = null
  ): void {
    const activeSections = this.sections();
    const activeIds = this.sectionIndexById();
    let observedSectionsChanged = false;

    for (const [sectionId, observedEl] of this.observedSections) {
      if (!activeIds.has(sectionId)) {
        observer.unobserve(observedEl);
        this.observedSections.delete(sectionId);
        this.intersectionEntries.delete(sectionId);
        observedSectionsChanged = true;
      }
    }

    for (const [sectionId, resizeEl] of this.observedResizeTargets) {
      if (!activeIds.has(sectionId)) {
        resizeObserver?.unobserve(resizeEl);
        this.observedResizeTargets.delete(sectionId);
      }
    }

    activeSections.forEach((section) => {
      const element = this.document.getElementById(section.id);
      const previousElement = this.observedSections.get(section.id);

      if (!element) {
        if (previousElement) {
          observer.unobserve(previousElement);
          this.observedSections.delete(section.id);
          this.sectionElements.delete(section.id);
          observedSectionsChanged = true;
        }
        const previousResizeTarget = this.observedResizeTargets.get(section.id);
        if (previousResizeTarget) {
          resizeObserver?.unobserve(previousResizeTarget);
          this.observedResizeTargets.delete(section.id);
        }
        return;
      }

      if (previousElement !== element) {
        if (previousElement) {
          observer.unobserve(previousElement);
        }

        observer.observe(element);
        this.observedSections.set(section.id, element);
        this.sectionElements.set(section.id, element);
        observedSectionsChanged = true;
      }

      if (resizeObserver) {
        const resizeTarget =
          typeof element.closest === 'function'
            ? (element.closest<HTMLElement>('.cinema-slide') ?? element)
            : element;
        const previousResizeTarget = this.observedResizeTargets.get(section.id);
        if (previousResizeTarget !== resizeTarget) {
          if (previousResizeTarget) {
            resizeObserver.unobserve(previousResizeTarget);
          }
          resizeObserver.observe(resizeTarget);
          this.observedResizeTargets.set(section.id, resizeTarget);
        }
      }
    });

    if (observedSectionsChanged && this.isDesktopCinema()) {
      this.syncCinemaSlideInertState();
    }
  }

  private getCurrentViewportScrollTop(): number {
    const cinemaViewport = this.document.querySelector<HTMLElement>('.cinema-screen-viewport');
    if (this.isDesktopCinema() && this.isActiveCinemaViewport(cinemaViewport)) {
      return cinemaViewport.scrollTop;
    }
    return typeof window !== 'undefined' ? (window.scrollY ?? 0) : 0;
  }

  private recordFocusedSectionResize(sectionId: string): void {
    this.focusedSectionResizeId = sectionId;
    this.focusedSectionResizeUntil = Date.now() + FOCUSED_SECTION_RESIZE_GUARD_MS;
    this.focusedSectionResizeScrollTop = this.getCurrentViewportScrollTop();
  }

  private isWithinFocusedSectionResizeGuard(sectionId: string): boolean {
    if (this.focusedSectionResizeId !== sectionId || Date.now() > this.focusedSectionResizeUntil) {
      return false;
    }
    if (this.focusedSectionResizeScrollTop === null) {
      return true;
    }
    const currentScrollTop = this.getCurrentViewportScrollTop();
    return (
      Math.abs(currentScrollTop - this.focusedSectionResizeScrollTop) <= SCROLL_SHIFT_TOLERANCE
    );
  }

  private handleActiveSectionResize(entries: ResizeObserverEntry[]): void {
    const activeSection = this.getCurrentSection();
    if (!activeSection) return;
    const activeElement = this.getSectionElement(activeSection.id);
    if (!activeElement) return;
    const activeSlide =
      typeof activeElement.closest === 'function'
        ? (activeElement.closest<HTMLElement>('.cinema-slide') ?? activeElement)
        : activeElement;
    if (!this.slideContainsElement(activeSlide, this.document.activeElement)) return;

    const resizedActive = entries.some(
      (entry) =>
        entry.target === activeSlide ||
        entry.target === activeElement ||
        (typeof activeSlide.contains === 'function' && activeSlide.contains(entry.target))
    );

    if (resizedActive) {
      this.recordFocusedSectionResize(activeSection.id);
    }
  }

  private handleActiveSectionMutation(records: MutationRecord[]): void {
    const activeSection = this.getCurrentSection();
    if (!activeSection) return;
    const activeElement = this.getSectionElement(activeSection.id);
    if (!activeElement) return;
    const activeSlide =
      typeof activeElement.closest === 'function'
        ? (activeElement.closest<HTMLElement>('.cinema-slide') ?? activeElement)
        : activeElement;
    if (!this.slideContainsElement(activeSlide, this.document.activeElement)) return;

    const mutatedActive = records.some(
      (record) =>
        record.target === activeSlide ||
        record.target === activeElement ||
        (typeof activeSlide.contains === 'function' && activeSlide.contains(record.target))
    );

    if (mutatedActive) {
      this.recordFocusedSectionResize(activeSection.id);
    }
  }

  private slideContainsElement(slide: HTMLElement | null, target: Element | null): boolean {
    return Boolean(
      slide && target && typeof slide.contains === 'function' && slide.contains(target)
    );
  }

  private setSlideInertState(slide: HTMLElement, shouldBeInert: boolean): boolean {
    let mutated = false;
    if (Boolean(slide.inert) !== shouldBeInert) {
      slide.inert = shouldBeInert;
      mutated = true;
    }
    const hasInertAttr =
      typeof slide.hasAttribute === 'function' ? slide.hasAttribute('inert') : shouldBeInert;
    if (shouldBeInert && !hasInertAttr) {
      slide.setAttribute('inert', '');
      mutated = true;
    } else if (!shouldBeInert && hasInertAttr) {
      slide.removeAttribute('inert');
      mutated = true;
    }
    return mutated;
  }

  private cancelScheduledActiveSlideOverflowUpdate(): void {
    if (this.overflowUpdateRafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.overflowUpdateRafId);
    }
    this.overflowUpdateRafId = null;
  }

  private scheduleActiveSlideOverflowUpdate(): void {
    if (!this.isDesktopCinema()) {
      this.cancelScheduledActiveSlideOverflowUpdate();
      this.activeSlideOverflowTop.set(false);
      this.activeSlideOverflowBottom.set(false);
      return;
    }

    if (typeof requestAnimationFrame !== 'function') {
      this.updateActiveSlideOverflow();
      return;
    }

    if (this.overflowUpdateRafId !== null) {
      return;
    }

    this.overflowUpdateRafId = requestAnimationFrame(() => {
      this.overflowUpdateRafId = requestAnimationFrame(() => {
        this.overflowUpdateRafId = null;
        this.updateActiveSlideOverflow();
      });
    });
  }

  syncCinemaSlideInertState(): void {
    if (typeof this.document?.querySelectorAll !== 'function') return;
    const slides = this.document.querySelectorAll<HTMLElement>('.cinema-slide');
    if (slides.length === 0) return;

    const cinemaStylesLoaded = this.viewModeService.cinemaStylesLoaded
      ? this.viewModeService.cinemaStylesLoaded()
      : false;
    const isCinemaDesktop =
      this.viewModeService.mode() === 'cinema' && this.isDesktopViewport() && cinemaStylesLoaded;
    if (!isCinemaDesktop) {
      slides.forEach((slide) => {
        this.setSlideInertState(slide, false);
      });
      return;
    }

    const activeSection = this.getCurrentSection();
    const activeElement = activeSection ? this.getSectionElement(activeSection.id) : null;
    const activeSlide =
      activeElement && typeof activeElement.closest === 'function'
        ? activeElement.closest<HTMLElement>('.cinema-slide')
        : null;

    const isPendingNavigation = this.pendingNavSectionId !== null;
    const intersectingSlides = new Set<HTMLElement>();
    if (!isPendingNavigation) {
      for (const [sectionId, entry] of this.intersectionEntries) {
        if (
          !entry.isIntersecting ||
          (entry.intersectionRatio ?? 0) < CINEMA_INTERACTIVE_INTERSECTION_RATIO
        ) {
          continue;
        }
        const sectionEl = this.getSectionElement(sectionId) ?? (entry.target as HTMLElement | null);
        const slide =
          sectionEl && typeof sectionEl.closest === 'function'
            ? sectionEl.closest<HTMLElement>('.cinema-slide')
            : null;
        if (slide) {
          intersectingSlides.add(slide);
        }
      }
    }

    const focusedElement = this.document.activeElement;

    if (!activeSlide && intersectingSlides.size === 0) return;

    let mutated = false;
    slides.forEach((slide) => {
      const shouldStayInteractive =
        slide === activeSlide ||
        (!isPendingNavigation && intersectingSlides.has(slide)) ||
        this.slideContainsElement(slide, focusedElement);

      if (this.setSlideInertState(slide, !shouldStayInteractive)) {
        mutated = true;
      }
    });

    if (mutated && this.overflowUpdateRafId !== null) {
      this.cancelScheduledActiveSlideOverflowUpdate();
      this.scheduleActiveSlideOverflowUpdate();
    }
  }

  updateActiveSlideOverflow(): void {
    this.cancelScheduledActiveSlideOverflowUpdate();
    if (!this.isDesktopCinema()) {
      this.activeSlideOverflowTop.set(false);
      this.activeSlideOverflowBottom.set(false);
      return;
    }

    const cinemaViewport = this.document.querySelector<HTMLElement>('.cinema-screen-viewport');
    const activeSection = this.getCurrentSection();
    const activeElement = activeSection ? this.getSectionElement(activeSection.id) : null;

    if (
      !activeElement ||
      !this.isActiveCinemaViewport(cinemaViewport) ||
      !cinemaViewport.contains(activeElement)
    ) {
      this.activeSlideOverflowTop.set(false);
      this.activeSlideOverflowBottom.set(false);
      return;
    }

    const slide =
      typeof activeElement.closest === 'function'
        ? (activeElement.closest<HTMLElement>('.cinema-slide') ?? activeElement)
        : activeElement;
    const slideTop = this.getOffsetTopRelativeTo(slide, cinemaViewport);
    const slideHeight = Math.max(slide.offsetHeight || 0, slide.scrollHeight || 0);

    if (slideHeight <= cinemaViewport.clientHeight + SCROLL_BOUNDARY_EPSILON) {
      this.activeSlideOverflowTop.set(false);
      this.activeSlideOverflowBottom.set(false);
      return;
    }

    const viewportTop = cinemaViewport.scrollTop;
    const viewportBottom = viewportTop + cinemaViewport.clientHeight;
    const slideBottom = slideTop + slideHeight;

    this.activeSlideOverflowTop.set(viewportTop > slideTop + SCROLL_BOUNDARY_EPSILON);
    this.activeSlideOverflowBottom.set(viewportBottom < slideBottom - SCROLL_BOUNDARY_EPSILON);
  }

  private updateCurrentSectionFromEntries(): void {
    if (this.intersectionEntries.size === 0) return;

    const fallbackMidpoint = typeof window !== 'undefined' ? window.innerHeight / 2 : 0;

    // Ignore transient intersection shifts caused by height changes inside the currently focused section
    const currentSection = this.getCurrentSection();
    if (currentSection) {
      const currentEntry = this.intersectionEntries.get(currentSection.id);
      const currentElement = this.getSectionElement(currentSection.id);
      const currentSlide =
        currentElement && typeof currentElement.closest === 'function'
          ? (currentElement.closest<HTMLElement>('.cinema-slide') ?? currentElement)
          : currentElement;
      const focusedElement = this.document.activeElement;
      const isFocusedInCurrentSection = this.slideContainsElement(currentSlide, focusedElement);

      if (currentEntry?.isIntersecting && isFocusedInCurrentSection) {
        const rect = currentEntry.boundingClientRect;
        const rootBounds = currentEntry.rootBounds;
        const rootMidpoint =
          rootBounds && rootBounds.height > 0
            ? rootBounds.top + rootBounds.height / 2
            : fallbackMidpoint;
        const straddlesMidpoint = rect.top <= rootMidpoint && rect.bottom >= rootMidpoint;

        if (straddlesMidpoint || this.isWithinFocusedSectionResizeGuard(currentSection.id)) {
          return;
        }
      }
    }

    let midpointCandidateIndex = -1;
    let midpointCandidateTime = -1;
    let midpointCandidateRatio = -1;

    let ratioCandidateIndex = -1;
    let maxRatio = -1;
    let minDistance = Number.POSITIVE_INFINITY;

    const indexMap = this.sectionIndexById();
    for (const [sectionId, entry] of this.intersectionEntries) {
      if (!entry.isIntersecting) continue;

      const index = indexMap.get(sectionId);
      if (index === undefined) continue;

      const rect = entry.boundingClientRect;
      const rootBounds = entry.rootBounds;
      const rootMidpoint =
        rootBounds && rootBounds.height > 0
          ? rootBounds.top + rootBounds.height / 2
          : fallbackMidpoint;

      if (rect.top <= rootMidpoint && rect.bottom >= rootMidpoint) {
        const entryTime = entry.time ?? 0;
        if (
          midpointCandidateIndex === -1 ||
          entryTime > midpointCandidateTime ||
          (entryTime === midpointCandidateTime && entry.intersectionRatio > midpointCandidateRatio)
        ) {
          midpointCandidateIndex = index;
          midpointCandidateTime = entryTime;
          midpointCandidateRatio = entry.intersectionRatio;
        }
      }

      const sectionMidpoint = rect.top + rect.height / 2;
      const distance = Math.abs(sectionMidpoint - rootMidpoint);

      if (
        entry.intersectionRatio > maxRatio ||
        (entry.intersectionRatio === maxRatio && distance < minDistance)
      ) {
        maxRatio = entry.intersectionRatio;
        minDistance = distance;
        ratioCandidateIndex = index;
      }
    }

    const nextIndex = midpointCandidateIndex !== -1 ? midpointCandidateIndex : ratioCandidateIndex;
    if (nextIndex !== -1 && nextIndex !== this.currentSectionIndex()) {
      this.clearPendingFocus();
      this.currentSectionIndex.set(nextIndex);
      if (this.isDesktopCinema()) {
        this.syncCinemaSlideInertState();
        this.scheduleActiveSlideOverflowUpdate();
      }
      const nextSection = this.sections()[nextIndex];
      if (nextSection) {
        this.syncLocationHash(nextSection.id, 'replace');
      }
    }
  }

  private setHashSignals(
    sectionId: string | null,
    subPath: string | null,
    params: Readonly<Record<string, string>>
  ): void {
    if (this._activeHashSection() !== sectionId) {
      this._activeHashSection.set(sectionId);
    }
    if (this._activeHashSubPath() !== subPath) {
      this._activeHashSubPath.set(subPath);
    }
    if (!areHashParamsEqual(this._activeHashParams(), params)) {
      this._activeHashParams.set(params);
    }
  }

  private parseSectionHash(rawHash: string | undefined): ParsedSectionHash | null {
    return parseUnifiedSectionHash(rawHash);
  }

  private setupHashNavigation(): void {
    if (typeof window === 'undefined') return;

    const navigateToCurrentHash = (skipIfCurrent: boolean, focusTarget: boolean) => {
      const rawHash = window.location?.hash ?? '';
      const isEmptyHash = rawHash.replace(/^#/, '').trim().length === 0;

      let targetIndex = -1;
      let targetSectionId: string | null = null;
      let targetSubPath: string | null = null;
      let targetParams: Record<string, string> = {};

      if (isEmptyHash) {
        targetIndex = 0;
        targetSectionId = null;
        targetSubPath = null;
        targetParams = {};
      } else {
        const parsed = this.parseSectionHash(rawHash);
        if (!parsed) return;

        targetIndex = this.sections().findIndex((section) => section.id === parsed.sectionId);
        if (targetIndex === -1) return;
        targetSectionId = parsed.sectionId;
        targetSubPath = parsed.subPath;
        targetParams = parsed.params;
        this.requestSectionPrefetch(parsed.sectionId);
      }

      this.setHashSignals(targetSectionId, targetSubPath, targetParams);

      if (skipIfCurrent && this.currentSectionIndex() === targetIndex) {
        return;
      }

      this.navigateToSection(targetIndex, 'instant', targetSubPath, undefined, 'none', {
        focusTarget,
        params: targetParams,
      });
    };

    const handleHistoryNavigation = () => {
      navigateToCurrentHash(true, true);
    };

    const initialParsed = this.parseSectionHash(window.location?.hash);
    if (initialParsed && this.sectionIndexById().has(initialParsed.sectionId)) {
      this.requestSectionPrefetch(initialParsed.sectionId);
      this.setHashSignals(initialParsed.sectionId, initialParsed.subPath, initialParsed.params);
      this.setPendingNavigation(initialParsed.sectionId);
      this.initialHashRafId = requestAnimationFrame(() => {
        this.initialHashRafId = null;
        navigateToCurrentHash(false, false);
      });
    }

    window.addEventListener('hashchange', handleHistoryNavigation);
    window.addEventListener('popstate', handleHistoryNavigation);

    this.destroyRef.onDestroy(() => {
      window.removeEventListener('hashchange', handleHistoryNavigation);
      window.removeEventListener('popstate', handleHistoryNavigation);
      if (this.initialHashRafId !== null) {
        cancelAnimationFrame(this.initialHashRafId);
        this.initialHashRafId = null;
      }
    });
  }

  navigateToNext(): void {
    const nextIndex = Math.min(this.currentSectionIndex() + 1, this.sections().length - 1);
    this.navigateToSection(nextIndex);
  }

  navigateToPrevious(): void {
    const prevIndex = Math.max(this.currentSectionIndex() - 1, 0);
    this.navigateToSection(prevIndex);
  }

  private getOffsetTopRelativeTo(element: HTMLElement, container: HTMLElement): number {
    let offsetTop = 0;
    let current: HTMLElement | null = element;

    while (current && current !== container) {
      offsetTop += current.offsetTop;
      const parent = current.offsetParent as HTMLElement | null;
      if (!parent || !container.contains(parent)) {
        break;
      }
      current = parent;
    }

    return offsetTop;
  }

  private resolveSectionFocusTarget(sectionElement: HTMLElement): {
    focusEl: HTMLElement;
    isHeading: boolean;
  } {
    const heading =
      typeof sectionElement.querySelector === 'function'
        ? sectionElement.querySelector<HTMLElement>('h1, h2')
        : null;
    if (heading) {
      return { focusEl: heading, isHeading: true };
    }
    return { focusEl: sectionElement, isHeading: false };
  }

  private focusElementWithoutScroll(element: HTMLElement): void {
    if (
      typeof element.hasAttribute === 'function' &&
      typeof element.setAttribute === 'function' &&
      !element.hasAttribute('tabindex')
    ) {
      element.setAttribute('tabindex', '-1');
    }
    if (typeof element.focus === 'function') {
      element.focus({ preventScroll: true });
    }
  }

  private focusSectionTarget(sectionId: string): void {
    const sectionElement = this.getSectionElement(sectionId);
    if (!sectionElement) {
      this.setPendingFocus(sectionId, null);
      return;
    }

    const { focusEl, isHeading } = this.resolveSectionFocusTarget(sectionElement);
    if (isHeading) {
      this.clearPendingFocus();
      this.focusElementWithoutScroll(focusEl);
    } else {
      this.setPendingFocus(sectionId, sectionElement);
      this.focusElementWithoutScroll(focusEl);
    }
  }

  private canTransferPendingFocus(): boolean {
    const active = this.document.activeElement;
    return (
      !active ||
      active === this.document.body ||
      active === this.document.documentElement ||
      active === this.pendingFocusPlaceholderElement
    );
  }

  private tryCompletePendingFocus(sectionElement: HTMLElement): void {
    if (!this.pendingFocusSectionId) return;
    if (this.getCurrentSection()?.id !== this.pendingFocusSectionId) {
      this.clearPendingFocus();
      return;
    }
    if (sectionElement.id && sectionElement.id !== this.pendingFocusSectionId) return;

    if (!this.canTransferPendingFocus()) {
      this.clearPendingFocus();
      return;
    }

    const { focusEl, isHeading } = this.resolveSectionFocusTarget(sectionElement);
    if (!isHeading && sectionElement === this.pendingFocusPlaceholderElement) {
      return;
    }

    this.clearPendingFocus();
    this.focusElementWithoutScroll(focusEl);
  }

  navigateToSectionById(
    sectionId: string,
    behavior: ScrollBehavior = 'smooth',
    target?: HTMLElement | readonly string[],
    historyMode: HistoryMode = 'push',
    subPath?: string | null,
    options?: NavigateToSectionOptions
  ): boolean {
    const index = this.sectionIndexById().get(sectionId);
    if (index === undefined) return false;
    this.navigateToSection(index, behavior, subPath, target, historyMode, options);
    return true;
  }

  navigateToSection(
    index: number,
    behavior: ScrollBehavior = 'smooth',
    subPath?: string | null,
    target?: HTMLElement | readonly string[],
    historyMode: HistoryMode = 'push',
    options?: NavigateToSectionOptions
  ): void {
    const activeSections = this.sections();
    if (index < 0 || index >= activeSections.length) return;

    const section = activeSections[index];
    this.requestSectionPrefetch(section.id);
    const targetElement = this.getSectionElement(section.id);
    const targetSlide =
      targetElement && typeof targetElement.closest === 'function'
        ? (targetElement.closest<HTMLElement>('.cinema-slide') ?? targetElement)
        : targetElement;
    const focusedElement = this.document.activeElement as HTMLElement | null;
    if (
      focusedElement &&
      typeof focusedElement.blur === 'function' &&
      typeof focusedElement.closest === 'function'
    ) {
      const focusedSlide = focusedElement.closest<HTMLElement>('.cinema-slide');
      if (focusedSlide && focusedSlide !== targetSlide) {
        focusedElement.blur();
      }
    }

    this.clearPendingFocus();
    this.currentSectionIndex.set(index);
    this.syncLocationHash(section.id, historyMode, subPath, options?.params);
    this.setPendingNavigation(section.id, target);
    this.scrollToSectionElement(section.id, behavior);
    this.syncCinemaSlideInertState();
    if (options?.focusTarget ?? true) {
      this.focusSectionTarget(section.id);
    }
    this.scheduleActiveSlideOverflowUpdate();
  }

  setSectionHashState(
    sectionId: string,
    subPath: string | null = null,
    params?: HashParamInput | null,
    historyMode: HistoryMode = 'replace'
  ): void {
    const cleanSectionId = sectionId.replace(/^#/, '').trim();
    if (!cleanSectionId) return;
    const normalizedSubPath = subPath?.replace(/^\/+/, '').trim() || null;
    const normalizedParams = normalizeHashParams(params);
    this.setHashSignals(cleanSectionId, normalizedSubPath, normalizedParams);
    this.syncLocationHash(cleanSectionId, historyMode, normalizedSubPath, normalizedParams);
  }

  setSectionSubHash(sectionId: string, subPath: string | null): void {
    this.setSectionHashState(sectionId, subPath, null, 'replace');
  }

  private syncLocationHash(
    sectionId: string,
    historyMode: HistoryMode = 'replace',
    explicitSubPath?: string | null,
    explicitParams?: HashParamInput | null
  ): void {
    if (historyMode === 'none') {
      return;
    }

    if (typeof window === 'undefined' || !window.location || !window.history) {
      return;
    }

    const canPush = typeof window.history.pushState === 'function';
    const canReplace = typeof window.history.replaceState === 'function';
    if (historyMode === 'replace' && !canReplace) {
      return;
    }
    if (historyMode === 'push' && !canPush && !canReplace) {
      return;
    }

    const currentParsed = this.parseSectionHash(window.location.hash);
    const sameSection = currentParsed?.sectionId === sectionId;

    let resolvedSubPath: string | null = null;
    if (explicitSubPath !== undefined) {
      resolvedSubPath = explicitSubPath?.replace(/^\/+/, '').trim() || null;
    } else if (sameSection && currentParsed?.subPath) {
      resolvedSubPath = currentParsed.subPath;
    }

    let resolvedParams: Record<string, string> = {};
    if (explicitParams !== undefined) {
      resolvedParams = normalizeHashParams(explicitParams);
    } else if (sameSection && currentParsed) {
      resolvedParams = currentParsed.params;
    }

    this.setHashSignals(sectionId, resolvedSubPath, resolvedParams);

    const nextHash = formatSectionHash(sectionId, resolvedSubPath, resolvedParams);
    if (!nextHash || window.location.hash === nextHash) {
      return;
    }

    const pathname = window.location.pathname ?? '';
    const search = window.location.search ?? '';
    const nextUrl = `${pathname}${search}${nextHash}`;

    try {
      if (historyMode === 'push') {
        if (canPush) {
          window.history.pushState(window.history.state, '', nextUrl);
        } else if (canReplace) {
          window.history.replaceState(window.history.state, '', nextUrl);
        }
      } else if (canReplace) {
        window.history.replaceState(window.history.state, '', nextUrl);
      }
    } catch {
      // Ignore SecurityError in restricted or opaque origins
    }
  }

  private getCinemaScrollPaddingTop(cinemaViewport: HTMLElement): number {
    if (typeof getComputedStyle === 'function') {
      const parsed = Number.parseFloat(getComputedStyle(cinemaViewport).scrollPaddingTop || '');
      if (Number.isFinite(parsed) && parsed > 0) {
        return parsed;
      }
    }
    return CINEMA_TARGET_SCROLL_PADDING_PX;
  }

  private resolvePendingTargetElement(sectionElement: HTMLElement): HTMLElement | null {
    const containsTarget = (candidate: HTMLElement): boolean =>
      typeof sectionElement.contains === 'function' ? sectionElement.contains(candidate) : true;

    if (this.pendingNavTargetElement?.isConnected && containsTarget(this.pendingNavTargetElement)) {
      return this.pendingNavTargetElement;
    }

    if (this.pendingNavTargetIds) {
      for (const id of this.pendingNavTargetIds) {
        const candidate = this.document.getElementById(id);
        if (candidate?.isConnected && containsTarget(candidate)) {
          this.pendingNavTargetElement = candidate;
          return candidate;
        }
      }
    }

    return null;
  }

  private computeTargetScrollTop(
    sectionElement: HTMLElement,
    cinemaViewport: HTMLElement,
    targetElement: HTMLElement | null
  ): number {
    const slide =
      typeof sectionElement.closest === 'function'
        ? (sectionElement.closest<HTMLElement>('.cinema-slide') ?? sectionElement)
        : sectionElement;
    const slideTop = this.getOffsetTopRelativeTo(slide, cinemaViewport);
    if (
      !targetElement ||
      targetElement === sectionElement ||
      targetElement === slide ||
      !cinemaViewport.contains(targetElement)
    ) {
      return slideTop;
    }

    const targetOffsetTop = this.getOffsetTopRelativeTo(targetElement, cinemaViewport);
    const paddingTop = this.getCinemaScrollPaddingTop(cinemaViewport);
    return Math.max(slideTop, targetOffsetTop - paddingTop);
  }

  private getPendingTargetScrollTop(cinemaViewport: HTMLElement): number | null {
    if (!this.pendingNavSectionId) return null;
    const element = this.getSectionElement(this.pendingNavSectionId);
    if (!element || !cinemaViewport.contains(element)) return null;
    const targetElement = this.resolvePendingTargetElement(element);
    return this.computeTargetScrollTop(element, cinemaViewport, targetElement);
  }

  private hasScrolledAwayFromPendingTarget(
    currentScrollTop: number,
    previousTargetScrollTop: number,
    currentTargetScrollTop: number
  ): boolean {
    if (this.pendingNavLastScrollTop === null) return false;

    const previousDistanceToPreviousTarget = Math.abs(
      this.pendingNavLastScrollTop - previousTargetScrollTop
    );
    const currentDistanceToPreviousTarget = Math.abs(currentScrollTop - previousTargetScrollTop);
    const movedAwayFromPreviousTarget =
      currentDistanceToPreviousTarget > previousDistanceToPreviousTarget + SCROLL_SHIFT_TOLERANCE;

    const previousDistanceToCurrentTarget = Math.abs(
      this.pendingNavLastScrollTop - currentTargetScrollTop
    );
    const currentDistanceToCurrentTarget = Math.abs(currentScrollTop - currentTargetScrollTop);
    const movedAwayFromCurrentTarget =
      currentDistanceToCurrentTarget > previousDistanceToCurrentTarget + SCROLL_SHIFT_TOLERANCE;

    return movedAwayFromPreviousTarget && movedAwayFromCurrentTarget;
  }

  private handlePendingNavigationViewportScroll(cinemaViewport: HTMLElement): void {
    if (
      !this.pendingNavSectionId ||
      this.pendingNavTargetScrollTop === null ||
      this.pendingNavLastScrollTop === null
    ) {
      return;
    }

    const sectionElement = this.getSectionElement(this.pendingNavSectionId);
    const currentElement = sectionElement
      ? (this.resolvePendingTargetElement(sectionElement) ?? sectionElement)
      : null;
    if (
      this.pendingNavElement !== null &&
      currentElement !== null &&
      currentElement !== this.pendingNavElement
    ) {
      return;
    }

    const currentScrollTop = cinemaViewport.scrollTop;
    const currentTargetScrollTop =
      this.getPendingTargetScrollTop(cinemaViewport) ?? this.pendingNavTargetScrollTop;

    // When an instant realignment interrupts an in-flight smooth scroll, Chromium's compositor
    // can commit one residual smooth-scroll frame overshooting past the target before RAF runs.
    if (this.pendingNavRealignRafId !== null && this.pendingNavDirection !== 0) {
      const overshotInNavDirection =
        this.pendingNavDirection === 1
          ? currentScrollTop > currentTargetScrollTop
          : currentScrollTop < currentTargetScrollTop;
      if (overshotInNavDirection) {
        return;
      }
    }

    if (
      this.hasScrolledAwayFromPendingTarget(
        currentScrollTop,
        this.pendingNavTargetScrollTop,
        currentTargetScrollTop
      )
    ) {
      this.clearPendingNavigation();
      return;
    }

    this.pendingNavLastScrollTop = currentScrollTop;
  }

  private realignPendingNavigation(): void {
    if (!this.pendingNavSectionId) return;
    const element = this.getSectionElement(this.pendingNavSectionId);
    if (!element) return;

    const currentlyPlaceholder = this.isSectionPlaceholder(this.pendingNavSectionId);
    if (currentlyPlaceholder) {
      this.pendingNavAwaitingPlaceholder = true;
    } else if (this.pendingNavAwaitingPlaceholder) {
      this.pendingNavAwaitingPlaceholder = false;
      this.schedulePendingNavigationCleanup();
    }

    this.tryCompletePendingFocus(element);

    const targetElement = this.resolvePendingTargetElement(element);
    const activeNavElement = targetElement ?? element;

    const cinemaViewport = this.document.querySelector<HTMLElement>('.cinema-screen-viewport');
    if (
      this.isDesktopCinema() &&
      this.isActiveCinemaViewport(cinemaViewport) &&
      cinemaViewport.contains(element)
    ) {
      const targetScrollTop = this.computeTargetScrollTop(element, cinemaViewport, targetElement);
      const previousTargetScrollTop = this.pendingNavTargetScrollTop;
      const targetElementChanged =
        this.pendingNavElement !== null && this.pendingNavElement !== activeNavElement;

      if (
        !targetElementChanged &&
        previousTargetScrollTop !== null &&
        this.pendingNavLastScrollTop !== null
      ) {
        if (
          this.hasScrolledAwayFromPendingTarget(
            cinemaViewport.scrollTop,
            previousTargetScrollTop,
            targetScrollTop
          )
        ) {
          this.clearPendingNavigation();
          return;
        }
        this.pendingNavLastScrollTop = cinemaViewport.scrollTop;
      }

      if (
        !targetElementChanged &&
        previousTargetScrollTop !== null &&
        Math.abs(targetScrollTop - previousTargetScrollTop) <= SCROLL_BOUNDARY_EPSILON
      ) {
        return;
      }

      if (Math.abs(cinemaViewport.scrollTop - targetScrollTop) <= SCROLL_BOUNDARY_EPSILON) {
        this.pendingNavElement = activeNavElement;
        this.pendingNavTargetScrollTop = targetScrollTop;
        this.pendingNavLastScrollTop = cinemaViewport.scrollTop;
        return;
      }
    }

    this.scrollToSectionElement(this.pendingNavSectionId, 'instant');
  }

  private scrollToSectionElement(sectionId: string, behavior: ScrollBehavior): void {
    const element = this.getSectionElement(sectionId);
    if (!element) return;

    const targetElement =
      this.pendingNavSectionId === sectionId ? this.resolvePendingTargetElement(element) : null;
    const activeNavElement = targetElement ?? element;

    const resolvedBehavior: ScrollBehavior =
      behavior === 'smooth' && this.prefersReducedMotion() ? 'instant' : behavior;

    const cinemaViewport = this.document.querySelector<HTMLElement>('.cinema-screen-viewport');
    if (
      this.isDesktopCinema() &&
      this.isActiveCinemaViewport(cinemaViewport) &&
      cinemaViewport.contains(element)
    ) {
      const targetScrollTop = this.computeTargetScrollTop(element, cinemaViewport, targetElement);
      const scrollTopBefore = cinemaViewport.scrollTop;
      const wasSmoothPending =
        this.pendingNavSectionId === sectionId &&
        this.pendingNavBehavior === 'smooth' &&
        resolvedBehavior === 'instant';

      cinemaViewport.scrollTo?.({ top: targetScrollTop, behavior: resolvedBehavior });
      if (this.pendingNavSectionId === sectionId) {
        this.pendingNavElement = activeNavElement;
        this.pendingNavTargetScrollTop = targetScrollTop;
        this.pendingNavLastScrollTop = cinemaViewport.scrollTop;
        if (this.pendingNavDirection === 0 && targetScrollTop !== scrollTopBefore) {
          this.pendingNavDirection = targetScrollTop > scrollTopBefore ? 1 : -1;
        }
        this.pendingNavBehavior = resolvedBehavior;

        if (wasSmoothPending && typeof requestAnimationFrame === 'function') {
          if (this.pendingNavRealignRafId !== null && typeof cancelAnimationFrame === 'function') {
            cancelAnimationFrame(this.pendingNavRealignRafId);
          }
          this.pendingNavRealignRafId = requestAnimationFrame(() => {
            this.pendingNavRealignRafId = null;
            if (this.pendingNavSectionId !== sectionId) return;
            const liveTargetScrollTop = this.getPendingTargetScrollTop(cinemaViewport);
            if (liveTargetScrollTop === null) return;
            if (
              Math.abs(cinemaViewport.scrollTop - liveTargetScrollTop) > SCROLL_BOUNDARY_EPSILON
            ) {
              cinemaViewport.scrollTo?.({ top: liveTargetScrollTop, behavior: 'instant' });
              this.pendingNavTargetScrollTop = liveTargetScrollTop;
              this.pendingNavLastScrollTop = cinemaViewport.scrollTop;
              this.scheduleActiveSlideOverflowUpdate();
            }
          });
        }
      }
    } else {
      activeNavElement.scrollIntoView?.({ behavior: resolvedBehavior, block: 'start' });
    }
  }

  getCurrentSection(): Section | undefined {
    return this.sections()[this.currentSectionIndex()];
  }

  getAllSections(): Section[] {
    return this.sections();
  }

  getCurrentIndex(): number {
    return this.currentSectionIndex();
  }

  getTotalSections(): number {
    return this.sections().length;
  }

  updateCurrentSectionFromFocus(): void {
    const activeElement = this.document.activeElement;
    if (!activeElement) return;

    // Find which section contains the focused element
    const activeSections = this.sections();
    for (let i = 0; i < activeSections.length; i++) {
      const section = activeSections[i];
      const sectionElement = this.getSectionElement(section.id);
      if (sectionElement?.contains(activeElement)) {
        if (this.currentSectionIndex() !== i) {
          this.currentSectionIndex.set(i);
          this.syncCinemaSlideInertState();
          this.scheduleActiveSlideOverflowUpdate();
        }
        break;
      }
    }
  }
}
