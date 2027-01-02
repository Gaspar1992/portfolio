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
        [attr.role]="isModal() ? 'dialog' : isLoading() ? 'status' : 'alert'"
        [attr.aria-modal]="isModal() ? 'true' : null"
        [attr.aria-labelledby]="isModal() ? headingId() : null"
        [attr.aria-live]="!isModal() && isLoading() ? 'polite' : null"
      >
        @if (kicker()) {
          <span class="df-kicker" [attr.id]="isKickerHeading() ? headingId() : null">{{
            kicker()
          }}</span>
        }
        @if (isLoading()) {
          <div
            [attr.role]="isModal() ? 'status' : null"
            [attr.aria-live]="isModal() ? 'polite' : null"
          >
            <div class="df-bar" aria-hidden="true"></div>
            <p
              class="df-desc"
              [class.df-desc--loading]="!isModal()"
              [attr.id]="isLoadingDescHeading() ? headingId() : null"
            >
              {{ description() }}
            </p>
          </div>
          @if (isModal()) {
            <div class="df-actions">
              <button
                type="button"
                class="btn-deco"
                [attr.aria-label]="closeLabel() || copy().deferredFallback.closeButton"
                [attr.data-testid]="prefix() ? prefix() + '-close' : null"
                (click)="requestClose()"
              >
                {{ copy().deferredFallback.closeButton }}
              </button>
            </div>
          }
        } @else {
          <div [attr.role]="isModal() ? 'alert' : null">
            @if (title()) {
              <h2 class="df-title" [attr.id]="isTitleHeading() ? headingId() : null">
                {{ title() }}
              </h2>
            }
            <p class="df-desc" [attr.id]="isErrorDescHeading() ? headingId() : null">
              {{ description() || copy().deferredFallback.errorDescription }}
            </p>
          </div>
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
      .df-wrap--modal { position: fixed; inset: 0; z-index: 1200; display: flex; align-items: center; justify-content: center; padding: 1rem; background: rgba(10, 8, 6, 0.72); }
      .df-wrap--inline { margin-top: 0.65rem; }
      .df-card { width: 100%; padding: 1.75rem 1.5rem; text-align: center; background: var(--surface-elevated); border: 1px solid var(--border-control-gold); box-shadow: inset 0 0 0 4px var(--surface-elevated), inset 0 0 0 5px color-mix(in srgb, var(--accent-gold) 45%, transparent), 0 18px 40px rgba(0, 0, 0, 0.45); }
      .df-wrap--modal .df-card { max-width: 28rem; max-height: calc(100dvh - 2rem); overflow-y: auto; overscroll-behavior: contain; }
      .df-wrap--inline .df-card { padding: 1rem 1.15rem; box-shadow: inset 0 0 0 3px var(--surface-elevated), inset 0 0 0 4px color-mix(in srgb, var(--accent-gold) 35%, transparent); }
      .df-kicker, .df-title { text-transform: uppercase; font-family: var(--font-display); font-weight: 600; }
      .df-kicker { display: block; margin-bottom: 0.55rem; font-size: 0.68rem; letter-spacing: 0.18em; color: var(--color-gold-text); }
      .df-title { margin: 0 0 0.6rem; font-size: 0.95rem; line-height: 1.4; letter-spacing: 0.14em; color: var(--ink-primary); }
      .df-desc { margin: 0 0 1.15rem; font: 0.9rem / 1.55 var(--font-body); color: var(--ink-secondary); }
      .df-desc--loading { margin-bottom: 0; }
      .df-bar { height: 2px; width: min(10rem, 60%); margin: 0.25rem auto 0.85rem; background: linear-gradient(90deg, transparent, var(--accent-gold), transparent); animation: df-shimmer 1.4s ease-in-out infinite; animation-play-state: var(--ambient-play-state, running); }
      .df-actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 0.65rem; }
      @media (max-height: 500px) {
        .df-wrap--modal { padding: 1rem 0.75rem; }
        .df-wrap--modal .df-card { padding: 1rem 1.15rem; }
        .df-wrap--modal .df-kicker { margin-bottom: 0.35rem; }
        .df-wrap--modal .df-title { margin-bottom: 0.4rem; }
        .df-wrap--modal .df-desc { margin-bottom: 0.75rem; font-size: 0.85rem; line-height: 1.45; }
        .df-wrap--modal .df-actions { gap: 0.5rem; }
      }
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
  protected readonly headingId = computed(
    () => `${this.containerId() || this.testIdPrefix() || 'deferred-fallback'}-heading`
  );
  protected readonly isTitleHeading = computed(
    () => this.isModal() && !this.isLoading() && Boolean(this.title())
  );
  protected readonly isKickerHeading = computed(
    () => this.isModal() && Boolean(this.kicker()) && (this.isLoading() || !this.title())
  );
  protected readonly isLoadingDescHeading = computed(
    () => this.isModal() && this.isLoading() && !this.kicker()
  );
  protected readonly isErrorDescHeading = computed(
    () => this.isModal() && !this.isLoading() && !this.title() && !this.kicker()
  );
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
