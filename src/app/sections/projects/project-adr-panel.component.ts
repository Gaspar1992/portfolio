import { Component, inject, input } from '@angular/core';
import {
  LocaleService,
  type ProfileProjectArtifact,
  type ProfileProjectDecision,
  type ProfileProjectLayer,
} from '@core';

@Component({
  selector: 'app-project-adr-panel',
  template: `
    @if (decision(); as adr) {
      <section
        class="adr-panel"
        [class.adr-panel--expanded]="expanded()"
        aria-live="polite"
        aria-atomic="true"
        [attr.data-testid]="panelTestId()">
        <header class="adr-header">
          <h4 class="adr-title" data-testid="adr-title">
            {{ adr.code }} · {{ adr.title }}
          </h4>
          @if (layer(); as activeLayer) {
            <span class="adr-layer-badge" data-testid="adr-layer-label">
              {{ copy().projects.layerLabelPrefix }}{{ activeLayer.code }}{{ copy().projects.layerSelectedSuffix }}
            </span>
          }
        </header>

        <dl class="adr-details" data-testid="adr-details">
          @if (expanded()) {
            <div class="adr-row">
              <dt>{{ copy().projects.adrContext }}</dt>
              <dd>{{ adr.context }}</dd>
            </div>
          }
          <div class="adr-row">
            <dt>{{ copy().projects.adrDecision }}</dt>
            <dd>{{ adr.decision }}</dd>
          </div>
          <div class="adr-row">
            <dt>{{ copy().projects.adrTradeoff }}</dt>
            <dd>{{ adr.tradeoff }}</dd>
          </div>
          @if (expanded() && adr.alternatives.length > 0) {
            <div class="adr-row">
              <dt>{{ copy().projects.adrAlternatives }}</dt>
              <dd>{{ adr.alternatives.join(' · ') }}</dd>
            </div>
          }
          <div class="adr-row">
            <dt>{{ copy().projects.adrEvidence }}</dt>
            <dd>
              {{ adr.evidence }}
              @if (adr.evidenceUrl) {
                <a
                  [href]="adr.evidenceUrl"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="adr-evidence-link">
                  {{ copy().projects.adrVerifySource }}
                </a>
              }
            </dd>
          </div>
        </dl>

        @if (expanded() && artifacts().length > 0) {
          <div class="adr-artifacts" data-testid="adr-artifacts">
            <h5 class="adr-artifacts-heading">{{ copy().projects.adrArtifactsHeading }}</h5>
            <ul class="adr-artifacts-list" role="list">
              @for (artifact of artifacts(); track artifact.label) {
                <li class="adr-artifact-item">
                  <strong>{{ artifact.label }}:</strong> {{ artifact.summary }}
                  @if (artifact.url) {
                    <a
                      [href]="artifact.url"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="adr-evidence-link">
                      {{ copy().projects.adrOpenArtifact }}<span class="sr-only">: {{ artifact.label }}</span>
                    </a>
                  } @else if (artifact.proofBadge) {
                    <span class="adr-artifact-badge">{{ artifact.proofBadge }}</span>
                  }
                  @if (artifact.specNote) {
                    <code class="adr-artifact-spec">{{ artifact.specNote }}</code>
                  }
                </li>
              }
            </ul>
          </div>
        }
      </section>
    }
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .adr-panel {
        border: 1px solid color-mix(in srgb, var(--color-gold), transparent 35%);
        background: var(--surface-elevated);
        padding: 0.9rem 1rem;
      }

      .adr-panel--expanded {
        height: 100%;
        padding: 1.05rem 1.15rem;
      }

      .adr-header {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        justify-content: space-between;
        gap: 0.4rem 0.75rem;
        padding-bottom: 0.55rem;
        margin-bottom: 0.65rem;
        border-bottom: 1px solid color-mix(in srgb, var(--color-gold), transparent 60%);
      }

      .adr-title {
        margin: 0;
        font-family: var(--font-display);
        font-size: 0.72rem;
        font-weight: 700;
        letter-spacing: 0.14em;
        text-transform: uppercase;
        color: var(--ink-primary);
      }

      .adr-layer-badge {
        font-family: var(--font-display);
        font-size: 0.62rem;
        font-weight: 600;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        color: var(--ink-accent);
      }

      .adr-details {
        margin: 0;
        display: flex;
        flex-direction: column;
        gap: 0.45rem;
        font-size: 0.88rem;
        line-height: 1.5;
        color: var(--ink-secondary);
      }

      .adr-row {
        display: block;

        dt,
        dd {
          display: inline;
          margin: 0;
        }

        dt {
          font-weight: 700;
          color: var(--ink-primary);
          margin-inline-end: 0.35rem;
        }
      }

      .adr-evidence-link {
        margin-inline-start: 0.35rem;
        font-family: var(--font-display);
        font-size: 0.65rem;
        font-weight: 600;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        color: var(--ink-accent);
        text-decoration: underline;
        text-underline-offset: 2px;
      }

      .adr-artifacts {
        margin-top: 0.85rem;
        padding-top: 0.7rem;
        border-top: 1px solid color-mix(in srgb, var(--color-gold), transparent 60%);
      }

      .adr-artifacts-heading {
        margin: 0 0 0.45rem;
        font-family: var(--font-display);
        font-size: 0.64rem;
        font-weight: 700;
        letter-spacing: 0.15em;
        text-transform: uppercase;
        color: var(--ink-accent);
      }

      .adr-artifacts-list {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        font-size: 0.82rem;
        line-height: 1.45;
        color: var(--ink-secondary);
      }

      .adr-artifact-item strong {
        color: var(--ink-primary);
      }

      .adr-artifact-badge {
        margin-inline-start: 0.4rem;
        font-style: italic;
        font-size: 0.76rem;
        color: var(--ink-muted);
      }

      .adr-artifact-spec {
        display: block;
        margin-top: 0.25rem;
        padding: 0.2rem 0.45rem;
        border-left: 2px solid var(--color-gold);
        background: var(--surface-subtle);
        color: var(--ink-primary);
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 0.72rem;
        line-height: 1.4;
        overflow-wrap: anywhere;
      }
    `,
  ],
})
export class ProjectAdrPanelComponent {
  readonly copy = inject(LocaleService).copy;
  readonly decision = input<ProfileProjectDecision | null>(null);
  readonly layer = input<ProfileProjectLayer | null>(null);
  readonly artifacts = input<ReadonlyArray<ProfileProjectArtifact>>([]);
  readonly expanded = input<boolean>(false);
  readonly panelTestId = input<string>('adr-panel');
}
