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
  private readonly intersectionEntries = new Map<string, IntersectionObserverEntry>();
  private arrowTimerId: ReturnType<typeof setTimeout> | null = null;
  private tabFocusTimerId: ReturnType<typeof setTimeout> | null = null;
  private tabResetTimerId: ReturnType<typeof setTimeout> | null = null;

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

    afterNextRender(() => {
      this.cacheSectionElements();
      this.hasRendered.set(true);
    });

    effect((onCleanup) => {
      if (!this.hasRendered()) return;

      const mode = this.viewModeService.mode();
      const isDesktop = this.isDesktopViewport();
      const observer = this.createScrollObserver(mode, isDesktop);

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
          const sectionId = (entry.target as HTMLElement).id;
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

    this.sections.forEach((section) => {
      const element = this.getSectionElement(section.id);
      if (element) {
        observer.observe(element);
      }
    });

    return observer;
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
    if (nextIndex !== -1 && nextIndex !== this.currentSectionIndex()) {
      this.currentSectionIndex.set(nextIndex);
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
    const element = this.getSectionElement(section.id);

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
      const sectionElement = this.getSectionElement(section.id);
      if (sectionElement?.contains(activeElement)) {
        this.currentSectionIndex.set(i);
        break;
      }
    }
  }
}
