import {
  afterRenderEffect,
  Component,
  computed,
  DestroyRef,
  type ElementRef,
  effect,
  Injector,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { KeyboardNavigationService, LocaleService, WebMcpInspectorService } from '@core';
import type {
  WebMcpService,
  WebMcpToolCatalogEntry,
  WebMcpToolResult,
} from '@core/services/web-mcp.service';
import { ModalDialogComponent } from '../modal-dialog/modal-dialog.component';
import { getWebMcpInspectorCopy } from './web-mcp-inspector.copy';

interface SchemaPropertySpec {
  key: string;
  type: 'boolean' | 'integer' | 'number' | 'string';
  enumValues?: readonly string[];
  maxLength?: number;
  minimum?: number;
  description?: string;
}

type FormValues = Record<string, string | boolean>;

function extractSchemaParams(schema: Record<string, unknown>): readonly SchemaPropertySpec[] {
  const rawProps = schema['properties'];
  if (!rawProps || typeof rawProps !== 'object' || Array.isArray(rawProps)) {
    return [];
  }

  const entries: SchemaPropertySpec[] = [];
  for (const [key, rawDef] of Object.entries(rawProps as Record<string, unknown>)) {
    if (!rawDef || typeof rawDef !== 'object' || Array.isArray(rawDef)) {
      continue;
    }
    const def = rawDef as Record<string, unknown>;
    const rawType = def['type'];
    const type: SchemaPropertySpec['type'] =
      rawType === 'boolean' || rawType === 'integer' || rawType === 'number' ? rawType : 'string';
    const enumValues = Array.isArray(def['enum'])
      ? def['enum'].filter((item): item is string => typeof item === 'string')
      : undefined;
    const maxLength = typeof def['maxLength'] === 'number' ? def['maxLength'] : undefined;
    const minimum = typeof def['minimum'] === 'number' ? def['minimum'] : undefined;
    const description = typeof def['description'] === 'string' ? def['description'] : undefined;

    entries.push({ key, type, enumValues, maxLength, minimum, description });
  }
  return entries;
}

function buildDefaultFormValues(
  toolName: string,
  params: readonly SchemaPropertySpec[]
): FormValues {
  const values: FormValues = {};
  for (const param of params) {
    if (param.type === 'boolean') {
      if (toolName === 'get_projects' && param.key === 'featured') {
        values[param.key] = true;
      } else {
        // Explicit safe default: navigateToContact stays false so the modal stays open
        values[param.key] = false;
      }
    } else if (param.enumValues && param.enumValues.length > 0) {
      values[param.key] = param.enumValues[0];
    } else {
      values[param.key] = '';
    }
  }
  return values;
}

@Component({
  selector: 'app-web-mcp-inspector-modal',
  imports: [ModalDialogComponent],
  template: `
    <app-modal-dialog
      class="webmcp-modal-host"
      [open]="inspectorService.isOpen"
      variant="centered"
      [kicker]="inspectorCopy().kicker"
      [title]="dialogTitle()"
      titleId="webmcp-inspector-title"
      dialogId="webmcp-inspector-dialog"
      dialogTestId="webmcp-inspector-dialog"
      closeButtonTestId="webmcp-close-btn"
      [closeLabel]="inspectorCopy().closeAriaLabel"
      [triggerElement]="inspectorService.triggerElement()"
      [restoreFocusOnClose]="inspectorService.restoreFocusOnClose()"
      (closed)="close()"
    >
      <div class="wm-env" data-testid="webmcp-env-status">
        <span class="wm-dot" [class.is-on]="modelContextSupported()" aria-hidden="true"></span>
        <span>{{
          modelContextSupported()
            ? inspectorCopy().envModelContextActive
            : inspectorCopy().envStandardBrowser
        }}</span>
      </div>

      @if (catalogError()) {
        <p class="wm-box" role="alert" data-testid="webmcp-error">
          {{ catalogError() }}
        </p>
      } @else if (isLoadingCatalog()) {
        <p class="wm-box" data-testid="webmcp-loading">
          {{ inspectorCopy().loadingCatalog }}
        </p>
      } @else {
        <div class="wm-grid">
          <aside class="wm-tl" [attr.aria-label]="inspectorCopy().toolListAriaLabel">
            <ul #toolListEl class="wm-col wm-list deco-list" data-testid="webmcp-tool-list">
              @for (tool of catalog(); track tool.name) {
                <li>
                  <button
                    type="button"
                    class="wm-col wm-item"
                    [class.is-sel]="selectedToolName() === tool.name"
                    [attr.aria-current]="selectedToolName() === tool.name ? 'true' : null"
                    [attr.data-testid]="'webmcp-tool-' + tool.name"
                    (click)="selectTool(tool.name)"
                  >
                    <span class="wm-row wm-bw wm-chip">
                      <span class="wm-name" lang="en">{{ tool.name }}</span>
                      <span
                        class="wm-bd"
                        [class.is-int]="!tool.readOnly"
                        [attr.data-testid]="'webmcp-badge-' + tool.name"
                      >
                        {{
                          tool.readOnly
                            ? inspectorCopy().readOnlyBadge
                            : inspectorCopy().interactiveBadge
                        }}
                      </span>
                    </span>
                    <span
                      class="wm-sum"
                      [attr.lang]="hasLocalizedToolSummary(tool) ? null : 'en'"
                    >
                      {{ getToolSummary(tool) }}
                    </span>
                  </button>
                </li>
              }
            </ul>
          </aside>

          @if (selectedTool(); as tool) {
            <section
              class="wm-col wm-pn"
              [attr.aria-label]="inspectorCopy().executionPanelAriaLabel"
              data-testid="webmcp-execution-panel"
            >
              <div class="wm-head">
                <div class="wm-row wm-bw">
                  <h4 class="wm-name wm-lg" lang="en" data-testid="webmcp-selected-tool">
                    {{ tool.name }}
                  </h4>
                  <span class="wm-bd" [class.is-int]="!tool.readOnly">
                    {{
                      tool.readOnly
                        ? inspectorCopy().readOnlyBadge
                        : inspectorCopy().interactiveBadge
                    }}
                  </span>
                </div>
                <p
                  class="wm-desc"
                  [attr.lang]="hasLocalizedToolDescription(tool) ? null : 'en'"
                >
                  {{ getToolDescription(tool) }}
                </p>
              </div>

              @if (!tool.readOnly) {
                <p class="wm-note" data-testid="webmcp-interactive-note">
                  {{ inspectorCopy().interactiveSafeNote }}
                </p>
              }

              <form class="wm-row wm-form" (submit)="onRunSubmit($event)" data-testid="webmcp-params-form">
                @if (selectedParams().length === 0) {
                  <span class="wm-em">{{ inspectorCopy().noParamsNote }}</span>
                } @else {
                  @for (param of selectedParams(); track param.key) {
                    @if (param.type === 'boolean') {
                      <label
                        class="wm-ck"
                        [attr.for]="paramInputId(tool.name, param.key)"
                      >
                        <input
                          type="checkbox"
                          [id]="paramInputId(tool.name, param.key)"
                          [name]="param.key"
                          [checked]="isChecked(param.key)"
                          [attr.data-testid]="'webmcp-param-' + param.key"
                          (change)="onCheckboxChange(param.key, $event)"
                        />
                        <span [attr.lang]="hasLocalizedParamLabel(param.key) ? null : 'en'">
                          {{ getParamLabel(param.key) }}
                        </span>
                      </label>
                    } @else if (param.enumValues && param.enumValues.length > 0) {
                      <div class="wm-fd">
                        <label
                          class="wm-lbl"
                          [attr.for]="paramInputId(tool.name, param.key)"
                          [attr.lang]="hasLocalizedParamLabel(param.key) ? null : 'en'"
                        >
                          {{ getParamLabel(param.key) }}
                        </label>
                        <select
                          class="wm-in"
                          [id]="paramInputId(tool.name, param.key)"
                          [name]="param.key"
                          [value]="getStringValue(param.key)"
                          [attr.data-testid]="'webmcp-param-' + param.key"
                          (change)="onTextChange(param.key, $event)"
                        >
                          @for (option of param.enumValues; track option) {
                            <option
                              [value]="option"
                              [attr.lang]="
                                hasLocalizedEnumOptionLabel(param.key, option) ? null : 'en'
                              "
                            >
                              {{ getEnumOptionLabel(param.key, option) }}
                            </option>
                          }
                        </select>
                      </div>
                    } @else if (param.type === 'integer' || param.type === 'number') {
                      <div class="wm-fd">
                        <label
                          class="wm-lbl"
                          [attr.for]="paramInputId(tool.name, param.key)"
                          [attr.lang]="hasLocalizedParamLabel(param.key) ? null : 'en'"
                        >
                          {{ getParamLabel(param.key) }}
                        </label>
                        <input
                          class="wm-in"
                          type="number"
                          [id]="paramInputId(tool.name, param.key)"
                          [name]="param.key"
                          [min]="param.minimum ?? 1"
                          [value]="getStringValue(param.key)"
                          [placeholder]="getParamPlaceholder(param.key)"
                          [attr.data-testid]="'webmcp-param-' + param.key"
                          (input)="onTextChange(param.key, $event)"
                        />
                      </div>
                    } @else {
                      <div class="wm-fd">
                        <label
                          class="wm-lbl"
                          [attr.for]="paramInputId(tool.name, param.key)"
                          [attr.lang]="hasLocalizedParamLabel(param.key) ? null : 'en'"
                        >
                          {{ getParamLabel(param.key) }}
                        </label>
                        <input
                          class="wm-in"
                          type="text"
                          [id]="paramInputId(tool.name, param.key)"
                          [name]="param.key"
                          [maxLength]="param.maxLength ?? 120"
                          [value]="getStringValue(param.key)"
                          [placeholder]="getParamPlaceholder(param.key)"
                          [attr.data-testid]="'webmcp-param-' + param.key"
                          (input)="onTextChange(param.key, $event)"
                        />
                      </div>
                    }
                  }
                }

                <button
                  type="submit"
                  class="wm-run"
                  [disabled]="isRunning()"
                  data-testid="webmcp-run-btn"
                >
                  {{ isRunning() ? inspectorCopy().runningTool : inspectorCopy().runTool }}
                </button>
              </form>

              @if (runError(); as errorMessage) {
                <p class="wm-box wm-err" role="alert" data-testid="webmcp-run-error">
                  {{ errorMessage }}
                </p>
              }

              <div class="wm-col">
                <div class="wm-row wm-bw">
                  <span class="wm-lbl">{{ inspectorCopy().outputHeading }}</span>
                  <div class="wm-row">
                    @if (!tool.readOnly && lastResult()) {
                      <button
                        type="button"
                        class="wm-ob"
                        data-testid="webmcp-go-contact-btn"
                        (click)="navigateToContact()"
                      >
                        {{ inspectorCopy().goToContact }}
                      </button>
                    }
                    <button
                      type="button"
                      class="wm-ob"
                      [disabled]="!formattedJson()"
                      data-testid="webmcp-copy-json-btn"
                      (click)="copyJson()"
                    >
                      {{ jsonCopied() ? inspectorCopy().jsonCopied : inspectorCopy().copyJson }}
                    </button>
                  </div>
                </div>

                <!-- biome-ignore lint/a11y/noNoninteractiveTabindex: Scrollable JSON output region must be keyboard-focusable per WCAG 2.1.1 -->
                <div
                  class="wm-json"
                  tabindex="0"
                  role="region"
                  [attr.aria-label]="inspectorCopy().jsonOutputAriaLabel"
                  data-testid="webmcp-json-output"
                >
                  <pre class="wm-pre" lang="en"><code>{{ formattedJson() }}</code></pre>
                </div>
              </div>
            </section>
          }
        </div>
      }

      <span
        class="sr-only"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-testid="webmcp-live-status"
      >
        {{ statusMessage() }}
      </span>
    </app-modal-dialog>
  `,
  styles: [
    `
      :host { --modal-max-width: 1040px; --m: ui-monospace, Menlo, Consolas, monospace; --g: var(--accent-gold-strong); --b: var(--border-control-gold); --e: var(--surface-elevated); --t: var(--transition-fast); }
      .wm-row, .wm-env, .wm-ck { display: flex; align-items: center; gap: .5rem; flex-wrap: wrap; }
      .wm-bw { justify-content: space-between; width: 100%; }
      .wm-col, .wm-fd { display: flex; flex-direction: column; gap: .5rem; }
      .wm-env, .wm-box, .wm-item, .wm-in, .wm-ck, .wm-ob { border: 1px solid var(--b); background: var(--e); color: var(--ink-primary); }
      .wm-env { padding: .45rem .75rem; color: var(--ink-secondary); font: 500 .72rem/1.3 var(--m); }
      .wm-dot { width: 8px; height: 8px; flex: none; background: var(--accent-gold); transform: rotate(45deg); }
      .wm-list > li { flex: none; }
      .is-on { background: var(--color-success); }
      .wm-box { margin: 0; padding: 1rem; }
      .wm-err { border-left: 3px solid var(--color-error, #b91c1c); padding: .7rem .9rem; font: 500 .82rem/1.45 var(--font-body); }
      .wm-grid { display: grid; grid-template-columns: minmax(250px, 38%) minmax(0, 1fr); gap: 1.1rem; align-items: start; }
      button { min-height: 44px; cursor: pointer; transition: background var(--t), border var(--t), color var(--t); }
      button, .wm-in { border-radius: 0; }
      .wm-item { width: 100%; align-items: flex-start; gap: .25rem; padding: .65rem .85rem; text-align: left; }
      .wm-item:not(.is-sel):hover { border-color: var(--g); background: var(--surface-subtle); }
      .is-sel { background: light-dark(#141311, #0a0a0c); border-color: var(--g); color: #e7d29e; box-shadow: inset 3px 0 0 var(--accent-gold-soft); }
      .is-sel .wm-bd { color: #e0c684; }
      .is-sel .wm-sum { color: #f5e6d3; }
      .wm-name { margin: 0; font: 600 .78rem/1.3 var(--m); word-break: break-word; }
      .wm-lg { font-size: 1rem; }
      .wm-bd, .wm-lbl { font: 600 .65rem/1 var(--m); letter-spacing: .1em; color: var(--ink-accent); }
      .wm-bd, .wm-lbl, .wm-run { text-transform: uppercase; }
      .is-int { color: var(--ink-primary); text-decoration: underline; text-underline-offset: 3px; }
      .wm-sum, .wm-desc, .wm-note { font: 400 .84rem/1.4 var(--font-body); color: var(--ink-secondary); }
      .wm-grid > * { min-width: 0; }
      .wm-pn { gap: .8rem; }
      .wm-head { padding-bottom: .65rem; border-bottom: 1px solid var(--b); }
      .wm-desc { margin: .35rem 0 0; }
      .wm-note { margin: 0; padding: .55rem .75rem; border-left: 3px solid var(--g); background: var(--e); font-size: .8rem; }
      .wm-form { align-items: flex-end; gap: .65rem; }
      .wm-fd { gap: .25rem; flex: 1 1 135px; min-width: 110px; }
      .wm-in, .wm-ck { min-height: 44px; font: 400 .8rem/1.2 var(--m); }
      .wm-in { width: 100%; padding: .5rem .65rem; }
      .wm-ck { padding: 0 .75rem; cursor: pointer; }
      .wm-ck input { width: 16px; height: 16px; accent-color: var(--accent-gold-fill); }
      .wm-em { flex: 1 1 auto; font: 400 .8rem/1.4 var(--m); color: var(--ink-muted); align-self: center; }
      .wm-run { padding: .5rem .95rem; border: 1px solid var(--g); background: light-dark(#141311, #c9a962); color: light-dark(#e7d29e, #0a0a0c); font: 600 .72rem/1 var(--font-display); letter-spacing: .14em; }
      .wm-run:hover:enabled { background: light-dark(#2a2620, #d8bc78); }
      .wm-ob { padding: .5rem .95rem; font: 500 .74rem/1 var(--m); }
      .wm-ob:hover:enabled { background: var(--accent-gold-fill); border-color: var(--g); color: var(--ink-on-accent); }
      button:disabled { opacity: .6; cursor: not-allowed; }
      :focus-visible { outline: var(--focus-ring-width) solid var(--focus-ring-color); outline-offset: 2px; }
      .wm-json { max-height: 310px; overflow: auto; border: 1px solid var(--b); background: light-dark(#faf5e8, #0f1014); padding: .85rem 1rem; }
      .wm-pre { margin: 0; font: 400 .76rem/1.55 var(--m); color: var(--ink-primary); white-space: pre-wrap; word-break: break-word; }
      @media (max-width: 768px) {
        .wm-grid { grid-template-columns: minmax(0, 1fr); gap: .6rem; }
        .wm-pn { gap: .6rem; }
        .wm-tl { padding-bottom: .5rem; border-bottom: 1px solid var(--b); }
        .wm-list { flex-flow: row nowrap; overflow: auto hidden; padding: 5px 4px; scrollbar-width: none; }
        .wm-list::-webkit-scrollbar, .wm-sum { display: none; }
        .wm-item { width: auto; padding: .45rem .75rem; justify-content: center; white-space: nowrap; }
        .wm-chip { flex-wrap: nowrap; width: auto; gap: .45rem; }
        .wm-desc { margin-top: .25rem; font-size: .8rem; line-height: 1.35; }
        .wm-ck, .wm-run { flex: 1 1 100%; }
        .wm-fd { flex: 1 1 45%; }
        .wm-json { max-height: 220px; padding: .7rem; }
      }
      @media (prefers-reduced-motion: reduce) { button { transition: none; } }
    `,
  ],
})
export class WebMcpInspectorModalComponent {
  protected readonly inspectorService = inject(WebMcpInspectorService);
  private readonly localeService = inject(LocaleService);
  private readonly keyboardNav = inject(KeyboardNavigationService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly modalDialog = viewChild(ModalDialogComponent);

  private readonly toolListRef = viewChild<ElementRef<HTMLElement>>('toolListEl');

  private webMcpService: WebMcpService | null = null;
  private copyResetTimerId: ReturnType<typeof setTimeout> | null = null;
  private statusResetTimerId: ReturnType<typeof setTimeout> | null = null;
  private runSequence = 0;
  private isDestroyed = false;

  protected readonly inspectorCopy = computed(() =>
    getWebMcpInspectorCopy(this.localeService.locale())
  );
  protected readonly catalog = signal<readonly WebMcpToolCatalogEntry[]>([]);
  protected readonly isLoadingCatalog = signal(true);
  protected readonly catalogError = signal<string | null>(null);
  protected readonly modelContextSupported = signal(false);
  protected readonly selectedToolName = signal<string>('get_projects');
  protected readonly formValues = signal<FormValues>({});
  protected readonly isRunning = signal(false);
  protected readonly lastResult = signal<WebMcpToolResult | null>(null);
  protected readonly runError = signal<string | null>(null);
  protected readonly jsonCopied = signal(false);
  protected readonly statusMessage = signal('');

  protected readonly dialogTitle = computed(() => {
    const count = this.catalog().length || 6;
    const c = this.inspectorCopy();
    return `${c.titlePrefix}${count}${c.titleSuffix}`;
  });

  protected readonly selectedTool = computed<WebMcpToolCatalogEntry | null>(() => {
    const list = this.catalog();
    const name = this.selectedToolName();
    return list.find((tool) => tool.name === name) ?? list[0] ?? null;
  });

  protected readonly selectedParams = computed<readonly SchemaPropertySpec[]>(() => {
    const tool = this.selectedTool();
    return tool ? extractSchemaParams(tool.inputSchema) : [];
  });

  protected readonly formattedJson = computed<string>(() => {
    const result = this.lastResult();
    if (!result) return '';
    return result.content[0]?.text ?? JSON.stringify(result.structuredContent, null, 2);
  });

  constructor() {
    this.inspectorService.setDialogMounted(true);

    this.destroyRef.onDestroy(() => {
      this.isDestroyed = true;
      this.inspectorService.setDialogMounted(false);
      this.clearTimers();
    });

    effect(() => {
      const open = this.inspectorService.isOpen();
      const requestedTool = this.inspectorService.initialTool();
      if (open) {
        untracked(() => {
          void this.initializeForOpen(requestedTool);
        });
      }
    });

    afterRenderEffect(() => {
      const open = this.inspectorService.isOpen();
      const loading = this.isLoadingCatalog();
      const toolName = this.selectedToolName();
      if (!open || loading || !toolName) {
        return;
      }
      this.scrollActiveChipIntoView(toolName);
    });
  }

  close(restoreFocus = true): void {
    this.inspectorService.close(restoreFocus);
  }

  selectTool(toolName: string): void {
    const match = this.catalog().find((tool) => tool.name === toolName);
    if (!match) return;

    this.runSequence += 1;
    this.isRunning.set(false);
    this.selectedToolName.set(match.name);
    const params = extractSchemaParams(match.inputSchema);
    this.formValues.set(buildDefaultFormValues(match.name, params));
    this.jsonCopied.set(false);
    this.lastResult.set(null);
    this.runError.set(null);

    if (match.readOnly) {
      void this.runSelectedTool(true);
    }
  }

  paramInputId(toolName: string, key: string): string {
    return `webmcp-param-${toolName}-${key}`;
  }

  hasLocalizedToolSummary(tool: WebMcpToolCatalogEntry): boolean {
    return Object.hasOwn(this.inspectorCopy().toolSummaries, tool.name);
  }

  getToolSummary(tool: WebMcpToolCatalogEntry): string {
    return this.hasLocalizedToolSummary(tool)
      ? this.inspectorCopy().toolSummaries[tool.name]
      : tool.description;
  }

  hasLocalizedToolDescription(tool: WebMcpToolCatalogEntry): boolean {
    return Object.hasOwn(this.inspectorCopy().toolDescriptions, tool.name);
  }

  getToolDescription(tool: WebMcpToolCatalogEntry): string {
    return this.hasLocalizedToolDescription(tool)
      ? this.inspectorCopy().toolDescriptions[tool.name]
      : tool.description;
  }

  hasLocalizedParamLabel(key: string): boolean {
    return Object.hasOwn(this.inspectorCopy().paramLabels, key);
  }

  getParamLabel(key: string): string {
    return this.hasLocalizedParamLabel(key) ? this.inspectorCopy().paramLabels[key] : key;
  }

  hasLocalizedEnumOptionLabel(paramKey: string, option: string): boolean {
    const paramEnumLabels = this.inspectorCopy().enumLabels;
    return (
      Object.hasOwn(paramEnumLabels, paramKey) && Object.hasOwn(paramEnumLabels[paramKey], option)
    );
  }

  getEnumOptionLabel(paramKey: string, option: string): string {
    return this.hasLocalizedEnumOptionLabel(paramKey, option)
      ? this.inspectorCopy().enumLabels[paramKey][option]
      : option;
  }

  getParamPlaceholder(key: string): string {
    return Object.hasOwn(this.inspectorCopy().paramPlaceholders, key)
      ? this.inspectorCopy().paramPlaceholders[key]
      : '';
  }

  isChecked(key: string): boolean {
    return this.formValues()[key] === true;
  }

  getStringValue(key: string): string {
    const value = this.formValues()[key];
    return typeof value === 'string' ? value : '';
  }

  onCheckboxChange(key: string, event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.formValues.update((current) => ({
      ...current,
      [key]: Boolean(target?.checked),
    }));
  }

  onTextChange(key: string, event: Event): void {
    const target = event.target as HTMLInputElement | HTMLSelectElement | null;
    this.formValues.update((current) => ({
      ...current,
      [key]: target?.value ?? '',
    }));
  }

  onRunSubmit(event: Event): void {
    event.preventDefault();
    void this.runSelectedTool();
  }

  async runSelectedTool(force = false): Promise<void> {
    const tool = this.selectedTool();
    if (!tool || (!force && this.isRunning())) {
      return;
    }

    const requestId = ++this.runSequence;
    const service = await this.ensureWebMcpService();
    if (!service || this.isDestroyed || requestId !== this.runSequence) {
      return;
    }

    const input = this.buildExecutionInput(tool);
    const shouldNavigateAfterRun =
      tool.name === 'prepare_contact_inquiry' && input['navigateToContact'] === true;
    const invocationInput = shouldNavigateAfterRun ? { ...input, navigateToContact: false } : input;

    this.isRunning.set(true);
    this.jsonCopied.set(false);
    this.runError.set(null);

    try {
      const result = await service.invokeTool(tool.name, invocationInput);
      if (this.isDestroyed || requestId !== this.runSequence) return;
      this.lastResult.set(result);
      this.announceStatus(
        `${this.inspectorCopy().statusRanPrefix}${tool.name}${this.inspectorCopy().statusRanSuffix}`
      );

      if (shouldNavigateAfterRun) {
        const navParams = await this.resolveContactNavigationParams(input, result);
        if (this.isDestroyed || requestId !== this.runSequence) return;
        this.closeForNavigation(() => {
          this.keyboardNav.navigateToSectionById(
            'contact',
            'smooth',
            undefined,
            'replace',
            undefined,
            { params: navParams }
          );
        });
      }
    } catch {
      if (this.isDestroyed || requestId !== this.runSequence) return;
      const errorMessage = `${this.inspectorCopy().statusRunErrorPrefix}${tool.name}.`;
      this.lastResult.set(null);
      this.runError.set(errorMessage);
      this.announceStatus(errorMessage);
    } finally {
      if (!this.isDestroyed && requestId === this.runSequence) {
        this.isRunning.set(false);
      }
    }
  }

  async copyJson(): Promise<void> {
    const text = this.formattedJson();
    if (!text) return;

    let copied = false;
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch {
        copied = false;
      }
    }

    if (this.isDestroyed) return;
    this.jsonCopied.set(copied);
    this.announceStatus(
      copied ? this.inspectorCopy().statusCopied : this.inspectorCopy().statusCopyError
    );

    if (copied) {
      if (this.copyResetTimerId !== null) {
        clearTimeout(this.copyResetTimerId);
      }
      this.copyResetTimerId = setTimeout(() => {
        this.copyResetTimerId = null;
        this.jsonCopied.set(false);
      }, 2000);
    }
  }

  navigateToContact(): void {
    this.closeForNavigation(() => {
      this.keyboardNav.navigateToSectionById('contact');
    });
  }

  private closeForNavigation(navigate: () => void): void {
    this.close(false);
    this.modalDialog()?.closeImmediately(true);
    navigate();
  }

  private async resolveContactNavigationParams(
    input: Record<string, unknown>,
    result: WebMcpToolResult
  ): Promise<Record<string, string>> {
    const content = result.structuredContent;
    if (content['source'] === 'project') {
      try {
        const { ContactContextService } = await import('@core/services/contact-context.service');
        if (!this.isDestroyed) {
          const projectSlug = this.injector.get(ContactContextService).context()?.projectSlug;
          if (projectSlug) {
            return { project: projectSlug };
          }
        }
      } catch {
        // Fall back to raw project input if ContactContextService lookup fails
      }
      const rawProject = input['projectSlugOrId'];
      if (typeof rawProject === 'string' && rawProject.trim().length > 0) {
        return { project: rawProject.trim().toLowerCase() };
      }
      return {};
    }

    const topic = content['topic'];
    if (typeof topic === 'string' && topic.trim().length > 0 && topic !== 'advisory') {
      return { topic: topic.trim().toLowerCase() };
    }
    return {};
  }

  private async initializeForOpen(requestedTool: string): Promise<void> {
    const service = await this.ensureWebMcpService();
    if (!service || this.isDestroyed) {
      return;
    }

    this.modelContextSupported.set(service.hasModelContextSupport());
    const tools = this.catalog();
    const targetTool =
      tools.find((tool) => tool.name === requestedTool)?.name ?? tools[0]?.name ?? 'get_projects';

    this.selectTool(targetTool);
  }

  private scrollActiveChipIntoView(toolName: string): void {
    const listEl = this.toolListRef()?.nativeElement;
    if (!listEl || listEl.scrollWidth <= listEl.clientWidth) {
      return;
    }

    const activeBtn = listEl.querySelector<HTMLElement>(`[data-testid="webmcp-tool-${toolName}"]`);
    if (!activeBtn) {
      return;
    }

    const listRect = listEl.getBoundingClientRect();
    const btnRect = activeBtn.getBoundingClientRect();
    const targetLeft =
      listEl.scrollLeft + (btnRect.left - listRect.left) - (listRect.width - btnRect.width) / 2;
    const maxScroll = Math.max(0, listEl.scrollWidth - listEl.clientWidth);
    const clampedLeft = Math.max(0, Math.min(maxScroll, targetLeft));

    const prefersReducedMotion =
      (typeof window !== 'undefined' &&
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches) ||
      (typeof document !== 'undefined' &&
        document.documentElement.getAttribute('data-effects-paused') === 'true');
    const behavior: ScrollBehavior = prefersReducedMotion ? 'auto' : 'smooth';

    if (typeof listEl.scrollTo === 'function') {
      listEl.scrollTo({ left: clampedLeft, behavior });
    } else {
      listEl.scrollLeft = clampedLeft;
    }
  }

  private async ensureWebMcpService(): Promise<WebMcpService | null> {
    if (this.webMcpService) {
      this.isLoadingCatalog.set(false);
      return this.webMcpService;
    }

    this.isLoadingCatalog.set(true);
    this.catalogError.set(null);
    this.announceStatus(this.inspectorCopy().loadingCatalog);

    try {
      const { WebMcpService: WebMcpServiceClass } = await import('@core/services/web-mcp.service');
      if (this.isDestroyed) return null;
      const service = this.injector.get(WebMcpServiceClass);
      this.webMcpService = service;
      this.catalog.set(service.getToolCatalog());
      this.modelContextSupported.set(service.hasModelContextSupport());
      this.isLoadingCatalog.set(false);
      this.announceStatus(this.inspectorCopy().statusCatalogLoaded);
      return service;
    } catch {
      if (!this.isDestroyed) {
        this.isLoadingCatalog.set(false);
        this.catalogError.set(this.inspectorCopy().catalogLoadError);
        this.statusMessage.set('');
      }
      return null;
    }
  }

  private buildExecutionInput(tool: WebMcpToolCatalogEntry): Record<string, unknown> {
    const params = extractSchemaParams(tool.inputSchema);
    const values = this.formValues();
    const payload: Record<string, unknown> = {};

    for (const param of params) {
      const raw = values[param.key];
      if (param.type === 'boolean') {
        if (tool.name === 'prepare_contact_inquiry' && param.key === 'navigateToContact') {
          payload[param.key] = raw === true;
        } else if (raw === true) {
          payload[param.key] = true;
        }
      } else if (param.type === 'integer' || param.type === 'number') {
        if (typeof raw === 'string' && raw.trim().length > 0) {
          const parsed = Number.parseInt(raw.trim(), 10);
          if (Number.isFinite(parsed) && parsed >= (param.minimum ?? 1)) {
            payload[param.key] = parsed;
          }
        }
      } else if (typeof raw === 'string' && raw.trim().length > 0) {
        payload[param.key] = raw.trim().slice(0, param.maxLength ?? 120);
      }
    }

    return payload;
  }

  private announceStatus(message: string): void {
    if (this.statusResetTimerId !== null) {
      clearTimeout(this.statusResetTimerId);
      this.statusResetTimerId = null;
    }
    if (this.statusMessage() === message) {
      this.statusMessage.set('');
      this.statusResetTimerId = setTimeout(() => {
        this.statusResetTimerId = null;
        this.statusMessage.set(message);
      }, 0);
    } else {
      this.statusMessage.set(message);
    }
  }

  private clearTimers(): void {
    if (this.copyResetTimerId !== null) {
      clearTimeout(this.copyResetTimerId);
      this.copyResetTimerId = null;
    }
    if (this.statusResetTimerId !== null) {
      clearTimeout(this.statusResetTimerId);
      this.statusResetTimerId = null;
    }
  }
}
