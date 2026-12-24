import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KeyboardNavigationService } from './keyboard-navigation.service';
import { ViewModeService } from './view-mode.service';

interface MockIntersectionObserverInstance {
  callback: IntersectionObserverCallback;
  options?: IntersectionObserverInit | undefined;
  observed: Element[];
  observe: ReturnType<typeof vi.fn>;
  unobserve: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
}

const createRect = (top: number, height: number): DOMRectReadOnly =>
  ({
    top,
    bottom: top + height,
    left: 0,
    right: 1000,
    width: 1000,
    height,
    x: 0,
    y: top,
    toJSON: () => ({}),
  }) as DOMRectReadOnly;

const createEntry = (
  target: Element,
  {
    isIntersecting = true,
    intersectionRatio = 0.5,
    top = 0,
    height = 500,
    rootTop = 0,
    rootHeight = 900,
    time = 100,
  }: {
    isIntersecting?: boolean;
    intersectionRatio?: number;
    top?: number;
    height?: number;
    rootTop?: number;
    rootHeight?: number;
    time?: number;
  } = {}
): IntersectionObserverEntry =>
  ({
    target,
    isIntersecting,
    intersectionRatio,
    boundingClientRect: createRect(top, height),
    rootBounds: createRect(rootTop, rootHeight),
    intersectionRect: createRect(top, height),
    time,
  }) as IntersectionObserverEntry;

