import {
  afterNextRender,
  computed,
  DestroyRef,
  DOCUMENT,
  effect,
  Injectable,
  inject,
  signal,
} from '@angular/core';
import { ViewModeService } from './view-mode.service';

export interface Section {
  id: string;
  label: string;
}

const DESKTOP_MEDIA_QUERY = '(min-width: 1024px)';
const DESKTOP_MIN_WIDTH = 1024;
const SCROLL_EDGE_TOLERANCE_PX = 4;
const FALLBACK_ARROW_SCROLL_STEP_PX = 80;
const INTERSECTION_THRESHOLDS = Array.from({ length: 21 }, (_, index) => index / 20);

@Injectable({
  providedIn: 'root',
})
export class KeyboardNavigationService {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly viewModeService = inject(ViewModeService);
  private readonly sectionElements = new Map<string, HTMLElement>();
  private readonly observedSections = new Map<string, Element>();
  private readonly intersectionEntries = new Map<string, IntersectionObserverEntry>();
  private arrowTimerId: ReturnType<typeof setTimeout> | null = null;
  private tabFocusTimerId: ReturnType<typeof setTimeout> | null = null;
  private tabResetTimerId: ReturnType<typeof setTimeout> | null = null;
  private programmaticScrollTimerId: ReturnType<typeof setTimeout> | null = null;
  private programmaticScrollEndCleanup: (() => void) | null = null;
  private isProgrammaticScrolling = false;
  private pendingNavSectionId: string | null = null;
  private pendingNavTimerId: ReturnType<typeof setTimeout> | null = null;
  private initialHashRafId: number | null = null;

  private readonly baseSections: Section[] = [
    { id: 'hero', label: 'Home' },
    { id: 'about', label: 'About' },
    { id: 'experience', label: 'Experience' },
    { id: 'skills', label: 'Skills' },
    { id: 'education', label: 'Education' },
    { id: 'projects', label: 'Projects' },
    { id: 'certifications', label: 'Certifications' },
    { id: 'contact', label: 'Contact' },
  ];

  private readonly cinemaFinaleSection: Section = { id: 'the-end', label: 'The End' };

  private readonly allObservableSections: Section[] = [
    ...this.baseSections,
    this.cinemaFinaleSection,
  ];

  private readonly hasRendered = signal(false);
  private readonly isDesktopViewport = signal(this.checkIsDesktopViewport());

  readonly isCinemaDesktop = computed(
    () => this.viewModeService.isCinema() && this.isDesktopViewport()
  );

  readonly activeSections = computed<Section[]>(() =>
    this.isCinemaDesktop() ? [...this.baseSections, this.cinemaFinaleSection] : this.baseSections
  );

  private readonly sectionIndexById = computed(
    () =>
      new Map<string, number>(this.activeSections().map((section, index) => [section.id, index]))
  );

  currentSectionIndex = signal(0);
  isNavigatingWithKeyboard = signal(false);
  isKeyboardPanelOpen = signal(false);

  constructor() {
    this.setupViewportTracking();
    this.setupKeyboardNavigation();
    this.setupHashNavigation();

    afterNextRender(() => {
      this.cacheSectionElements();
      this.hasRendered.set(true);
      this.syncCinemaSlideInertState();
    });

    effect((onCleanup) => {
      if (!this.hasRendered()) return;

      const mode = this.viewModeService.mode();
      const isDesktop = this.isDesktopViewport();
      const cleanup = this.createScrollObserver(mode, isDesktop);

      onCleanup(() => {
        cleanup?.();
        this.intersectionEntries.clear();
      });
    });

    effect(() => {
      const sections = this.activeSections();
      const currentIndex = this.currentSectionIndex();
      if (currentIndex >= sections.length) {
        this.currentSectionIndex.set(Math.max(0, sections.length - 1));
        return;
      }
      this.syncCinemaSlideInertState();
    });

    this.syncCinemaSlideInertState();
  }

