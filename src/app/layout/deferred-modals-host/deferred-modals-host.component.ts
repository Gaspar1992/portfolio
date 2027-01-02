import { isPlatformBrowser, NgTemplateOutlet } from '@angular/common';
import {
  Component,
  computed,
  type ElementRef,
  effect,
  inject,
  input,
  output,
  PLATFORM_ID,
  viewChild,
} from '@angular/core';
import {
  KeyboardNavigationService,
  LocaleService,
  OverlayFocusDirective,
  PlaybillDossierService,
  WebMcpInspectorService,
} from '@core';
import { CV_PATH_EN, CV_PATH_ES } from '@core/utils/cv-paths';
import { KeyboardShortcutsComponent } from '@layout/keyboard-shortcuts/keyboard-shortcuts.component';
import { ReelIndexComponent } from '@layout/reel-index/reel-index.component';
import {
  DeferredRetryOutletComponent,
  DeferredViewRetry,
} from '@shared/ui/deferred-view-fallback/deferred-chunk-retry';
import { DeferredViewFallbackComponent } from '@shared/ui/deferred-view-fallback/deferred-view-fallback.component';
import { PlaybillDossierComponent } from '@shared/ui/playbill-dossier/playbill-dossier.component';
import { WebMcpInspectorModalComponent } from '@shared/ui/web-mcp-inspector/web-mcp-inspector-modal.component';

