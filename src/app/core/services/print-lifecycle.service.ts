import { isPlatformBrowser } from '@angular/common';
import { ApplicationRef, DestroyRef, Injectable, inject, PLATFORM_ID, signal } from '@angular/core';

@Injectable({
  providedIn: 'root',
})
export class PrintLifecycleService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly appRef = inject(ApplicationRef);
  private readonly printing = signal(false);

  readonly isPrinting = this.printing.asReadonly();

  constructor() {
    if (!isPlatformBrowser(this.platformId) || typeof window === 'undefined') {
      return;
    }

    const syncPrintingState = (next: boolean): void => {
      this.printing.set(next);
      this.appRef.tick();
    };

    const onBeforePrint = (): void => {
      syncPrintingState(true);
    };

    const onAfterPrint = (): void => {
      syncPrintingState(false);
    };

    window.addEventListener('beforeprint', onBeforePrint);
    window.addEventListener('afterprint', onAfterPrint);

    const printMediaQuery =
      typeof window.matchMedia === 'function' ? window.matchMedia('print') : null;

    if (printMediaQuery?.matches) {
      this.printing.set(true);
    }

    const onMediaChange = (event: MediaQueryListEvent): void => {
      if (this.printing() === event.matches) {
        return;
      }
      syncPrintingState(event.matches);
    };

    if (printMediaQuery) {
      if (typeof printMediaQuery.addEventListener === 'function') {
        printMediaQuery.addEventListener('change', onMediaChange);
      } else if (typeof printMediaQuery.addListener === 'function') {
        printMediaQuery.addListener(onMediaChange);
      }
    }

    this.destroyRef.onDestroy(() => {
      window.removeEventListener('beforeprint', onBeforePrint);
      window.removeEventListener('afterprint', onAfterPrint);

      if (printMediaQuery) {
        if (typeof printMediaQuery.removeEventListener === 'function') {
          printMediaQuery.removeEventListener('change', onMediaChange);
        } else if (typeof printMediaQuery.removeListener === 'function') {
          printMediaQuery.removeListener(onMediaChange);
        }
      }
    });
  }
}