describe('KeyboardNavigationService', () => {
  let service: KeyboardNavigationService;
  let viewModeService: ViewModeService;
  let appRef: ApplicationRef;
  let listeners: Record<string, ((e: Event | unknown) => void)[]>;
  let observerInstances: MockIntersectionObserverInstance[];
  let mediaQueryMatches: boolean;
  let mediaQueryListeners: ((e: MediaQueryListEvent) => void)[];
  let removeMediaQueryListenerSpy: ReturnType<typeof vi.fn>;
  let mockInnerWidth: number;

  const triggerEvent = (name: string, event: Event | unknown) => {
    listeners[name]?.forEach((fn) => {
      fn(event);
    });
  };

  const triggerMediaQueryChange = (matches: boolean) => {
    mediaQueryMatches = matches;
    mediaQueryListeners.forEach((fn) => {
      fn({ matches } as MediaQueryListEvent);
    });
  };

  const flushRenderAndEffects = () => {
    appRef.tick();
    TestBed.flushEffects();
  };

  beforeEach(() => {
    mockInnerWidth = 1280;
    observerInstances = [];
    mediaQueryMatches = true;
    mediaQueryListeners = [];
    removeMediaQueryListenerSpy = vi.fn();
    class MockIntersectionObserver {
      observed: Element[] = [];
      observe = vi.fn((el: Element) => {
        this.observed.push(el);
      });
      unobserve = vi.fn();
      disconnect = vi.fn();

      constructor(
        public callback: IntersectionObserverCallback,
        public options?: IntersectionObserverInit
      ) {
        observerInstances.push(this);
      }
    }
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);

    TestBed.configureTestingModule({});

    listeners = {};
    vi.stubGlobal('window', {
      ...window,
      addEventListener: vi.fn((event: string, handler: (e: Event | unknown) => void) => {
        listeners[event] = listeners[event] || [];
        listeners[event].push(handler);
      }),
      removeEventListener: vi.fn(),
      matchMedia: vi.fn((query: string) => ({
        matches:
          query === '(min-width: 1024px)' ? mediaQueryMatches && mockInnerWidth >= 1024 : false,
        media: query,
        addEventListener: vi.fn((_event: string, handler: (e: MediaQueryListEvent) => void) => {
          mediaQueryListeners.push(handler);
        }),
        removeEventListener: removeMediaQueryListenerSpy,
      })),
      innerHeight: 1000,
      innerWidth: mockInnerWidth,
    });

    viewModeService = TestBed.inject(ViewModeService);
    viewModeService.mode.set('cinema');
    appRef = TestBed.inject(ApplicationRef);
    service = TestBed.inject(KeyboardNavigationService);
  });

  afterEach(() => {
    document.body.innerHTML = '';
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('should return 9 sections including #the-end in desktop Cinema Mode and 8 in Standard Mode', () => {
    const cinemaSections = service.getAllSections();
    expect(cinemaSections.length).toBe(9);
    expect(cinemaSections[0].id).toBe('hero');
    expect(cinemaSections[8].id).toBe('the-end');

    viewModeService.mode.set('standard');
    const standardSections = service.getAllSections();
    expect(standardSections.length).toBe(8);
    expect(standardSections[7].id).toBe('contact');
  });

  it('should return current section', () => {
    service.currentSectionIndex.set(1);
    const section = service.getCurrentSection();
    expect(section?.id).toBe('about');
  });

  it('should navigate to next section and focus destination with tabindex="-1"', () => {
    service.currentSectionIndex.set(0);
    const sectionEl = document.createElement('section');
    sectionEl.id = 'about';
    sectionEl.scrollIntoView = vi.fn();
    const focusSpy = vi.spyOn(sectionEl, 'focus');
    vi.spyOn(document, 'getElementById').mockReturnValue(sectionEl);

    service.navigateToNext();

    expect(service.currentSectionIndex()).toBe(1);
    expect(document.getElementById).toHaveBeenCalledWith('about');
    expect(sectionEl.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
    expect(sectionEl.getAttribute('tabindex')).toBe('-1');
    expect(focusSpy).toHaveBeenCalledWith({ preventScroll: true });
  });

  it('should navigate to previous section', () => {
    service.currentSectionIndex.set(2);
    const mockElement = { scrollIntoView: vi.fn() };
    vi.spyOn(document, 'getElementById').mockReturnValue(mockElement as unknown as HTMLElement);

    service.navigateToPrevious();

    expect(service.currentSectionIndex()).toBe(1);
    expect(document.getElementById).toHaveBeenCalledWith('about');
    expect(mockElement.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
  });

  it('should not navigate past bounds in Cinema Mode or Standard Mode', () => {
    service.currentSectionIndex.set(0);
    service.navigateToPrevious();
    expect(service.currentSectionIndex()).toBe(0);

    // Cinema Mode has 9 sections (0..8 including #the-end)
    service.currentSectionIndex.set(8);
    service.navigateToNext();
    expect(service.currentSectionIndex()).toBe(8);

    // Standard Mode has 8 sections (0..7)
    viewModeService.mode.set('standard');
    service.currentSectionIndex.set(7);
    service.navigateToNext();
    expect(service.currentSectionIndex()).toBe(7);
  });

  it('should get total sections', () => {
    expect(service.getTotalSections()).toBe(9);
    viewModeService.mode.set('standard');
    expect(service.getTotalSections()).toBe(8);
  });

  it('should get current index', () => {
    service.currentSectionIndex.set(3);
    expect(service.getCurrentIndex()).toBe(3);
  });

  it('should update current section from focus', () => {
    const mockActiveElement = {};
    vi.spyOn(document, 'activeElement', 'get').mockReturnValue(
      mockActiveElement as unknown as HTMLElement
    );
    vi.spyOn(document, 'getElementById').mockImplementation((id) => {
      if (id === 'experience') {
        return { contains: (el: unknown) => el === mockActiveElement } as unknown as HTMLElement;
      }
      return { contains: () => false } as unknown as HTMLElement;
    });

    service.updateCurrentSectionFromFocus();

    expect(service.currentSectionIndex()).toBe(2); // 'experience'
  });

  it('should isolate inactive cinema slides with inert and clear inert in Standard Mode or < 1024px', () => {
    const heroSlide = document.createElement('div');
    heroSlide.className = 'cinema-slide';
    const heroSection = document.createElement('section');
    heroSection.id = 'hero';
    heroSlide.appendChild(heroSection);

    const aboutSlide = document.createElement('div');
    aboutSlide.className = 'cinema-slide';
    const aboutSection = document.createElement('section');
    aboutSection.id = 'about';
    aboutSlide.appendChild(aboutSection);

    const endSlide = document.createElement('section');
    endSlide.className = 'cinema-slide';
    endSlide.id = 'the-end';

    document.body.append(heroSlide, aboutSlide, endSlide);

    service.currentSectionIndex.set(0);
    service.syncCinemaSlideInertState();

    expect(heroSlide.hasAttribute('inert')).toBe(false);
    expect(aboutSlide.hasAttribute('inert')).toBe(true);
    expect(endSlide.hasAttribute('inert')).toBe(true);

    // Navigating to #about removes inert from aboutSlide and applies inert to heroSlide
    aboutSection.scrollIntoView = vi.fn();
    service.navigateToSection(1);
    expect(heroSlide.hasAttribute('inert')).toBe(true);
    expect(aboutSlide.hasAttribute('inert')).toBe(false);
    expect(endSlide.hasAttribute('inert')).toBe(true);

    // Switching to Standard Mode clears inert from all slides
    viewModeService.mode.set('standard');
    TestBed.flushEffects();
    expect(heroSlide.hasAttribute('inert')).toBe(false);
    expect(aboutSlide.hasAttribute('inert')).toBe(false);
    expect(endSlide.hasAttribute('inert')).toBe(false);

    // Re-enable Cinema Mode, then resize below 1024px
    viewModeService.mode.set('cinema');
    TestBed.flushEffects();
    expect(heroSlide.hasAttribute('inert')).toBe(true);

    mockInnerWidth = 800;
    triggerEvent('resize', new Event('resize'));
    expect(heroSlide.hasAttribute('inert')).toBe(false);
    expect(aboutSlide.hasAttribute('inert')).toBe(false);
    expect(endSlide.hasAttribute('inert')).toBe(false);
    expect(service.getTotalSections()).toBe(8);
  });

  it('should navigate on ArrowDown keydown event when at slide bottom boundary', () => {
    service.currentSectionIndex.set(0);
    const mockElement = { scrollIntoView: vi.fn() };
    vi.spyOn(document, 'getElementById').mockReturnValue(mockElement as unknown as HTMLElement);

    const preventDefault = vi.fn();
    triggerEvent('keydown', {
      key: 'ArrowDown',
      target: document.body,
      preventDefault,
    });

    expect(preventDefault).toHaveBeenCalled();
    expect(service.currentSectionIndex()).toBe(1);
    expect(service.isNavigatingWithKeyboard()).toBe(true);
  });

  it('should allow native scrolling on ArrowDown and ArrowUp inside a tall slide before reaching edges', () => {
    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';
    Object.defineProperty(viewport, 'scrollHeight', { value: 3000, configurable: true });
    Object.defineProperty(viewport, 'clientHeight', { value: 700, configurable: true });
    viewport.getBoundingClientRect = () =>
      ({ top: 100, bottom: 800, height: 700, left: 0, right: 900, width: 900 }) as DOMRect;

    const projectsSlide = document.createElement('div');
    projectsSlide.className = 'cinema-slide';
    const projectsSection = document.createElement('section');
    projectsSection.id = 'projects';
    projectsSlide.appendChild(projectsSection);
    viewport.appendChild(projectsSlide);
    document.body.appendChild(viewport);

    vi.stubGlobal(
      'getComputedStyle',
      vi.fn(() => ({ display: 'block' }) as CSSStyleDeclaration)
    );

    // Focus is inside viewport; slide extends below viewport bottom (bottom: 1600 > 800)
    vi.spyOn(document, 'activeElement', 'get').mockReturnValue(projectsSection);
    projectsSlide.getBoundingClientRect = () =>
      ({ top: 100, bottom: 1600, height: 1500, left: 0, right: 900, width: 900 }) as DOMRect;

    service.currentSectionIndex.set(5); // projects

    const preventDefaultDown = vi.fn();
    triggerEvent('keydown', {
      key: 'ArrowDown',
      target: projectsSection,
      preventDefault: preventDefaultDown,
    });
    expect(preventDefaultDown).not.toHaveBeenCalled();
    expect(service.currentSectionIndex()).toBe(5);

    // Scrolled mid-slide: top is above viewport top (top: -200 < 100), so ArrowUp should scroll natively
    projectsSlide.getBoundingClientRect = () =>
      ({ top: -200, bottom: 1300, height: 1500, left: 0, right: 900, width: 900 }) as DOMRect;

    const preventDefaultUp = vi.fn();
    triggerEvent('keydown', {
      key: 'ArrowUp',
      target: projectsSection,
      preventDefault: preventDefaultUp,
    });
    expect(preventDefaultUp).not.toHaveBeenCalled();
    expect(service.currentSectionIndex()).toBe(5);

    // At bottom edge (bottom: 800 <= 800 + 4): ArrowDown advances to next slide
    projectsSlide.getBoundingClientRect = () =>
      ({ top: -700, bottom: 800, height: 1500, left: 0, right: 900, width: 900 }) as DOMRect;

    const preventDefaultEdge = vi.fn();
    triggerEvent('keydown', {
      key: 'ArrowDown',
      target: projectsSection,
      preventDefault: preventDefaultEdge,
    });
    expect(preventDefaultEdge).toHaveBeenCalled();
    expect(service.currentSectionIndex()).toBe(6);
  });

  it('should navigate directly on PageDown and PageUp including reaching #the-end', () => {
    service.currentSectionIndex.set(7); // contact
    const endSection = document.createElement('section');
    endSection.id = 'the-end';
    endSection.scrollIntoView = vi.fn();
    vi.spyOn(document, 'getElementById').mockReturnValue(endSection);

    const preventDefaultDown = vi.fn();
    triggerEvent('keydown', {
      key: 'PageDown',
      target: document.body,
      preventDefault: preventDefaultDown,
    });

    expect(preventDefaultDown).toHaveBeenCalled();
    expect(service.currentSectionIndex()).toBe(8);
    expect(service.getCurrentSection()?.id).toBe('the-end');

    const preventDefaultUp = vi.fn();
    triggerEvent('keydown', {
      key: 'PageUp',
      target: document.body,
      preventDefault: preventDefaultUp,
    });

    expect(preventDefaultUp).toHaveBeenCalled();
    expect(service.currentSectionIndex()).toBe(7);
  });

  it('should navigate on ArrowUp keydown event', () => {
    service.currentSectionIndex.set(2);
    const mockElement = { scrollIntoView: vi.fn() };
    vi.spyOn(document, 'getElementById').mockReturnValue(mockElement as unknown as HTMLElement);

    const preventDefault = vi.fn();
    triggerEvent('keydown', {
      key: 'ArrowUp',
      target: document.body,
      preventDefault,
    });

    expect(preventDefault).toHaveBeenCalled();
    expect(service.currentSectionIndex()).toBe(1);
    expect(service.isNavigatingWithKeyboard()).toBe(true);
  });

  it('should ignore arrow keys when focused on input or textarea', () => {
    service.currentSectionIndex.set(0);
    const preventDefault = vi.fn();

    const inputTarget = document.createElement('input');
    triggerEvent('keydown', {
      key: 'ArrowDown',
      target: inputTarget,
      preventDefault,
    });

    expect(preventDefault).not.toHaveBeenCalled();
    expect(service.currentSectionIndex()).toBe(0);

    const textareaTarget = document.createElement('textarea');
    triggerEvent('keydown', {
      key: 'ArrowUp',
      target: textareaTarget,
      preventDefault,
    });

    expect(preventDefault).not.toHaveBeenCalled();
    expect(service.currentSectionIndex()).toBe(0);
  });

  it('should handle Tab keydown event', () => {
    vi.useFakeTimers();
    vi.spyOn(document, 'getElementById').mockReturnValue({
      contains: () => false,
    } as unknown as HTMLElement);

    triggerEvent('keydown', {
      key: 'Tab',
      target: document.body,
      preventDefault: vi.fn(),
    });

    expect(service.isNavigatingWithKeyboard()).toBe(true);
    vi.runAllTimers();
    vi.useRealTimers();
  });

  it('should bind IntersectionObserver with .cinema-screen-viewport root in Cinema Mode at >= 1024px', () => {
    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';
    const heroSection = document.createElement('section');
    heroSection.id = 'hero';
    viewport.appendChild(heroSection);
    document.body.appendChild(viewport);

    viewModeService.mode.set('cinema');
    flushRenderAndEffects();

    expect(observerInstances.length).toBe(1);
    expect(observerInstances[0].options?.root).toBe(viewport);
    expect(observerInstances[0].observed).toContain(heroSection);
  });

  it('should bind IntersectionObserver with null root in Standard Mode', () => {
    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';
    document.body.appendChild(viewport);

    viewModeService.mode.set('standard');
    flushRenderAndEffects();

    expect(observerInstances.length).toBe(1);
    expect(observerInstances[0].options?.root).toBeNull();
  });

  it('should rebind IntersectionObserver on mode switch and viewport media query changes', () => {
    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';
    const aboutSection = document.createElement('section');
    aboutSection.id = 'about';
    viewport.appendChild(aboutSection);
    document.body.appendChild(viewport);

    viewModeService.mode.set('cinema');
    flushRenderAndEffects();

    expect(observerInstances.length).toBe(1);
    expect(observerInstances[0].options?.root).toBe(viewport);

    // Switch to Standard Mode -> disconnects previous observer and binds with root: null
    viewModeService.mode.set('standard');
    TestBed.flushEffects();

    expect(observerInstances[0].disconnect).toHaveBeenCalledTimes(1);
    expect(observerInstances.length).toBe(2);
    expect(observerInstances[1].options?.root).toBeNull();

    // Switch back to Cinema Mode on narrow viewport (< 1024px) -> root stays null
    triggerMediaQueryChange(false);
    viewModeService.mode.set('cinema');
    TestBed.flushEffects();

    const narrowObserver = observerInstances[observerInstances.length - 1];
    expect(narrowObserver.options?.root).toBeNull();

    // Resize to desktop (>= 1024px) -> rebinds with .cinema-screen-viewport root
    triggerMediaQueryChange(true);
    TestBed.flushEffects();

    expect(narrowObserver.disconnect).toHaveBeenCalledTimes(1);
    const desktopObserver = observerInstances[observerInstances.length - 1];
    expect(desktopObserver.options?.root).toBe(viewport);
  });

  it('should update active section from IntersectionObserver entries with zero getBoundingClientRect calls', () => {
    const sections = ['hero', 'about', 'experience', 'projects'].map((id) => {
      const el = document.createElement('section');
      el.id = id;
      vi.spyOn(el, 'getBoundingClientRect');
      document.body.appendChild(el);
      return el;
    });

    viewModeService.mode.set('standard');
    flushRenderAndEffects();

    const observer = observerInstances[0];
    expect(observer).toBeDefined();

    // Tall 'experience' section straddles rootBounds vertical midpoint (450) even with lower ratio
    observer.callback(
      [
        createEntry(sections[1], {
          top: -100,
          height: 300,
          intersectionRatio: 0.66,
          rootTop: 0,
          rootHeight: 900,
          time: 100,
        }),
        createEntry(sections[2], {
          top: 200,
          height: 2000,
          intersectionRatio: 0.35,
          rootTop: 0,
          rootHeight: 900,
          time: 100,
        }),
      ],
      observer as unknown as IntersectionObserver
    );

    expect(service.currentSectionIndex()).toBe(2); // 'experience'

    // When no section straddles midpoint, fall back to highest intersectionRatio
    observer.callback(
      [
        createEntry(sections[1], { isIntersecting: false, intersectionRatio: 0, time: 200 }),
        createEntry(sections[2], {
          top: 0,
          height: 200,
          intersectionRatio: 0.25,
          rootTop: 0,
          rootHeight: 900,
          time: 200,
        }),
        createEntry(sections[3], {
          top: 500,
          height: 300,
          intersectionRatio: 0.85,
          rootTop: 0,
          rootHeight: 900,
          time: 200,
        }),
      ],
      observer as unknown as IntersectionObserver
    );

    expect(service.currentSectionIndex()).toBe(5); // 'projects'

    for (const el of sections) {
      expect(el.getBoundingClientRect).not.toHaveBeenCalled();
    }
  });

  it('should not update active section during intersection callback while navigating with keyboard', () => {
    const aboutSection = document.createElement('section');
    aboutSection.id = 'about';
    document.body.appendChild(aboutSection);

    viewModeService.mode.set('standard');
    flushRenderAndEffects();

    service.currentSectionIndex.set(0);
    service.isNavigatingWithKeyboard.set(true);

    const observer = observerInstances[0];
    observer.callback(
      [
        createEntry(aboutSection, {
          top: 0,
          height: 900,
          intersectionRatio: 1,
          rootTop: 0,
          rootHeight: 900,
        }),
      ],
      observer as unknown as IntersectionObserver
    );

    expect(service.currentSectionIndex()).toBe(0);
  });

  it('should reuse cached section elements and fall back to getElementById when disconnected', () => {
    const aboutSection = document.createElement('section');
    aboutSection.id = 'about';
    aboutSection.scrollIntoView = vi.fn();
    document.body.appendChild(aboutSection);

    flushRenderAndEffects();

    const getElementByIdSpy = vi.spyOn(document, 'getElementById');
    service.navigateToSection(1);

    expect(getElementByIdSpy).not.toHaveBeenCalled();
    expect(aboutSection.scrollIntoView).toHaveBeenCalledWith({
      behavior: 'smooth',
      block: 'start',
    });

    // Disconnect the cached element and replace it in the DOM
    aboutSection.remove();
    const replacementAbout = document.createElement('section');
    replacementAbout.id = 'about';
    replacementAbout.scrollIntoView = vi.fn();
    document.body.appendChild(replacementAbout);

    service.navigateToSection(1);

    expect(getElementByIdSpy).toHaveBeenCalledWith('about');
    expect(replacementAbout.scrollIntoView).toHaveBeenCalledWith({
      behavior: 'smooth',
      block: 'start',
    });
  });

  it('should fall back to scrollIntoView when cinema viewport is display: contents', () => {
    const mockElement = { scrollIntoView: vi.fn() } as unknown as HTMLElement;
    const mockViewport = {
      contains: vi.fn().mockReturnValue(true),
      scrollTo: vi.fn(),
      scrollHeight: 0,
      clientHeight: 0,
      scrollTop: 0,
      getBoundingClientRect: vi.fn(),
    } as unknown as HTMLElement;

    vi.spyOn(document, 'getElementById').mockReturnValue(mockElement);
    vi.spyOn(document, 'querySelector').mockReturnValue(mockViewport);
    vi.stubGlobal(
      'getComputedStyle',
      vi.fn(() => ({ display: 'contents' }) as CSSStyleDeclaration)
    );

    service.navigateToSection(1);

    expect(mockViewport.scrollTo).not.toHaveBeenCalled();
    expect(mockElement.scrollIntoView).toHaveBeenCalledWith({
      behavior: 'smooth',
      block: 'start',
    });
  });

  it('should use cinemaViewport.scrollTo when cinema viewport is an active scroll container', () => {
    const mockViewport = {
      contains: vi.fn().mockReturnValue(true),
      scrollTo: vi.fn(),
      scrollHeight: 2000,
      clientHeight: 700,
      scrollTop: 100,
    } as unknown as HTMLElement;
    const mockSlide = {
      inert: true,
      removeAttribute: vi.fn(),
      offsetTop: 520,
      offsetParent: mockViewport,
    };
    const mockElement = {
      scrollIntoView: vi.fn(),
      closest: vi.fn().mockReturnValue(mockSlide),
      hasAttribute: vi.fn().mockReturnValue(false),
      setAttribute: vi.fn(),
      focus: vi.fn(),
    } as unknown as HTMLElement;

    vi.spyOn(document, 'getElementById').mockReturnValue(mockElement);
    vi.spyOn(document, 'querySelector').mockReturnValue(mockViewport);
    vi.stubGlobal(
      'getComputedStyle',
      vi.fn(() => ({ display: 'block' }) as CSSStyleDeclaration)
    );

    service.navigateToSection(2);

    expect(mockSlide.inert).toBe(false);
    expect(mockSlide.removeAttribute).toHaveBeenCalledWith('inert');
    expect(mockViewport.scrollTo).toHaveBeenCalledWith({ top: 520, behavior: 'smooth' });
    expect(mockElement.scrollIntoView).not.toHaveBeenCalled();
    expect(mockElement.setAttribute).toHaveBeenCalledWith('tabindex', '-1');
    expect(mockElement.focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it('should disconnect observer and remove listeners on destroy', () => {
    flushRenderAndEffects();
    const observer = observerInstances[0];

    TestBed.resetTestingModule();

    expect(observer.disconnect).toHaveBeenCalledTimes(1);
    expect(window.removeEventListener).toHaveBeenCalledWith('keydown', expect.any(Function));
    expect(removeMediaQueryListenerSpy).toHaveBeenCalledWith('change', expect.any(Function));
  });

  it('should re-observe section element when a placeholder is replaced by a hydrated section', () => {
    TestBed.resetTestingModule();

    const observe = vi.fn();
    const unobserve = vi.fn();
    const mutationCallbacks: MutationCallback[] = [];

    class TrackingIntersectionObserver {
      observe = observe;
      unobserve = unobserve;
      disconnect = vi.fn();
    }
    vi.stubGlobal('IntersectionObserver', TrackingIntersectionObserver);

    class TrackingMutationObserver {
      constructor(cb: MutationCallback) {
        mutationCallbacks.push(cb);
      }
      observe = vi.fn();
      disconnect = vi.fn();
    }
    vi.stubGlobal('MutationObserver', TrackingMutationObserver);

    const placeholderEl = document.createElement('section');
    placeholderEl.id = 'about';
    const hydratedEl = document.createElement('section');
    hydratedEl.id = 'about';

    let currentAboutEl: HTMLElement = placeholderEl;
    vi.spyOn(document, 'getElementById').mockImplementation((id) =>
      id === 'about' ? currentAboutEl : null
    );

    TestBed.configureTestingModule({});
    TestBed.inject(KeyboardNavigationService);
    flushRenderAndEffects();

    expect(observe).toHaveBeenCalledWith(placeholderEl);

    // Simulate @defer swapping placeholder for hydrated section element
    currentAboutEl = hydratedEl;
    expect(mutationCallbacks.length).toBeGreaterThan(0);
    mutationCallbacks[0]([], {} as MutationObserver);

    expect(unobserve).toHaveBeenCalledWith(placeholderEl);
    expect(observe).toHaveBeenCalledWith(hydratedEl);
  });

  it('should navigate immediately to section on hashchange', () => {
    const mockElement = { scrollIntoView: vi.fn() };
    vi.spyOn(document, 'getElementById').mockReturnValue(mockElement as unknown as HTMLElement);
    vi.spyOn(document, 'querySelector').mockReturnValue(null);
    vi.stubGlobal('window', {
      ...window,
      location: { ...window.location, hash: '#projects' },
    });

    triggerEvent('hashchange', new Event('hashchange'));

    expect(service.currentSectionIndex()).toBe(5);
    expect(document.getElementById).toHaveBeenCalledWith('projects');
    expect(mockElement.scrollIntoView).toHaveBeenCalledWith({
      behavior: 'instant',
      block: 'start',
    });
  });
});
