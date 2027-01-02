import { NgTemplateOutlet } from '@angular/common';
import {
  afterRenderEffect,
  Component,
  computed,
  DestroyRef,
  type ElementRef,
  effect,
  Injector,
  inject,
  input,
  output,
  ViewEncapsulation,
  viewChild,
} from '@angular/core';
import { LocaleService, OverlayFocusDirective } from '@core';
import type { ModalScrollLockService } from '../modal-scroll-lock.service';

export type DeferredFallbackMode = 'loading' | 'error';
export type DeferredFallbackLayout = 'modal' | 'inline';

let nextFallbackInstanceId = 0;

@Component({
  selector: 'app-deferred-view-fallback',
  imports: [NgTemplateOutlet, OverlayFocusDirective],
  encapsulation: ViewEncapsulation.None,
  template: `
    @if (isModal()) {
      <dialog
        #dialogEl
        class="df-wrap df-wrap--modal"
        [attr.data-testid]="rootTestId()"
        [attr.aria-labelledby]="dialogLabelledBy()"
        [attr.aria-label]="dialogAriaLabel()"
        [appOverlayFocus]="isModal()"
        [overlayTrigger]="triggerElement()"
        overlayInitialFocus="button:not([disabled]), a[href]"
        [overlayRestoreFocusOnClose]="false"
        [overlayTrapFocus]="true"
        (overlayEscape)="requestClose()"
        (cancel)="onDialogCancel($event)"
        (click)="onBackdropClick($event)"
        (keydown)="onDialogKeydown($event)"
      >
        <ng-container *ngTemplateOutlet="cardContent" />
      </dialog>
    } @else {
      <div class="df-wrap df-wrap--inline" [attr.data-testid]="rootTestId()">
        <ng-container *ngTemplateOutlet="cardContent" />
      </div>
    }

    <ng-template #cardContent>
      <div
        class="df-card"
        [attr.id]="containerId()"
        [attr.role]="isLoading() ? 'status' : 'alert'"
        [attr.aria-live]="isLoading() ? 'polite' : null"
      >
        @if (kicker()) {
          <span class="df-kicker" [attr.id]="isModal() ? kickerId() : null">{{ kicker() }}</span>
        }
        @if (isLoading()) {
          <div class="df-bar" aria-hidden="true"></div>
          <p class="df-desc df-desc--loading">{{ description() }}</p>
          @if (isModal()) {
            <div class="df-actions df-actions--loading">
              <button
                type="button"
                class="btn-deco df-close-btn"
                [attr.aria-label]="closeLabel() || copy().deferredFallback.closeButton"
                [attr.data-testid]="prefix() ? prefix() + '-close' : null"
                (click)="requestClose()"
              >
                {{ copy().deferredFallback.closeButton }}
              </button>
            </div>
          }
        } @else {
          @if (title()) {
            <h2 class="df-title" [attr.id]="isModal() ? titleId() : null">{{ title() }}</h2>
          }
          <p class="df-desc">{{ description() || copy().deferredFallback.errorDescription }}</p>
          <ng-content />
          <div class="df-actions">
            <button
              type="button"
              class="btn-deco btn-gold"
              [attr.data-testid]="prefix() ? prefix() + '-retry' : null"
              (click)="retry.emit()"
            >
              {{ copy().deferredFallback.retryButton }}
            </button>
            <button
              type="button"
              class="btn-deco"
              [attr.data-testid]="prefix() ? prefix() + '-reload' : null"
              (click)="reload.emit()"
            >
              {{ copy().deferredFallback.reloadPage }}
            </button>
            @if (isModal()) {
              <button
                type="button"
                class="btn-deco df-close-btn"
                [attr.aria-label]="closeLabel() || copy().deferredFallback.closeButton"
                [attr.data-testid]="prefix() ? prefix() + '-close' : null"
                (click)="requestClose()"
              >
                {{ copy().deferredFallback.closeButton }}
              </button>
            }
          </div>
        }
      </div>
    </ng-template>
  `,
  styles: [
    `
      app-deferred-view-fallback { display: block; }
      .df-wrap--modal {
        margin: auto;
        width: min(92vw, 28rem);
        max-width: none;
        max-height: min(92dvh, 92vh);
        padding: 0;
        border: none;
        background: transparent;
        color: var(--ink-primary);
        overflow: hidden;
        box-shadow: 0 18px 40px rgba(0, 0, 0, 0.45);
      }
      .df-wrap--modal[open] { display: flex; flex-direction: column; }
      .df-wrap--modal::backdrop {
        background: light-dark(rgba(10, 10, 12, 0.65), rgba(4, 4, 6, 0.82));
        backdrop-filter: blur(4px);
      }
      .df-wrap--inline { margin-top: 0.65rem; }
      .df-card { width: 100%; box-sizing: border-box; padding: 1.75rem 1.5rem; text-align: center; background: var(--surface-elevated); border: 1px solid var(--border-control-gold); box-shadow: inset 0 0 0 4px var(--surface-elevated), inset 0 0 0 5px color-mix(in srgb, var(--accent-gold) 45%, transparent), 0 18px 40px rgba(0, 0, 0, 0.45); }
      .df-wrap--modal .df-card {
        flex: 1 1 auto;
        min-height: 0;
        overflow-y: auto;
        overscroll-behavior: contain;
        overflow-wrap: break-word;
        padding: clamp(1rem, 4vw, 1.75rem) clamp(0.85rem, 4vw, 1.5rem);
        box-shadow: inset 0 0 0 4px var(--surface-elevated), inset 0 0 0 5px color-mix(in srgb, var(--accent-gold) 45%, transparent);
      }
      .df-wrap--modal .df-card .btn-deco { max-width: 100%; box-sizing: border-box; min-width: 44px; min-height: 44px; padding-inline: clamp(0.75rem, 4vw, 1.5rem); }
      .df-wrap--inline .df-card { padding: 1rem 1.15rem; box-shadow: inset 0 0 0 3px var(--surface-elevated), inset 0 0 0 4px color-mix(in srgb, var(--accent-gold) 35%, transparent); }
      .df-kicker, .df-title { text-transform: uppercase; font-family: var(--font-display); font-weight: 600; }
      .df-kicker { display: block; margin-bottom: 0.55rem; font-size: 0.68rem; letter-spacing: 0.18em; color: var(--color-gold-text); }
      .df-title { margin: 0 0 0.6rem; font-size: 0.95rem; line-height: 1.4; letter-spacing: 0.14em; color: var(--ink-primary); }
      .df-desc { margin: 0 0 1.15rem; font: 0.9rem / 1.55 var(--font-body); color: var(--ink-secondary); }
      .df-desc--loading { margin-bottom: 0; }
      .df-bar { height: 2px; width: min(10rem, 60%); margin: 0.25rem auto 0.85rem; background: linear-gradient(90deg, transparent, var(--accent-gold), transparent); animation: df-shimmer 1.4s ease-in-out infinite; animation-play-state: var(--ambient-play-state, running); }
      .df-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0.65rem; }
      .df-actions--loading { margin-top: 1.15rem; }
      .df-close-btn { min-width: 44px; min-height: 44px; }
      @keyframes df-shimmer { 0%, 100% { opacity: 0.35; } 50% { opacity: 1; } }
      @media (prefers-reduced-motion: reduce) {
        .df-bar { animation: none; opacity: 0.8; }
        .df-wrap--modal, .df-wrap--modal::backdrop { transition: none; animation: none; }
      }
      [data-effects-paused='true'] .df-bar { animation: none; opacity: 0.8; }
      [data-effects-paused='true'] .df-wrap--modal,
      [data-effects-paused='true'] .df-wrap--modal::backdrop { transition: none; animation: none; }
      @media print { app-deferred-view-fallback { display: none; } }
    `,
  ],
})
export class DeferredViewFallbackComponent {
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly dialogRef = viewChild<ElementRef<HTMLDialogElement>>('dialogEl');
  private readonly lockOwner = {};
  private readonly instanceId = ++nextFallbackInstanceId;
  private scrollLock: ModalScrollLockService | null = null;
  private scrollLockRequested = false;
  private isDestroyed = false;

