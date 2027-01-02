import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  type ElementRef,
  effect,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import {
  KeyboardNavigationService,
  LocaleService,
  ProfileService,
  UpperCasePipe,
  ViewModeService,
} from '@core';

@Component({
  selector: 'app-cinema-screen-chrome',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UpperCasePipe],
  styles: ':host { display: contents; }',
  template: `
    <!-- Projection beam: drawn in the screen plane so its edges always meet the frame corners -->
    <div class="cinema-beam" aria-hidden="true">
      <div class="cinema-beam-face cinema-beam-face-top"></div>
      <div class="cinema-beam-face cinema-beam-face-side"></div>
      <div class="cinema-beam-ridge"></div>
      <div class="cinema-beam-dust"></div>
    </div>

    <div class="cinema-screen-header">
      <button
        #reelIndexTrigger
        type="button"
        class="screen-indicator"
        [attr.aria-expanded]="isReelIndexOpen()"
        [attr.aria-controls]="isReelIndexOpen() && isReelIndexMounted() ? 'reel-index-dialog' : null"
        data-testid="reel-index-trigger"
        (mouseenter)="prefetchReelIndexData()"
        (focus)="prefetchReelIndexData()"
        (click)="toggleReelIndex()"
      >
        <span class="screen-indicator-text">
          {{ copy().app.reelLabel }} {{ currentReelNumber() }} / {{ totalReelsFormatted() }} •
          {{ currentSectionLabel() | uppercase }}
        </span>
        <span class="screen-indicator-caret" aria-hidden="true">▾</span>
        @if (singleKeyShortcutsEnabled()) {
          <kbd class="screen-indicator-kbd" aria-hidden="true">K</kbd>
        }
        <span class="sr-only"> — {{ copy().reelIndex.openTriggerSr }}</span>
      </button>

      <span
        class="sr-only"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-testid="reel-status-live"
      >
        {{ copy().app.reelLabel }} {{ currentReelNumber() }} / {{ totalReelsFormatted() }} •
        {{ currentSectionLabel() }}
      </span>

      <nav class="screen-chapters" [attr.aria-label]="copy().app.chaptersAriaLabel">
        @for (section of sections(); track section.id; let i = $index) {
          <button
            type="button"
            class="screen-chapter-btn"
            [class.active]="currentSectionIndex() === i"
            [attr.aria-current]="currentSectionIndex() === i ? 'step' : null"
            [attr.aria-label]="
              copy().app.goToReelPrefix + formatReelNumber(i + 1) + ': ' + section.label
            "
            [attr.title]="formatReelNumber(i + 1) + ' • ' + section.label"
            (mouseenter)="prefetchSection(section.id)"
            (focus)="prefetchSection(section.id)"
            (click)="navigateToSection(i)"
          >
            <span class="chapter-diamond" aria-hidden="true"></span>
          </button>
        }
      </nav>

      <span class="screen-hint">{{ screenHint() }}</span>
    </div>

    <span
      class="sr-only"
      role="status"
      aria-live="polite"
      aria-atomic="true"
      data-testid="reel-index-defer-status"
      >{{ reelIndexDeferStatusMessage() }}</span
    >

    <div
      class="cinema-scroll-cue cinema-scroll-cue-top"
      [class.visible]="viewportOverflowTop()"
      aria-hidden="true"
    ></div>
    <div
      class="cinema-scroll-cue cinema-scroll-cue-bottom"
      [class.visible]="viewportOverflowBottom()"
      aria-hidden="true"
    ></div>
    <div class="cinema-screen-vignette" aria-hidden="true"></div>
  `,
})
export class CinemaScreenChromeComponent {
  protected readonly copy = inject(LocaleService).copy;
  private readonly profileService = inject(ProfileService);
  private readonly viewModeService = inject(ViewModeService);
  private readonly keyboardNav = inject(KeyboardNavigationService);
  private readonly destroyRef = inject(DestroyRef);

  readonly isReelIndexMounted = input(false);
  readonly reelIndexDeferStatusMessage = input('');
  readonly reelIndexTriggerChange = output<HTMLButtonElement | null>();

  protected readonly theme = this.viewModeService.theme;
  protected readonly isDesktopCinema = this.viewModeService.isDesktopCinema;
  protected readonly sections = computed(() => this.keyboardNav.getAllSections());
  protected readonly currentSectionIndex = this.keyboardNav.currentSectionIndex;
  protected readonly singleKeyShortcutsEnabled = computed(
    () => this.keyboardNav.singleKeyShortcutsEnabled?.() ?? true
  );
  protected readonly isReelIndexOpen = computed(
    () => this.keyboardNav.isReelIndexOpen?.() ?? false
  );
  protected readonly viewportOverflowTop = computed(
    () => this.isDesktopCinema() && (this.keyboardNav.activeSlideOverflowTop?.() ?? false)
  );
  protected readonly viewportOverflowBottom = computed(
    () => this.isDesktopCinema() && (this.keyboardNav.activeSlideOverflowBottom?.() ?? false)
  );
  protected readonly screenHint = computed(() => {
    const themeLabel = this.theme().toUpperCase();
    const appCopy = this.copy().app;
    return this.singleKeyShortcutsEnabled()
      ? `${themeLabel} • ${appCopy.keysHintPrefix}${this.sections().length} • K • ?`
      : `${themeLabel} • ${appCopy.shortcutsOff}`;
  });
  protected readonly totalReelsFormatted = computed(() =>
    this.formatReelNumber(this.sections().length)
  );
  protected readonly currentReelNumber = computed(() =>
    this.formatReelNumber(this.currentSectionIndex() + 1)
  );
  protected readonly currentSectionLabel = computed(
    () => this.sections()[this.currentSectionIndex()]?.label ?? this.sections()[0]?.label ?? ''
  );

  private readonly reelIndexTriggerRef =
    viewChild<ElementRef<HTMLButtonElement>>('reelIndexTrigger');

  constructor() {
    effect(() => {
      this.reelIndexTriggerChange.emit(this.reelIndexTriggerRef()?.nativeElement ?? null);
    });

    this.destroyRef.onDestroy(() => {
      this.reelIndexTriggerChange.emit(null);
    });
  }

  protected formatReelNumber(reel: number): string {
    return String(reel).padStart(2, '0');
  }

  protected prefetchSection(sectionId: string): void {
    this.keyboardNav.requestSectionPrefetch?.(sectionId);
  }

  protected navigateToSection(index: number): void {
    this.keyboardNav.navigateToSection(index);
  }

  protected toggleReelIndex(): void {
    this.keyboardNav.toggleReelIndex?.();
  }

  protected prefetchReelIndexData(): void {
    void this.profileService.ensureFullProfileLoaded?.().catch(() => {
      // Deferred sections or dialog open can retry later
    });
  }
}
