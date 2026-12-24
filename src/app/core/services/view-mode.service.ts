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
const CINEMA_STYLESHEET_FILE = 'cinema-stage.css';
const CINEMA_STYLESHEET_SELECTOR = 'link[data-cinema-stage]';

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
  private modeTransitionId = 0;
  private readonly afterModeRenderCallbacks = new Set<(mode: ViewMode) => void>();

  readonly mode = signal<ViewMode>(this.getInitialMode());
  readonly theme = signal<ThemeMode>(this.getInitialTheme());
  readonly effectsPaused = signal<boolean>(this.getInitialEffectsPaused());
  readonly isDesktop = signal<boolean>(this.getInitialIsDesktop());
  readonly cinemaStylesLoaded = signal<boolean>(false);
  readonly isDesktopCinema = computed(() => this.mode() === 'cinema' && this.isDesktop());

  constructor() {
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
      if (existingLink.sheet || existingLink.dataset['loaded'] === 'true') {
        this.cinemaStylesLoaded.set(true);
        return Promise.resolve(true);
      }

      this.cinemaStylesPromise = new Promise<boolean>((resolve) => {
        const onLoad = () => {
          existingLink.dataset['loaded'] = 'true';
          this.cinemaStylesLoaded.set(true);
          this.cinemaStylesPromise = null;
          resolve(true);
        };
        const onError = () => {
          this.cinemaStylesLoaded.set(false);
          this.cinemaStylesPromise = null;
          existingLink.remove();
          this.fallbackToStandardMode();
          resolve(false);
        };
        existingLink.addEventListener('load', onLoad, { once: true });
        existingLink.addEventListener('error', onError, { once: true });
      });
      return this.cinemaStylesPromise;
    }

    const link = this.document.createElement('link');
    link.rel = 'stylesheet';
    link.href = this.resolveCinemaStylesheetUrl();
    link.setAttribute('data-cinema-stage', '');

    this.cinemaStylesPromise = new Promise<boolean>((resolve) => {
      const onLoad = () => {
        link.dataset['loaded'] = 'true';
        this.cinemaStylesLoaded.set(true);
        this.cinemaStylesPromise = null;
        resolve(true);
      };
      const onError = () => {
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

  private resolveCinemaStylesheetUrl(): string {
    try {
      if (this.document?.baseURI) {
        return new URL(CINEMA_STYLESHEET_FILE, this.document.baseURI).href;
      }
    } catch {
      // Fallback for non-hierarchical baseURI (e.g., about:blank in unit tests)
    }
    return CINEMA_STYLESHEET_FILE;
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
      return;
    }

    this.runWithViewTransition(() => {
      this.theme.set(theme);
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

    if (doc?.startViewTransition && !prefersReducedMotion) {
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
