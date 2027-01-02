import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ViewModeService } from './view-mode.service';

interface MockMediaQueryList {
  matches: boolean;
  media: string;
  addEventListener: ReturnType<typeof vi.fn>;
  removeEventListener: ReturnType<typeof vi.fn>;
  triggerChange: (matches: boolean) => void;
}

function createMockMediaQuery(initialMatches: boolean): MockMediaQueryList {
  const listeners = new Set<(event: MediaQueryListEvent) => void>();
  const mql: MockMediaQueryList = {
    matches: initialMatches,
    media: '(min-width: 1024px)',
    addEventListener: vi.fn((event: string, cb: (e: MediaQueryListEvent) => void) => {
      if (event === 'change') {
        listeners.add(cb);
      }
    }),
    removeEventListener: vi.fn((event: string, cb: (e: MediaQueryListEvent) => void) => {
      if (event === 'change') {
        listeners.delete(cb);
      }
    }),
    triggerChange(matches: boolean) {
      mql.matches = matches;
      const event = { matches, media: mql.media } as MediaQueryListEvent;
      for (const listener of listeners) {
        listener(event);
      }
    },
  };
  return mql;
}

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

    for (const el of document.querySelectorAll(
      'link[data-cinema-stage], meta[data-cinema-stage]'
    )) {
      el.remove();
    }

    TestBed.configureTestingModule({});
    service = TestBed.inject(ViewModeService);
  });

  afterEach(() => {
    for (const el of document.querySelectorAll(
      'link[data-cinema-stage], meta[data-cinema-stage], base'
    )) {
      el.remove();
    }
    document.documentElement.removeAttribute('data-theme');
    delete (document as unknown as { startViewTransition?: unknown }).startViewTransition;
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

  it('should preserve effectsPaused across mode switches and restore it from localStorage', () => {
    service.toggleEffects();
    expect(service.effectsPaused()).toBe(true);

    service.setMode('standard');
    expect(service.effectsPaused()).toBe(true);
    service.setMode('cinema');
    expect(service.effectsPaused()).toBe(true);

    // Re-instantiate service to simulate page reload with persisted localStorage
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const reloadedService = TestBed.inject(ViewModeService);
    expect(reloadedService.effectsPaused()).toBe(true);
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
  });

  it('should skip startViewTransition when effectsPaused is true or prefers-reduced-motion is active', () => {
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

    // Pause effects -> theme switch updates immediately without startViewTransition
    service.toggleEffects();
    expect(service.effectsPaused()).toBe(true);
    service.setTheme('noir');
    expect(startViewTransition).not.toHaveBeenCalled();
    expect(service.theme()).toBe('noir');

    // Resume effects -> theme switch uses startViewTransition
    service.toggleEffects();
    expect(service.effectsPaused()).toBe(false);
    service.setTheme('sepia');
    expect(startViewTransition).toHaveBeenCalledTimes(1);
    expect(service.theme()).toBe('sepia');

    // Reduced motion active -> theme switch skips startViewTransition
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => ({ matches: true }) as MediaQueryList)
    );
    service.setTheme('noir');
    expect(startViewTransition).toHaveBeenCalledTimes(1);
    expect(service.theme()).toBe('noir');
  });

  it('should default theme to sepia and toggle to noir with persistence', () => {
    expect(service.theme()).toBe('sepia');
    expect(service.isNoir()).toBe(false);
    expect(document.documentElement.getAttribute('data-theme')).toBe('sepia');

    service.toggleTheme();
    expect(service.theme()).toBe('noir');
    expect(service.isNoir()).toBe(true);
    expect(window.localStorage.getItem('portfolio_theme')).toBe('noir');
    expect(document.documentElement.getAttribute('data-theme')).toBe('noir');

    service.setTheme('sepia');
    expect(service.theme()).toBe('sepia');
    expect(service.isNoir()).toBe(false);
    expect(window.localStorage.getItem('portfolio_theme')).toBe('sepia');
    expect(document.documentElement.getAttribute('data-theme')).toBe('sepia');
  });

  it('should initialize documentElement data-theme to noir when persisted in localStorage', () => {
    mockStorage['portfolio_theme'] = 'noir';

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const reloadedService = TestBed.inject(ViewModeService);

    expect(reloadedService.theme()).toBe('noir');
    expect(reloadedService.isNoir()).toBe(true);
    expect(document.documentElement.getAttribute('data-theme')).toBe('noir');
  });

  it('should report isDesktop false and skip stylesheet injection on mobile viewports', async () => {
    const mobileQuery = createMockMediaQuery(false);
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => mobileQuery as unknown as MediaQueryList)
    );

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const mobileService = TestBed.inject(ViewModeService);

    expect(mobileService.isDesktop()).toBe(false);
    expect(mobileService.isDesktopCinema()).toBe(false);

    await mobileService.initializeCinemaStyles();

    expect(document.querySelectorAll('link[data-cinema-stage]').length).toBe(0);
  });

  it('should inject cinema-stage.css idempotently on desktop Cinema startup and resolve against baseURI', async () => {
    const base = document.createElement('base');
    base.href = 'https://example.com/portfolio/';
    document.head.appendChild(base);

    const desktopQuery = createMockMediaQuery(true);
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => desktopQuery as unknown as MediaQueryList)
    );

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const desktopService = TestBed.inject(ViewModeService);

    expect(desktopService.isDesktop()).toBe(true);
    expect(desktopService.isDesktopCinema()).toBe(true);

    const firstLoad = desktopService.initializeCinemaStyles();
    const secondLoad = desktopService.ensureCinemaStylesLoaded();

    const links = document.querySelectorAll<HTMLLinkElement>('link[data-cinema-stage]');
    expect(links.length).toBe(1);
    expect(links[0].rel).toBe('stylesheet');
    expect(links[0].media).toBe('screen and (min-width: 1024px)');
    expect(links[0].href).toBe('https://example.com/portfolio/cinema-stage.css');

    links[0].dispatchEvent(new Event('load'));
    await Promise.all([firstLoad, secondLoad]);

    // Subsequent calls remain idempotent
    await desktopService.ensureCinemaStylesLoaded();
    expect(document.querySelectorAll('link[data-cinema-stage]').length).toBe(1);
  });

  it('should react to viewport resize across 1024px and clean up matchMedia listener on destroy', () => {
    const mediaQuery = createMockMediaQuery(false);
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => mediaQuery as unknown as MediaQueryList)
    );

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const responsiveService = TestBed.inject(ViewModeService);

    expect(responsiveService.isDesktop()).toBe(false);
    expect(responsiveService.isDesktopCinema()).toBe(false);
    expect(document.querySelectorAll('link[data-cinema-stage]').length).toBe(0);

    mediaQuery.triggerChange(true);
    expect(responsiveService.isDesktop()).toBe(true);
    expect(responsiveService.isDesktopCinema()).toBe(true);
    expect(document.querySelectorAll('link[data-cinema-stage]').length).toBe(1);

    mediaQuery.triggerChange(false);
    expect(responsiveService.isDesktop()).toBe(false);
    expect(responsiveService.isDesktopCinema()).toBe(false);

    TestBed.resetTestingModule();
    expect(mediaQuery.removeEventListener).toHaveBeenCalledWith('change', expect.any(Function));
  });

  it('should await cinema-stage.css load before running startViewTransition when switching standard -> cinema on desktop', async () => {
    mockStorage['portfolio_view_mode'] = 'standard';
    const desktopQuery = createMockMediaQuery(true);
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => {
        if (query === '(min-width: 1024px)') {
          return desktopQuery as unknown as MediaQueryList;
        }
        return { matches: false } as MediaQueryList;
      })
    );

    const startViewTransition = vi.fn((cb: () => void) => cb());
    Object.defineProperty(document, 'startViewTransition', {
      value: startViewTransition,
      writable: true,
      configurable: true,
    });

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const desktopService = TestBed.inject(ViewModeService);

    expect(desktopService.mode()).toBe('standard');
    expect(desktopService.isDesktopCinema()).toBe(false);
    expect(document.querySelectorAll('link[data-cinema-stage]').length).toBe(0);

    desktopService.setMode('cinema');

    // Stylesheet injected, but mode switch waits for load before View Transition
    const link = document.querySelector<HTMLLinkElement>('link[data-cinema-stage]');
    expect(link).toBeTruthy();
    expect(startViewTransition).not.toHaveBeenCalled();
    expect(desktopService.mode()).toBe('standard');

    link?.dispatchEvent(new Event('load'));
    await Promise.resolve();

    expect(startViewTransition).toHaveBeenCalledTimes(1);
    expect(desktopService.mode()).toBe('cinema');
    expect(desktopService.isDesktopCinema()).toBe(true);
  });

  it('should fall back to standard mode on stylesheet load error without overwriting localStorage', async () => {
    mockStorage['portfolio_view_mode'] = 'standard';
    const desktopQuery = createMockMediaQuery(true);
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => desktopQuery as unknown as MediaQueryList)
    );

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const desktopService = TestBed.inject(ViewModeService);

    desktopService.setMode('cinema');
    const link = document.querySelector<HTMLLinkElement>('link[data-cinema-stage]');
    expect(link).toBeTruthy();

    link?.dispatchEvent(new Event('error'));
    await Promise.resolve();

    expect(desktopService.mode()).toBe('standard');
    expect(desktopService.isDesktopCinema()).toBe(false);
    expect(desktopService.cinemaStylesLoaded()).toBe(false);
    expect(window.localStorage.getItem('portfolio_view_mode')).toBe('standard');
    expect(document.querySelectorAll('link[data-cinema-stage]').length).toBe(0);
  });

  it('should fall back to standard mode on startup stylesheet error while preserving cinema preference in localStorage', async () => {
    mockStorage['portfolio_view_mode'] = 'cinema';
    const desktopQuery = createMockMediaQuery(true);
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => desktopQuery as unknown as MediaQueryList)
    );

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const desktopService = TestBed.inject(ViewModeService);

    expect(desktopService.mode()).toBe('cinema');
    expect(desktopService.cinemaStylesLoaded()).toBe(false);

    const loadPromise = desktopService.ensureCinemaStylesLoaded();
    const link = document.querySelector<HTMLLinkElement>('link[data-cinema-stage]');
    expect(link).toBeTruthy();

    link?.dispatchEvent(new Event('error'));
    const loaded = await loadPromise;

    expect(loaded).toBe(false);
    expect(desktopService.mode()).toBe('standard');
    expect(desktopService.isDesktopCinema()).toBe(false);
    expect(desktopService.cinemaStylesLoaded()).toBe(false);
    expect(window.localStorage.getItem('portfolio_view_mode')).toBe('cinema');
  });

  it('should resolve ensureCinemaStylesLoaded true and set cinemaStylesLoaded signal on load', async () => {
    const desktopQuery = createMockMediaQuery(true);
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => desktopQuery as unknown as MediaQueryList)
    );

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const desktopService = TestBed.inject(ViewModeService);

    const loadPromise = desktopService.ensureCinemaStylesLoaded();
    const link = document.querySelector<HTMLLinkElement>('link[data-cinema-stage]');
    link?.dispatchEvent(new Event('load'));

    const loaded = await loadPromise;
    expect(loaded).toBe(true);
    expect(desktopService.cinemaStylesLoaded()).toBe(true);
  });

  it('should invoke registered afterModeRender callbacks after rendering mode switches', () => {
    const afterRenderSpy = vi.fn();
    const unregister = service.registerAfterModeRender(afterRenderSpy);

    service.setMode('standard');
    expect(afterRenderSpy).toHaveBeenCalledTimes(1);
    expect(afterRenderSpy).toHaveBeenCalledWith('standard');

    unregister();
    service.setMode('cinema');
    expect(afterRenderSpy).toHaveBeenCalledTimes(1);
  });

  it('should resolve immediately without duplicating when pre-existing link[data-cinema-stage] already has a loaded sheet', async () => {
    const preExisting = document.createElement('link');
    preExisting.rel = 'stylesheet';
    preExisting.setAttribute('href', 'cinema-stage-a1b2c3d4.css');
    preExisting.media = '(min-width: 1024px)';
    preExisting.setAttribute('data-cinema-stage', '');
    Object.defineProperty(preExisting, 'sheet', {
      value: {} as CSSStyleSheet,
      configurable: true,
    });
    document.head.appendChild(preExisting);

    const desktopQuery = createMockMediaQuery(true);
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => desktopQuery as unknown as MediaQueryList)
    );

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const desktopService = TestBed.inject(ViewModeService);

    const loaded = await desktopService.ensureCinemaStylesLoaded();

    expect(loaded).toBe(true);
    expect(desktopService.cinemaStylesLoaded()).toBe(true);
    expect(document.querySelectorAll('link[data-cinema-stage]').length).toBe(1);
  });

  it('should reuse pre-existing in-flight link[data-cinema-stage] and preserve its hashed href on retry after error', async () => {
    const base = document.createElement('base');
    base.href = 'https://example.com/portfolio/';
    document.head.appendChild(base);

    const preExisting = document.createElement('link');
    preExisting.rel = 'stylesheet';
    preExisting.setAttribute('href', 'cinema-stage-9f8e7d6c.css');
    preExisting.media = '(min-width: 1024px)';
    preExisting.setAttribute('data-cinema-stage', '');
    document.head.appendChild(preExisting);

    mockStorage['portfolio_view_mode'] = 'cinema';
    const desktopQuery = createMockMediaQuery(true);
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => desktopQuery as unknown as MediaQueryList)
    );

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const desktopService = TestBed.inject(ViewModeService);

    const firstAttempt = desktopService.ensureCinemaStylesLoaded();
    expect(document.querySelectorAll('link[data-cinema-stage]').length).toBe(1);

    // Simulate network failure on the declarative link -> falls back to standard without overwriting localStorage
    preExisting.dispatchEvent(new Event('error'));
    expect(await firstAttempt).toBe(false);
    expect(desktopService.mode()).toBe('standard');
    expect(desktopService.cinemaStylesLoaded()).toBe(false);
    expect(window.localStorage.getItem('portfolio_view_mode')).toBe('cinema');
    expect(document.querySelectorAll('link[data-cinema-stage]').length).toBe(0);

    // Retry should create a new link using the discovered hashed href rather than hardcoded cinema-stage.css
    const retryAttempt = desktopService.ensureCinemaStylesLoaded();
    const retryLink = document.querySelector<HTMLLinkElement>('link[data-cinema-stage]');
    expect(retryLink).toBeTruthy();
    expect(retryLink?.href).toBe('https://example.com/portfolio/cinema-stage-9f8e7d6c.css');

    retryLink?.dispatchEvent(new Event('load'));
    expect(await retryAttempt).toBe(true);
    expect(desktopService.cinemaStylesLoaded()).toBe(true);
  });

  it('should fall back to standard mode when pre-existing link[data-cinema-stage] failed before bootstrap', async () => {
    const preExisting = document.createElement('link');
    preExisting.rel = 'stylesheet';
    preExisting.setAttribute('href', 'cinema-stage-deadbeef.css');
    preExisting.media = '(min-width: 1024px)';
    preExisting.setAttribute('data-cinema-stage', '');
    // Simulate Chromium exposing an opaque CSSStyleSheet whose cssRules getter throws SecurityError
    Object.defineProperty(preExisting, 'sheet', {
      value: {
        get cssRules() {
          throw new DOMException('Cannot access rules', 'SecurityError');
        },
      } as unknown as CSSStyleSheet,
      configurable: true,
    });
    document.head.appendChild(preExisting);

    mockStorage['portfolio_view_mode'] = 'cinema';
    const desktopQuery = createMockMediaQuery(true);
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => desktopQuery as unknown as MediaQueryList)
    );

    const perfSpy = vi
      .spyOn(performance, 'getEntriesByType')
      .mockReturnValue([{ loadEventStart: 120 } as unknown as PerformanceEntry]);

    try {
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({});
      const desktopService = TestBed.inject(ViewModeService);

      const loaded = await desktopService.ensureCinemaStylesLoaded();

      expect(loaded).toBe(false);
      expect(desktopService.mode()).toBe('standard');
      expect(desktopService.cinemaStylesLoaded()).toBe(false);
      expect(window.localStorage.getItem('portfolio_view_mode')).toBe('cinema');
      expect(document.querySelectorAll('link[data-cinema-stage]').length).toBe(0);
    } finally {
      perfSpy.mockRestore();
    }
  });

  it('should skip awaiting pre-existing link[data-cinema-stage] during mobile startup', async () => {
    const preExisting = document.createElement('link');
    preExisting.rel = 'stylesheet';
    preExisting.setAttribute('href', 'cinema-stage-12345678.css');
    preExisting.media = '(min-width: 1024px)';
    preExisting.setAttribute('data-cinema-stage', '');
    document.head.appendChild(preExisting);

    const mobileQuery = createMockMediaQuery(false);
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => mobileQuery as unknown as MediaQueryList)
    );

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const mobileService = TestBed.inject(ViewModeService);

    await mobileService.initializeCinemaStyles();

    expect(mobileService.isDesktopCinema()).toBe(false);
    expect(mobileService.cinemaStylesLoaded()).toBe(false);
    expect(document.querySelectorAll('link[data-cinema-stage]').length).toBe(1);
  });

  it('should resolve hashed cinema stylesheet URL from meta[name="cinema-stylesheet"][data-cinema-stage] on mode toggle', async () => {
    const base = document.createElement('base');
    base.href = 'https://example.com/portfolio/';
    document.head.appendChild(base);

    const meta = document.createElement('meta');
    meta.name = 'cinema-stylesheet';
    meta.content = 'cinema-stage-7c59c2df.css';
    meta.setAttribute('data-cinema-stage', '');
    document.head.appendChild(meta);

    mockStorage['portfolio_view_mode'] = 'standard';
    const desktopQuery = createMockMediaQuery(true);
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => desktopQuery as unknown as MediaQueryList)
    );

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const desktopService = TestBed.inject(ViewModeService);

    expect(desktopService.mode()).toBe('standard');
    expect(document.querySelectorAll('link[data-cinema-stage]').length).toBe(0);

    desktopService.setMode('cinema');
    const link = document.querySelector<HTMLLinkElement>('link[data-cinema-stage]');
    expect(link).toBeTruthy();
    expect(link?.href).toBe('https://example.com/portfolio/cinema-stage-7c59c2df.css');
    expect(link?.media).toBe('screen and (min-width: 1024px)');

    link?.dispatchEvent(new Event('load'));
    await Promise.resolve();

    expect(desktopService.mode()).toBe('cinema');
    expect(desktopService.cinemaStylesLoaded()).toBe(true);
  });

  it('should resolve hashed cinema stylesheet URL from meta[name="cinema-stylesheet"][data-cinema-stage] on mobile-to-desktop resize', async () => {
    const base = document.createElement('base');
    base.href = 'https://example.com/portfolio/';
    document.head.appendChild(base);

    const meta = document.createElement('meta');
    meta.name = 'cinema-stylesheet';
    meta.content = 'cinema-stage-abcdef12.css';
    meta.setAttribute('data-cinema-stage', '');
    document.head.appendChild(meta);

    const mediaQuery = createMockMediaQuery(false);
    vi.stubGlobal(
      'matchMedia',
      vi.fn(() => mediaQuery as unknown as MediaQueryList)
    );

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const responsiveService = TestBed.inject(ViewModeService);

    expect(document.querySelectorAll('link[data-cinema-stage]').length).toBe(0);

    mediaQuery.triggerChange(true);
    const link = document.querySelector<HTMLLinkElement>('link[data-cinema-stage]');
    expect(link).toBeTruthy();
    expect(link?.href).toBe('https://example.com/portfolio/cinema-stage-abcdef12.css');
    expect(link?.media).toBe('screen and (min-width: 1024px)');

    link?.dispatchEvent(new Event('load'));
    await Promise.resolve();

    expect(responsiveService.isDesktopCinema()).toBe(true);
    expect(responsiveService.cinemaStylesLoaded()).toBe(true);
  });
});
