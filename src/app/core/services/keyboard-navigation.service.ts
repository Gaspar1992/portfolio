import { DestroyRef, DOCUMENT, Injectable, inject, signal } from '@angular/core';
import { ViewModeService } from './view-mode.service';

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
  private readonly viewModeService = inject(ViewModeService);
  private readonly observedSectionIds = new Set<string>();
  private arrowTimerId: ReturnType<typeof setTimeout> | null = null;
  private tabFocusTimerId: ReturnType<typeof setTimeout> | null = null;
  private tabResetTimerId: ReturnType<typeof setTimeout> | null = null;
  private programmaticScrollTimerId: ReturnType<typeof setTimeout> | null = null;
  private isProgrammaticScroll = false;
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
        return;
      }

      if (event.key === '?') {
        event.preventDefault();
        this.isKeyboardPanelOpen.update((open) => !open);
      }
    };

    window.addEventListener('keydown', handleKeyDown);

    this.destroyRef.onDestroy(() => {
      window.removeEventListener('keydown', handleKeyDown);
      if (this.arrowTimerId !== null) clearTimeout(this.arrowTimerId);
      if (this.tabFocusTimerId !== null) clearTimeout(this.tabFocusTimerId);
      if (this.tabResetTimerId !== null) clearTimeout(this.tabResetTimerId);
      if (this.programmaticScrollTimerId !== null) clearTimeout(this.programmaticScrollTimerId);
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

    const tagName = element.tagName?.toUpperCase();
    if (tagName === 'INPUT' || tagName === 'TEXTAREA' || tagName === 'SELECT') {
      return true;
    }

    if (element.isContentEditable) {
      return true;
    }

    if (typeof element.getAttribute === 'function') {
      const contentEditable = element.getAttribute('contenteditable');
      if (contentEditable === '' || contentEditable === 'true') {
        return true;
      }
    }

    if (
      typeof element.closest === 'function' &&
      element.closest('[contenteditable="true"], [contenteditable=""]')
    ) {
      return true;
    }

    return false;
  }

  private getScrollBehavior(): ScrollBehavior {
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    return prefersReducedMotion || this.viewModeService.effectsPaused() ? 'auto' : 'smooth';
  }

  private setupScrollObserver(): void {
    if (typeof window === 'undefined') return;

    const observer = new IntersectionObserver(
      () => {
        // Only update if not currently navigating with keyboard or programmatic scroll
        if (this.isNavigatingWithKeyboard() || this.isProgrammaticScroll) return;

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
      if (
        this.isNavigatingWithKeyboard() ||
        this.isProgrammaticScroll ||
        this.scrollRafId !== null
      ) {
        return;
      }
      this.scrollRafId = requestAnimationFrame(() => {
        this.scrollRafId = null;
        if (!this.isNavigatingWithKeyboard() && !this.isProgrammaticScroll) {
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
      if (behavior === 'smooth') {
        this.isProgrammaticScroll = true;
        if (this.programmaticScrollTimerId !== null) {
          clearTimeout(this.programmaticScrollTimerId);
        }
        this.programmaticScrollTimerId = setTimeout(() => {
          this.isProgrammaticScroll = false;
          this.programmaticScrollTimerId = null;
        }, 800);
      }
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
        cinemaViewport.scrollTo({ top: targetScrollTop, behavior });
      } else {
        element.scrollIntoView({ behavior, block: 'start' });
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
