import { isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  effect,
  inject,
  input,
  output,
  PLATFORM_ID,
  viewChild,
} from '@angular/core';
import { KeyboardNavigationService, LocaleService, OverlayFocusDirective } from '@core';

@Component({
  selector: 'app-reel-index-defer-modal',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [OverlayFocusDirective],
  styles: `
    :host {
      display: contents;
    }
    .section-loading-caption {
      margin: 0;
      font: italic 0.9rem var(--font-body);
      color: var(--ink-muted);
    }
  `,
  template: `
    <dialog
      #deferDialog
      id="reel-index-dialog"
      class="rid-dialog"
      data-testid="reel-index-dialog"
      aria-labelledby="reel-index-defer-title"
      [attr.aria-describedby]="isError() && isReelIndexOpen() ? 'reel-index-defer-error-desc' : null"
      [appOverlayFocus]="isReelIndexOpen"
      [overlayTrigger]="triggerElement()"
      [overlayInitialFocus]="deferCloseBtn"
      (overlayEscape)="closed.emit()"
    >
      <div class="rid-card">
        <div class="rid-head">
          <h3 id="reel-index-defer-title" class="rid-title">
            {{ isError() ? copy().reelIndex.dialogErrorTitle : copy().reelIndex.title }}
          </h3>
          <button
            #deferCloseBtn
            type="button"
            class="btn-deco"
            [attr.aria-label]="copy().reelIndex.closeLabel"
            data-testid="reel-index-defer-header-close"
            (click)="closed.emit()"
          >
            <span aria-hidden="true">{{ copy().modalDialog.closeText }} ×</span>
          </button>
        </div>
        @if (isReelIndexOpen()) {
          @if (isError()) {
            <div role="alert" data-testid="reel-index-defer-error">
              <p id="reel-index-defer-error-desc" class="rid-desc">
                {{ copy().reelIndex.dialogErrorDescription }}
              </p>
              <div class="rid-actions">
                <button
                  type="button"
                  class="btn-deco btn-gold"
                  data-testid="reel-index-defer-retry"
                  (click)="retry.emit()"
                >
                  {{ copy().deferredFallback.retryButton }}
                </button>
                <button
                  type="button"
                  class="btn-deco"
                  data-testid="reel-index-defer-reload"
                  (click)="reload.emit()"
                >
                  {{ copy().sectionState.reloadPage }}
                </button>
                <button
                  type="button"
                  class="btn-deco"
                  data-testid="reel-index-defer-close"
                  (click)="closed.emit()"
                >
                  {{ copy().reelIndex.closeDialogButton }}
                </button>
              </div>
            </div>
          } @else {
            <div #deferLoading data-testid="reel-index-defer-loading">
              <p class="section-loading-caption">{{ copy().reelIndex.loadingDialog }}</p>
            </div>
          }
        }
      </div>
    </dialog>
  `,
})
export class ReelIndexDeferModalComponent {
  protected readonly copy = inject(LocaleService).copy;
  private readonly keyboardNav = inject(KeyboardNavigationService);
  private readonly platformId = inject(PLATFORM_ID);

  readonly isError = input.required<boolean>();
  readonly triggerElement = input<HTMLElement | null>(null);

  readonly retry = output<void>();
  readonly reload = output<void>();
  readonly closed = output<void>();

  protected readonly isReelIndexOpen = computed(
    () => this.keyboardNav.isReelIndexOpen?.() ?? false
  );

  private readonly deferDialogRef = viewChild<ElementRef<HTMLDialogElement>>('deferDialog');
  private readonly deferLoadingRef = viewChild<ElementRef<HTMLElement>>('deferLoading');

  readonly isLoadingVisible = computed(() => Boolean(this.deferLoadingRef()));

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      effect((onCleanup) => {
        const dialog = this.deferDialogRef()?.nativeElement;
        if (!dialog) {
          return;
        }
        if (this.isReelIndexOpen()) {
          if (!dialog.open) {
            dialog.showModal?.();
          }
          const ac = new AbortController();
          const opt = { signal: ac.signal };
          const close = () => this.closed.emit();
          dialog.addEventListener(
            'cancel',
            (e) => {
              e.preventDefault();
              close();
            },
            opt
          );
          dialog.addEventListener('click', (e) => e.target === dialog && close(), opt);
          dialog.addEventListener(
            'keydown',
            (e) => !/^(Escape|Tab|k|K)$/.test(e.key) && e.stopPropagation(),
            opt
          );
          onCleanup(() => ac.abort());
        } else if (dialog.open) {
          dialog.close?.();
        }
      });
    }
  }
}
