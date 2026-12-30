import type { Signal } from '@angular/core';
import type { KeyboardNavigationService } from './keyboard-navigation.service';
import type { ViewModeService } from './view-mode.service';

const SCROLL_BOUNDARY_EPSILON = 2;
const SCROLL_SHIFT_TOLERANCE = 8;
const CINEMA_TARGET_SCROLL_PADDING_PX = 24;
const CINEMA_INTERACTIVE_INTERSECTION_RATIO = 0.25;
const FOCUSED_SECTION_RESIZE_GUARD_MS = 350;

export interface CinemaNavigationHost {
  readonly document: Document;
  readonly viewMode: ViewModeService;
  readonly nav: KeyboardNavigationService;
  readonly isDesktopCinema: Signal<boolean>;
  readonly isDesktopViewport: Signal<boolean>;
  readonly sectionIndexById: Signal<ReadonlyMap<string, number>>;
  readonly intersectionEntries: ReadonlyMap<string, IntersectionObserverEntry>;
  getSectionElement(id: string): HTMLElement | null;
  getPendingNavSectionId(): string | null;
  resolvePendingTargetElement(sectionElement: HTMLElement): HTMLElement | null;
  clearPendingNavigation(): void;
  extendPendingNavigation?(): void;
  realignPendingNavigation(): void;
}

export interface CinemaNavigationController {
  attachObservers(root: HTMLElement | null): void;
  observeResizeTargets(): void;
  detachObservers(): void;
  clearPendingNavigation(): void;
  blurPreviousSlide(sectionId: string): void;
  isWithinFocusedSectionResizeGuard(sectionId: string): boolean;
  handleActiveSectionMutation(records: MutationRecord[]): void;
  cancelScheduledActiveSlideOverflowUpdate(): void;
  scheduleActiveSlideOverflowUpdate(): void;
  syncCinemaSlideInertState(): void;
  updateActiveSlideOverflow(): void;
  realignPendingNavigation(
    element: HTMLElement,
    targetElement: HTMLElement | null,
    activeNavElement: HTMLElement
  ): boolean;
  scrollToSectionElement(
    sectionId: string,
    element: HTMLElement,
    targetElement: HTMLElement | null,
    activeNavElement: HTMLElement,
    resolvedBehavior: ScrollBehavior
  ): boolean;
  destroy(): void;
}

export type CinemaControllerFactory = (host: CinemaNavigationHost) => CinemaNavigationController;

