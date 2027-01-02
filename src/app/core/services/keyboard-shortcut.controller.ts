import type { Signal } from '@angular/core';
import type { KeyboardNavigationService } from './keyboard-navigation.service';
import type { ViewModeService } from './view-mode.service';

const SCROLL_BOUNDARY_EPSILON = 2;

export interface KeyboardShortcutHost {
  readonly document: Document;
  readonly viewMode: ViewModeService;
  readonly nav: KeyboardNavigationService;
  readonly isDesktopViewport: Signal<boolean>;
  getSectionElement(id: string): HTMLElement | null;
  clearPendingFocus(): void;
  scheduleActiveSlideOverflowUpdate(): void;
}

export interface KeyboardShortcutController {
  handleKeyDown(event: KeyboardEvent): void;
  updateCurrentSectionFromFocus(): void;
  destroy(): void;
}

export type KeyboardControllerFactory = (host: KeyboardShortcutHost) => KeyboardShortcutController;

export function createKeyboardShortcutController(
  host: KeyboardShortcutHost
): KeyboardShortcutController {
  let arrowTimerId: ReturnType<typeof setTimeout> | null = null;
  let tabFocusTimerId: ReturnType<typeof setTimeout> | null = null;
  let tabResetTimerId: ReturnType<typeof setTimeout> | null = null;

  const isEditableTarget = (target: EventTarget | null): boolean => {
    const element = target as Partial<HTMLElement> | null;
    if (!element) return false;
    const tag = element.tagName?.toUpperCase();
    return (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      Boolean(element.isContentEditable)
    );
  };

  const isActiveCinemaViewport = (
    cinemaViewport: HTMLElement | null
  ): cinemaViewport is HTMLElement =>
    Boolean(
      cinemaViewport &&
        typeof getComputedStyle === 'function' &&
        getComputedStyle(cinemaViewport).display !== 'contents' &&
        cinemaViewport.scrollHeight > cinemaViewport.clientHeight
    );

  const getOffsetTopRelativeTo = (element: HTMLElement, container: HTMLElement): number => {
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
  };

  const canElementScrollInDirection = (element: HTMLElement, direction: 1 | -1): boolean => {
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
  };

  const canScrollVertically = (target: EventTarget | null, direction: 1 | -1): boolean => {
    const cinemaViewport = host.document.querySelector<HTMLElement>('.cinema-screen-viewport');

    // 1. Check any nested scrollable ancestor of the event target (excluding the cinema viewport itself)
    let current =
      target && typeof (target as HTMLElement).nodeType === 'number'
        ? (target as HTMLElement)
        : null;
    while (current && current !== host.document.body && current !== host.document.documentElement) {
      if (current !== cinemaViewport && canElementScrollInDirection(current, direction)) {
        return true;
      }
      current = current.parentElement;
    }

    const activeSection = host.nav.getCurrentSection();
    const activeElement = activeSection ? host.getSectionElement(activeSection.id) : null;
    if (!activeElement) {
      return false;
    }

    // 2. Desktop Cinema Mode: check if the active slide extends beyond the visible cinema viewport
    if (isActiveCinemaViewport(cinemaViewport) && cinemaViewport.contains(activeElement)) {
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
      const slideTop = getOffsetTopRelativeTo(slide, cinemaViewport);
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
  };

  const triggerKeyboardNavigation = (action: () => void): void => {
    host.nav.isNavigatingWithKeyboard.set(true);
    action();

    if (arrowTimerId !== null) {
      clearTimeout(arrowTimerId);
    }
    arrowTimerId = setTimeout(() => {
      host.nav.isNavigatingWithKeyboard.set(false);
      arrowTimerId = null;
    }, 1000);
  };

  const updateCurrentSectionFromFocus = (): void => {
    const activeElement = host.document.activeElement;
    if (!activeElement) return;

    // Find which section contains the focused element
    const activeSections = host.nav.sections();
    for (let i = 0; i < activeSections.length; i++) {
      const section = activeSections[i];
      const sectionElement = host.getSectionElement(section.id);
      if (sectionElement?.contains(activeElement)) {
        if (host.nav.currentSectionIndex() !== i) {
          host.nav.currentSectionIndex.set(i);
          host.nav.syncCinemaSlideInertState();
          host.scheduleActiveSlideOverflowUpdate();
        }
        break;
      }
    }
  };

  const handleKeyDown = (event: KeyboardEvent): void => {
    // Handle Tab for intra-section navigation
    if (event.key === 'Tab') {
      host.clearPendingFocus();
      host.nav.isNavigatingWithKeyboard.set(true);
      // Let default Tab behavior work, but show indicator
      if (tabFocusTimerId !== null) {
        clearTimeout(tabFocusTimerId);
      }
      tabFocusTimerId = setTimeout(() => {
        updateCurrentSectionFromFocus();
        tabFocusTimerId = null;
      }, 0);

      if (tabResetTimerId !== null) {
        clearTimeout(tabResetTimerId);
      }
      tabResetTimerId = setTimeout(() => {
        host.nav.isNavigatingWithKeyboard.set(false);
        tabResetTimerId = null;
      }, 500);
      return;
    }

    const lowerKey = event.key.toLowerCase();

    // Handle universal Cmd+K / Ctrl+K Command Palette shortcut regardless of mode or focus
    if ((event.metaKey || event.ctrlKey) && !event.altKey && lowerKey === 'k') {
      if (host.nav.isMobileMenuOpen() || host.nav.isKeyboardPanelOpen()) {
        return;
      }
      const openDialog = host.document?.querySelector?.('dialog[open]');
      if (!host.nav.isReelIndexOpen?.() && openDialog && openDialog.id !== 'reel-index-dialog') {
        return;
      }
      event.preventDefault();
      if (typeof host.nav.toggleReelIndex === 'function') {
        host.nav.toggleReelIndex();
      } else {
        host.nav.isReelIndexOpen?.update((open) => !open);
      }
      return;
    }

    if (event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }

    if (isEditableTarget(event.target)) {
      return;
    }

    if (host.nav.isMobileMenuOpen()) {
      return;
    }

    const singleKeyEnabled = host.nav.singleKeyShortcutsEnabled();

    // Handle global shortcuts panel toggle (single-character shortcut)
    if (event.key === '?') {
      if (!singleKeyEnabled || host.nav.isReelIndexOpen?.()) {
        return;
      }
      event.preventDefault();
      host.nav.isKeyboardPanelOpen.update((open) => !open);
      return;
    }

    if (host.nav.isKeyboardPanelOpen()) {
      return;
    }

    // Handle universal Reel Index / Command Palette quick-jump dialog toggle (single-character shortcut)
    if (lowerKey === 'k') {
      if (!singleKeyEnabled) {
        return;
      }
      const openDialog = host.document?.querySelector?.('dialog[open]');
      if (!host.nav.isReelIndexOpen?.() && openDialog && openDialog.id !== 'reel-index-dialog') {
        return;
      }
      event.preventDefault();
      if (typeof host.nav.toggleReelIndex === 'function') {
        host.nav.toggleReelIndex();
      } else {
        host.nav.isReelIndexOpen?.update((open) => !open);
      }
      return;
    }

    if (host.nav.isReelIndexOpen?.()) {
      return;
    }

    // Handle arrow keys for section navigation when container/slide cannot scroll natively
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const direction = event.key === 'ArrowDown' ? 1 : -1;
      if (canScrollVertically(event.target, direction)) {
        return;
      }

      event.preventDefault();
      triggerKeyboardNavigation(() => {
        if (direction === 1) {
          host.nav.navigateToNext();
        } else {
          host.nav.navigateToPrevious();
        }
      });
      return;
    }

    // Handle Home / End for first and last section
    if (event.key === 'Home') {
      event.preventDefault();
      triggerKeyboardNavigation(() => host.nav.navigateToSection(0));
      return;
    }

    if (event.key === 'End') {
      event.preventDefault();
      triggerKeyboardNavigation(() => host.nav.navigateToSection(host.nav.sections().length - 1));
      return;
    }

    if (!singleKeyEnabled) {
      return;
    }

    // Handle direct section jump keys 1-N (1-9 in Desktop Cinema Mode, 1-8 otherwise)
    const activeSectionCount = host.nav.sections().length;
    if (event.key >= '1' && event.key <= String(Math.min(activeSectionCount, 9))) {
      const targetIndex = Number(event.key) - 1;
      event.preventDefault();
      triggerKeyboardNavigation(() => host.nav.navigateToSection(targetIndex));
      return;
    }

    // Handle global projection controls
    if (lowerKey === 'c') {
      if (!host.isDesktopViewport()) {
        return;
      }
      event.preventDefault();
      host.viewMode.toggleMode();
      return;
    }

    if (lowerKey === 't') {
      event.preventDefault();
      host.viewMode.toggleTheme();
      return;
    }

    if (lowerKey === 'p') {
      event.preventDefault();
      host.viewMode.toggleEffects();
    }
  };

  const destroy = (): void => {
    if (arrowTimerId !== null) {
      clearTimeout(arrowTimerId);
      arrowTimerId = null;
    }
    if (tabFocusTimerId !== null) {
      clearTimeout(tabFocusTimerId);
      tabFocusTimerId = null;
    }
    if (tabResetTimerId !== null) {
      clearTimeout(tabResetTimerId);
      tabResetTimerId = null;
    }
  };

  return {
    handleKeyDown,
    updateCurrentSectionFromFocus,
    destroy,
  };
}
