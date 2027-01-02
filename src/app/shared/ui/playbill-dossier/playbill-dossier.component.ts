import {
  Component,
  computed,
  DestroyRef,
  type ElementRef,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import {
  type Locale,
  LocaleService,
  PlaybillDossierService,
  type PlaybillTab,
  ProfileService,
} from '@core';
import { getCvPathForLocale } from '@core/utils/cv-paths';
import {
  DeferredRetryOutletComponent,
  DeferredViewRetry,
} from '../deferred-view-fallback/deferred-chunk-retry';
import { DeferredViewFallbackComponent } from '../deferred-view-fallback/deferred-view-fallback.component';
import { ModalDialogComponent } from '../modal-dialog/modal-dialog.component';
import { PlaybillBriefPanelComponent } from './playbill-brief-panel.component';
import { PlaybillCvPanelComponent } from './playbill-cv-panel.component';

@Component({
  selector: 'app-playbill-dossier',
  imports: [
    ModalDialogComponent,
    DeferredViewFallbackComponent,
    DeferredRetryOutletComponent,
    PlaybillBriefPanelComponent,
    PlaybillCvPanelComponent,
  ],
  template: `
    <app-modal-dialog
      class="playbill-modal-host"
      [open]="playbillService.isOpen"
      variant="centered"
      [kicker]="copy().playbill.kicker"
      [title]="dialogTitle()"
      titleId="playbill-dossier-title"
      dialogId="playbill-dossier-dialog"
      dialogTestId="playbill-dossier-dialog"
      closeButtonTestId="playbill-close-btn"
      [closeLabel]="copy().playbill.closeAriaLabel"
      [triggerElement]="playbillService.triggerElement()"
      (closed)="close()"
    >
      <div class="playbill-inner-frame">
        <span class="playbill-corner deco-corner-bracket deco-corner-bracket--tl" aria-hidden="true"></span>
        <span class="playbill-corner deco-corner-bracket deco-corner-bracket--tr" aria-hidden="true"></span>
        <span class="playbill-corner deco-corner-bracket deco-corner-bracket--bl" aria-hidden="true"></span>
        <span class="playbill-corner deco-corner-bracket deco-corner-bracket--br" aria-hidden="true"></span>

        <!-- Navigation Tabs -->
        <div
          class="playbill-tabs"
          role="tablist"
          [attr.aria-label]="copy().playbill.tabsAriaLabel"
          (keydown)="onTablistKeydown($event)"
        >
          <button
            type="button"
            role="tab"
            id="playbill-tab-brief"
            class="playbill-tab"
            [class.is-active]="activeTab() === 'brief'"
            [attr.aria-selected]="activeTab() === 'brief'"
            [attr.tabindex]="activeTab() === 'brief' ? 0 : -1"
            [attr.aria-controls]="activeTab() === 'brief' ? 'playbill-panel-brief' : null"
            data-testid="playbill-tab-brief"
            (click)="selectTab('brief')"
          >
            {{ copy().playbill.briefTabLabel }}
          </button>
          <button
            type="button"
            role="tab"
            id="playbill-tab-cv"
            class="playbill-tab"
            [class.is-active]="activeTab() === 'cv'"
            [attr.aria-selected]="activeTab() === 'cv'"
            [attr.tabindex]="activeTab() === 'cv' ? 0 : -1"
            [attr.aria-controls]="activeTab() === 'cv' ? 'playbill-panel-cv' : null"
            data-testid="playbill-tab-cv"
            (click)="selectTab('cv')"
          >
            {{ copy().playbill.cvTabLabel }}
          </button>
        </div>

        <!-- Tab Panel: Recruiter Brief -->
        @if (activeTab() === 'brief') {
          <div
            #activePanel
            id="playbill-panel-brief"
            class="playbill-panel"
            role="tabpanel"
            aria-labelledby="playbill-tab-brief"
            data-testid="playbill-panel-brief"
          >
            @if (briefPanelRetry.attempt() === 0) {
              @defer (on immediate) {
                <app-playbill-brief-panel
                  [cvEdition]="cvEdition()"
                  [selectedCvPath]="selectedCvPath()"
                  [selectedDownloadLabel]="selectedDownloadLabel()"
                  (editionChange)="setCvEdition($event)"
                />
              } @placeholder {
                <div class="playbill-panel-placeholder" aria-hidden="true"></div>
              } @loading (after 150ms; minimum 150ms) {
                <app-deferred-view-fallback
                  mode="loading"
                  layout="inline"
                  testIdPrefix="playbill-brief-defer"
                  [kicker]="copy().playbill.briefTabLabel"
                  [description]="copy().playbill.loadingDialog"
                />
              } @error {
                <app-deferred-view-fallback
                  mode="error"
                  layout="inline"
                  testIdPrefix="playbill-brief-defer"
                  [kicker]="copy().playbill.briefTabLabel"
                  [title]="copy().playbill.dialogErrorTitle"
                  (retry)="retryBriefPanel()"
                  (reload)="reloadPage()"
                />
              }
            } @else if (briefPanelRetry.component(); as comp) {
              <app-deferred-retry-outlet
                [component]="comp"
                [inputs]="panelRetryInputs()"
                [outputs]="panelRetryOutputs"
              />
            } @else {
              <app-deferred-view-fallback
                [mode]="briefPanelRetry.isLoading() ? 'loading' : 'error'"
                layout="inline"
                testIdPrefix="playbill-brief-defer"
                [kicker]="copy().playbill.briefTabLabel"
                [title]="copy().playbill.dialogErrorTitle"
                [description]="briefPanelRetry.isLoading() ? copy().playbill.loadingDialog : ''"
                (retry)="retryBriefPanel()"
                (reload)="reloadPage()"
              />
            }
          </div>
        }

        <!-- Tab Panel: CV Preview -->
        @if (activeTab() === 'cv') {
          <div
            #activePanel
            id="playbill-panel-cv"
            class="playbill-panel"
            role="tabpanel"
            aria-labelledby="playbill-tab-cv"
            data-testid="playbill-panel-cv"
          >
            @if (cvPanelRetry.attempt() === 0) {
              @defer (on immediate) {
                <app-playbill-cv-panel
                  [cvEdition]="cvEdition()"
                  [selectedCvPath]="selectedCvPath()"
                  [selectedDownloadLabel]="selectedDownloadLabel()"
                  (editionChange)="setCvEdition($event)"
                />
              } @placeholder {
                <div class="playbill-panel-placeholder" aria-hidden="true"></div>
              } @loading (after 150ms; minimum 150ms) {
                <app-deferred-view-fallback
                  mode="loading"
                  layout="inline"
                  testIdPrefix="playbill-cv-defer"
                  [kicker]="copy().playbill.cvTabLabel"
                  [description]="copy().playbill.loadingDialog"
                />
              } @error {
                <app-deferred-view-fallback
                  mode="error"
                  layout="inline"
                  testIdPrefix="playbill-cv-defer"
                  [kicker]="copy().playbill.cvTabLabel"
                  [title]="copy().playbill.dialogErrorTitle"
                  (retry)="retryCvPanel()"
                  (reload)="reloadPage()"
                />
              }
            } @else if (cvPanelRetry.component(); as comp) {
              <app-deferred-retry-outlet
                [component]="comp"
                [inputs]="panelRetryInputs()"
                [outputs]="panelRetryOutputs"
              />
            } @else {
              <app-deferred-view-fallback
                [mode]="cvPanelRetry.isLoading() ? 'loading' : 'error'"
                layout="inline"
                testIdPrefix="playbill-cv-defer"
                [kicker]="copy().playbill.cvTabLabel"
                [title]="copy().playbill.dialogErrorTitle"
                [description]="cvPanelRetry.isLoading() ? copy().playbill.loadingDialog : ''"
                (retry)="retryCvPanel()"
                (reload)="reloadPage()"
              />
            }
          </div>
        }
      </div>
    </app-modal-dialog>
  `,
  styleUrl: './playbill-dossier.component.scss',
})
export class PlaybillDossierComponent {
  protected readonly playbillService = inject(PlaybillDossierService);
  private readonly profileService = inject(ProfileService);
  private readonly localeService = inject(LocaleService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly activePanelRef = viewChild<ElementRef<HTMLElement>>('activePanel');

  readonly copy = this.localeService.copy;
  readonly activeTab = this.playbillService.activeTab;
  readonly cvEdition = signal<Locale>(this.localeService.locale());

  readonly activeProfile = computed(
    () => this.profileService.profile() ?? this.profileService.shell()
  );

  readonly dialogTitle = computed(() => {
    const fullName = this.activeProfile()?.fullName?.trim();
    const suffix = this.copy().playbill.titleSuffix;
    return fullName ? `${fullName} — ${suffix}` : suffix;
  });

  readonly selectedCvPath = computed(() => getCvPathForLocale(this.cvEdition()));

  readonly selectedDownloadLabel = computed(() =>
    this.cvEdition() === 'es'
      ? this.copy().playbill.downloadCvEs
      : this.copy().playbill.downloadCvEn
  );

  protected readonly briefPanelRetry = new DeferredViewRetry(() =>
    import('./playbill-brief-panel.component').then((m) => m.PlaybillBriefPanelComponent)
  );

  protected readonly cvPanelRetry = new DeferredViewRetry(() =>
    import('./playbill-cv-panel.component').then((m) => m.PlaybillCvPanelComponent)
  );

  protected readonly panelRetryInputs = computed(() => ({
    cvEdition: this.cvEdition(),
    selectedCvPath: this.selectedCvPath(),
    selectedDownloadLabel: this.selectedDownloadLabel(),
  }));

  protected readonly panelRetryOutputs = {
    editionChange: (edition: unknown) => this.setCvEdition(edition as Locale),
  };

  constructor() {
    this.playbillService.setDialogMounted(true);

    effect(() => {
      const isOpen = this.playbillService.isOpen();
      const activeLocale = this.localeService.locale();

      if (isOpen) {
        untracked(() => {
          this.cvEdition.set(activeLocale);
          void this.profileService.ensureFullProfileLoaded?.().catch(() => {
            // Shell data remains available if full profile chunk fails
          });
        });
      }
    });

    effect(() => {
      const isOpen = this.playbillService.isOpen();
      this.activeTab();
      const panel = this.activePanelRef()?.nativeElement;

      if (isOpen && panel) {
        panel.scrollTop = 0;
      }
    });

    this.destroyRef.onDestroy(() => {
      this.playbillService.setDialogMounted(false);
    });
  }

  close(): void {
    this.playbillService.close();
  }

  selectTab(tab: PlaybillTab): void {
    this.playbillService.setTab(tab);
  }

  onTablistKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      const nextTab: PlaybillTab = this.activeTab() === 'brief' ? 'cv' : 'brief';
      this.selectTab(nextTab);
      this.focusTabButton(nextTab);
    } else if (event.key === 'Home') {
      event.preventDefault();
      this.selectTab('brief');
      this.focusTabButton('brief');
    } else if (event.key === 'End') {
      event.preventDefault();
      this.selectTab('cv');
      this.focusTabButton('cv');
    }
  }

  setCvEdition(edition: Locale): void {
    if (this.cvEdition() === edition) {
      return;
    }
    this.cvEdition.set(edition);
  }

  protected retryBriefPanel(): void {
    void this.briefPanelRetry.retry();
  }

  protected retryCvPanel(): void {
    void this.cvPanelRetry.retry();
  }

  reloadPage(): void {
    if (typeof window !== 'undefined' && typeof window.location?.reload === 'function') {
      window.location.reload();
    }
  }

  private focusTabButton(tab: PlaybillTab): void {
    if (typeof document === 'undefined') return;
    const id = tab === 'brief' ? 'playbill-tab-brief' : 'playbill-tab-cv';
    document.getElementById(id)?.focus();
  }
}
