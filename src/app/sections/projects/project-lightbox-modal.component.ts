import { Component, computed, inject, input, output } from '@angular/core';
import {
  type HashParamInput,
  LocaleService,
  type ProfileProjectDecision,
  type ProfileProjectLayer,
  resolveProjectSlug,
} from '@core';
import { ModalDialogComponent } from '@shared/ui/modal-dialog/modal-dialog.component';
import { ProjectAdrPanelComponent } from './project-adr-panel.component';
import {
  type BlueprintNodeSelection,
  type BlueprintVariant,
  ProjectBlueprintComponent,
} from './project-blueprint.component';
import type { PortfolioProject } from './project-link-helpers';

@Component({
  selector: 'app-project-lightbox-modal',
  imports: [ModalDialogComponent, ProjectAdrPanelComponent, ProjectBlueprintComponent],
  template: `
    <app-modal-dialog
      class="projects-diagram-modal"
      [class.projects-diagram-modal--wide]="isInteractive()"
      variant="centered"
      dialogTestId="diagram-lightbox"
      closeButtonTestId="diagram-lightbox-close"
      titleId="diagram-lightbox-title"
      [describedBy]="describedBy()"
      [kicker]="copy().projects.lightboxKicker"
      [title]="project()?.name ?? copy().projects.lightboxFallbackTitle"
      [closeLabel]="copy().projects.lightboxCloseLabel"
      [open]="open()"
      [triggerElement]="triggerElement()"
      [restoreFocusOnClose]="restoreFocusOnClose()"
      (closed)="closed.emit()">
      @if (project(); as modalProject) {
        @if (isInteractive()) {
          <div class="lightbox-blueprint-layout" data-testid="diagram-lightbox-blueprint">
            <app-project-blueprint
              [projectName]="modalProject.name"
              [subtitle]="modalProject.blueprintSubtitle ?? copy().projects.blueprintFallbackSubtitle"
              [variant]="blueprintVariant()"
              [layers]="modalProject.layers ?? []"
              [activeLayerId]="activeLayer()?.id ?? null"
              [activeNode]="activeNode()"
              [executionTrace]="modalProject.executionTrace ?? []"
              [activeTraceStepId]="activeTraceStepId()"
              [expandable]="false"
              [expanded]="true"
              (layerSelected)="layerSelected.emit($event)"
              (nodeSelected)="nodeSelected.emit($event)"
              (traceStepSelected)="traceStepSelected.emit($event)" />

            <div class="lightbox-adr-column">
              <app-project-adr-panel
                [decision]="activeDecision()"
                [decisions]="modalProject.decisions ?? []"
                [layer]="activeLayer()"
                [artifacts]="modalProject.artifacts ?? []"
                [copySectionId]="'projects/' + getProjectSlug(modalProject)"
                [copyHashParams]="adrCopyParams()"
                [copyLabel]="adrCopyLabel()"
                copyButtonTestId="lightbox-adr-copy-link"
                [expanded]="true"
                panelTestId="diagram-lightbox-adr"
                (decisionSelected)="decisionSelected.emit($event)" />

              <div class="lightbox-actions">
                <button
                  type="button"
                  class="btn-deco btn-gold"
                  (click)="discussRequested.emit(modalProject)"
                  data-testid="lightbox-discuss-btn">
                  <span>{{ copy().projects.discussArchitecture }}</span>
                </button>
              </div>
            </div>
          </div>
          <p id="diagram-lightbox-caption" class="lightbox-caption">
            {{ copy().projects.lightboxCaption }}
          </p>
        } @else if (modalProject.preview) {
          <div class="lightbox-media">
            <img
              [src]="previewSrc()"
              [alt]="modalProject.preview.alt"
              [attr.width]="modalProject.preview.width"
              [attr.height]="modalProject.preview.height"
              class="lightbox-diagram"
              [class.diagram-auto-noir]="!modalProject.preview.srcNoir"
              data-testid="diagram-lightbox-image" />
          </div>
          <p id="diagram-lightbox-caption" class="lightbox-caption">
            {{ modalProject.preview.alt }}
          </p>
        }
      }
    </app-modal-dialog>
  `,
  styles: [
    `
    :host {
      display: block;
      --gold-border: color-mix(in srgb, var(--color-gold), transparent 35%);
    }

    .projects-diagram-modal--wide {
      --modal-max-width: 920px;
    }

    .lightbox-blueprint-layout {
      display: grid;
      grid-template-columns: minmax(280px, 5fr) minmax(0, 6fr);
      gap: 1.25rem;
      align-items: start;
    }

    .lightbox-adr-column {
      display: flex;
      flex-direction: column;
      gap: 0.9rem;
    }

    .lightbox-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 0.75rem;
    }

    .lightbox-media {
      display: flex;
      justify-content: center;
      padding: 0.75rem;
      border: 1px solid var(--gold-border);
      background: var(--surface-subtle);
    }

    .lightbox-diagram { display: block; max-width: 100%; max-height: 68vh; height: auto; }
    .lightbox-caption { margin: 0; font-size: 0.85rem; line-height: 1.5; color: var(--ink-secondary); text-align: center; }

    @media (max-width: 760px) {
      .lightbox-blueprint-layout { grid-template-columns: 1fr; }
    }
  `,
  ],
})
export class ProjectLightboxModalComponent {
  readonly copy = inject(LocaleService).copy;

