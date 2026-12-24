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

    listeners = {};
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

  it('should sync window.location.hash via history.replaceState on navigateToSection', () => {
    const replaceState = vi.fn();
    const mockElement = { scrollIntoView: vi.fn() };
    vi.spyOn(document, 'getElementById').mockReturnValue(mockElement as unknown as HTMLElement);
    vi.stubGlobal('window', {
      ...window,
      location: { ...window.location, pathname: '/portfolio/', search: '', hash: '#hero' },
      history: { state: { page: 1 }, replaceState },
    });

    service.navigateToSection(3); // 'skills'

    expect(replaceState).toHaveBeenCalledTimes(1);
    expect(replaceState).toHaveBeenCalledWith({ page: 1 }, '', '/portfolio/#skills');
  });

  it('should skip history.replaceState when hash already matches target section', () => {
    const replaceState = vi.fn();
    const mockElement = { scrollIntoView: vi.fn() };
    vi.spyOn(document, 'getElementById').mockReturnValue(mockElement as unknown as HTMLElement);
    vi.stubGlobal('window', {
      ...window,
      location: { ...window.location, pathname: '/', search: '', hash: '#skills' },
      history: { state: null, replaceState },
    });

    service.navigateToSection(3);

    expect(replaceState).not.toHaveBeenCalled();
  });

  it('should sync window.location.hash via history.replaceState on IntersectionObserver scroll update', () => {
    const replaceState = vi.fn();
    vi.stubGlobal('window', {
      ...window,
      location: { ...window.location, pathname: '/', search: '?ref=recruiter', hash: '' },
      history: { state: null, replaceState },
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

    expect(service.currentSectionIndex()).toBe(3);
    expect(replaceState).toHaveBeenCalledWith(null, '', '/?ref=recruiter#skills');
  });

  it('should navigate by section id using navigateToSectionById', () => {
    const mockElement = { scrollIntoView: vi.fn() };
    vi.spyOn(document, 'getElementById').mockReturnValue(mockElement as unknown as HTMLElement);

    expect(service.navigateToSectionById('projects')).toBe(true);
    expect(service.currentSectionIndex()).toBe(5);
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

  describe('cinema finale slide (#the-end)', () => {
    const createCinemaSlides = () => {
      const viewport = document.createElement('div');
      viewport.className = 'cinema-screen-viewport';

      const heroSlide = document.createElement('section');
      heroSlide.id = 'hero';
      heroSlide.className = 'cinema-slide';
      heroSlide.scrollIntoView = vi.fn();

      const contactSlide = document.createElement('section');
      contactSlide.id = 'contact';
      contactSlide.className = 'cinema-slide';
      contactSlide.scrollIntoView = vi.fn();

      const theEndSlide = document.createElement('section');
      theEndSlide.id = 'the-end';
      theEndSlide.className = 'cinema-slide cinema-the-end-slide';
      theEndSlide.scrollIntoView = vi.fn();

      const rewindBtn = document.createElement('button');
      rewindBtn.className = 'btn-rewind';
      theEndSlide.appendChild(rewindBtn);

      viewport.append(heroSlide, contactSlide, theEndSlide);
      document.body.appendChild(viewport);

      return { viewport, heroSlide, contactSlide, theEndSlide, rewindBtn };
    };

    it('should observe #the-end and toggle inert state on intersection scoring in desktop Cinema Mode', () => {
      const { heroSlide, contactSlide, theEndSlide } = createCinemaSlides();

      viewModeService.mode.set('cinema');
      flushRenderAndEffects();

      const observer = observerInstances[0];
      expect(observer.observed).toContain(theEndSlide);
      expect(heroSlide.hasAttribute('inert')).toBe(false);
      expect(contactSlide.hasAttribute('inert')).toBe(true);
      expect(theEndSlide.hasAttribute('inert')).toBe(true);

      // Scroll to #the-end
      observer.callback(
        [
          createEntry(heroSlide, { isIntersecting: false, intersectionRatio: 0, time: 100 }),
          createEntry(theEndSlide, {
            top: 0,
            height: 900,
            intersectionRatio: 1,
            rootTop: 0,
            rootHeight: 900,
            time: 100,
          }),
        ],
        observer as unknown as IntersectionObserver
      );

      expect(service.isFinaleSlideActive()).toBe(true);
      expect(service.currentSectionIndex()).toBe(7);
      expect(theEndSlide.inert).toBe(false);
      expect(theEndSlide.hasAttribute('inert')).toBe(false);
      expect(contactSlide.hasAttribute('inert')).toBe(true);
      expect(heroSlide.hasAttribute('inert')).toBe(true);

      // Scroll back up to #contact
      observer.callback(
        [
          createEntry(theEndSlide, { isIntersecting: false, intersectionRatio: 0, time: 200 }),
          createEntry(contactSlide, {
            top: 0,
            height: 900,
            intersectionRatio: 1,
            rootTop: 0,
            rootHeight: 900,
            time: 200,
          }),
        ],
        observer as unknown as IntersectionObserver
      );

      expect(service.isFinaleSlideActive()).toBe(false);
      expect(service.currentSectionIndex()).toBe(7);
      expect(contactSlide.hasAttribute('inert')).toBe(false);
      expect(theEndSlide.hasAttribute('inert')).toBe(true);
    });

    it('should navigate between contact and #the-end with ArrowDown and ArrowUp in desktop Cinema Mode', () => {
      const { contactSlide, theEndSlide } = createCinemaSlides();

      viewModeService.mode.set('cinema');
      flushRenderAndEffects();

      service.navigateToSection(7);
      expect(service.isFinaleSlideActive()).toBe(false);
      expect(contactSlide.hasAttribute('inert')).toBe(false);
      expect(theEndSlide.hasAttribute('inert')).toBe(true);

      // ArrowDown from contact advances to #the-end
      triggerEvent('keydown', {
        key: 'ArrowDown',
        target: document.body,
        preventDefault: vi.fn(),
      });

      expect(service.isFinaleSlideActive()).toBe(true);
      expect(service.currentSectionIndex()).toBe(7);
      expect(theEndSlide.hasAttribute('inert')).toBe(false);
      expect(contactSlide.hasAttribute('inert')).toBe(true);

      // ArrowDown again stays on #the-end
      triggerEvent('keydown', {
        key: 'ArrowDown',
        target: document.body,
        preventDefault: vi.fn(),
      });

      expect(service.isFinaleSlideActive()).toBe(true);
      expect(service.currentSectionIndex()).toBe(7);

      // ArrowUp returns to contact and re-inerts #the-end
      triggerEvent('keydown', {
        key: 'ArrowUp',
        target: document.body,
        preventDefault: vi.fn(),
      });

      expect(service.isFinaleSlideActive()).toBe(false);
      expect(service.currentSectionIndex()).toBe(7);
      expect(contactSlide.hasAttribute('inert')).toBe(false);
      expect(theEndSlide.hasAttribute('inert')).toBe(true);
    });

    it('should keep ArrowDown on contact when desktop Cinema Mode is inactive', () => {
      createCinemaSlides();

      // Standard Mode
      viewModeService.mode.set('standard');
      flushRenderAndEffects();
      service.currentSectionIndex.set(7);
      service.navigateToNext();
      expect(service.isFinaleSlideActive()).toBe(false);
      expect(service.currentSectionIndex()).toBe(7);

      // Narrow viewport (< 1024px) in Cinema Mode
      triggerMediaQueryChange(false);
      viewModeService.mode.set('cinema');
      TestBed.flushEffects();
      service.currentSectionIndex.set(7);
      service.navigateToNext();
      expect(service.isFinaleSlideActive()).toBe(false);
      expect(service.currentSectionIndex()).toBe(7);
    });

    it('should immediately re-inert #the-end on rewind, Home, or number key navigation', () => {
      const { heroSlide, theEndSlide } = createCinemaSlides();

      viewModeService.mode.set('cinema');
      flushRenderAndEffects();

      // Enter #the-end then rewind via navigateToSection(0)
      service.navigateToSection(7);
      service.navigateToNext();
      expect(service.isFinaleSlideActive()).toBe(true);
      expect(theEndSlide.hasAttribute('inert')).toBe(false);

      service.navigateToSection(0);
      expect(service.isFinaleSlideActive()).toBe(false);
      expect(service.currentSectionIndex()).toBe(0);
      expect(heroSlide.hasAttribute('inert')).toBe(false);
      expect(theEndSlide.hasAttribute('inert')).toBe(true);

      // Enter #the-end then press Home
      service.navigateToSection(7);
      service.navigateToNext();
      expect(service.isFinaleSlideActive()).toBe(true);

      triggerEvent('keydown', {
        key: 'Home',
        target: document.body,
        preventDefault: vi.fn(),
      });
      expect(service.isFinaleSlideActive()).toBe(false);
      expect(service.currentSectionIndex()).toBe(0);
      expect(theEndSlide.hasAttribute('inert')).toBe(true);

      // Enter #the-end then press '1'
      service.navigateToSection(7);
      service.navigateToNext();
      expect(service.isFinaleSlideActive()).toBe(true);

      triggerEvent('keydown', {
        key: '1',
        target: document.body,
        preventDefault: vi.fn(),
      });
      expect(service.isFinaleSlideActive()).toBe(false);
      expect(service.currentSectionIndex()).toBe(0);
      expect(theEndSlide.hasAttribute('inert')).toBe(true);
    });

    it('should reset isFinaleSlideActive and remove inert on mode switch or narrow resize', () => {
      const { heroSlide, contactSlide, theEndSlide } = createCinemaSlides();

      viewModeService.mode.set('cinema');
      flushRenderAndEffects();

      service.navigateToSection(7);
      service.navigateToNext();
      expect(service.isFinaleSlideActive()).toBe(true);
      expect(heroSlide.hasAttribute('inert')).toBe(true);

      // Switch to Standard Mode
      viewModeService.mode.set('standard');
      TestBed.flushEffects();

      expect(service.isFinaleSlideActive()).toBe(false);
      expect(heroSlide.hasAttribute('inert')).toBe(false);
      expect(contactSlide.hasAttribute('inert')).toBe(false);
      expect(theEndSlide.hasAttribute('inert')).toBe(false);

      // Return to desktop Cinema Mode, activate #the-end, then resize below 1024px
      viewModeService.mode.set('cinema');
      TestBed.flushEffects();
      service.navigateToSection(7);
      service.navigateToNext();
      expect(service.isFinaleSlideActive()).toBe(true);

      triggerMediaQueryChange(false);
      TestBed.flushEffects();

      expect(service.isFinaleSlideActive()).toBe(false);
      expect(heroSlide.hasAttribute('inert')).toBe(false);
      expect(contactSlide.hasAttribute('inert')).toBe(false);
      expect(theEndSlide.hasAttribute('inert')).toBe(false);
    });

    it('should handle #the-end hashchange and focus tracking inside #the-end', () => {
      const { theEndSlide, rewindBtn } = createCinemaSlides();

      viewModeService.mode.set('cinema');
      flushRenderAndEffects();

      vi.stubGlobal('window', {
        ...window,
        location: { ...window.location, hash: '#the-end' },
      });

      triggerEvent('hashchange', new Event('hashchange'));

      expect(service.isFinaleSlideActive()).toBe(true);
      expect(service.currentSectionIndex()).toBe(7);
      expect(theEndSlide.hasAttribute('inert')).toBe(false);

      // Reset to hero then simulate focus landing inside #the-end
      service.navigateToSection(0);
      expect(service.isFinaleSlideActive()).toBe(false);
      expect(theEndSlide.hasAttribute('inert')).toBe(true);

      vi.spyOn(document, 'activeElement', 'get').mockReturnValue(rewindBtn);
      service.updateCurrentSectionFromFocus();

      expect(service.isFinaleSlideActive()).toBe(true);
      expect(service.currentSectionIndex()).toBe(7);
      expect(theEndSlide.hasAttribute('inert')).toBe(false);
    });
  });
});