  readonly copy = inject(LocaleService).copy;

  readonly mode = input.required<DeferredFallbackMode>();
  readonly layout = input<DeferredFallbackLayout>('modal');
  readonly kicker = input('');
  readonly title = input('');
  readonly description = input('');
  readonly containerId = input<string | null>(null);
  readonly testIdPrefix = input<string | null>(null);
  readonly closeLabel = input<string | null>(null);
  readonly triggerElement = input<HTMLElement | null>(null);
  readonly restoreFocusOnClose = input(true);

  readonly retry = output<void>();
  readonly reload = output<void>();
  readonly closed = output<void>();

  protected readonly isLoading = computed(() => this.mode() === 'loading');
  protected readonly isModal = computed(() => this.layout() === 'modal');
  protected readonly prefix = this.testIdPrefix;
  protected readonly rootTestId = computed(() => {
    const p = this.testIdPrefix();
    return p ? `${p}-${this.mode()}` : null;
  });

  private readonly headingIdPrefix = computed(
    () => this.containerId() || this.testIdPrefix() || `df-${this.instanceId}`
  );
  protected readonly titleId = computed(() => `${this.headingIdPrefix()}-title`);
  protected readonly kickerId = computed(() => `${this.headingIdPrefix()}-kicker`);

  protected readonly dialogLabelledBy = computed(() => {
    if (!this.isLoading() && this.title().trim()) {
      return this.titleId();
    }
    if (this.kicker().trim()) {
      return this.kickerId();
    }
    return null;
  });