  private checkIsDesktopViewport(): boolean {
    if (typeof window === 'undefined') return false;
    if (typeof window.matchMedia === 'function') {
      return window.matchMedia(DESKTOP_MEDIA_QUERY).matches;
    }
    return typeof window.innerWidth === 'number' ? window.innerWidth >= DESKTOP_MIN_WIDTH : false;
  }

  private setupViewportTracking(): void {
    if (typeof window === 'undefined') return;

    const syncViewportState = (isDesktop: boolean) => {
      if (isDesktop !== this.isDesktopViewport()) {
        this.isDesktopViewport.set(isDesktop);
      }
      const sections = this.activeSections();
      if (this.currentSectionIndex() >= sections.length) {
        this.currentSectionIndex.set(Math.max(0, sections.length - 1));
      }
      this.syncCinemaSlideInertState();
    };

    const handleResize = () => {
      syncViewportState(this.checkIsDesktopViewport());
    };

    window.addEventListener('resize', handleResize);

    const mediaQuery =
      typeof window.matchMedia === 'function' ? window.matchMedia(DESKTOP_MEDIA_QUERY) : null;
    if (mediaQuery) {
      this.isDesktopViewport.set(mediaQuery.matches);
    }

    const handleMediaChange = (event: MediaQueryListEvent) => {
      syncViewportState(event.matches);
    };

    if (mediaQuery && typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleMediaChange);
    }

