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
  let mockStorage: Record<string, string>;
  let fakeLocalStorage: {
    getItem: ReturnType<typeof vi.fn>;
    setItem: ReturnType<typeof vi.fn>;
    removeItem: ReturnType<typeof vi.fn>;
    clear: ReturnType<typeof vi.fn>;
  };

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

    mockStorage = {};
    fakeLocalStorage = {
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
        matches: query === '(min-width: 1024px)' ? mediaQueryMatches : false,
        media: query,
        addEventListener: vi.fn((_event: string, handler: (e: MediaQueryListEvent) => void) => {
          mediaQueryListeners.push(handler);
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

  it('should return all sections', () => {
    const sections = service.getAllSections();
    expect(sections.length).toBe(8);
    expect(sections[0].id).toBe('hero');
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

    service.currentSectionIndex.set(7);
    service.navigateToNext();
    expect(service.currentSectionIndex()).toBe(7);
  });

  it('should get total sections', () => {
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

  describe('single-character shortcuts opt-out', () => {
    it('should default singleCharShortcutsEnabled to true and persist toggles to localStorage', () => {
      expect(service.singleCharShortcutsEnabled()).toBe(true);

      service.toggleSingleCharShortcuts();
      expect(service.singleCharShortcutsEnabled()).toBe(false);
      expect(fakeLocalStorage.setItem).toHaveBeenCalledWith(
        'portfolio_single_char_shortcuts_enabled',
        'false'
      );
      expect(mockStorage['portfolio_single_char_shortcuts_enabled']).toBe('false');

      service.toggleSingleCharShortcuts();
      expect(service.singleCharShortcutsEnabled()).toBe(true);
      expect(fakeLocalStorage.setItem).toHaveBeenCalledWith(
        'portfolio_single_char_shortcuts_enabled',
        'true'
      );
      expect(mockStorage['portfolio_single_char_shortcuts_enabled']).toBe('true');
    });

    it('should restore disabled state from localStorage on initialization', () => {
      TestBed.resetTestingModule();
      mockStorage['portfolio_single_char_shortcuts_enabled'] = 'false';

      TestBed.configureTestingModule({});
      const restoredService = TestBed.inject(KeyboardNavigationService);

      expect(restoredService.singleCharShortcutsEnabled()).toBe(false);
    });

    it('should handle ?, 1-8, c, t, and p when single-character shortcuts are enabled', () => {
      const mockElement = { scrollIntoView: vi.fn() };
      vi.spyOn(document, 'getElementById').mockReturnValue(mockElement as unknown as HTMLElement);
      const toggleModeSpy = vi.spyOn(viewModeService, 'toggleMode');
      const toggleThemeSpy = vi.spyOn(viewModeService, 'toggleTheme');
      const toggleEffectsSpy = vi.spyOn(viewModeService, 'toggleEffects');

      const numPrevent = vi.fn();
      triggerEvent('keydown', { key: '4', target: document.body, preventDefault: numPrevent });
      expect(numPrevent).toHaveBeenCalled();
      expect(service.currentSectionIndex()).toBe(3);

      const cPrevent = vi.fn();
      triggerEvent('keydown', { key: 'c', target: document.body, preventDefault: cPrevent });
      expect(cPrevent).toHaveBeenCalled();
      expect(toggleModeSpy).toHaveBeenCalledTimes(1);

      const tPrevent = vi.fn();
      triggerEvent('keydown', { key: 't', target: document.body, preventDefault: tPrevent });
      expect(tPrevent).toHaveBeenCalled();
      expect(toggleThemeSpy).toHaveBeenCalledTimes(1);

      const pPrevent = vi.fn();
      triggerEvent('keydown', { key: 'p', target: document.body, preventDefault: pPrevent });
      expect(pPrevent).toHaveBeenCalled();
      expect(toggleEffectsSpy).toHaveBeenCalledTimes(1);

      const qPrevent = vi.fn();
      triggerEvent('keydown', { key: '?', target: document.body, preventDefault: qPrevent });
      expect(qPrevent).toHaveBeenCalled();
      expect(service.isKeyboardPanelOpen()).toBe(true);
    });

    it('should ignore ?, 1-8, c, t, and p without preventDefault when disabled', () => {
      service.setSingleCharShortcutsEnabled(false);
      service.currentSectionIndex.set(0);
      service.isKeyboardPanelOpen.set(false);

      const toggleModeSpy = vi.spyOn(viewModeService, 'toggleMode');
      const toggleThemeSpy = vi.spyOn(viewModeService, 'toggleTheme');
      const toggleEffectsSpy = vi.spyOn(viewModeService, 'toggleEffects');

      const keys = ['?', '1', '2', '3', '4', '5', '6', '7', '8', 'c', 'C', 't', 'T', 'p', 'P'];
      for (const key of keys) {
        const preventDefault = vi.fn();
        triggerEvent('keydown', {
          key,
          target: document.body,
          preventDefault,
        });
        expect(preventDefault).not.toHaveBeenCalled();
      }

      expect(service.currentSectionIndex()).toBe(0);
      expect(service.isKeyboardPanelOpen()).toBe(false);
      expect(toggleModeSpy).not.toHaveBeenCalled();
      expect(toggleThemeSpy).not.toHaveBeenCalled();
      expect(toggleEffectsSpy).not.toHaveBeenCalled();
    });

    it('should keep Tab, ArrowUp, ArrowDown, Home, and End working when single-character shortcuts are disabled', () => {
      service.setSingleCharShortcutsEnabled(false);
      service.currentSectionIndex.set(0);
      const mockElement = { scrollIntoView: vi.fn(), contains: () => false };
      vi.spyOn(document, 'getElementById').mockReturnValue(mockElement as unknown as HTMLElement);

      const downPrevent = vi.fn();
      triggerEvent('keydown', {
        key: 'ArrowDown',
        target: document.body,
        preventDefault: downPrevent,
      });
      expect(downPrevent).toHaveBeenCalled();
      expect(service.currentSectionIndex()).toBe(1);

      const upPrevent = vi.fn();
      triggerEvent('keydown', { key: 'ArrowUp', target: document.body, preventDefault: upPrevent });
      expect(upPrevent).toHaveBeenCalled();
      expect(service.currentSectionIndex()).toBe(0);

      const endPrevent = vi.fn();
      triggerEvent('keydown', { key: 'End', target: document.body, preventDefault: endPrevent });
      expect(endPrevent).toHaveBeenCalled();
      expect(service.currentSectionIndex()).toBe(7);

      const homePrevent = vi.fn();
      triggerEvent('keydown', { key: 'Home', target: document.body, preventDefault: homePrevent });
      expect(homePrevent).toHaveBeenCalled();
      expect(service.currentSectionIndex()).toBe(0);

      vi.useFakeTimers();
      triggerEvent('keydown', { key: 'Tab', target: document.body, preventDefault: vi.fn() });
      expect(service.isNavigatingWithKeyboard()).toBe(true);
      vi.runAllTimers();
      vi.useRealTimers();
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

      expect(fallbackService.singleCharShortcutsEnabled()).toBe(true);
      expect(() => fallbackService.setSingleCharShortcutsEnabled(false)).not.toThrow();
      expect(fallbackService.singleCharShortcutsEnabled()).toBe(false);
      expect(() => fallbackService.toggleSingleCharShortcuts()).not.toThrow();
      expect(fallbackService.singleCharShortcutsEnabled()).toBe(true);
    });
  });
});
