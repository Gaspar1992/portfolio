import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  type AfterViewInit,
  afterRenderEffect,
  Component,
  computed,
  DestroyRef,
  type ElementRef,
  effect,
  inject,
  PLATFORM_ID,
  signal,
  untracked,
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

import { LocaleToggleGroupComponent } from '@shared/ui/locale-toggle-group/locale-toggle-group.component';
import { NavControlsComponent } from './nav-controls.component';

@Component({
  selector: 'app-navigation',
  imports: [LocaleToggleGroupComponent, NavControlsComponent, OverlayFocusDirective],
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
  private navResizeObserver: ResizeObserver | null = null;
  private navHeightSyncFrameId: number | null = null;
  private lastSyncedNavHeight: number | null = null;
  private wasMobileMenuOpen = false;

  readonly locale = this.localeService.locale;
  readonly copy = this.localeService.copy;
  readonly cvPath = this.localeService.cvPath;
  readonly mobileMenuOpen = signal(false);
  readonly activeMenuTrigger = signal<HTMLElement | null>(null);

  constructor() {
    effect(() => {
      if (!this.viewModeService.isDesktop()) {
        return;
      }
      untracked(() => {
        if (this.mobileMenuOpen()) {
          this.closeMobileMenu();
        }
        this.activeMenuTrigger.set(null);
      });
    });

    effect(() => {
      const isOpen = this.mobileMenuOpen();
      this.keyboardNav.isMobileMenuOpen?.set(isOpen);

      const wasOpen = this.wasMobileMenuOpen;
      this.wasMobileMenuOpen = isOpen;

      if (wasOpen && !isOpen && isPlatformBrowser(this.platformId)) {
        const navEl = this.mainNav()?.nativeElement;
        if (!navEl) {
          return;
        }
        if (this.navResizeObserver) {
          this.navResizeObserver.unobserve(navEl);
          this.navResizeObserver.observe(navEl);
        } else if (typeof ResizeObserver === 'undefined') {
          this.scheduleNavHeightSync(navEl);
        }
      }
    });

    afterRenderEffect(() => {
      const isOpen = this.mobileMenuOpen();
      this.viewModeService.isDesktop();
      if (!isOpen && typeof ResizeObserver === 'undefined') {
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

    this.destroyRef.onDestroy(() => {
      this.navResizeObserver?.disconnect();
      this.navResizeObserver = null;
      this.cancelScheduledNavHeightSync();
      this.lastSyncedNavHeight = null;
      this.document.documentElement.style.removeProperty('--nav-height');
    });

    if (typeof ResizeObserver === 'undefined') {
      this.scheduleNavHeightSync(navEl);
      return;
    }

    const observer = new ResizeObserver((entries) => {
      if (this.mobileMenuOpen()) {
        return;
      }
      const entry = entries[0];
      const measuredHeight =
        entry?.borderBoxSize?.[0]?.blockSize ??
        entry?.contentRect?.height ??
        navEl.getBoundingClientRect().height;
      this.syncNavHeight(measuredHeight);
    });

    this.navResizeObserver = observer;
    observer.observe(navEl);
  }

  private scheduleNavHeightSync(navEl: HTMLElement): void {
    if (typeof requestAnimationFrame !== 'function') {
      return;
    }
    this.cancelScheduledNavHeightSync();
    this.navHeightSyncFrameId = requestAnimationFrame(() => {
      this.navHeightSyncFrameId = null;
      if (this.mobileMenuOpen()) {
        return;
      }
      this.syncNavHeight(navEl.getBoundingClientRect().height);
    });
  }

  private cancelScheduledNavHeightSync(): void {
    if (this.navHeightSyncFrameId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.navHeightSyncFrameId);
    }
    this.navHeightSyncFrameId = null;
  }

  private syncNavHeight(height: number): void {
    if (!Number.isFinite(height) || height <= 0) {
      return;
    }
    const roundedHeight = Math.ceil(height);
    if (roundedHeight === this.lastSyncedNavHeight) {
      return;
    }
    this.lastSyncedNavHeight = roundedHeight;
    this.document.documentElement.style.setProperty('--nav-height', `${roundedHeight}px`);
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
