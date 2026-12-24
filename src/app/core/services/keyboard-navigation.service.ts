import {
  afterNextRender,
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
  private pendingNavSectionId: string | null = null;
  private pendingNavTimerId: ReturnType<typeof setTimeout> | null = null;
  private initialHashRafId: number | null = null;
  private hasInitializedObserver = false;

  private readonly sections: Section[] = [
    { id: 'hero', label: 'Home' },
    { id: 'about', label: 'About' },
    { id: 'experience', label: 'Experience' },
    { id: 'skills', label: 'Skills' },
    { id: 'education', label: 'Education' },
    { id: 'projects', label: 'Projects' },
    { id: 'certifications', label: 'Certifications' },
    { id: 'contact', label: 'Contact' },
  ];

  private readonly sectionIndexById = new Map<string, number>(
    this.sections.map((section, index) => [section.id, index])
  );

  private readonly hasRendered = signal(false);
  private readonly isDesktopViewport = signal(this.getInitialDesktopMatch());

  currentSectionIndex = signal(0);
  isNavigatingWithKeyboard = signal(false);
  isKeyboardPanelOpen = signal(false);

  constructor() {
    this.setupKeyboardNavigation();
    this.setupViewportMediaQuery();
    this.setupHashNavigation();

    afterNextRender(() => {
      this.cacheSectionElements();
      this.hasRendered.set(true);
    });

    effect((onCleanup) => {
      if (!this.hasRendered()) return;

      const mode = this.viewModeService.mode();
      const isDesktop = this.isDesktopViewport();
      const isObserverTransition = this.hasInitializedObserver;
      this.hasInitializedObserver = true;

      if (isObserverTransition && this.currentSectionIndex() > 0) {
        const currentSection = this.getCurrentSection();
        if (currentSection) {
          this.setPendingNavigation(currentSection.id);
          this.scrollToSectionElement(currentSection.id, 'instant');
        }
      }

      const observer = this.createScrollObserver(mode, isDesktop);
      this.syncCinemaSlideInertState();

      onCleanup(() => {
        observer?.disconnect();
        this.intersectionEntries.clear();
      });
    });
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

      // Handle global shortcuts panel toggle
      if (event.key === '?') {
        event.preventDefault();
        this.isKeyboardPanelOpen.update((open) => !open);
        return;
      }

      if (this.isKeyboardPanelOpen()) {
        return;
      }

      // Handle arrow keys for section navigation
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        this.triggerKeyboardNavigation(() => {
          if (event.key === 'ArrowDown') {
            this.navigateToNext();
          } else {
            this.navigateToPrevious();
          }
        });
        return;
      }

      // Handle direct section jump keys 1-8
      if (event.key >= '1' && event.key <= String(this.sections.length)) {
        const targetIndex = Number(event.key) - 1;
        event.preventDefault();
        this.triggerKeyboardNavigation(() => this.navigateToSection(targetIndex));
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
        this.triggerKeyboardNavigation(() => this.navigateToSection(this.sections.length - 1));
        return;
      }

      // Handle global projection controls
      const lowerKey = event.key.toLowerCase();
      if (lowerKey === 'c') {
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

    window.addEventListener('keydown', handleKeyDown);

    this.destroyRef.onDestroy(() => {
      window.removeEventListener('keydown', handleKeyDown);
      if (this.arrowTimerId !== null) clearTimeout(this.arrowTimerId);
      if (this.tabFocusTimerId !== null) clearTimeout(this.tabFocusTimerId);
      if (this.tabResetTimerId !== null) clearTimeout(this.tabResetTimerId);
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

  private cacheSectionElements(): void {
    this.sections.forEach((section) => {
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
  ): IntersectionObserver | null {
    if (typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') {
      return null;
    }

    const root =
      mode === 'cinema' && isDesktop
        ? this.document.querySelector<HTMLElement>('.cinema-screen-viewport')
        : null;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const sectionId = (entry.target as HTMLElement | undefined)?.id;
          if (!sectionId || !this.sectionIndexById.has(sectionId)) {
            continue;
          }

          if (entry.isIntersecting) {
            this.intersectionEntries.set(sectionId, entry);
          } else {
            this.intersectionEntries.delete(sectionId);
          }
        }

        // Only update if not currently navigating with keyboard
        if (this.isNavigatingWithKeyboard()) return;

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
            this.realignPendingNavigation();
          })
        : null;

    mutationObserver?.observe(mutationRoot, {
      childList: true,
      subtree: true,
    });

    this.destroyRef.onDestroy(() => {
      mutationObserver?.disconnect();
      this.observedSections.clear();
      if (this.pendingNavTimerId !== null) {
        clearTimeout(this.pendingNavTimerId);
        this.pendingNavTimerId = null;
      }
      this.pendingNavSectionId = null;
    });

    return observer;
  }

  private observeAvailableSections(observer: IntersectionObserver): void {
    this.sections.forEach((section) => {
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
    this.syncCinemaSlideInertState();
  }

  syncCinemaSlideInertState(): void {
    if (typeof this.document?.querySelectorAll !== 'function') return;
    const slides = this.document.querySelectorAll<HTMLElement>('.cinema-slide');
    if (slides.length === 0) return;

    const isCinemaDesktop = this.viewModeService.mode() === 'cinema' && this.isDesktopViewport();
    if (!isCinemaDesktop) {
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

    if (!activeSlide) return;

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

  private updateCurrentSectionFromEntries(): void {
    if (this.intersectionEntries.size === 0) return;

    let midpointCandidateIndex = -1;
    let midpointCandidateTime = -1;
    let midpointCandidateRatio = -1;

    let ratioCandidateIndex = -1;
    let maxRatio = -1;
    let minDistance = Number.POSITIVE_INFINITY;

    const fallbackMidpoint = typeof window !== 'undefined' ? window.innerHeight / 2 : 0;

    for (const [sectionId, entry] of this.intersectionEntries) {
      if (!entry.isIntersecting) continue;

      const index = this.sectionIndexById.get(sectionId);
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
    if (nextIndex === -1) return;

    if (this.pendingNavSectionId) {
      const pendingIndex = this.sectionIndexById.get(this.pendingNavSectionId);
      if (pendingIndex !== undefined && nextIndex !== pendingIndex) {
        return;
      }
      this.pendingNavSectionId = null;
      if (this.pendingNavTimerId !== null) {
        clearTimeout(this.pendingNavTimerId);
        this.pendingNavTimerId = null;
      }
    }

    if (nextIndex !== this.currentSectionIndex()) {
      this.currentSectionIndex.set(nextIndex);
      this.syncCinemaSlideInertState();
      this.syncLocationHash(this.sections[nextIndex].id);
    }
  }

  private setupHashNavigation(): void {
    if (typeof window === 'undefined') return;

    const navigateToCurrentHash = () => {
      const hash = window.location?.hash?.replace(/^#/, '');
      if (!hash) return;

      const index = this.sections.findIndex((section) => section.id === hash);
      if (index !== -1) {
        this.navigateToSection(index, 'instant');
      }
    };

    const initialHash = window.location?.hash?.replace(/^#/, '');
    if (initialHash && this.sectionIndexById.has(initialHash)) {
      this.setPendingNavigation(initialHash);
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

  navigateToNext(): void {
    const nextIndex = Math.min(this.currentSectionIndex() + 1, this.sections.length - 1);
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

  navigateToSectionById(sectionId: string, behavior: ScrollBehavior = 'smooth'): boolean {
    const index = this.sectionIndexById.get(sectionId);
    if (index === undefined) return false;
    this.navigateToSection(index, behavior);
    return true;
  }

  navigateToSection(index: number, behavior: ScrollBehavior = 'smooth'): void {
    if (index < 0 || index >= this.sections.length) return;

    this.currentSectionIndex.set(index);
    this.syncCinemaSlideInertState();
    const section = this.sections[index];
    this.syncLocationHash(section.id);
    this.setPendingNavigation(section.id);

    this.scrollToSectionElement(section.id, behavior);
  }

  private setPendingNavigation(sectionId: string): void {
    this.pendingNavSectionId = sectionId;
    if (this.pendingNavTimerId !== null) {
      clearTimeout(this.pendingNavTimerId);
    }
    this.pendingNavTimerId = setTimeout(() => {
      this.pendingNavSectionId = null;
      this.pendingNavTimerId = null;
    }, 1000);
  }

  private syncLocationHash(sectionId: string): void {
    if (
      typeof window === 'undefined' ||
      !window.location ||
      !window.history ||
      typeof window.history.replaceState !== 'function'
    ) {
      return;
    }

    const nextHash = `#${sectionId}`;
    if (window.location.hash === nextHash) {
      return;
    }

    const pathname = window.location.pathname ?? '';
    const search = window.location.search ?? '';
    const nextUrl = `${pathname}${search}${nextHash}`;

    try {
      window.history.replaceState(window.history.state, '', nextUrl);
    } catch {
      // Ignore SecurityError in restricted or opaque origins
    }
  }

  private realignPendingNavigation(): void {
    if (!this.pendingNavSectionId) return;
    this.scrollToSectionElement(this.pendingNavSectionId, 'instant');
  }

  private scrollToSectionElement(sectionId: string, behavior: ScrollBehavior): void {
    const element = this.getSectionElement(sectionId);
    if (!element) return;

    const cinemaViewport = this.document.querySelector<HTMLElement>('.cinema-screen-viewport');
    if (
      cinemaViewport?.contains(element) &&
      typeof getComputedStyle === 'function' &&
      getComputedStyle(cinemaViewport).display !== 'contents' &&
      cinemaViewport.scrollHeight > cinemaViewport.clientHeight
    ) {
      const slide = element.closest<HTMLElement>('.cinema-slide') ?? element;
      const targetScrollTop = this.getOffsetTopRelativeTo(slide, cinemaViewport);
      cinemaViewport.scrollTo({ top: targetScrollTop, behavior });
    } else {
      element.scrollIntoView({ behavior, block: 'start' });
    }
  }

  getCurrentSection(): Section | undefined {
    return this.sections[this.currentSectionIndex()];
  }

  getAllSections(): Section[] {
    return this.sections;
  }

  getCurrentIndex(): number {
    return this.currentSectionIndex();
  }

  getTotalSections(): number {
    return this.sections.length;
  }

  updateCurrentSectionFromFocus(): void {
    const activeElement = this.document.activeElement;
    if (!activeElement) return;

    // Find which section contains the focused element
    for (let i = 0; i < this.sections.length; i++) {
      const section = this.sections[i];
      const sectionElement = this.getSectionElement(section.id);
      if (sectionElement?.contains(activeElement)) {
        this.currentSectionIndex.set(i);
        break;
      }
    }
  }
}