  protected readonly dialogAriaLabel = computed(() => {
    if (this.dialogLabelledBy()) {
      return null;
    }
    return (
      this.title().trim() ||
      this.kicker().trim() ||
      this.description().trim() ||
      this.copy().deferredFallback.errorDescription
    );
  });

  constructor() {
    effect(() => {
      const modal = this.isModal();
      const dialog = this.dialogRef()?.nativeElement;

      if (modal && dialog) {
        this.acquireScrollLock();
        if (!dialog.open && typeof dialog.showModal === 'function') {
          dialog.showModal();
        }
      } else {
        this.releaseScrollLock();
        if (dialog?.open && typeof dialog.close === 'function') {
          dialog.close();
        }
      }
    });

    afterRenderEffect(() => {
      // Track mode transitions so focus stays inside an already-open modal dialog
      this.mode();
      const dialog = this.dialogRef()?.nativeElement;
      if (!this.isModal() || !dialog?.isConnected) {
        return;
      }
      const active = dialog.ownerDocument.activeElement;
      if (!active || !dialog.contains(active)) {
        dialog.querySelector<HTMLElement>('button:not([disabled]), a[href]')?.focus();
      }
    });

    this.destroyRef.onDestroy(() => {
      this.isDestroyed = true;
      const dialog = this.dialogRef()?.nativeElement;
      if (dialog?.open && typeof dialog.close === 'function') {
        dialog.close();
      }
      this.releaseScrollLock();
    });
  }

  private acquireScrollLock(): void {
    this.scrollLockRequested = true;
    if (this.scrollLock) {
      this.scrollLock.acquire(this.lockOwner);
      return;
    }
    void import('../modal-scroll-lock.service')
      .then(({ ModalScrollLockService }) => {
        if (this.isDestroyed) return;
        this.scrollLock = this.injector.get(ModalScrollLockService);
        if (this.scrollLockRequested) {
          this.scrollLock.acquire(this.lockOwner);
        }
      })
      .catch(() => {
        // Chunk load failure while offline: native top-layer dialog still blocks background interaction
      });
  }

  private releaseScrollLock(): void {
    this.scrollLockRequested = false;
    this.scrollLock?.release(this.lockOwner);
  }

  protected onDialogCancel(event: Event): void {
    event.preventDefault();
    this.requestClose();
  }

  protected onBackdropClick(event: MouseEvent): void {
    const dialog = this.dialogRef()?.nativeElement;
    if (this.isModal() && dialog && event.target === dialog) {
      this.requestClose();
    }
  }

  protected onDialogKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Escape' && event.key !== 'Tab') {
      event.stopPropagation();
    }
  }

  protected requestClose(): void {
    if (!this.isModal()) return;
    const dialog = this.dialogRef()?.nativeElement;
    if (dialog?.open && typeof dialog.close === 'function') {
      dialog.close();
    }
    this.releaseScrollLock();
    const trigger = this.triggerElement();
    const shouldRestore = this.restoreFocusOnClose();
    this.closed.emit();
    if (!shouldRestore || !trigger) return;
    const tryFocus = (retries: number): void => {
      if (!trigger.isConnected) return;
      if (!trigger.classList.contains('hidden')) {
        trigger.focus();
        return;
      }
      if (retries > 0 && typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => tryFocus(retries - 1));
      } else {
        trigger.focus();
      }
    };
    queueMicrotask(() => tryFocus(2));
  }
}
