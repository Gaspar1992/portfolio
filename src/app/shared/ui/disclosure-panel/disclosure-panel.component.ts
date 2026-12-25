import { Component, computed, input, model } from '@angular/core';

@Component({
  selector: 'app-disclosure-panel',
  template: `
    <div class="disclosure-panel" [attr.data-testid]="containerTestId()">
      <button
        type="button"
        class="disclosure-toggle"
        [id]="resolvedToggleId()"
        [attr.aria-expanded]="expanded()"
        [attr.aria-controls]="panelId()"
        [attr.data-testid]="toggleTestId()"
        (click)="toggle()"
      >
        <span class="disclosure-label">{{ label() }}</span>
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

    .disclosure-label {
      min-width: 0;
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
  readonly label = input.required<string>();
  readonly panelId = input.required<string>();
  readonly toggleId = input<string | null>(null);
  readonly containerTestId = input<string | null>(null);
  readonly toggleTestId = input<string | null>(null);
  readonly panelTestId = input<string | null>(null);
  readonly expanded = model<boolean>(false);

  readonly resolvedToggleId = computed(() => this.toggleId() ?? `${this.panelId()}-toggle`);

  toggle(): void {
    this.expanded.update((current) => !current);
  }
}
