import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { KeyboardNavigationService, LocaleService } from '@core';

@Component({
  selector: 'app-section-indicator',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './section-indicator.component.html',
  styleUrl: './section-indicator.component.scss',
})
export class SectionIndicatorComponent {
  private readonly keyboardNav = inject(KeyboardNavigationService);
  readonly copy = inject(LocaleService).copy;

  currentIndex = this.keyboardNav.currentSectionIndex;
  totalSections = computed(() => this.keyboardNav.getTotalSections());
  isVisible = computed(
    () =>
      this.keyboardNav.isNavigatingWithKeyboard() &&
      !this.keyboardNav.isKeyboardPanelOpen() &&
      !this.keyboardNav.isReelIndexOpen?.()
  );

  currentSectionLabel = computed(() => {
    const index = this.currentIndex();
    return this.keyboardNav.getAllSections()[index]?.label ?? '';
  });
}
