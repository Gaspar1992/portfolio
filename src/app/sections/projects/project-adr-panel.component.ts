import {
  Component,
  computed,
  type ElementRef,
  inject,
  input,
  output,
  signal,
  viewChildren,
} from '@angular/core';
import {
  type HashParamInput,
  LocaleService,
  PrintLifecycleService,
  type ProfileProjectArtifact,
  type ProfileProjectDecision,
  type ProfileProjectLayer,
} from '@core';
import { SectionCopyLinkComponent } from '@layout/section-copy-link/section-copy-link.component';

@Component({
  selector: 'app-project-adr-panel',
  imports: [SectionCopyLinkComponent],
  template: `
    @if (renderedDecisions().length > 0) {
      <section
        class="adr-panel"
        [class.adr-panel--expanded]="expanded()"
        [class.adr-panel--printing]="isPrinting()"
        [attr.data-testid]="panelTestId()">
        @if (hasDecisionSelector() && decision(); as activeAdr) {
          <div
            class="adr-tablist"
            role="tablist"
            [attr.aria-label]="copy().projects.adrSelectorAriaLabel"
            data-testid="adr-tablist">
            @for (item of decisions(); track item.id; let i = $index) {
              @let isSelected = item.id === activeAdr.id;
              <button
                #adrTab
                type="button"
                role="tab"
                class="adr-tab"
                [class.active]="isSelected"
                [id]="tabId(item.id)"
                [attr.aria-selected]="isSelected"
                [attr.aria-controls]="isSelected ? panelContentId(activeAdr) : null"
                [attr.tabindex]="isSelected ? 0 : -1"
                [attr.aria-label]="item.code + ': ' + item.title"
                [attr.title]="item.code + ' · ' + item.title"
                (click)="selectDecision(item)"
                (keydown)="onTabKeydown($event, i)"
                data-testid="adr-tab">
                {{ item.code }}
              </button>
            }
          </div>
          <p
            class="sr-only"
            role="status"
            aria-live="polite"
            aria-atomic="true"
            data-testid="adr-status">{{ selectionStatusAnnouncement() }}</p>
        }

        @for (adr of renderedDecisions(); track adr.id) {
          <div
            class="adr-body"
            [attr.id]="isPrinting() ? null : panelContentId(adr)"
            [attr.role]="!isPrinting() && hasDecisionSelector() ? 'tabpanel' : null"
            [attr.aria-labelledby]="!isPrinting() && hasDecisionSelector() ? tabId(adr.id) : null"
            data-testid="adr-body">
            <header class="adr-header">
              <h4 class="adr-title" data-testid="adr-title">
                {{ adr.code }} · {{ adr.title }}
              </h4>
              <div class="adr-header-actions">
                @if (decisionCounterText(); as counterText) {
                  <span class="adr-counter" data-testid="adr-counter">
                    <span class="sr-only">{{ decisionCounterAriaLabel() }}</span>
                    <span aria-hidden="true">{{ counterText }}</span>
                  </span>
                }
                @if (layer(); as activeLayer) {
                  <span class="adr-layer-badge" data-testid="adr-layer-label">
                    {{ copy().projects.layerLabelPrefix }}{{ activeLayer.code }}{{ copy().projects.layerSelectedSuffix }}
                  </span>
                }
                @if (!isPrinting() && copySectionId(); as sectionId) {
                  <app-section-copy-link
                    [sectionId]="sectionId"
                    [hashParams]="copyHashParams()"
                    [sectionLabel]="resolvedCopyLabel()"
                    [buttonTestId]="copyButtonTestId()" />
                }
              </div>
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
                    <span class="adr-evidence-print-url print-only" data-testid="adr-evidence-print-url">
                      {{ adr.evidenceUrl }}
                    </span>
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
        border: 1px solid var(--border-control-gold);
        background: var(--surface-elevated);
      }

      .adr-panel--expanded {
        height: 100%;
      }

      .adr-tablist {
        display: grid;
        grid-auto-flow: column;
        grid-auto-columns: minmax(0, 1fr);
        border-bottom: 1px solid var(--border-control-gold);
      }

      .adr-tab {
        appearance: none;
        border: 0;
        border-bottom: 2px solid transparent;
        padding: 0.55rem 0.5rem;
        background: var(--surface-elevated);
        color: var(--ink-primary);
        font: 700 0.68rem/1.2 var(--font-display);
        letter-spacing: 0.14em;
        text-transform: uppercase;
        text-align: center;
        cursor: pointer;
        transition: background-color var(--transition-fast), color var(--transition-fast);

        &:hover {
          background: var(--surface-subtle);
        }

        &.active {
          background: var(--surface-inverse);
          color: var(--color-on-dark);
          border-bottom-color: var(--color-gold);
        }

        &:focus-visible {
          outline: var(--focus-ring-width, 3px) solid var(--focus-ring-color, var(--color-gold));
          outline-offset: -3px;
        }
      }

      .adr-tab + .adr-tab {
        border-left: 1px solid var(--border-control-gold);
      }

      .adr-body {
        padding: 0.9rem 1rem;
      }

      .adr-panel--expanded .adr-body {
        padding: 1.05rem 1.15rem;
      }

      .adr-header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.4rem 0.75rem;
        padding-bottom: 0.55rem;
        margin-bottom: 0.65rem;
        border-bottom: 1px solid color-mix(in srgb, var(--color-gold), transparent 60%);
      }

      .adr-header-actions {
        display: inline-flex;
        align-items: center;
        flex-wrap: wrap;
        gap: 0.5rem;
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

      .adr-counter,
      .adr-layer-badge {
        font-family: var(--font-display);
        font-size: 0.62rem;
        font-weight: 600;
        letter-spacing: 0.12em;
        text-transform: uppercase;
        white-space: nowrap;
      }

      .adr-counter {
        color: var(--ink-muted);
      }

      .adr-layer-badge {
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

      @media (max-width: 1024px), (pointer: coarse) {
        .adr-tab {
          min-width: var(--touch-target-min, 44px);
          min-height: var(--touch-target-min, 44px);
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .adr-tab {
          transition: none;
        }
      }
    `,
  ],
})
export class ProjectAdrPanelComponent {
  private readonly printLifecycle = inject(PrintLifecycleService);
  readonly copy = inject(LocaleService).copy;
  readonly decision = input<ProfileProjectDecision | null>(null);
  readonly decisions = input<ReadonlyArray<ProfileProjectDecision>>([]);
  readonly layer = input<ProfileProjectLayer | null>(null);
  readonly artifacts = input<ReadonlyArray<ProfileProjectArtifact>>([]);
  readonly expanded = input<boolean>(false);
  readonly isPrintingInput = input<boolean | null>(null, { alias: 'isPrinting' });
  readonly isPrinting = computed(() => this.isPrintingInput() ?? this.printLifecycle.isPrinting());
  readonly panelTestId = input<string>('adr-panel');
  readonly copySectionId = input<string | null>(null);
  readonly copyHashParams = input<HashParamInput | null>(null);
  readonly copyLabel = input<string | null>(null);
  readonly copyButtonTestId = input<string>('adr-copy-link');

