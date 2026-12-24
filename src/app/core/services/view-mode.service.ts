import { DestroyRef, DOCUMENT, Injectable, inject, signal } from '@angular/core';

export type ViewMode = 'cinema' | 'standard';
export type ThemeMode = 'sepia' | 'noir';

interface ViewTransitionDocument {
  startViewTransition?: (callback: () => void) => unknown;
}

@Injectable({
  providedIn: 'root',
})
export class ViewModeService {
  private readonly document = inject(DOCUMENT);
  private readonly destroyRef = inject(DestroyRef);

  private readonly STORAGE_KEY = 'portfolio_view_mode';
  private readonly THEME_STORAGE_KEY = 'portfolio_theme';
  private readonly EFFECTS_STORAGE_KEY = 'portfolio_effects_paused';
  private readonly CINEMA_MEDIA_QUERY = '(min-width: 1024px)';
  private readonly CINEMA_STYLESHEET_HREF = 'cinema-stage.css';
  private readonly CINEMA_STYLESHEET_SELECTOR = 'link[data-cinema-stage-styles="true"]';

  readonly mode = signal<ViewMode>(this.getInitialMode());
  readonly theme = signal<ThemeMode>(this.getInitialTheme());
  readonly effectsPaused = signal<boolean>(this.getInitialEffectsPaused());

  private isDesktopViewport = false;

  constructor() {
    this.setupCinemaStylesheetLoader();
  }

  private setupCinemaStylesheetLoader(): void {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }

    const mediaQuery = window.matchMedia(this.CINEMA_MEDIA_QUERY);
    this.isDesktopViewport = mediaQuery.matches;
    this.ensureCinemaStylesheet();

    if (typeof mediaQuery.addEventListener === 'function') {
      const handleChange = (event: MediaQueryListEvent) => {
        this.isDesktopViewport = event.matches;
        this.ensureCinemaStylesheet();
      };
      mediaQuery.addEventListener('change', handleChange);
      this.destroyRef.onDestroy(() => {
        if (typeof mediaQuery.removeEventListener === 'function') {
          mediaQuery.removeEventListener('change', handleChange);
        }
      });
    }
  }

  private ensureCinemaStylesheet(): void {
    if (this.mode() !== 'cinema' || !this.isDesktopViewport) {
      return;
    }

    const head = this.document?.head;
    if (!head || head.querySelector(this.CINEMA_STYLESHEET_SELECTOR)) {
      return;
    }

    const link = this.document.createElement('link');
    link.rel = 'stylesheet';
    link.href = this.CINEMA_STYLESHEET_HREF;
    link.media = this.CINEMA_MEDIA_QUERY;
    link.setAttribute('data-cinema-stage-styles', 'true');
    head.appendChild(link);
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

  setMode(mode: ViewMode): void {
    this.writeStorage(this.STORAGE_KEY, mode);

    if (this.mode() === mode) {
      this.ensureCinemaStylesheet();
      return;
    }

    this.runWithViewTransition(() => {
      this.mode.set(mode);
      this.ensureCinemaStylesheet();
    });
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

  private runWithViewTransition(update: () => void): void {
    const doc =
      typeof document !== 'undefined' ? (document as unknown as ViewTransitionDocument) : null;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (doc?.startViewTransition && !prefersReducedMotion) {
      doc.startViewTransition(update);
    } else {
      update();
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
