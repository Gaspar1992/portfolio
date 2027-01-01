import { Component, computed, inject, input, output, ViewEncapsulation } from '@angular/core';
import { LocaleService, OverlayFocusDirective } from '@core';

export type DeferredFallbackMode = 'loading' | 'error';
export type DeferredFallbackLayout = 'modal' | 'inline';

@Component({
  selector: 'app-deferred-view-fallback',
  imports: [OverlayFocusDirective],
  encapsulation: ViewEncapsulation.None,
  template: `
    <div
      class="df-wrap"
      [class.df-wrap--modal]="isModal()"
      [class.df-wrap--inline]="!isModal()"
      [attr.data-testid]="rootTestId()"
      [appOverlayFocus]="isModal()"
      [overlayTrigger]="triggerElement()"
      overlayInitialFocus="button:not([disabled]), a[href]"
      [overlayRestoreFocusOnClose]="false"
      [overlayTrapFocus]="isModal()"
      (overlayEscape)="requestClose()"
      (click)="onBackdropClick($event)"
    >
      <div
        class="df-card"
        [attr.id]="containerId()"
        [attr.role]="isLoading() ? 'status' : 'alert'"
        [attr.aria-live]="isLoading() ? 'polite' : null"
      >
        @if (kicker()) {
          <span class="df-kicker">{{ kicker() }}</span>
        }
        @if (isLoading()) {
          <div class="df-bar" aria-hidden="true"></div>
          <p class="df-desc df-desc--loading">{{ description() }}</p>
        } @else {
          @if (title()) {
            <h2 class="df-title">{{ title() }}</h2>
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
                class="btn-deco"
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
    </div>
  `,
  styles: [
    `
      app-deferred-view-fallback { display: block; }
      .df-wrap--modal { position: fixed; inset: 0; z-index: 1200; display: flex; align-items: center; justify-content: center; padding: 1.5rem; background: rgba(10, 8, 6, 0.72); }
      .df-wrap--inline { margin-top: 0.65rem; }
      .df-card { width: 100%; padding: 1.75rem 1.5rem; text-align: center; background: var(--surface-elevated); border: 1px solid var(--border-control-gold); box-shadow: inset 0 0 0 4px var(--surface-elevated), inset 0 0 0 5px color-mix(in srgb, var(--accent-gold) 45%, transparent), 0 18px 40px rgba(0, 0, 0, 0.45); }
      .df-wrap--modal .df-card { max-width: 28rem; }
      .df-wrap--inline .df-card { padding: 1rem 1.15rem; box-shadow: inset 0 0 0 3px var(--surface-elevated), inset 0 0 0 4px color-mix(in srgb, var(--accent-gold) 35%, transparent); }
      .df-kicker, .df-title { text-transform: uppercase; font-family: var(--font-display); font-weight: 600; }
      .df-kicker { display: block; margin-bottom: 0.55rem; font-size: 0.68rem; letter-spacing: 0.18em; color: var(--color-gold-text); }
      .df-title { margin: 0 0 0.6rem; font-size: 0.95rem; line-height: 1.4; letter-spacing: 0.14em; color: var(--ink-primary); }
      .df-desc { margin: 0 0 1.15rem; font: 0.9rem / 1.55 var(--font-body); color: var(--ink-secondary); }
      .df-desc--loading { margin-bottom: 0; }
      .df-bar { height: 2px; width: min(10rem, 60%); margin: 0.25rem auto 0.85rem; background: linear-gradient(90deg, transparent, var(--accent-gold), transparent); animation: df-shimmer 1.4s ease-in-out infinite; animation-play-state: var(--ambient-play-state, running); }
      .df-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0.65rem; }
      @keyframes df-shimmer { 0%, 100% { opacity: 0.35; } 50% { opacity: 1; } }
      @media (prefers-reduced-motion: reduce) { .df-bar { animation: none; opacity: 0.8; } }
      [data-effects-paused='true'] .df-bar { animation: none; opacity: 0.8; }
      @media print { app-deferred-view-fallback { display: none; } }
    `,
  ],
})
export class DeferredViewFallbackComponent {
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

  protected onBackdropClick(event: MouseEvent): void {
    if (this.isModal() && event.target === event.currentTarget) {
      this.requestClose();
    }
  }

  protected requestClose(): void {
    if (!this.isModal()) return;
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
