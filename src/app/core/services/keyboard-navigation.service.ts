import { computed, DestroyRef, DOCUMENT, effect, Injectable, inject, signal } from '@angular/core';
import { ViewModeService } from './view-mode.service';

export interface Section {
  id: string;
  label: string;
}

const DESKTOP_CINEMA_MEDIA_QUERY = '(min-width: 1024px)';
const DESKTOP_CINEMA_MIN_WIDTH = 1024;
const SCROLL_EDGE_TOLERANCE_PX = 4;
const FALLBACK_ARROW_SCROLL_STEP_PX = 80;

@Injectable({
  providedIn: 'root',
})
export class KeyboardNavigationService {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly viewModeService = inject(ViewModeService);
  private readonly observedSectionIds = new Set<string>();
  private arrowTimerId: ReturnType<typeof setTimeout> | null = null;
  private tabFocusTimerId: ReturnType<typeof setTimeout> | null = null;
  private tabResetTimerId: ReturnType<typeof setTimeout> | null = null;
  private programmaticScrollTimerId: ReturnType<typeof setTimeout> | null = null;
  private programmaticScrollEndCleanup: (() => void) | null = null;
  private isProgrammaticScrolling = false;
  private scrollRafId: number | null = null;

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

  private readonly isDesktopViewport = signal(this.checkIsDesktopViewport());

  readonly isCinemaDesktop = computed(
    () => this.viewModeService.isCinema() && this.isDesktopViewport()
  );

  readonly activeSections = computed<Section[]>(() =>
    this.isCinemaDesktop() ? [...this.baseSections, this.cinemaFinaleSection] : this.baseSections
  );

  currentSectionIndex = signal(0);
  isNavigatingWithKeyboard = signal(false);
  isKeyboardPanelOpen = signal(false);