export function createCinemaNavigationController(
  host: CinemaNavigationHost
): CinemaNavigationController {
  const observedResizeTargets = new Map<string, Element>();
  let resizeObserver: ResizeObserver | null = null;
  let viewportScrollCleanup: (() => void) | null = null;
  let overflowUpdateRafId: number | null = null;
  let focusedSectionResizeUntil = 0;
  let focusedSectionResizeId: string | null = null;
  let focusedSectionResizeScrollTop: number | null = null;
  let pendingNavElement: HTMLElement | null = null;
  let pendingNavTargetScrollTop: number | null = null;
  let pendingNavLastScrollTop: number | null = null;
  let pendingNavDirection: 1 | -1 | 0 = 0;
  let pendingNavBehavior: ScrollBehavior | null = null;
  let pendingNavRealignRafId: number | null = null;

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

  const slideContainsElement = (slide: HTMLElement | null, target: Element | null): boolean =>
    Boolean(slide && target && typeof slide.contains === 'function' && slide.contains(target));

  const setSlideInertState = (slide: HTMLElement, shouldBeInert: boolean): boolean => {
    let mutated = false;
    if (Boolean(slide.inert) !== shouldBeInert) {
      slide.inert = shouldBeInert;
      mutated = true;
    }
    const hasInertAttr =
      typeof slide.hasAttribute === 'function' ? slide.hasAttribute('inert') : shouldBeInert;
    if (shouldBeInert && !hasInertAttr) {
      slide.setAttribute('inert', '');
      mutated = true;
    } else if (!shouldBeInert && hasInertAttr) {
      slide.removeAttribute('inert');
      mutated = true;
    }
    return mutated;
  };

  const getCurrentViewportScrollTop = (): number => {
    const cinemaViewport = host.document.querySelector<HTMLElement>('.cinema-screen-viewport');
    if (host.isDesktopCinema() && isActiveCinemaViewport(cinemaViewport)) {
      return cinemaViewport.scrollTop;
    }
    return typeof window !== 'undefined' ? (window.scrollY ?? 0) : 0;
  };

  const recordFocusedSectionResize = (sectionId: string): void => {
    focusedSectionResizeId = sectionId;
    focusedSectionResizeUntil = Date.now() + FOCUSED_SECTION_RESIZE_GUARD_MS;
    focusedSectionResizeScrollTop = getCurrentViewportScrollTop();
  };

  const isWithinFocusedSectionResizeGuard = (sectionId: string): boolean => {
    if (focusedSectionResizeId !== sectionId || Date.now() > focusedSectionResizeUntil) {
      return false;
    }
    if (focusedSectionResizeScrollTop === null) {
      return true;
    }
    const currentScrollTop = getCurrentViewportScrollTop();
    return Math.abs(currentScrollTop - focusedSectionResizeScrollTop) <= SCROLL_SHIFT_TOLERANCE;
  };

  const handleActiveSectionResize = (entries: ResizeObserverEntry[]): void => {
    const activeSection = host.nav.getCurrentSection();
    if (!activeSection) return;
    const activeElement = host.getSectionElement(activeSection.id);
    if (!activeElement) return;
    const activeSlide =
      typeof activeElement.closest === 'function'
        ? (activeElement.closest<HTMLElement>('.cinema-slide') ?? activeElement)
        : activeElement;
    if (!slideContainsElement(activeSlide, host.document.activeElement)) return;

    const resizedActive = entries.some(
      (entry) =>
        entry.target === activeSlide ||
        entry.target === activeElement ||
        (typeof activeSlide.contains === 'function' && activeSlide.contains(entry.target))
    );

    if (resizedActive) {
      recordFocusedSectionResize(activeSection.id);
    }
  };

  const handleActiveSectionMutation = (records: MutationRecord[]): void => {
    const activeSection = host.nav.getCurrentSection();
    if (!activeSection) return;
    const activeElement = host.getSectionElement(activeSection.id);
    if (!activeElement) return;
    const activeSlide =
      typeof activeElement.closest === 'function'
        ? (activeElement.closest<HTMLElement>('.cinema-slide') ?? activeElement)
        : activeElement;
    if (!slideContainsElement(activeSlide, host.document.activeElement)) return;

    const mutatedActive = records.some(
      (record) =>
        record.target === activeSlide ||
        record.target === activeElement ||
        (typeof activeSlide.contains === 'function' && activeSlide.contains(record.target))
    );

    if (mutatedActive) {
      recordFocusedSectionResize(activeSection.id);
    }
  };

  const cancelScheduledActiveSlideOverflowUpdate = (): void => {
    if (overflowUpdateRafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(overflowUpdateRafId);
    }
    overflowUpdateRafId = null;
  };

  const updateActiveSlideOverflow = (): void => {
    cancelScheduledActiveSlideOverflowUpdate();
    if (!host.isDesktopCinema()) {
      host.nav.activeSlideOverflowTop.set(false);
      host.nav.activeSlideOverflowBottom.set(false);
      return;
    }

    const cinemaViewport = host.document.querySelector<HTMLElement>('.cinema-screen-viewport');
    const activeSection = host.nav.getCurrentSection();
    const activeElement = activeSection ? host.getSectionElement(activeSection.id) : null;

    if (
      !activeElement ||
      !isActiveCinemaViewport(cinemaViewport) ||
      !cinemaViewport.contains(activeElement)
    ) {
      host.nav.activeSlideOverflowTop.set(false);
      host.nav.activeSlideOverflowBottom.set(false);
      return;
    }

    const slide =
      typeof activeElement.closest === 'function'
        ? (activeElement.closest<HTMLElement>('.cinema-slide') ?? activeElement)
        : activeElement;
    const slideTop = getOffsetTopRelativeTo(slide, cinemaViewport);
    const slideHeight = Math.max(slide.offsetHeight || 0, slide.scrollHeight || 0);

    if (slideHeight <= cinemaViewport.clientHeight + SCROLL_BOUNDARY_EPSILON) {
      host.nav.activeSlideOverflowTop.set(false);
      host.nav.activeSlideOverflowBottom.set(false);
      return;
    }

    const viewportTop = cinemaViewport.scrollTop;
    const viewportBottom = viewportTop + cinemaViewport.clientHeight;
    const slideBottom = slideTop + slideHeight;

    host.nav.activeSlideOverflowTop.set(viewportTop > slideTop + SCROLL_BOUNDARY_EPSILON);
    host.nav.activeSlideOverflowBottom.set(viewportBottom < slideBottom - SCROLL_BOUNDARY_EPSILON);
  };

  const scheduleActiveSlideOverflowUpdate = (): void => {
    if (!host.isDesktopCinema()) {
      cancelScheduledActiveSlideOverflowUpdate();
      host.nav.activeSlideOverflowTop.set(false);
      host.nav.activeSlideOverflowBottom.set(false);
      return;
    }

    if (typeof requestAnimationFrame !== 'function') {
      updateActiveSlideOverflow();
      return;
    }

    if (overflowUpdateRafId !== null) {
      return;
    }

    overflowUpdateRafId = requestAnimationFrame(() => {
      overflowUpdateRafId = requestAnimationFrame(() => {
        overflowUpdateRafId = null;
        updateActiveSlideOverflow();
      });
    });
  };

  const syncCinemaSlideInertState = (): void => {
    if (typeof host.document?.querySelectorAll !== 'function') return;
    const slides = host.document.querySelectorAll<HTMLElement>('.cinema-slide');
    if (slides.length === 0) return;

    const cinemaStylesLoaded = host.viewMode.cinemaStylesLoaded
      ? host.viewMode.cinemaStylesLoaded()
      : false;
    const isCinemaDesktop =
      host.viewMode.mode() === 'cinema' && host.isDesktopViewport() && cinemaStylesLoaded;
    if (!isCinemaDesktop) {
      slides.forEach((slide) => {
        setSlideInertState(slide, false);
      });
      return;
    }

    const activeSection = host.nav.getCurrentSection();
    const activeElement = activeSection ? host.getSectionElement(activeSection.id) : null;
    const activeSlide =
      activeElement && typeof activeElement.closest === 'function'
        ? activeElement.closest<HTMLElement>('.cinema-slide')
        : null;

    const isPendingNavigation = host.getPendingNavSectionId() !== null;
    const intersectingSlides = new Set<HTMLElement>();
    if (!isPendingNavigation) {
      for (const [sectionId, entry] of host.intersectionEntries) {
        const rootBounds = entry.rootBounds;
        const rect = entry.boundingClientRect;
        const viewportCoverage =
          rootBounds && rootBounds.height > 0 && rect && rect.height > rootBounds.height
            ? Math.max(
                0,
                Math.min(rect.bottom, rootBounds.bottom) - Math.max(rect.top, rootBounds.top)
              ) / rootBounds.height
            : 0;
        const effectiveRatio = Math.max(entry.intersectionRatio ?? 0, viewportCoverage);
        if (!entry.isIntersecting || effectiveRatio < CINEMA_INTERACTIVE_INTERSECTION_RATIO) {
          continue;
        }
        const sectionEl = host.getSectionElement(sectionId) ?? (entry.target as HTMLElement | null);
        const slide =
          sectionEl && typeof sectionEl.closest === 'function'
            ? sectionEl.closest<HTMLElement>('.cinema-slide')
            : null;
        if (slide) {
          intersectingSlides.add(slide);
        }
      }
    }

    const focusedElement = host.document.activeElement;

    if (!activeSlide && intersectingSlides.size === 0) return;

    let mutated = false;
    slides.forEach((slide) => {
      const shouldStayInteractive =
        slide === activeSlide ||
        (!isPendingNavigation && intersectingSlides.has(slide)) ||
        slideContainsElement(slide, focusedElement);

      if (setSlideInertState(slide, !shouldStayInteractive)) {
        mutated = true;
      }
    });

    if (mutated && overflowUpdateRafId !== null) {
      cancelScheduledActiveSlideOverflowUpdate();
      scheduleActiveSlideOverflowUpdate();
    }
  };

  const getCinemaScrollPaddingTop = (cinemaViewport: HTMLElement): number => {
    if (typeof getComputedStyle === 'function') {
      const parsed = Number.parseFloat(getComputedStyle(cinemaViewport).scrollPaddingTop || '');
      if (Number.isFinite(parsed) && parsed > 0) {
        return parsed;
      }
    }
    return CINEMA_TARGET_SCROLL_PADDING_PX;
  };

  const computeTargetScrollTop = (
    sectionElement: HTMLElement,
    cinemaViewport: HTMLElement,
    targetElement: HTMLElement | null
  ): number => {
    const slide =
      typeof sectionElement.closest === 'function'
        ? (sectionElement.closest<HTMLElement>('.cinema-slide') ?? sectionElement)
        : sectionElement;
    const slideTop = getOffsetTopRelativeTo(slide, cinemaViewport);
    if (
      !targetElement ||
      targetElement === sectionElement ||
      targetElement === slide ||
      !cinemaViewport.contains(targetElement)
    ) {
      return slideTop;
    }

    const targetOffsetTop = getOffsetTopRelativeTo(targetElement, cinemaViewport);
    const paddingTop = getCinemaScrollPaddingTop(cinemaViewport);
    return Math.max(slideTop, targetOffsetTop - paddingTop);
  };

  const getPendingTargetScrollTop = (cinemaViewport: HTMLElement): number | null => {
    const pendingNavSectionId = host.getPendingNavSectionId();
    if (!pendingNavSectionId) return null;
    const element = host.getSectionElement(pendingNavSectionId);
    if (!element || !cinemaViewport.contains(element)) return null;
    const targetElement = host.resolvePendingTargetElement(element);
    return computeTargetScrollTop(element, cinemaViewport, targetElement);
  };

  const hasScrolledAwayFromPendingTarget = (
    currentScrollTop: number,
    previousTargetScrollTop: number,
    currentTargetScrollTop: number
  ): boolean => {
    if (pendingNavLastScrollTop === null) return false;

    const previousDistanceToPreviousTarget = Math.abs(
      pendingNavLastScrollTop - previousTargetScrollTop
    );
    const currentDistanceToPreviousTarget = Math.abs(currentScrollTop - previousTargetScrollTop);
    const movedAwayFromPreviousTarget =
      currentDistanceToPreviousTarget > previousDistanceToPreviousTarget + SCROLL_SHIFT_TOLERANCE;

    const previousDistanceToCurrentTarget = Math.abs(
      pendingNavLastScrollTop - currentTargetScrollTop
    );
    const currentDistanceToCurrentTarget = Math.abs(currentScrollTop - currentTargetScrollTop);
    const movedAwayFromCurrentTarget =
      currentDistanceToCurrentTarget > previousDistanceToCurrentTarget + SCROLL_SHIFT_TOLERANCE;

    return movedAwayFromPreviousTarget && movedAwayFromCurrentTarget;
  };

  const handlePendingNavigationViewportScroll = (cinemaViewport: HTMLElement): void => {
    const pendingNavSectionId = host.getPendingNavSectionId();
    if (
      !pendingNavSectionId ||
      pendingNavTargetScrollTop === null ||
      pendingNavLastScrollTop === null
    ) {
      return;
    }

    const sectionElement = host.getSectionElement(pendingNavSectionId);
    const currentElement = sectionElement
      ? (host.resolvePendingTargetElement(sectionElement) ?? sectionElement)
      : null;
    if (
      pendingNavElement !== null &&
      currentElement !== null &&
      currentElement !== pendingNavElement
    ) {
      return;
    }

    const currentScrollTop = cinemaViewport.scrollTop;
    const currentTargetScrollTop =
      getPendingTargetScrollTop(cinemaViewport) ?? pendingNavTargetScrollTop;

    // When an instant realignment interrupts an in-flight smooth scroll, Chromium's compositor
    // can commit one residual smooth-scroll frame overshooting past the target before RAF runs.
    if (pendingNavRealignRafId !== null && pendingNavDirection !== 0) {
      const overshotInNavDirection =
        pendingNavDirection === 1
          ? currentScrollTop > currentTargetScrollTop
          : currentScrollTop < currentTargetScrollTop;
      if (overshotInNavDirection) {
        return;
      }
    }

    if (
      hasScrolledAwayFromPendingTarget(
        currentScrollTop,
        pendingNavTargetScrollTop,
        currentTargetScrollTop
      )
    ) {
      host.clearPendingNavigation();
      return;
    }

    if (
      pendingNavBehavior === 'smooth' &&
      currentScrollTop !== pendingNavLastScrollTop &&
      Math.abs(currentScrollTop - currentTargetScrollTop) > SCROLL_SHIFT_TOLERANCE
    ) {
      host.extendPendingNavigation?.();
    }

    pendingNavLastScrollTop = currentScrollTop;
  };

  const clearPendingNavigation = (): void => {
    if (pendingNavRealignRafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(pendingNavRealignRafId);
      pendingNavRealignRafId = null;
    }
    pendingNavElement = null;
    pendingNavTargetScrollTop = null;
    pendingNavLastScrollTop = null;
    pendingNavDirection = 0;
    pendingNavBehavior = null;
  };

  const observeResizeTargets = (): void => {
    if (!resizeObserver) {
      return;
    }

    const activeSections = host.nav.sections();
    const activeIds = host.sectionIndexById();

    for (const [sectionId, resizeEl] of observedResizeTargets) {
      if (!activeIds.has(sectionId)) {
        resizeObserver.unobserve(resizeEl);
        observedResizeTargets.delete(sectionId);
      }
    }

    activeSections.forEach((section) => {
      const element = host.document.getElementById(section.id);
      if (!element) {
        const previousResizeTarget = observedResizeTargets.get(section.id);
        if (previousResizeTarget) {
          resizeObserver?.unobserve(previousResizeTarget);
          observedResizeTargets.delete(section.id);
        }
        return;
      }

      const resizeTarget =
        typeof element.closest === 'function'
          ? (element.closest<HTMLElement>('.cinema-slide') ?? element)
          : element;
      const previousResizeTarget = observedResizeTargets.get(section.id);
      if (previousResizeTarget !== resizeTarget) {
        if (previousResizeTarget) {
          resizeObserver?.unobserve(previousResizeTarget);
        }
        resizeObserver?.observe(resizeTarget);
        observedResizeTargets.set(section.id, resizeTarget);
      }
    });
  };

  const detachObservers = (): void => {
    cancelScheduledActiveSlideOverflowUpdate();
    resizeObserver?.disconnect();
    resizeObserver = null;
    viewportScrollCleanup?.();
    viewportScrollCleanup = null;
    observedResizeTargets.clear();
  };

  const attachObservers = (root: HTMLElement | null): void => {
    detachObservers();
    if (!host.isDesktopCinema()) {
      return;
    }

    if (typeof ResizeObserver !== 'undefined') {
      resizeObserver = new ResizeObserver((entries) => {
        if (host.getPendingNavSectionId() !== null) {
          host.realignPendingNavigation();
        } else {
          handleActiveSectionResize(entries);
        }
        scheduleActiveSlideOverflowUpdate();
      });
      observeResizeTargets();
    }

    if (root && typeof root.addEventListener === 'function') {
      const handleViewportScroll = () => {
        handlePendingNavigationViewportScroll(root);
        scheduleActiveSlideOverflowUpdate();
      };
      root.addEventListener('scroll', handleViewportScroll, { passive: true });
      viewportScrollCleanup = () => {
        root.removeEventListener('scroll', handleViewportScroll);
      };
    }
  };

  const realignPendingNavigation = (
    element: HTMLElement,
    targetElement: HTMLElement | null,
    activeNavElement: HTMLElement
  ): boolean => {
    const cinemaViewport = host.document.querySelector<HTMLElement>('.cinema-screen-viewport');
    if (
      !host.isDesktopCinema() ||
      !isActiveCinemaViewport(cinemaViewport) ||
      !cinemaViewport.contains(element)
    ) {
      return false;
    }

    const targetScrollTop = computeTargetScrollTop(element, cinemaViewport, targetElement);
    const previousTargetScrollTop = pendingNavTargetScrollTop;
    const targetElementChanged =
      pendingNavElement !== null && pendingNavElement !== activeNavElement;

    if (
      !targetElementChanged &&
      previousTargetScrollTop !== null &&
      pendingNavLastScrollTop !== null
    ) {
      if (
        hasScrolledAwayFromPendingTarget(
          cinemaViewport.scrollTop,
          previousTargetScrollTop,
          targetScrollTop
        )
      ) {
        host.clearPendingNavigation();
        return true;
      }
      pendingNavLastScrollTop = cinemaViewport.scrollTop;
    }

    if (
      !targetElementChanged &&
      previousTargetScrollTop !== null &&
      Math.abs(targetScrollTop - previousTargetScrollTop) <= SCROLL_BOUNDARY_EPSILON
    ) {
      return true;
    }

    if (Math.abs(cinemaViewport.scrollTop - targetScrollTop) <= SCROLL_BOUNDARY_EPSILON) {
      pendingNavElement = activeNavElement;
      pendingNavTargetScrollTop = targetScrollTop;
      pendingNavLastScrollTop = cinemaViewport.scrollTop;
      return true;
    }

    return false;
  };

  const scrollToSectionElement = (
    sectionId: string,
    element: HTMLElement,
    targetElement: HTMLElement | null,
    activeNavElement: HTMLElement,
    resolvedBehavior: ScrollBehavior
  ): boolean => {
    const cinemaViewport = host.document.querySelector<HTMLElement>('.cinema-screen-viewport');
    if (
      !host.isDesktopCinema() ||
      !isActiveCinemaViewport(cinemaViewport) ||
      !cinemaViewport.contains(element)
    ) {
      return false;
    }

    const targetScrollTop = computeTargetScrollTop(element, cinemaViewport, targetElement);
    const scrollTopBefore = cinemaViewport.scrollTop;
    const isPending = host.getPendingNavSectionId() === sectionId;
    const wasSmoothPending =
      isPending && pendingNavBehavior === 'smooth' && resolvedBehavior === 'instant';

    cinemaViewport.scrollTo?.({ top: targetScrollTop, behavior: resolvedBehavior });
    if (isPending) {
      pendingNavElement = activeNavElement;
      pendingNavTargetScrollTop = targetScrollTop;
      pendingNavLastScrollTop = cinemaViewport.scrollTop;
      if (pendingNavDirection === 0 && targetScrollTop !== scrollTopBefore) {
        pendingNavDirection = targetScrollTop > scrollTopBefore ? 1 : -1;
      }
      pendingNavBehavior = resolvedBehavior;

      if (wasSmoothPending && typeof requestAnimationFrame === 'function') {
        if (pendingNavRealignRafId !== null && typeof cancelAnimationFrame === 'function') {
          cancelAnimationFrame(pendingNavRealignRafId);
        }
        pendingNavRealignRafId = requestAnimationFrame(() => {
          pendingNavRealignRafId = null;
          if (host.getPendingNavSectionId() !== sectionId) return;
          const liveTargetScrollTop = getPendingTargetScrollTop(cinemaViewport);
          if (liveTargetScrollTop === null) return;
          if (Math.abs(cinemaViewport.scrollTop - liveTargetScrollTop) > SCROLL_BOUNDARY_EPSILON) {
            cinemaViewport.scrollTo?.({ top: liveTargetScrollTop, behavior: 'instant' });
            pendingNavTargetScrollTop = liveTargetScrollTop;
            pendingNavLastScrollTop = cinemaViewport.scrollTop;
            scheduleActiveSlideOverflowUpdate();
          }
        });
      }
    }

    return true;
  };

  const blurPreviousSlide = (sectionId: string): void => {
    const targetElement = host.getSectionElement(sectionId);
    const targetSlide =
      targetElement && typeof targetElement.closest === 'function'
        ? (targetElement.closest<HTMLElement>('.cinema-slide') ?? targetElement)
        : targetElement;
    const focusedElement = host.document.activeElement as HTMLElement | null;
    if (
      focusedElement &&
      typeof focusedElement.blur === 'function' &&
      typeof focusedElement.closest === 'function'
    ) {
      const focusedSlide = focusedElement.closest<HTMLElement>('.cinema-slide');
      if (focusedSlide && focusedSlide !== targetSlide) {
        focusedElement.blur();
      }
    }
  };

  const destroy = (): void => {
    detachObservers();
    clearPendingNavigation();
  };

  return {
    attachObservers,
    observeResizeTargets,
    detachObservers,
    clearPendingNavigation,
    blurPreviousSlide,
    isWithinFocusedSectionResizeGuard,
    handleActiveSectionMutation,
    cancelScheduledActiveSlideOverflowUpdate,
    scheduleActiveSlideOverflowUpdate,
    syncCinemaSlideInertState,
    updateActiveSlideOverflow,
    realignPendingNavigation,
    scrollToSectionElement,
    destroy,
  };
}
