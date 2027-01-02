import {
  afterNextRender,
  computed,
  DestroyRef,
  DOCUMENT,
  effect,
  Injectable,
  InjectionToken,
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
import type {
  CinemaControllerFactory,
  CinemaNavigationController,
  CinemaNavigationHost,
} from './cinema-navigation.controller';
import type {
  KeyboardControllerFactory,
  KeyboardShortcutController,
  KeyboardShortcutHost,
} from './keyboard-shortcut.controller';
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
const PENDING_FOCUS_TIMEOUT_MS = 5000;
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
  'the-end',
]);

function createCachedLoader<T>(importer: () => Promise<T>): {
  load: () => Promise<T>;
  getCached: () => T | null;
} {
  let cached: T | null = null;
  let pending: Promise<T> | null = null;
  return {
    getCached: () => cached,
    load: () => {
      if (cached) return Promise.resolve(cached);
      if (!pending) {
        pending = importer()
          .then((value) => {
            cached = value;
            return value;
          })
          .catch((error) => {
            pending = null;
            throw error;
          });
      }
      return pending;
    },
  };
}

const defaultCinemaLoader = createCachedLoader(() =>
  import('./cinema-navigation.controller').then((m) => m.createCinemaNavigationController)
);

const defaultKeyboardLoader = createCachedLoader(() =>
  import('./keyboard-shortcut.controller').then((m) => m.createKeyboardShortcutController)
);

export const CINEMA_CONTROLLER_LOADER = new InjectionToken<() => Promise<CinemaControllerFactory>>(
  'CINEMA_CONTROLLER_LOADER',
  {
    providedIn: 'root',
    factory: () => defaultCinemaLoader.load,
  }
);

export const KEYBOARD_CONTROLLER_LOADER = new InjectionToken<
  () => Promise<KeyboardControllerFactory>
>('KEYBOARD_CONTROLLER_LOADER', {
  providedIn: 'root',
  factory: () => defaultKeyboardLoader.load,
});

@Injectable({
  providedIn: 'root',
})
export class KeyboardNavigationService {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly localeService = inject(LocaleService);
  private readonly viewModeService = inject(ViewModeService);
  private readonly cinemaControllerLoader = inject(CINEMA_CONTROLLER_LOADER);
  private readonly keyboardControllerLoader = inject(KEYBOARD_CONTROLLER_LOADER);

  private readonly sectionElements = new Map<string, HTMLElement>();
  private readonly observedSections = new Map<string, Element>();
  private readonly intersectionEntries = new Map<string, IntersectionObserverEntry>();
  private readonly pendingKeyEvents: KeyboardEvent[] = [];

  private destroyed = false;
  private cinemaController: CinemaNavigationController | null = null;
  private inFlightCinemaController: Promise<CinemaNavigationController | null> | null = null;
  private activeCinemaObserverRoot: HTMLElement | null = null;
  private pendingCinemaSync = false;
  private pendingCinemaOverflowUpdate = false;

  private keyboardController: KeyboardShortcutController | null = null;
  private inFlightKeyboardController: Promise<KeyboardShortcutController | null> | null = null;

  private pendingNavSectionId: string | null = null;
  private pendingNavTimerId: ReturnType<typeof setTimeout> | null = null;
  private pendingNavStartedAt = 0;
  private pendingNavAwaitingPlaceholder = false;
  private pendingNavTargetElement: HTMLElement | null = null;
  private pendingNavTargetIds: readonly string[] | null = null;
  private pendingWindowTargetScrollY: number | null = null;
  private pendingWindowLastScrollY: number | null = null;
  private pendingFocusSectionId: string | null = null;
  private pendingFocusPlaceholderElement: HTMLElement | null = null;
  private pendingFocusTimerId: ReturnType<typeof setTimeout> | null = null;
  private initialHashRafId: number | null = null;
  private mutationFlushRafId: number | null = null;
  private activeIntersectionObserver: IntersectionObserver | null = null;
  private activeMutationObserverDisconnect: (() => void) | null = null;
  private readonly pendingMutationRecords: MutationRecord[] = [];

  private readonly hasRendered = signal(false);
  private readonly isDesktopViewport = signal(this.getInitialDesktopMatch());
  private readonly isDesktopCinema = computed(
    () => this.viewModeService.mode() === 'cinema' && this.isDesktopViewport()
  );