@Component({
  selector: 'app-deferred-modals-host',
  imports: [
    DeferredRetryOutletComponent,
    DeferredViewFallbackComponent,
    KeyboardShortcutsComponent,
    NgTemplateOutlet,
    OverlayFocusDirective,
    PlaybillDossierComponent,
    ReelIndexComponent,
    WebMcpInspectorModalComponent,
  ],
  template: `
    @if (isDesktopCinema()) {
      @if (reelIndexRetry.attempt() === 0) {
        @defer (when isReelIndexOpen()) {
          <app-reel-index #reelIndex [triggerElement]="reelIndexTriggerEl()"></app-reel-index>
        } @loading (after 150ms; minimum 150ms) {
          <ng-container
            [ngTemplateOutlet]="reelIndexDeferModal"
            [ngTemplateOutletContext]="{ isError: false }"
          ></ng-container>
        } @error {
          <ng-container
            [ngTemplateOutlet]="reelIndexDeferModal"
            [ngTemplateOutletContext]="{ isError: true }"
          ></ng-container>
        }
      } @else if (reelIndexRetry.component(); as comp) {
        <app-deferred-retry-outlet
          [component]="comp"
          [inputs]="reelIndexRetryInputs()"
        ></app-deferred-retry-outlet>
      } @else {
        <ng-container
          [ngTemplateOutlet]="reelIndexDeferModal"
          [ngTemplateOutletContext]="{ isError: !reelIndexRetry.isLoading() }"
        ></ng-container>
      }
    }

    <!-- Keyboard shortcuts panel loaded on demand -->
    @if (keyboardShortcutsRetry.attempt() === 0) {
      @defer (when isKeyboardPanelOpen()) {
        <app-keyboard-shortcuts [triggerElement]="keyboardToggleEl()"></app-keyboard-shortcuts>
      } @loading (after 150ms; minimum 150ms) {
        @if (isKeyboardPanelOpen()) {
          <ng-container
            *ngTemplateOutlet="deferredModal; context: { v: 'kb', m: 'loading' }"
          ></ng-container>
        }
      } @error {
        @if (isKeyboardPanelOpen()) {
          <ng-container
            *ngTemplateOutlet="deferredModal; context: { v: 'kb', m: 'error' }"
          ></ng-container>
        }
      }
    } @else if (keyboardShortcutsRetry.component(); as comp) {
      <app-deferred-retry-outlet
        [component]="comp"
        [inputs]="keyboardShortcutsRetryInputs()"
      ></app-deferred-retry-outlet>
    } @else if (isKeyboardPanelOpen()) {
      <ng-container
        *ngTemplateOutlet="
          deferredModal;
          context: { v: 'kb', m: keyboardShortcutsRetry.isLoading() ? 'loading' : 'error' }
        "
      ></ng-container>
    }

    <!-- Recruiter Playbill Dossier (deferred until opened) -->
    @if (playbillRetry.attempt() === 0) {
      @defer (when playbillService.hasOpened()) {
        <app-playbill-dossier></app-playbill-dossier>
      } @loading (after 150ms; minimum 150ms) {
        @if (playbillService.isOpen()) {
          <ng-container
            *ngTemplateOutlet="deferredModal; context: { v: 'pb', m: 'loading' }"
          ></ng-container>
        }
      } @error {
        @if (playbillService.isOpen()) {
          <ng-container
            *ngTemplateOutlet="deferredModal; context: { v: 'pb', m: 'error' }"
          ></ng-container>
        }
      }
    } @else if (playbillRetry.component(); as comp) {
      <app-deferred-retry-outlet [component]="comp"></app-deferred-retry-outlet>
    } @else if (playbillService.isOpen()) {
      <ng-container
        *ngTemplateOutlet="
          deferredModal;
          context: { v: 'pb', m: playbillRetry.isLoading() ? 'loading' : 'error' }
        "
      ></ng-container>
    }

    <!-- WebMCP Live Inspector (deferred until opened) -->
    @if (webMcpInspectorRetry.attempt() === 0) {
      @defer (when webMcpInspector.hasOpened()) {
        <app-web-mcp-inspector-modal></app-web-mcp-inspector-modal>
      } @loading (after 150ms; minimum 150ms) {
        @if (webMcpInspector.isOpen()) {
          <ng-container
            *ngTemplateOutlet="deferredModal; context: { v: 'wm', m: 'loading' }"
          ></ng-container>
        }
      } @error {
        @if (webMcpInspector.isOpen()) {
          <ng-container
            *ngTemplateOutlet="deferredModal; context: { v: 'wm', m: 'error' }"
          ></ng-container>
        }
      }
    } @else if (webMcpInspectorRetry.component(); as comp) {
      <app-deferred-retry-outlet [component]="comp"></app-deferred-retry-outlet>
    } @else if (webMcpInspector.isOpen()) {
      <ng-container
        *ngTemplateOutlet="
          deferredModal;
          context: { v: 'wm', m: webMcpInspectorRetry.isLoading() ? 'loading' : 'error' }
        "
      ></ng-container>
    }

    <ng-template #deferredModal let-v="v" let-m="m">
      @let f = modalFallback(v, m);
      <app-deferred-view-fallback
        [mode]="m"
        [containerId]="f.id"
        [testIdPrefix]="f.prefix"
        [kicker]="f.kicker"
        [title]="f.title"
        [description]="f.desc"
        [closeLabel]="f.close"
        [triggerElement]="f.trigger"
        (retry)="onModalRetry(v)"
        (reload)="reloadRequested.emit()"
        (closed)="onModalClose(v)"
      >
        @if (v === 'pb' && m === 'error') {
          <div class="playbill-fallback-cv-links" data-testid="playbill-defer-cv-links">
            <!-- biome-ignore lint/a11y/useValidAnchor: Angular [href] binding supplies the CV PDF URL -->
            <a
              class="btn-deco btn-gold"
              [href]="cvPathEn"
              download
              data-testid="playbill-defer-cv-en"
            >
              {{ copy().playbill.downloadCvEn }}
            </a>
            <!-- biome-ignore lint/a11y/useValidAnchor: Angular [href] binding supplies the CV PDF URL -->
            <a class="btn-deco" [href]="cvPathEs" download data-testid="playbill-defer-cv-es">
              {{ copy().playbill.downloadCvEs }}
            </a>
          </div>
        }
      </app-deferred-view-fallback>
    </ng-template>

    <ng-template #reelIndexDeferModal let-isError="isError">
      <dialog
        #deferDialog
        id="reel-index-dialog"
        class="rid-dialog"
        data-testid="reel-index-dialog"
        aria-labelledby="reel-index-defer-title"
        [attr.aria-describedby]="
          isError && isReelIndexOpen() ? 'reel-index-defer-error-desc' : null
        "
        [appOverlayFocus]="isReelIndexOpen"
        [overlayTrigger]="reelIndexTriggerEl()"
        [overlayInitialFocus]="deferCloseBtn"
        (overlayEscape)="closeReelIndex()"
      >
        <div class="rid-card">
          <div class="rid-head">
            <h3 id="reel-index-defer-title" class="rid-title">
              {{ isError ? copy().reelIndex.dialogErrorTitle : copy().reelIndex.title }}
            </h3>
            <button
              #deferCloseBtn
              type="button"
              class="btn-deco"
              [attr.aria-label]="copy().reelIndex.closeLabel"
              data-testid="reel-index-defer-header-close"
              (click)="closeReelIndex()"
            >
              <span aria-hidden="true">{{ copy().modalDialog.closeText }} ×</span>
            </button>
          </div>
          @if (isReelIndexOpen()) {
            @if (isError) {
              <div role="alert" data-testid="reel-index-defer-error">
                <p id="reel-index-defer-error-desc" class="rid-desc">
                  {{ copy().reelIndex.dialogErrorDescription }}
                </p>
                <div class="rid-actions">
                  <button
                    type="button"
                    class="btn-deco btn-gold"
                    data-testid="reel-index-defer-retry"
                    (click)="retryReelIndex()"
                  >
                    {{ copy().deferredFallback.retryButton }}
                  </button>
                  <button
                    type="button"
                    class="btn-deco"
                    data-testid="reel-index-defer-reload"
                    (click)="reloadRequested.emit()"
                  >
                    {{ copy().sectionState.reloadPage }}
                  </button>
                  <button
                    type="button"
                    class="btn-deco"
                    data-testid="reel-index-defer-close"
                    (click)="closeReelIndex()"
                  >
                    {{ copy().reelIndex.closeDialogButton }}
                  </button>
                </div>
              </div>
            } @else {
              <div #deferLoading data-testid="reel-index-defer-loading">
                <p class="section-loading-caption">{{ copy().reelIndex.loadingDialog }}</p>
              </div>
            }
          }
        </div>
      </dialog>
    </ng-template>
  `,
  styles: [
    `
      .playbill-fallback-cv-links {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 0.65rem;
        margin-bottom: 1rem;
      }

      .section-loading-caption {
        margin: 0;
        font: italic 0.9rem var(--font-body);
        color: var(--ink-muted);
      }
    `,
  ],
})
export class DeferredModalsHostComponent {
  protected readonly copy = inject(LocaleService).copy;
  private readonly keyboardNav = inject(KeyboardNavigationService);
  protected readonly playbillService = inject(PlaybillDossierService);
  protected readonly webMcpInspector = inject(WebMcpInspectorService);
  private readonly platformId = inject(PLATFORM_ID);

