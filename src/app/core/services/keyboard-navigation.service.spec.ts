import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KeyboardNavigationService } from './keyboard-navigation.service';
import { ViewModeService } from './view-mode.service';

describe('KeyboardNavigationService', () => {
  let service: KeyboardNavigationService;
  let viewModeService: ViewModeService;
  let listeners: Record<string, ((e: Event | unknown) => void)[]>;
  let mockInnerWidth: number;

  const triggerEvent = (name: string, event: Event | unknown) => {
    listeners[name]?.forEach((fn) => {
      fn(event);
    });
  };

  beforeEach(() => {
    mockInnerWidth = 1280;

    // Mock IntersectionObserver
    class MockIntersectionObserver {
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }
    vi.stubGlobal('IntersectionObserver', MockIntersectionObserver);

    // Mock MutationObserver
    class MockMutationObserver {
      observe = vi.fn();
      disconnect = vi.fn();
    }
    vi.stubGlobal('MutationObserver', MockMutationObserver);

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
        matches: query.includes('min-width: 1024px') ? mockInnerWidth >= 1024 : false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
      innerHeight: 1000,
      innerWidth: mockInnerWidth,
    });

    viewModeService = TestBed.inject(ViewModeService);
    viewModeService.mode.set('cinema');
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

  it('should handle scroll event when not navigating with keyboard', () => {
    vi.stubGlobal(
      'requestAnimationFrame',
      vi.fn((cb: FrameRequestCallback) => {
        cb(0);
        return 1;
      })
    );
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
      inert: true,
      removeAttribute: vi.fn(),
      getBoundingClientRect: () => ({ top: 500 }),
    };
    const mockElement = {
      scrollIntoView: vi.fn(),
      closest: vi.fn().mockReturnValue(mockSlide),
      hasAttribute: vi.fn().mockReturnValue(false),
      setAttribute: vi.fn(),
      focus: vi.fn(),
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

    expect(mockSlide.inert).toBe(false);
    expect(mockSlide.removeAttribute).toHaveBeenCalledWith('inert');
    expect(mockViewport.scrollTo).toHaveBeenCalledWith({ top: 520, behavior: 'smooth' });
    expect(mockElement.scrollIntoView).not.toHaveBeenCalled();
    expect(mockElement.setAttribute).toHaveBeenCalledWith('tabindex', '-1');
    expect(mockElement.focus).toHaveBeenCalledWith({ preventScroll: true });
  });

  it('should remove scroll listener with capture: true on destroy', () => {
    TestBed.resetTestingModule();
    expect(window.removeEventListener).toHaveBeenCalledWith('scroll', expect.any(Function), {
      capture: true,
    });
  });
});