  private readonly sectionIds = computed<readonly string[]>(() =>
    this.isDesktopCinema() ? [...BASE_SECTION_IDS, 'the-end'] : BASE_SECTION_IDS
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
    () => new Map<string, number>(this.sectionIds().map((id, index) => [id, index]))
  );

  currentSectionIndex = signal(0);
  isNavigatingWithKeyboard = signal(false);
  isKeyboardPanelOpen = signal(false);
  isReelIndexOpen = signal(false);
  readonly reelIndexTriggerElement = signal<HTMLElement | null>(null);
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

    if (this.isDesktopCinema()) {
      void this.ensureCinemaControllerLoaded();
    }

    const unregisterAfterModeRender = this.viewModeService.registerAfterModeRender?.(() => {
      this.restoreActiveSectionPosition();
    });
    if (unregisterAfterModeRender) {
      this.destroyRef.onDestroy(unregisterAfterModeRender);
    }

    afterNextRender(() => {
      this.cacheSectionElements();
      this.hasRendered.set(true);
    });

    this.destroyRef.onDestroy(() => {
      this.destroyed = true;
      this.pendingKeyEvents.length = 0;
      this.pendingCinemaSync = false;
      this.pendingCinemaOverflowUpdate = false;
      this.activeCinemaObserverRoot = null;
      this.cinemaController?.destroy();
      this.cinemaController = null;
      this.keyboardController?.destroy();
      this.keyboardController = null;
      this.clearPendingNavigation();
      this.cancelScheduledMutationPass();
      this.clearPendingFocus();
    });

    effect(() => {
      const maxIndex = Math.max(0, this.sectionIds().length - 1);
      if (untracked(() => this.currentSectionIndex()) > maxIndex) {
        this.currentSectionIndex.set(maxIndex);
      }
    });

