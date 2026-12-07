import { Component, computed, inject, linkedSignal } from '@angular/core';
import { KeyboardNavigationService } from '@core';

@Component({
  selector: 'app-keyboard-shortcuts',
  templateUrl: './keyboard-shortcuts.component.html',
  styleUrl: './keyboard-shortcuts.component.scss',
  host: {
    '(window:keydown.escape)': 'onEscapeKey()',
  },
})
export class KeyboardShortcutsComponent {
  private readonly keyboardNav = inject(KeyboardNavigationService);

  // Reactive state linked with service state, eliminating manual effect() side-effects
  isPanelOpen = linkedSignal({
    source: () => this.keyboardNav.isKeyboardPanelOpen(),
    computation: (source) => source,
  });

  currentIndex = this.keyboardNav.currentSectionIndex;
  isNavigating = this.keyboardNav.isNavigatingWithKeyboard;
  totalSections = computed(() => this.keyboardNav.getTotalSections());

  isVisible = computed(() => this.isPanelOpen() && this.isNavigating());

  currentSectionLabel = computed(() => {
    const index = this.currentIndex();
    return this.keyboardNav.getAllSections()[index]?.label ?? '';
  });

  onEscapeKey(): void {
    if (this.isPanelOpen()) {
      this.closePanel();
    }
  }

  togglePanel(): void {
    const next = !this.isPanelOpen();
    this.isPanelOpen.set(next);
    this.keyboardNav.isKeyboardPanelOpen.set(next);
  }

  closePanel(): void {
    this.isPanelOpen.set(false);
    this.keyboardNav.isKeyboardPanelOpen.set(false);
  }
}
