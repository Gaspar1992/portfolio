import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  CINEMA_CONTROLLER_LOADER,
  KEYBOARD_CONTROLLER_LOADER,
  KeyboardNavigationService,
} from './keyboard-navigation.service';
import { LocaleService } from './locale.service';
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
  let reducedMotionMatches: boolean;
  let mediaQueryListeners: ((e: MediaQueryListEvent) => void)[];
  let removeMediaQueryListenerSpy: ReturnType<typeof vi.fn>;
  let mockStorage: Record<string, string>;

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

  beforeAll(async () => {
    TestBed.configureTestingModule({});
    await Promise.all([
      TestBed.inject(CINEMA_CONTROLLER_LOADER)(),
      TestBed.inject(KEYBOARD_CONTROLLER_LOADER)(),
    ]);
    TestBed.resetTestingModule();
  });

  beforeEach(() => {
    observerInstances = [];
    mediaQueryMatches = true;
    reducedMotionMatches = false;
    mediaQueryListeners = [];
    removeMediaQueryListenerSpy = vi.fn();
    mockStorage = {};

    const fakeLocalStorage = {
      getItem: vi.fn((key: string) => mockStorage[key] ?? null),
      setItem: vi.fn((key: string, value: string) => {
        mockStorage[key] = value;
      }),
      removeItem: vi.fn((key: string) => {
        delete mockStorage[key];
      }),
      clear: vi.fn(() => {
        mockStorage = {};
      }),
    };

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
      localStorage: fakeLocalStorage,
      addEventListener: vi.fn((event: string, handler: (e: Event | unknown) => void) => {
        listeners[event] = listeners[event] || [];
        listeners[event].push(handler);
      }),
      removeEventListener: vi.fn(),
      matchMedia: vi.fn((query: string) => ({
        matches:
          query === '(min-width: 1024px)'
            ? mediaQueryMatches
            : query === '(prefers-reduced-motion: reduce)'
              ? reducedMotionMatches
              : false,
        media: query,
        addEventListener: vi.fn((_event: string, handler: (e: MediaQueryListEvent) => void) => {
          if (query === '(min-width: 1024px)') {
            mediaQueryListeners.push(handler);
          }
        }),
        removeEventListener: removeMediaQueryListenerSpy,
      })),
      innerHeight: 1000,
    });

    viewModeService = TestBed.inject(ViewModeService);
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

  it('should return all sections including the-end in Desktop Cinema Mode and exclude it in Standard or mobile', () => {
    const cinemaSections = service.getAllSections();
    expect(cinemaSections.length).toBe(9);
    expect(cinemaSections[0].id).toBe('hero');
    expect(cinemaSections[8].id).toBe('the-end');

    viewModeService.mode.set('standard');
    expect(service.getAllSections().length).toBe(8);
    expect(service.getAllSections()[7].id).toBe('contact');

    viewModeService.mode.set('cinema');
    triggerMediaQueryChange(false);
    expect(service.getAllSections().length).toBe(8);
    expect(service.getAllSections()[7].id).toBe('contact');
  });

  it('should return current section', () => {
    service.currentSectionIndex.set(1);
    const section = service.getCurrentSection();
    expect(section?.id).toBe('about');
  });

  it('should navigate to next section', () => {
    service.currentSectionIndex.set(0);
    const mockElement = { scrollIntoView: vi.fn() };
    vi.spyOn(document, 'getElementById').mockReturnValue(mockElement as unknown as HTMLElement);

    service.navigateToNext();

    expect(service.currentSectionIndex()).toBe(1);
    expect(document.getElementById).toHaveBeenCalledWith('about');
    expect(mockElement.scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth', block: 'start' });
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

  it('should not navigate past bounds', () => {
    service.currentSectionIndex.set(0);
    service.navigateToPrevious();
    expect(service.currentSectionIndex()).toBe(0);

    service.currentSectionIndex.set(8);
    service.navigateToNext();
    expect(service.currentSectionIndex()).toBe(8);

    viewModeService.mode.set('standard');
    TestBed.flushEffects();
    expect(service.currentSectionIndex()).toBe(7);
    service.navigateToNext();
    expect(service.currentSectionIndex()).toBe(7);
  });

  it('should get total sections dynamically per mode', () => {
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

  it('should navigate on ArrowDown keydown event', () => {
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

  it('should ignore ArrowUp and ArrowDown when keyboard shortcuts panel is open', () => {
    service.currentSectionIndex.set(2);
    service.isKeyboardPanelOpen.set(true);
    const preventDefault = vi.fn();

    triggerEvent('keydown', {
      key: 'ArrowDown',
      target: document.body,
      preventDefault,
    });

    expect(preventDefault).not.toHaveBeenCalled();
    expect(service.currentSectionIndex()).toBe(2);

    triggerEvent('keydown', {
      key: 'ArrowUp',
      target: document.body,
      preventDefault,
    });

    expect(preventDefault).not.toHaveBeenCalled();
    expect(service.currentSectionIndex()).toBe(2);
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

  it('should update localized section labels without recreating DOM observers or canceling pending navigation', async () => {
    const mutationObservers: {
      observe: ReturnType<typeof vi.fn>;
      disconnect: ReturnType<typeof vi.fn>;
    }[] = [];
    class TrackingMutationObserver {
      observe = vi.fn();
      disconnect = vi.fn();
      constructor() {
        mutationObservers.push(this);
      }
    }
    vi.stubGlobal('MutationObserver', TrackingMutationObserver);

    const resizeObservers: {
      observe: ReturnType<typeof vi.fn>;
      unobserve: ReturnType<typeof vi.fn>;
      disconnect: ReturnType<typeof vi.fn>;
    }[] = [];
    class TrackingResizeObserver {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
      constructor() {
        resizeObservers.push(this);
      }
    }
    vi.stubGlobal('ResizeObserver', TrackingResizeObserver);

    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';
    const heroSection = document.createElement('section');
    heroSection.id = 'hero';
    heroSection.scrollIntoView = vi.fn();
    const projectsSection = document.createElement('section');
    projectsSection.id = 'projects';
    projectsSection.scrollIntoView = vi.fn();
    viewport.appendChild(heroSection);
    viewport.appendChild(projectsSection);
    document.body.appendChild(viewport);

    const localeService = TestBed.inject(LocaleService);
    localeService.setLocale('en');

    // Desktop Cinema Mode
    viewModeService.mode.set('cinema');
    flushRenderAndEffects();

    expect(service.sections().length).toBe(9);
    expect(service.sections()[0].label).toBe('Home');
    expect(service.sections()[8].label).toBe('The End');
    expect(observerInstances.length).toBe(1);
    expect(mutationObservers.length).toBe(1);
    expect(resizeObservers.length).toBe(1);

    const cinemaIntersectionObserver = observerInstances[0];
    const cinemaMutationObserver = mutationObservers[0];
    const cinemaResizeObserver = resizeObservers[0];

    // Switch EN -> ES in Desktop Cinema Mode
    localeService.setLocale('es');
    await localeService.loadCopy();
    TestBed.flushEffects();

    expect(service.sections().length).toBe(9);
    expect(service.sections()[0].label).toBe('Inicio');
    expect(service.sections()[8].label).toBe('Fin');
    expect(observerInstances.length).toBe(1);
    expect(mutationObservers.length).toBe(1);
    expect(resizeObservers.length).toBe(1);
    expect(cinemaIntersectionObserver.disconnect).not.toHaveBeenCalled();
    expect(cinemaMutationObserver.disconnect).not.toHaveBeenCalled();
    expect(cinemaResizeObserver.disconnect).not.toHaveBeenCalled();

    // Start an in-flight pending navigation and switch ES -> EN
    service.navigateToSection(3);
    expect(service.currentSectionIndex()).toBe(3);

    localeService.setLocale('en');
    TestBed.flushEffects();

    expect(service.sections()[0].label).toBe('Home');
    expect(service.sections()[8].label).toBe('The End');
    expect(observerInstances.length).toBe(1);
    expect(mutationObservers.length).toBe(1);
    expect(resizeObservers.length).toBe(1);
    expect(cinemaIntersectionObserver.disconnect).not.toHaveBeenCalled();
    expect(cinemaMutationObserver.disconnect).not.toHaveBeenCalled();
    expect(cinemaResizeObserver.disconnect).not.toHaveBeenCalled();

    // Pending navigation must remain active so intersection callback does not overwrite index
    cinemaIntersectionObserver.callback(
      [createEntry(heroSection, { intersectionRatio: 1, top: 0, height: 900 })],
      cinemaIntersectionObserver as unknown as IntersectionObserver
    );
    expect(service.currentSectionIndex()).toBe(3);

    // Switch to Standard Mode -> observers rebind once for mode switch
    viewModeService.mode.set('standard');
    TestBed.flushEffects();

    expect(observerInstances.length).toBe(2);
    expect(mutationObservers.length).toBe(2);
    expect(cinemaIntersectionObserver.disconnect).toHaveBeenCalledTimes(1);
    expect(cinemaMutationObserver.disconnect).toHaveBeenCalledTimes(1);
    expect(cinemaResizeObserver.disconnect).toHaveBeenCalledTimes(1);

    const standardIntersectionObserver = observerInstances[1];
    const standardMutationObserver = mutationObservers[1];

    // Switch EN -> ES and ES -> EN in Standard Mode
    localeService.setLocale('es');
    await localeService.loadCopy();
    TestBed.flushEffects();

    expect(service.sections().length).toBe(8);
    expect(service.sections()[0].label).toBe('Inicio');
    expect(service.sections()[7].label).toBe('Contacto');
    expect(observerInstances.length).toBe(2);
    expect(mutationObservers.length).toBe(2);
    expect(standardIntersectionObserver.disconnect).not.toHaveBeenCalled();
    expect(standardMutationObserver.disconnect).not.toHaveBeenCalled();

    localeService.setLocale('en');
    TestBed.flushEffects();

    expect(service.sections()[0].label).toBe('Home');
    expect(service.sections()[7].label).toBe('Contact');
    expect(observerInstances.length).toBe(2);
    expect(mutationObservers.length).toBe(2);
    expect(standardIntersectionObserver.disconnect).not.toHaveBeenCalled();
    expect(standardMutationObserver.disconnect).not.toHaveBeenCalled();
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

    expect(service.currentSectionIndex()).toBe(3); // 'projects'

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
      offsetTop: 520,
      offsetParent: mockViewport,
    };
    const mockElement = {
      scrollIntoView: vi.fn(),
      closest: vi.fn().mockReturnValue(mockSlide),
    } as unknown as HTMLElement;

    vi.spyOn(document, 'getElementById').mockReturnValue(mockElement);
    vi.spyOn(document, 'querySelector').mockReturnValue(mockViewport);
    vi.stubGlobal(
      'getComputedStyle',
      vi.fn(() => ({ display: 'block' }) as CSSStyleDeclaration)
    );

    service.navigateToSection(2);

    expect(mockViewport.scrollTo).toHaveBeenCalledWith({ top: 520, behavior: 'smooth' });
    expect(mockElement.scrollIntoView).not.toHaveBeenCalled();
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

    const rafCallbacks: FrameRequestCallback[] = [];
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((cb: FrameRequestCallback) => {
        rafCallbacks.push(cb);
        return rafCallbacks.length;
      })
    );

    // Simulate @defer swapping placeholder for hydrated section element
    currentAboutEl = hydratedEl;
    expect(mutationCallbacks.length).toBeGreaterThan(0);
    mutationCallbacks[0]([], {} as MutationObserver);
    for (const cb of rafCallbacks.splice(0)) {
      cb(performance.now());
    }

    expect(unobserve).toHaveBeenCalledWith(placeholderEl);
    expect(observe).toHaveBeenCalledWith(hydratedEl);
  });

  it('should navigate immediately to section on hashchange without mutating history', () => {
    const pushState = vi.fn();
    const replaceState = vi.fn();
    const mockElement = { scrollIntoView: vi.fn() };
    vi.spyOn(document, 'getElementById').mockReturnValue(mockElement as unknown as HTMLElement);
    vi.spyOn(document, 'querySelector').mockReturnValue(null);
    vi.stubGlobal('window', {
      ...window,
      location: { ...window.location, hash: '#projects' },
      history: { state: null, pushState, replaceState },
    });

    triggerEvent('hashchange', new Event('hashchange'));

    expect(service.currentSectionIndex()).toBe(3);
    expect(document.getElementById).toHaveBeenCalledWith('projects');
    expect(mockElement.scrollIntoView).toHaveBeenCalledWith({
      behavior: 'instant',
      block: 'start',
    });
    expect(pushState).not.toHaveBeenCalled();
    expect(replaceState).not.toHaveBeenCalled();
  });

  it('should navigate to #hero on popstate with empty hash without mutating history', () => {
    const pushState = vi.fn();
    const replaceState = vi.fn();
    const mockElement = { scrollIntoView: vi.fn() };
    vi.spyOn(document, 'getElementById').mockReturnValue(mockElement as unknown as HTMLElement);
    vi.spyOn(document, 'querySelector').mockReturnValue(null);

    const mockLocation = { ...window.location, pathname: '/', search: '', hash: '#hero' };
    vi.stubGlobal('window', {
      ...window,
      location: mockLocation,
      history: { state: null, pushState, replaceState },
    });

    service.navigateToSection(3); // 'projects'
    expect(service.currentSectionIndex()).toBe(3);
    pushState.mockClear();
    replaceState.mockClear();
    mockElement.scrollIntoView.mockClear();

    mockLocation.hash = '';
    triggerEvent('popstate', new PopStateEvent('popstate'));

    expect(service.currentSectionIndex()).toBe(0);
    expect(document.getElementById).toHaveBeenCalledWith('hero');
    expect(mockElement.scrollIntoView).toHaveBeenCalledTimes(1);
    expect(mockElement.scrollIntoView).toHaveBeenCalledWith({
      behavior: 'instant',
      block: 'start',
    });
    expect(pushState).not.toHaveBeenCalled();
    expect(replaceState).not.toHaveBeenCalled();

    // If the browser also fires hashchange for the same traversal, skip redundant scrolling
    triggerEvent('hashchange', new Event('hashchange'));
    expect(mockElement.scrollIntoView).toHaveBeenCalledTimes(1);
  });

  it('should sync window.location.hash via history.pushState on explicit navigateToSection', () => {
    const pushState = vi.fn();
    const replaceState = vi.fn();
    const mockElement = { scrollIntoView: vi.fn() };
    vi.spyOn(document, 'getElementById').mockReturnValue(mockElement as unknown as HTMLElement);
    vi.stubGlobal('window', {
      ...window,
      location: { ...window.location, pathname: '/portfolio/', search: '', hash: '#hero' },
      history: { state: { page: 1 }, pushState, replaceState },
    });

    service.navigateToSection(4); // 'skills'

    expect(pushState).toHaveBeenCalledTimes(1);
    expect(pushState).toHaveBeenCalledWith({ page: 1 }, '', '/portfolio/#skills');
    expect(replaceState).not.toHaveBeenCalled();
  });

  it('should fall back to history.replaceState when pushState is absent and ignore SecurityError', () => {
    const replaceState = vi.fn();
    const mockElement = { scrollIntoView: vi.fn() };
    vi.spyOn(document, 'getElementById').mockReturnValue(mockElement as unknown as HTMLElement);
    vi.stubGlobal('window', {
      ...window,
      location: { ...window.location, pathname: '/', search: '', hash: '#hero' },
      history: { state: null, replaceState },
    });

    service.navigateToSection(4); // 'skills'
    expect(replaceState).toHaveBeenCalledWith(null, '', '/#skills');

    const throwingPushState = vi.fn(() => {
      throw new DOMException('Blocked', 'SecurityError');
    });
    vi.stubGlobal('window', {
      ...window,
      location: { ...window.location, pathname: '/', search: '', hash: '#skills' },
      history: { state: null, pushState: throwingPushState, replaceState },
    });

    expect(() => service.navigateToSection(5)).not.toThrow();
    expect(throwingPushState).toHaveBeenCalledTimes(1);
  });

  it('should skip history.pushState when hash already matches target section', () => {
    const pushState = vi.fn();
    const replaceState = vi.fn();
    const mockElement = { scrollIntoView: vi.fn() };
    vi.spyOn(document, 'getElementById').mockReturnValue(mockElement as unknown as HTMLElement);
    vi.stubGlobal('window', {
      ...window,
      location: { ...window.location, pathname: '/', search: '', hash: '#skills' },
      history: { state: null, pushState, replaceState },
    });

    service.navigateToSection(4);

    expect(pushState).not.toHaveBeenCalled();
    expect(replaceState).not.toHaveBeenCalled();
  });

  it('should sync window.location.hash via history.replaceState on IntersectionObserver scroll update', () => {
    const pushState = vi.fn();
    const replaceState = vi.fn();
    vi.stubGlobal('window', {
      ...window,
      location: { ...window.location, pathname: '/', search: '?ref=recruiter', hash: '' },
      history: { state: null, pushState, replaceState },
    });

    const skillsSection = document.createElement('section');
    skillsSection.id = 'skills';
    document.body.appendChild(skillsSection);

    viewModeService.mode.set('standard');
    flushRenderAndEffects();

    const observer = observerInstances[0];
    observer.callback(
      [
        createEntry(skillsSection, {
          top: 100,
          height: 800,
          intersectionRatio: 0.9,
          rootTop: 0,
          rootHeight: 900,
        }),
      ],
      observer as unknown as IntersectionObserver
    );

    expect(service.currentSectionIndex()).toBe(4);
    expect(replaceState).toHaveBeenCalledWith(null, '', '/?ref=recruiter#skills');
    expect(pushState).not.toHaveBeenCalled();
  });

  it('should navigate by section id using navigateToSectionById', () => {
    const mockElement = { scrollIntoView: vi.fn() };
    vi.spyOn(document, 'getElementById').mockReturnValue(mockElement as unknown as HTMLElement);

    expect(service.navigateToSectionById('projects')).toBe(true);
    expect(service.currentSectionIndex()).toBe(3);
    expect(service.navigateToSectionById('nonexistent')).toBe(false);
  });

  it('should preserve active section and hash when transitioning from desktop to mobile viewport', () => {
    const replaceState = vi.fn();
    vi.stubGlobal('window', {
      ...window,
      location: { ...window.location, pathname: '/', search: '', hash: '#about' },
      history: { state: null, replaceState },
    });

    const heroSection = document.createElement('section');
    heroSection.id = 'hero';
    const aboutSection = document.createElement('section');
    aboutSection.id = 'about';
    aboutSection.scrollIntoView = vi.fn();
    document.body.append(heroSection, aboutSection);

    viewModeService.mode.set('cinema');
    flushRenderAndEffects();

    service.currentSectionIndex.set(1); // 'about'

    // Simulate resizing from desktop Cinema Mode to mobile Standard flow
    triggerMediaQueryChange(false);
    flushRenderAndEffects();

    const mobileObserver = observerInstances.at(-1);
    expect(mobileObserver).toBeDefined();

    // Simulate browser firing an initial hero intersection before scroll settles
    mobileObserver?.callback(
      [
        createEntry(heroSection, {
          top: 0,
          height: 667,
          intersectionRatio: 1,
          rootTop: 0,
          rootHeight: 667,
        }),
      ],
      mobileObserver as unknown as IntersectionObserver
    );

    expect(service.currentSectionIndex()).toBe(1);
    expect(replaceState).not.toHaveBeenCalled();
  });

  it('should remove inert from section#the-end when active in Desktop Cinema Mode', () => {
    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';

    const heroSlide = document.createElement('section');
    heroSlide.className = 'cinema-slide';
    heroSlide.id = 'hero';

    const theEndSlide = document.createElement('section');
    theEndSlide.className = 'cinema-slide cinema-the-end-slide';
    theEndSlide.id = 'the-end';
    const rewindBtn = document.createElement('button');
    rewindBtn.className = 'btn-rewind';
    theEndSlide.appendChild(rewindBtn);

    viewport.appendChild(heroSlide);
    viewport.appendChild(theEndSlide);
    document.body.appendChild(viewport);

    viewModeService.cinemaStylesLoaded.set(true);
    flushRenderAndEffects();

    // Initially hero is active -> the-end is inert
    expect(heroSlide.hasAttribute('inert')).toBe(false);
    expect(theEndSlide.hasAttribute('inert')).toBe(true);

    // Navigate to the-end (index 8) -> the-end loses inert, hero becomes inert
    service.navigateToSection(8);
    expect(service.currentSectionIndex()).toBe(8);
    expect(theEndSlide.inert).toBe(false);
    expect(theEndSlide.hasAttribute('inert')).toBe(false);
    expect(heroSlide.inert).toBe(true);
    expect(heroSlide.hasAttribute('inert')).toBe(true);
  });

  it('should disable single-character shortcuts (?, 1-9, c, t, p) when toggled off and persist preference', () => {
    const toggleModeSpy = vi.spyOn(viewModeService, 'toggleMode');
    const toggleThemeSpy = vi.spyOn(viewModeService, 'toggleTheme');
    const toggleEffectsSpy = vi.spyOn(viewModeService, 'toggleEffects');

    expect(service.singleKeyShortcutsEnabled()).toBe(true);

    // Turn off single-character shortcuts
    service.setSingleKeyShortcutsEnabled(false);
    expect(service.singleKeyShortcutsEnabled()).toBe(false);
    expect(mockStorage['portfolio_single_key_shortcuts_enabled']).toBe('false');

    for (const key of ['?', '1', '5', '9', 'c', 't', 'p']) {
      const preventDefault = vi.fn();
      triggerEvent('keydown', { key, target: document.body, preventDefault });
      expect(preventDefault).not.toHaveBeenCalled();
    }

    expect(service.isKeyboardPanelOpen()).toBe(false);
    expect(service.currentSectionIndex()).toBe(0);
    expect(toggleModeSpy).not.toHaveBeenCalled();
    expect(toggleThemeSpy).not.toHaveBeenCalled();
    expect(toggleEffectsSpy).not.toHaveBeenCalled();

    // Tab and Home/End remain available even when single-character shortcuts are disabled
    const endPreventDefault = vi.fn();
    triggerEvent('keydown', {
      key: 'End',
      target: document.body,
      preventDefault: endPreventDefault,
    });
    expect(endPreventDefault).toHaveBeenCalled();
    expect(service.currentSectionIndex()).toBe(8);

    // Re-instantiate service to verify localStorage persistence across reloads
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const reloadedService = TestBed.inject(KeyboardNavigationService);
    expect(reloadedService.singleKeyShortcutsEnabled()).toBe(false);
  });

  it('should fall back cleanly to in-memory signal state when localStorage throws', () => {
    TestBed.resetTestingModule();
    const throwingStorage = {
      getItem: vi.fn(() => {
        throw new Error('SecurityError');
      }),
      setItem: vi.fn(() => {
        throw new Error('QuotaExceededError');
      }),
    };

    vi.stubGlobal('window', {
      ...window,
      localStorage: throwingStorage,
    });

    TestBed.configureTestingModule({});
    const fallbackService = TestBed.inject(KeyboardNavigationService);

    expect(fallbackService.singleKeyShortcutsEnabled()).toBe(true);
    expect(() => fallbackService.setSingleKeyShortcutsEnabled(false)).not.toThrow();
    expect(fallbackService.singleKeyShortcutsEnabled()).toBe(false);
    expect(() => fallbackService.toggleSingleKeyShortcuts()).not.toThrow();
    expect(fallbackService.singleKeyShortcutsEnabled()).toBe(true);
  });

  it('should allow native ArrowDown and ArrowUp scrolling when active cinema slide is taller than viewport', () => {
    const mockViewport = {
      contains: vi.fn().mockReturnValue(true),
      scrollTo: vi.fn(),
      scrollHeight: 3000,
      clientHeight: 600,
      scrollTop: 500,
    } as unknown as HTMLElement;

    const mockSlide = {
      offsetTop: 500,
      offsetParent: mockViewport,
      offsetHeight: 1400,
      scrollHeight: 1400,
    };

    const mockElement = {
      scrollIntoView: vi.fn(),
      closest: vi.fn().mockReturnValue(mockSlide),
    } as unknown as HTMLElement;

    vi.spyOn(document, 'getElementById').mockReturnValue(mockElement);
    vi.spyOn(document, 'querySelector').mockReturnValue(mockViewport);
    vi.stubGlobal(
      'getComputedStyle',
      vi.fn(() => ({ display: 'block', overflowY: 'scroll' }) as CSSStyleDeclaration)
    );

    service.currentSectionIndex.set(2);

    // At top of tall slide (scrollTop=500, viewportBottom=1100 < slideBottom=1900): ArrowDown scrolls natively
    const downPrevent = vi.fn();
    triggerEvent('keydown', {
      key: 'ArrowDown',
      target: mockViewport,
      preventDefault: downPrevent,
    });
    expect(downPrevent).not.toHaveBeenCalled();
    expect(service.currentSectionIndex()).toBe(2);

    // At top of tall slide (scrollTop=500 === slideTop=500): ArrowUp navigates to previous section
    const upAtTopPrevent = vi.fn();
    triggerEvent('keydown', {
      key: 'ArrowUp',
      target: mockViewport,
      preventDefault: upAtTopPrevent,
    });
    expect(upAtTopPrevent).toHaveBeenCalled();
    expect(service.currentSectionIndex()).toBe(1);

    // Scrolled partway down tall slide (scrollTop=900 > slideTop=500): ArrowUp scrolls natively
    service.currentSectionIndex.set(2);
    (mockViewport as { scrollTop: number }).scrollTop = 900;
    const upMidPrevent = vi.fn();
    triggerEvent('keydown', { key: 'ArrowUp', target: mockViewport, preventDefault: upMidPrevent });
    expect(upMidPrevent).not.toHaveBeenCalled();
    expect(service.currentSectionIndex()).toBe(2);

    // At bottom of tall slide (scrollTop=1300, viewportBottom=1900 === slideBottom=1900): ArrowDown navigates to next section
    (mockViewport as { scrollTop: number }).scrollTop = 1300;
    const downAtBottomPrevent = vi.fn();
    triggerEvent('keydown', {
      key: 'ArrowDown',
      target: mockViewport,
      preventDefault: downAtBottomPrevent,
    });
    expect(downAtBottomPrevent).toHaveBeenCalled();
    expect(service.currentSectionIndex()).toBe(3);
  });

  it('should use instant scroll behavior when prefers-reduced-motion: reduce is active', () => {
    reducedMotionMatches = true;
    const mockElement = { scrollIntoView: vi.fn() };
    vi.spyOn(document, 'getElementById').mockReturnValue(mockElement as unknown as HTMLElement);

    service.navigateToSection(3);

    expect(mockElement.scrollIntoView).toHaveBeenCalledWith({
      behavior: 'instant',
      block: 'start',
    });
  });

  it('should disconnect previous MutationObserver on every mode toggle and breakpoint change without leaking', () => {
    const mutationObservers: {
      observe: ReturnType<typeof vi.fn>;
      disconnect: ReturnType<typeof vi.fn>;
    }[] = [];

    class TrackingMutationObserver {
      observe = vi.fn();
      disconnect = vi.fn();
      constructor() {
        mutationObservers.push(this);
      }
    }
    vi.stubGlobal('MutationObserver', TrackingMutationObserver);

    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';
    const hero = document.createElement('section');
    hero.id = 'hero';
    viewport.appendChild(hero);
    document.body.appendChild(viewport);

    flushRenderAndEffects();
    expect(mutationObservers.length).toBe(1);

    for (let i = 0; i < 10; i++) {
      viewModeService.mode.set(i % 2 === 0 ? 'standard' : 'cinema');
      TestBed.flushEffects();
    }

    // Crossing 1024px breakpoint
    triggerMediaQueryChange(false);
    TestBed.flushEffects();
    triggerMediaQueryChange(true);
    TestBed.flushEffects();

    // Every previous MutationObserver must have been disconnected exactly once; only the latest remains active
    for (let i = 0; i < mutationObservers.length - 1; i++) {
      expect(mutationObservers[i].disconnect).toHaveBeenCalledTimes(1);
    }
    expect(mutationObservers[mutationObservers.length - 1].disconnect).not.toHaveBeenCalled();
  });

  it('should preserve active section on mode switch and clamp the-end to contact when leaving Desktop Cinema', () => {
    const projectsEl = document.createElement('section');
    projectsEl.id = 'projects';
    projectsEl.scrollIntoView = vi.fn();
    const contactEl = document.createElement('section');
    contactEl.id = 'contact';
    contactEl.scrollIntoView = vi.fn();
    document.body.appendChild(projectsEl);
    document.body.appendChild(contactEl);

    const mockLocation = {
      ...window.location,
      pathname: '/',
      search: '?lang=es',
      hash: '#projects',
    };
    const replaceStateSpy = vi.fn((_state: unknown, _title: string, url?: string | URL | null) => {
      if (typeof url === 'string') {
        const hashIdx = url.indexOf('#');
        mockLocation.hash = hashIdx >= 0 ? url.slice(hashIdx) : '';
      }
    });
    const pushStateSpy = vi.fn();
    vi.stubGlobal('window', {
      ...window,
      location: mockLocation,
      history: { state: null, pushState: pushStateSpy, replaceState: replaceStateSpy },
    });

    flushRenderAndEffects();

    // Switch from Cinema to Standard while on 'projects' (index 3)
    service.currentSectionIndex.set(3);
    viewModeService.setMode('standard');

    expect(service.currentSectionIndex()).toBe(3);
    expect(mockLocation.hash).toBe('#projects');
    expect(replaceStateSpy).not.toHaveBeenCalled();
    expect(projectsEl.scrollIntoView).toHaveBeenCalledWith({
      behavior: 'instant',
      block: 'start',
    });

    // Switch back to Cinema, navigate to 'the-end' (index 8), then switch to Standard -> falls back to 'contact' (index 7) and normalizes hash
    viewModeService.mode.set('cinema');
    TestBed.flushEffects();
    service.currentSectionIndex.set(8);
    mockLocation.hash = '#the-end';
    viewModeService.setMode('standard');

    expect(service.currentSectionIndex()).toBe(7);
    expect(service.getCurrentSection()?.id).toBe('contact');
    expect(service.shouldPrefetchSection('contact')).toBe(true);
    expect(replaceStateSpy).toHaveBeenCalledWith(null, '', '/?lang=es#contact');
    expect(pushStateSpy).not.toHaveBeenCalled();
    expect(mockLocation.hash).toBe('#contact');
    expect(service.activeHashSection()).toBe('contact');
    expect(service.activeHashSubPath()).toBeNull();
    expect(service.activeHashParams()).toEqual({});
    expect(contactEl.scrollIntoView).toHaveBeenCalledWith({
      behavior: 'instant',
      block: 'start',
    });

    // Valid #contact query parameters are preserved when switching modes
    replaceStateSpy.mockClear();
    viewModeService.mode.set('cinema');
    TestBed.flushEffects();
    service.currentSectionIndex.set(7);
    mockLocation.hash = '#contact?project=ai-systems-mcps&adr=ADR-02';
    viewModeService.setMode('standard');

    expect(replaceStateSpy).not.toHaveBeenCalled();
    expect(mockLocation.hash).toBe('#contact?project=ai-systems-mcps&adr=ADR-02');
  });

  it('should normalize #the-end to #contact via replaceState when resizing viewport below 1024px', () => {
    const contactEl = document.createElement('section');
    contactEl.id = 'contact';
    contactEl.scrollIntoView = vi.fn();
    document.body.appendChild(contactEl);

    const rafQueue: FrameRequestCallback[] = [];
    const mockLocation = {
      ...window.location,
      pathname: '/',
      search: '',
      hash: '#the-end',
    };
    const replaceStateSpy = vi.fn((_state: unknown, _title: string, url?: string | URL | null) => {
      if (typeof url === 'string') {
        const hashIdx = url.indexOf('#');
        mockLocation.hash = hashIdx >= 0 ? url.slice(hashIdx) : '';
      }
    });
    const pushStateSpy = vi.fn();
    vi.stubGlobal('window', {
      ...window,
      location: mockLocation,
      history: { state: null, pushState: pushStateSpy, replaceState: replaceStateSpy },
    });
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((cb: FrameRequestCallback) => {
        rafQueue.push(cb);
        return rafQueue.length;
      })
    );

    flushRenderAndEffects();
    service.currentSectionIndex.set(8);

    triggerMediaQueryChange(false);
    TestBed.flushEffects();

    while (rafQueue.length > 0) {
      rafQueue.shift()?.(0);
    }

    expect(service.currentSectionIndex()).toBe(7);
    expect(service.getCurrentSection()?.id).toBe('contact');
    expect(service.shouldPrefetchSection('contact')).toBe(true);
    expect(replaceStateSpy).toHaveBeenCalledWith(null, '', '/#contact');
    expect(pushStateSpy).not.toHaveBeenCalled();
    expect(mockLocation.hash).toBe('#contact');
    expect(service.activeHashSection()).toBe('contact');
    expect(contactEl.scrollIntoView).toHaveBeenCalledWith({
      behavior: 'instant',
      block: 'start',
    });
  });

  it('should normalize #the-end initial load to #contact in Classic Mode and mobile viewports while preserving Desktop Cinema', () => {
    const contactEl = document.createElement('section');
    contactEl.id = 'contact';
    contactEl.scrollIntoView = vi.fn();
    const theEndEl = document.createElement('section');
    theEndEl.id = 'the-end';
    theEndEl.scrollIntoView = vi.fn();
    document.body.appendChild(contactEl);
    document.body.appendChild(theEndEl);

    const runInitialLoadCase = (opts: {
      storedMode: 'standard' | 'cinema';
      isDesktop: boolean;
      initialHash: string;
      search?: string;
    }) => {
      TestBed.resetTestingModule();
      const rafQueue: FrameRequestCallback[] = [];
      const localStore: Record<string, string> = {
        portfolio_view_mode: opts.storedMode,
      };
      const mockLocation = {
        ...window.location,
        pathname: '/',
        search: opts.search ?? '',
        hash: opts.initialHash,
      };
      const replaceStateSpy = vi.fn(
        (_state: unknown, _title: string, url?: string | URL | null) => {
          if (typeof url === 'string') {
            const hashIdx = url.indexOf('#');
            mockLocation.hash = hashIdx >= 0 ? url.slice(hashIdx) : '';
          }
        }
      );
      const pushStateSpy = vi.fn();

      vi.stubGlobal('window', {
        ...window,
        localStorage: {
          getItem: vi.fn((key: string) => localStore[key] ?? null),
          setItem: vi.fn((key: string, value: string) => {
            localStore[key] = value;
          }),
          removeItem: vi.fn((key: string) => {
            delete localStore[key];
          }),
          clear: vi.fn(),
        },
        location: mockLocation,
        history: { state: null, pushState: pushStateSpy, replaceState: replaceStateSpy },
        matchMedia: vi.fn((query: string) => ({
          matches: query === '(min-width: 1024px)' ? opts.isDesktop : false,
          media: query,
          addEventListener: vi.fn(),
          removeEventListener: vi.fn(),
        })),
      });
      vi.stubGlobal(
        'requestAnimationFrame',
        vi.fn((cb: FrameRequestCallback) => {
          rafQueue.push(cb);
          return rafQueue.length;
        })
      );

      TestBed.configureTestingModule({});
      const freshService = TestBed.inject(KeyboardNavigationService);
      return { freshService, mockLocation, replaceStateSpy, pushStateSpy, rafQueue };
    };

    // 1. Classic Desktop cold load of #the-end with unexpected sub-path & params -> normalized to #contact
    const classicCase = runInitialLoadCase({
      storedMode: 'standard',
      isDesktop: true,
      initialHash: '#the-end/extra?foo=bar',
      search: '?lang=es',
    });
    expect(classicCase.freshService.shouldPrefetchSection('contact')).toBe(true);
    expect(classicCase.replaceStateSpy).toHaveBeenCalledWith(null, '', '/?lang=es#contact');
    expect(classicCase.pushStateSpy).not.toHaveBeenCalled();
    expect(classicCase.mockLocation.hash).toBe('#contact');
    expect(classicCase.freshService.activeHashSection()).toBe('contact');
    expect(classicCase.freshService.activeHashSubPath()).toBeNull();
    expect(classicCase.freshService.activeHashParams()).toEqual({});
    while (classicCase.rafQueue.length > 0) {
      classicCase.rafQueue.shift()?.(0);
    }
    expect(classicCase.freshService.currentSectionIndex()).toBe(7);
    expect(contactEl.scrollIntoView).toHaveBeenCalledWith({
      behavior: 'instant',
      block: 'start',
    });

    // 2. Mobile (<1024px) cold load of #the-end -> normalized to #contact
    vi.mocked(contactEl.scrollIntoView).mockClear();
    const mobileCase = runInitialLoadCase({
      storedMode: 'cinema',
      isDesktop: false,
      initialHash: '#the-end',
    });
    expect(mobileCase.freshService.shouldPrefetchSection('contact')).toBe(true);
    expect(mobileCase.replaceStateSpy).toHaveBeenCalledWith(null, '', '/#contact');
    expect(mobileCase.mockLocation.hash).toBe('#contact');
    while (mobileCase.rafQueue.length > 0) {
      mobileCase.rafQueue.shift()?.(0);
    }
    expect(mobileCase.freshService.currentSectionIndex()).toBe(7);
    expect(contactEl.scrollIntoView).toHaveBeenCalledWith({
      behavior: 'instant',
      block: 'start',
    });

    // 3. Desktop Cinema Mode cold load of #the-end -> preserved as slide 9 (index 8)
    const cinemaCase = runInitialLoadCase({
      storedMode: 'cinema',
      isDesktop: true,
      initialHash: '#the-end',
    });
    expect(cinemaCase.replaceStateSpy).not.toHaveBeenCalled();
    expect(cinemaCase.mockLocation.hash).toBe('#the-end');
    while (cinemaCase.rafQueue.length > 0) {
      cinemaCase.rafQueue.shift()?.(0);
    }
    expect(cinemaCase.freshService.currentSectionIndex()).toBe(8);
    expect(cinemaCase.freshService.getCurrentSection()?.id).toBe('the-end');
    expect(cinemaCase.mockLocation.hash).toBe('#the-end');
  });

  it('should normalize #the-end on popstate and hashchange outside Desktop Cinema even when already on contact', () => {
    const contactEl = document.createElement('section');
    contactEl.id = 'contact';
    contactEl.scrollIntoView = vi.fn();
    const theEndEl = document.createElement('section');
    theEndEl.id = 'the-end';
    theEndEl.scrollIntoView = vi.fn();
    document.body.appendChild(contactEl);
    document.body.appendChild(theEndEl);

    const mockLocation = {
      ...window.location,
      pathname: '/',
      search: '',
      hash: '#projects',
    };
    const replaceStateSpy = vi.fn((_state: unknown, _title: string, url?: string | URL | null) => {
      if (typeof url === 'string') {
        const hashIdx = url.indexOf('#');
        mockLocation.hash = hashIdx >= 0 ? url.slice(hashIdx) : '';
      }
    });
    const pushStateSpy = vi.fn();
    vi.stubGlobal('window', {
      ...window,
      location: mockLocation,
      history: { state: null, pushState: pushStateSpy, replaceState: replaceStateSpy },
    });

    flushRenderAndEffects();

    // Switch to Classic Mode while on projects (index 3), then popstate to #the-end
    viewModeService.mode.set('standard');
    TestBed.flushEffects();
    service.currentSectionIndex.set(3);
    mockLocation.hash = '#the-end/unexpected?foo=bar';

    triggerEvent('popstate', new PopStateEvent('popstate'));

    expect(service.currentSectionIndex()).toBe(7);
    expect(replaceStateSpy).toHaveBeenCalledWith(null, '', '/#contact');
    expect(pushStateSpy).not.toHaveBeenCalled();
    expect(mockLocation.hash).toBe('#contact');
    expect(service.activeHashSection()).toBe('contact');
    expect(service.activeHashSubPath()).toBeNull();
    expect(service.activeHashParams()).toEqual({});
    expect(contactEl.scrollIntoView).toHaveBeenCalledTimes(1);

    // Even when currentSectionIndex is already contact (index 7), popstate to #the-end still normalizes and navigates
    replaceStateSpy.mockClear();
    vi.mocked(contactEl.scrollIntoView).mockClear();
    mockLocation.hash = '#the-end';

    triggerEvent('popstate', new PopStateEvent('popstate'));

    expect(service.currentSectionIndex()).toBe(7);
    expect(replaceStateSpy).toHaveBeenCalledWith(null, '', '/#contact');
    expect(mockLocation.hash).toBe('#contact');
    expect(contactEl.scrollIntoView).toHaveBeenCalledTimes(1);

    // hashchange to #the-end outside Desktop Cinema also normalizes to #contact
    replaceStateSpy.mockClear();
    vi.mocked(contactEl.scrollIntoView).mockClear();
    mockLocation.hash = '#the-end';

    triggerEvent('hashchange', new Event('hashchange'));

    expect(replaceStateSpy).toHaveBeenCalledWith(null, '', '/#contact');
    expect(mockLocation.hash).toBe('#contact');
    expect(contactEl.scrollIntoView).toHaveBeenCalledTimes(1);

    // In Desktop Cinema Mode, popstate to #the-end stays on #the-end without replaceState
    replaceStateSpy.mockClear();
    viewModeService.mode.set('cinema');
    TestBed.flushEffects();
    service.currentSectionIndex.set(3);
    mockLocation.hash = '#the-end';

    triggerEvent('popstate', new PopStateEvent('popstate'));

    expect(service.currentSectionIndex()).toBe(8);
    expect(replaceStateSpy).not.toHaveBeenCalled();
    expect(mockLocation.hash).toBe('#the-end');
  });

  it('should suppress single-key and section shortcuts while mobile navigation drawer is open', () => {
    service.currentSectionIndex.set(0);
    service.isMobileMenuOpen.set(true);

    const initialMode = viewModeService.mode();
    const initialTheme = viewModeService.theme();
    const initialEffectsPaused = viewModeService.effectsPaused();

    for (const key of ['2', 'c', 't', 'p', '?', 'ArrowDown', 'End']) {
      const event = {
        key,
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        target: document.body,
        preventDefault: vi.fn(),
      };
      triggerEvent('keydown', event);
      expect(event.preventDefault).not.toHaveBeenCalled();
    }

    expect(service.currentSectionIndex()).toBe(0);
    expect(service.isKeyboardPanelOpen()).toBe(false);
    expect(viewModeService.mode()).toBe(initialMode);
    expect(viewModeService.theme()).toBe(initialTheme);
    expect(viewModeService.effectsPaused()).toBe(initialEffectsPaused);

    // Closing the drawer re-enables shortcuts
    service.isMobileMenuOpen.set(false);
    const jumpEvent = {
      key: '2',
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      target: document.body,
      preventDefault: vi.fn(),
    };
    triggerEvent('keydown', jumpEvent);
    expect(jumpEvent.preventDefault).toHaveBeenCalled();
    expect(service.currentSectionIndex()).toBe(1);
  });

  it('should toggle isReelIndexOpen with K in Desktop Cinema Mode and respect singleKeyShortcutsEnabled and open dialogs', () => {
    viewModeService.mode.set('cinema');
    TestBed.flushEffects();
    expect(service.isReelIndexOpen()).toBe(false);

    // Pressing K opens Reel Index
    const openEvent = {
      key: 'k',
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      target: document.body,
      preventDefault: vi.fn(),
    };
    triggerEvent('keydown', openEvent);
    expect(openEvent.preventDefault).toHaveBeenCalled();
    expect(service.isReelIndexOpen()).toBe(true);

    // While Reel Index is open, other shortcuts (including ?) are blocked
    const blockedQuestion = {
      key: '?',
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      target: document.body,
      preventDefault: vi.fn(),
    };
    triggerEvent('keydown', blockedQuestion);
    expect(blockedQuestion.preventDefault).not.toHaveBeenCalled();
    expect(service.isKeyboardPanelOpen()).toBe(false);

    // Pressing K again closes Reel Index
    const closeEvent = {
      key: 'K',
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      target: document.body,
      preventDefault: vi.fn(),
    };
    triggerEvent('keydown', closeEvent);
    expect(closeEvent.preventDefault).toHaveBeenCalled();
    expect(service.isReelIndexOpen()).toBe(false);

    // Disabled single-key shortcuts ignore K
    service.setSingleKeyShortcutsEnabled(false);
    const disabledEvent = {
      key: 'k',
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      target: document.body,
      preventDefault: vi.fn(),
    };
    triggerEvent('keydown', disabledEvent);
    expect(disabledEvent.preventDefault).not.toHaveBeenCalled();
    expect(service.isReelIndexOpen()).toBe(false);
    service.setSingleKeyShortcutsEnabled(true);

    // Editable target ignores K
    const input = document.createElement('input');
    const editableEvent = {
      key: 'k',
      ctrlKey: false,
      metaKey: false,
      altKey: false,
      target: input,
      preventDefault: vi.fn(),
    };
    triggerEvent('keydown', editableEvent);
    expect(editableEvent.preventDefault).not.toHaveBeenCalled();
    expect(service.isReelIndexOpen()).toBe(false);

    // Another open native dialog blocks K
    const otherDialog = document.createElement('dialog');
    otherDialog.id = 'other-modal';
    otherDialog.setAttribute('open', '');
    document.body.appendChild(otherDialog);
    try {
      const conflictEvent = {
        key: 'k',
        ctrlKey: false,
        metaKey: false,
        altKey: false,
        target: document.body,
        preventDefault: vi.fn(),
      };
      triggerEvent('keydown', conflictEvent);
      expect(conflictEvent.preventDefault).not.toHaveBeenCalled();
      expect(service.isReelIndexOpen()).toBe(false);
    } finally {
      otherDialog.remove();
    }
  });

  it('should never mark slides inert when cinema-stage.css is not loaded, when intersecting, or when containing activeElement', () => {
    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';

    const heroSlide = document.createElement('section');
    heroSlide.className = 'cinema-slide';
    heroSlide.id = 'hero';

    const projectsSlide = document.createElement('section');
    projectsSlide.className = 'cinema-slide';
    projectsSlide.id = 'projects';
    const tabButton = document.createElement('button');
    projectsSlide.appendChild(tabButton);

    const contactSlide = document.createElement('section');
    contactSlide.className = 'cinema-slide';
    contactSlide.id = 'contact';

    viewport.append(heroSlide, projectsSlide, contactSlide);
    document.body.appendChild(viewport);

    // 1. cinema-stage.css not loaded -> zero slides marked inert
    viewModeService.cinemaStylesLoaded.set(false);
    flushRenderAndEffects();

    expect(heroSlide.hasAttribute('inert')).toBe(false);
    expect(projectsSlide.hasAttribute('inert')).toBe(false);
    expect(contactSlide.hasAttribute('inert')).toBe(false);

    // 2. cinema-stage.css loaded -> off-screen slides become inert, intersecting slides stay interactive
    viewModeService.cinemaStylesLoaded.set(true);
    TestBed.flushEffects();

    expect(heroSlide.hasAttribute('inert')).toBe(false);
    expect(projectsSlide.hasAttribute('inert')).toBe(true);
    expect(contactSlide.hasAttribute('inert')).toBe(true);

    const observer = observerInstances[observerInstances.length - 1];
    observer.callback(
      [
        createEntry(heroSlide, {
          top: 0,
          height: 600,
          intersectionRatio: 0.9,
          rootTop: 0,
          rootHeight: 600,
        }),
        createEntry(projectsSlide, {
          top: 520,
          height: 600,
          intersectionRatio: 0.15,
          rootTop: 0,
          rootHeight: 600,
        }),
      ],
      observer as unknown as IntersectionObserver
    );

    // Barely intersecting slide (< 0.25) stays inert in steady state
    expect(projectsSlide.hasAttribute('inert')).toBe(true);
    expect(contactSlide.hasAttribute('inert')).toBe(true);

    // Slide meeting >= 0.25 intersection threshold becomes interactive in steady state
    observer.callback(
      [
        createEntry(projectsSlide, {
          top: 400,
          height: 600,
          intersectionRatio: 0.3,
          rootTop: 0,
          rootHeight: 600,
        }),
      ],
      observer as unknown as IntersectionObserver
    );

    expect(projectsSlide.hasAttribute('inert')).toBe(false);
    expect(contactSlide.hasAttribute('inert')).toBe(true);

    // 3. Slide containing document.activeElement never becomes inert even if not intersecting
    observer.callback(
      [
        createEntry(projectsSlide, {
          isIntersecting: false,
          intersectionRatio: 0,
        }),
      ],
      observer as unknown as IntersectionObserver
    );
    expect(projectsSlide.hasAttribute('inert')).toBe(true);

    projectsSlide.inert = false;
    projectsSlide.removeAttribute('inert');
    tabButton.focus();
    service.syncCinemaSlideInertState();

    expect(document.activeElement).toBe(tabButton);
    expect(projectsSlide.hasAttribute('inert')).toBe(false);
  });

  it('should reconcile scroll position via ResizeObserver when pendingNavSectionId is active and disconnect on cleanup', () => {
    const resizeCallbacks: ResizeObserverCallback[] = [];
    const resizeObservers: {
      observe: ReturnType<typeof vi.fn>;
      unobserve: ReturnType<typeof vi.fn>;
      disconnect: ReturnType<typeof vi.fn>;
    }[] = [];

    class TrackingResizeObserver {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
      constructor(cb: ResizeObserverCallback) {
        resizeCallbacks.push(cb);
        resizeObservers.push(this);
      }
    }
    vi.stubGlobal('ResizeObserver', TrackingResizeObserver);

    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';
    Object.defineProperty(viewport, 'scrollHeight', { value: 3000, configurable: true });
    Object.defineProperty(viewport, 'clientHeight', { value: 600, configurable: true });
    viewport.scrollTop = 1000;
    const scrollToSpy = vi.fn((options?: ScrollToOptions) => {
      if (typeof options?.top === 'number') {
        viewport.scrollTop = options.top;
      }
    });
    viewport.scrollTo = scrollToSpy as unknown as typeof viewport.scrollTo;

    const projectsSlide = document.createElement('section');
    projectsSlide.className = 'cinema-slide';
    projectsSlide.id = 'projects';
    let projectsOffsetTop = 1200;
    Object.defineProperty(projectsSlide, 'offsetTop', {
      get: () => projectsOffsetTop,
      configurable: true,
    });
    Object.defineProperty(projectsSlide, 'offsetParent', {
      value: viewport,
      configurable: true,
    });

    viewport.appendChild(projectsSlide);
    document.body.appendChild(viewport);

    vi.stubGlobal(
      'getComputedStyle',
      vi.fn(() => ({ display: 'block', overflowY: 'scroll' }) as CSSStyleDeclaration)
    );

    flushRenderAndEffects();
    expect(resizeObservers.length).toBe(1);

    // Jump to #projects (sets pendingNavSectionId = 'projects')
    service.navigateToSection(3);
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 1200, behavior: 'smooth' });

    // Simulate deferred section above #projects expanding and shifting offsetTop
    scrollToSpy.mockClear();
    projectsOffsetTop = 1540;
    resizeCallbacks[0](
      [{ target: projectsSlide } as unknown as ResizeObserverEntry],
      resizeObservers[0] as unknown as ResizeObserver
    );

    expect(scrollToSpy).toHaveBeenCalledWith({ top: 1540, behavior: 'instant' });

    // Cleanup disconnects ResizeObserver
    viewModeService.mode.set('standard');
    TestBed.flushEffects();
    expect(resizeObservers[0].disconnect).toHaveBeenCalledTimes(1);
  });

  it('should ignore transient intersection shifts inside the currently focused section', () => {
    const projectsSlide = document.createElement('section');
    projectsSlide.className = 'cinema-slide';
    projectsSlide.id = 'projects';
    const tab2 = document.createElement('button');
    projectsSlide.appendChild(tab2);

    const certsSlide = document.createElement('section');
    certsSlide.className = 'cinema-slide';
    certsSlide.id = 'certifications';

    document.body.append(projectsSlide, certsSlide);

    viewModeService.mode.set('standard');
    flushRenderAndEffects();

    service.currentSectionIndex.set(3); // 'projects'
    tab2.focus();

    const observer = observerInstances[observerInstances.length - 1];
    observer.callback(
      [
        createEntry(projectsSlide, {
          top: 0,
          height: 600,
          intersectionRatio: 0.75,
          rootTop: 0,
          rootHeight: 600,
          time: 100,
        }),
        createEntry(certsSlide, {
          top: 290,
          height: 600,
          intersectionRatio: 0.5,
          rootTop: 0,
          rootHeight: 600,
          time: 200,
        }),
      ],
      observer as unknown as IntersectionObserver
    );

    // Must stay on #projects because focus is inside #projects and it still straddles midpoint
    expect(service.currentSectionIndex()).toBe(3);
  });

  it('should track active slide top and bottom overflow boundaries in Desktop Cinema Mode', () => {
    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';
    Object.defineProperty(viewport, 'scrollHeight', { value: 3000, configurable: true });
    Object.defineProperty(viewport, 'clientHeight', { value: 600, configurable: true });
    viewport.scrollTop = 1000;

    const contactSlide = document.createElement('section');
    contactSlide.className = 'cinema-slide';
    contactSlide.id = 'contact';
    Object.defineProperty(contactSlide, 'offsetTop', { value: 1000, configurable: true });
    Object.defineProperty(contactSlide, 'offsetParent', { value: viewport, configurable: true });
    Object.defineProperty(contactSlide, 'offsetHeight', { value: 850, configurable: true });
    Object.defineProperty(contactSlide, 'scrollHeight', { value: 850, configurable: true });

    viewport.appendChild(contactSlide);
    document.body.appendChild(viewport);

    vi.stubGlobal(
      'getComputedStyle',
      vi.fn(() => ({ display: 'block', overflowY: 'scroll' }) as CSSStyleDeclaration)
    );

    let nextRafId = 1;
    const rafCallbacks = new Map<number, FrameRequestCallback>();
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((cb: FrameRequestCallback) => {
        const id = nextRafId++;
        rafCallbacks.set(id, cb);
        return id;
      })
    );
    vi.stubGlobal(
      'cancelAnimationFrame',
      vi.fn((id: number) => {
        rafCallbacks.delete(id);
      })
    );
    const flushRaf = () => {
      while (rafCallbacks.size > 0) {
        const pending = Array.from(rafCallbacks.entries());
        rafCallbacks.clear();
        for (const [, cb] of pending) {
          cb(performance.now());
        }
      }
    };

    flushRenderAndEffects();
    flushRaf();
    service.currentSectionIndex.set(7); // 'contact'

    // At top of tall Contact slide -> bottom cue visible, top cue hidden
    service.updateActiveSlideOverflow();
    expect(service.activeSlideOverflowTop()).toBe(false);
    expect(service.activeSlideOverflowBottom()).toBe(true);

    // Mid-slide -> both top and bottom cues visible after rAF flush
    viewport.scrollTop = 1120;
    viewport.dispatchEvent(new Event('scroll'));
    flushRaf();
    expect(service.activeSlideOverflowTop()).toBe(true);
    expect(service.activeSlideOverflowBottom()).toBe(true);

    // At bottom of Contact slide (1250 + 600 === 1850) -> bottom cue cleared, top cue visible after rAF flush
    viewport.scrollTop = 1250;
    viewport.dispatchEvent(new Event('scroll'));
    flushRaf();
    expect(service.activeSlideOverflowTop()).toBe(true);
    expect(service.activeSlideOverflowBottom()).toBe(false);
  });

  it('should cancel pending navigation instead of snapping back when viewport scrolls away from target', () => {
    const resizeCallbacks: ResizeObserverCallback[] = [];
    const resizeObservers: {
      observe: ReturnType<typeof vi.fn>;
      unobserve: ReturnType<typeof vi.fn>;
      disconnect: ReturnType<typeof vi.fn>;
    }[] = [];

    class TrackingResizeObserver {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
      constructor(cb: ResizeObserverCallback) {
        resizeCallbacks.push(cb);
        resizeObservers.push(this);
      }
    }
    vi.stubGlobal('ResizeObserver', TrackingResizeObserver);

    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';
    Object.defineProperty(viewport, 'scrollHeight', { value: 3000, configurable: true });
    Object.defineProperty(viewport, 'clientHeight', { value: 600, configurable: true });
    viewport.scrollTop = 0;

    // Smooth scroll in real browsers does not jump scrollTop synchronously
    const scrollToSpy = vi.fn((options?: ScrollToOptions) => {
      if (options?.behavior === 'instant' && typeof options.top === 'number') {
        viewport.scrollTop = options.top;
      }
    });
    viewport.scrollTo = scrollToSpy as unknown as typeof viewport.scrollTo;

    const experienceSlide = document.createElement('section');
    experienceSlide.className = 'cinema-slide';
    experienceSlide.id = 'experience';
    let experienceOffsetTop = 1200;
    Object.defineProperty(experienceSlide, 'offsetTop', {
      get: () => experienceOffsetTop,
      configurable: true,
    });
    Object.defineProperty(experienceSlide, 'offsetParent', {
      value: viewport,
      configurable: true,
    });

    viewport.appendChild(experienceSlide);
    document.body.appendChild(viewport);

    vi.stubGlobal(
      'getComputedStyle',
      vi.fn(() => ({ display: 'block', overflowY: 'scroll' }) as CSSStyleDeclaration)
    );

    flushRenderAndEffects();

    // 1. Navigate to #experience (smooth scroll starts at scrollTop = 0 -> target = 1200)
    service.navigateToSection(2);
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 1200, behavior: 'smooth' });
    scrollToSpy.mockClear();

    // 2. ResizeObserver callback with unchanged targetScrollTop must NOT snap viewport mid-scroll
    resizeCallbacks[0](
      [{ target: experienceSlide } as unknown as ResizeObserverEntry],
      resizeObservers[0] as unknown as ResizeObserver
    );
    expect(scrollToSpy).not.toHaveBeenCalled();

    // 3. Smooth scroll progresses toward target (0 -> 700), then user/test jumps back to top (0)
    viewport.scrollTop = 700;
    viewport.dispatchEvent(new Event('scroll'));

    viewport.scrollTop = 0;
    viewport.dispatchEvent(new Event('scroll'));

    // 4. Even if layout subsequently shifts #experience's offsetTop, pending nav was cancelled so it must NOT snap back
    experienceOffsetTop = 1480;
    resizeCallbacks[0](
      [{ target: experienceSlide } as unknown as ResizeObserverEntry],
      resizeObservers[0] as unknown as ResizeObserver
    );
    expect(scrollToSpy).not.toHaveBeenCalled();
    expect(viewport.scrollTop).toBe(0);

    // 5. Also verify ResizeObserver firing BEFORE a scroll event detects scroll-away and cancels without snapping back
    experienceOffsetTop = 1200;
    service.navigateToSection(2);
    scrollToSpy.mockClear();

    viewport.scrollTop = 700;
    viewport.dispatchEvent(new Event('scroll'));

    // Jump back to 0 without dispatching scroll event first
    viewport.scrollTop = 0;
    experienceOffsetTop = 1520;
    resizeCallbacks[0](
      [{ target: experienceSlide } as unknown as ResizeObserverEntry],
      resizeObservers[0] as unknown as ResizeObserver
    );
    expect(scrollToSpy).not.toHaveBeenCalled();
    expect(viewport.scrollTop).toBe(0);
  });

  it('should support #projects/<slug> hash navigation without overwriting the subfragment', () => {
    const mockLocation = { pathname: '/', search: '', hash: '#projects/angular-nx-platform' };
    const replaceStateSpy = vi.fn((_state: unknown, _title: string, url?: string | URL | null) => {
      if (typeof url === 'string') {
        const hashIdx = url.indexOf('#');
        mockLocation.hash = hashIdx >= 0 ? url.slice(hashIdx) : '';
      }
    });

    vi.stubGlobal('window', {
      ...window,
      location: mockLocation,
      history: { state: null, replaceState: replaceStateSpy },
    });

    triggerEvent('hashchange', new Event('hashchange'));

    expect(service.getCurrentSection()?.id).toBe('projects');
    expect(service.activeHashSubPath()).toBe('angular-nx-platform');
    expect(mockLocation.hash).toBe('#projects/angular-nx-platform');

    // Re-navigating to projects without explicit subPath preserves the existing subfragment
    service.navigateToSectionById('projects', 'instant');
    expect(mockLocation.hash).toBe('#projects/angular-nx-platform');

    // Updating subfragment via setSectionSubHash reflects new slug
    service.setSectionSubHash('projects', 'ai-systems-mcps');
    expect(service.activeHashSubPath()).toBe('ai-systems-mcps');
    expect(replaceStateSpy).toHaveBeenCalledWith(null, '', '/#projects/ai-systems-mcps');
    expect(mockLocation.hash).toBe('#projects/ai-systems-mcps');

    // Navigating to a different section replaces hash with that section and clears subPath
    service.navigateToSectionById('contact', 'instant');
    expect(service.getCurrentSection()?.id).toBe('contact');
    expect(service.activeHashSubPath()).toBeNull();
    expect(mockLocation.hash).toBe('#contact');
  });

  it('should toggle view mode on c key only on desktop viewports (>= 1024px)', () => {
    const toggleModeSpy = vi.spyOn(viewModeService, 'toggleMode');

    // Desktop viewport (>= 1024px)
    const desktopPrevent = vi.fn();
    triggerEvent('keydown', { key: 'c', target: document.body, preventDefault: desktopPrevent });
    expect(desktopPrevent).toHaveBeenCalledTimes(1);
    expect(toggleModeSpy).toHaveBeenCalledTimes(1);

    // Narrow / mobile viewport (< 1024px)
    toggleModeSpy.mockClear();
    triggerMediaQueryChange(false);

    const mobilePrevent = vi.fn();
    triggerEvent('keydown', { key: 'c', target: document.body, preventDefault: mobilePrevent });
    expect(mobilePrevent).not.toHaveBeenCalled();
    expect(toggleModeSpy).not.toHaveBeenCalled();
  });

  it('should toggle keyboard shortcuts panel open and closed on ? when single-key shortcuts are enabled', () => {
    expect(service.isKeyboardPanelOpen()).toBe(false);

    const openPrevent = vi.fn();
    triggerEvent('keydown', { key: '?', target: document.body, preventDefault: openPrevent });
    expect(openPrevent).toHaveBeenCalledTimes(1);
    expect(service.isKeyboardPanelOpen()).toBe(true);

    const closePrevent = vi.fn();
    triggerEvent('keydown', { key: '?', target: document.body, preventDefault: closePrevent });
    expect(closePrevent).toHaveBeenCalledTimes(1);
    expect(service.isKeyboardPanelOpen()).toBe(false);

    // Respects editable targets
    const input = document.createElement('input');
    const editablePrevent = vi.fn();
    triggerEvent('keydown', { key: '?', target: input, preventDefault: editablePrevent });
    expect(editablePrevent).not.toHaveBeenCalled();
    expect(service.isKeyboardPanelOpen()).toBe(false);
  });

  it('should align to target item in Desktop Cinema mode, preserve target on ResizeObserver/MutationObserver, and cancel when user scrolls away', () => {
    const resizeCallbacks: ResizeObserverCallback[] = [];
    const resizeObservers: ResizeObserver[] = [];
    class TrackingResizeObserver {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
      constructor(cb: ResizeObserverCallback) {
        resizeCallbacks.push(cb);
        resizeObservers.push(this as unknown as ResizeObserver);
      }
    }
    vi.stubGlobal('ResizeObserver', TrackingResizeObserver);

    const mutationCallbacks: MutationCallback[] = [];
    const mutationObservers: MutationObserver[] = [];
    class TrackingMutationObserver {
      observe = vi.fn();
      disconnect = vi.fn();
      takeRecords = vi.fn(() => []);
      constructor(cb: MutationCallback) {
        mutationCallbacks.push(cb);
        mutationObservers.push(this as unknown as MutationObserver);
      }
    }
    vi.stubGlobal('MutationObserver', TrackingMutationObserver);

    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';
    Object.defineProperty(viewport, 'scrollHeight', { value: 5000, configurable: true });
    Object.defineProperty(viewport, 'clientHeight', { value: 600, configurable: true });
    viewport.scrollTop = 0;

    const scrollToSpy = vi.fn((options?: ScrollToOptions) => {
      if (typeof options?.top === 'number') {
        viewport.scrollTop = options.top;
      }
    });
    viewport.scrollTo = scrollToSpy as unknown as typeof viewport.scrollTo;

    const experienceSlide = document.createElement('section');
    experienceSlide.className = 'cinema-slide';
    experienceSlide.id = 'experience';
    const experienceSlideTop = 1000;
    Object.defineProperty(experienceSlide, 'offsetTop', {
      get: () => experienceSlideTop,
      configurable: true,
    });
    Object.defineProperty(experienceSlide, 'offsetParent', {
      value: viewport,
      configurable: true,
    });

    const targetCard = document.createElement('article');
    targetCard.id = 'experience-item-exp-004';
    let cardOffsetTopWithinSlide = 1400;
    Object.defineProperty(targetCard, 'offsetTop', {
      get: () => cardOffsetTopWithinSlide,
      configurable: true,
    });
    Object.defineProperty(targetCard, 'offsetParent', {
      value: experienceSlide,
      configurable: true,
    });

    experienceSlide.appendChild(targetCard);
    viewport.appendChild(experienceSlide);
    document.body.appendChild(viewport);

    vi.stubGlobal(
      'getComputedStyle',
      vi.fn(
        () =>
          ({
            display: 'block',
            overflowY: 'scroll',
            scrollPaddingTop: '24px',
          }) as CSSStyleDeclaration
      )
    );

    flushRenderAndEffects();

    // Navigate to experience target item -> offsetTop (1000 + 1400) - 24 = 2376
    expect(service.navigateToSectionById('experience', 'smooth', ['experience-item-exp-004'])).toBe(
      true
    );
    expect(service.getCurrentSection()?.id).toBe('experience');
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 2376, behavior: 'smooth' });
    scrollToSpy.mockClear();

    // DOM mutation with unchanged target position must NOT snap back to section top (1000)
    mutationCallbacks[0]([], mutationObservers[0]);
    expect(scrollToSpy).not.toHaveBeenCalled();
    expect(viewport.scrollTop).toBe(2376);

    // ResizeObserver after skill expansion shifts card down by 80px -> realigns to 2456, not 1000
    cardOffsetTopWithinSlide = 1480;
    resizeCallbacks[0](
      [{ target: experienceSlide } as unknown as ResizeObserverEntry],
      resizeObservers[0]
    );
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 2456, behavior: 'instant' });
    expect(viewport.scrollTop).toBe(2456);
    scrollToSpy.mockClear();

    // User manually scrolls away -> cancels pending navigation so later resizes do not snap back
    viewport.scrollTop = 1800;
    viewport.dispatchEvent(new Event('scroll'));

    cardOffsetTopWithinSlide = 1600;
    resizeCallbacks[0](
      [{ target: experienceSlide } as unknown as ResizeObserverEntry],
      resizeObservers[0]
    );
    expect(scrollToSpy).not.toHaveBeenCalled();
    expect(viewport.scrollTop).toBe(1800);
  });

  it('should clamp Desktop Cinema target scroll top to slide top when card is near top of slide', () => {
    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';
    Object.defineProperty(viewport, 'scrollHeight', { value: 4000, configurable: true });
    Object.defineProperty(viewport, 'clientHeight', { value: 600, configurable: true });
    viewport.scrollTop = 0;

    const scrollToSpy = vi.fn();
    viewport.scrollTo = scrollToSpy as unknown as typeof viewport.scrollTo;

    const projectsSlide = document.createElement('section');
    projectsSlide.className = 'cinema-slide';
    projectsSlide.id = 'projects';
    Object.defineProperty(projectsSlide, 'offsetTop', { value: 1200, configurable: true });
    Object.defineProperty(projectsSlide, 'offsetParent', { value: viewport, configurable: true });

    const topCard = document.createElement('article');
    topCard.id = 'project-panel-proj-005';
    Object.defineProperty(topCard, 'offsetTop', { value: 10, configurable: true });
    Object.defineProperty(topCard, 'offsetParent', { value: projectsSlide, configurable: true });

    projectsSlide.appendChild(topCard);
    viewport.appendChild(projectsSlide);
    document.body.appendChild(viewport);

    vi.stubGlobal(
      'getComputedStyle',
      vi.fn(
        () =>
          ({
            display: 'block',
            overflowY: 'scroll',
            scrollPaddingTop: '24px',
          }) as CSSStyleDeclaration
      )
    );

    flushRenderAndEffects();

    // 1200 + 10 - 24 = 1186, clamped to slideTop (1200)
    service.navigateToSectionById('projects', 'smooth', ['project-panel-proj-005']);
    expect(scrollToSpy).toHaveBeenCalledWith({ top: 1200, behavior: 'smooth' });
  });

  it('should scroll directly to target element with block start in Classic/Mobile mode', () => {
    viewModeService.mode.set('standard');

    const experienceSection = document.createElement('section');
    experienceSection.id = 'experience';
    experienceSection.scrollIntoView = vi.fn();

    const targetCard = document.createElement('article');
    targetCard.id = 'experience-item-exp-004';
    targetCard.scrollIntoView = vi.fn();

    experienceSection.appendChild(targetCard);
    document.body.appendChild(experienceSection);

    flushRenderAndEffects();

    service.navigateToSectionById('experience', 'smooth', ['experience-item-exp-004']);
    expect(targetCard.scrollIntoView).toHaveBeenCalledWith({
      behavior: 'smooth',
      block: 'start',
    });
    expect(experienceSection.scrollIntoView).not.toHaveBeenCalled();
  });

  it('should move focus to destination section heading (or section fallback) with tabindex=-1 and preventScroll', () => {
    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';

    const heroSlide = document.createElement('section');
    heroSlide.className = 'cinema-slide';
    heroSlide.id = 'hero';
    const heroBtn = document.createElement('button');
    heroSlide.appendChild(heroBtn);

    const projectsSlide = document.createElement('section');
    projectsSlide.className = 'cinema-slide';
    projectsSlide.id = 'projects';
    const projectsHeading = document.createElement('h2');
    projectsHeading.textContent = 'Projects';
    const headingFocusSpy = vi.spyOn(projectsHeading, 'focus');
    projectsSlide.appendChild(projectsHeading);

    const aboutSlide = document.createElement('section');
    aboutSlide.className = 'cinema-slide';
    aboutSlide.id = 'about';
    const aboutFocusSpy = vi.spyOn(aboutSlide, 'focus');

    viewport.append(heroSlide, aboutSlide, projectsSlide);
    document.body.appendChild(viewport);

    viewModeService.cinemaStylesLoaded.set(true);
    flushRenderAndEffects();

    heroBtn.focus();
    expect(document.activeElement).toBe(heroBtn);

    // Navigating to #projects un-inerts #projects, marks #hero inert, and focuses projects <h2>
    service.navigateToSectionById('projects');
    expect(projectsSlide.hasAttribute('inert')).toBe(false);
    expect(heroSlide.hasAttribute('inert')).toBe(true);
    expect(projectsHeading.getAttribute('tabindex')).toBe('-1');
    expect(headingFocusSpy).toHaveBeenCalledWith({ preventScroll: true });
    expect(document.activeElement).toBe(projectsHeading);

    // Navigating to headingless #about falls back to focusing the section element itself
    service.navigateToSectionById('about');
    expect(aboutSlide.getAttribute('tabindex')).toBe('-1');
    expect(aboutFocusSpy).toHaveBeenCalledWith({ preventScroll: true });
    expect(document.activeElement).toBe(aboutSlide);
  });

  it('should not override focus when focusTarget is false', () => {
    const heroSection = document.createElement('section');
    heroSection.id = 'hero';
    const heroHeading = document.createElement('h1');
    heroSection.appendChild(heroHeading);

    const mainLandmark = document.createElement('main');
    mainLandmark.id = 'main-content';
    mainLandmark.setAttribute('tabindex', '-1');

    document.body.append(mainLandmark, heroSection);
    flushRenderAndEffects();

    mainLandmark.focus();
    expect(document.activeElement).toBe(mainLandmark);

    service.navigateToSection(0, 'smooth', undefined, undefined, 'push', { focusTarget: false });
    expect(document.activeElement).toBe(mainLandmark);
    expect(heroHeading.hasAttribute('tabindex')).toBe(false);
  });

  it('should not steal focus on initial hash load but should focus target on hashchange', () => {
    TestBed.resetTestingModule();

    let rafCallback: FrameRequestCallback | null = null;
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((cb: FrameRequestCallback) => {
        rafCallback = cb;
        return 1;
      })
    );

    const projectsSection = document.createElement('section');
    projectsSection.id = 'projects';
    projectsSection.scrollIntoView = vi.fn();
    const projectsHeading = document.createElement('h2');
    projectsSection.appendChild(projectsHeading);

    const contactSection = document.createElement('section');
    contactSection.id = 'contact';
    contactSection.scrollIntoView = vi.fn();
    const contactHeading = document.createElement('h2');
    contactSection.appendChild(contactHeading);

    document.body.append(projectsSection, contactSection);

    const mockLocation = { ...window.location, pathname: '/', search: '', hash: '#projects' };
    vi.stubGlobal('window', {
      ...window,
      location: mockLocation,
      history: { state: null, pushState: vi.fn(), replaceState: vi.fn() },
    });

    TestBed.configureTestingModule({});
    const hashService = TestBed.inject(KeyboardNavigationService);

    // Initial hash load runs via RAF with focusTarget: false
    expect(rafCallback).not.toBeNull();
    (rafCallback as unknown as FrameRequestCallback)(0);
    expect(hashService.getCurrentSection()?.id).toBe('projects');
    expect(document.activeElement).not.toBe(projectsHeading);
    expect(projectsHeading.hasAttribute('tabindex')).toBe(false);

    // Explicit hashchange focuses the destination heading
    mockLocation.hash = '#contact';
    triggerEvent('hashchange', new Event('hashchange'));
    expect(hashService.getCurrentSection()?.id).toBe('contact');
    expect(document.activeElement).toBe(contactHeading);
    expect(contactHeading.getAttribute('tabindex')).toBe('-1');
  });

  it('should focus @defer placeholder first and move focus to hydrated heading when MutationObserver replaces it', () => {
    TestBed.resetTestingModule();

    const mutationCallbacks: MutationCallback[] = [];
    class TrackingMutationObserver {
      observe = vi.fn();
      disconnect = vi.fn();
      constructor(cb: MutationCallback) {
        mutationCallbacks.push(cb);
      }
    }
    vi.stubGlobal('MutationObserver', TrackingMutationObserver);

    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';

    const placeholderEl = document.createElement('section');
    placeholderEl.className = 'cinema-slide section-placeholder';
    placeholderEl.id = 'projects';
    viewport.appendChild(placeholderEl);
    document.body.appendChild(viewport);

    TestBed.configureTestingModule({});
    const deferViewMode = TestBed.inject(ViewModeService);
    deferViewMode.cinemaStylesLoaded.set(true);
    const deferAppRef = TestBed.inject(ApplicationRef);
    const deferService = TestBed.inject(KeyboardNavigationService);
    deferAppRef.tick();
    TestBed.flushEffects();

    // Navigate to unhydrated placeholder -> placeholder receives focus
    deferService.navigateToSectionById('projects');
    expect(document.activeElement).toBe(placeholderEl);
    expect(placeholderEl.getAttribute('tabindex')).toBe('-1');

    // Simulate @defer replacing placeholder with hydrated component containing <h2>
    const hydratedHost = document.createElement('div');
    hydratedHost.className = 'cinema-slide';
    const hydratedSection = document.createElement('section');
    hydratedSection.id = 'projects';
    const hydratedHeading = document.createElement('h2');
    hydratedHeading.textContent = 'Featured Projects';
    hydratedSection.appendChild(hydratedHeading);
    hydratedHost.appendChild(hydratedSection);

    placeholderEl.replaceWith(hydratedHost);
    // Replacing removes placeholder from DOM, dropping activeElement to document.body
    expect(document.activeElement).toBe(document.body);

    const rafCallbacks: FrameRequestCallback[] = [];
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((cb: FrameRequestCallback) => {
        rafCallbacks.push(cb);
        return rafCallbacks.length;
      })
    );

    mutationCallbacks[0]([], {} as MutationObserver);
    for (const cb of rafCallbacks.splice(0)) {
      cb(performance.now());
    }

    expect(hydratedHost.hasAttribute('inert')).toBe(false);
    expect(hydratedHeading.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(hydratedHeading);
  });

  it('should cancel pending deferred focus transfer if user focuses another control before hydration completes', () => {
    TestBed.resetTestingModule();

    const mutationCallbacks: MutationCallback[] = [];
    class TrackingMutationObserver {
      observe = vi.fn();
      disconnect = vi.fn();
      constructor(cb: MutationCallback) {
        mutationCallbacks.push(cb);
      }
    }
    vi.stubGlobal('MutationObserver', TrackingMutationObserver);

    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';

    const navButton = document.createElement('button');
    navButton.textContent = 'Nav Control';
    const placeholderEl = document.createElement('section');
    placeholderEl.className = 'cinema-slide section-placeholder';
    placeholderEl.id = 'projects';

    document.body.append(navButton, viewport);
    viewport.appendChild(placeholderEl);

    TestBed.configureTestingModule({});
    const deferAppRef = TestBed.inject(ApplicationRef);
    const deferService = TestBed.inject(KeyboardNavigationService);
    deferAppRef.tick();
    TestBed.flushEffects();

    deferService.navigateToSectionById('projects');
    expect(document.activeElement).toBe(placeholderEl);

    // User focuses another control before hydration completes
    navButton.focus();
    expect(document.activeElement).toBe(navButton);

    // Hydrated component replaces placeholder
    const hydratedSection = document.createElement('section');
    hydratedSection.className = 'cinema-slide';
    hydratedSection.id = 'projects';
    const hydratedHeading = document.createElement('h2');
    hydratedSection.appendChild(hydratedHeading);
    placeholderEl.replaceWith(hydratedSection);

    mutationCallbacks[0]([], {} as MutationObserver);

    // Focus must remain on navButton and not be hijacked back to heading
    expect(document.activeElement).toBe(navButton);
    expect(hydratedHeading.hasAttribute('tabindex')).toBe(false);
  });

  it('should keep only activeSlide non-inert while pendingNavSectionId is active even if other slides intersect', () => {
    vi.useFakeTimers();

    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';

    const heroSlide = document.createElement('section');
    heroSlide.className = 'cinema-slide';
    heroSlide.id = 'hero';

    const experienceSlide = document.createElement('section');
    experienceSlide.className = 'cinema-slide';
    experienceSlide.id = 'experience';

    const projectsSlide = document.createElement('section');
    projectsSlide.className = 'cinema-slide';
    projectsSlide.id = 'projects';
    const projectsHeading = document.createElement('h2');
    projectsSlide.appendChild(projectsHeading);

    viewport.append(heroSlide, experienceSlide, projectsSlide);
    document.body.appendChild(viewport);

    viewModeService.cinemaStylesLoaded.set(true);
    flushRenderAndEffects();

    const observer = observerInstances[observerInstances.length - 1];

    // Navigate to #projects -> pendingNavSectionId = 'projects'
    service.navigateToSectionById('projects');
    expect(projectsSlide.hasAttribute('inert')).toBe(false);
    expect(heroSlide.hasAttribute('inert')).toBe(true);
    expect(experienceSlide.hasAttribute('inert')).toBe(true);

    // Mid-scroll intersection of #experience (even at 0.8 ratio) must NOT un-inert it during pending nav
    observer.callback(
      [
        createEntry(experienceSlide, {
          top: 0,
          height: 600,
          intersectionRatio: 0.8,
          rootTop: 0,
          rootHeight: 600,
        }),
        createEntry(projectsSlide, {
          top: 500,
          height: 600,
          intersectionRatio: 0.2,
          rootTop: 0,
          rootHeight: 600,
        }),
      ],
      observer as unknown as IntersectionObserver
    );

    expect(projectsSlide.hasAttribute('inert')).toBe(false);
    expect(experienceSlide.hasAttribute('inert')).toBe(true);

    // Once the 1000ms pending nav window expires, steady-state >= 0.25 ratio rule resumes
    vi.advanceTimersByTime(1000);
    expect(experienceSlide.hasAttribute('inert')).toBe(false);

    vi.useRealTimers();
  });

  it('should extend pending navigation timeout while a Cinema Mode smooth scroll is still advancing toward target', () => {
    vi.useFakeTimers();

    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';
    let currentScrollTop = 1000;
    Object.defineProperty(viewport, 'clientHeight', { value: 600, configurable: true });
    Object.defineProperty(viewport, 'scrollHeight', { value: 6000, configurable: true });
    Object.defineProperty(viewport, 'scrollTop', {
      get: () => currentScrollTop,
      set: (val: number) => {
        currentScrollTop = val;
      },
      configurable: true,
    });
    viewport.scrollTo = vi.fn();

    const heroSlide = document.createElement('section');
    heroSlide.className = 'cinema-slide';
    heroSlide.id = 'hero';

    const experienceSlide = document.createElement('section');
    experienceSlide.className = 'cinema-slide';
    experienceSlide.id = 'experience';
    Object.defineProperty(experienceSlide, 'offsetTop', { value: 1000, configurable: true });
    Object.defineProperty(experienceSlide, 'offsetParent', { value: viewport, configurable: true });

    const projectsSlide = document.createElement('section');
    projectsSlide.className = 'cinema-slide';
    projectsSlide.id = 'projects';
    Object.defineProperty(projectsSlide, 'offsetTop', { value: 5200, configurable: true });
    Object.defineProperty(projectsSlide, 'offsetParent', { value: viewport, configurable: true });

    viewport.append(heroSlide, experienceSlide, projectsSlide);
    document.body.appendChild(viewport);

    viewModeService.cinemaStylesLoaded.set(true);
    flushRenderAndEffects();

    const observer = observerInstances[observerInstances.length - 1];

    // Smooth-scroll from #experience (1000) to #projects (5200)
    service.navigateToSectionById('projects', 'smooth');
    expect(service.getCurrentSection()?.id).toBe('projects');

    // Simulate active smooth-scroll progress at T+600ms (still heading toward 5200)
    vi.advanceTimersByTime(600);
    currentScrollTop = 3800;
    viewport.dispatchEvent(new Event('scroll'));

    // At T+1100ms (past original 1000ms), pending nav must STILL be active
    vi.advanceTimersByTime(500);
    observer.callback(
      [
        createEntry(experienceSlide, {
          top: -200,
          height: 600,
          intersectionRatio: 0.7,
          rootTop: 0,
          rootHeight: 600,
        }),
      ],
      observer as unknown as IntersectionObserver
    );
    expect(service.getCurrentSection()?.id).toBe('projects');
    expect(projectsSlide.hasAttribute('inert')).toBe(false);

    // Once scroll stops and another 1000ms elapses, pending nav clears normally
    vi.advanceTimersByTime(1000);
    expect(experienceSlide.hasAttribute('inert')).toBe(false);

    vi.useRealTimers();
  });

  it('should prefetch 0 sections on initial Hero load and only record valid deferred section IDs', () => {
    flushRenderAndEffects();

    expect(service.prefetchedSections().size).toBe(0);

    service.requestSectionPrefetch('hero');
    service.requestSectionPrefetch('unknown');
    expect(service.prefetchedSections().size).toBe(0);

    service.requestSectionPrefetch('projects');
    expect(service.shouldPrefetchSection('projects')).toBe(true);
    expect(service.prefetchedSections().size).toBe(1);
    expect(service.shouldPrefetchSection('about')).toBe(false);
    expect(service.shouldPrefetchSection('contact')).toBe(false);

    service.requestSectionPrefetch('the-end');
    expect(service.shouldPrefetchSection('the-end')).toBe(true);
    expect(service.prefetchedSections().size).toBe(2);
  });

  it('should prefetch the-end and clear inert and focus heading once #the-end placeholder hydrates', async () => {
    viewModeService.mode.set('cinema');
    triggerMediaQueryChange(true);

    const frame = document.createElement('div');
    frame.className = 'cinema-screen-frame';
    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';
    frame.appendChild(viewport);
    document.body.appendChild(frame);

    const hero = document.createElement('section');
    hero.id = 'hero';
    hero.className = 'cinema-slide';
    viewport.appendChild(hero);

    const theEndPlaceholder = document.createElement('section');
    theEndPlaceholder.id = 'the-end';
    theEndPlaceholder.className = 'cinema-slide section-placeholder';
    viewport.appendChild(theEndPlaceholder);

    viewModeService.cinemaStylesLoaded.set(true);
    flushRenderAndEffects();
    await vi.waitFor(() => {
      expect(theEndPlaceholder.hasAttribute('inert')).toBe(true);
    });

    // Direct navigation to slide 9 (#the-end) while it is a placeholder
    service.navigateToSection(8);
    flushRenderAndEffects();

    expect(service.shouldPrefetchSection('the-end')).toBe(true);
    expect(service.currentSectionIndex()).toBe(8);

    // Replace placeholder with hydrated #the-end slide containing h2
    const hydratedTheEnd = document.createElement('section');
    hydratedTheEnd.id = 'the-end';
    hydratedTheEnd.className = 'cinema-slide cinema-the-end-slide';
    const heading = document.createElement('h2');
    heading.className = 'the-end-title';
    heading.textContent = 'The End';
    hydratedTheEnd.appendChild(heading);
    theEndPlaceholder.replaceWith(hydratedTheEnd);

    await vi.waitFor(() => {
      expect(hydratedTheEnd.hasAttribute('inert')).toBe(false);
      expect(hero.hasAttribute('inert')).toBe(true);
      expect(document.activeElement).toBe(heading);
    });

    frame.remove();
  });

  it('should prefetch only the immediate next section in Desktop Cinema Mode after leaving Hero', () => {
    viewModeService.mode.set('cinema');
    triggerMediaQueryChange(true);
    flushRenderAndEffects();

    // Staying on Hero (index 0) must not prefetch About
    expect(service.currentSectionIndex()).toBe(0);
    expect(service.prefetchedSections().size).toBe(0);

    // Navigating to About (index 1) prefetches About and only the immediate next slide (Experience)
    service.navigateToSection(1);
    flushRenderAndEffects();

    expect(Array.from(service.prefetchedSections())).toEqual(['about', 'experience']);
    expect(service.shouldPrefetchSection('projects')).toBe(false);

    // Stepping to Experience (index 2) prefetches only the next slide (Projects)
    service.navigateToSection(2);
    flushRenderAndEffects();

    expect(Array.from(service.prefetchedSections())).toEqual(['about', 'experience', 'projects']);
    expect(service.shouldPrefetchSection('skills')).toBe(false);
  });

  it('should prefetch only the immediate next section in Classic Mode after leaving Hero', () => {
    viewModeService.mode.set('standard');
    flushRenderAndEffects();

    // Staying on Hero (index 0) must not prefetch About
    expect(service.currentSectionIndex()).toBe(0);
    expect(service.prefetchedSections().size).toBe(0);

    // Navigating to About (index 1) prefetches About and only the immediate next section (Experience)
    service.navigateToSection(1);
    flushRenderAndEffects();

    expect(Array.from(service.prefetchedSections())).toEqual(['about', 'experience']);
    expect(service.shouldPrefetchSection('projects')).toBe(false);

    // Stepping to Experience (index 2) prefetches only the next section (Projects)
    service.navigateToSection(2);
    flushRenderAndEffects();

    expect(Array.from(service.prefetchedSections())).toEqual(['about', 'experience', 'projects']);
    expect(service.shouldPrefetchSection('skills')).toBe(false);
  });

  it('should immediately mark a valid initial URL hash target section for prefetching', () => {
    TestBed.resetTestingModule();
    vi.stubGlobal('window', {
      ...window,
      location: { ...window.location, hash: '#projects/angular-nx-platform' },
      history: { state: null, pushState: vi.fn(), replaceState: vi.fn() },
    });

    TestBed.configureTestingModule({});
    const hashService = TestBed.inject(KeyboardNavigationService);

    expect(hashService.shouldPrefetchSection('projects')).toBe(true);
    expect(hashService.prefetchedSections().size).toBe(1);
  });

  it('should keep pending scroll realignment active past 1000 ms while target is still a .section-placeholder', () => {
    vi.useFakeTimers();
    try {
      const mutationCallbacks: MutationCallback[] = [];
      class TrackingMutationObserver {
        observe = vi.fn();
        disconnect = vi.fn();
        takeRecords = vi.fn(() => []);
        constructor(cb: MutationCallback) {
          mutationCallbacks.push(cb);
        }
      }
      vi.stubGlobal('MutationObserver', TrackingMutationObserver);

      const viewport = document.createElement('div');
      viewport.className = 'cinema-screen-viewport';
      Object.defineProperty(viewport, 'scrollHeight', { value: 6000, configurable: true });
      Object.defineProperty(viewport, 'clientHeight', { value: 600, configurable: true });
      viewport.scrollTop = 0;

      const scrollToSpy = vi.fn((options?: ScrollToOptions) => {
        if (typeof options?.top === 'number') {
          viewport.scrollTop = options.top;
        }
      });
      viewport.scrollTo = scrollToSpy as unknown as typeof viewport.scrollTo;

      // Contact placeholder uses a wrapper div.section-placeholder around section#contact.section-placeholder-anchor
      const contactWrapper = document.createElement('div');
      contactWrapper.className = 'cinema-slide section-placeholder';
      Object.defineProperty(contactWrapper, 'offsetTop', { value: 2400, configurable: true });
      Object.defineProperty(contactWrapper, 'offsetParent', {
        value: viewport,
        configurable: true,
      });

      const contactAnchor = document.createElement('section');
      contactAnchor.className = 'section-placeholder-anchor';
      contactAnchor.id = 'contact';
      contactWrapper.appendChild(contactAnchor);
      viewport.appendChild(contactWrapper);
      document.body.appendChild(viewport);

      vi.stubGlobal(
        'getComputedStyle',
        vi.fn(
          () =>
            ({
              display: 'block',
              overflowY: 'scroll',
              scrollPaddingTop: '24px',
            }) as CSSStyleDeclaration
        )
      );

      flushRenderAndEffects();

      service.navigateToSectionById('contact', 'smooth');
      expect(scrollToSpy).toHaveBeenCalledWith({ top: 2400, behavior: 'smooth' });
      scrollToSpy.mockClear();

      // Advance well beyond the standard 1000 ms timeout while chunk is still loading
      vi.advanceTimersByTime(3500);

      // Chunk finishes loading: placeholder wrapper is replaced by hydrated section at shifted offsetTop
      const hydratedContact = document.createElement('section');
      hydratedContact.className = 'cinema-slide';
      hydratedContact.id = 'contact';
      Object.defineProperty(hydratedContact, 'offsetTop', { value: 2780, configurable: true });
      Object.defineProperty(hydratedContact, 'offsetParent', {
        value: viewport,
        configurable: true,
      });

      viewport.replaceChild(hydratedContact, contactWrapper);
      mutationCallbacks[0]([], {} as MutationObserver);
      vi.advanceTimersToNextFrame();

      expect(scrollToSpy).toHaveBeenCalledWith({ top: 2780, behavior: 'instant' });
      expect(viewport.scrollTop).toBe(2780);
      scrollToSpy.mockClear();

      // After hydration + 1000 ms grace period, pending navigation clears and stops realigning
      vi.advanceTimersByTime(1100);
      Object.defineProperty(hydratedContact, 'offsetTop', { value: 2950, configurable: true });
      mutationCallbacks[0]([], {} as MutationObserver);
      vi.advanceTimersToNextFrame();
      expect(scrollToSpy).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('should keep pending scroll realignment active past 1000 ms while target is in .section-loading state', () => {
    vi.useFakeTimers();
    try {
      const mutationCallbacks: MutationCallback[] = [];
      class TrackingMutationObserver {
        observe = vi.fn();
        disconnect = vi.fn();
        takeRecords = vi.fn(() => []);
        constructor(cb: MutationCallback) {
          mutationCallbacks.push(cb);
        }
      }
      vi.stubGlobal('MutationObserver', TrackingMutationObserver);

      const viewport = document.createElement('div');
      viewport.className = 'cinema-screen-viewport';
      Object.defineProperty(viewport, 'scrollHeight', { value: 6000, configurable: true });
      Object.defineProperty(viewport, 'clientHeight', { value: 600, configurable: true });
      viewport.scrollTop = 0;

      const scrollToSpy = vi.fn((options?: ScrollToOptions) => {
        if (typeof options?.top === 'number') {
          viewport.scrollTop = options.top;
        }
      });
      viewport.scrollTo = scrollToSpy as unknown as typeof viewport.scrollTo;

      const loadingSection = document.createElement('section');
      loadingSection.className = 'cinema-slide section-loading';
      loadingSection.id = 'projects';
      Object.defineProperty(loadingSection, 'offsetTop', { value: 1800, configurable: true });
      Object.defineProperty(loadingSection, 'offsetParent', {
        value: viewport,
        configurable: true,
      });

      viewport.appendChild(loadingSection);
      document.body.appendChild(viewport);

      vi.stubGlobal(
        'getComputedStyle',
        vi.fn(
          () =>
            ({
              display: 'block',
              overflowY: 'scroll',
              scrollPaddingTop: '24px',
            }) as CSSStyleDeclaration
        )
      );

      flushRenderAndEffects();

      service.navigateToSectionById('projects', 'smooth');
      expect(scrollToSpy).toHaveBeenCalledWith({ top: 1800, behavior: 'smooth' });
      scrollToSpy.mockClear();

      // Advance well beyond the standard 1000 ms timeout while chunk is still showing @loading
      vi.advanceTimersByTime(3500);

      const hydratedProjects = document.createElement('section');
      hydratedProjects.className = 'cinema-slide';
      hydratedProjects.id = 'projects';
      Object.defineProperty(hydratedProjects, 'offsetTop', { value: 2040, configurable: true });
      Object.defineProperty(hydratedProjects, 'offsetParent', {
        value: viewport,
        configurable: true,
      });

      viewport.replaceChild(hydratedProjects, loadingSection);
      mutationCallbacks[0]([], {} as MutationObserver);
      vi.advanceTimersToNextFrame();

      expect(scrollToSpy).toHaveBeenCalledWith({ top: 2040, behavior: 'instant' });
      expect(viewport.scrollTop).toBe(2040);
    } finally {
      vi.useRealTimers();
    }
  });

  it('should coalesce rapid MutationObserver callbacks into one rAF pass and cancel pending frames on cleanup or clearPendingNavigation', () => {
    let nextRafId = 1;
    const rafCallbacks = new Map<number, FrameRequestCallback>();
    const requestAnimationFrameSpy = vi.fn((cb: FrameRequestCallback) => {
      const id = nextRafId++;
      rafCallbacks.set(id, cb);
      return id;
    });
    const cancelAnimationFrameSpy = vi.fn((id: number) => {
      rafCallbacks.delete(id);
    });
    vi.stubGlobal('requestAnimationFrame', requestAnimationFrameSpy);
    vi.stubGlobal('cancelAnimationFrame', cancelAnimationFrameSpy);

    const flushRaf = () => {
      const pending = Array.from(rafCallbacks.entries());
      rafCallbacks.clear();
      for (const [, cb] of pending) {
        cb(performance.now());
      }
    };

    const mutationCallbacks: MutationCallback[] = [];
    class TrackingMutationObserver {
      observe = vi.fn();
      disconnect = vi.fn();
      constructor(cb: MutationCallback) {
        mutationCallbacks.push(cb);
      }
    }
    vi.stubGlobal('MutationObserver', TrackingMutationObserver);

    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';
    const projectsEl = document.createElement('section');
    projectsEl.className = 'cinema-slide';
    projectsEl.id = 'projects';
    const scrollIntoViewSpy = vi.fn();
    projectsEl.scrollIntoView = scrollIntoViewSpy;
    viewport.appendChild(projectsEl);
    document.body.appendChild(viewport);

    viewModeService.mode.set('standard');
    flushRenderAndEffects();
    flushRaf();

    service.navigateToSectionById('projects', 'instant');
    scrollIntoViewSpy.mockClear();
    requestAnimationFrameSpy.mockClear();
    cancelAnimationFrameSpy.mockClear();

    // Multiple rapid DOM mutation batches in the same frame schedule only one rAF pass
    const observerCb = mutationCallbacks[mutationCallbacks.length - 1];
    observerCb([], {} as MutationObserver);
    observerCb([], {} as MutationObserver);
    observerCb([], {} as MutationObserver);

    expect(requestAnimationFrameSpy).toHaveBeenCalledTimes(1);
    expect(scrollIntoViewSpy).not.toHaveBeenCalled();

    flushRaf();
    expect(scrollIntoViewSpy).toHaveBeenCalledTimes(1);

    // clearPendingNavigation cancels any scheduled mutation rAF
    scrollIntoViewSpy.mockClear();
    requestAnimationFrameSpy.mockClear();
    cancelAnimationFrameSpy.mockClear();

    observerCb([], {} as MutationObserver);
    expect(requestAnimationFrameSpy).toHaveBeenCalledTimes(1);
    expect(rafCallbacks.size).toBe(1);

    // Navigating again invokes clearPendingNavigation() internally and cancels the previous rAF
    service.navigateToSectionById('projects', 'instant');
    expect(cancelAnimationFrameSpy).toHaveBeenCalledTimes(1);
    expect(rafCallbacks.size).toBe(0);

    // Observer cleanup (mode switch) cancels any scheduled mutation rAF
    requestAnimationFrameSpy.mockClear();
    cancelAnimationFrameSpy.mockClear();
    observerCb([], {} as MutationObserver);
    expect(requestAnimationFrameSpy).toHaveBeenCalledTimes(1);
    const scheduledMutationRafId = requestAnimationFrameSpy.mock.results[0]?.value as number;
    expect(rafCallbacks.has(scheduledMutationRafId)).toBe(true);

    viewModeService.mode.set('cinema');
    TestBed.flushEffects();
    expect(cancelAnimationFrameSpy).toHaveBeenCalledWith(scheduledMutationRafId);
    expect(rafCallbacks.has(scheduledMutationRafId)).toBe(false);
  });

  it('should preserve pending focus across .section-loading transition and focus hydrated heading', () => {
    const mutationCallbacks: MutationCallback[] = [];
    class TrackingMutationObserver {
      observe = vi.fn();
      disconnect = vi.fn();
      constructor(cb: MutationCallback) {
        mutationCallbacks.push(cb);
      }
    }
    vi.stubGlobal('MutationObserver', TrackingMutationObserver);

    const rafCallbacks: FrameRequestCallback[] = [];
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((cb: FrameRequestCallback) => {
        rafCallbacks.push(cb);
        return rafCallbacks.length;
      })
    );

    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';

    const placeholderEl = document.createElement('section');
    placeholderEl.className = 'cinema-slide section-placeholder';
    placeholderEl.id = 'projects';
    placeholderEl.scrollIntoView = vi.fn();
    viewport.appendChild(placeholderEl);
    document.body.appendChild(viewport);

    viewModeService.mode.set('standard');
    flushRenderAndEffects();
    for (const cb of rafCallbacks.splice(0)) cb(performance.now());

    service.navigateToSectionById('projects', 'instant');
    expect(document.activeElement).toBe(placeholderEl);

    // Swap .section-placeholder -> .section-loading (no heading yet)
    const loadingEl = document.createElement('section');
    loadingEl.className = 'cinema-slide section-loading';
    loadingEl.id = 'projects';
    loadingEl.scrollIntoView = vi.fn();
    viewport.replaceChild(loadingEl, placeholderEl);
    mutationCallbacks[mutationCallbacks.length - 1]([], {} as MutationObserver);
    for (const cb of rafCallbacks.splice(0)) cb(performance.now());

    expect(document.activeElement).toBe(loadingEl);

    // Swap .section-loading -> hydrated section with <h2>
    const hydratedHost = document.createElement('app-projects');
    hydratedHost.className = 'cinema-slide';
    const hydratedSection = document.createElement('section');
    hydratedSection.id = 'projects';
    hydratedSection.scrollIntoView = vi.fn();
    const heading = document.createElement('h2');
    heading.textContent = 'Featured Productions';
    hydratedSection.appendChild(heading);
    hydratedHost.appendChild(hydratedSection);
    viewport.replaceChild(hydratedHost, loadingEl);

    // Removing loadingEl drops activeElement to body until mutation pass runs
    expect(document.activeElement).toBe(document.body);

    mutationCallbacks[mutationCallbacks.length - 1]([], {} as MutationObserver);
    for (const cb of rafCallbacks.splice(0)) cb(performance.now());

    expect(document.activeElement).toBe(heading);
  });

  it('should cancel pending Classic Mode realignment when user scrolls away from target', () => {
    const mutationCallbacks: MutationCallback[] = [];
    class TrackingMutationObserver {
      observe = vi.fn();
      disconnect = vi.fn();
      constructor(cb: MutationCallback) {
        mutationCallbacks.push(cb);
      }
    }
    vi.stubGlobal('MutationObserver', TrackingMutationObserver);

    const rafCallbacks: FrameRequestCallback[] = [];
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((cb: FrameRequestCallback) => {
        rafCallbacks.push(cb);
        return rafCallbacks.length;
      })
    );

    let mockScrollY = 0;
    Object.defineProperty(window, 'scrollY', {
      get: () => mockScrollY,
      configurable: true,
    });

    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';
    const certsEl = document.createElement('section');
    certsEl.id = 'certifications';
    const scrollIntoViewSpy = vi.fn(() => {
      mockScrollY = 6000;
    });
    certsEl.scrollIntoView = scrollIntoViewSpy;
    certsEl.getBoundingClientRect = () =>
      ({
        top: 6000 - mockScrollY,
        bottom: 6800 - mockScrollY,
        left: 0,
        right: 390,
        width: 390,
        height: 800,
        x: 0,
        y: 6000 - mockScrollY,
        toJSON: () => ({}),
      }) as DOMRect;
    viewport.appendChild(certsEl);
    document.body.appendChild(viewport);

    viewModeService.mode.set('standard');
    flushRenderAndEffects();
    for (const cb of rafCallbacks.splice(0)) cb(performance.now());

    service.navigateToSectionById('certifications', 'instant');
    expect(mockScrollY).toBe(6000);
    scrollIntoViewSpy.mockClear();

    // User scrolls away to #about (scrollY = 800)
    mockScrollY = 800;

    // A DOM mutation triggers flushMutationPass -> realignPendingNavigation()
    mutationCallbacks[mutationCallbacks.length - 1]([], {} as MutationObserver);
    for (const cb of rafCallbacks.splice(0)) cb(performance.now());

    // Should cancel pending navigation instead of snapping back to #certifications
    expect(scrollIntoViewSpy).not.toHaveBeenCalled();
    expect(mockScrollY).toBe(800);
  });

  it('should still observe newly hydrated deferred sections when clearPendingNavigation cancels a queued mutation rAF pass', () => {
    const rafCallbacks = new Map<number, FrameRequestCallback>();
    let nextRafId = 1;
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((cb: FrameRequestCallback) => {
        const id = nextRafId++;
        rafCallbacks.set(id, cb);
        return id;
      })
    );
    vi.stubGlobal(
      'cancelAnimationFrame',
      vi.fn((id: number) => {
        rafCallbacks.delete(id);
      })
    );

    const mutationCallbacks: MutationCallback[] = [];
    class TrackingMutationObserver {
      observe = vi.fn();
      disconnect = vi.fn();
      takeRecords = vi.fn(() => []);
      constructor(cb: MutationCallback) {
        mutationCallbacks.push(cb);
      }
    }
    vi.stubGlobal('MutationObserver', TrackingMutationObserver);

    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';
    const placeholder = document.createElement('section');
    placeholder.className = 'cinema-slide section-placeholder';
    placeholder.id = 'projects';
    viewport.appendChild(placeholder);
    document.body.appendChild(viewport);

    viewModeService.mode.set('standard');
    flushRenderAndEffects();
    for (const [, cb] of Array.from(rafCallbacks)) {
      cb(16);
    }
    rafCallbacks.clear();

    service.navigateToSectionById('projects', 'instant');
    const observer = observerInstances[observerInstances.length - 1];
    observer.observe.mockClear();
    observer.unobserve.mockClear();

    // Replace placeholder with hydrated component section and queue a mutation rAF pass
    const hydratedHost = document.createElement('app-projects');
    hydratedHost.className = 'cinema-slide';
    const hydratedSection = document.createElement('section');
    hydratedSection.id = 'projects';
    hydratedHost.appendChild(hydratedSection);
    placeholder.replaceWith(hydratedHost);

    const observerCb = mutationCallbacks[mutationCallbacks.length - 1];
    observerCb([], {} as MutationObserver);
    expect(rafCallbacks.size).toBe(1);

    // Navigating again calls clearPendingNavigation() and cancels the queued rAF,
    // but must still re-observe the hydrated section so it is not orphaned.
    service.navigateToSectionById('projects', 'instant');
    expect(rafCallbacks.size).toBe(0);
    expect(observer.unobserve).toHaveBeenCalledWith(placeholder);
    expect(observer.observe).toHaveBeenCalledWith(hydratedSection);
  });

  it('should execute MutationObserver realignment synchronously when requestAnimationFrame is unavailable', () => {
    vi.stubGlobal('requestAnimationFrame', undefined);

    const mutationCallbacks: MutationCallback[] = [];
    class TrackingMutationObserver {
      observe = vi.fn();
      disconnect = vi.fn();
      constructor(cb: MutationCallback) {
        mutationCallbacks.push(cb);
      }
    }
    vi.stubGlobal('MutationObserver', TrackingMutationObserver);

    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';
    const projectsEl = document.createElement('section');
    projectsEl.className = 'cinema-slide';
    projectsEl.id = 'projects';
    const scrollIntoViewSpy = vi.fn();
    projectsEl.scrollIntoView = scrollIntoViewSpy;
    viewport.appendChild(projectsEl);
    document.body.appendChild(viewport);

    viewModeService.mode.set('standard');
    flushRenderAndEffects();

    service.navigateToSectionById('projects', 'instant');
    scrollIntoViewSpy.mockClear();

    const observerCb = mutationCallbacks[mutationCallbacks.length - 1];
    observerCb([], {} as MutationObserver);

    expect(scrollIntoViewSpy).toHaveBeenCalledTimes(1);
  });

  it('should skip no-op inert attribute mutations when slide state is unchanged and clear inert on leaving Desktop Cinema', () => {
    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';

    const heroSlide = document.createElement('section');
    heroSlide.className = 'cinema-slide';
    heroSlide.id = 'hero';

    const aboutSlide = document.createElement('section');
    aboutSlide.className = 'cinema-slide';
    aboutSlide.id = 'about';

    viewport.append(heroSlide, aboutSlide);
    document.body.appendChild(viewport);

    const heroSetAttr = vi.spyOn(heroSlide, 'setAttribute');
    const heroRemoveAttr = vi.spyOn(heroSlide, 'removeAttribute');
    const aboutSetAttr = vi.spyOn(aboutSlide, 'setAttribute');
    const aboutRemoveAttr = vi.spyOn(aboutSlide, 'removeAttribute');

    // Initial render in Desktop Cinema Mode: only off-screen aboutSlide becomes inert
    viewModeService.cinemaStylesLoaded.set(true);
    flushRenderAndEffects();

    expect(heroSlide.hasAttribute('inert')).toBe(false);
    expect(aboutSlide.hasAttribute('inert')).toBe(true);
    expect(heroSetAttr).not.toHaveBeenCalled();
    expect(heroRemoveAttr).not.toHaveBeenCalled();
    expect(aboutSetAttr).toHaveBeenCalledTimes(1);
    expect(aboutRemoveAttr).not.toHaveBeenCalled();

    // Repeated sync with unchanged state produces zero DOM attribute mutations
    heroSetAttr.mockClear();
    heroRemoveAttr.mockClear();
    aboutSetAttr.mockClear();
    aboutRemoveAttr.mockClear();

    service.syncCinemaSlideInertState();
    service.syncCinemaSlideInertState();

    expect(heroSetAttr).not.toHaveBeenCalled();
    expect(heroRemoveAttr).not.toHaveBeenCalled();
    expect(aboutSetAttr).not.toHaveBeenCalled();
    expect(aboutRemoveAttr).not.toHaveBeenCalled();

    // Switching to Standard Mode clears inert only from slides that had it set
    viewModeService.mode.set('standard');
    TestBed.flushEffects();

    expect(heroSlide.hasAttribute('inert')).toBe(false);
    expect(aboutSlide.hasAttribute('inert')).toBe(false);
    expect(heroRemoveAttr).not.toHaveBeenCalled();
    expect(aboutRemoveAttr).toHaveBeenCalledTimes(1);

    // Subsequent syncs in Standard Mode produce zero mutations
    aboutRemoveAttr.mockClear();
    service.syncCinemaSlideInertState();
    expect(aboutRemoveAttr).not.toHaveBeenCalled();
  });

  it('should coalesce rapid scroll overflow reads into a single rAF frame and cancel pending rAF on mode change', () => {
    let nextRafId = 1;
    const rafCallbacks = new Map<number, FrameRequestCallback>();
    const requestAnimationFrameSpy = vi.fn((cb: FrameRequestCallback) => {
      const id = nextRafId++;
      rafCallbacks.set(id, cb);
      return id;
    });
    const cancelAnimationFrameSpy = vi.fn((id: number) => {
      rafCallbacks.delete(id);
    });
    vi.stubGlobal('requestAnimationFrame', requestAnimationFrameSpy);
    vi.stubGlobal('cancelAnimationFrame', cancelAnimationFrameSpy);

    const flushRaf = () => {
      while (rafCallbacks.size > 0) {
        const pending = Array.from(rafCallbacks.entries());
        rafCallbacks.clear();
        for (const [, cb] of pending) {
          cb(performance.now());
        }
      }
    };

    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';
    Object.defineProperty(viewport, 'scrollHeight', { value: 3000, configurable: true });
    Object.defineProperty(viewport, 'clientHeight', { value: 600, configurable: true });
    viewport.scrollTop = 1000;

    const contactSlide = document.createElement('section');
    contactSlide.className = 'cinema-slide';
    contactSlide.id = 'contact';
    Object.defineProperty(contactSlide, 'offsetTop', { value: 1000, configurable: true });
    Object.defineProperty(contactSlide, 'offsetParent', { value: viewport, configurable: true });
    Object.defineProperty(contactSlide, 'offsetHeight', { value: 900, configurable: true });
    Object.defineProperty(contactSlide, 'scrollHeight', { value: 900, configurable: true });

    viewport.appendChild(contactSlide);
    document.body.appendChild(viewport);

    const getComputedStyleSpy = vi.fn(
      () => ({ display: 'block', overflowY: 'scroll' }) as CSSStyleDeclaration
    );
    vi.stubGlobal('getComputedStyle', getComputedStyleSpy);

    flushRenderAndEffects();
    flushRaf();
    service.currentSectionIndex.set(7); // 'contact'
    getComputedStyleSpy.mockClear();
    requestAnimationFrameSpy.mockClear();

    // Dispatch multiple scroll events within a single frame
    viewport.scrollTop = 1050;
    viewport.dispatchEvent(new Event('scroll'));
    viewport.scrollTop = 1100;
    viewport.dispatchEvent(new Event('scroll'));
    viewport.scrollTop = 1150;
    viewport.dispatchEvent(new Event('scroll'));

    expect(requestAnimationFrameSpy).toHaveBeenCalledTimes(1);
    expect(getComputedStyleSpy).not.toHaveBeenCalled();

    flushRaf();
    expect(getComputedStyleSpy).toHaveBeenCalledTimes(1);
    expect(service.activeSlideOverflowTop()).toBe(true);
    expect(service.activeSlideOverflowBottom()).toBe(true);

    // Pending rAF is cancelled when switching out of Desktop Cinema Mode
    requestAnimationFrameSpy.mockClear();
    cancelAnimationFrameSpy.mockClear();
    viewport.scrollTop = 1200;
    viewport.dispatchEvent(new Event('scroll'));
    expect(requestAnimationFrameSpy).toHaveBeenCalledTimes(1);

    viewModeService.mode.set('standard');
    TestBed.flushEffects();
    expect(cancelAnimationFrameSpy).toHaveBeenCalled();
    expect(rafCallbacks.size).toBe(0);
    expect(service.activeSlideOverflowTop()).toBe(false);
    expect(service.activeSlideOverflowBottom()).toBe(false);
  });

  it('should skip ResizeObserver creation and inert syncs in Standard Mode and mobile viewports', () => {
    const resizeObserverSpy = vi.fn();
    class TrackingResizeObserver {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
      constructor() {
        resizeObserverSpy();
      }
    }
    vi.stubGlobal('ResizeObserver', TrackingResizeObserver);

    const mutationCallbacks: MutationCallback[] = [];
    class TrackingMutationObserver {
      observe = vi.fn();
      disconnect = vi.fn();
      constructor(cb: MutationCallback) {
        mutationCallbacks.push(cb);
      }
    }
    vi.stubGlobal('MutationObserver', TrackingMutationObserver);

    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';
    const heroSlide = document.createElement('section');
    heroSlide.className = 'cinema-slide';
    heroSlide.id = 'hero';
    viewport.appendChild(heroSlide);
    document.body.appendChild(viewport);

    const removeAttrSpy = vi.spyOn(heroSlide, 'removeAttribute');
    const setAttrSpy = vi.spyOn(heroSlide, 'setAttribute');

    // Standard Mode on desktop: no ResizeObserver created
    viewModeService.mode.set('standard');
    flushRenderAndEffects();
    expect(resizeObserverSpy).not.toHaveBeenCalled();
    expect(setAttrSpy).not.toHaveBeenCalled();
    expect(removeAttrSpy).not.toHaveBeenCalled();

    // MutationObserver callback in Standard Mode produces zero inert mutations
    mutationCallbacks[mutationCallbacks.length - 1]([], {} as MutationObserver);
    expect(setAttrSpy).not.toHaveBeenCalled();
    expect(removeAttrSpy).not.toHaveBeenCalled();

    // Mobile viewport in Cinema Mode: still no ResizeObserver created
    viewModeService.mode.set('cinema');
    triggerMediaQueryChange(false);
    TestBed.flushEffects();
    expect(resizeObserverSpy).not.toHaveBeenCalled();
    expect(setAttrSpy).not.toHaveBeenCalled();
    expect(removeAttrSpy).not.toHaveBeenCalled();

    // Switching to Desktop Cinema Mode creates ResizeObserver
    triggerMediaQueryChange(true);
    TestBed.flushEffects();
    expect(resizeObserverSpy).toHaveBeenCalledTimes(1);
  });

  it('should parse and serialize unified #sectionId[/subPath][?k=v&...] hashes while preserving window.location.search', () => {
    const mockLocation = {
      pathname: '/portfolio/',
      search: '?lang=es',
      hash: '#projects/ai-systems-mcps?layer=ai-layer-1&adr=ADR-01&node=0',
    };
    const replaceStateSpy = vi.fn((_state: unknown, _title: string, url?: string | URL | null) => {
      if (typeof url === 'string') {
        const hashIdx = url.indexOf('#');
        mockLocation.hash = hashIdx >= 0 ? url.slice(hashIdx) : '';
      }
    });
    const pushStateSpy = vi.fn((_state: unknown, _title: string, url?: string | URL | null) => {
      if (typeof url === 'string') {
        const hashIdx = url.indexOf('#');
        mockLocation.hash = hashIdx >= 0 ? url.slice(hashIdx) : '';
      }
    });

    vi.stubGlobal('window', {
      ...window,
      location: mockLocation,
      history: { state: null, replaceState: replaceStateSpy, pushState: pushStateSpy },
    });

    triggerEvent('hashchange', new Event('hashchange'));

    expect(service.getCurrentSection()?.id).toBe('projects');
    expect(service.activeHashSection()).toBe('projects');
    expect(service.activeHashSubPath()).toBe('ai-systems-mcps');
    expect(service.activeHashParams()).toEqual({
      layer: 'ai-layer-1',
      adr: 'ADR-01',
      node: '0',
    });

    // Updating hash state with setSectionHashState preserves ?lang=es in search
    service.setSectionHashState(
      'projects',
      'ai-systems-mcps',
      { layer: 'ai-layer-2', adr: 'ADR-02', node: null },
      'replace'
    );
    expect(service.activeHashParams()).toEqual({ layer: 'ai-layer-2', adr: 'ADR-02' });
    expect(replaceStateSpy).toHaveBeenLastCalledWith(
      null,
      '',
      '/portfolio/?lang=es#projects/ai-systems-mcps?layer=ai-layer-2&adr=ADR-02'
    );

    // Same-section popstate updates params reactively without losing search
    mockLocation.hash = '#projects/ai-systems-mcps?layer=ai-layer-3&adr=ADR-03&node=1';
    triggerEvent('popstate', new Event('popstate'));
    expect(service.activeHashParams()).toEqual({
      layer: 'ai-layer-3',
      adr: 'ADR-03',
      node: '1',
    });

    // Navigating to contact with params sets query params in hash
    service.navigateToSectionById('contact', 'instant', undefined, 'push', null, {
      params: { project: 'ai-systems-mcps', layer: 'ai-layer-3', adr: 'ADR-03' },
    });
    expect(service.activeHashSection()).toBe('contact');
    expect(service.activeHashSubPath()).toBeNull();
    expect(service.activeHashParams()).toEqual({
      project: 'ai-systems-mcps',
      layer: 'ai-layer-3',
      adr: 'ADR-03',
    });
    expect(pushStateSpy).toHaveBeenLastCalledWith(
      null,
      '',
      '/portfolio/?lang=es#contact?project=ai-systems-mcps&layer=ai-layer-3&adr=ADR-03'
    );

    // Navigating to a different section clears previous section subPath and params
    service.navigateToSectionById('skills', 'instant');
    expect(service.activeHashSection()).toBe('skills');
    expect(service.activeHashSubPath()).toBeNull();
    expect(service.activeHashParams()).toEqual({});
    expect(mockLocation.hash).toBe('#skills');
  });

  it('should keep pending focus armed across placeholder -> loading -> hydrated section transitions', () => {
    vi.useFakeTimers();
    try {
      const mutationCallbacks: MutationCallback[] = [];
      class TrackingMutationObserver {
        observe = vi.fn();
        disconnect = vi.fn();
        takeRecords = vi.fn(() => []);
        constructor(cb: MutationCallback) {
          mutationCallbacks.push(cb);
        }
      }
      vi.stubGlobal('MutationObserver', TrackingMutationObserver);

      const viewport = document.createElement('div');
      viewport.className = 'cinema-screen-viewport';
      Object.defineProperty(viewport, 'scrollHeight', { value: 6000, configurable: true });
      Object.defineProperty(viewport, 'clientHeight', { value: 600, configurable: true });
      viewport.scrollTop = 0;
      viewport.scrollTo = vi.fn((options?: ScrollToOptions) => {
        if (typeof options?.top === 'number') {
          viewport.scrollTop = options.top;
        }
      }) as unknown as typeof viewport.scrollTo;

      const placeholder = document.createElement('section');
      placeholder.className = 'cinema-slide section-placeholder';
      placeholder.id = 'experience';
      Object.defineProperty(placeholder, 'offsetTop', { value: 1200, configurable: true });
      Object.defineProperty(placeholder, 'offsetParent', { value: viewport, configurable: true });

      viewport.appendChild(placeholder);
      document.body.appendChild(viewport);

      vi.stubGlobal(
        'getComputedStyle',
        vi.fn(
          () =>
            ({
              display: 'block',
              overflowY: 'scroll',
              scrollPaddingTop: '24px',
            }) as CSSStyleDeclaration
        )
      );

      flushRenderAndEffects();

      service.navigateToSectionById('experience', 'smooth');
      expect(document.activeElement).toBe(placeholder);

      // Transition 1: @placeholder -> @loading (no heading yet)
      const loadingSection = document.createElement('section');
      loadingSection.className = 'cinema-slide section-loading';
      loadingSection.id = 'experience';
      Object.defineProperty(loadingSection, 'offsetTop', { value: 1200, configurable: true });
      Object.defineProperty(loadingSection, 'offsetParent', {
        value: viewport,
        configurable: true,
      });

      viewport.replaceChild(loadingSection, placeholder);
      mutationCallbacks[0]([], {} as MutationObserver);
      vi.advanceTimersToNextFrame();
      expect(document.activeElement).toBe(loadingSection);

      // Transition 2: @loading -> hydrated component with h2 heading
      const hydratedWrapper = document.createElement('div');
      hydratedWrapper.className = 'cinema-slide';
      const hydratedSection = document.createElement('section');
      hydratedSection.id = 'experience';
      const heading = document.createElement('h2');
      heading.textContent = 'Motion Picture Credits';
      hydratedSection.appendChild(heading);
      hydratedWrapper.appendChild(hydratedSection);
      Object.defineProperty(hydratedWrapper, 'offsetTop', { value: 1200, configurable: true });
      Object.defineProperty(hydratedWrapper, 'offsetParent', {
        value: viewport,
        configurable: true,
      });

      viewport.replaceChild(hydratedWrapper, loadingSection);
      mutationCallbacks[0]([], {} as MutationObserver);
      vi.advanceTimersToNextFrame();

      expect(document.activeElement).toBe(heading);
      expect(heading.getAttribute('tabindex')).toBe('-1');
    } finally {
      vi.useRealTimers();
    }
  });

  it('should cancel standard-mode pending scroll realignment when window scrolls away from target', () => {
    vi.useFakeTimers();
    try {
      const mutationCallbacks: MutationCallback[] = [];
      class TrackingMutationObserver {
        observe = vi.fn();
        disconnect = vi.fn();
        takeRecords = vi.fn(() => []);
        constructor(cb: MutationCallback) {
          mutationCallbacks.push(cb);
        }
      }
      vi.stubGlobal('MutationObserver', TrackingMutationObserver);

      viewModeService.mode.set('standard');
      let mockScrollY = 0;
      Object.defineProperty(window, 'scrollY', {
        get: () => mockScrollY,
        configurable: true,
      });

      const certSection = document.createElement('section');
      certSection.id = 'certifications';
      const scrollIntoViewSpy = vi.fn(() => {
        mockScrollY = 4000;
      });
      certSection.scrollIntoView = scrollIntoViewSpy;
      certSection.getBoundingClientRect = () =>
        ({ top: 4000 - mockScrollY, bottom: 4600 - mockScrollY }) as DOMRect;
      document.body.appendChild(certSection);

      flushRenderAndEffects();

      service.navigateToSectionById('certifications', 'instant');
      expect(scrollIntoViewSpy).toHaveBeenCalledTimes(1);
      scrollIntoViewSpy.mockClear();

      // User scrolls far away from #certifications (e.g. up to #about)
      mockScrollY = 600;
      triggerEvent('scroll', new Event('scroll'));

      // Subsequent DOM mutation must not yank the viewport back to #certifications
      mutationCallbacks[mutationCallbacks.length - 1]([], {} as MutationObserver);
      vi.advanceTimersToNextFrame();
      expect(scrollIntoViewSpy).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('should disconnect MutationObserver once after all 8 standard sections hydrate and ignore post-hydration DOM mutations', async () => {
    const standardSectionIds = [
      'hero',
      'about',
      'experience',
      'projects',
      'skills',
      'education',
      'certifications',
      'contact',
    ];
    const NativeMutationObserver = globalThis.MutationObserver;
    const trackedObservers: {
      observe: ReturnType<typeof vi.fn>;
      disconnect: ReturnType<typeof vi.fn>;
    }[] = [];

    class SpyMutationObserver {
      private readonly native: MutationObserver;
      observe = vi.fn((target: Node, options?: MutationObserverInit) => {
        this.native.observe(target, options);
      });
      disconnect = vi.fn(() => {
        this.native.disconnect();
      });
      constructor(cb: MutationCallback) {
        this.native = new NativeMutationObserver(cb);
        trackedObservers.push(this);
      }
    }
    vi.stubGlobal('MutationObserver', SpyMutationObserver);

    const rafCallbacks: FrameRequestCallback[] = [];
    const rafSpy = vi.fn((cb: FrameRequestCallback) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    vi.stubGlobal('requestAnimationFrame', rafSpy);

    const flushRaf = () => {
      while (rafCallbacks.length > 0) {
        const cb = rafCallbacks.shift();
        cb?.(performance.now());
      }
    };

    // Start with only hero hydrated; remaining 7 sections are missing
    const hero = document.createElement('section');
    hero.id = 'hero';
    document.body.appendChild(hero);

    viewModeService.mode.set('standard');
    flushRenderAndEffects();

    expect(trackedObservers.length).toBe(1);
    expect(trackedObservers[0].observe).toHaveBeenCalledTimes(1);
    expect(trackedObservers[0].disconnect).not.toHaveBeenCalled();

    // Hydrate the remaining 7 standard sections
    for (const id of standardSectionIds.slice(1)) {
      const section = document.createElement('section');
      section.id = id;
      document.body.appendChild(section);
    }

    // Wait for native MutationObserver microtask delivery and flush rAF
    await Promise.resolve();
    flushRaf();

    expect(trackedObservers[0].disconnect).toHaveBeenCalledTimes(1);

    // Post-hydration DOM mutations must schedule zero rAF passes and zero getElementById scans
    rafSpy.mockClear();
    const getElementByIdSpy = vi.spyOn(document, 'getElementById');

    const dynamicNode = document.createElement('div');
    dynamicNode.textContent = 'post-hydration update';
    document.body.appendChild(dynamicNode);
    await Promise.resolve();
    flushRaf();

    expect(rafSpy).not.toHaveBeenCalled();
    expect(getElementByIdSpy).not.toHaveBeenCalled();

    // Teardown must not call disconnect() a second time
    TestBed.resetTestingModule();
    expect(trackedObservers[0].disconnect).toHaveBeenCalledTimes(1);
  });

  it('should keep MutationObserver active for placeholders and disconnect once after all 9 Desktop Cinema sections hydrate', () => {
    const baseSectionIds = [
      'hero',
      'about',
      'experience',
      'projects',
      'skills',
      'education',
      'certifications',
      'contact',
    ];
    const trackedObservers: {
      callback: MutationCallback;
      observe: ReturnType<typeof vi.fn>;
      disconnect: ReturnType<typeof vi.fn>;
    }[] = [];

    class TrackingMutationObserver {
      observe = vi.fn();
      disconnect = vi.fn();
      constructor(public callback: MutationCallback) {
        trackedObservers.push(this);
      }
    }
    vi.stubGlobal('MutationObserver', TrackingMutationObserver);

    const rafCallbacks: FrameRequestCallback[] = [];
    const rafSpy = vi.fn((cb: FrameRequestCallback) => {
      rafCallbacks.push(cb);
      return rafCallbacks.length;
    });
    vi.stubGlobal('requestAnimationFrame', rafSpy);

    const flushRaf = () => {
      while (rafCallbacks.length > 0) {
        const cb = rafCallbacks.shift();
        cb?.(performance.now());
      }
    };

    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';

    // Hydrate first 5 sections; keep education as .section-placeholder, certifications as .section-loading,
    // and contact inside a .section-placeholder wrapper
    for (const id of baseSectionIds.slice(0, 5)) {
      const section = document.createElement('section');
      section.id = id;
      viewport.appendChild(section);
    }

    const educationPlaceholder = document.createElement('section');
    educationPlaceholder.id = 'education';
    educationPlaceholder.className = 'section-placeholder';
    viewport.appendChild(educationPlaceholder);

    const certLoading = document.createElement('section');
    certLoading.id = 'certifications';
    certLoading.className = 'section-loading';
    viewport.appendChild(certLoading);

    const contactWrapper = document.createElement('div');
    contactWrapper.className = 'section-placeholder';
    const contactInsideWrapper = document.createElement('section');
    contactInsideWrapper.id = 'contact';
    contactWrapper.appendChild(contactInsideWrapper);
    viewport.appendChild(contactWrapper);

    document.body.appendChild(viewport);

    viewModeService.mode.set('cinema');
    flushRenderAndEffects();

    expect(trackedObservers.length).toBe(1);
    expect(trackedObservers[0].observe).toHaveBeenCalledTimes(1);
    expect(trackedObservers[0].disconnect).not.toHaveBeenCalled();

    // Even if the-end is added, placeholders/loading/wrapper must keep observer active
    const theEnd = document.createElement('section');
    theEnd.id = 'the-end';
    viewport.appendChild(theEnd);

    trackedObservers[0].callback([], {} as MutationObserver);
    flushRaf();
    expect(trackedObservers[0].disconnect).not.toHaveBeenCalled();

    // Replace education and certifications placeholders; contact wrapper still keeps observer active
    const hydratedEducation = document.createElement('section');
    hydratedEducation.id = 'education';
    educationPlaceholder.replaceWith(hydratedEducation);

    const hydratedCert = document.createElement('section');
    hydratedCert.id = 'certifications';
    certLoading.replaceWith(hydratedCert);

    trackedObservers[0].callback([], {} as MutationObserver);
    flushRaf();
    expect(trackedObservers[0].disconnect).not.toHaveBeenCalled();

    // Replace contact wrapper with hydrated contact -> all 9 Desktop Cinema sections are now hydrated
    const hydratedContact = document.createElement('section');
    hydratedContact.id = 'contact';
    contactWrapper.replaceWith(hydratedContact);

    trackedObservers[0].callback([], {} as MutationObserver);
    flushRaf();
    expect(trackedObservers[0].disconnect).toHaveBeenCalledTimes(1);

    // Subsequent mutations must not schedule rAF or scan getElementById
    rafSpy.mockClear();
    const getElementByIdSpy = vi.spyOn(document, 'getElementById');
    trackedObservers[0].callback([], {} as MutationObserver);
    expect(rafSpy).not.toHaveBeenCalled();
    expect(getElementByIdSpy).not.toHaveBeenCalled();
  });

  it('should skip attaching MutationObserver when all active sections are already hydrated and re-attach on mode or breakpoint switches when unhydrated', () => {
    const standardSectionIds = [
      'hero',
      'about',
      'experience',
      'projects',
      'skills',
      'education',
      'certifications',
      'contact',
    ];
    const trackedObservers: {
      callback: MutationCallback;
      observe: ReturnType<typeof vi.fn>;
      disconnect: ReturnType<typeof vi.fn>;
    }[] = [];

    class TrackingMutationObserver {
      observe = vi.fn();
      disconnect = vi.fn();
      constructor(public callback: MutationCallback) {
        trackedObservers.push(this);
      }
    }
    vi.stubGlobal('MutationObserver', TrackingMutationObserver);

    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';
    for (const id of standardSectionIds) {
      const section = document.createElement('section');
      section.id = id;
      viewport.appendChild(section);
    }
    document.body.appendChild(viewport);

    // Standard mode with all 8 sections already hydrated -> skip attaching MutationObserver
    viewModeService.mode.set('standard');
    flushRenderAndEffects();
    expect(trackedObservers.length).toBe(0);

    // Switch to Desktop Cinema mode (requires 9th 'the-end' section, which is missing) -> attaches fresh observer
    viewModeService.mode.set('cinema');
    TestBed.flushEffects();
    expect(trackedObservers.length).toBe(1);
    expect(trackedObservers[0].observe).toHaveBeenCalledTimes(1);
    expect(trackedObservers[0].disconnect).not.toHaveBeenCalled();

    // Cross 1024px breakpoint down to mobile (8 sections, all already hydrated) -> disconnects cinema observer, skips attaching new one
    triggerMediaQueryChange(false);
    TestBed.flushEffects();
    expect(trackedObservers[0].disconnect).toHaveBeenCalledTimes(1);
    expect(trackedObservers.length).toBe(1);

    // Cross 1024px breakpoint back to desktop (9 sections, 'the-end' still missing) -> re-attaches fresh observer
    triggerMediaQueryChange(true);
    TestBed.flushEffects();
    expect(trackedObservers.length).toBe(2);
    expect(trackedObservers[1].observe).toHaveBeenCalledTimes(1);
    expect(trackedObservers[1].disconnect).not.toHaveBeenCalled();
  });

  it('should disconnect MutationObserver once during clearPendingNavigation recovery when all sections are hydrated', () => {
    vi.useFakeTimers();
    try {
      const standardSectionIds = [
        'hero',
        'about',
        'experience',
        'projects',
        'skills',
        'education',
        'certifications',
        'contact',
      ];
      const trackedObservers: {
        callback: MutationCallback;
        observe: ReturnType<typeof vi.fn>;
        disconnect: ReturnType<typeof vi.fn>;
      }[] = [];

      class TrackingMutationObserver {
        observe = vi.fn();
        disconnect = vi.fn();
        constructor(public callback: MutationCallback) {
          trackedObservers.push(this);
        }
      }
      vi.stubGlobal('MutationObserver', TrackingMutationObserver);

      for (const id of standardSectionIds.slice(0, 7)) {
        const section = document.createElement('section');
        section.id = id;
        const heading = document.createElement('h2');
        heading.textContent = id;
        section.appendChild(heading);
        document.body.appendChild(section);
      }

      viewModeService.mode.set('standard');
      flushRenderAndEffects();

      expect(trackedObservers.length).toBe(1);
      expect(trackedObservers[0].disconnect).not.toHaveBeenCalled();

      // Navigate to 'about' (has heading so pendingFocusSectionId is null) to start pending navigation
      service.navigateToSectionById('about', 'instant');

      // Hydrate the final 'contact' section and queue a mutation rAF without flushing it yet
      const contact = document.createElement('section');
      contact.id = 'contact';
      document.body.appendChild(contact);
      trackedObservers[0].callback([], {} as MutationObserver);
      expect(trackedObservers[0].disconnect).not.toHaveBeenCalled();

      // Pending navigation timeout triggers clearPendingNavigation() recovery pass before rAF runs
      vi.advanceTimersByTime(1000);
      expect(trackedObservers[0].disconnect).toHaveBeenCalledTimes(1);

      // Teardown must not call disconnect() a second time
      TestBed.resetTestingModule();
      expect(trackedObservers[0].disconnect).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('KeyboardNavigationService lazy controller loading', () => {
  let listeners: Record<string, ((e: Event | unknown) => void)[]>;
  let mediaQueryMatches: boolean;
  let mediaQueryListeners: ((e: MediaQueryListEvent) => void)[];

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

  const createDeferred = <T>() => {
    let resolve!: (value: T) => void;
    let reject!: (reason?: unknown) => void;
    const promise = new Promise<T>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    return { promise, resolve, reject };
  };

  const flushMicrotasks = async () => {
    await Promise.resolve();
    await Promise.resolve();
  };

  beforeEach(() => {
    listeners = {};
    mediaQueryMatches = false;
    mediaQueryListeners = [];

    class MockIntersectionObserver {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);

    vi.stubGlobal('window', {
      ...window,
      addEventListener: vi.fn((event: string, handler: (e: Event | unknown) => void) => {
        listeners[event] = listeners[event] || [];
        listeners[event].push(handler);
      }),
      removeEventListener: vi.fn(),
      matchMedia: vi.fn((query: string) => ({
        matches: query === '(min-width: 1024px)' ? mediaQueryMatches : false,
        media: query,
        addEventListener: vi.fn((_event: string, handler: (e: MediaQueryListEvent) => void) => {
          if (query === '(min-width: 1024px)') {
            mediaQueryListeners.push(handler);
          }
        }),
        removeEventListener: vi.fn(),
      })),
      innerHeight: 844,
    });
  });

  afterEach(() => {
    document.body.innerHTML = '';
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('never loads Cinema or keyboard controllers on mobile viewports without keyboard input', () => {
    mediaQueryMatches = false;
    const cinemaLoader = vi.fn();
    const keyboardLoader = vi.fn();

    TestBed.configureTestingModule({
      providers: [
        { provide: CINEMA_CONTROLLER_LOADER, useValue: cinemaLoader },
        { provide: KEYBOARD_CONTROLLER_LOADER, useValue: keyboardLoader },
      ],
    });

    const service = TestBed.inject(KeyboardNavigationService);
    const appRef = TestBed.inject(ApplicationRef);
    appRef.tick();
    TestBed.flushEffects();

    const aboutSection = document.createElement('section');
    aboutSection.id = 'about';
    aboutSection.scrollIntoView = vi.fn();
    document.body.appendChild(aboutSection);

    service.navigateToSectionById('about');
    expect(service.currentSectionIndex()).toBe(1);
    expect(aboutSection.scrollIntoView).toHaveBeenCalled();
    expect(cinemaLoader).not.toHaveBeenCalled();
    expect(keyboardLoader).not.toHaveBeenCalled();
  });

  it('deduplicates Cinema controller loading on desktop transition and replays pending inert sync', async () => {
    mediaQueryMatches = false;
    const { createCinemaNavigationController } = await import('./cinema-navigation.controller');
    const deferredCinema = createDeferred<typeof createCinemaNavigationController>();
    const cinemaLoader = vi.fn(() => deferredCinema.promise);
    const keyboardLoader = vi.fn();

    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';
    const heroSlide = document.createElement('section');
    heroSlide.className = 'cinema-slide';
    heroSlide.id = 'hero';
    const aboutSlide = document.createElement('section');
    aboutSlide.className = 'cinema-slide';
    aboutSlide.id = 'about';
    viewport.append(heroSlide, aboutSlide);
    document.body.appendChild(viewport);

    TestBed.configureTestingModule({
      providers: [
        { provide: CINEMA_CONTROLLER_LOADER, useValue: cinemaLoader },
        { provide: KEYBOARD_CONTROLLER_LOADER, useValue: keyboardLoader },
      ],
    });

    const viewModeService = TestBed.inject(ViewModeService);
    const service = TestBed.inject(KeyboardNavigationService);
    const appRef = TestBed.inject(ApplicationRef);
    appRef.tick();
    TestBed.flushEffects();

    expect(cinemaLoader).not.toHaveBeenCalled();

    // Transition to desktop Cinema mode and trigger multiple syncs while chunk is in-flight
    viewModeService.cinemaStylesLoaded.set(true);
    triggerMediaQueryChange(true);
    TestBed.flushEffects();
    service.syncCinemaSlideInertState();
    service.updateActiveSlideOverflow();

    expect(cinemaLoader).toHaveBeenCalledTimes(1);
    expect(aboutSlide.hasAttribute('inert')).toBe(false);

    // Resolve lazy chunk -> pending inert sync is applied automatically
    deferredCinema.resolve(createCinemaNavigationController);
    await flushMicrotasks();

    expect(heroSlide.hasAttribute('inert')).toBe(false);
    expect(aboutSlide.hasAttribute('inert')).toBe(true);
    expect(keyboardLoader).not.toHaveBeenCalled();
  });

  it('loads keyboard controller on first relevant keypress, deduplicates in-flight loads, and replays queued events', async () => {
    mediaQueryMatches = true;
    const { createKeyboardShortcutController } = await import('./keyboard-shortcut.controller');
    const deferredKeyboard = createDeferred<typeof createKeyboardShortcutController>();
    const keyboardLoader = vi.fn(() => deferredKeyboard.promise);
    const cinemaLoader = vi.fn(() => new Promise<never>(() => undefined));

    TestBed.configureTestingModule({
      providers: [
        { provide: CINEMA_CONTROLLER_LOADER, useValue: cinemaLoader },
        { provide: KEYBOARD_CONTROLLER_LOADER, useValue: keyboardLoader },
      ],
    });

    const service = TestBed.inject(KeyboardNavigationService);

    // Modifier chords, pure modifiers, and editable targets do NOT trigger loading
    const ctrlPrevent = vi.fn();
    triggerEvent('keydown', {
      key: 'c',
      ctrlKey: true,
      target: document.body,
      preventDefault: ctrlPrevent,
    });
    triggerEvent('keydown', { key: 'Shift', target: document.body, preventDefault: vi.fn() });
    const input = document.createElement('input');
    triggerEvent('keydown', { key: '?', target: input, preventDefault: vi.fn() });
    service.isMobileMenuOpen.set(true);
    triggerEvent('keydown', { key: '2', target: document.body, preventDefault: vi.fn() });
    service.isMobileMenuOpen.set(false);

    expect(keyboardLoader).not.toHaveBeenCalled();

    // First relevant keypress (?) triggers lazy load; rapid second keypress before resolve is deduplicated
    const openPrevent = vi.fn();
    triggerEvent('keydown', { key: '?', target: document.body, preventDefault: openPrevent });
    expect(keyboardLoader).toHaveBeenCalledTimes(1);
    expect(service.isKeyboardPanelOpen()).toBe(false);

    // Resolve lazy chunk -> triggering ? keypress is replayed once
    deferredKeyboard.resolve(createKeyboardShortcutController);
    await flushMicrotasks();

    expect(openPrevent).toHaveBeenCalledTimes(1);
    expect(service.isKeyboardPanelOpen()).toBe(true);
  });

  it('loads keyboard controller when shortcuts are toggled from the shortcuts panel', async () => {
    mediaQueryMatches = false;
    const { createKeyboardShortcutController } = await import('./keyboard-shortcut.controller');
    const keyboardLoader = vi.fn(async () => createKeyboardShortcutController);

    TestBed.configureTestingModule({
      providers: [
        { provide: CINEMA_CONTROLLER_LOADER, useValue: vi.fn() },
        { provide: KEYBOARD_CONTROLLER_LOADER, useValue: keyboardLoader },
      ],
    });

    const service = TestBed.inject(KeyboardNavigationService);
    expect(keyboardLoader).not.toHaveBeenCalled();

    service.toggleSingleKeyShortcuts();
    await flushMicrotasks();

    expect(keyboardLoader).toHaveBeenCalledTimes(1);
    expect(service.singleKeyShortcutsEnabled()).toBe(false);
  });

  it('guards against service teardown while lazy controllers are in-flight', async () => {
    mediaQueryMatches = true;
    const { createCinemaNavigationController } = await import('./cinema-navigation.controller');
    const { createKeyboardShortcutController } = await import('./keyboard-shortcut.controller');
    const deferredCinema = createDeferred<typeof createCinemaNavigationController>();
    const deferredKeyboard = createDeferred<typeof createKeyboardShortcutController>();
    const cinemaFactorySpy = vi.fn(createCinemaNavigationController);
    const keyboardFactorySpy = vi.fn(createKeyboardShortcutController);

    const viewport = document.createElement('div');
    viewport.className = 'cinema-screen-viewport';
    const heroSlide = document.createElement('section');
    heroSlide.className = 'cinema-slide';
    heroSlide.id = 'hero';
    const aboutSlide = document.createElement('section');
    aboutSlide.className = 'cinema-slide';
    aboutSlide.id = 'about';
    viewport.append(heroSlide, aboutSlide);
    document.body.appendChild(viewport);

    TestBed.configureTestingModule({
      providers: [
        { provide: CINEMA_CONTROLLER_LOADER, useValue: () => deferredCinema.promise },
        { provide: KEYBOARD_CONTROLLER_LOADER, useValue: () => deferredKeyboard.promise },
      ],
    });

    const viewModeService = TestBed.inject(ViewModeService);
    viewModeService.cinemaStylesLoaded.set(true);
    const service = TestBed.inject(KeyboardNavigationService);
    const appRef = TestBed.inject(ApplicationRef);
    appRef.tick();
    TestBed.flushEffects();

    const preventDefault = vi.fn();
    triggerEvent('keydown', { key: '?', target: document.body, preventDefault });

    // Destroy service before either lazy chunk resolves
    TestBed.resetTestingModule();

    deferredCinema.resolve(cinemaFactorySpy);
    deferredKeyboard.resolve(keyboardFactorySpy);
    await flushMicrotasks();

    expect(cinemaFactorySpy).not.toHaveBeenCalled();
    expect(keyboardFactorySpy).not.toHaveBeenCalled();
    expect(preventDefault).not.toHaveBeenCalled();
    expect(service.isKeyboardPanelOpen()).toBe(false);
    expect(aboutSlide.hasAttribute('inert')).toBe(false);
  });

  it('recovers from a rejected keyboard controller import on subsequent keypress', async () => {
    mediaQueryMatches = false;
    const { createKeyboardShortcutController } = await import('./keyboard-shortcut.controller');
    let attempt = 0;
    const keyboardLoader = vi.fn(() => {
      attempt++;
      if (attempt === 1) {
        return Promise.reject(new Error('ChunkLoadError'));
      }
      return Promise.resolve(createKeyboardShortcutController);
    });

    TestBed.configureTestingModule({
      providers: [
        { provide: CINEMA_CONTROLLER_LOADER, useValue: vi.fn() },
        { provide: KEYBOARD_CONTROLLER_LOADER, useValue: keyboardLoader },
      ],
    });

    const service = TestBed.inject(KeyboardNavigationService);

    triggerEvent('keydown', { key: '?', target: document.body, preventDefault: vi.fn() });
    await flushMicrotasks();
    expect(keyboardLoader).toHaveBeenCalledTimes(1);
    expect(service.isKeyboardPanelOpen()).toBe(false);

    const retryPrevent = vi.fn();
    triggerEvent('keydown', { key: '?', target: document.body, preventDefault: retryPrevent });
    await flushMicrotasks();
    expect(keyboardLoader).toHaveBeenCalledTimes(2);
    expect(retryPrevent).toHaveBeenCalledTimes(1);
    expect(service.isKeyboardPanelOpen()).toBe(true);
  });

  it('opens Reel Index via Cmd+K and Ctrl+K across Classic Mode, mobile, and when single-key shortcuts are disabled', async () => {
    mediaQueryMatches = false;
    const { createKeyboardShortcutController } = await import('./keyboard-shortcut.controller');
    const keyboardLoader = vi.fn(() => Promise.resolve(createKeyboardShortcutController));

    TestBed.configureTestingModule({
      providers: [
        { provide: CINEMA_CONTROLLER_LOADER, useValue: vi.fn() },
        { provide: KEYBOARD_CONTROLLER_LOADER, useValue: keyboardLoader },
      ],
    });

    const viewModeService = TestBed.inject(ViewModeService);
    viewModeService.mode.set('standard');
    const service = TestBed.inject(KeyboardNavigationService);
    service.setSingleKeyShortcutsEnabled(false);

    // Ctrl+K works even when single-key shortcuts are disabled and in Classic/mobile mode
    const ctrlPrevent = vi.fn();
    triggerEvent('keydown', {
      key: 'k',
      ctrlKey: true,
      target: document.body,
      preventDefault: ctrlPrevent,
    });
    expect(ctrlPrevent).toHaveBeenCalledTimes(1);
    await flushMicrotasks();
    expect(service.isReelIndexOpen()).toBe(true);

    // Cmd+K closes it
    const metaPrevent = vi.fn();
    triggerEvent('keydown', {
      key: 'k',
      metaKey: true,
      target: document.body,
      preventDefault: metaPrevent,
    });
    expect(metaPrevent).toHaveBeenCalledTimes(1);
    expect(service.isReelIndexOpen()).toBe(false);

    // Single-key K works in Classic Mode when single-key shortcuts are enabled
    service.setSingleKeyShortcutsEnabled(true);
    const singleKPrevent = vi.fn();
    triggerEvent('keydown', {
      key: 'k',
      target: document.body,
      preventDefault: singleKPrevent,
    });
    expect(singleKPrevent).toHaveBeenCalledTimes(1);
    expect(service.isReelIndexOpen()).toBe(true);

    // Plain K inside an input must NOT close/toggle the palette
    const input = document.createElement('input');
    const inputKPrevent = vi.fn();
    triggerEvent('keydown', {
      key: 'k',
      target: input,
      preventDefault: inputKPrevent,
    });
    expect(inputKPrevent).not.toHaveBeenCalled();
    expect(service.isReelIndexOpen()).toBe(true);

    // Switching Cinema/Classic mode does not force-close the palette
    viewModeService.mode.set('cinema');
    TestBed.flushEffects();
    expect(service.isReelIndexOpen()).toBe(true);

    // toggleReelIndex records the opening trigger element
    const triggerBtn = document.createElement('button');
    service.closeReelIndex();
    service.toggleReelIndex(triggerBtn);
    expect(service.isReelIndexOpen()).toBe(true);
    expect(service.reelIndexTriggerElement()).toBe(triggerBtn);
  });
});
