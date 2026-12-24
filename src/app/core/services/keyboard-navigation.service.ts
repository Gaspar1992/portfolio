import { DestroyRef, DOCUMENT, Injectable, inject, signal } from '@angular/core';

export interface Section {
  id: string;
  label: string;
}

interface SectionMetrics {
  top: number;
  bottom: number;
  height: number;
  isIntersecting: boolean;
}

@Injectable({
  providedIn: 'root',
})
export class KeyboardNavigationService {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);
  private readonly observedSections = new Map<string, Element>();
  private readonly sectionMetrics = new Map<string, SectionMetrics>();
  private lastRootMiddle: number | null = null;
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
  private readonly requestedSectionIds = signal<ReadonlySet<string>>(new Set());

  constructor() {
    this.setupHashSectionRequest();
    this.setupKeyboardNavigation();
    this.setupScrollObserver();
    this.setupKeyboardIndicator();
  }

  requestSection(sectionId: string): void {
    if (!this.sections.some((section) => section.id === sectionId)) {
      return;
    }

    if (this.requestedSectionIds().has(sectionId)) {
      return;
    }

    this.requestedSectionIds.update((current) => {
      const next = new Set(current);
      next.add(sectionId);
      return next;
    });
  }

  isSectionRequested(sectionId: string): boolean {
    return this.requestedSectionIds().has(sectionId);
  }

  private setupHashSectionRequest(): void {
    if (typeof window === 'undefined') return;

    const handleHash = () => {
      const rawHash = window.location?.hash ?? '';
      const sectionId = rawHash.replace(/^#/, '');
      if (!sectionId) return;

      const index = this.sections.findIndex((section) => section.id === sectionId);
      if (index !== -1) {
        this.requestSection(sectionId);
        this.currentSectionIndex.set(index);
      }
    };

    handleHash();
    window.addEventListener('hashchange', handleHash);
    this.destroyRef.onDestroy(() => {
      window.removeEventListener('hashchange', handleHash);
    });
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

        event.preventDefault();

        this.isNavigatingWithKeyboard.set(true);

        if (event.key === 'ArrowDown') {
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
      (entries) => {
        for (const entry of entries) {
          const id = entry.target.id;
          if (!id) continue;

          const rect = entry.boundingClientRect;
          this.sectionMetrics.set(id, {
            top: rect.top,
            bottom: rect.bottom,
            height: rect.height,
            isIntersecting: entry.isIntersecting,
          });

          if (entry.rootBounds) {
            this.lastRootMiddle = entry.rootBounds.top + entry.rootBounds.height / 2;
          }
        }

        // Only update if not currently navigating with keyboard
        if (this.isNavigatingWithKeyboard()) return;

        this.updateCurrentSectionFromMetrics();
      },
      {
        threshold: 0,
        rootMargin: '-10% 0px -10% 0px',
      }
    );

    this.observeAvailableSections(observer);

    if (this.areAllSectionsHydrated()) {
      this.destroyRef.onDestroy(() => observer.disconnect());
      return;
    }

    const mutationObserver = new MutationObserver(() => {
      this.observeAvailableSections(observer);

      if (this.areAllSectionsHydrated()) {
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

  private areAllSectionsHydrated(): boolean {
    if (this.observedSections.size < this.sections.length) {
      return false;
    }

    for (const element of this.observedSections.values()) {
      if (element.tagName !== 'SECTION') {
        return false;
      }
    }

    return true;
  }

  private observeAvailableSections(observer: IntersectionObserver): void {
    for (const section of this.sections) {
      const element = this.document.getElementById(section.id);
      const previous = this.observedSections.get(section.id);

      if (!element) {
        if (previous) {
          observer.unobserve(previous);
          this.observedSections.delete(section.id);
          this.sectionMetrics.delete(section.id);
        }
        continue;
      }

      if (previous === element) {
        continue;
      }

      if (previous) {
        observer.unobserve(previous);
      }

      observer.observe(element);
      this.observedSections.set(section.id, element);
    }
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

  private updateCurrentSectionFromMetrics(): void {
    if (this.sectionMetrics.size === 0) return;

    const viewportMiddle =
      this.lastRootMiddle ?? (typeof window !== 'undefined' ? window.innerHeight / 2 : 0);

    let closestIndex = this.currentSectionIndex();
    let minDistance = Number.POSITIVE_INFINITY;
    let intersectingFallbackIndex = -1;

    for (let i = 0; i < this.sections.length; i++) {
      const metrics = this.sectionMetrics.get(this.sections[i].id);
      if (!metrics) continue;

      if (metrics.top <= viewportMiddle && metrics.bottom >= viewportMiddle) {
        if (i !== this.currentSectionIndex()) {
          this.currentSectionIndex.set(i);
        }
        return;
      }

      if (metrics.isIntersecting && intersectingFallbackIndex === -1) {
        intersectingFallbackIndex = i;
      }

      const sectionMiddle = metrics.top + metrics.height / 2;
      const distance = Math.abs(sectionMiddle - viewportMiddle);
      if (distance < minDistance) {
        minDistance = distance;
        closestIndex = i;
      }
    }

    const nextIndex =
      minDistance < Number.POSITIVE_INFINITY
        ? closestIndex
        : intersectingFallbackIndex !== -1
          ? intersectingFallbackIndex
          : this.currentSectionIndex();

    if (nextIndex !== this.currentSectionIndex()) {
      this.currentSectionIndex.set(nextIndex);
    }
  }

  private updateCurrentSectionFromViewportMiddle(): void {
    if (typeof window === 'undefined') return;

    const viewportMiddle = window.innerHeight / 2;
    let closestIndex = this.currentSectionIndex();
    let minDistance = Number.POSITIVE_INFINITY;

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

      const sectionMiddle = rect.top + rect.height / 2;
      const distance = Math.abs(sectionMiddle - viewportMiddle);
      if (distance < minDistance) {
        minDistance = distance;
        closestIndex = i;
      }
    }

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

    const section = this.sections[index];
    this.requestSection(section.id);
    this.currentSectionIndex.set(index);
    const element = this.document.getElementById(section.id);

    if (element) {
      const cinemaViewport = this.document.querySelector<HTMLElement>('.cinema-screen-viewport');
      if (
        cinemaViewport?.contains(element) &&
        typeof getComputedStyle === 'function' &&
        getComputedStyle(cinemaViewport).display !== 'contents' &&
        cinemaViewport.scrollHeight > cinemaViewport.clientHeight
      ) {
        const slide = element.closest<HTMLElement>('.cinema-slide') ?? element;
        const viewportRect = cinemaViewport.getBoundingClientRect();
        const slideRect = slide.getBoundingClientRect();
        const targetScrollTop = cinemaViewport.scrollTop + (slideRect.top - viewportRect.top);
        cinemaViewport.scrollTo({ top: targetScrollTop, behavior: 'smooth' });
      } else {
        element.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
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
      const sectionElement = this.document.getElementById(section.id);
      if (sectionElement?.contains(activeElement)) {
        this.currentSectionIndex.set(i);
        break;
      }
    }
  }
}
