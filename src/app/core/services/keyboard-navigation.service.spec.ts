import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KeyboardNavigationService } from './keyboard-navigation.service';
import { ViewModeService } from './view-mode.service';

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

  it('should jump directly to sections 1-8 on digit keydown events', () => {
    const mockElement = { scrollIntoView: vi.fn() };
    vi.spyOn(document, 'getElementById').mockReturnValue(mockElement as unknown as HTMLElement);

    const preventDefault = vi.fn();
    triggerEvent('keydown', {
      key: '3',
      target: document.body,
      preventDefault,
    });

    expect(preventDefault).toHaveBeenCalled();
    expect(service.currentSectionIndex()).toBe(2);
    expect(document.getElementById).toHaveBeenCalledWith('experience');

    triggerEvent('keydown', {
      key: '6',
      target: document.body,
      preventDefault: vi.fn(),
    });

    expect(service.currentSectionIndex()).toBe(5);
    expect(document.getElementById).toHaveBeenCalledWith('projects');
  });

  it('should navigate to first and last section on Home and End keys', () => {
    service.currentSectionIndex.set(3);
    const mockElement = { scrollIntoView: vi.fn() };
    vi.spyOn(document, 'getElementById').mockReturnValue(mockElement as unknown as HTMLElement);

    const preventHome = vi.fn();
    triggerEvent('keydown', {
      key: 'Home',
      target: document.body,
      preventDefault: preventHome,
    });
    expect(preventHome).toHaveBeenCalled();
    expect(service.currentSectionIndex()).toBe(0);

    const preventEnd = vi.fn();
    triggerEvent('keydown', {
      key: 'End',
      target: document.body,
      preventDefault: preventEnd,
    });
    expect(preventEnd).toHaveBeenCalled();
    expect(service.currentSectionIndex()).toBe(7);
  });

  it('should toggle mode, theme, effects, and shortcuts panel on C, T, P, and ?', () => {
    const viewModeService = TestBed.inject(ViewModeService);
    const modeSpy = vi.spyOn(viewModeService, 'toggleMode');
    const themeSpy = vi.spyOn(viewModeService, 'toggleTheme');
    const effectsSpy = vi.spyOn(viewModeService, 'toggleEffects');

    triggerEvent('keydown', { key: 'c', target: document.body, preventDefault: vi.fn() });
    expect(modeSpy).toHaveBeenCalledTimes(1);

    triggerEvent('keydown', { key: 'T', target: document.body, preventDefault: vi.fn() });
    expect(themeSpy).toHaveBeenCalledTimes(1);

    triggerEvent('keydown', { key: 'p', target: document.body, preventDefault: vi.fn() });
    expect(effectsSpy).toHaveBeenCalledTimes(1);

    expect(service.isKeyboardPanelOpen()).toBe(false);
    triggerEvent('keydown', {
      key: '?',
      shiftKey: true,
      target: document.body,
      preventDefault: vi.fn(),
    });
    expect(service.isKeyboardPanelOpen()).toBe(true);

    triggerEvent('keydown', {
      key: '?',
      shiftKey: true,
      target: document.body,
      preventDefault: vi.fn(),
    });
    expect(service.isKeyboardPanelOpen()).toBe(false);
  });

  it('should ignore shortcuts when focused on SELECT or contentEditable or with modifier keys', () => {
    const viewModeService = TestBed.inject(ViewModeService);
    const modeSpy = vi.spyOn(viewModeService, 'toggleMode');
    const preventDefault = vi.fn();

    const selectTarget = document.createElement('select');
    triggerEvent('keydown', { key: '3', target: selectTarget, preventDefault });
    expect(service.currentSectionIndex()).toBe(0);
    expect(preventDefault).not.toHaveBeenCalled();

    const editableTarget = document.createElement('div');
    editableTarget.setAttribute('contenteditable', 'true');
    triggerEvent('keydown', { key: 'c', target: editableTarget, preventDefault });
    expect(modeSpy).not.toHaveBeenCalled();
    expect(preventDefault).not.toHaveBeenCalled();

    triggerEvent('keydown', {
      key: 'c',
      ctrlKey: true,
      target: document.body,
      preventDefault,
    });
    triggerEvent('keydown', {
      key: '3',
      metaKey: true,
      target: document.body,
      preventDefault,
    });
    triggerEvent('keydown', {
      key: 'p',
      altKey: true,
      target: document.body,
      preventDefault,
    });
    expect(modeSpy).not.toHaveBeenCalled();
    expect(service.currentSectionIndex()).toBe(0);
    expect(preventDefault).not.toHaveBeenCalled();
  });

  it('should use instant scroll behavior when effectsPaused or prefers-reduced-motion is active', () => {
    const viewModeService = TestBed.inject(ViewModeService);
    const mockElement = { scrollIntoView: vi.fn() };
    vi.spyOn(document, 'getElementById').mockReturnValue(mockElement as unknown as HTMLElement);

    viewModeService.effectsPaused.set(true);
    service.navigateToSection(2);
    expect(mockElement.scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' });

    viewModeService.effectsPaused.set(false);
    vi.stubGlobal('window', {
      ...window,
      matchMedia: vi.fn().mockReturnValue({ matches: true }),
    });
    service.navigateToSection(3);
    expect(mockElement.scrollIntoView).toHaveBeenCalledWith({ behavior: 'auto', block: 'start' });
  });
});
