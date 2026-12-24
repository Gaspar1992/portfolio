import { DestroyRef, DOCUMENT, Injectable, inject, signal } from '@angular/core';

export interface Section {
  id: string;
  label: string;
}

const SECTION_EDGE_TOLERANCE_PX = 8;

@Injectable({
  providedIn: 'root',
})
export class KeyboardNavigationService {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly observedSectionIds = new Set<string>();
  private arrowTimerId: ReturnType<typeof setTimeout> | null = null;
  private tabFocusTimerId: ReturnType<typeof setTimeout> | null = null;
  private tabResetTimerId: ReturnType<typeof setTimeout> | null = null;
  private scrollRafId: number | null = null;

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

  currentSectionIndex = signal(0);
  isNavigatingWithKeyboard = signal(false);
  isKeyboardPanelOpen = signal(false);

  constructor() {
    this.setupKeyboardNavigation();
    this.setupScrollObserver();
    this.setupKeyboardIndicator();
  }

  private setupKeyboardNavigation(): void {
    if (typeof window === 'undefined') return;

    const handleKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;

      // Handle arrow keys for section navigation (when not in input)
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') {
          return;
        }

        const direction = event.key === 'ArrowDown' ? 'down' : 'up';
        if (this.shouldAllowIntraSectionScroll(direction)) {
          return;
        }

        event.preventDefault();

        this.isNavigatingWithKeyboard.set(true);

        if (direction === 'down') {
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
    });
  }

  private setupScrollObserver(): void {
    if (typeof window === 'undefined') return;

    const observer = new IntersectionObserver(
      () => {
        // Only update if not currently navigating with keyboard
        if (this.isNavigatingWithKeyboard()) return;

        this.updateCurrentSectionFromViewportMiddle();
      },
      {
        threshold: 0,
        rootMargin: '-10% 0px -10% 0px',
      }
    );

    this.observeAvailableSections(observer);

    if (this.observedSectionIds.size >= this.sections.length) {
      this.destroyRef.onDestroy(() => observer.disconnect());
      return;
    }

    const mutationObserver = new MutationObserver(() => {
      this.observeAvailableSections(observer);

      if (this.observedSectionIds.size >= this.sections.length) {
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
    this.sections.forEach((section) => {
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
      if (this.isNavigatingWithKeyboard() || this.scrollRafId !== null) {
        return;
      }
      this.scrollRafId = requestAnimationFrame(() => {
        this.scrollRafId = null;
        if (!this.isNavigatingWithKeyboard()) {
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

    const viewportMiddle = window.innerHeight / 2;

    for (let i = 0; i < this.sections.length; i++) {
      const sectionElement = this.document.getElementById(this.sections[i].id);
      if (!sectionElement) continue;

      const rect = sectionElement.getBoundingClientRect();
      if (rect.top <= viewportMiddle && rect.bottom >= viewportMiddle) {
        if (i !== this.currentSectionIndex()) {
          this.currentSectionIndex.set(i);
        }
        return;
      }
    }

    let closestIndex = this.currentSectionIndex();
    let minDistance = Number.POSITIVE_INFINITY;

    this.sections.forEach((section, index) => {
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
    }
  }

  navigateToNext(): void {
    const nextIndex = Math.min(this.currentSectionIndex() + 1, this.sections.length - 1);
    this.navigateToSection(nextIndex);
  }

  navigateToPrevious(): void {
    const prevIndex = Math.max(this.currentSectionIndex() - 1, 0);
    this.navigateToSection(prevIndex);
  }

  navigateToSection(index: number): void {
    if (index < 0 || index >= this.sections.length) return;

    this.currentSectionIndex.set(index);
    const section = this.sections[index];
    const element = this.document.getElementById(section.id);

    if (element) {
      const behavior = this.getScrollBehavior();
      const cinemaViewport = this.getActiveCinemaViewport(element);
      if (cinemaViewport) {
        const slide = element.closest<HTMLElement>('.cinema-slide') ?? element;
        const viewportRect = cinemaViewport.getBoundingClientRect();
        const slideRect = slide.getBoundingClientRect();
        const targetScrollTop = cinemaViewport.scrollTop + (slideRect.top - viewportRect.top);
        cinemaViewport.scrollTo({ top: targetScrollTop, behavior });
      } else {
        element.scrollIntoView({ behavior, block: 'start' });
      }
    }
  }

  private prefersReducedMotion(): boolean {
    return (
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
  }

  private getScrollBehavior(): ScrollBehavior {
    return this.prefersReducedMotion() ? 'auto' : 'smooth';
  }

  private getActiveCinemaViewport(element: HTMLElement): HTMLElement | null {
    const cinemaViewport = this.document.querySelector<HTMLElement>('.cinema-screen-viewport');
    if (
      cinemaViewport?.contains(element) &&
      typeof getComputedStyle === 'function' &&
      getComputedStyle(cinemaViewport).display !== 'contents' &&
      cinemaViewport.scrollHeight > cinemaViewport.clientHeight
    ) {
      return cinemaViewport;
    }
    return null;
  }

  private getActiveSnapContainer(element: HTMLElement): HTMLElement | null {
    const snapContainer = this.document.querySelector<HTMLElement>('.snap-container');
    if (
      snapContainer?.contains(element) &&
      typeof getComputedStyle === 'function' &&
      getComputedStyle(snapContainer).display !== 'contents' &&
      snapContainer.scrollHeight > snapContainer.clientHeight
    ) {
      return snapContainer;
    }
    return null;
  }

  private shouldAllowIntraSectionScroll(direction: 'up' | 'down'): boolean {
    const currentSection = this.sections[this.currentSectionIndex()];
    const currentElement = currentSection ? this.document.getElementById(currentSection.id) : null;
    if (!currentElement || typeof currentElement.getBoundingClientRect !== 'function') {
      return false;
    }

    const rect = currentElement.getBoundingClientRect();
    if (rect.height <= 0) {
      return false;
    }

    const scrollContainer =
      this.getActiveCinemaViewport(currentElement) ?? this.getActiveSnapContainer(currentElement);

    let viewportTop = 0;
    let viewportBottom = window.innerHeight;

    if (scrollContainer && typeof scrollContainer.getBoundingClientRect === 'function') {
      const containerRect = scrollContainer.getBoundingClientRect();
      viewportTop = containerRect.top;
      viewportBottom = containerRect.bottom;

      const canScrollContainer =
        direction === 'down'
          ? scrollContainer.scrollTop + scrollContainer.clientHeight <
            scrollContainer.scrollHeight - SECTION_EDGE_TOLERANCE_PX
          : scrollContainer.scrollTop > SECTION_EDGE_TOLERANCE_PX;

      if (!canScrollContainer) {
        return false;
      }
    }

    if (direction === 'down') {
      return rect.bottom > viewportBottom + SECTION_EDGE_TOLERANCE_PX;
    }
    return rect.top < viewportTop - SECTION_EDGE_TOLERANCE_PX;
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
      const sectionElement = this.document.getElementById(section.id);
      if (sectionElement?.contains(activeElement)) {
        this.currentSectionIndex.set(i);
        break;
      }
    }
  }
}