    this.destroyRef.onDestroy(() => {
      window.removeEventListener('resize', handleResize);
      if (mediaQuery && typeof mediaQuery.removeEventListener === 'function') {
        mediaQuery.removeEventListener('change', handleMediaChange);
      }
    });
  }

  private isEditableTarget(target: HTMLElement | null): boolean {
    if (!target) return false;
    return (
      target.tagName === 'INPUT' ||
      target.tagName === 'TEXTAREA' ||
      target.tagName === 'SELECT' ||
      target.isContentEditable
    );
  }

  private getActiveCinemaViewport(): HTMLElement | null {
    const cinemaViewport = this.document.querySelector<HTMLElement>('.cinema-screen-viewport');
    if (
      cinemaViewport &&
      typeof getComputedStyle === 'function' &&
      getComputedStyle(cinemaViewport).display !== 'contents' &&
      cinemaViewport.scrollHeight > cinemaViewport.clientHeight
    ) {
      return cinemaViewport;
    }
    return null;
  }

  private isAtSlideScrollBoundary(direction: 'up' | 'down'): boolean {
    const currentSection = this.getCurrentSection();
    if (!currentSection) return true;

    const sectionElement = this.getSectionElement(currentSection.id);
    if (!sectionElement || typeof sectionElement.getBoundingClientRect !== 'function') {
      return true;
    }

    const slide =
      typeof sectionElement.closest === 'function'
        ? (sectionElement.closest<HTMLElement>('.cinema-slide') ?? sectionElement)
        : sectionElement;
    const slideRect = slide.getBoundingClientRect();

    // If layout dimensions are unavailable (e.g. JSDOM without layout), treat as at boundary
    if (slideRect.height <= 0) {
      return true;
    }

    const cinemaViewport = this.getActiveCinemaViewport();
    const containerTop = cinemaViewport ? cinemaViewport.getBoundingClientRect().top : 0;
    const containerBottom = cinemaViewport
      ? cinemaViewport.getBoundingClientRect().bottom
      : window.innerHeight;

    if (direction === 'down') {
      return slideRect.bottom <= containerBottom + SCROLL_EDGE_TOLERANCE_PX;
    }
    return slideRect.top >= containerTop - SCROLL_EDGE_TOLERANCE_PX;
  }

  private triggerKeyboardSectionNavigation(direction: 'next' | 'prev'): void {
    this.isNavigatingWithKeyboard.set(true);

    if (direction === 'next') {
      this.navigateToNext();
    } else {
      this.navigateToPrevious();
    }

    if (this.arrowTimerId !== null) {
      clearTimeout(this.arrowTimerId);
    }
    this.arrowTimerId = setTimeout(() => {
      this.isNavigatingWithKeyboard.set(false);
      this.arrowTimerId = null;
    }, 1000);
  }

  private setupKeyboardNavigation(): void {
    if (typeof window === 'undefined') return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;

      // PageDown / PageUp always change slides when not in an editable field
      if (event.key === 'PageDown' || event.key === 'PageUp') {
        if (this.isEditableTarget(target)) {
          return;
        }

        event.preventDefault();
        this.triggerKeyboardSectionNavigation(event.key === 'PageDown' ? 'next' : 'prev');
        return;
      }

      // Handle arrow keys for vertical scrolling inside tall slides, changing slides only at edges
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        if (this.isEditableTarget(target)) {
          return;
        }

        const direction = event.key === 'ArrowDown' ? 'down' : 'up';
        if (!this.isAtSlideScrollBoundary(direction)) {
          const cinemaViewport = this.getActiveCinemaViewport();
          if (
            cinemaViewport &&
            !cinemaViewport.contains(this.document.activeElement) &&
            typeof cinemaViewport.scrollBy === 'function'
          ) {
            event.preventDefault();
            cinemaViewport.scrollBy({
              top:
                direction === 'down'
                  ? FALLBACK_ARROW_SCROLL_STEP_PX
                  : -FALLBACK_ARROW_SCROLL_STEP_PX,
              behavior: 'auto',
            });
          }
          return;
        }

        event.preventDefault();
        this.triggerKeyboardSectionNavigation(direction === 'down' ? 'next' : 'prev');
        return;
      }

      // Handle Tab for intra-section navigation
      if (event.key === 'Tab') {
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
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    this.destroyRef.onDestroy(() => {
      window.removeEventListener('keydown', handleKeyDown);
      if (this.arrowTimerId !== null) clearTimeout(this.arrowTimerId);
      if (this.tabFocusTimerId !== null) clearTimeout(this.tabFocusTimerId);
      if (this.tabResetTimerId !== null) clearTimeout(this.tabResetTimerId);
      if (this.programmaticScrollTimerId !== null) clearTimeout(this.programmaticScrollTimerId);
      this.programmaticScrollEndCleanup?.();
      if (this.pendingNavTimerId !== null) {
        clearTimeout(this.pendingNavTimerId);
        this.pendingNavTimerId = null;
      }
      this.pendingNavSectionId = null;
    });
  }

  private cacheSectionElements(): void {
    this.allObservableSections.forEach((section) => {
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
  ): (() => void) | null {
    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
      return null;
    }

    const root =
      mode === 'cinema' && isDesktop
        ? this.document.querySelector<HTMLElement>('.cinema-screen-viewport')
        : null;

    const observer = new IntersectionObserver(
      (entries) => {
        const sectionIndexMap = this.sectionIndexById();
        for (const entry of entries) {
          const sectionId = (entry.target as HTMLElement | undefined)?.id;
          if (!sectionId || !sectionIndexMap.has(sectionId)) {
            continue;
          }

          if (entry.isIntersecting) {
            this.intersectionEntries.set(sectionId, entry);
          } else {
            this.intersectionEntries.delete(sectionId);
          }
        }

        // Only update if not currently navigating with keyboard or programmatic scroll
        if (this.isNavigatingWithKeyboard() || this.isProgrammaticScrolling) return;

        this.updateCurrentSectionFromEntries();
      },
      {
        root,
        threshold: INTERSECTION_THRESHOLDS,
      }
    );

    this.observeAvailableSections(observer);

    const mutationRoot =
      this.document.querySelector<HTMLElement>('.cinema-screen-viewport') ?? this.document.body;
    const mutationObserver =
      typeof MutationObserver !== 'undefined' && mutationRoot
        ? new MutationObserver(() => {
            this.observeAvailableSections(observer);
            this.syncCinemaSlideInertState();
            this.realignPendingNavigation();
          })
        : null;

    mutationObserver?.observe(mutationRoot, {
      childList: true,
      subtree: true,
    });

    return () => {
      observer.disconnect();
      mutationObserver?.disconnect();
      this.observedSections.clear();
    };
  }

  private observeAvailableSections(observer: IntersectionObserver): void {
    this.allObservableSections.forEach((section) => {
      const element = this.document.getElementById(section.id);
      const previousElement = this.observedSections.get(section.id);

      if (!element) {
        if (previousElement) {
          observer.unobserve(previousElement);
          this.observedSections.delete(section.id);
          this.sectionElements.delete(section.id);
        }
        return;
      }

      if (previousElement === element) {
        return;
      }

      if (previousElement) {
        observer.unobserve(previousElement);
      }

      observer.observe(element);
      this.observedSections.set(section.id, element);
      this.sectionElements.set(section.id, element);
    });
  }

  private updateCurrentSectionFromEntries(): void {
    if (this.intersectionEntries.size === 0) return;

    const sectionIndexMap = this.sectionIndexById();
    let midpointCandidateIndex = -1;
    let midpointCandidateTime = -1;
    let midpointCandidateRatio = -1;

    let ratioCandidateIndex = -1;
    let maxRatio = -1;
    let minDistance = Number.POSITIVE_INFINITY;

    const fallbackMidpoint = typeof window !== 'undefined' ? window.innerHeight / 2 : 0;

    for (const [sectionId, entry] of this.intersectionEntries) {
      if (!entry.isIntersecting) continue;

      const index = sectionIndexMap.get(sectionId);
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
      this.currentSectionIndex.set(nextIndex);
      this.syncCinemaSlideInertState();
    }
  }

  private setupHashNavigation(): void {
    if (typeof window === 'undefined') return;

    const navigateToCurrentHash = () => {
      const hash = window.location?.hash?.replace(/^#/, '');
      if (!hash) return;

      const index = this.activeSections().findIndex((section) => section.id === hash);
      if (index !== -1) {
        this.navigateToSection(index, 'instant');
      }
    };

    if (window.location?.hash) {
      this.initialHashRafId = requestAnimationFrame(() => {
        this.initialHashRafId = null;
        navigateToCurrentHash();
      });
    }

    window.addEventListener('hashchange', navigateToCurrentHash);

    this.destroyRef.onDestroy(() => {
      window.removeEventListener('hashchange', navigateToCurrentHash);
      if (this.initialHashRafId !== null) {
        cancelAnimationFrame(this.initialHashRafId);
        this.initialHashRafId = null;
      }
    });
  }

  syncCinemaSlideInertState(): void {
    const slides = this.document.querySelectorAll<HTMLElement>('.cinema-slide');
    if (slides.length === 0) return;

    if (!this.isCinemaDesktop()) {
      slides.forEach((slide) => {
        slide.inert = false;
        slide.removeAttribute('inert');
      });
      return;
    }

    const activeSection = this.getCurrentSection();
    const activeElement = activeSection ? this.getSectionElement(activeSection.id) : null;
    const activeSlide =
      activeElement && typeof activeElement.closest === 'function'
        ? activeElement.closest<HTMLElement>('.cinema-slide')
        : null;

    if (!activeSlide) {
      return;
    }

    slides.forEach((slide) => {
      if (slide === activeSlide) {
        slide.inert = false;
        slide.removeAttribute('inert');
      } else {
        slide.inert = true;
        slide.setAttribute('inert', '');
      }
    });
  }

  navigateToNext(): void {
    const nextIndex = Math.min(this.currentSectionIndex() + 1, this.activeSections().length - 1);
    this.navigateToSection(nextIndex);
  }

  navigateToPrevious(): void {
    const prevIndex = Math.max(this.currentSectionIndex() - 1, 0);
    this.navigateToSection(prevIndex);
  }

  private startProgrammaticScrollGuard(scrollTarget: EventTarget | null): void {
    this.isProgrammaticScrolling = true;
    this.programmaticScrollEndCleanup?.();
    this.programmaticScrollEndCleanup = null;

    if (this.programmaticScrollTimerId !== null) {
      clearTimeout(this.programmaticScrollTimerId);
      this.programmaticScrollTimerId = null;
    }

    const finish = () => {
      this.isProgrammaticScrolling = false;
      if (this.programmaticScrollTimerId !== null) {
        clearTimeout(this.programmaticScrollTimerId);
        this.programmaticScrollTimerId = null;
      }
      this.programmaticScrollEndCleanup?.();
      this.programmaticScrollEndCleanup = null;
    };

    if (scrollTarget && typeof scrollTarget.addEventListener === 'function') {
      scrollTarget.addEventListener('scrollend', finish, { once: true });
      this.programmaticScrollEndCleanup = () => {
        scrollTarget.removeEventListener('scrollend', finish);
      };
    }

    this.programmaticScrollTimerId = setTimeout(finish, 1500);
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

  navigateToSection(index: number, behavior: ScrollBehavior = 'smooth'): void {
    const sections = this.activeSections();
    if (index < 0 || index >= sections.length) return;

    this.currentSectionIndex.set(index);
    this.syncCinemaSlideInertState();

    const section = sections[index];
    this.pendingNavSectionId = section.id;
    if (this.pendingNavTimerId !== null) {
      clearTimeout(this.pendingNavTimerId);
    }
    this.pendingNavTimerId = setTimeout(() => {
      this.pendingNavSectionId = null;
      this.pendingNavTimerId = null;
    }, 1000);

    this.scrollToSectionElement(section.id, behavior, true);
  }

  private realignPendingNavigation(): void {
    if (!this.pendingNavSectionId) return;
    const activeEl = this.document.activeElement;
    const shouldRestoreFocus =
      !activeEl || activeEl === this.document.body || !activeEl.isConnected;
    this.scrollToSectionElement(this.pendingNavSectionId, 'instant', shouldRestoreFocus);
  }

  private scrollToSectionElement(
    sectionId: string,
    behavior: ScrollBehavior,
    shouldFocus = false
  ): void {
    const element = this.getSectionElement(sectionId);
    if (!element) return;

    const slide =
      typeof element.closest === 'function' ? element.closest<HTMLElement>('.cinema-slide') : null;
    if (slide) {
      slide.inert = false;
      slide.removeAttribute('inert');
    }

    const cinemaViewport = this.document.querySelector<HTMLElement>('.cinema-screen-viewport');
    if (
      cinemaViewport?.contains(element) &&
      typeof getComputedStyle === 'function' &&
      getComputedStyle(cinemaViewport).display !== 'contents' &&
      cinemaViewport.scrollHeight > cinemaViewport.clientHeight
    ) {
      if (behavior === 'smooth') {
        this.startProgrammaticScrollGuard(cinemaViewport);
      }
      const targetSlide = slide ?? element;
      const targetScrollTop = this.getOffsetTopRelativeTo(targetSlide, cinemaViewport);
      cinemaViewport.scrollTo({ top: targetScrollTop, behavior });
    } else {
      if (behavior === 'smooth') {
        this.startProgrammaticScrollGuard(typeof window !== 'undefined' ? window : null);
      }
      element.scrollIntoView({ behavior, block: 'start' });
    }

    if (shouldFocus) {
      if (typeof element.hasAttribute === 'function' && !element.hasAttribute('tabindex')) {
        element.setAttribute('tabindex', '-1');
      }
      if (typeof element.focus === 'function') {
        element.focus({ preventScroll: true });
      }
    }
  }

  getCurrentSection(): Section | undefined {
    return this.activeSections()[this.currentSectionIndex()];
  }

  getAllSections(): Section[] {
    return this.activeSections();
  }

  getCurrentIndex(): number {
    return this.currentSectionIndex();
  }

  getTotalSections(): number {
    return this.activeSections().length;
  }

  updateCurrentSectionFromFocus(): void {
    const activeElement = this.document.activeElement;
    if (!activeElement) return;

    const sections = this.activeSections();
    // Find which section contains the focused element
    for (let i = 0; i < sections.length; i++) {
      const section = sections[i];
      const sectionElement = this.getSectionElement(section.id);
      if (sectionElement?.contains(activeElement)) {
        this.currentSectionIndex.set(i);
        this.syncCinemaSlideInertState();
        break;
      }
    }
  }
}
