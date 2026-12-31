import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
} from '@angular/core';
import { KeyboardNavigationService, LocaleService, ViewModeService } from '@core';
import { ModalDialogComponent } from '@shared/ui/modal-dialog/modal-dialog.component';

@Component({
  selector: 'app-keyboard-shortcuts',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ModalDialogComponent],
  templateUrl: './keyboard-shortcuts.component.html',
  styleUrl: './keyboard-shortcuts.component.scss',
})
export class KeyboardShortcutsComponent {
  private readonly keyboardNav = inject(KeyboardNavigationService);
  private readonly viewMode = inject(ViewModeService);
  readonly copy = inject(LocaleService).copy;
  readonly triggerElement = input<HTMLElement | null>(null);

  // Reactive state linked with service state
  isPanelOpen = linkedSignal({
    source: () => this.keyboardNav.isKeyboardPanelOpen(),
    computation: (source) => source,
  });

  currentIndex = this.keyboardNav.currentSectionIndex;
  isNavigating = this.keyboardNav.isNavigatingWithKeyboard;
  totalSections = computed(() => this.keyboardNav.getTotalSections());
  isDesktop = computed(() => this.viewMode.isDesktop());
  isDesktopCinema = computed(() => this.viewMode.isDesktopCinema());
  singleKeyShortcutsEnabled = computed(
    () => this.keyboardNav.singleKeyShortcutsEnabled?.() ?? true
  );
  singleKeyShortcutsDesc = computed(() => {
    const keys: string[] = [];
    if (this.isDesktopCinema()) {
      keys.push('K');
    }
    if (this.isDesktop()) {
      keys.push('C');
    }
    keys.push('T');
    if (this.isDesktopCinema()) {
      keys.push('P');
    }
    keys.push('?');
    return `${this.copy().keyboardShortcuts.singleKeyDescPrefix}${this.totalSections()}, ${keys.join(', ')}`;
  });

  isVisible = computed(() => this.isPanelOpen());

  currentSectionLabel = computed(() => {
    const index = this.currentIndex();
    return this.keyboardNav.getAllSections()[index]?.label ?? '';
  });

  togglePanel(): void {
    const next = !this.isPanelOpen();
    this.isPanelOpen.set(next);
    this.keyboardNav.isKeyboardPanelOpen.set(next);
  }

  closePanel(): void {
    this.isPanelOpen.set(false);
    this.keyboardNav.isKeyboardPanelOpen.set(false);
  }

  toggleSingleKeyShortcuts(): void {
    this.keyboardNav.toggleSingleKeyShortcuts?.();
  }
}
