import {
  ApplicationRef,
  computed,
  DestroyRef,
  DOCUMENT,
  Injectable,
  inject,
  signal,
} from '@angular/core';

export type ViewMode = 'cinema' | 'standard';
export type ThemeMode = 'sepia' | 'noir';

interface ViewTransitionDocument {
  startViewTransition?: (callback: () => void) => unknown;
}

const DESKTOP_MEDIA_QUERY = '(min-width: 1024px)';
const CINEMA_STYLESHEET_MEDIA = 'screen and (min-width: 1024px)';
const CINEMA_STYLESHEET_FILE = 'cinema-stage.css';
const CINEMA_STYLESHEET_SELECTOR = 'link[data-cinema-stage]';
const CINEMA_STYLESHEET_META_SELECTOR = 'meta[name="cinema-stylesheet"][data-cinema-stage]';

@Injectable({
  providedIn: 'root',
})
export class ViewModeService {
  private readonly appRef = inject(ApplicationRef);

  private readonly STORAGE_KEY = 'portfolio_view_mode';
  private readonly THEME_STORAGE_KEY = 'portfolio_theme';
  private readonly EFFECTS_STORAGE_KEY = 'portfolio_effects_paused';

  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);

  private cinemaStylesPromise: Promise<boolean> | null = null;
  private cinemaStylesheetHref: string | null = null;
  private modeTransitionId = 0;
  private readonly afterModeRenderCallbacks = new Set<(mode: ViewMode) => void>();

  readonly mode = signal<ViewMode>(this.getInitialMode());
  readonly theme = signal<ThemeMode>(this.getInitialTheme());
  readonly effectsPaused = signal<boolean>(this.getInitialEffectsPaused());
  readonly isDesktop = signal<boolean>(this.getInitialIsDesktop());
  readonly cinemaStylesLoaded = signal<boolean>(false);
  readonly isDesktopCinema = computed(() => this.mode() === 'cinema' && this.isDesktop());

  constructor() {
    this.syncDocumentTheme(this.theme());
    this.setupDesktopMediaListener();
  }

  initializeCinemaStyles(): Promise<void> {
    if (!this.isDesktopCinema()) {
      return Promise.resolve();
    }
    return this.ensureCinemaStylesLoaded().then(() => undefined);
  }

  ensureCinemaStylesLoaded(): Promise<boolean> {
    if (this.cinemaStylesLoaded()) {
      return Promise.resolve(true);
    }

    if (this.cinemaStylesPromise) {
      return this.cinemaStylesPromise;
    }

    const head = this.document?.head;
    if (!head) {
      return Promise.resolve(false);
    }

    const existingLink = head.querySelector<HTMLLinkElement>(CINEMA_STYLESHEET_SELECTOR);
    if (existingLink) {
      this.rememberCinemaStylesheetHref(existingLink);

      if (this.isStylesheetLoaded(existingLink)) {
        this.cinemaStylesLoaded.set(true);
        return Promise.resolve(true);
      }

      if (this.hasDocumentLoadCompleted()) {
        this.cinemaStylesLoaded.set(false);
        existingLink.remove();
        this.fallbackToStandardMode();
        return Promise.resolve(false);
      }

      this.cinemaStylesPromise = new Promise<boolean>((resolve) => {
        let settled = false;
        const cleanup = () => {
          existingLink.removeEventListener('load', onLoad);
          existingLink.removeEventListener('error', onError);
          if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
            window.removeEventListener('load', onWindowLoad);
          }
        };
        const onLoad = () => {
          if (settled) return;
          settled = true;
          cleanup();
          existingLink.dataset['loaded'] = 'true';
          this.cinemaStylesLoaded.set(true);
          this.cinemaStylesPromise = null;
          resolve(true);
        };
        const onError = () => {
          if (settled) return;
          settled = true;
          cleanup();
          this.cinemaStylesLoaded.set(false);
          this.cinemaStylesPromise = null;
          existingLink.remove();
          this.fallbackToStandardMode();
          resolve(false);
        };
        const onWindowLoad = () => {
          if (this.isStylesheetLoaded(existingLink)) {
            onLoad();
          } else {
            onError();
          }
        };
        existingLink.addEventListener('load', onLoad, { once: true });
        existingLink.addEventListener('error', onError, { once: true });
        if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
          window.addEventListener('load', onWindowLoad, { once: true });
        }
      });
      return this.cinemaStylesPromise;
    }

    const link = this.document.createElement('link');
    link.rel = 'stylesheet';
    link.href = this.resolveCinemaStylesheetUrl();
    link.media = CINEMA_STYLESHEET_MEDIA;
    link.setAttribute('data-cinema-stage', '');

    this.cinemaStylesPromise = new Promise<boolean>((resolve) => {
      const cleanup = () => {
        link.removeEventListener('load', onLoad);
        link.removeEventListener('error', onError);
      };
      const onLoad = () => {
        cleanup();
        link.dataset['loaded'] = 'true';
        this.cinemaStylesLoaded.set(true);
        this.cinemaStylesPromise = null;
        resolve(true);
      };
      const onError = () => {
        cleanup();
        this.cinemaStylesLoaded.set(false);
        this.cinemaStylesPromise = null;
        link.remove();
        this.fallbackToStandardMode();
        resolve(false);
      };
      link.addEventListener('load', onLoad, { once: true });
      link.addEventListener('error', onError, { once: true });
    });

    head.appendChild(link);
    return this.cinemaStylesPromise;
  }

  private fallbackToStandardMode(): void {
    if (this.mode() === 'standard') {
      return;
    }
    this.modeTransitionId++;
    this.mode.set('standard');
  }

  private getInitialMode(): ViewMode {
    const stored = this.readStorage(this.STORAGE_KEY);
    return stored === 'cinema' || stored === 'standard' ? stored : 'cinema';
  }

  private getInitialTheme(): ThemeMode {
    const stored = this.readStorage(this.THEME_STORAGE_KEY);
    return stored === 'sepia' || stored === 'noir' ? stored : 'sepia';
  }

  private getInitialEffectsPaused(): boolean {
    return this.readStorage(this.EFFECTS_STORAGE_KEY) === 'true';
  }

  private getInitialIsDesktop(): boolean {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return false;
    }
    return Boolean(window.matchMedia(DESKTOP_MEDIA_QUERY)?.matches);
  }

  private setupDesktopMediaListener(): void {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }

    const mediaQuery = window.matchMedia(DESKTOP_MEDIA_QUERY);
    if (!mediaQuery || typeof mediaQuery.addEventListener !== 'function') {
      return;
    }

    const onMediaChange = (event: MediaQueryListEvent) => {
      this.isDesktop.set(event.matches);
      if (this.isDesktopCinema()) {
        void this.ensureCinemaStylesLoaded();
      }
    };

    mediaQuery.addEventListener('change', onMediaChange);
    this.destroyRef.onDestroy(() => {
      if (typeof mediaQuery.removeEventListener === 'function') {
        mediaQuery.removeEventListener('change', onMediaChange);
      }
    });
  }

  private isStylesheetLoaded(link: HTMLLinkElement): boolean {
    if (link.dataset['loaded'] === 'true') {
      return true;
    }
    const sheet = link.sheet;
    if (!sheet) {
      return false;
    }
    try {
      // Chromium can expose a non-null opaque CSSStyleSheet for failed same-origin links
      // whose cssRules getter throws SecurityError or returns an empty list.
      if (!('cssRules' in sheet)) {
        return true;
      }
      return sheet.cssRules.length > 0;
    } catch {
      return false;
    }
  }

  private rememberCinemaStylesheetHref(link: HTMLLinkElement): void {
    const rawHref = link.getAttribute('href')?.trim();
    if (rawHref) {
      this.cinemaStylesheetHref = rawHref;
    } else if (link.href) {
      this.cinemaStylesheetHref = link.href;
    }
  }

  private hasDocumentLoadCompleted(): boolean {
    if (typeof performance === 'undefined' || typeof performance.getEntriesByType !== 'function') {
      return false;
    }
    const [navigationEntry] = performance.getEntriesByType('navigation') as
      | PerformanceNavigationTiming[]
      | [];
    return Boolean(navigationEntry && navigationEntry.loadEventStart > 0);
  }

  private resolveCinemaStylesheetUrl(): string {
    const metaHref = this.document?.head
      ?.querySelector<HTMLMetaElement>(CINEMA_STYLESHEET_META_SELECTOR)
      ?.getAttribute('content')
      ?.trim();
    const stylesheetHref = this.cinemaStylesheetHref ?? (metaHref || CINEMA_STYLESHEET_FILE);
    try {
      if (this.document?.baseURI) {
        return new URL(stylesheetHref, this.document.baseURI).href;
      }
    } catch {
      // Fallback for non-hierarchical baseURI (e.g., about:blank in unit tests)
    }
    return stylesheetHref;
  }

  registerAfterModeRender(callback: (mode: ViewMode) => void): () => void {
    this.afterModeRenderCallbacks.add(callback);
    return () => {
      this.afterModeRenderCallbacks.delete(callback);
    };
  }

  setMode(mode: ViewMode): void {
    if (this.mode() === mode) {
      this.writeStorage(this.STORAGE_KEY, mode);
      return;
    }

    const transitionId = ++this.modeTransitionId;
    const runAfterModeRender = () => {
      for (const callback of this.afterModeRenderCallbacks) {
        callback(mode);
      }
    };

    if (mode === 'cinema' && this.isDesktop() && !this.cinemaStylesLoaded()) {
      void this.ensureCinemaStylesLoaded().then((loaded) => {
        if (this.modeTransitionId !== transitionId) {
          return;
        }
        if (!loaded) {
          this.fallbackToStandardMode();
          return;
        }
        this.writeStorage(this.STORAGE_KEY, mode);
        this.runWithViewTransition(() => {
          this.mode.set(mode);
        }, runAfterModeRender);
      });
      return;
    }

    this.writeStorage(this.STORAGE_KEY, mode);
    this.runWithViewTransition(() => {
      this.mode.set(mode);
    }, runAfterModeRender);
  }

  setTheme(theme: ThemeMode): void {
    this.writeStorage(this.THEME_STORAGE_KEY, theme);

    if (this.theme() === theme) {
      this.syncDocumentTheme(theme);
      return;
    }

    this.runWithViewTransition(() => {
      this.theme.set(theme);
      this.syncDocumentTheme(theme);
    });
  }

  toggleMode(): void {
    const nextMode = this.mode() === 'cinema' ? 'standard' : 'cinema';
    this.setMode(nextMode);
  }

  toggleTheme(): void {
    const nextTheme = this.theme() === 'sepia' ? 'noir' : 'sepia';
    this.setTheme(nextTheme);
  }

  toggleEffects(): void {
    const next = !this.effectsPaused();
    this.effectsPaused.set(next);
    this.writeStorage(this.EFFECTS_STORAGE_KEY, String(next));
  }

  isCinema(): boolean {
    return this.mode() === 'cinema';
  }

  isNoir(): boolean {
    return this.theme() === 'noir';
  }

  private syncDocumentTheme(theme: ThemeMode): void {
    this.document?.documentElement?.setAttribute('data-theme', theme);
  }

  private runWithViewTransition(update: () => void, afterRender?: () => void): void {
    const performUpdate = () => {
      update();
      this.appRef.tick();
      afterRender?.();
    };

    const doc =
      typeof document !== 'undefined' ? (document as unknown as ViewTransitionDocument) : null;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (doc?.startViewTransition && !prefersReducedMotion && !this.effectsPaused()) {
      doc.startViewTransition(performUpdate);
    } else {
      performUpdate();
    }
  }

  private readStorage(key: string): string | null {
    try {
      if (
        typeof window !== 'undefined' &&
        window.localStorage &&
        typeof window.localStorage.getItem === 'function'
      ) {
        return window.localStorage.getItem(key);
      }
    } catch {
      // Environments where localStorage is blocked or restricted
    }
    return null;
  }

  private writeStorage(key: string, value: string): void {
    try {
      if (
        typeof window !== 'undefined' &&
        window.localStorage &&
        typeof window.localStorage.setItem === 'function'
      ) {
        window.localStorage.setItem(key, value);
      }
    } catch {
      // Ignore private/restricted storage errors
    }
  }
}