  readonly isDesktopCinema = input(false);
  readonly reelIndexTriggerEl = input<HTMLButtonElement | null>(null);
  readonly keyboardToggleEl = input<HTMLButtonElement | null>(null);

  readonly reelIndexMountedChange = output<boolean>();
  readonly reelIndexDeferStatusChange = output<string>();
  readonly reloadRequested = output<void>();

  protected readonly cvPathEn = CV_PATH_EN;
  protected readonly cvPathEs = CV_PATH_ES;

  protected readonly isKeyboardPanelOpen = computed(
    () => this.keyboardNav.isKeyboardPanelOpen?.() ?? false
  );
  protected readonly isReelIndexOpen = computed(
    () => this.keyboardNav.isReelIndexOpen?.() ?? false
  );

  private readonly reelIndexRef = viewChild('reelIndex');
  private readonly deferDialogRef = viewChild<ElementRef<HTMLDialogElement>>('deferDialog');
  private readonly deferLoadingRef = viewChild<ElementRef<HTMLElement>>('deferLoading');

  protected readonly reelIndexRetryInputs = computed(() => ({
    triggerElement: this.reelIndexTriggerEl(),
  }));
  protected readonly keyboardShortcutsRetryInputs = computed(() => ({
    triggerElement: this.keyboardToggleEl(),
  }));

  protected readonly reelIndexRetry = new DeferredViewRetry(() =>
    import('@layout/reel-index/reel-index.component').then((m) => m.ReelIndexComponent)
  );
  protected readonly keyboardShortcutsRetry = new DeferredViewRetry(() =>
    import('@layout/keyboard-shortcuts/keyboard-shortcuts.component').then(
      (m) => m.KeyboardShortcutsComponent
    )
  );
  protected readonly playbillRetry = new DeferredViewRetry(() =>
    import('@shared/ui/playbill-dossier/playbill-dossier.component').then(
      (m) => m.PlaybillDossierComponent
    )
  );
  protected readonly webMcpInspectorRetry = new DeferredViewRetry(() =>
    import('@shared/ui/web-mcp-inspector/web-mcp-inspector-modal.component').then(
      (m) => m.WebMcpInspectorModalComponent
    )
  );

