import {
  afterRenderEffect,
  computed,
  Directive,
  ElementRef,
  inject,
  input,
  output,
} from '@angular/core';

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

@Directive({
  selector: '[appOverlayFocus]',
  host: {
    '(window:keydown.escape)': 'onEscapeKey($event)',
    '(keydown.tab)': 'onTabKey($event)',
    '(keydown.shift.tab)': 'onTabKey($event)',
  },
})
export class OverlayFocusDirective {
  private readonly hostRef = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly appOverlayFocus = input.required<boolean | (() => boolean)>();
  readonly overlayTrigger = input<HTMLElement | null>(null);
  readonly overlayInitialFocus = input<HTMLElement | string | null>(null);
  readonly overlayRestoreFocusOnClose = input<boolean>(true);
  readonly overlayTrapFocus = input<boolean>(false);
  readonly overlayEscape = output<void>();

  private readonly isOpen = computed(() => {
    const value = this.appOverlayFocus();
    return typeof value === 'function' ? value() : value;
  });

  private wasOpen = false;
  private dismissedByEscape = false;

  constructor() {
    afterRenderEffect(() => {
      const open = this.isOpen();

      if (open && !this.wasOpen) {
        this.wasOpen = true;
        this.dismissedByEscape = false;
        this.focusInitialTarget();
      } else if (!open && this.wasOpen) {
        this.wasOpen = false;
        const shouldRestore = this.overlayRestoreFocusOnClose() || this.dismissedByEscape;
        this.dismissedByEscape = false;

        if (shouldRestore) {
          this.restoreTriggerFocus();
        }
      }
    });
  }

  onEscapeKey(event: Event): void {
    if (!this.isOpen()) {
      return;
    }

    event.preventDefault();
    this.dismissedByEscape = true;
    this.overlayEscape.emit();
  }

  onTabKey(event: Event): void {
    if (!this.isOpen() || !(event instanceof KeyboardEvent)) {
      return;
    }

    const host = this.hostRef.nativeElement;
    if (host.tagName !== 'DIALOG' && !this.overlayTrapFocus()) {
      return;
    }

    const focusables = Array.from(host.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)).filter(
      (element) => this.isElementVisibleForFocus(element, host)
    );
    if (focusables.length === 0) {
      return;
    }

    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    const active = host.ownerDocument.activeElement;

    if (event.shiftKey && (active === first || !host.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (active === last || !host.contains(active))) {
      event.preventDefault();
      first.focus();
    }
  }

  private isElementVisibleForFocus(element: HTMLElement, host: HTMLElement): boolean {
    let current: HTMLElement | null = element;
    while (current) {
      if (
        current.hasAttribute('hidden') ||
        current.hasAttribute('inert') ||
        current.getAttribute('aria-hidden') === 'true'
      ) {
        return false;
      }

      if (typeof getComputedStyle === 'function') {
        const style = getComputedStyle(current);
        if (style.display === 'none' || style.visibility === 'hidden') {
          return false;
        }
      }

      if (current === host) {
        break;
      }
      current = current.parentElement;
    }

    return true;
  }

  private focusInitialTarget(): void {
    const target = this.resolveInitialFocusTarget();
    if (target) {
      target.focus();
    }
  }

  private resolveInitialFocusTarget(): HTMLElement | null {
    const initialFocus = this.overlayInitialFocus();
    if (!initialFocus) {
      return null;
    }

    if (typeof initialFocus === 'string') {
      return this.hostRef.nativeElement.querySelector<HTMLElement>(initialFocus);
    }

    return initialFocus;
  }

  private restoreTriggerFocus(): void {
    const trigger = this.overlayTrigger();
    if (trigger?.isConnected) {
      trigger.focus();
    }
  }
}
