import {
  afterNextRender,
  Component,
  computed,
  ElementRef,
  Injector,
  inject,
  input,
  model,
} from '@angular/core';

const REDUCED_MOTION_MEDIA_QUERY = '(prefers-reduced-motion: reduce)';
const SCROLL_BOTTOM_CLEARANCE_PX = 16;

@Component({
  selector: 'app-disclosure-panel',
  template: `
    <div class="disclosure-panel" [attr.data-testid]="containerTestId()">
      <button
        type="button"
        class="disclosure-toggle"
        [id]="resolvedToggleId()"
        [attr.aria-expanded]="expanded()"
        [attr.aria-controls]="expanded() ? panelId() : null"
        [attr.data-testid]="toggleTestId()"
        (click)="toggle()"
      >
        <span class="disclosure-heading">
          <span class="disclosure-label">{{ label() }}</span>
          @if (subtitle()) {
            <span class="disclosure-subtitle" data-testid="disclosure-subtitle">{{ subtitle() }}</span>
          }
        </span>
        <svg
          class="disclosure-chevron"
          [class.expanded]="expanded()"
          width="20"
          height="20"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          stroke-width="1.75"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M5 7.5L10 12.5L15 7.5" />
        </svg>
      </button>

      @if (expanded()) {
        <div
          class="disclosure-content"
          [id]="panelId()"
          role="region"
          [attr.aria-labelledby]="resolvedToggleId()"
          [attr.data-testid]="panelTestId()"
        >
          <ng-content />
        </div>
      }
    </div>
  `,
  styles: [
    `
    :host {
      display: block;
    }

    .disclosure-panel {
      --disclosure-gold-border: color-mix(in srgb, var(--color-gold), transparent 35%);
      --disclosure-gold-line: color-mix(in srgb, var(--color-gold), transparent 60%);
      border: 1px solid var(--disclosure-gold-border);
      background: var(--surface-card);
    }

    .disclosure-toggle {
      width: 100%;
      min-height: 44px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.75rem;
      padding: 0.85rem 1.25rem;
      border: 0;
      background: var(--surface-elevated);
      color: var(--ink-primary);
      font-family: var(--font-display);
      font-size: 0.76rem;
      font-weight: 600;
      line-height: 1.35;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      text-align: start;
      cursor: pointer;
      transition:
        background-color var(--transition-fast),
        color var(--transition-fast);

      &:hover {
        background: var(--surface-subtle);
      }

      &[aria-expanded="true"] {
        border-block-end: 1px solid var(--disclosure-gold-line);
      }
    }

    .disclosure-heading {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      min-width: 0;
    }

    .disclosure-label {
      min-width: 0;
    }

    .disclosure-subtitle {
      font-family: var(--font-body);
      font-size: 0.82rem;
      font-weight: 400;
      line-height: 1.45;
      letter-spacing: 0.01em;
      text-transform: none;
      color: var(--ink-secondary);
    }

    .disclosure-chevron {
      width: 20px;
      height: 20px;
      flex-shrink: 0;
      color: var(--color-gold-text);
      transition: transform var(--transition-fast);

      &.expanded {
        transform: rotate(180deg);
      }
    }

    .disclosure-content {
      padding: 1rem 1.25rem;
    }

    @media (prefers-reduced-motion: reduce) {
      .disclosure-toggle,
      .disclosure-chevron {
        transition: none;
        animation: none;
      }

      .disclosure-chevron.expanded {
        transform: rotate(180deg);
      }
    }
    `,
  ],
})
export class DisclosurePanelComponent {
  private readonly elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  readonly label = input.required<string>();
  readonly subtitle = input<string | null>(null);
  readonly panelId = input.required<string>();
  readonly toggleId = input<string | null>(null);
  readonly containerTestId = input<string | null>(null);
  readonly toggleTestId = input<string | null>(null);
  readonly panelTestId = input<string | null>(null);
  readonly expanded = model<boolean>(false);

  readonly resolvedToggleId = computed(() => this.toggleId() ?? `${this.panelId()}-toggle`);

  toggle(): void {
    const nextExpanded = !this.expanded();
    this.expanded.set(nextExpanded);

    if (nextExpanded) {
      afterNextRender(
        () => {
          this.scrollRevealedContentIntoView();
        },
        { injector: this.injector }
      );
    }
  }

  private scrollRevealedContentIntoView(): void {
    if (!this.expanded() || typeof window === 'undefined') {
      return;
    }

    const host = this.elementRef.nativeElement;
    const viewport = host.closest<HTMLElement>('.cinema-screen-viewport');
    if (!viewport || typeof viewport.scrollBy !== 'function') {
      return;
    }

    const panel = host.querySelector<HTMLElement>('.disclosure-panel');
    const content = host.querySelector<HTMLElement>('.disclosure-content');
    if (!panel || !content) {
      return;
    }

    const viewportRect = viewport.getBoundingClientRect();
    const panelRect = panel.getBoundingClientRect();
    const contentRect = content.getBoundingClientRect();

    if (contentRect.bottom <= viewportRect.bottom) {
      return;
    }

    const parsedScrollPaddingTop = Number.parseFloat(
      window.getComputedStyle(viewport).scrollPaddingTop
    );
    const scrollPaddingTop = Number.isFinite(parsedScrollPaddingTop)
      ? Math.max(0, parsedScrollPaddingTop)
      : 0;

    const desiredScroll = contentRect.bottom - viewportRect.bottom + SCROLL_BOTTOM_CLEARANCE_PX;
    const maxScroll = Math.max(0, panelRect.top - (viewportRect.top + scrollPaddingTop));
    const scrollDelta = Math.min(desiredScroll, maxScroll);

    if (scrollDelta <= 0) {
      return;
    }

    const prefersReducedMotion =
      typeof window.matchMedia === 'function' &&
      window.matchMedia(REDUCED_MOTION_MEDIA_QUERY).matches;

    viewport.scrollBy({
      top: scrollDelta,
      behavior: prefersReducedMotion ? 'auto' : 'smooth',
    });
  }
}
