import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
    for (const link of document.querySelectorAll('link[data-cinema-stage-styles="true"]')) {
      link.remove();
    }
    vi.unstubAllGlobals();
  });

  it('should be created with default cinema mode', () => {
    expect(service).toBeTruthy();
    expect(service.mode()).toBe('cinema');
    expect(service.isCinema()).toBe(true);
  });

  it('should inject cinema-stage.css once on desktop viewports when in cinema mode', () => {
    TestBed.resetTestingModule();
    const changeListeners: ((event: MediaQueryListEvent) => void)[] = [];
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: query === '(min-width: 1024px)',
        media: query,
        addEventListener: vi.fn((_type: string, cb: (event: MediaQueryListEvent) => void) => {
          changeListeners.push(cb);
        }),
        removeEventListener: vi.fn(),
      }))
    );

    TestBed.configureTestingModule({});
    const desktopService = TestBed.inject(ViewModeService);

    const links = document.querySelectorAll<HTMLLinkElement>(
      'link[data-cinema-stage-styles="true"]'
    );
    expect(links.length).toBe(1);
    expect(links[0].getAttribute('rel')).toBe('stylesheet');
    expect(links[0].getAttribute('href')).toBe('cinema-stage.css');
    expect(links[0].getAttribute('media')).toBe('(min-width: 1024px)');

    // Switching to standard and back to cinema must not duplicate the link tag
    desktopService.setMode('standard');
    desktopService.setMode('cinema');
    expect(document.querySelectorAll('link[data-cinema-stage-styles="true"]').length).toBe(1);
  });

  it('should defer cinema-stage.css until viewport crosses 1024px or mode switches to cinema', () => {
    TestBed.resetTestingModule();
    window.localStorage.setItem('portfolio_view_mode', 'standard');
    const mediaChangeHandlers: ((event: MediaQueryListEvent) => void)[] = [];

    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn((_type: string, cb: (event: MediaQueryListEvent) => void) => {
          mediaChangeHandlers.push(cb);
        }),
        removeEventListener: vi.fn(),
      }))
    );

    TestBed.configureTestingModule({});
    const mobileService = TestBed.inject(ViewModeService);

    expect(document.querySelectorAll('link[data-cinema-stage-styles="true"]').length).toBe(0);

    // Resize to desktop while still in standard mode -> still not injected
    for (const handler of mediaChangeHandlers) {
      handler({ matches: true } as MediaQueryListEvent);
    }
    expect(document.querySelectorAll('link[data-cinema-stage-styles="true"]').length).toBe(0);

    // Switch to cinema mode on desktop -> injected once
    mobileService.setMode('cinema');
    expect(document.querySelectorAll('link[data-cinema-stage-styles="true"]').length).toBe(1);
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
});
