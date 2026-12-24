import { ApplicationRef, Injectable, inject, signal } from '@angular/core';
import { KeyboardNavigationService } from './keyboard-navigation.service';

export type ViewMode = 'cinema' | 'standard';
export type ThemeMode = 'sepia' | 'noir';

interface ViewTransitionDocument {
  startViewTransition?: (callback: () => void) => unknown;
}

@Injectable({
  providedIn: 'root',
})
export class ViewModeService {
  private readonly appRef = inject(ApplicationRef);
  private readonly keyboardNav = inject(KeyboardNavigationService);

  private readonly STORAGE_KEY = 'portfolio_view_mode';
  private readonly THEME_STORAGE_KEY = 'portfolio_theme';
  private readonly EFFECTS_STORAGE_KEY = 'portfolio_effects_paused';

  readonly mode = signal<ViewMode>(this.getInitialMode());
  readonly theme = signal<ThemeMode>(this.getInitialTheme());
  readonly effectsPaused = signal<boolean>(this.getInitialEffectsPaused());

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
      return;
    }

    const activeSectionId = this.keyboardNav.getCurrentSection()?.id ?? 'hero';
    const targetSectionId =
      mode === 'standard' && activeSectionId === 'the-end' ? 'contact' : activeSectionId;

    this.runWithViewTransition(
      () => {
        this.mode.set(mode);
      },
      () => {
        const targetIndex = this.keyboardNav
          .getAllSections()
          .findIndex((section) => section.id === targetSectionId);
        if (targetIndex !== -1) {
          this.keyboardNav.navigateToSection(targetIndex, 'instant');
        }
      }
    );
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