  readonly project = input<PortfolioProject | null>(null);
  readonly open = input.required<boolean>();
  readonly triggerElement = input<HTMLElement | null>(null);
  readonly restoreFocusOnClose = input<boolean>(true);
  readonly activeLayer = input<ProfileProjectLayer | null>(null);
  readonly activeDecision = input<ProfileProjectDecision | null>(null);
  readonly activeNode = input<BlueprintNodeSelection | null>(null);
  readonly activeTraceStepId = input<string | null>(null);
  readonly blueprintVariant = input<BlueprintVariant>('nx-monorepo');
  readonly isInteractive = input<boolean>(false);
  readonly previewSrc = input<string>('');

  readonly closed = output<void>();
  readonly layerSelected = output<string>();
  readonly decisionSelected = output<ProfileProjectDecision>();
  readonly nodeSelected = output<BlueprintNodeSelection | null>();
  readonly traceStepSelected = output<string | null>();
  readonly discussRequested = output<PortfolioProject>();

  readonly describedBy = computed(() => {
    const project = this.project();
    if (!project) return null;
    return project.preview || this.isInteractive() ? 'diagram-lightbox-caption' : null;
  });

  readonly selectedNode = computed(() => {
    const layer = this.activeLayer();
    const selection = this.activeNode();
    if (!layer || !selection || selection.layerId !== layer.id) return null;
    const node = layer.nodes?.[selection.nodeIndex];
    if (!node) return null;
    return { node, nodeIndex: selection.nodeIndex };
  });

  readonly adrCopyParams = computed<HashParamInput | null>(() => {
    const layer = this.activeLayer();
    const adr = this.activeDecision();
    const selected = this.selectedNode();
    const trace = this.activeTraceStepId();
    if (!layer && !adr && !selected && !trace) return null;
    return {
      layer: layer?.id ?? null,
      adr: adr?.code ?? null,
      node: selected ? String(selected.nodeIndex) : null,
      trace: trace ?? null,
    };
  });

  readonly adrCopyLabel = computed<string>(() => {
    const project = this.project();
    if (!project) return '';
    const parts = [project.name];
    const adr = this.activeDecision();
    if (adr) {
      parts.push(adr.code);
    }
    const selected = this.selectedNode();
    if (selected?.node.title) {
      parts.push(selected.node.title);
    }
    return parts.join(' · ');
  });

  getProjectSlug(project: PortfolioProject): string {
    return resolveProjectSlug(project);
  }
}
