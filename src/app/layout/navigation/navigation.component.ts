import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  type AfterViewInit,
  Component,
  computed,
  DestroyRef,
  type ElementRef,
  effect,
  inject,
  PLATFORM_ID,
  signal,
  viewChild,
} from '@angular/core';
import {
  KeyboardNavigationService,
  type Locale,
  LocaleService,
  OverlayFocusDirective,
  PlaybillDossierService,
  ViewModeService,
} from '@core';

@Component({
  selector: 'app-navigation',
  imports: [OverlayFocusDirective],
  templateUrl: './navigation.component.html',
  styleUrl: './navigation.component.scss',
})
export class NavigationComponent implements AfterViewInit {
  private readonly keyboardNav = inject(KeyboardNavigationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  protected readonly viewModeService = inject(ViewModeService);
  protected readonly localeService = inject(LocaleService);
  private readonly playbillService = inject(PlaybillDossierService);

  private readonly mainNav = viewChild<ElementRef<HTMLElement>>('mainNav');

  readonly locale = this.localeService.locale;
  readonly copy = this.localeService.copy;
  readonly cvPath = this.localeService.cvPath;
  readonly mobileMenuOpen = signal(false);
  readonly activeMenuTrigger = signal<HTMLElement | null>(null);

  constructor() {
    effect(() => {
      const isOpen = this.mobileMenuOpen();
      this.keyboardNav.isMobileMenuOpen?.set(isOpen);
      if (!isOpen) {
        const navEl = this.mainNav()?.nativeElement;
        if (navEl) {
          this.syncNavHeight(navEl.getBoundingClientRect().height);
        }
      }
    });

    this.destroyRef.onDestroy(() => {
      this.keyboardNav.isMobileMenuOpen?.set(false);
    });
  }

  ngAfterViewInit(): void {
    if (!isPlatformBrowser(this.platformId)) {
      return;
    }

    const navEl = this.mainNav()?.nativeElement;
    if (!navEl) {
      return;
    }

    this.syncNavHeight(navEl.getBoundingClientRect().height);

    if (typeof ResizeObserver === 'undefined') {
      return;
    }

    const observer = new ResizeObserver((entries) => {
      if (this.mobileMenuOpen()) {
        return;
      }
      const entry = entries[0];
      const measuredHeight =
        entry?.borderBoxSize?.[0]?.blockSize ?? navEl.getBoundingClientRect().height;
      this.syncNavHeight(measuredHeight);
    });

    observer.observe(navEl);
    this.destroyRef.onDestroy(() => {
      observer.disconnect();
      this.document.documentElement.style.removeProperty('--nav-height');
    });
  }

  private syncNavHeight(height: number): void {
    if (!Number.isFinite(height) || height <= 0) {
      return;
    }
    this.document.documentElement.style.setProperty('--nav-height', `${Math.ceil(height)}px`);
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

  openPlaybill(event: MouseEvent): void {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();
    this.playbillService.open({
      tab: 'brief',
      trigger: event.currentTarget instanceof HTMLElement ? event.currentTarget : null,
    });
  }

  openPlaybillFromDrawer(event: MouseEvent, fallbackTrigger?: HTMLElement | null): void {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      this.closeMobileMenu();
      return;
    }
    event.preventDefault();
    this.closeMobileMenu();
    this.playbillService.open({
      tab: 'brief',
      trigger:
        fallbackTrigger ??
        (event.currentTarget instanceof HTMLElement ? event.currentTarget : null),
    });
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
