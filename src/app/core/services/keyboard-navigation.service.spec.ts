import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KeyboardNavigationService } from './keyboard-navigation.service';

describe('KeyboardNavigationService', () => {
  let service: KeyboardNavigationService;
  let listeners: Record<string, ((e: Event | unknown) => void)[]>;
  let intersectionCallback: IntersectionObserverCallback | null;
  let mutationCallback: MutationCallback | null;
  let intersectionObserverInstance: {
    observe: ReturnType<typeof vi.fn>;
    unobserve: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  };
  let mutationObserverInstance: {
    observe: ReturnType<typeof vi.fn>;
    disconnect: ReturnType<typeof vi.fn>;
  };

  const triggerEvent = (name: string, event: Event | unknown) => {
    listeners[name]?.forEach((fn) => {
      fn(event);
    });
  };

  beforeEach(() => {
    intersectionCallback = null;
    mutationCallback = null;

    // Mock IntersectionObserver
    class MockIntersectionObserver {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();

      constructor(cb: IntersectionObserverCallback) {
        intersectionCallback = cb;
        intersectionObserverInstance = this;
      }
    }
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);

    // Mock MutationObserver
    class MockMutationObserver {
      observe = vi.fn();
      disconnect = vi.fn();

      constructor(cb: MutationCallback) {
        mutationCallback = cb;
        mutationObserverInstance = this;
      }
    }
    vi.stubGlobal('MutationObserver', MockMutationObserver);

    TestBed.configureTestingModule({});

    listeners = {};
    vi.stubGlobal('window', {
      ...window,
      location: { ...window.location, hash: '' },
      addEventListener: vi.fn((event: string, handler: (e: Event | unknown) => void) => {
        listeners[event] = listeners[event] || [];
        listeners[event].push(handler);
      }),
      removeEventListener: vi.fn(),
      innerHeight: 1000,
    });

    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((cb: FrameRequestCallback) => {
        cb(0);
        return 1;
      })
    );
    vi.stubGlobal('cancelAnimationFrame', vi.fn());

    service = TestBed.inject(KeyboardNavigationService);
  });

  afterEach(() => {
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

  it('should handle scroll event when not navigating with keyboard', () => {
    vi.spyOn(document, 'getElementById').mockReturnValue({
      getBoundingClientRect: () => ({ top: 0, bottom: 1000, height: 1000 }),
    } as unknown as HTMLElement);

    triggerEvent('scroll', new Event('scroll'));

    expect(service.currentSectionIndex()).toBe(0);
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
    const mockSlide = {
      getBoundingClientRect: () => ({ top: 500 }),
    };
    const mockElement = {
      scrollIntoView: vi.fn(),
      closest: vi.fn().mockReturnValue(mockSlide),
    } as unknown as HTMLElement;
    const mockViewport = {
      contains: vi.fn().mockReturnValue(true),
      scrollTo: vi.fn(),
      scrollHeight: 2000,
      clientHeight: 700,
      scrollTop: 100,
      getBoundingClientRect: () => ({ top: 80 }),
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

  it('should remove scroll listener with capture: true on destroy', () => {
    TestBed.resetTestingModule();
    expect(window.removeEventListener).toHaveBeenCalledWith('scroll', expect.any(Function), {
      capture: true,
    });
  });

  it('should compute active section from IntersectionObserverEntry without calling getBoundingClientRect', () => {
    const heroEl = document.createElement('section');
    heroEl.id = 'hero';
    const aboutEl = document.createElement('section');
    aboutEl.id = 'about';
    const heroRectSpy = vi.spyOn(heroEl, 'getBoundingClientRect');
    const aboutRectSpy = vi.spyOn(aboutEl, 'getBoundingClientRect');

    intersectionCallback?.(
      [
        {
          target: heroEl,
          isIntersecting: false,
          boundingClientRect: { top: -900, bottom: -100, height: 800 } as DOMRectReadOnly,
          rootBounds: { top: 0, bottom: 1000, height: 1000 } as DOMRectReadOnly,
        } as unknown as IntersectionObserverEntry,
        {
          target: aboutEl,
          isIntersecting: true,
          boundingClientRect: { top: 100, bottom: 900, height: 800 } as DOMRectReadOnly,
          rootBounds: { top: 0, bottom: 1000, height: 1000 } as DOMRectReadOnly,
        } as unknown as IntersectionObserverEntry,
      ],
      intersectionObserverInstance as unknown as IntersectionObserver
    );

    expect(service.currentSectionIndex()).toBe(1);
    expect(heroRectSpy).not.toHaveBeenCalled();
    expect(aboutRectSpy).not.toHaveBeenCalled();
  });

  it('should unobserve placeholder and observe hydrated section when @defer replaces the DOM node', () => {
    const placeholder = document.createElement('div');
    placeholder.id = 'about';
    const hydratedSection = document.createElement('section');
    hydratedSection.id = 'about';

    let currentAboutNode: HTMLElement = placeholder;
    vi.spyOn(document, 'getElementById').mockImplementation((id) =>
      id === 'about' ? currentAboutNode : null
    );

    mutationCallback?.([], mutationObserverInstance as unknown as MutationObserver);
    expect(intersectionObserverInstance.observe).toHaveBeenCalledWith(placeholder);

    // Replace placeholder with hydrated <section id="about">
    currentAboutNode = hydratedSection;
    mutationCallback?.([], mutationObserverInstance as unknown as MutationObserver);

    expect(intersectionObserverInstance.unobserve).toHaveBeenCalledWith(placeholder);
    expect(intersectionObserverInstance.observe).toHaveBeenCalledWith(hydratedSection);
  });

  it('should mark section as requested on navigateToSection and initial location.hash', () => {
    expect(service.isSectionRequested('projects')).toBe(false);
    service.navigateToSection(5); // 'projects'
    expect(service.isSectionRequested('projects')).toBe(true);

    // Verify initial hash requests target section immediately
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    vi.stubGlobal('window', {
      ...window,
      location: { ...window.location, hash: '#contact' },
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      innerHeight: 1000,
    });
    const hashService = TestBed.inject(KeyboardNavigationService);
    expect(hashService.isSectionRequested('contact')).toBe(true);
    expect(hashService.currentSectionIndex()).toBe(7);
  });
});