  readonly decisionSelected = output<ProfileProjectDecision>();

  private readonly tabButtons = viewChildren<ElementRef<HTMLButtonElement>>('adrTab');
  private readonly announcedDecisionId = signal<string | null>(null);

  readonly hasDecisionSelector = computed(() => this.decisions().length > 1);

  readonly renderedDecisions = computed<ReadonlyArray<ProfileProjectDecision>>(() => {
    if (this.isPrinting()) {
      const list = this.decisions();
      if (list.length > 0) return list;
    }
    const active = this.decision();
    return active ? [active] : [];
  });

  readonly activeDecisionIndex = computed(() => {
    const active = this.decision();
    if (!active) return -1;
    return this.decisions().findIndex((item) => item.id === active.id);
  });

  readonly decisionCounterText = computed<string | null>(() => {
    const total = this.decisions().length;
    const index = this.activeDecisionIndex();
    if (total <= 1 || index < 0) return null;
    return `${index + 1} / ${total}`;
  });

  readonly decisionCounterAriaLabel = computed<string>(() =>
    this.formatCounterAriaLabel(this.activeDecisionIndex(), this.decisions().length)
  );

  readonly selectionStatusAnnouncement = computed<string>(() => {
    const announcedId = this.announcedDecisionId();
    if (!announcedId || !this.hasDecisionSelector()) return '';
    const items = this.decisions();
    const index = items.findIndex((item) => item.id === announcedId);
    if (index < 0) return '';
    const announced = items[index];
    const counter = this.formatCounterAriaLabel(index, items.length);
    return `${announced.code}: ${announced.title}. ${counter}`;
  });

  readonly resolvedCopyLabel = computed(() => {
    const custom = this.copyLabel()?.trim();
    if (custom) return custom;
    const adr = this.decision();
    return adr ? `${adr.code} · ${adr.title}` : this.copy().projects.title;
  });

  private formatCounterAriaLabel(index: number, total: number): string {
    if (total <= 1 || index < 0) return '';
    const t = this.copy().projects;
    return `${t.adrCounterAriaPrefix}${index + 1}${t.adrCounterAriaOf}${total}`;
  }

  tabId(decisionId: string): string {
    return `${this.panelTestId()}-tab-${decisionId}`;
  }

  panelContentId(adr: ProfileProjectDecision): string {
    return `${this.panelTestId()}-content-${adr.id}`;
  }

  selectDecision(decision: ProfileProjectDecision, focusTab = false): void {
    this.announcedDecisionId.set(decision.id);
    this.decisionSelected.emit(decision);
    if (focusTab) {
      const targetIndex = this.decisions().findIndex((item) => item.id === decision.id);
      if (targetIndex >= 0) {
        queueMicrotask(() => {
          this.tabButtons()[targetIndex]?.nativeElement.focus();
        });
      }
    }
  }

  onTabKeydown(event: KeyboardEvent, index: number): void {
    const items = this.decisions();
    const count = items.length;
    if (count <= 1) return;

    let targetIndex: number | null = null;
    if (event.key === 'ArrowRight') {
      targetIndex = (index + 1) % count;
    } else if (event.key === 'ArrowLeft') {
      targetIndex = (index - 1 + count) % count;
    } else if (event.key === 'Home') {
      targetIndex = 0;
    } else if (event.key === 'End') {
      targetIndex = count - 1;
    }

    if (targetIndex !== null) {
      event.preventDefault();
      event.stopPropagation();
      const target = items[targetIndex];
      if (target) {
        this.selectDecision(target, true);
      }
    }
  }
}
