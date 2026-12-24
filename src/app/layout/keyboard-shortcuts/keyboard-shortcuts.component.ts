import {
  Component,
  computed,
  type ElementRef,
  effect,
  inject,
  linkedSignal,
  viewChild,
} from '@angular/core';
import { KeyboardNavigationService, OverlayFocusDirective } from '@core';

@Component({
  selector: 'app-keyboard-shortcuts',
  imports: [OverlayFocusDirective],
  templateUrl: './keyboard-shortcuts.component.html',
  styleUrl: './keyboard-shortcuts.component.scss',
})
export class KeyboardShortcutsComponent {
  private readonly keyboardNav = inject(KeyboardNavigationService);
  private readonly keyboardPanel = viewChild<ElementRef<HTMLDialogElement>>('keyboardPanel');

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

  constructor() {
    effect(() => {
      const dialog = this.keyboardPanel()?.nativeElement;
      if (!dialog) {
        return;
      }

      if (this.isPanelOpen()) {
        if (!dialog.open && typeof dialog.showModal === 'function') {
          dialog.showModal();
        }
      } else if (dialog.open && typeof dialog.close === 'function') {
        dialog.close();
      }
    });
  }

  onDialogCancel(event: Event): void {
    event.preventDefault();
    this.closePanel();
  }

  onDialogClose(): void {
    if (this.isPanelOpen() || this.keyboardNav.isKeyboardPanelOpen()) {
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

  toggleSingleKeyShortcuts(): void {
    this.keyboardNav.toggleSingleKeyShortcuts?.();
  }
}