  protected readonly isReelIndexMounted = computed(() =>
    Boolean(this.reelIndexRef() || this.reelIndexRetry.component() || this.deferDialogRef())
  );
  protected readonly reelIndexDeferStatusMessage = computed(() =>
    this.isReelIndexOpen() && this.deferLoadingRef() ? this.copy().reelIndex.loadingDialog : ''
  );

  constructor() {
    effect(() => {
      this.reelIndexMountedChange.emit(this.isReelIndexMounted());
    });

    effect(() => {
      this.reelIndexDeferStatusChange.emit(this.reelIndexDeferStatusMessage());
    });

    if (isPlatformBrowser(this.platformId)) {
      effect((onCleanup) => {
        const dialog = this.deferDialogRef()?.nativeElement;
        if (!dialog) {
          return;
        }
        if (this.isReelIndexOpen()) {
          if (!dialog.open) {
            dialog.showModal?.();
          }
          const ac = new AbortController();
          const opt = { signal: ac.signal };
          const close = () => this.closeReelIndex();
          dialog.addEventListener(
            'cancel',
            (e) => {
              e.preventDefault();
              close();
            },
            opt
          );
          dialog.addEventListener('click', (e) => e.target === dialog && close(), opt);
          dialog.addEventListener(
            'keydown',
            (e) => !/^(Escape|Tab|k|K)$/.test(e.key) && e.stopPropagation(),
            opt
          );
          onCleanup(() => ac.abort());
        } else if (dialog.open) {
          dialog.close?.();
        }
      });
    }
  }

  protected closeReelIndex(): void {
    this.keyboardNav.closeReelIndex?.();
  }

  protected closeKeyboardPanel(): void {
    this.keyboardNav.isKeyboardPanelOpen?.set(false);
  }

  protected closePlaybill(): void {
    this.playbillService.close();
  }

  protected closeWebMcpInspector(): void {
    this.webMcpInspector.close();
  }

  protected retryReelIndex(): void {
    void this.reelIndexRetry.retry();
  }

  protected retryKeyboardShortcuts(): void {
    void this.keyboardShortcutsRetry.retry();
  }

  protected retryPlaybill(): void {
    void this.playbillRetry.retry();
  }

  protected retryWebMcpInspector(): void {
    void this.webMcpInspectorRetry.retry();
  }

  protected modalFallback(v: 'kb' | 'pb' | 'wm', m: 'loading' | 'error') {
    const c = this.copy();
    if (v === 'kb') {
      return {
        id: 'keyboard-panel',
        prefix: 'keyboard-shortcuts-defer',
        kicker: c.keyboardShortcuts.title,
        title: c.keyboardShortcuts.dialogErrorTitle,
        desc: m === 'loading' ? c.keyboardShortcuts.loadingDialog : '',
        close: c.keyboardShortcuts.closeLabel,
        trigger: this.keyboardToggleEl(),
      };
    }
    if (v === 'wm') {
      return {
        id: 'webmcp-inspector-dialog',
        prefix: 'webmcp-inspector-defer',
        kicker: c.webMcpInspector.kicker,
        title: c.webMcpInspector.dialogErrorTitle,
        desc:
          m === 'loading'
            ? c.webMcpInspector.loadingDialog
            : c.webMcpInspector.dialogErrorDescription,
        close: c.webMcpInspector.closeAriaLabel,
        trigger: this.webMcpInspector.triggerElement(),
      };
    }
    return {
      id: 'playbill-dossier-dialog',
      prefix: 'playbill-defer',
      kicker: c.playbill.kicker,
      title: c.playbill.dialogErrorTitle,
      desc: m === 'loading' ? c.playbill.loadingDialog : c.playbill.dialogErrorDescription,
      close: c.playbill.closeAriaLabel,
      trigger: this.playbillService.triggerElement(),
    };
  }

  protected onModalRetry(view: 'kb' | 'pb' | 'wm'): void {
    if (view === 'kb') this.retryKeyboardShortcuts();
    else if (view === 'wm') this.retryWebMcpInspector();
    else this.retryPlaybill();
  }

  protected onModalClose(view: 'kb' | 'pb' | 'wm'): void {
    if (view === 'kb') this.closeKeyboardPanel();
    else if (view === 'wm') this.closeWebMcpInspector();
    else this.closePlaybill();
  }
}
