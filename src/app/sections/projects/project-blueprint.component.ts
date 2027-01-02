import {
  Component,
  computed,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  input,
  output,
  signal,
  viewChildren,
} from '@angular/core';
import {
  LocaleService,
  type ProfileProjectBlueprintNode,
  type ProfileProjectLayer,
  type ProfileProjectTraceStep,
  ViewModeService,
} from '@core';
import {
  DeferredRetryOutletComponent,
  DeferredViewRetry,
} from '@shared/ui/deferred-view-fallback/deferred-chunk-retry';
import { DeferredViewFallbackComponent } from '@shared/ui/deferred-view-fallback/deferred-view-fallback.component';
import { BlueprintFooterComponent } from './blueprint-footer.component';
import { BlueprintNodeCardComponent } from './blueprint-node-card.component';
import { BlueprintTraceBarComponent } from './blueprint-trace-bar.component';

export type BlueprintVariant = 'worker-sandbox' | 'nx-monorepo' | 'agentic-mcp';

export interface BlueprintNodeSelection {
  layerId: string;
  nodeIndex: number;
}

@Component({
  selector: 'app-project-blueprint',
  imports: [
    BlueprintFooterComponent,
    BlueprintNodeCardComponent,
    BlueprintTraceBarComponent,
    DeferredRetryOutletComponent,
    DeferredViewFallbackComponent,
  ],
  template: `
    <div
      class="blueprint-shell"
      [class.blueprint-shell--expanded]="expanded()"
      data-testid="project-blueprint"
      [attr.data-variant]="variant()"
      [attr.data-effects-paused]="effectsPaused()">
      <svg
        class="blueprint-svg"
        viewBox="0 0 460 476"
        role="group"
        [attr.aria-label]="projectName() + copy().projects.blueprintSvgAriaSuffix"
        data-testid="blueprint-svg">
        <title>{{ projectName() }} — {{ resolvedSubtitle() }}</title>

        <!-- Art Deco double frame -->
        <rect x="2" y="2" width="456" height="472" class="bp-frame-outer" />
        <rect x="9" y="9" width="442" height="458" class="bp-frame-inner" />

        <!-- Subtle corner ornaments -->
        <path d="M16 26 L16 16 L26 16" class="bp-corner" />
        <path d="M434 16 L444 16 L444 26" class="bp-corner" />
        <path d="M16 450 L16 460 L26 460" class="bp-corner" />
        <path d="M434 460 L444 460 L444 450" class="bp-corner" />

        <!-- Blueprint Header -->
        <text x="230" y="42" text-anchor="middle" class="bp-title">
          {{ projectName() }}
        </text>
        <text x="230" y="61" text-anchor="middle" class="bp-subtitle">
          {{ resolvedSubtitle() }}
        </text>
        <line x1="32" y1="76" x2="428" y2="76" class="bp-divider" />

        <!-- Topology-specific connectors between layers -->
        @if (variant() === 'worker-sandbox') {
          <!-- Bidirectional postMessage channel between Layer 1 and Layer 2 -->
          <line
            x1="216"
            y1="184"
            x2="216"
            y2="212"
            class="bp-connector bp-connector--dashed"
            data-flow-channel="upper"
            [class.is-flow-active]="isUpperFlowActive()"
            [class.is-flow-dimmed]="isUpperFlowDimmed()" />
          <path
            d="M212 206 L216 212 L220 206"
            class="bp-arrow"
            data-flow-channel="upper"
            [class.is-flow-active]="isUpperFlowActive()"
            [class.is-flow-dimmed]="isUpperFlowDimmed()" />
          <line
            x1="244"
            y1="212"
            x2="244"
            y2="184"
            class="bp-connector"
            data-flow-channel="upper"
            [class.is-flow-active]="isUpperFlowActive()"
            [class.is-flow-dimmed]="isUpperFlowDimmed()" />
          <path
            d="M240 190 L244 184 L248 190"
            class="bp-arrow"
            data-flow-channel="upper"
            [class.is-flow-active]="isUpperFlowActive()"
            [class.is-flow-dimmed]="isUpperFlowDimmed()" />
          <!-- Branching channel from Layer 2 to Layer 3 -->
          <line
            x1="230"
            y1="306"
            x2="230"
            y2="322"
            class="bp-connector"
            data-flow-channel="lower"
            [class.is-flow-active]="isLowerFlowActive()"
            [class.is-flow-dimmed]="isLowerFlowDimmed()" />
          <line
            x1="138"
            y1="322"
            x2="322"
            y2="322"
            class="bp-connector"
            data-flow-channel="lower"
            [class.is-flow-active]="isLowerFlowActive()"
            [class.is-flow-dimmed]="isLowerFlowDimmed()" />
          <line
            x1="138"
            y1="322"
            x2="138"
            y2="338"
            class="bp-connector"
            data-flow-channel="lower"
            [class.is-flow-active]="isLowerFlowActive()"
            [class.is-flow-dimmed]="isLowerFlowDimmed()" />
          <line
            x1="322"
            y1="322"
            x2="322"
            y2="338"
            class="bp-connector"
            data-flow-channel="lower"
            [class.is-flow-active]="isLowerFlowActive()"
            [class.is-flow-dimmed]="isLowerFlowDimmed()" />
          <path
            d="M134 332 L138 338 L142 332"
            class="bp-arrow"
            data-flow-channel="lower"
            [class.is-flow-active]="isLowerFlowActive()"
            [class.is-flow-dimmed]="isLowerFlowDimmed()" />
          <path
            d="M318 332 L322 338 L326 332"
            class="bp-arrow"
            data-flow-channel="lower"
            [class.is-flow-active]="isLowerFlowActive()"
            [class.is-flow-dimmed]="isLowerFlowDimmed()" />
        } @else if (variant() === 'agentic-mcp') {
          <!-- Converging skills bus into MCP hub -->
          <line
            x1="138"
            y1="184"
            x2="138"
            y2="198"
            class="bp-connector"
            data-flow-channel="upper"
            [class.is-flow-active]="isUpperFlowActive()"
            [class.is-flow-dimmed]="isUpperFlowDimmed()" />
          <line
            x1="322"
            y1="184"
            x2="322"
            y2="198"
            class="bp-connector"
            data-flow-channel="upper"
            [class.is-flow-active]="isUpperFlowActive()"
            [class.is-flow-dimmed]="isUpperFlowDimmed()" />
          <line
            x1="138"
            y1="198"
            x2="322"
            y2="198"
            class="bp-connector"
            data-flow-channel="upper"
            [class.is-flow-active]="isUpperFlowActive()"
            [class.is-flow-dimmed]="isUpperFlowDimmed()" />
          <line
            x1="230"
            y1="198"
            x2="230"
            y2="214"
            class="bp-connector"
            data-flow-channel="upper"
            [class.is-flow-active]="isUpperFlowActive()"
            [class.is-flow-dimmed]="isUpperFlowDimmed()" />
          <path
            d="M226 208 L230 214 L234 208"
            class="bp-arrow"
            data-flow-channel="upper"
            [class.is-flow-active]="isUpperFlowActive()"
            [class.is-flow-dimmed]="isUpperFlowDimmed()" />
          <!-- Hub-to-subagent gated fanout -->
          <line
            x1="230"
            y1="306"
            x2="230"
            y2="320"
            class="bp-connector"
            data-flow-channel="lower"
            [class.is-flow-active]="isLowerFlowActive()"
            [class.is-flow-dimmed]="isLowerFlowDimmed()" />
          <polygon
            points="230,316 235,321 230,326 225,321"
            class="bp-diamond"
            data-flow-channel="lower"
            [class.is-flow-active]="isLowerFlowActive()"
            [class.is-flow-dimmed]="isLowerFlowDimmed()" />
          <line
            x1="138"
            y1="321"
            x2="322"
            y2="321"
            class="bp-connector bp-connector--dashed"
            data-flow-channel="lower"
            [class.is-flow-active]="isLowerFlowActive()"
            [class.is-flow-dimmed]="isLowerFlowDimmed()" />
          <line
            x1="138"
            y1="321"
            x2="138"
            y2="338"
            class="bp-connector"
            data-flow-channel="lower"
            [class.is-flow-active]="isLowerFlowActive()"
            [class.is-flow-dimmed]="isLowerFlowDimmed()" />
          <line
            x1="322"
            y1="321"
            x2="322"
            y2="338"
            class="bp-connector"
            data-flow-channel="lower"
            [class.is-flow-active]="isLowerFlowActive()"
            [class.is-flow-dimmed]="isLowerFlowDimmed()" />
          <path
            d="M134 332 L138 338 L142 332"
            class="bp-arrow"
            data-flow-channel="lower"
            [class.is-flow-active]="isLowerFlowActive()"
            [class.is-flow-dimmed]="isLowerFlowDimmed()" />
          <path
            d="M318 332 L322 338 L326 332"
            class="bp-arrow"
            data-flow-channel="lower"
            [class.is-flow-active]="isLowerFlowActive()"
            [class.is-flow-dimmed]="isLowerFlowDimmed()" />
        } @else {
          <!-- Nx Monorepo clean vertical dependency flow -->
          <line
            x1="230"
            y1="184"
            x2="230"
            y2="212"
            class="bp-connector"
            data-flow-channel="upper"
            [class.is-flow-active]="isUpperFlowActive()"
            [class.is-flow-dimmed]="isUpperFlowDimmed()" />
          <path
            d="M225 206 L230 213 L235 206"
            class="bp-arrow"
            data-flow-channel="upper"
            [class.is-flow-active]="isUpperFlowActive()"
            [class.is-flow-dimmed]="isUpperFlowDimmed()" />
          <line
            x1="230"
            y1="306"
            x2="230"
            y2="336"
            class="bp-connector"
            data-flow-channel="lower"
            [class.is-flow-active]="isLowerFlowActive()"
            [class.is-flow-dimmed]="isLowerFlowDimmed()" />
          <path
            d="M225 330 L230 337 L235 330"
            class="bp-arrow"
            data-flow-channel="lower"
            [class.is-flow-active]="isLowerFlowActive()"
            [class.is-flow-dimmed]="isLowerFlowDimmed()" />
        }

        <!-- Interactive Architecture Layers -->
        @for (layer of sortedLayers(); track layer.id; let i = $index) {
          <g
            #layerNode
            role="button"
            tabindex="0"
            class="bp-layer"
            [class.is-active]="activeLayerId() === layer.id"
            [attr.aria-pressed]="activeLayerId() === layer.id"
            [attr.aria-label]="getLayerAriaLabel(layer, i)"
            [attr.data-layer-id]="layer.id"
            data-testid="blueprint-layer"
            (click)="selectLayer(layer.id)"
            (keydown)="onLayerKeydown($event, i)">
            @if (i === 0) {
              <!-- Layer 1 Container -->
              <rect x="36" y="96" width="388" height="88" class="bp-layer-box" />
              @if (!layer.nodes || layer.nodes.length < 2) {
                <text x="230" y="134" text-anchor="middle" class="bp-layer-title">
                  {{ layer.code }} · {{ layer.title }}
                </text>
                <text x="230" y="155" text-anchor="middle" class="bp-layer-sub">
                  {{ layer.subtitle }}
                </text>
              }
              <!-- Numbered Pin 1 -->
              <circle cx="424" cy="96" r="12" class="bp-pin-circle" />
              <text x="424" y="100" text-anchor="middle" class="bp-pin-text">{{ layer.order }}</text>
            } @else if (i === 1) {
              <!-- Layer 2 Central Hero Band -->
              @if (variant() === 'agentic-mcp') {
                <!-- Art Deco beveled octagon for MCP Hub -->
                <polygon
                  points="52,216 408,216 424,232 424,290 408,306 52,306 36,290 36,232"
                  class="bp-layer-box" />
              } @else {
                <rect x="36" y="216" width="388" height="90" class="bp-layer-box" />
              }

              @if (variant() === 'worker-sandbox') {
                <!-- Sandbox isolation inner dashed perimeter -->
                <rect x="44" y="224" width="372" height="74" class="bp-sandbox-inner" />
                <polygon
                  points="58,261 65,254 72,261 65,268"
                  class="bp-diamond"
                  [class.is-flow-active]="isSandboxMarkerActive()"
                  [class.is-flow-dimmed]="isSandboxMarkerDimmed()" />
                <polygon
                  points="388,261 395,254 402,261 395,268"
                  class="bp-diamond"
                  [class.is-flow-active]="isSandboxMarkerActive()"
                  [class.is-flow-dimmed]="isSandboxMarkerDimmed()" />
              }

              <text x="230" y="254" text-anchor="middle" class="bp-layer-title">
                {{ layer.code }} · {{ layer.title }}
              </text>
              <text x="230" y="276" text-anchor="middle" class="bp-layer-sub">
                {{ layer.subtitle }}
              </text>

              <!-- Numbered Pin 2 -->
              <circle cx="424" cy="216" r="12" class="bp-pin-circle" />
              <text x="424" y="220" text-anchor="middle" class="bp-pin-text">{{ layer.order }}</text>
            } @else {
              <!-- Layer 3 Foundation Container -->
              <rect x="36" y="340" width="388" height="88" class="bp-layer-box" />
              @if (!layer.nodes || layer.nodes.length < 2) {
                <text x="230" y="378" text-anchor="middle" class="bp-layer-title">
                  {{ layer.code }} · {{ layer.title }}
                </text>
                <text x="230" y="399" text-anchor="middle" class="bp-layer-sub">
                  {{ layer.subtitle }}
                </text>
              }
              <!-- Numbered Pin 3 -->
              <circle cx="424" cy="340" r="12" class="bp-pin-circle" />
              <text x="424" y="344" text-anchor="middle" class="bp-pin-text">{{ layer.order }}</text>
            }
          </g>

          <!-- Interactive Sibling Subnodes (painted above layer box, avoiding nested interactive roles) -->
          @if (i === 0 && layer.nodes && layer.nodes.length >= 2) {
            <g
              #subnodeNode
              role="button"
              tabindex="0"
              class="bp-subnode"
              [class.is-layer-active]="activeLayerId() === layer.id"
              [class.is-active]="isSubnodeActive(layer.id, 0)"
              [attr.aria-pressed]="isSubnodeActive(layer.id, 0)"
              [attr.aria-label]="getSubnodeAriaLabel(layer.nodes[0])"
              [attr.data-layer-id]="layer.id"
              data-node-index="0"
              data-testid="blueprint-subnode"
              (click)="selectNode($event, layer.id, 0)"
              (keydown)="onSubnodeKeydown($event, layer.id, 0)">
              <rect x="50" y="110" width="172" height="60" class="bp-subbox" />
              <text x="136" y="136" text-anchor="middle" class="bp-node-title">
                {{ layer.nodes[0].title }}
              </text>
              @if (layer.nodes[0].subtitle) {
                <text x="136" y="155" text-anchor="middle" class="bp-node-sub">
                  {{ layer.nodes[0].subtitle }}
                </text>
              }
            </g>

            <g
              #subnodeNode
              role="button"
              tabindex="0"
              class="bp-subnode"
              [class.is-layer-active]="activeLayerId() === layer.id"
              [class.is-active]="isSubnodeActive(layer.id, 1)"
              [attr.aria-pressed]="isSubnodeActive(layer.id, 1)"
              [attr.aria-label]="getSubnodeAriaLabel(layer.nodes[1])"
              [attr.data-layer-id]="layer.id"
              data-node-index="1"
              data-testid="blueprint-subnode"
              (click)="selectNode($event, layer.id, 1)"
              (keydown)="onSubnodeKeydown($event, layer.id, 1)">
              <rect x="238" y="110" width="172" height="60" class="bp-subbox" />
              <text x="324" y="136" text-anchor="middle" class="bp-node-title">
                {{ layer.nodes[1].title }}
              </text>
              @if (layer.nodes[1].subtitle) {
                <text x="324" y="155" text-anchor="middle" class="bp-node-sub">
                  {{ layer.nodes[1].subtitle }}
                </text>
              }
            </g>
          } @else if (i === 2 && layer.nodes && layer.nodes.length >= 2) {
            <g
              #subnodeNode
              role="button"
              tabindex="0"
              class="bp-subnode"
              [class.is-layer-active]="activeLayerId() === layer.id"
              [class.is-active]="isSubnodeActive(layer.id, 0)"
              [attr.aria-pressed]="isSubnodeActive(layer.id, 0)"
              [attr.aria-label]="getSubnodeAriaLabel(layer.nodes[0])"
              [attr.data-layer-id]="layer.id"
              data-node-index="0"
              data-testid="blueprint-subnode"
              (click)="selectNode($event, layer.id, 0)"
              (keydown)="onSubnodeKeydown($event, layer.id, 0)">
              <rect x="50" y="354" width="172" height="60" class="bp-subbox" />
              <text
                x="136"
                [attr.y]="layer.nodes[0].subtitle ? 380 : 388"
                text-anchor="middle"
                class="bp-node-title bp-node-title--compact">
                {{ layer.nodes[0].title }}
              </text>
              @if (layer.nodes[0].subtitle) {
                <text x="136" y="399" text-anchor="middle" class="bp-node-sub">
                  {{ layer.nodes[0].subtitle }}
                </text>
              }
            </g>

            <g
              #subnodeNode
              role="button"
              tabindex="0"
              class="bp-subnode"
              [class.is-layer-active]="activeLayerId() === layer.id"
              [class.is-active]="isSubnodeActive(layer.id, 1)"
              [attr.aria-pressed]="isSubnodeActive(layer.id, 1)"
              [attr.aria-label]="getSubnodeAriaLabel(layer.nodes[1])"
              [attr.data-layer-id]="layer.id"
              data-node-index="1"
              data-testid="blueprint-subnode"
              (click)="selectNode($event, layer.id, 1)"
              (keydown)="onSubnodeKeydown($event, layer.id, 1)">
              <rect x="238" y="354" width="172" height="60" class="bp-subbox" />
              <text
                x="324"
                [attr.y]="layer.nodes[1].subtitle ? 380 : 388"
                text-anchor="middle"
                class="bp-node-title bp-node-title--compact">
                {{ layer.nodes[1].title }}
              </text>
              @if (layer.nodes[1].subtitle) {
                <text x="324" y="399" text-anchor="middle" class="bp-node-sub">
                  {{ layer.nodes[1].subtitle }}
                </text>
              }
            </g>
          }
        }

        <line x1="32" y1="446" x2="428" y2="446" class="bp-divider" />
        <text x="230" y="463" text-anchor="middle" class="bp-hint print-hidden">
          {{ copy().projects.blueprintSvgHint }}
        </text>
      </svg>

      <p
        class="sr-only"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-testid="blueprint-node-status">{{ selectedSubnodeAnnouncement() }}</p>

      @if (!isTraceActive()) {
        @if (subnodeRetry.attempt() === 0) {
          @defer (when selectedSubnodeDetail() !== null) {
            @if (selectedSubnodeDetail(); as selected) {
              <app-blueprint-node-card
                [node]="selected.node"
                (closed)="clearSelectedNode()" />
            }
          } @loading (after 150ms; minimum 150ms) {
            @if (selectedSubnodeDetail() !== null) {
              <app-deferred-view-fallback
                mode="loading"
                layout="inline"
                testIdPrefix="blueprint-subnode-defer"
                [kicker]="projectName()"
                [description]="copy().projects.subnodeLoading" />
            }
          } @error {
            @if (selectedSubnodeDetail() !== null) {
              <app-deferred-view-fallback
                mode="error"
                layout="inline"
                testIdPrefix="blueprint-subnode-defer"
                [kicker]="projectName()"
                [title]="copy().projects.subnodeErrorTitle"
                (retry)="retrySubnodeCard()"
                (reload)="reloadPage()" />
            }
          }
        } @else if (subnodeRetry.component(); as comp) {
          @if (selectedSubnodeDetail() !== null) {
            <app-deferred-retry-outlet
              [component]="comp"
              [inputs]="subnodeRetryInputs()"
              [outputs]="subnodeRetryOutputs" />
          }
        } @else if (selectedSubnodeDetail() !== null) {
          <app-deferred-view-fallback
            [mode]="subnodeRetry.isLoading() ? 'loading' : 'error'"
            layout="inline"
            testIdPrefix="blueprint-subnode-defer"
            [kicker]="projectName()"
            [title]="copy().projects.subnodeErrorTitle"
            [description]="subnodeRetry.isLoading() ? copy().projects.subnodeLoading : ''"
            (retry)="retrySubnodeCard()"
            (reload)="reloadPage()" />
        }
      }

      @if (hasTrace()) {
        @if (traceRetry.attempt() === 0) {
          @defer (when isTraceActive()) {
            @if (isTraceActive()) {
              <app-blueprint-trace-bar
                [steps]="sortedTraceSteps()"
                [activeIndex]="activeTraceIndex()"
                [playing]="isTracePlaying()"
                [autoPlayDisabled]="isAutoPlayDisabled()"
                (previousStep)="previousTraceStep()"
                (nextStep)="nextTraceStep()"
                (togglePlay)="toggleTracePlayback()"
                (stepSelected)="selectTraceStepByIndex($event)"
                (exitTrace)="exitTraceAndFocus()" />
            }
          } @loading (after 150ms; minimum 150ms) {
            @if (isTraceActive()) {
              <app-deferred-view-fallback
                mode="loading"
                layout="inline"
                testIdPrefix="blueprint-trace-defer"
                [kicker]="projectName()"
                [description]="copy().projects.traceLoading" />
            }
          } @error {
            @if (isTraceActive()) {
              <app-deferred-view-fallback
                mode="error"
                layout="inline"
                testIdPrefix="blueprint-trace-defer"
                [kicker]="projectName()"
                [title]="copy().projects.traceErrorTitle"
                (retry)="retryTraceBar()"
                (reload)="reloadPage()" />
            }
          }
        } @else if (traceRetry.component(); as comp) {
          @if (isTraceActive()) {
            <app-deferred-retry-outlet
              [component]="comp"
              [inputs]="traceRetryInputs()"
              [outputs]="traceRetryOutputs" />
          }
        } @else if (isTraceActive()) {
          <app-deferred-view-fallback
            [mode]="traceRetry.isLoading() ? 'loading' : 'error'"
            layout="inline"
            testIdPrefix="blueprint-trace-defer"
            [kicker]="projectName()"
            [title]="copy().projects.traceErrorTitle"
            [description]="traceRetry.isLoading() ? copy().projects.traceLoading : ''"
            (retry)="retryTraceBar()"
            (reload)="reloadPage()" />
        }
      }

      <app-blueprint-footer
        [projectName]="projectName()"
        [expandable]="expandable()"
        [effectsPaused]="effectsPaused()"
        [hasTrace]="hasTrace()"
        [traceActive]="isTraceActive()"
        (expandRequested)="onExpandRequested($event)"
        (effectsToggle)="toggleEffects()"
        (traceToggle)="toggleTrace()" />
    </div>
  `,
  styles: [
    `
      :host { display: block; --g: var(--color-gold); --ags: var(--accent-gold-strong); }

      .blueprint-shell { border: 1px solid color-mix(in srgb, var(--g), transparent 25%); background: var(--surface-elevated); padding: 0.45rem; box-shadow: var(--shadow-sm); }
      .blueprint-svg { display: block; width: 100%; height: auto; overflow: visible; }

      .bp-frame-outer, .bp-diamond, .bp-subnode.is-active .bp-subbox { fill: var(--surface-elevated); }
      .bp-frame-outer, .bp-diamond, .bp-corner, .bp-connector, .bp-arrow, .bp-pin-circle, .bp-subnode.is-layer-active .bp-subbox { stroke: var(--g); }
      .bp-frame-outer, .bp-corner, .bp-arrow, .bp-pin-circle { stroke-width: 1.4; }
      .bp-frame-inner, .bp-sandbox-inner, .bp-divider, .bp-subbox { stroke-width: 1; }
      .bp-frame-inner, .bp-sandbox-inner, .bp-corner, .bp-connector, .bp-arrow { fill: none; }
      .bp-frame-inner, .bp-sandbox-inner { stroke: color-mix(in srgb, var(--g), transparent 45%); }
      .bp-sandbox-inner { stroke-dasharray: 5 3; }
      .bp-divider { stroke: color-mix(in srgb, var(--g), transparent 55%); }

      .bp-title, .bp-hint, .bp-layer-title, .bp-node-title, .bp-pin-text { font-family: var(--font-display); }
      .bp-title, .bp-layer-title, .bp-node-title { font-weight: 600; text-transform: uppercase; fill: var(--ink-primary); }
      .bp-title { font-size: 13.5px; letter-spacing: 0.16em; }
      .bp-layer-title, .bp-subtitle { font-size: 11.5px; }
      .bp-layer-title, .bp-hint { letter-spacing: 0.14em; }
      .bp-node-title, .bp-node-sub { font-size: 10px; }
      .bp-node-title { letter-spacing: 0.1em; }
      .bp-node-title--compact { font-size: 9px; letter-spacing: 0.08em; }
      .bp-hint { font-size: 8.5px; fill: var(--ink-accent); }

      .bp-subtitle, .bp-layer-sub, .bp-node-sub { font-family: var(--font-body); font-style: italic; fill: var(--ink-secondary); }
      .bp-layer-sub { font-size: 11px; }

      .bp-connector, .bp-arrow, .bp-diamond, .bp-layer-box, .bp-subbox, .bp-pin-circle { transition: 0.15s; }
      .bp-connector { stroke-width: 1.3; }
      .bp-arrow { stroke-linecap: round; stroke-linejoin: round; }
      .bp-diamond { stroke-width: 1.2; }

      .is-flow-active, .bp-layer:is(:hover, .is-active) .bp-layer-box, .bp-subnode:is(:hover, .is-active) .bp-subbox { stroke: var(--ags); }
      .is-flow-active { opacity: 1; }
      .bp-connector.is-flow-active { stroke-width: 2.1; }
      .bp-arrow.is-flow-active, .bp-layer:hover .bp-layer-box { stroke-width: 2; }
      .bp-diamond.is-flow-active, .bp-layer.is-active .bp-pin-circle { fill: var(--accent-gold-fill); }
      .bp-diamond.is-flow-active { stroke-width: 1.6; }
      .is-flow-dimmed { opacity: 0.28; }

      .bp-layer, .bp-subnode { cursor: pointer; outline: 0; }
      .bp-layer-box, .bp-subbox { stroke: var(--border-control-gold); }
      .bp-layer-box { fill: var(--surface-subtle); stroke-width: 1.25; }
      .bp-subbox, .bp-layer.is-active .bp-layer-box { fill: var(--surface-card); }
      .bp-layer:focus-visible .bp-layer-box, .bp-subnode:focus-visible .bp-subbox { stroke: var(--focus-ring-color); stroke-width: 2.6; }
      .bp-layer.is-active .bp-layer-box { stroke-width: 2.4; }
      .bp-subnode:hover .bp-subbox { stroke-width: 1.75; }
      .bp-subnode.is-active .bp-subbox { stroke-width: 2.2; }

      .bp-pin-circle { fill: var(--surface-inverse); }
      .bp-pin-text { font-size: 10.5px; font-weight: 700; fill: var(--color-on-dark); pointer-events: none; }
      .bp-layer.is-active .bp-pin-circle { stroke: var(--surface-card); }
      .bp-layer.is-active .bp-pin-text { fill: var(--ink-on-accent); }

      @keyframes bp-signal-flow { from { stroke-dashoffset: 20; } to { stroke-dashoffset: 0; } }
      @media (prefers-reduced-motion: no-preference) {
        .bp-connector.is-flow-active { stroke-dasharray: 6 4; animation: bp-signal-flow 1.4s linear infinite; animation-play-state: var(--ambient-play-state, running); }
      }
      .bp-connector--dashed { stroke-dasharray: 4 3; }

      @media print {
        .bp-layer, .bp-subnode { cursor: default; }
        .bp-pin-circle { fill: #111111; stroke: #111111; }
        .bp-pin-text { fill: #ffffff; }
        .bp-layer.is-active .bp-pin-circle { fill: #ffffff; stroke: #111111; stroke-width: 1.8; }
        .bp-layer.is-active .bp-pin-text { fill: #111111; }
      }
    `,
  ],
})
export class ProjectBlueprintComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly hostElement = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly viewModeService = inject(ViewModeService);
  private isDestroyed = false;

  readonly copy = inject(LocaleService).copy;
  readonly effectsPaused = this.viewModeService.effectsPaused;
  readonly projectName = input.required<string>();
  readonly subtitle = input<string | null>(null);
  readonly variant = input<BlueprintVariant>('nx-monorepo');
  readonly layers = input.required<ReadonlyArray<ProfileProjectLayer>>();
  readonly activeLayerId = input<string | null>(null);
  readonly activeNode = input<BlueprintNodeSelection | null>(null);
  readonly executionTrace = input<ReadonlyArray<ProfileProjectTraceStep>>([]);
  readonly activeTraceStepId = input<string | null>(null);
  readonly expandable = input<boolean>(true);
  readonly expanded = input<boolean>(false);

  readonly layerSelected = output<string>();
  readonly nodeSelected = output<BlueprintNodeSelection | null>();
  readonly traceStepSelected = output<string | null>();
  readonly expandRequested = output<EventTarget | null>();

  private readonly layerNodes = viewChildren<ElementRef<SVGGElement>>('layerNode');
  private readonly subnodeNodes = viewChildren<ElementRef<SVGGElement>>('subnodeNode');

  readonly isTracePlaying = signal(false);
  readonly prefersReducedMotion = signal(false);
  readonly isAutoPlayDisabled = computed(() => this.effectsPaused() || this.prefersReducedMotion());

  constructor() {
    if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
      const mql = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.prefersReducedMotion.set(mql.matches);
      const onMotionChange = (event: MediaQueryListEvent) => {
        this.prefersReducedMotion.set(event.matches);
      };
      if (typeof mql.addEventListener === 'function') {
        mql.addEventListener('change', onMotionChange);
        this.destroyRef.onDestroy(() => {
          mql.removeEventListener('change', onMotionChange);
        });
      }
    }

    this.destroyRef.onDestroy(() => {
      this.isDestroyed = true;
    });

    effect((onCleanup) => {
      const playing = this.isTracePlaying();
      const active = this.isTraceActive();
      const blocked = this.isAutoPlayDisabled();
      const stepCount = this.sortedTraceSteps().length;

      if (!playing || !active || blocked || stepCount < 2) {
        if (playing) {
          this.isTracePlaying.set(false);
        }
        return;
      }

      const timerId = setInterval(() => {
        if (this.isDestroyed || this.isAutoPlayDisabled()) {
          this.isTracePlaying.set(false);
          return;
        }
        this.advanceTraceStep(1);
      }, 2800);

      onCleanup(() => {
        clearInterval(timerId);
      });
    });
  }

  readonly resolvedSubtitle = computed(
    () => this.subtitle()?.trim() || this.copy().projects.blueprintFallbackSubtitle
  );

  readonly sortedLayers = computed(() => [...this.layers()].sort((a, b) => a.order - b.order));
  readonly sortedTraceSteps = computed(() =>
    [...this.executionTrace()].sort((a, b) => a.order - b.order)
  );
  readonly hasTrace = computed(() => this.sortedTraceSteps().length > 0);
  readonly activeTraceIndex = computed(() => {
    const id = this.activeTraceStepId();
    if (!id) return -1;
    return this.sortedTraceSteps().findIndex((step) => step.id === id);
  });
  readonly activeTraceStep = computed<ProfileProjectTraceStep | null>(() => {
    const index = this.activeTraceIndex();
    return index === -1 ? null : (this.sortedTraceSteps()[index] ?? null);
  });
  readonly isTraceActive = computed(() => this.activeTraceStep() !== null);

  readonly activeLayerIndex = computed(() => {
    const id = this.activeLayerId();
    if (!id) return -1;
    return this.sortedLayers().findIndex((layer) => layer.id === id);
  });

  readonly hasActiveLayer = computed(() => this.activeLayerIndex() !== -1);
  readonly isUpperFlowActive = computed(() => {
    const trace = this.activeTraceStep();
    if (trace) {
      return trace.activeChannels === 'upper' || trace.activeChannels === 'both';
    }
    const idx = this.activeLayerIndex();
    return idx === 0 || idx === 1;
  });
  readonly isUpperFlowDimmed = computed(() => {
    const trace = this.activeTraceStep();
    if (trace) {
      return trace.activeChannels === 'lower' || trace.activeChannels === 'none';
    }
    return this.activeLayerIndex() === 2;
  });
  readonly isLowerFlowActive = computed(() => {
    const trace = this.activeTraceStep();
    if (trace) {
      return trace.activeChannels === 'lower' || trace.activeChannels === 'both';
    }
    const idx = this.activeLayerIndex();
    return idx === 1 || idx === 2;
  });
  readonly isLowerFlowDimmed = computed(() => {
    const trace = this.activeTraceStep();
    if (trace) {
      return trace.activeChannels === 'upper' || trace.activeChannels === 'none';
    }
    return this.activeLayerIndex() === 0;
  });
  readonly isSandboxMarkerActive = computed(() => this.activeLayerIndex() === 1);
  readonly isSandboxMarkerDimmed = computed(
    () => this.hasActiveLayer() && this.activeLayerIndex() !== 1
  );

  readonly selectableSubnodes = computed<ReadonlyArray<BlueprintNodeSelection>>(() => {
    const result: BlueprintNodeSelection[] = [];
    this.sortedLayers().forEach((layer, layerIndex) => {
      if ((layerIndex === 0 || layerIndex === 2) && layer.nodes && layer.nodes.length >= 2) {
        result.push({ layerId: layer.id, nodeIndex: 0 });
        result.push({ layerId: layer.id, nodeIndex: 1 });
      }
    });
    return result;
  });

  readonly selectedSubnodeDetail = computed(() => {
    const selection = this.activeNode();
    if (!selection) return null;

    const activeId = this.activeLayerId();
    if (activeId && activeId !== selection.layerId) return null;

    const layer = this.sortedLayers().find((item) => item.id === selection.layerId);
    const node = layer?.nodes?.[selection.nodeIndex];
    if (!layer || !node) return null;

    return { layer, node, nodeIndex: selection.nodeIndex };
  });

  readonly selectedSubnodeAnnouncement = computed(() => {
    const selected = this.selectedSubnodeDetail();
    if (!selected) return '';

    return [selected.node.title, selected.node.role, selected.node.detail || selected.node.subtitle]
      .map((part) => part?.trim())
      .filter((part): part is string => Boolean(part))
      .join(' — ');
  });

  isSubnodeActive(layerId: string, nodeIndex: number): boolean {
    const selection = this.activeNode();
    if (!selection || selection.layerId !== layerId || selection.nodeIndex !== nodeIndex) {
      return false;
    }
    const activeId = this.activeLayerId();
    return !activeId || activeId === layerId;
  }

  getLayerAriaLabel(layer: ProfileProjectLayer, index?: number): string {
    const rendersNodes = index !== 1 && Boolean(layer.nodes && layer.nodes.length >= 2);
    if (rendersNodes && layer.nodes) {
      const [firstNode, secondNode] = layer.nodes;
      const visibleText = [
        firstNode?.title,
        firstNode?.subtitle,
        secondNode?.title,
        secondNode?.subtitle,
        String(layer.order),
      ]
        .map((part) => part?.trim())
        .filter((part): part is string => Boolean(part))
        .join(' · ');

      const layerContext = `${this.copy().projects.layerLabelPrefix}${layer.code}: ${layer.title}`;
      return `${visibleText} — ${layerContext}`;
    }

    const visibleText = [`${layer.code} · ${layer.title}`, layer.subtitle, String(layer.order)]
      .map((part) => part?.trim())
      .filter((part): part is string => Boolean(part))
      .join(' · ');

    return visibleText;
  }

  getSubnodeAriaLabel(node: ProfileProjectBlueprintNode): string {
    return node.subtitle ? `${node.title} — ${node.subtitle}` : node.title;
  }

  selectLayer(layerId: string): void {
    this.stopTracePlayback();
    this.layerSelected.emit(layerId);
  }

  selectNode(event: Event, layerId: string, nodeIndex: number): void {
    event.stopPropagation();
    this.stopTracePlayback();
    this.layerSelected.emit(layerId);
    this.nodeSelected.emit({ layerId, nodeIndex });
  }

  onExpandRequested(target: EventTarget | null): void {
    this.stopTracePlayback();
    this.expandRequested.emit(target);
  }

  toggleEffects(): void {
    this.viewModeService.toggleEffects();
  }

  toggleTrace(): void {
    this.stopTracePlayback();
    if (this.isTraceActive()) {
      this.traceStepSelected.emit(null);
      return;
    }
    const firstStep = this.sortedTraceSteps()[0];
    if (firstStep) {
      this.traceStepSelected.emit(firstStep.id);
    }
  }

  exitTraceAndFocus(): void {
    this.stopTracePlayback();
    this.traceStepSelected.emit(null);
    queueMicrotask(() => {
      if (this.isDestroyed) return;
      this.hostElement.nativeElement
        .querySelector<HTMLButtonElement>('[data-testid="blueprint-trace-toggle"]')
        ?.focus();
    });
  }

  previousTraceStep(): void {
    this.stopTracePlayback();
    this.advanceTraceStep(-1);
  }

  nextTraceStep(): void {
    this.stopTracePlayback();
    this.advanceTraceStep(1);
  }

  selectTraceStepByIndex(index: number): void {
    this.stopTracePlayback();
    const steps = this.sortedTraceSteps();
    const target = steps[index];
    if (target) {
      this.traceStepSelected.emit(target.id);
    }
  }

  toggleTracePlayback(): void {
    if (this.isAutoPlayDisabled() || !this.isTraceActive()) {
      this.isTracePlaying.set(false);
      return;
    }
    this.isTracePlaying.update((playing) => !playing);
  }

  private stopTracePlayback(): void {
    if (this.isTracePlaying()) {
      this.isTracePlaying.set(false);
    }
  }

  private advanceTraceStep(delta: number): void {
    const steps = this.sortedTraceSteps();
    if (steps.length === 0) return;
    const current = this.activeTraceIndex();
    const base = current === -1 ? 0 : current;
    const nextIndex = (base + delta + steps.length) % steps.length;
    const nextStep = steps[nextIndex];
    if (nextStep) {
      this.traceStepSelected.emit(nextStep.id);
    }
  }

  clearSelectedNode(): void {
    const selection = this.activeNode();
    const fallbackLayerId = selection?.layerId ?? this.activeLayerId();
    this.nodeSelected.emit(null);

    queueMicrotask(() => {
      if (this.isDestroyed) return;
      if (selection) {
        const subnodeTarget = this.subnodeNodes().find((ref) => {
          const el = ref.nativeElement;
          return (
            el.getAttribute('data-layer-id') === selection.layerId &&
            Number(el.getAttribute('data-node-index')) === selection.nodeIndex
          );
        })?.nativeElement;
        if (subnodeTarget?.isConnected) {
          subnodeTarget.focus();
          return;
        }
      }

      if (fallbackLayerId) {
        const layerTarget = this.layerNodes().find(
          (ref) => ref.nativeElement.getAttribute('data-layer-id') === fallbackLayerId
        )?.nativeElement;
        if (layerTarget?.isConnected) {
          layerTarget.focus();
        }
      }
    });
  }

  onLayerKeydown(event: KeyboardEvent, index: number): void {
    const items = this.sortedLayers();
    if (items.length === 0) return;

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      event.stopPropagation();
      this.selectLayer(items[index].id);
      return;
    }

    let targetIndex: number | null = null;
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') {
      targetIndex = (index + 1) % items.length;
    } else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') {
      targetIndex = (index - 1 + items.length) % items.length;
    } else if (event.key === 'Home') {
      targetIndex = 0;
    } else if (event.key === 'End') {
      targetIndex = items.length - 1;
    }

    if (targetIndex !== null) {
      event.preventDefault();
      event.stopPropagation();
      this.selectLayer(items[targetIndex].id);
      queueMicrotask(() => {
        this.layerNodes()[targetIndex]?.nativeElement.focus();
      });
    }
  }

  onSubnodeKeydown(event: KeyboardEvent, layerId: string, nodeIndex: number): void {
    const items = this.selectableSubnodes();
    const currentIndex = items.findIndex(
      (item) => item.layerId === layerId && item.nodeIndex === nodeIndex
    );
    if (currentIndex === -1) return;

    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      event.stopPropagation();
      this.layerSelected.emit(layerId);
      this.nodeSelected.emit({ layerId, nodeIndex });
      return;
    }

    let targetIndex: number | null = null;
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      targetIndex = (currentIndex + 1) % items.length;
    } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      targetIndex = (currentIndex - 1 + items.length) % items.length;
    } else if (event.key === 'Home') {
      targetIndex = 0;
    } else if (event.key === 'End') {
      targetIndex = items.length - 1;
    }

    if (targetIndex !== null) {
      event.preventDefault();
      event.stopPropagation();
      const target = items[targetIndex];
      this.layerSelected.emit(target.layerId);
      this.nodeSelected.emit(target);
      queueMicrotask(() => {
        this.subnodeNodes()[targetIndex]?.nativeElement.focus();
      });
    }
  }

  readonly subnodeRetry = new DeferredViewRetry(() =>
    import('./blueprint-node-card.component').then((m) => m.BlueprintNodeCardComponent)
  );

  readonly subnodeRetryInputs = computed(() => {
    const selected = this.selectedSubnodeDetail();
    return selected ? { node: selected.node } : {};
  });

  readonly subnodeRetryOutputs: Readonly<Record<string, (value: unknown) => void>> = {
    closed: () => this.clearSelectedNode(),
  };

  readonly traceRetry = new DeferredViewRetry(() =>
    import('./blueprint-trace-bar.component').then((m) => m.BlueprintTraceBarComponent)
  );

  readonly traceRetryInputs = computed(() => ({
    steps: this.sortedTraceSteps(),
    activeIndex: this.activeTraceIndex(),
    playing: this.isTracePlaying(),
    autoPlayDisabled: this.isAutoPlayDisabled(),
  }));

  readonly traceRetryOutputs: Readonly<Record<string, (value: unknown) => void>> = {
    previousStep: () => this.previousTraceStep(),
    nextStep: () => this.nextTraceStep(),
    togglePlay: () => this.toggleTracePlayback(),
    stepSelected: (index) => this.selectTraceStepByIndex(index as number),
    exitTrace: () => this.exitTraceAndFocus(),
  };

  retrySubnodeCard(): void {
    void this.subnodeRetry.retry();
  }

  retryTraceBar(): void {
    void this.traceRetry.retry();
  }

  reloadPage(): void {
    if (typeof window !== 'undefined' && typeof window.location?.reload === 'function') {
      window.location.reload();
    }
  }
}
