import { DestroyRef, DOCUMENT, Injectable, inject, signal } from '@angular/core';

export interface Section {
  id: string;
  label: string;
}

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

  private readonly theEndSection: Section = { id: 'the-end', label: 'The End' };
  private readonly sectionsRevision = signal(0);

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

    const totalCandidateSections = this.baseSections.length + 1;
    this.observeAvailableSections(observer);

    if (this.observedSectionIds.size >= totalCandidateSections) {
      this.destroyRef.onDestroy(() => observer.disconnect());
      return;
    }

    const mutationObserver = new MutationObserver(() => {
      this.observeAvailableSections(observer);

      if (this.observedSectionIds.size >= totalCandidateSections) {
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
    [...this.baseSections, this.theEndSection].forEach((section) => {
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

  private getActiveCinemaViewport(): HTMLElement | null {
    if (typeof window === 'undefined' || typeof getComputedStyle !== 'function') {
      return null;
    }

    const cinemaViewport = this.document.querySelector<HTMLElement>('.cinema-screen-viewport');
    if (
      !cinemaViewport ||
      getComputedStyle(cinemaViewport).display === 'contents' ||
      cinemaViewport.scrollHeight <= cinemaViewport.clientHeight
    ) {
      return null;
    }

    return cinemaViewport;
  }

  private isTheEndVisible(): boolean {
    if (typeof window === 'undefined' || typeof getComputedStyle !== 'function') {
      return false;
    }

    const theEndElement = this.document.getElementById(this.theEndSection.id);
    if (!theEndElement) {
      return false;
    }

    const cinemaViewport = this.getActiveCinemaViewport();
    if (!cinemaViewport?.contains(theEndElement)) {
      return false;
    }

    return getComputedStyle(theEndElement).display !== 'none';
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

  private updateCurrentSectionFromViewportMiddle(): void {
    if (typeof window === 'undefined') return;

    const sections = this.getAllSections();
    const cinemaViewport = this.getActiveCinemaViewport();

    if (cinemaViewport) {
      const viewportMiddle = cinemaViewport.scrollTop + cinemaViewport.clientHeight / 2;

      for (let i = 0; i < sections.length; i++) {
        const sectionElement = this.document.getElementById(sections[i].id);
        if (!sectionElement || !cinemaViewport.contains(sectionElement)) continue;

        const slide = sectionElement.closest<HTMLElement>('.cinema-slide') ?? sectionElement;
        const slideTop = this.getOffsetTopRelativeTo(slide, cinemaViewport);
        const slideBottom = slideTop + slide.offsetHeight;

        if (slideTop <= viewportMiddle && slideBottom >= viewportMiddle) {
          if (i !== this.currentSectionIndex()) {
            this.currentSectionIndex.set(i);
          }
          return;
        }
      }

      let closestIndex = this.currentSectionIndex();
      let minDistance = Number.POSITIVE_INFINITY;

      sections.forEach((section, index) => {
        const sectionElement = this.document.getElementById(section.id);
        if (!sectionElement || !cinemaViewport.contains(sectionElement)) return;

        const slide = sectionElement.closest<HTMLElement>('.cinema-slide') ?? sectionElement;
        const slideTop = this.getOffsetTopRelativeTo(slide, cinemaViewport);
        const slideMiddle = slideTop + slide.offsetHeight / 2;
        const distance = Math.abs(slideMiddle - viewportMiddle);

        if (distance < minDistance) {
          minDistance = distance;
          closestIndex = index;
        }
      });

      if (closestIndex !== this.currentSectionIndex()) {
        this.currentSectionIndex.set(closestIndex);
      }
      return;
    }

    const viewportMiddle = window.innerHeight / 2;

    for (let i = 0; i < sections.length; i++) {
      const sectionElement = this.document.getElementById(sections[i].id);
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
    }
  }

  navigateToNext(): void {
    const sections = this.getAllSections();
    const nextIndex = Math.min(this.currentSectionIndex() + 1, sections.length - 1);
    this.navigateToSection(nextIndex);
  }

  navigateToPrevious(): void {
    const prevIndex = Math.max(this.currentSectionIndex() - 1, 0);
    this.navigateToSection(prevIndex);
  }

  navigateToSection(index: number, behavior: ScrollBehavior = 'smooth'): void {
    this.sectionsRevision.update((revision) => revision + 1);
    const sections = this.getAllSections();
    if (index < 0 || index >= sections.length) return;

    this.currentSectionIndex.set(index);
    const section = sections[index];
    const element = this.document.getElementById(section.id);

    if (element) {
      const cinemaViewport = this.getActiveCinemaViewport();
      if (cinemaViewport?.contains(element)) {
        const slide = element.closest<HTMLElement>('.cinema-slide') ?? element;
        const targetScrollTop = this.getOffsetTopRelativeTo(slide, cinemaViewport);
        cinemaViewport.scrollTo({ top: targetScrollTop, behavior });
      } else {
        element.scrollIntoView({ behavior, block: 'start' });
      }
    }
  }

  getCurrentSection(): Section | undefined {
    return this.getAllSections()[this.currentSectionIndex()];
  }

  getAllSections(): Section[] {
    this.sectionsRevision();
    return this.isTheEndVisible() ? [...this.baseSections, this.theEndSection] : this.baseSections;
  }

  getCurrentIndex(): number {
    return this.currentSectionIndex();
  }

  getTotalSections(): number {
    return this.getAllSections().length;
  }

  updateCurrentSectionFromFocus(): void {
    const activeElement = this.document.activeElement;
    if (!activeElement) return;

    const sections = this.getAllSections();
    // Find which section contains the focused element
    for (let i = 0; i < sections.length; i++) {
      const section = sections[i];
      const sectionElement = this.document.getElementById(section.id);
      if (sectionElement?.contains(activeElement)) {
        this.currentSectionIndex.set(i);
        break;
      }
    }
  }
}
