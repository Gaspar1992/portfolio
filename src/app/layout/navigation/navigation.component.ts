import { Component, computed, type ElementRef, inject, signal, viewChild } from '@angular/core';
import { KeyboardNavigationService, ViewModeService } from '@core';

@Component({
  selector: 'app-navigation',
  templateUrl: './navigation.component.html',
  styleUrl: './navigation.component.scss',
  host: {
    '(window:keydown.escape)': 'onEscapeKey()',
  },
})
export class NavigationComponent {
  private readonly keyboardNav = inject(KeyboardNavigationService);
  protected readonly viewModeService = inject(ViewModeService);
  private readonly mobileMenuToggle = viewChild<ElementRef<HTMLButtonElement>>('mobileMenuToggle');

  readonly mobileMenuOpen = signal(false);
  readonly isCinemaMode = computed(() => this.viewModeService.isCinema());
  readonly isNoir = computed(() => this.viewModeService.isNoir());
  readonly effectsPaused = this.viewModeService.effectsPaused;
  readonly activeSection = computed(() => this.keyboardNav.getCurrentSection()?.id ?? 'hero');

  toggleViewMode(): void {
    this.viewModeService.toggleMode();
  }

  toggleTheme(): void {
    this.viewModeService.toggleTheme();
  }

  toggleEffects(): void {
    this.viewModeService.toggleEffects();
  }

  toggleMobileMenu(): void {
    this.mobileMenuOpen.update((open) => !open);
  }

  onEscapeKey(): void {
    if (this.mobileMenuOpen()) {
      this.mobileMenuOpen.set(false);
      this.mobileMenuToggle()?.nativeElement.focus();
    }
  }

  navigateToSection(sectionId: string, event?: Event): void {
    event?.preventDefault();
    const sections = this.keyboardNav.getAllSections();
    const index = sections.findIndex((s) => s.id === sectionId);
    if (index !== -1) {
      this.keyboardNav.navigateToSection(index);
    }
    this.mobileMenuOpen.set(false);
  }
}
