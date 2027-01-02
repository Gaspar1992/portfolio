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

    const candidates = host.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR);
    if (candidates.length === 0) {
      event.preventDefault();
      this.focusHostContainer();
      return;
    }

    const visibilityCache = new Map<HTMLElement, boolean>();
    const active = host.ownerDocument.activeElement;
    const isActiveInsideHost = host.contains(active);

    if (event.shiftKey) {
      if (isActiveInsideHost) {
        const first = this.findFirstFocusable(candidates, host, visibilityCache);
        if (!first) {
          event.preventDefault();
          this.focusHostContainer();
          return;
        }
        if (active !== first) {
          return;
        }
      }

      const last = this.findLastFocusable(candidates, host, visibilityCache);
      event.preventDefault();
      if (last) {
        last.focus();
      } else {
        this.focusHostContainer();
      }
      return;
    }

    if (isActiveInsideHost) {
      const last = this.findLastFocusable(candidates, host, visibilityCache);
      if (!last) {
        event.preventDefault();
        this.focusHostContainer();
        return;
      }
      if (active !== last) {
        return;
      }
    }

    const first = this.findFirstFocusable(candidates, host, visibilityCache);
    event.preventDefault();
    if (first) {
      first.focus();
    } else {
      this.focusHostContainer();
    }
  }

  private findFirstFocusable(
    candidates: NodeListOf<HTMLElement>,
    host: HTMLElement,
    visibilityCache: Map<HTMLElement, boolean>
  ): HTMLElement | null {
    for (let i = 0; i < candidates.length; i += 1) {
      const candidate = candidates[i];
      if (this.isElementVisibleForFocus(candidate, host, visibilityCache)) {
        return candidate;
      }
    }
    return null;
  }

  private findLastFocusable(
    candidates: NodeListOf<HTMLElement>,
    host: HTMLElement,
    visibilityCache: Map<HTMLElement, boolean>
  ): HTMLElement | null {
    for (let i = candidates.length - 1; i >= 0; i -= 1) {
      const candidate = candidates[i];
      if (this.isElementVisibleForFocus(candidate, host, visibilityCache)) {
        return candidate;
      }
    }
    return null;
  }

  private isElementVisibleForFocus(
    element: HTMLElement,
    host: HTMLElement,
    visibilityCache: Map<HTMLElement, boolean>
  ): boolean {
    const visited: HTMLElement[] = [];
    let current: HTMLElement | null = element;
    let isVisible = true;

    while (current) {
      const cached = visibilityCache.get(current);
      if (cached !== undefined) {
        isVisible = cached;
        break;
      }

      visited.push(current);

      if (!this.isNodeVisible(current)) {
        isVisible = false;
        break;
      }

      if (current === host) {
        break;
      }
      current = current.parentElement;
    }

    for (const node of visited) {
      visibilityCache.set(node, isVisible);
    }

    return isVisible;
  }

  private isNodeVisible(element: HTMLElement): boolean {
    if (
      element.hasAttribute('hidden') ||
      element.hasAttribute('inert') ||
      element.getAttribute('aria-hidden') === 'true'
    ) {
      return false;
    }

    if (typeof getComputedStyle === 'function') {
      const style = getComputedStyle(element);
      if (style.display === 'none' || style.visibility === 'hidden') {
        return false;
      }
    }

    return true;
  }

  private focusInitialTarget(): void {
    const target = this.resolveInitialFocusTarget();
    if (target) {
      target.focus();
      return;
    }
    this.focusHostContainer();
  }

  private focusHostContainer(): void {
    const host = this.hostRef.nativeElement;
    if (host.tagName !== 'DIALOG' && !this.overlayTrapFocus()) {
      return;
    }
    if (!host.hasAttribute('tabindex')) {
      host.setAttribute('tabindex', '-1');
    }
    host.focus();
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
