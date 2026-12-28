import { Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import {
  KeyboardNavigationService,
  type Locale,
  LocaleService,
  OverlayFocusDirective,
  ViewModeService,
} from '@core';

@Component({
  selector: 'app-navigation',
  imports: [OverlayFocusDirective],
  templateUrl: './navigation.component.html',
  styleUrl: './navigation.component.scss',
})
export class NavigationComponent {
  private readonly keyboardNav = inject(KeyboardNavigationService);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly viewModeService = inject(ViewModeService);
  protected readonly localeService = inject(LocaleService);

  readonly locale = this.localeService.locale;
  readonly copy = this.localeService.copy;
  readonly cvPath = this.localeService.cvPath;
  readonly mobileMenuOpen = signal(false);
  readonly activeMenuTrigger = signal<HTMLElement | null>(null);

  constructor() {
    effect(() => {
      this.keyboardNav.isMobileMenuOpen?.set(this.mobileMenuOpen());
    });

    this.destroyRef.onDestroy(() => {
      this.keyboardNav.isMobileMenuOpen?.set(false);
    });
  }
  readonly isCinemaMode = computed(() => this.viewModeService.isCinema());
  readonly isNoir = computed(() => this.viewModeService.isNoir());
  readonly effectsPaused = this.viewModeService.effectsPaused;
  readonly sections = computed(() => this.keyboardNav.getAllSections());
  readonly totalReelsFormatted = computed(() => String(this.sections().length).padStart(2, '0'));
  readonly activeSection = computed(() => this.keyboardNav.getCurrentSection()?.id ?? 'hero');
  readonly activeSectionIndex = computed(() => {
    const activeId = this.activeSection();
    const index = this.sections().findIndex((section) => section.id === activeId);
    return Math.max(index, 0);
  });
  readonly currentReelNumber = computed(() =>
    String(this.activeSectionIndex() + 1).padStart(2, '0')
  );
  readonly activeSectionLabel = computed(() => {
    const currentSections = this.sections();
    return (
      currentSections[this.activeSectionIndex()]?.label ??
      currentSections[0]?.label ??
      this.copy().sections.hero
    );
  });

  setLocale(locale: Locale): void {
    this.localeService.setLocale(locale);
  }

  toggleViewMode(): void {
    this.viewModeService.toggleMode();
  }

  toggleTheme(): void {
    this.viewModeService.toggleTheme();
  }

  toggleEffects(): void {
    this.viewModeService.toggleEffects();
  }

  toggleMobileMenu(trigger?: HTMLElement | null): void {
    if (trigger) {
      this.activeMenuTrigger.set(trigger);
    }
    this.mobileMenuOpen.update((open) => !open);
  }

  closeMobileMenu(): void {
    this.mobileMenuOpen.set(false);
  }

  prefetchSection(sectionId: string): void {
    this.keyboardNav.requestSectionPrefetch?.(sectionId);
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
