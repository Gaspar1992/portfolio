import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { LocaleService, type ProfileProjectArtifact } from '@core';

@Component({
  selector: 'app-project-artifacts-dossier',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (artifacts().length > 0) {
      <section
        class="artifacts-dossier"
        [attr.aria-labelledby]="'artifacts-dossier-title-' + projectId()"
        data-testid="project-artifacts-dossier">
        <header class="artifacts-dossier-header">
          <h4
            class="artifacts-dossier-title"
            [id]="'artifacts-dossier-title-' + projectId()">
            {{ copy().projects.adrArtifactsHeading }}
          </h4>
          <span
            class="artifacts-dossier-badge"
            data-testid="artifacts-dossier-badge">
            {{ hasVerifiedLinks() ? copy().projects.dossierVerifiedBadge : copy().projects.dossierSanitizedBadge }}
          </span>
        </header>

        <ul class="artifacts-dossier-list" role="list">
          @for (artifact of artifacts(); track artifact.label) {
            <li class="artifacts-dossier-item" data-testid="artifact-dossier-item">
              <div class="artifact-item-copy">
                <span class="artifact-item-label">{{ artifact.label }}</span>
                <p class="artifact-item-summary">{{ artifact.summary }}</p>
                @if (artifact.specNote) {
                  <code class="artifact-item-spec" data-testid="artifact-spec-note">{{ artifact.specNote }}</code>
                }
              </div>

              @if (artifact.url) {
                <a
                  [href]="artifact.url"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="artifact-item-link"
                  data-testid="artifact-dossier-link">
                  {{ copy().projects.adrOpenArtifact }}<span class="sr-only">: {{ artifact.label }}</span>
                </a>
              } @else if (artifact.proofBadge) {
                <span
                  class="artifact-item-proof"
                  data-testid="artifact-proof-badge">
                  {{ artifact.proofBadge }}
                </span>
              }
            </li>
          }
        </ul>
      </section>
    }
  `,
  styles: [
    `
      :host {
        display: block;
      }

      .artifacts-dossier {
        border: 1px solid color-mix(in srgb, var(--color-gold), transparent 35%);
        background: var(--surface-elevated);
        padding: 0.75rem 0.9rem;
        box-shadow: var(--shadow-sm);
      }

      .artifacts-dossier-header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
        padding-bottom: 0.5rem;
        border-bottom: 1px solid color-mix(in srgb, var(--color-gold), transparent 60%);
      }

      .artifacts-dossier-title {
        margin: 0;
        font-family: var(--font-display);
        font-size: 0.64rem;
        font-weight: 700;
        line-height: 1.2;
        letter-spacing: 0.16em;
        text-transform: uppercase;
        color: var(--ink-accent);
      }

      .artifacts-dossier-badge {
        font-family: var(--font-display);
        font-size: 0.56rem;
        font-weight: 600;
        line-height: 1;
        letter-spacing: 0.14em;
        text-transform: uppercase;
        color: var(--ink-accent);
        border: 1px solid color-mix(in srgb, var(--color-gold), transparent 35%);
        background: var(--surface-subtle);
        padding: 0.22rem 0.45rem;
      }

      .artifacts-dossier-list {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
      }

      .artifacts-dossier-item {
        display: flex;
        align-items: flex-start;
        justify-content: space-between;
        gap: 0.75rem;
        padding-block: 0.6rem;
      }

      .artifacts-dossier-item:last-child {
        padding-bottom: 0.1rem;
      }

      .artifacts-dossier-item + .artifacts-dossier-item {
        border-top: 1px solid color-mix(in srgb, var(--color-gold), transparent 60%);
      }

      .artifact-item-copy {
        min-width: 0;
        flex: 1;
      }

      .artifact-item-label {
        display: block;
        font-family: var(--font-display);
        font-size: 0.66rem;
        font-weight: 700;
        line-height: 1.3;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: var(--ink-primary);
      }

      .artifact-item-summary {
        margin: 0.2rem 0 0;
        font-size: 0.78rem;
        line-height: 1.45;
        color: var(--ink-secondary);
      }

      .artifact-item-spec {
        display: block;
        margin-top: 0.35rem;
        padding: 0.2rem 0.45rem;
        border-left: 2px solid var(--color-gold);
        background: var(--surface-subtle);
        color: var(--ink-primary);
        font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
        font-size: 0.68rem;
        line-height: 1.4;
        overflow-wrap: anywhere;
      }

      .artifact-item-link {
        flex-shrink: 0;
        align-self: flex-start;
        font-family: var(--font-display);
        font-size: 0.64rem;
        font-weight: 600;
        letter-spacing: 0.1em;
        text-transform: uppercase;
        color: var(--ink-accent);
        text-decoration: underline;
        text-underline-offset: 2px;
        padding-top: 0.05rem;
        transition: color var(--transition-fast);
        &:hover,
        &:focus-visible {
          color: var(--ink-primary);
        }
      }

      .artifact-item-proof {
        flex-shrink: 0;
        align-self: flex-start;
        font-style: italic;
        font-size: 0.72rem;
        line-height: 1.3;
        color: var(--ink-muted);
        padding-top: 0.05rem;
        text-align: right;
      }
    `,
  ],
})
export class ProjectArtifactsDossierComponent {
  readonly copy = inject(LocaleService).copy;
  readonly projectId = input.required<string>();
  readonly artifacts = input<ReadonlyArray<ProfileProjectArtifact>>([]);
  readonly hasVerifiedLinks = computed(() =>
    this.artifacts().some((artifact) => Boolean(artifact.url))
  );
}
