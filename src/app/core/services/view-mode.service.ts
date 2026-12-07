import { Injectable, signal } from '@angular/core';

export type ViewMode = 'cinema' | 'standard';

interface ViewTransitionDocument {
  startViewTransition?: (callback: () => void) => unknown;
}

@Injectable({
  providedIn: 'root',
})
export class ViewModeService {
  private readonly STORAGE_KEY = 'portfolio_view_mode';
  private readonly EFFECTS_STORAGE_KEY = 'portfolio_effects_paused';

  readonly mode = signal<ViewMode>(this.getInitialMode());
  readonly effectsPaused = signal<boolean>(this.getInitialEffectsPaused());

  private getInitialMode(): ViewMode {
    const stored = this.readStorage(this.STORAGE_KEY);
    return stored === 'cinema' || stored === 'standard' ? stored : 'cinema';
  }

  private getInitialEffectsPaused(): boolean {
    return this.readStorage(this.EFFECTS_STORAGE_KEY) === 'true';
  }

  setMode(mode: ViewMode): void {
    this.writeStorage(this.STORAGE_KEY, mode);

    if (this.mode() === mode) {
      return;
    }

    const doc =
      typeof document !== 'undefined' ? (document as unknown as ViewTransitionDocument) : null;
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (doc?.startViewTransition && !prefersReducedMotion) {
      doc.startViewTransition(() => {
        this.mode.set(mode);
      });
    } else {
      this.mode.set(mode);
    }
  }

  toggleMode(): void {
    const nextMode = this.mode() === 'cinema' ? 'standard' : 'cinema';
    this.setMode(nextMode);
  }

  toggleEffects(): void {
    const next = !this.effectsPaused();
    this.effectsPaused.set(next);
    this.writeStorage(this.EFFECTS_STORAGE_KEY, String(next));
  }

  isCinema(): boolean {
    return this.mode() === 'cinema';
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
