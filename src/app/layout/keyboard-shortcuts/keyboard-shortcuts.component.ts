import { Component, computed, inject, linkedSignal } from '@angular/core';
import { KeyboardNavigationService, LocaleService } from '@core';
import { ModalDialogComponent } from '@shared/ui';

@Component({
  selector: 'app-keyboard-shortcuts',
  imports: [ModalDialogComponent],
  templateUrl: './keyboard-shortcuts.component.html',
  styleUrl: './keyboard-shortcuts.component.scss',
})
export class KeyboardShortcutsComponent {
  private readonly keyboardNav = inject(KeyboardNavigationService);
  readonly copy = inject(LocaleService).copy;

  // Reactive state linked with service state
  isPanelOpen = linkedSignal({
    source: () => this.keyboardNav.isKeyboardPanelOpen(),
    computation: (source) => source,
  });

  currentIndex = this.keyboardNav.currentSectionIndex;
  isNavigating = this.keyboardNav.isNavigatingWithKeyboard;
  totalSections = computed(() => this.keyboardNav.getTotalSections());
  singleKeyShortcutsEnabled = computed(
    () => this.keyboardNav.singleKeyShortcutsEnabled?.() ?? true
  );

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
