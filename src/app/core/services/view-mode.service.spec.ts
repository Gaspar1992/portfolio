import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { KeyboardNavigationService } from './keyboard-navigation.service';
import { ViewModeService } from './view-mode.service';

describe('ViewModeService', () => {
  let service: ViewModeService;
  let mockStorage: Record<string, string>;

  beforeEach(() => {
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

    vi.stubGlobal('localStorage', fakeLocalStorage);
    if (typeof window !== 'undefined') {
      Object.defineProperty(window, 'localStorage', {
        value: fakeLocalStorage,
        writable: true,
        configurable: true,
      });
    }

    TestBed.configureTestingModule({});
    service = TestBed.inject(ViewModeService);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('should be created with default cinema mode', () => {
    expect(service).toBeTruthy();
    expect(service.mode()).toBe('cinema');
    expect(service.isCinema()).toBe(true);
  });

  it('should toggle mode between cinema and standard', () => {
    service.toggleMode();
    expect(service.mode()).toBe('standard');
    expect(service.isCinema()).toBe(false);

    service.toggleMode();
    expect(service.mode()).toBe('cinema');
    expect(service.isCinema()).toBe(true);
  });

  it('should set mode explicitly and persist to localStorage', () => {
    service.setMode('standard');
    expect(service.mode()).toBe('standard');
    expect(window.localStorage.getItem('portfolio_view_mode')).toBe('standard');

    service.setMode('cinema');
    expect(service.mode()).toBe('cinema');
    expect(window.localStorage.getItem('portfolio_view_mode')).toBe('cinema');
  });

  it('should toggle effectsPaused and persist to localStorage', () => {
    expect(service.effectsPaused()).toBe(false);

    service.toggleEffects();
    expect(service.effectsPaused()).toBe(true);
    expect(window.localStorage.getItem('portfolio_effects_paused')).toBe('true');

    service.toggleEffects();
    expect(service.effectsPaused()).toBe(false);
    expect(window.localStorage.getItem('portfolio_effects_paused')).toBe('false');
  });

  it('should use startViewTransition when available and reduced-motion is not active', () => {
    const startViewTransition = vi.fn((cb: () => void) => cb());
    Object.defineProperty(document, 'startViewTransition', {
      value: startViewTransition,
      writable: true,
      configurable: true,
    });
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false }) as MediaQueryList)
    );

    service.setMode('standard');

    expect(startViewTransition).toHaveBeenCalledTimes(1);
    expect(service.mode()).toBe('standard');

    delete (document as unknown as { startViewTransition?: unknown }).startViewTransition;
  });

  it('should default theme to sepia and toggle to noir with persistence', () => {
    expect(service.theme()).toBe('sepia');
    expect(service.isNoir()).toBe(false);

    service.toggleTheme();
    expect(service.theme()).toBe('noir');
    expect(service.isNoir()).toBe(true);
    expect(window.localStorage.getItem('portfolio_theme')).toBe('noir');

    service.setTheme('sepia');
    expect(service.theme()).toBe('sepia');
    expect(service.isNoir()).toBe(false);
    expect(window.localStorage.getItem('portfolio_theme')).toBe('sepia');
  });

  it('should call ApplicationRef.tick() synchronously inside startViewTransition when toggling theme or mode', () => {
    const appRef = TestBed.inject(ApplicationRef);
    const callOrder: string[] = [];
    vi.spyOn(appRef, 'tick').mockImplementation(() => {
      callOrder.push(`tick:${service.theme()}:${service.mode()}`);
    });

    const startViewTransition = vi.fn((cb: () => void) => {
      callOrder.push('transition:start');
      cb();
      callOrder.push('transition:end');
    });
    Object.defineProperty(document, 'startViewTransition', {
      value: startViewTransition,
      writable: true,
      configurable: true,
    });
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: false }) as MediaQueryList)
    );

    service.setTheme('noir');

    expect(callOrder).toEqual(['transition:start', 'tick:noir:cinema', 'transition:end']);

    delete (document as unknown as { startViewTransition?: unknown }).startViewTransition;
  });

  it('should preserve active section with instant scroll and respect prefers-reduced-motion', () => {
    const appRef = TestBed.inject(ApplicationRef);
    const keyboardNav = TestBed.inject(KeyboardNavigationService);
    const tickSpy = vi.spyOn(appRef, 'tick');
    const navSpy = vi.spyOn(keyboardNav, 'navigateToSection');
    vi.spyOn(keyboardNav, 'getCurrentSection').mockReturnValue({
      id: 'projects',
      label: 'Projects',
    });

    const startViewTransition = vi.fn((cb: () => void) => cb());
    Object.defineProperty(document, 'startViewTransition', {
      value: startViewTransition,
      writable: true,
      configurable: true,
    });
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true }) as MediaQueryList)
    );

    service.setMode('standard');

    expect(startViewTransition).not.toHaveBeenCalled();
    expect(service.mode()).toBe('standard');
    expect(tickSpy).toHaveBeenCalledTimes(1);
    expect(navSpy).toHaveBeenCalledWith(5, 'instant');

    delete (document as unknown as { startViewTransition?: unknown }).startViewTransition;
  });

  it('should map #the-end to #contact when switching from Cinema Mode to Classic Mode', () => {
    const appRef = TestBed.inject(ApplicationRef);
    const keyboardNav = TestBed.inject(KeyboardNavigationService);
    const callOrder: string[] = [];

    vi.spyOn(keyboardNav, 'getCurrentSection').mockReturnValue({
      id: 'the-end',
      label: 'The End',
    });
    vi.spyOn(appRef, 'tick').mockImplementation(() => {
      callOrder.push(`tick:${service.mode()}`);
    });
    const navSpy = vi
      .spyOn(keyboardNav, 'navigateToSection')
      .mockImplementation((index, behavior) => {
        callOrder.push(`nav:${index}:${behavior}`);
      });

    service.setMode('standard');

    expect(navSpy).toHaveBeenCalledWith(7, 'instant');
    expect(callOrder).toEqual(['tick:standard', 'nav:7:instant']);
  });
});