  constructor() {
    this.setupViewportTracking();
    this.setupKeyboardNavigation();
    this.setupScrollObserver();
    this.setupKeyboardIndicator();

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
      return window.matchMedia(DESKTOP_CINEMA_MEDIA_QUERY).matches;
    }
    return typeof window.innerWidth === 'number'
      ? window.innerWidth >= DESKTOP_CINEMA_MIN_WIDTH
      : false;
  }

  private setupViewportTracking(): void {
    if (typeof window === 'undefined') return;

    const updateViewport = () => {
      const isDesktop = this.checkIsDesktopViewport();
      if (isDesktop !== this.isDesktopViewport()) {
        this.isDesktopViewport.set(isDesktop);
      }
      const sections = this.activeSections();
      if (this.currentSectionIndex() >= sections.length) {
        this.currentSectionIndex.set(Math.max(0, sections.length - 1));
      }
      this.syncCinemaSlideInertState();
    };

    window.addEventListener('resize', updateViewport);

    const mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia(DESKTOP_CINEMA_MEDIA_QUERY)
        : null;
    mediaQuery?.addEventListener?.('change', updateViewport);

    this.destroyRef.onDestroy(() => {
      window.removeEventListener('resize', updateViewport);
      mediaQuery?.removeEventListener?.('change', updateViewport);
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

    const sectionElement = this.document.getElementById(currentSection.id);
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
    });
  }

  private setupScrollObserver(): void {
    if (typeof window === 'undefined') return;

    const observer = new IntersectionObserver(
      () => {
        // Only update if not currently navigating with keyboard or programmatic scroll
        if (this.isNavigatingWithKeyboard() || this.isProgrammaticScrolling) return;

        this.updateCurrentSectionFromViewportMiddle();
      },
      {
        threshold: 0,
        rootMargin: '-10% 0px -10% 0px',
      }
    );

    this.observeAvailableSections(observer);

    if (this.observedSectionIds.size >= this.allObservableSections.length) {
      this.destroyRef.onDestroy(() => observer.disconnect());
      return;
    }

    const mutationObserver = new MutationObserver(() => {
      this.observeAvailableSections(observer);
      this.syncCinemaSlideInertState();

      if (this.observedSectionIds.size >= this.allObservableSections.length) {
        mutationObserver.disconnect();
      }
    });

    mutationObserver.observe(this.document.body, {
      childList: true,
      subtree: true,
    });

    this.destroyRef.onDestroy(() => {
      observer.disconnect();
      mutationObserver.disconnect();
    });
  }

  private observeAvailableSections(observer: IntersectionObserver): void {
    this.allObservableSections.forEach((section) => {
      if (this.observedSectionIds.has(section.id)) {
        return;
      }

      const element = this.document.getElementById(section.id);
      if (!element) {
        return;
      }

      observer.observe(element);
      this.observedSectionIds.add(section.id);
    });
  }

  private setupKeyboardIndicator(): void {
    if (typeof window === 'undefined') return;

    const handleScroll = () => {
      if (
        this.isNavigatingWithKeyboard() ||
        this.isProgrammaticScrolling ||
        this.scrollRafId !== null
      ) {
        return;
      }
      this.scrollRafId = requestAnimationFrame(() => {
        this.scrollRafId = null;
        if (!this.isNavigatingWithKeyboard() && !this.isProgrammaticScrolling) {
          this.updateCurrentSectionFromViewportMiddle();
        }
      });
    };

    window.addEventListener('scroll', handleScroll, { passive: true, capture: true });

    this.destroyRef.onDestroy(() => {
      window.removeEventListener('scroll', handleScroll, { capture: true });
      if (this.scrollRafId !== null) {
        cancelAnimationFrame(this.scrollRafId);
        this.scrollRafId = null;
      }
    });
  }

  private updateCurrentSectionFromViewportMiddle(): void {
    if (typeof window === 'undefined') return;

    const sections = this.activeSections();
    const cinemaViewport = this.getActiveCinemaViewport();
    const viewportMiddle = cinemaViewport
      ? cinemaViewport.getBoundingClientRect().top +
        cinemaViewport.getBoundingClientRect().height / 2
      : window.innerHeight / 2;

    for (let i = 0; i < sections.length; i++) {
      const sectionElement = this.document.getElementById(sections[i].id);
      if (!sectionElement) continue;

      const rect = sectionElement.getBoundingClientRect();
      if (rect.top <= viewportMiddle && rect.bottom >= viewportMiddle) {
        if (i !== this.currentSectionIndex()) {
          this.currentSectionIndex.set(i);
          this.syncCinemaSlideInertState();
        }
        return;
      }
    }

    let closestIndex = this.currentSectionIndex();
    let minDistance = Number.POSITIVE_INFINITY;

    sections.forEach((section, index) => {
      const sectionElement = this.document.getElementById(section.id);
      if (!sectionElement) return;

      const rect = sectionElement.getBoundingClientRect();
      const sectionMiddle = rect.top + rect.height / 2;
      const distance = Math.abs(sectionMiddle - viewportMiddle);

      if (distance < minDistance) {
        minDistance = distance;
        closestIndex = index;
      }
    });

    if (closestIndex !== this.currentSectionIndex()) {
      this.currentSectionIndex.set(closestIndex);
      this.syncCinemaSlideInertState();
    }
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
    const activeElement = activeSection ? this.document.getElementById(activeSection.id) : null;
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

  navigateToSection(index: number): void {
    const sections = this.activeSections();
    if (index < 0 || index >= sections.length) return;

    this.currentSectionIndex.set(index);
    this.syncCinemaSlideInertState();

    const section = sections[index];
    const element = this.document.getElementById(section.id);

    if (element) {
      const slide =
        typeof element.closest === 'function'
          ? element.closest<HTMLElement>('.cinema-slide')
          : null;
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
        this.startProgrammaticScrollGuard(cinemaViewport);
        const targetSlide = slide ?? element;
        const targetScrollTop =
          targetSlide.offsetParent === cinemaViewport && typeof targetSlide.offsetTop === 'number'
            ? targetSlide.offsetTop
            : cinemaViewport.scrollTop +
              (targetSlide.getBoundingClientRect().top -
                cinemaViewport.getBoundingClientRect().top);
        cinemaViewport.scrollTo({ top: targetScrollTop, behavior: 'smooth' });
      } else {
        this.startProgrammaticScrollGuard(typeof window !== 'undefined' ? window : null);
        element.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }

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
      const sectionElement = this.document.getElementById(section.id);
      if (sectionElement?.contains(activeElement)) {
        this.currentSectionIndex.set(i);
        this.syncCinemaSlideInertState();
        break;
      }
    }
  }
}
