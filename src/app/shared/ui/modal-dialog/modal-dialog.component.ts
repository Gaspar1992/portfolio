import {
  Component,
  computed,
  DestroyRef,
  type ElementRef,
  effect,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { LocaleService, OverlayFocusDirective } from '@core';
import { ModalScrollLockService } from '../modal-scroll-lock.service';

export type ModalDialogVariant = 'centered' | 'docked-right';

@Component({
  selector: 'app-modal-dialog',
  imports: [OverlayFocusDirective],
  template: `
    <dialog
      #dialogEl
      class="art-deco-modal"
      [class.art-deco-modal--centered]="variant() === 'centered'"
      [class.art-deco-modal--docked-right]="variant() === 'docked-right'"
      [class.visible]="isOpen()"
      [attr.id]="dialogId()"
      [attr.data-testid]="dialogTestId()"
      [attr.aria-labelledby]="titleId()"
      [attr.aria-describedby]="describedBy()"
      [appOverlayFocus]="isOpen"
      [overlayTrigger]="triggerElement()"
      [overlayInitialFocus]="initialFocus() ?? closeBtn"
      [overlayRestoreFocusOnClose]="restoreFocusOnClose()"
      (overlayEscape)="requestClose()"
      (cancel)="onDialogCancel($event)"
      (close)="onDialogClose()"
      (click)="onBackdropClick($event)"
      (keydown)="onDialogKeydown($event)"
    >
      <div #modalFrame class="modal-frame">
        <div class="modal-header">
          <div class="modal-heading">
            @if (kicker()) {
              <span class="modal-kicker">{{ kicker() }}</span>
            }
            <h3
              [id]="titleId()"
              [class]="'modal-title' + (titleClass() ? ' ' + titleClass() : '')"
            >
              {{ title() }}
            </h3>
          </div>

          <button
            #closeBtn
            type="button"
            class="modal-close close-btn"
            [attr.aria-label]="resolvedCloseLabel()"
            [attr.data-testid]="closeButtonTestId()"
            (click)="requestClose()"
          >
            <span class="modal-close-text" aria-hidden="true">{{ copy().modalDialog.closeText }} </span>
            <span class="modal-close-icon" aria-hidden="true">×</span>
          </button>
        </div>

        <div #modalBody class="modal-body">
          <ng-content />
        </div>
      </div>
    </dialog>
  `,
  styles: [
    `
    .art-deco-modal {
      --modal-gold-line: color-mix(in srgb, var(--color-gold), transparent 55%);
      padding: 0;
      border: 2px solid var(--color-gold);
      border-radius: 0;
      background: var(--surface-card);
      color: var(--ink-primary);
      font-family: var(--font-body);
      overflow: hidden;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);

      &[open] {
        display: flex;
        flex-direction: column;
      }

      &::backdrop {
        background: light-dark(rgba(10, 10, 12, 0.65), rgba(4, 4, 6, 0.82));
        backdrop-filter: blur(4px);
      }
    }

    .art-deco-modal--centered {
      margin: auto;
      width: min(92vw, var(--modal-max-width, 760px));
      max-width: min(92vw, var(--modal-max-width, 760px));
      max-height: 92vh;
    }

    .art-deco-modal--docked-right {
      position: fixed;
      top: 50%;
      right: 2rem;
      left: auto;
      bottom: auto;
      margin: 0;
      transform: translateY(-50%);
      width: min(340px, calc(100vw - 4rem));
      max-width: min(340px, calc(100vw - 4rem));
      max-height: calc(100vh - 4rem);
    }

    .modal-frame {
      display: flex;
      flex-direction: column;
      flex: 1 1 auto;
      min-width: 0;
      min-height: 0;
      gap: 1rem;
      padding: 1.25rem 1.4rem 1.4rem;
    }

    .modal-header {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      flex-shrink: 0;
      gap: 0.75rem 1rem;
      padding-bottom: 0.85rem;
      border-bottom: 1px solid var(--modal-gold-line);
    }

    .modal-heading {
      display: flex;
      flex-direction: column;
      flex: 1 1 min(100%, 10rem);
      gap: 0.2rem;
      min-width: 0;
      overflow-wrap: anywhere;
    }

    .modal-kicker {
      font-family: var(--font-display);
      font-size: 0.64rem;
      font-weight: 600;
      letter-spacing: 0.18em;
      text-transform: uppercase;
      color: var(--color-gold-text);
    }

    .modal-title {
      margin: 0;
      font-family: var(--font-display);
      font-size: clamp(0.95rem, 1.8vw, 1.25rem);
      font-weight: 600;
      letter-spacing: 0.14em;
      text-transform: uppercase;
      color: var(--ink-primary);
    }

    .modal-title--diamond {
      display: inline-flex;
      align-items: center;
      gap: 0.65rem;
      color: var(--color-gold-text);

      &::before {
        content: "";
        display: inline-block;
        width: 7px;
        height: 7px;
        flex-shrink: 0;
        background: var(--color-gold);
        transform: rotate(45deg);
      }
    }

    .modal-close {
      min-width: 44px;
      min-height: 44px;
      padding: 0.5rem 0.9rem;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.35em;
      flex-shrink: 0;
      margin-inline-start: auto;
      border: 1px solid var(--color-gold);
      border-radius: 0;
      background: var(--surface-elevated);
      color: var(--ink-primary);
      font-family: var(--font-display);
      font-size: 0.68rem;
      font-weight: 600;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      cursor: pointer;
      transition:
        background-color var(--transition-fast),
        color var(--transition-fast),
        border-color var(--transition-fast);

      &:hover {
        background: var(--accent-gold-fill);
        color: var(--ink-on-accent);
        border-color: var(--accent-gold-strong);
      }

      &:focus-visible {
        outline: var(--focus-ring-width, 3px) solid var(--focus-ring-color, var(--color-gold));
        outline-offset: var(--focus-ring-offset, 3px);
        background: var(--accent-gold-fill);
        color: var(--ink-on-accent);
      }
    }

    .modal-body {
      display: flex;
      flex-direction: column;
      flex: 1 1 auto;
      min-width: 0;
      min-height: 0;
      overflow-y: auto;
      overscroll-behavior: contain;
      gap: 1rem;
    }

    @media (max-width: 768px) {
      .art-deco-modal--docked-right {
        right: min(1rem, 16px);
        left: min(1rem, 16px);
        margin: 0 auto;
        width: min(340px, calc(100vw - 2 * min(1rem, 16px)));
        max-width: min(340px, calc(100vw - 2 * min(1rem, 16px)));
        max-height: calc(100vh - 2 * min(1rem, 16px));
      }
    }

    @media (max-width: 640px) {
      .modal-frame {
        gap: min(0.75rem, 12px);
        padding: min(0.95rem, 16px) min(1rem, 16px) min(1rem, 16px);
      }

      .modal-header {
        align-items: flex-start;
        gap: min(0.5rem, 8px) min(0.75rem, 12px);
        padding-bottom: min(0.65rem, 12px);
      }

      .modal-heading {
        flex: 1 1 min(100%, 185px);
      }

      .modal-close {
        padding: 0.25rem;
        font-size: min(1.25rem, 24px);
        line-height: 1;
        letter-spacing: 0;
      }

      .modal-close-text {
        display: none;
      }
    }

    @media (max-height: 620px) {
      .modal-frame {
        overflow-x: hidden;
        overflow-y: auto;
        overscroll-behavior: contain;
      }

      .modal-body {
        flex: 1 0 auto;
        overflow-y: visible;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .art-deco-modal,
      .art-deco-modal::backdrop,
      .modal-close {
        transition: none;
        animation: none;
      }
    }

    :host-context([data-effects-paused="true"]) {
      .art-deco-modal,
      .art-deco-modal::backdrop,
      .modal-close {
        transition: none;
        animation: none;
      }
    }
    `,
  ],
})
export class ModalDialogComponent {
  private readonly scrollLock = inject(ModalScrollLockService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly localeService = inject(LocaleService);
  private readonly dialogRef = viewChild<ElementRef<HTMLDialogElement>>('dialogEl');
  private readonly modalFrameRef = viewChild<ElementRef<HTMLElement>>('modalFrame');
  private readonly modalBodyRef = viewChild<ElementRef<HTMLElement>>('modalBody');
  private readonly lockOwner = {};
  private hasShownModalForCurrentOpen = false;

  protected readonly copy = this.localeService.copy;

  readonly open = input.required<boolean | (() => boolean)>();
  readonly variant = input<ModalDialogVariant>('centered');
  readonly title = input.required<string>();
  readonly titleId = input.required<string>();
  readonly titleClass = input<string>('');
  readonly kicker = input<string | null>(null);
  readonly dialogId = input<string | null>(null);
  readonly dialogTestId = input<string | null>(null);
  readonly closeButtonTestId = input<string | null>(null);
  readonly describedBy = input<string | null>(null);
  readonly closeLabel = input<string | null>(null);
  readonly triggerElement = input<HTMLElement | null>(null);
  readonly initialFocus = input<HTMLElement | string | null>(null);
  readonly restoreFocusOnClose = input<boolean>(true);
  readonly passthroughKeys = input<readonly string[]>([]);

  readonly closed = output<void>();

  readonly resolvedCloseLabel = computed(
    () => this.closeLabel()?.trim() || this.copy().modalDialog.defaultCloseLabel
  );

  readonly isOpen = computed(() => {
    const value = this.open();
    return typeof value === 'function' ? value() : value;
  });

  constructor() {
    effect(() => {
      const open = this.isOpen();
      const dialog = this.dialogRef()?.nativeElement;

      if (open) {
        this.scrollLock.acquire(this.lockOwner);
        if (dialog && !dialog.open && typeof dialog.showModal === 'function') {
          dialog.showModal();
        }
        const modalFrame = this.modalFrameRef()?.nativeElement;
        if (modalFrame) {
          modalFrame.scrollTop = 0;
        }
        const modalBody = this.modalBodyRef()?.nativeElement;
        if (modalBody) {
          modalBody.scrollTop = 0;
        }
        this.hasShownModalForCurrentOpen = true;
      } else {
        this.hasShownModalForCurrentOpen = false;
        this.scrollLock.release(this.lockOwner);
        if (dialog?.open && typeof dialog.close === 'function') {
          dialog.close();
        }
      }
    });

    this.destroyRef.onDestroy(() => {
      this.scrollLock.release(this.lockOwner);
    });
  }

  requestClose(): void {
    this.closed.emit();
  }

  closeImmediately(blurTrigger = false): void {
    this.hasShownModalForCurrentOpen = false;
    this.scrollLock.release(this.lockOwner);
    const dialog = this.dialogRef()?.nativeElement;
    if (dialog?.open && typeof dialog.close === 'function') {
      dialog.close();
    }

    if (blurTrigger) {
      const trigger = this.triggerElement();
      if (
        trigger &&
        trigger.ownerDocument.activeElement === trigger &&
        typeof trigger.blur === 'function'
      ) {
        trigger.blur();
      }
    }
  }

  onDialogCancel(event: Event): void {
    event.preventDefault();
    this.requestClose();
  }

  onDialogClose(): void {
    const dialog = this.dialogRef()?.nativeElement;
    if (!this.hasShownModalForCurrentOpen || dialog?.open) {
      return;
    }
    this.hasShownModalForCurrentOpen = false;
    if (this.isOpen()) {
      this.requestClose();
    }
  }

  onBackdropClick(event: MouseEvent): void {
    const dialog = this.dialogRef()?.nativeElement;
    if (dialog && event.target === dialog) {
      this.requestClose();
    }
  }

  onDialogKeydown(event: KeyboardEvent): void {
    if (
      event.key !== 'Escape' &&
      event.key !== 'Tab' &&
      !this.passthroughKeys().includes(event.key)
    ) {
      event.stopPropagation();
    }
  }
}
