import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KeyboardNavigationService } from './keyboard-navigation.service';

describe('KeyboardNavigationService', () => {
  let service: KeyboardNavigationService;
  let listeners: Record<string, ((e: Event | unknown) => void)[]>;

  const triggerEvent = (name: string, event: Event | unknown) => {
    listeners[name]?.forEach((fn) => {
      fn(event);
    });
  };

  beforeEach(() => {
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

  it('should use accumulated offsetTop relative to cinemaViewport instead of 3D-distorted getBoundingClientRect', () => {
    const mockViewport = {
      contains: vi.fn().mockReturnValue(true),
      scrollTo: vi.fn(),
      scrollHeight: 3000,
      clientHeight: 700,
      scrollTop: 100,
      getBoundingClientRect: () => ({ top: 80 }),
    } as unknown as HTMLElement;
    const mockWrapper = {
      offsetTop: 120,
      offsetParent: mockViewport,
    } as unknown as HTMLElement;
    const mockSlide = {
      offsetTop: 400,
      offsetParent: mockWrapper,
      getBoundingClientRect: () => ({ top: 1200 }),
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

  it('should evaluate active section from cinemaViewport local metrics on scroll in Cinema Mode', () => {
    const mockViewport = {
      contains: vi.fn().mockReturnValue(true),
      scrollHeight: 4000,
      clientHeight: 600,
      scrollTop: 1300,
    } as unknown as HTMLElement;

    const createSlide = (offsetTop: number, offsetHeight: number, distortedTop: number) => {
      const slide = {
        offsetTop,
        offsetHeight,
        offsetParent: mockViewport,
        getBoundingClientRect: () => ({
          top: distortedTop,
          bottom: distortedTop + 200,
          height: 200,
        }),
      };
      return {
        closest: vi.fn().mockReturnValue(slide),
        getBoundingClientRect: slide.getBoundingClientRect,
      } as unknown as HTMLElement;
    };

    const slidesById: Record<string, HTMLElement> = {
      hero: createSlide(0, 600, 0),
      about: createSlide(600, 600, 200),
      experience: createSlide(1200, 700, -900),
    };

    vi.spyOn(document, 'querySelector').mockReturnValue(mockViewport);
    vi.spyOn(document, 'getElementById').mockImplementation((id) => slidesById[id] ?? null);
    vi.stubGlobal(
      'getComputedStyle',
      vi.fn(() => ({ display: 'block' }) as CSSStyleDeclaration)
    );

    triggerEvent('scroll', new Event('scroll'));

    // viewportMiddle = 1300 + 600 / 2 = 1600, which falls inside experience [1200, 1900]
    expect(service.currentSectionIndex()).toBe(2);
  });

  it('should include #the-end only when visible in Cinema Mode and exclude it when hidden', () => {
    const mockTheEnd = {
      offsetTop: 4800,
      offsetHeight: 600,
      offsetParent: null as HTMLElement | null,
      closest: vi.fn(),
      scrollIntoView: vi.fn(),
    } as unknown as HTMLElement;
    (mockTheEnd.closest as ReturnType<typeof vi.fn>).mockReturnValue(mockTheEnd);

    const mockViewport = {
      contains: vi.fn((el: unknown) => el === mockTheEnd),
      scrollTo: vi.fn(),
      scrollHeight: 5400,
      clientHeight: 600,
      scrollTop: 0,
    } as unknown as HTMLElement;
    (mockTheEnd as unknown as { offsetParent: HTMLElement }).offsetParent = mockViewport;

    vi.spyOn(document, 'querySelector').mockReturnValue(mockViewport);
    vi.spyOn(document, 'getElementById').mockImplementation((id) =>
      id === 'the-end' ? mockTheEnd : null
    );

    // Visible in Cinema Mode
    vi.stubGlobal(
      'getComputedStyle',
      vi.fn((el: Element) =>
        el === mockTheEnd
          ? ({ display: 'flex' } as CSSStyleDeclaration)
          : ({ display: 'block' } as CSSStyleDeclaration)
      )
    );

    expect(service.getTotalSections()).toBe(9);
    expect(service.getAllSections().at(-1)).toEqual({ id: 'the-end', label: 'The End' });

    service.currentSectionIndex.set(7);
    service.navigateToNext();
    expect(service.currentSectionIndex()).toBe(8);
    expect(mockViewport.scrollTo).toHaveBeenCalledWith({ top: 4800, behavior: 'smooth' });

    // Hidden in Classic Mode / mobile (display: none)
    vi.stubGlobal(
      'getComputedStyle',
      vi.fn((el: Element) =>
        el === mockTheEnd
          ? ({ display: 'none' } as CSSStyleDeclaration)
          : ({ display: 'contents' } as CSSStyleDeclaration)
      )
    );

    expect(service.getTotalSections()).toBe(8);
    expect(service.getAllSections().some((s) => s.id === 'the-end')).toBe(false);

    service.currentSectionIndex.set(7);
    service.navigateToNext();
    expect(service.currentSectionIndex()).toBe(7);
  });

  it('should navigate to section with instant behavior when requested', () => {
    const mockElement = { scrollIntoView: vi.fn() } as unknown as HTMLElement;
    vi.spyOn(document, 'getElementById').mockReturnValue(mockElement);

    service.navigateToSection(5, 'instant');

    expect(service.currentSectionIndex()).toBe(5);
    expect(mockElement.scrollIntoView).toHaveBeenCalledWith({
      behavior: 'instant',
      block: 'start',
    });
  });

  it('should remove scroll listener with capture: true on destroy', () => {
    TestBed.resetTestingModule();
    expect(window.removeEventListener).toHaveBeenCalledWith('scroll', expect.any(Function), {
      capture: true,
    });
  });
});
