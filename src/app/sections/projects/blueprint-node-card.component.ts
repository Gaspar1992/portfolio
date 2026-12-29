import { Component, inject, input, output } from '@angular/core';
import { type HashParamInput, LocaleService, type ProfileProjectBlueprintNode } from '@core';
import { SectionCopyLinkComponent } from '@layout/section-copy-link/section-copy-link.component';

@Component({
  selector: 'app-blueprint-node-card',
  imports: [SectionCopyLinkComponent],
  template: `
    <div
      class="blueprint-node-card"
      data-testid="blueprint-node-card">
      <div class="blueprint-node-header">
        <p class="blueprint-node-heading" data-testid="blueprint-node-title">
          <span>{{ node().title }}</span>
          @if (node().role) {
            <span class="blueprint-node-sep" aria-hidden="true">·</span>
            <span class="blueprint-node-role" data-testid="blueprint-node-role">{{ node().role }}</span>
          }
        </p>
        <div class="blueprint-node-actions">
          @if (copySectionId(); as sectionId) {
            <app-section-copy-link
              [sectionId]="sectionId"
              [hashParams]="copyHashParams()"
              [sectionLabel]="copyLabel()"
              [buttonTestId]="copyButtonTestId()" />
          }
          <button
            type="button"
            class="blueprint-node-close"
            [attr.aria-label]="copy().projects.closeSubnodeLabel"
            (click)="closed.emit()"
            data-testid="blueprint-node-close">
            <span aria-hidden="true">×</span>
          </button>
        </div>
      </div>
      @if (node().detail || node().subtitle) {
        <p class="blueprint-node-detail" data-testid="blueprint-node-detail">
          {{ node().detail || node().subtitle }}
        </p>
      }
    </div>
  `,
  styles: [
    `
      :host { display: block; }

      .blueprint-node-card {
        margin-top: 0.45rem;
        padding: 0.55rem 0.65rem;
        border: 1px solid color-mix(in srgb, var(--color-gold), transparent 35%);
        border-left: 3px solid var(--accent-gold-strong);
        background: var(--surface-card);
      }

      .blueprint-node-header {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 0.5rem;
      }

      .blueprint-node-heading {
        margin: 0;
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        gap: 0.35rem;
        font-family: var(--font-display);
        font-size: 0.66rem;
        font-weight: 700;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        color: var(--ink-primary);
      }

      .blueprint-node-sep { color: var(--color-gold); }
      .blueprint-node-role { color: var(--ink-accent); font-weight: 600; }

      .blueprint-node-detail {
        margin: 0.35rem 0 0;
        font-size: 0.8rem;
        line-height: 1.45;
        color: var(--ink-secondary);
      }

      .blueprint-node-actions {
        display: inline-flex;
        align-items: center;
        gap: 0.4rem;
        flex-shrink: 0;
      }

      .blueprint-node-close {
        flex-shrink: 0;
        min-width: 1.625rem;
        min-height: 1.625rem;
        width: 1.625rem;
        height: 1.625rem;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 0;
        border: 1px solid var(--border-control-gold);
        background: transparent;
        color: var(--ink-primary);
        font-size: 0.9rem;
        line-height: 1;
        cursor: pointer;
        transition: background-color var(--transition-fast), color var(--transition-fast), border-color var(--transition-fast);

        &:hover,
        &:focus-visible {
          background: var(--accent-gold-fill);
          color: var(--ink-on-accent);
          border-color: var(--accent-gold-strong);
        }
      }

      @media (max-width: 1024px), (pointer: coarse) {
        .blueprint-node-actions {
        display: inline-flex;
        align-items: center;
        gap: 0.4rem;
        flex-shrink: 0;
      }

      .blueprint-node-close {
          min-width: var(--touch-target-min, 44px);
          min-height: var(--touch-target-min, 44px);
          width: var(--touch-target-min, 44px);
          height: var(--touch-target-min, 44px);
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .blueprint-node-actions {
        display: inline-flex;
        align-items: center;
        gap: 0.4rem;
        flex-shrink: 0;
      }

      .blueprint-node-close { transition: none; }
      }
    `,
  ],
})
export class BlueprintNodeCardComponent {
  readonly copy = inject(LocaleService).copy;
  readonly node = input.required<ProfileProjectBlueprintNode>();
  readonly copySectionId = input<string | null>(null);
  readonly copyHashParams = input<HashParamInput | null>(null);
  readonly copyLabel = input<string>('');
  readonly copyButtonTestId = input<string>('blueprint-node-copy-link');
  readonly closed = output<void>();
}