    effect(() => {
      const currentIndex = this.currentSectionIndex();
      if (currentIndex <= 0) return;
      const nextSectionId = this.sectionIds()[currentIndex + 1];
      if (nextSectionId) {
        untracked(() => this.requestSectionPrefetch(nextSectionId));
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
      const activeSectionIds = this.sectionIds();

      const { observer, disconnectMutationObserver, windowScrollCleanup } = untracked(() => {
        const maxIndex = Math.max(0, activeSectionIds.length - 1);
        if (this.currentSectionIndex() > maxIndex) {
          this.currentSectionIndex.set(maxIndex);
        }

        const observers = this.createScrollObserver(mode, isDesktop);
        this.scheduleActiveSlideOverflowUpdate();
        return observers;
      });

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
        this.cancelScheduledMutationPass();
        this.activeIntersectionObserver = null;
        this.activeCinemaObserverRoot = null;
        this.pendingCinemaSync = false;
        this.pendingCinemaOverflowUpdate = false;
        this.cinemaController?.detachObservers();
        windowScrollCleanup?.();
        observer?.disconnect();
        disconnectMutationObserver();
        this.observedSections.clear();
        this.intersectionEntries.clear();
        this.clearPendingNavigation();
        this.clearPendingFocus();
        this.activeSlideOverflowTop.set(false);
        this.activeSlideOverflowBottom.set(false);
      });
    });
  }

  private createCinemaHost(): CinemaNavigationHost {
    return {
      document: this.document,
      viewMode: this.viewModeService,
      nav: this,
      isDesktopCinema: this.isDesktopCinema,
      isDesktopViewport: this.isDesktopViewport,
      sectionIndexById: this.sectionIndexById,
      intersectionEntries: this.intersectionEntries,
      getSectionElement: (id: string) => this.getSectionElement(id),
      getPendingNavSectionId: () => this.pendingNavSectionId,
      resolvePendingTargetElement: (el: HTMLElement) => this.resolvePendingTargetElement(el),
      clearPendingNavigation: () => this.clearPendingNavigation(),
      extendPendingNavigation: () => this.extendPendingNavigation(),
      realignPendingNavigation: () => this.realignPendingNavigation(),
    };
  }

  private createKeyboardHost(): KeyboardShortcutHost {
    return {
      document: this.document,
      viewMode: this.viewModeService,
      nav: this,
      isDesktopViewport: this.isDesktopViewport,
      getSectionElement: (id: string) => this.getSectionElement(id),
      clearPendingFocus: () => this.clearPendingFocus(),
      scheduleActiveSlideOverflowUpdate: () => this.scheduleActiveSlideOverflowUpdate(),
    };
  }

  private getOrCreateCachedCinemaController(): CinemaNavigationController | null {
    if (this.destroyed) {
      return null;
    }
    if (this.cinemaController) {
      return this.cinemaController;
    }
    const cachedFactory =
      this.cinemaControllerLoader === defaultCinemaLoader.load
        ? defaultCinemaLoader.getCached()
        : null;
    if (cachedFactory) {
      this.cinemaController = cachedFactory(this.createCinemaHost());
      return this.cinemaController;
    }
    return null;
  }

  private ensureCinemaControllerLoaded(): Promise<CinemaNavigationController | null> {
    if (this.destroyed) {
      return Promise.resolve(null);
    }
    const existing = this.getOrCreateCachedCinemaController();
    if (existing) {
      return Promise.resolve(existing);
    }
    if (!this.inFlightCinemaController) {
      this.inFlightCinemaController = this.cinemaControllerLoader()
        .then((factory) => {
          if (this.destroyed) {
            return null;
          }
          if (!this.cinemaController) {
            this.cinemaController = factory(this.createCinemaHost());
          }
          this.applyPendingCinemaState(this.cinemaController);
          return this.cinemaController;
        })
        .catch(() => null)
        .finally(() => {
          this.inFlightCinemaController = null;
        });
    }
    return this.inFlightCinemaController;
  }

  private applyPendingCinemaState(controller: CinemaNavigationController): void {
    if (this.destroyed) {
      return;
    }
    if (!this.isDesktopCinema()) {
      this.pendingCinemaSync = false;
      this.pendingCinemaOverflowUpdate = false;
      controller.detachObservers();
      return;
    }
    if (this.hasRendered() && this.activeCinemaObserverRoot !== null) {
      controller.attachObservers(this.activeCinemaObserverRoot);
    }
    if (this.pendingCinemaSync) {
      this.pendingCinemaSync = false;
      controller.syncCinemaSlideInertState();
    }
    if (this.pendingCinemaOverflowUpdate) {
      this.pendingCinemaOverflowUpdate = false;
      controller.scheduleActiveSlideOverflowUpdate();
    }
    if (this.pendingNavSectionId !== null) {
      this.realignPendingNavigation();
    }
  }

  private getOrCreateCachedKeyboardController(): KeyboardShortcutController | null {
    if (this.destroyed) {
      return null;
    }
    if (this.keyboardController) {
      return this.keyboardController;
    }
    const cachedFactory =
      this.keyboardControllerLoader === defaultKeyboardLoader.load
        ? defaultKeyboardLoader.getCached()
        : null;
    if (cachedFactory) {
      this.keyboardController = cachedFactory(this.createKeyboardHost());
      return this.keyboardController;
    }
    return null;
  }

  private ensureKeyboardControllerLoaded(): Promise<KeyboardShortcutController | null> {
    if (this.destroyed) {
      return Promise.resolve(null);
    }
    const existing = this.getOrCreateCachedKeyboardController();
    if (existing) {
      return Promise.resolve(existing);
    }
    if (!this.inFlightKeyboardController) {
      this.inFlightKeyboardController = this.keyboardControllerLoader()
        .then((factory) => {
          if (this.destroyed) {
            this.pendingKeyEvents.length = 0;
            return null;
          }
          if (!this.keyboardController) {
            this.keyboardController = factory(this.createKeyboardHost());
          }
          const queuedEvents = this.pendingKeyEvents.splice(0, this.pendingKeyEvents.length);
          for (const queuedEvent of queuedEvents) {
            this.keyboardController.handleKeyDown(queuedEvent);
          }
          return this.keyboardController;
        })
        .catch(() => {
          this.pendingKeyEvents.length = 0;
          return null;
        })
        .finally(() => {
          this.inFlightKeyboardController = null;
        });
    }
    return this.inFlightKeyboardController;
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
    void this.ensureKeyboardControllerLoaded();
  }

  private getInitialSingleKeyShortcutsEnabled(): boolean {
    return this.readStorage(SINGLE_KEY_SHORTCUTS_STORAGE_KEY) !== 'false';
  }

  toggleReelIndex(trigger?: HTMLElement | null): void {
    if (!this.isReelIndexOpen()) {
      this.reelIndexTriggerElement.set(trigger ?? null);
    }
    this.isReelIndexOpen.update((open) => !open);
  }

  closeReelIndex(): void {
    this.isReelIndexOpen.set(false);
  }

  private hasOtherOpenDialog(): boolean {
    const openDialog = this.document?.querySelector?.('dialog[open]');
    if (!openDialog) {
      return false;
    }
    return openDialog.id !== 'reel-index-dialog';
  }

  private shouldUseInstantScroll(): boolean {
    return this.prefersReducedMotion() || Boolean(this.viewModeService.effectsPaused?.());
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

  private isPlaceholderElement(element: Element | null): boolean {
    if (!element) {
      return false;
    }
    if (
      element.classList?.contains('section-placeholder') ||
      element.classList?.contains('section-loading')
    ) {
      return true;
    }
    if (
      typeof element.closest === 'function' &&
      element.closest('.section-placeholder, .section-loading')
    ) {
      return true;
    }
    return false;
  }

  private areAllActiveSectionsHydrated(): boolean {
    for (const sectionId of this.sectionIds()) {
      const element = this.observedSections.get(sectionId);
      if (!element?.isConnected || this.isPlaceholderElement(element)) {
        return false;
      }
    }
    return true;
  }

  private isSectionPlaceholder(sectionId: string): boolean {
    return this.isPlaceholderElement(this.getSectionElement(sectionId));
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

  private extendPendingNavigation(): void {
    if (
      !this.pendingNavSectionId ||
      Date.now() - this.pendingNavStartedAt >= PENDING_NAV_MAX_PLACEHOLDER_WAIT_MS
    ) {
      return;
    }
    this.schedulePendingNavigationCleanup();
  }

  private cancelScheduledMutationPass(): void {
    if (this.mutationFlushRafId !== null) {
      if (typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(this.mutationFlushRafId);
      }
      this.mutationFlushRafId = null;
    }
    this.pendingMutationRecords.length = 0;
  }

  private clearPendingNavigation(): void {
    const hadScheduledMutationPass = this.mutationFlushRafId !== null;
    this.cancelScheduledMutationPass();
    if (this.pendingNavTimerId !== null) {
      clearTimeout(this.pendingNavTimerId);
      this.pendingNavTimerId = null;
    }
    this.pendingNavSectionId = null;
    this.pendingNavStartedAt = 0;
    this.pendingNavAwaitingPlaceholder = false;
    this.pendingNavTargetElement = null;
    this.pendingNavTargetIds = null;
    this.pendingWindowTargetScrollY = null;
    this.pendingWindowLastScrollY = null;
    this.cinemaController?.clearPendingNavigation();
    if (hadScheduledMutationPass && !this.destroyed) {
      if (this.activeIntersectionObserver) {
        this.observeAvailableSections(this.activeIntersectionObserver);
      }
      if (this.pendingFocusSectionId !== null) {
        if (this.isDesktopCinema()) {
          this.syncCinemaSlideInertState();
        }
        const pendingFocusEl = this.getSectionElement(this.pendingFocusSectionId);
        if (pendingFocusEl) {
          this.tryCompletePendingFocus(pendingFocusEl);
        }
      }
      if (this.areAllActiveSectionsHydrated() && this.pendingFocusSectionId === null) {
        this.activeMutationObserverDisconnect?.();
      }
    }
  }

  private restoreActiveSectionPosition(): void {
    const activeSectionIds = this.sectionIds();
    const maxIndex = Math.max(0, activeSectionIds.length - 1);
    const targetIndex = Math.min(this.currentSectionIndex(), maxIndex);

    if (targetIndex !== this.currentSectionIndex()) {
      this.currentSectionIndex.set(targetIndex);
    }

    const activeSectionId = activeSectionIds[targetIndex];
    if (!activeSectionId) return;

    this.requestSectionPrefetch(activeSectionId);

    if (typeof window !== 'undefined' && window.location) {
      const currentParsed = this.parseSectionHash(window.location.hash);
      if (currentParsed && !this.sectionIndexById().has(currentParsed.sectionId)) {
        this.syncLocationHash(activeSectionId, 'replace', null, {});
      }
    }

    this.setPendingNavigation(activeSectionId);
    this.scrollToSectionElement(activeSectionId, 'instant');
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

  private isCommandPaletteShortcut(event: KeyboardEvent): boolean {
    return Boolean(
      (event.metaKey || event.ctrlKey) && !event.altKey && event.key?.toLowerCase() === 'k'
    );
  }

  private shouldLoadKeyboardControllerForEvent(event: KeyboardEvent): boolean {
    const key = event.key;
    if (!key) {
      return false;
    }
    if (key === 'Tab') {
      return true;
    }
    if (this.isCommandPaletteShortcut(event)) {
      if (this.isMobileMenuOpen() || this.isKeyboardPanelOpen()) {
        return false;
      }
      if (!this.isReelIndexOpen() && this.hasOtherOpenDialog()) {
        return false;
      }
      return true;
    }
    if (event.ctrlKey || event.metaKey || event.altKey) {
      return false;
    }
    if (key === 'Shift' || key === 'Control' || key === 'Alt' || key === 'Meta') {
      return false;
    }
    if (this.isMobileMenuOpen()) {
      return false;
    }
    const element = event.target as Partial<HTMLElement> | null;
    if (element) {
      const tag = element.tagName?.toUpperCase();
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || element.isContentEditable) {
        return false;
      }
    }
    return true;
  }

  private setupKeyboardNavigation(): void {
    if (typeof window === 'undefined') return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const controller = this.getOrCreateCachedKeyboardController();
      if (controller) {
        controller.handleKeyDown(event);
        return;
      }

      if (!this.shouldLoadKeyboardControllerForEvent(event)) {
        return;
      }

      if (this.isCommandPaletteShortcut(event)) {
        event.preventDefault();
      }

      this.pendingKeyEvents.push(event);
      void this.ensureKeyboardControllerLoaded();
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
    });
  }

  private cacheSectionElements(): void {
    this.sectionIds().forEach((sectionId) => {
      const element = this.document.getElementById(sectionId);
      if (element?.isConnected) {
        this.sectionElements.set(sectionId, element);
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
    disconnectMutationObserver: () => void;
    windowScrollCleanup: (() => void) | null;
  } {
    const noopDisconnect = () => {};
    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
      return {
        observer: null,
        disconnectMutationObserver: noopDisconnect,
        windowScrollCleanup: null,
      };
    }

    const isCinemaDesktop = mode === 'cinema' && isDesktop;
    const root = isCinemaDesktop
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

    let windowScrollCleanup: (() => void) | null = null;
    if (isCinemaDesktop) {
      this.activeCinemaObserverRoot = root;
      const cinemaCtrl = this.getOrCreateCachedCinemaController();
      if (cinemaCtrl) {
        cinemaCtrl.attachObservers(root);
      } else {
        void this.ensureCinemaControllerLoaded();
      }
    } else {
      this.activeCinemaObserverRoot = null;
      this.cinemaController?.detachObservers();
      if (typeof window.addEventListener === 'function') {
        const handleWindowScroll = () => {
          this.handlePendingWindowScroll();
        };
        window.addEventListener('scroll', handleWindowScroll, { passive: true });
        windowScrollCleanup = () => {
          window.removeEventListener('scroll', handleWindowScroll);
        };
      }
    }

    this.activeIntersectionObserver = observer;
    this.observeAvailableSections(observer);

    let mutationObserver: MutationObserver | null = null;
    let mutationObserverDisconnected = false;
    const disconnectMutationObserver = () => {
      if (!mutationObserver || mutationObserverDisconnected) {
        return;
      }
      mutationObserverDisconnected = true;
      mutationObserver.disconnect();
      if (this.activeMutationObserverDisconnect === disconnectMutationObserver) {
        this.activeMutationObserverDisconnect = null;
      }
      this.pendingMutationRecords.length = 0;
    };

    const flushMutationPass = () => {
      this.mutationFlushRafId = null;
      const batchedRecords = this.pendingMutationRecords.splice(0);
      if (this.destroyed) {
        return;
      }
      this.observeAvailableSections(observer);
      if (this.pendingNavSectionId !== null) {
        this.realignPendingNavigation();
      } else {
        if (this.pendingFocusSectionId !== null) {
          const focusSectionElement = this.getSectionElement(this.pendingFocusSectionId);
          if (focusSectionElement) {
            this.tryCompletePendingFocus(focusSectionElement);
          }
        }
        if (this.isDesktopCinema()) {
          this.cinemaController?.handleActiveSectionMutation(batchedRecords);
        }
      }
      if (this.isDesktopCinema()) {
        this.scheduleActiveSlideOverflowUpdate();
      }
      if (this.areAllActiveSectionsHydrated() && this.pendingFocusSectionId === null) {
        disconnectMutationObserver();
      }
    };

    const shouldObserveMutations =
      !this.areAllActiveSectionsHydrated() || this.pendingFocusSectionId !== null;
    const mutationRoot = shouldObserveMutations
      ? (this.document.querySelector<HTMLElement>('.cinema-screen-viewport') ?? this.document.body)
      : null;

    if (shouldObserveMutations && typeof MutationObserver !== 'undefined' && mutationRoot) {
      mutationObserver = new MutationObserver((records) => {
        if (mutationObserverDisconnected) {
          return;
        }
        if (records.length > 0) {
          this.pendingMutationRecords.push(...records);
        }
        if (typeof requestAnimationFrame !== 'function') {
          flushMutationPass();
          return;
        }
        if (this.mutationFlushRafId !== null) {
          return;
        }
        this.mutationFlushRafId = requestAnimationFrame(flushMutationPass);
      });
      this.activeMutationObserverDisconnect = disconnectMutationObserver;
      mutationObserver.observe(mutationRoot, {
        childList: true,
        subtree: true,
      });
    } else {
      this.activeMutationObserverDisconnect = null;
    }

    return { observer, disconnectMutationObserver, windowScrollCleanup };
  }

  private observeAvailableSections(observer: IntersectionObserver): void {
    const activeSectionIds = this.sectionIds();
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

    activeSectionIds.forEach((sectionId) => {
      const element = this.document.getElementById(sectionId);
      const previousElement = this.observedSections.get(sectionId);

      if (!element) {
        if (previousElement) {
          observer.unobserve(previousElement);
          this.observedSections.delete(sectionId);
          this.sectionElements.delete(sectionId);
          observedSectionsChanged = true;
        }
        return;
      }

      if (previousElement !== element) {
        if (previousElement) {
          observer.unobserve(previousElement);
        }

        observer.observe(element);
        this.observedSections.set(sectionId, element);
        this.sectionElements.set(sectionId, element);
        observedSectionsChanged = true;
      }
    });

    this.cinemaController?.observeResizeTargets();

    if (observedSectionsChanged && this.isDesktopCinema()) {
      this.syncCinemaSlideInertState();
    }
  }

  private slideContainsElement(slide: HTMLElement | null, target: Element | null): boolean {
    return Boolean(
      slide && target && typeof slide.contains === 'function' && slide.contains(target)
    );
  }

  private scheduleActiveSlideOverflowUpdate(): void {
    if (!this.isDesktopCinema()) {
      this.pendingCinemaOverflowUpdate = false;
      this.cinemaController?.cancelScheduledActiveSlideOverflowUpdate();
      this.activeSlideOverflowTop.set(false);
      this.activeSlideOverflowBottom.set(false);
      return;
    }

    const controller = this.getOrCreateCachedCinemaController();
    if (controller) {
      controller.scheduleActiveSlideOverflowUpdate();
    } else {
      this.pendingCinemaOverflowUpdate = true;
      void this.ensureCinemaControllerLoaded();
    }
  }

  syncCinemaSlideInertState(): void {
    if (this.cinemaController) {
      this.cinemaController.syncCinemaSlideInertState();
      return;
    }

    if (!this.isDesktopCinema()) {
      this.pendingCinemaSync = false;
      return;
    }

    const controller = this.getOrCreateCachedCinemaController();
    if (controller) {
      controller.syncCinemaSlideInertState();
    } else {
      this.pendingCinemaSync = true;
      void this.ensureCinemaControllerLoaded();
    }
  }

  updateActiveSlideOverflow(): void {
    if (!this.isDesktopCinema()) {
      this.pendingCinemaOverflowUpdate = false;
      this.cinemaController?.cancelScheduledActiveSlideOverflowUpdate();
      this.activeSlideOverflowTop.set(false);
      this.activeSlideOverflowBottom.set(false);
      return;
    }

    const controller = this.getOrCreateCachedCinemaController();
    if (controller) {
      controller.updateActiveSlideOverflow();
    } else {
      this.pendingCinemaOverflowUpdate = true;
      void this.ensureCinemaControllerLoaded();
    }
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

        const isAtDocumentBottom =
          !this.isDesktopCinema() &&
          typeof window !== 'undefined' &&
          this.document.documentElement.scrollHeight - (window.scrollY + window.innerHeight) <= 2;

        if (
          straddlesMidpoint ||
          isAtDocumentBottom ||
          (this.cinemaController?.isWithinFocusedSectionResizeGuard(currentSection.id) ?? false)
        ) {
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
      const nextSectionId = this.sectionIds()[nextIndex];
      if (nextSectionId) {
        this.syncLocationHash(nextSectionId, 'replace');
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

  private resolveHashSectionFallback(parsed: ParsedSectionHash): {
    sectionId: string;
    subPath: string | null;
    params: Record<string, string>;
    wasFallback: boolean;
  } {
    if (parsed.sectionId === 'the-end' && !this.isDesktopCinema()) {
      return {
        sectionId: 'contact',
        subPath: null,
        params: {},
        wasFallback: true,
      };
    }

    return {
      sectionId: parsed.sectionId,
      subPath: parsed.subPath,
      params: parsed.params,
      wasFallback: false,
    };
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
      let shouldReplaceHash = false;

      if (isEmptyHash) {
        targetIndex = 0;
        targetSectionId = null;
        targetSubPath = null;
        targetParams = {};
      } else {
        const parsed = this.parseSectionHash(rawHash);
        if (!parsed) return;

        const resolved = this.resolveHashSectionFallback(parsed);
        targetIndex = this.sectionIndexById().get(resolved.sectionId) ?? -1;
        if (targetIndex === -1) return;
        targetSectionId = resolved.sectionId;
        targetSubPath = resolved.subPath;
        targetParams = resolved.params;
        shouldReplaceHash = resolved.wasFallback;
        this.requestSectionPrefetch(resolved.sectionId);
      }

      if (shouldReplaceHash && targetSectionId) {
        this.syncLocationHash(targetSectionId, 'replace', null, {});
      } else {
        this.setHashSignals(targetSectionId, targetSubPath, targetParams);
      }

      if (skipIfCurrent && !shouldReplaceHash && this.currentSectionIndex() === targetIndex) {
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
    if (initialParsed) {
      const resolvedInitial = this.resolveHashSectionFallback(initialParsed);
      if (this.sectionIndexById().has(resolvedInitial.sectionId)) {
        this.requestSectionPrefetch(resolvedInitial.sectionId);
        if (resolvedInitial.wasFallback) {
          this.syncLocationHash(resolvedInitial.sectionId, 'replace', null, {});
        } else {
          this.setHashSignals(
            resolvedInitial.sectionId,
            resolvedInitial.subPath,
            resolvedInitial.params
          );
        }
        this.setPendingNavigation(resolvedInitial.sectionId);
        this.initialHashRafId = requestAnimationFrame(() => {
          this.initialHashRafId = null;
          navigateToCurrentHash(false, false);
        });
      }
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
    const nextIndex = Math.min(this.currentSectionIndex() + 1, this.sectionIds().length - 1);
    this.navigateToSection(nextIndex);
  }

  navigateToPrevious(): void {
    const prevIndex = Math.max(this.currentSectionIndex() - 1, 0);
    this.navigateToSection(prevIndex);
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
    if (!isHeading) {
      if (sectionElement === this.pendingFocusPlaceholderElement) {
        return;
      }
      if (this.isSectionPlaceholder(this.pendingFocusSectionId)) {
        this.pendingFocusPlaceholderElement = sectionElement;
        this.focusElementWithoutScroll(focusEl);
        return;
      }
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
    const activeSectionIds = this.sectionIds();
    if (index < 0 || index >= activeSectionIds.length) return;

    const sectionId = activeSectionIds[index];
    this.requestSectionPrefetch(sectionId);
    if (this.isDesktopCinema()) {
      this.getOrCreateCachedCinemaController()?.blurPreviousSlide(sectionId);
    }

    this.clearPendingFocus();
    this.currentSectionIndex.set(index);
    this.syncLocationHash(sectionId, historyMode, subPath, options?.params);
    this.setPendingNavigation(sectionId, target);
    this.scrollToSectionElement(sectionId, behavior);
    this.syncCinemaSlideInertState();
    if (options?.focusTarget ?? true) {
      this.focusSectionTarget(sectionId);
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

    if (this.isDesktopCinema()) {
      const cinemaCtrl = this.getOrCreateCachedCinemaController();
      if (cinemaCtrl?.realignPendingNavigation(element, targetElement, activeNavElement)) {
        return;
      }
    } else if (this.hasPendingWindowScrolledAway(activeNavElement)) {
      this.clearPendingNavigation();
      return;
    }

    this.scrollToSectionElement(this.pendingNavSectionId, 'instant');
  }

  private getWindowTargetScrollY(element: HTMLElement): number | null {
    if (typeof window === 'undefined' || typeof element.getBoundingClientRect !== 'function') {
      return null;
    }
    const scrollY = window.scrollY ?? 0;
    const rect = element.getBoundingClientRect();
    if (!Number.isFinite(rect.top)) {
      return null;
    }
    return scrollY + rect.top;
  }

  private hasPendingWindowScrolledAway(activeNavElement: HTMLElement): boolean {
    if (
      typeof window === 'undefined' ||
      this.pendingWindowTargetScrollY === null ||
      this.pendingWindowLastScrollY === null
    ) {
      return false;
    }

    const currentScrollY = window.scrollY ?? 0;
    const currentTargetScrollY =
      this.getWindowTargetScrollY(activeNavElement) ?? this.pendingWindowTargetScrollY;
    const scrollShiftTolerance = 8;

    const prevDistToPrev = Math.abs(
      this.pendingWindowLastScrollY - this.pendingWindowTargetScrollY
    );
    const currDistToPrev = Math.abs(currentScrollY - this.pendingWindowTargetScrollY);
    const movedAwayFromPrev = currDistToPrev > prevDistToPrev + scrollShiftTolerance;

    const prevDistToCurr = Math.abs(this.pendingWindowLastScrollY - currentTargetScrollY);
    const currDistToCurr = Math.abs(currentScrollY - currentTargetScrollY);
    const movedAwayFromCurr = currDistToCurr > prevDistToCurr + scrollShiftTolerance;

    if (movedAwayFromPrev && movedAwayFromCurr) {
      return true;
    }

    this.pendingWindowLastScrollY = currentScrollY;
    return false;
  }

  private handlePendingWindowScroll(): void {
    if (
      this.isDesktopCinema() ||
      !this.pendingNavSectionId ||
      this.pendingWindowTargetScrollY === null ||
      this.pendingWindowLastScrollY === null
    ) {
      return;
    }

    const element = this.getSectionElement(this.pendingNavSectionId);
    if (!element) return;
    const activeNavElement = this.resolvePendingTargetElement(element) ?? element;
    if (this.hasPendingWindowScrolledAway(activeNavElement)) {
      this.clearPendingNavigation();
    }
  }

  private scrollToSectionElement(sectionId: string, behavior: ScrollBehavior): void {
    const element = this.getSectionElement(sectionId);
    if (!element) return;

    const targetElement =
      this.pendingNavSectionId === sectionId ? this.resolvePendingTargetElement(element) : null;
    const activeNavElement = targetElement ?? element;

    const resolvedBehavior: ScrollBehavior =
      behavior === 'smooth' && this.shouldUseInstantScroll() ? 'instant' : behavior;

    if (this.isDesktopCinema()) {
      const cinemaCtrl = this.getOrCreateCachedCinemaController();
      if (
        cinemaCtrl?.scrollToSectionElement(
          sectionId,
          element,
          targetElement,
          activeNavElement,
          resolvedBehavior
        )
      ) {
        return;
      }
    }

    activeNavElement.scrollIntoView?.({ behavior: resolvedBehavior, block: 'start' });
    if (
      this.pendingNavSectionId === sectionId &&
      !this.isDesktopCinema() &&
      typeof window !== 'undefined'
    ) {
      this.pendingWindowLastScrollY = window.scrollY ?? 0;
      this.pendingWindowTargetScrollY = this.getWindowTargetScrollY(activeNavElement);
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
    return this.sectionIds().length;
  }

  updateCurrentSectionFromFocus(): void {
    const controller = this.getOrCreateCachedKeyboardController();
    if (controller) {
      controller.updateCurrentSectionFromFocus();
      return;
    }
    void this.ensureKeyboardControllerLoaded().then((loaded) => {
      loaded?.updateCurrentSectionFromFocus();
    });
  }
}
