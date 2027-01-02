import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import {
  KeyboardNavigationService,
  LocaleService,
  PlaybillDossierService,
  ViewModeService,
} from '@core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { NavigationComponent } from './navigation.component';

describe('NavigationComponent', () => {
  let component: NavigationComponent;
  let fixture: ComponentFixture<NavigationComponent>;
  let viewModeService: ViewModeService;

  const mockKeyboardNav = {
    getAllSections: vi.fn().mockReturnValue([
      { id: 'hero', label: 'Home' },
      { id: 'about', label: 'About' },
      { id: 'experience', label: 'Experience' },
      { id: 'projects', label: 'Projects' },
      { id: 'skills', label: 'Skills' },
      { id: 'education', label: 'Education' },
      { id: 'certifications', label: 'Certifications' },
      { id: 'contact', label: 'Contact' },
    ]),
    getCurrentSection: vi.fn().mockReturnValue({ id: 'hero', label: 'Home' }),
    navigateToSection: vi.fn(),
    requestSectionPrefetch: vi.fn(),
    isMobileMenuOpen: signal(false),
    isReelIndexOpen: signal(false),
    toggleReelIndex: vi.fn(),
  };

  beforeEach(async () => {
    mockKeyboardNav.navigateToSection.mockClear();
    mockKeyboardNav.requestSectionPrefetch.mockClear();
    mockKeyboardNav.toggleReelIndex.mockClear();
    mockKeyboardNav.isMobileMenuOpen.set(false);
    mockKeyboardNav.isReelIndexOpen.set(false);

    await TestBed.configureTestingModule({
      imports: [NavigationComponent],
      providers: [{ provide: KeyboardNavigationService, useValue: mockKeyboardNav }],
    }).compileComponents();

    viewModeService = TestBed.inject(ViewModeService);
    viewModeService.mode.set('cinema');
    viewModeService.theme.set('sepia');
    viewModeService.effectsPaused.set(false);
    viewModeService.isDesktop.set(true);

    fixture = TestBed.createComponent(NavigationComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    if (typeof window.localStorage?.removeItem === 'function') {
      window.localStorage.removeItem('portfolio_effects_paused');
      window.localStorage.removeItem('portfolio_theme');
      window.localStorage.removeItem('portfolio_view_mode');
    }
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should toggle mobile menu open and closed', () => {
    expect(component.mobileMenuOpen()).toBe(false);

    component.toggleMobileMenu();
    expect(component.mobileMenuOpen()).toBe(true);

    component.toggleMobileMenu();
    expect(component.mobileMenuOpen()).toBe(false);
  });

  it('should toggle mobile menu when toggle button is clicked', () => {
    const button = fixture.nativeElement.querySelector('.mobile-menu-toggle');
    expect(button).toBeTruthy();

    button.click();
    fixture.detectChanges();
    expect(component.mobileMenuOpen()).toBe(true);

    button.click();
    fixture.detectChanges();
    expect(component.mobileMenuOpen()).toBe(false);
  });

  it('should navigate to section and close mobile menu', () => {
    component.mobileMenuOpen.set(true);

    component.navigateToSection('experience');

    expect(mockKeyboardNav.navigateToSection).toHaveBeenCalledWith(2);
    expect(component.mobileMenuOpen()).toBe(false);
  });

  it('should handle non-existent section gracefully', () => {
    component.navigateToSection('unknown-section');
    expect(mockKeyboardNav.navigateToSection).not.toHaveBeenCalled();
  });

  it('should toggle view mode when toggle button is clicked', () => {
    const initialMode = component.isCinemaMode();
    component.toggleViewMode();
    expect(component.isCinemaMode()).toBe(!initialMode);
  });

  it('should display active theme label and dynamic accessible name on .noir-toggle', () => {
    const noirToggle: HTMLButtonElement = fixture.nativeElement.querySelector('.noir-toggle');
    expect(noirToggle).toBeTruthy();

    const label: HTMLElement | null = noirToggle.querySelector('.view-mode-label');
    const srOnly: HTMLElement | null = noirToggle.querySelector('.sr-only');
    expect(label?.textContent?.trim()).toBe('Sepia');
    expect(noirToggle.getAttribute('aria-label')).toBeNull();
    expect(srOnly?.textContent?.replace(/\s+/g, ' ').trim()).toBe('— Switch to Film Noir theme');
    expect(noirToggle.getAttribute('title')).toBe('Switch to Film Noir theme');
    expect(noirToggle.getAttribute('aria-pressed')).toBe('false');

    noirToggle.click();
    fixture.detectChanges();

    expect(label?.textContent?.trim()).toBe('Noir');
    expect(noirToggle.getAttribute('aria-label')).toBeNull();
    expect(srOnly?.textContent?.replace(/\s+/g, ' ').trim()).toBe('— Switch to Sepia theme');
    expect(noirToggle.getAttribute('title')).toBe('Switch to Sepia theme');
    expect(noirToggle.getAttribute('aria-pressed')).toBe('true');
  });

  it('should display active view label and dynamic accessible name on .view-mode-toggle', () => {
    const viewToggle: HTMLButtonElement = fixture.nativeElement.querySelector('.view-mode-toggle');
    expect(viewToggle).toBeTruthy();

    const label: HTMLElement | null = viewToggle.querySelector('.view-mode-label');
    const srOnly: HTMLElement | null = viewToggle.querySelector('.sr-only');
    expect(label?.textContent?.trim()).toBe('Cinema');
    expect(viewToggle.getAttribute('aria-label')).toBeNull();
    expect(srOnly?.textContent?.replace(/\s+/g, ' ').trim()).toBe('— Switch to classic view');
    expect(viewToggle.getAttribute('title')).toBe('Switch to classic view');
    expect(viewToggle.getAttribute('aria-pressed')).toBe('true');

    viewToggle.click();
    fixture.detectChanges();

    expect(label?.textContent?.trim()).toBe('Classic');
    expect(viewToggle.getAttribute('aria-label')).toBeNull();
    expect(srOnly?.textContent?.replace(/\s+/g, ' ').trim()).toBe('— Switch to cinema view');
    expect(viewToggle.getAttribute('title')).toBe('Switch to cinema view');
    expect(viewToggle.getAttribute('aria-pressed')).toBe('false');
  });

  it('should render .effects-toggle only in Desktop Cinema Mode with dynamic labels and no aria-pressed', () => {
    const effectsButton = fixture.nativeElement.querySelector(
      '.effects-toggle'
    ) as HTMLButtonElement | null;
    expect(effectsButton).toBeTruthy();
    expect(effectsButton?.getAttribute('aria-label')).toBe('Pause ambient effects');
    expect(effectsButton?.getAttribute('title')).toBe('Pause ambient effects');
    expect(effectsButton?.getAttribute('aria-pressed')).toBeNull();

    effectsButton?.click();
    fixture.detectChanges();

    expect(component.effectsPaused()).toBe(true);
    expect(effectsButton?.getAttribute('aria-label')).toBe('Resume ambient effects');
    expect(effectsButton?.getAttribute('title')).toBe('Resume ambient effects');
    expect(effectsButton?.getAttribute('aria-pressed')).toBeNull();

    // Hide in Classic Mode
    component.toggleViewMode();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.effects-toggle')).toBeNull();

    // Restore Cinema Mode, hide on mobile viewport (< 1024px)
    viewModeService.mode.set('cinema');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.effects-toggle')).toBeTruthy();

    viewModeService.isDesktop.set(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.effects-toggle')).toBeNull();
  });

  it('should render the reel progress hairline outside Desktop Cinema Mode and hide it in Desktop Cinema Mode', () => {
    // Desktop Cinema Mode: hidden
    viewModeService.mode.set('cinema');
    viewModeService.isDesktop.set(true);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="reel-progress-bar"]')).toBeNull();

    // Desktop Classic Mode: shown
    viewModeService.mode.set('standard');
    fixture.detectChanges();
    const classicBar = fixture.nativeElement.querySelector(
      '[data-testid="reel-progress-bar"]'
    ) as HTMLElement | null;
    expect(classicBar).toBeTruthy();
    expect(classicBar?.getAttribute('aria-hidden')).toBe('true');

    // Mobile viewport (even if mode preference is cinema): shown
    viewModeService.mode.set('cinema');
    viewModeService.isDesktop.set(false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-testid="reel-progress-bar"]')).toBeTruthy();
  });

  it('should render backdrop scrim when mobile menu is open and close on scrim click', () => {
    expect(fixture.nativeElement.querySelector('[data-testid="mobile-nav-scrim"]')).toBeNull();

    component.toggleMobileMenu();
    fixture.detectChanges();

    const scrim = fixture.nativeElement.querySelector(
      '[data-testid="mobile-nav-scrim"]'
    ) as HTMLButtonElement | null;
    expect(scrim).toBeTruthy();
    expect(mockKeyboardNav.isMobileMenuOpen()).toBe(true);

    scrim?.click();
    fixture.detectChanges();

    expect(component.mobileMenuOpen()).toBe(false);
    expect(mockKeyboardNav.isMobileMenuOpen()).toBe(false);
    expect(fixture.nativeElement.querySelector('[data-testid="mobile-nav-scrim"]')).toBeNull();
  });

  it('should trap Tab and Shift+Tab focus inside nav when mobile menu is open', () => {
    const nav = fixture.nativeElement.querySelector('nav.main-nav') as HTMLElement;
    const firstNavLink = fixture.nativeElement.querySelector('.nav-link') as HTMLAnchorElement;
    const noirToggle = fixture.nativeElement.querySelector('.noir-toggle') as HTMLButtonElement;

    component.toggleMobileMenu();
    fixture.detectChanges();

    // Pressing Shift+Tab on first visible focusable wraps to last visible focusable inside nav
    firstNavLink.focus();
    const shiftTab = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    nav.dispatchEvent(shiftTab);
    expect(shiftTab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(noirToggle);

    // Pressing Tab on last visible focusable wraps back to first visible focusable inside nav
    const forwardTab = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    nav.dispatchEvent(forwardTab);
    expect(forwardTab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(firstNavLink);
  });

  it('should close mobile menu and restore focus to .mobile-menu-toggle on Escape', () => {
    const nav = fixture.nativeElement.querySelector('nav.main-nav') as HTMLElement;
    const toggleBtn = fixture.nativeElement.querySelector(
      '.mobile-menu-toggle'
    ) as HTMLButtonElement;
    const firstLink = fixture.nativeElement.querySelector('.nav-link') as HTMLAnchorElement;

    toggleBtn.click();
    fixture.detectChanges();
    firstLink.focus();

    expect(nav.classList.contains('mobile-open')).toBe(true);
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('true');

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    fixture.detectChanges();

    expect(component.mobileMenuOpen()).toBe(false);
    expect(nav.classList.contains('mobile-open')).toBe(false);
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(toggleBtn);
  });

  it('should close mobile menu on nav link selection without snapping focus back to toggle', () => {
    const toggleBtn = fixture.nativeElement.querySelector(
      '.mobile-menu-toggle'
    ) as HTMLButtonElement;
    const experienceLink = fixture.nativeElement.querySelector(
      'a[href="#experience"]'
    ) as HTMLAnchorElement;

    toggleBtn.click();
    fixture.detectChanges();
    experienceLink.focus();

    experienceLink.click();
    fixture.detectChanges();

    expect(mockKeyboardNav.navigateToSection).toHaveBeenCalledWith(2);
    expect(component.mobileMenuOpen()).toBe(false);
    expect(document.activeElement).not.toBe(toggleBtn);
  });

  it('should close mobile menu and restore focus to .mobile-reel-indicator on Escape when opened by it', () => {
    const nav = fixture.nativeElement.querySelector('nav.main-nav') as HTMLElement;
    const reelIndicator = fixture.nativeElement.querySelector(
      '[data-testid="mobile-reel-indicator"]'
    ) as HTMLButtonElement;
    const firstLink = fixture.nativeElement.querySelector('.nav-link') as HTMLAnchorElement;

    reelIndicator.click();
    fixture.detectChanges();
    firstLink.focus();

    expect(nav.classList.contains('mobile-open')).toBe(true);
    expect(reelIndicator.getAttribute('aria-expanded')).toBe('true');

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    fixture.detectChanges();

    expect(component.mobileMenuOpen()).toBe(false);
    expect(nav.classList.contains('mobile-open')).toBe(false);
    expect(reelIndicator.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(reelIndicator);
  });

  it('should close mobile menu on nav link selection without snapping focus back to .mobile-reel-indicator', () => {
    const toggleBtn = fixture.nativeElement.querySelector(
      '.mobile-menu-toggle'
    ) as HTMLButtonElement;
    const reelIndicator = fixture.nativeElement.querySelector(
      '[data-testid="mobile-reel-indicator"]'
    ) as HTMLButtonElement;
    const experienceLink = fixture.nativeElement.querySelector(
      'a[href="#experience"]'
    ) as HTMLAnchorElement;

    reelIndicator.click();
    fixture.detectChanges();
    experienceLink.focus();

    experienceLink.click();
    fixture.detectChanges();

    expect(mockKeyboardNav.navigateToSection).toHaveBeenCalledWith(2);
    expect(component.mobileMenuOpen()).toBe(false);
    expect(document.activeElement).not.toBe(reelIndicator);
    expect(document.activeElement).not.toBe(toggleBtn);
  });

  it('should render compact reel indicator with formatted reel number and active section label', () => {
    const indicator = fixture.nativeElement.querySelector(
      '[data-testid="mobile-reel-indicator"]'
    ) as HTMLButtonElement | null;
    expect(indicator).toBeTruthy();
    expect(indicator?.querySelector('.mobile-reel-text')?.textContent?.trim()).toBe(
      'REEL 01 / 08 • Home'
    );
    expect(indicator?.getAttribute('aria-label')).toBeNull();
    expect(indicator?.getAttribute('aria-expanded')).toBe('false');
    expect(indicator?.getAttribute('aria-controls')).toBe('nav-list');

    indicator?.click();
    fixture.detectChanges();

    expect(component.mobileMenuOpen()).toBe(true);
    expect(indicator?.getAttribute('aria-expanded')).toBe('true');
  });

  it('should include Home link first, place Projects after Experience, and render persistent Download CV links', () => {
    const sectionLinks = Array.from(
      fixture.nativeElement.querySelectorAll('#nav-list a.nav-link:not(.nav-drawer-cv-link)')
    ) as HTMLAnchorElement[];
    const hrefs = sectionLinks.map((link) => link.getAttribute('href'));
    expect(hrefs).toEqual([
      '#hero',
      '#about',
      '#experience',
      '#projects',
      '#skills',
      '#education',
      '#certifications',
      '#contact',
    ]);

    const homeLink = sectionLinks[0];
    expect(homeLink.textContent?.trim()).toBe('Home');
    expect(homeLink.getAttribute('aria-current')).toBe('location');
    homeLink.click();
    expect(mockKeyboardNav.navigateToSection).toHaveBeenCalledWith(0);

    const desktopCv = fixture.nativeElement.querySelector(
      '[data-testid="nav-cv-link"]'
    ) as HTMLButtonElement | null;
    expect(desktopCv).toBeTruthy();
    expect(desktopCv?.tagName).toBe('BUTTON');
    expect(desktopCv?.getAttribute('type')).toBe('button');
    expect(desktopCv?.getAttribute('aria-haspopup')).toBe('dialog');
    expect(desktopCv?.getAttribute('aria-controls')).toBeNull();
    expect(desktopCv?.hasAttribute('href')).toBe(false);
    expect(desktopCv?.hasAttribute('download')).toBe(false);
    expect(desktopCv?.textContent?.trim()).toBe('Preview & Download CV');

    const drawerCv = fixture.nativeElement.querySelector(
      '[data-testid="nav-drawer-cv-link"]'
    ) as HTMLButtonElement | null;
    expect(drawerCv).toBeTruthy();
    expect(drawerCv?.tagName).toBe('BUTTON');
    expect(drawerCv?.getAttribute('type')).toBe('button');
    expect(drawerCv?.getAttribute('aria-haspopup')).toBe('dialog');
    expect(drawerCv?.getAttribute('aria-controls')).toBeNull();
    expect(drawerCv?.hasAttribute('href')).toBe(false);
    expect(drawerCv?.hasAttribute('download')).toBe(false);
    expect(drawerCv?.textContent?.trim()).toBe('Preview & Download CV');

    const playbillService = TestBed.inject(PlaybillDossierService);
    const openSpy = vi.spyOn(playbillService, 'open');
    const mobileToggle = fixture.nativeElement.querySelector(
      '.mobile-menu-toggle'
    ) as HTMLButtonElement | null;

    desktopCv?.click();
    expect(openSpy).toHaveBeenCalledWith({
      tab: 'cv',
      trigger: desktopCv,
    });

    drawerCv?.click();
    expect(openSpy).toHaveBeenCalledWith({
      tab: 'cv',
      trigger: mobileToggle,
    });
    playbillService.close();
  });

  it('should toggle locale between EN and ES and update CV trigger labels and aria-pressed states', async () => {
    const localeService = TestBed.inject(LocaleService);
    const enBtn = fixture.nativeElement.querySelector(
      '[data-testid="lang-switch-en"]'
    ) as HTMLButtonElement | null;
    const esBtn = fixture.nativeElement.querySelector(
      '[data-testid="lang-switch-es"]'
    ) as HTMLButtonElement | null;
    const desktopCv = fixture.nativeElement.querySelector(
      '[data-testid="nav-cv-link"]'
    ) as HTMLButtonElement | null;
    const drawerCv = fixture.nativeElement.querySelector(
      '[data-testid="nav-drawer-cv-link"]'
    ) as HTMLButtonElement | null;

    expect(enBtn).toBeTruthy();
    expect(esBtn).toBeTruthy();
    expect(enBtn?.getAttribute('aria-pressed')).toBe('true');
    expect(esBtn?.getAttribute('aria-pressed')).toBe('false');
    expect(desktopCv?.textContent?.trim()).toBe('Preview & Download CV');

    esBtn?.click();
    fixture.detectChanges();
    await localeService.loadCopy();
    fixture.detectChanges();

    try {
      expect(enBtn?.getAttribute('aria-pressed')).toBe('false');
      expect(esBtn?.getAttribute('aria-pressed')).toBe('true');
      expect(desktopCv?.textContent?.trim()).toBe('Ver y descargar CV');
      expect(drawerCv?.textContent?.trim()).toBe('Ver y descargar CV');

      const effectsBtn = fixture.nativeElement.querySelector(
        '.effects-toggle'
      ) as HTMLButtonElement | null;
      expect(effectsBtn?.getAttribute('aria-label')).toBe('Pausar efectos ambientales');
      const viewToggle = fixture.nativeElement.querySelector(
        '.view-mode-toggle'
      ) as HTMLButtonElement | null;
      expect(viewToggle?.querySelector('.view-mode-label')?.textContent?.trim()).toBe('Cine');
      expect(viewToggle?.getAttribute('aria-label')).toBeNull();
      expect(viewToggle?.querySelector('.sr-only')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
        '— Cambiar a vista clásica'
      );
      const noirToggle = fixture.nativeElement.querySelector(
        '.noir-toggle'
      ) as HTMLButtonElement | null;
      expect(noirToggle?.getAttribute('aria-label')).toBeNull();
      expect(noirToggle?.querySelector('span[lang="en"]')?.textContent?.trim()).toBe('Film Noir');

      component.toggleMobileMenu();
      fixture.detectChanges();
      const scrim = fixture.nativeElement.querySelector(
        '[data-testid="mobile-nav-scrim"]'
      ) as HTMLButtonElement | null;
      expect(scrim?.getAttribute('aria-label')).toBe('Cerrar menú de navegación');
      component.closeMobileMenu();
      fixture.detectChanges();
    } finally {
      // Restore EN for test isolation
      enBtn?.click();
      fixture.detectChanges();
    }
    expect(desktopCv?.textContent?.trim()).toBe('Preview & Download CV');
  });

  it('should observe .main-nav height with ResizeObserver and sync --nav-height on document root', () => {
    const originalResizeObserver = globalThis.ResizeObserver;
    let observedCallback: ResizeObserverCallback | null = null;
    const observeSpy = vi.fn();
    const disconnectSpy = vi.fn();

    class MockResizeObserver {
      constructor(callback: ResizeObserverCallback) {
        observedCallback = callback;
      }
      observe = observeSpy;
      unobserve = vi.fn();
      disconnect = disconnectSpy;
    }

    globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;

    try {
      const localFixture = TestBed.createComponent(NavigationComponent);
      localFixture.detectChanges();

      const navEl = localFixture.nativeElement.querySelector('nav.main-nav') as HTMLElement;
      expect(observeSpy).toHaveBeenCalledWith(navEl);
      expect(observedCallback).toBeTruthy();

      const callback = observedCallback as unknown as ResizeObserverCallback;
      callback(
        [
          {
            target: navEl,
            borderBoxSize: [{ blockSize: 118.2, inlineSize: 1280 }],
          } as unknown as ResizeObserverEntry,
        ],
        {} as ResizeObserver
      );
      expect(document.documentElement.style.getPropertyValue('--nav-height')).toBe('119px');

      // Should not overwrite --nav-height while mobile drawer is open
      localFixture.componentInstance.mobileMenuOpen.set(true);
      localFixture.detectChanges();
      callback(
        [
          {
            target: navEl,
            borderBoxSize: [{ blockSize: 420, inlineSize: 390 }],
          } as unknown as ResizeObserverEntry,
        ],
        {} as ResizeObserver
      );
      expect(document.documentElement.style.getPropertyValue('--nav-height')).toBe('119px');

      localFixture.destroy();
      expect(disconnectSpy).toHaveBeenCalled();
      expect(document.documentElement.style.getPropertyValue('--nav-height')).toBe('');
    } finally {
      globalThis.ResizeObserver = originalResizeObserver;
      document.documentElement.style.removeProperty('--nav-height');
    }
  });

  it('should avoid synchronous getBoundingClientRect on startup and deduplicate --nav-height writes', () => {
    const originalResizeObserver = globalThis.ResizeObserver;
    let observedCallback: ResizeObserverCallback | null = null;

    class MockResizeObserver {
      constructor(callback: ResizeObserverCallback) {
        observedCallback = callback;
      }
      observe = vi.fn();
      unobserve = vi.fn();
      disconnect = vi.fn();
    }

    globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;
    const rectSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect');
    const setPropertySpy = vi.spyOn(document.documentElement.style, 'setProperty');

    try {
      const localFixture = TestBed.createComponent(NavigationComponent);
      localFixture.detectChanges();

      expect(rectSpy).not.toHaveBeenCalled();
      expect(setPropertySpy).not.toHaveBeenCalledWith('--nav-height', expect.anything());

      const navEl = localFixture.nativeElement.querySelector('nav.main-nav') as HTMLElement;
      const callback = observedCallback as unknown as ResizeObserverCallback;

      // Initial ResizeObserver notification writes --nav-height once
      callback(
        [
          {
            target: navEl,
            borderBoxSize: [{ blockSize: 64.1, inlineSize: 1280 }],
          } as unknown as ResizeObserverEntry,
        ],
        {} as ResizeObserver
      );
      expect(document.documentElement.style.getPropertyValue('--nav-height')).toBe('65px');
      expect(setPropertySpy).toHaveBeenCalledTimes(1);

      // Equal rounded pixel height (Math.ceil(64.9) === 65) skips redundant write
      callback(
        [
          {
            target: navEl,
            borderBoxSize: [{ blockSize: 64.9, inlineSize: 1280 }],
          } as unknown as ResizeObserverEntry,
        ],
        {} as ResizeObserver
      );
      expect(setPropertySpy).toHaveBeenCalledTimes(1);

      // Falls back to contentRect.height before getBoundingClientRect() when borderBoxSize is absent
      callback(
        [
          {
            target: navEl,
            contentRect: { height: 79.4 },
          } as unknown as ResizeObserverEntry,
        ],
        {} as ResizeObserver
      );
      expect(document.documentElement.style.getPropertyValue('--nav-height')).toBe('80px');
      expect(setPropertySpy).toHaveBeenCalledTimes(2);
      expect(rectSpy).not.toHaveBeenCalled();

      localFixture.destroy();
    } finally {
      rectSpy.mockRestore();
      setPropertySpy.mockRestore();
      globalThis.ResizeObserver = originalResizeObserver;
      document.documentElement.style.removeProperty('--nav-height');
    }
  });

  it('should re-observe .main-nav asynchronously when mobile drawer closes from open to closed', () => {
    const originalResizeObserver = globalThis.ResizeObserver;
    const observeSpy = vi.fn();
    const unobserveSpy = vi.fn();
    const disconnectSpy = vi.fn();

    class MockResizeObserver {
      observe = observeSpy;
      unobserve = unobserveSpy;
      disconnect = disconnectSpy;
    }

    globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;
    const rectSpy = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect');

    try {
      const localFixture = TestBed.createComponent(NavigationComponent);
      localFixture.detectChanges();

      const navEl = localFixture.nativeElement.querySelector('nav.main-nav') as HTMLElement;
      expect(observeSpy).toHaveBeenCalledTimes(1);
      expect(unobserveSpy).not.toHaveBeenCalled();

      // Opening the drawer should not trigger re-observe or synchronous measurement
      localFixture.componentInstance.mobileMenuOpen.set(true);
      localFixture.detectChanges();
      expect(observeSpy).toHaveBeenCalledTimes(1);
      expect(unobserveSpy).not.toHaveBeenCalled();
      expect(rectSpy).not.toHaveBeenCalled();

      // Closing the drawer (true -> false) re-observes navEl asynchronously
      localFixture.componentInstance.mobileMenuOpen.set(false);
      localFixture.detectChanges();
      expect(unobserveSpy).toHaveBeenCalledTimes(1);
      expect(unobserveSpy).toHaveBeenCalledWith(navEl);
      expect(observeSpy).toHaveBeenCalledTimes(2);
      expect(observeSpy).toHaveBeenLastCalledWith(navEl);
      expect(rectSpy).not.toHaveBeenCalled();

      localFixture.destroy();
    } finally {
      rectSpy.mockRestore();
      globalThis.ResizeObserver = originalResizeObserver;
      document.documentElement.style.removeProperty('--nav-height');
    }
  });

  it('should fall back to requestAnimationFrame when ResizeObserver is undefined and cancel on destroy', () => {
    const originalResizeObserver = globalThis.ResizeObserver;
    const pendingCallbacks = new Map<number, FrameRequestCallback>();
    let nextFrameId = 1;

    const rafSpy = vi
      .spyOn(globalThis, 'requestAnimationFrame')
      .mockImplementation((cb: FrameRequestCallback) => {
        const id = nextFrameId++;
        pendingCallbacks.set(id, cb);
        return id;
      });
    const cafSpy = vi.spyOn(globalThis, 'cancelAnimationFrame').mockImplementation((id: number) => {
      pendingCallbacks.delete(id);
    });

    globalThis.ResizeObserver = undefined as unknown as typeof ResizeObserver;

    try {
      const localFixture = TestBed.createComponent(NavigationComponent);
      localFixture.detectChanges();

      const navEl = localFixture.nativeElement.querySelector('nav.main-nav') as HTMLElement;
      const rectSpy = vi
        .spyOn(navEl, 'getBoundingClientRect')
        .mockReturnValue({ height: 72.3 } as DOMRect);

      // Should not have measured synchronously before rAF runs
      expect(rectSpy).not.toHaveBeenCalled();
      expect(pendingCallbacks.size).toBeGreaterThanOrEqual(1);

      // Flush scheduled rAF callbacks
      const initialCallbacks = Array.from(pendingCallbacks.entries());
      pendingCallbacks.clear();
      for (const [, cb] of initialCallbacks) {
        cb(16);
      }

      expect(rectSpy).toHaveBeenCalledTimes(1);
      expect(document.documentElement.style.getPropertyValue('--nav-height')).toBe('73px');

      // Open and close mobile drawer -> schedules another rAF measurement
      rectSpy.mockReturnValue({ height: 84.1 } as DOMRect);
      localFixture.componentInstance.mobileMenuOpen.set(true);
      localFixture.detectChanges();
      localFixture.componentInstance.mobileMenuOpen.set(false);
      localFixture.detectChanges();

      const closeCallbacks = Array.from(pendingCallbacks.entries());
      pendingCallbacks.clear();
      for (const [, cb] of closeCallbacks) {
        cb(32);
      }

      expect(document.documentElement.style.getPropertyValue('--nav-height')).toBe('85px');

      // Trigger another close without flushing rAF, then destroy -> pending frame must be cancelled
      localFixture.componentInstance.mobileMenuOpen.set(true);
      localFixture.detectChanges();
      localFixture.componentInstance.mobileMenuOpen.set(false);
      localFixture.detectChanges();

      const pendingFrameIds = Array.from(pendingCallbacks.keys());
      expect(pendingFrameIds.length).toBeGreaterThanOrEqual(1);

      localFixture.destroy();
      expect(cafSpy).toHaveBeenCalled();
      expect(document.documentElement.style.getPropertyValue('--nav-height')).toBe('');
    } finally {
      rafSpy.mockRestore();
      cafSpy.mockRestore();
      globalThis.ResizeObserver = originalResizeObserver;
      document.documentElement.style.removeProperty('--nav-height');
    }
  });

  it('should request prefetch for only the hovered or focused deferred navigation link', () => {
    const projectsLink = fixture.nativeElement.querySelector(
      'a[href="#projects"]'
    ) as HTMLAnchorElement;
    const contactLink = fixture.nativeElement.querySelector(
      'a[href="#contact"]'
    ) as HTMLAnchorElement;

    expect(projectsLink).toBeTruthy();
    expect(contactLink).toBeTruthy();

    projectsLink.dispatchEvent(new MouseEvent('mouseenter'));
    expect(mockKeyboardNav.requestSectionPrefetch).toHaveBeenCalledTimes(1);
    expect(mockKeyboardNav.requestSectionPrefetch).toHaveBeenCalledWith('projects');

    mockKeyboardNav.requestSectionPrefetch.mockClear();

    contactLink.dispatchEvent(new FocusEvent('focus'));
    expect(mockKeyboardNav.requestSectionPrefetch).toHaveBeenCalledTimes(1);
    expect(mockKeyboardNav.requestSectionPrefetch).toHaveBeenCalledWith('contact');
  });

  it('should auto-close mobile menu on desktop resize without restoring focus to hidden toggle and resync --nav-height', () => {
    const originalResizeObserver = globalThis.ResizeObserver;
    let observedCallback: ResizeObserverCallback | null = null;
    const observeSpy = vi.fn();
    const unobserveSpy = vi.fn();

    class MockResizeObserver {
      constructor(callback: ResizeObserverCallback) {
        observedCallback = callback;
      }
      observe = observeSpy;
      unobserve = unobserveSpy;
      disconnect = vi.fn();
    }

    globalThis.ResizeObserver = MockResizeObserver as unknown as typeof ResizeObserver;

    try {
      const localFixture = TestBed.createComponent(NavigationComponent);
      const localComponent = localFixture.componentInstance;
      localFixture.detectChanges();

      const nav = localFixture.nativeElement.querySelector('nav.main-nav') as HTMLElement;
      const toggleBtn = localFixture.nativeElement.querySelector(
        '.mobile-menu-toggle'
      ) as HTMLButtonElement;
      const firstLink = localFixture.nativeElement.querySelector('.nav-link') as HTMLAnchorElement;
      const callback = observedCallback as unknown as ResizeObserverCallback;

      viewModeService.isDesktop.set(false);
      localFixture.detectChanges();
      callback(
        [
          {
            target: nav,
            borderBoxSize: [{ blockSize: 62, inlineSize: 768 }],
          } as unknown as ResizeObserverEntry,
        ],
        {} as ResizeObserver
      );

      toggleBtn.click();
      localFixture.detectChanges();
      firstLink.focus();

      expect(localComponent.mobileMenuOpen()).toBe(true);
      expect(localComponent.activeMenuTrigger()).toBe(toggleBtn);
      expect(mockKeyboardNav.isMobileMenuOpen()).toBe(true);
      expect(nav.classList.contains('mobile-open')).toBe(true);
      expect(document.documentElement.style.getPropertyValue('--nav-height')).toBe('62px');

      viewModeService.isDesktop.set(true);
      localFixture.detectChanges();

      expect(localComponent.mobileMenuOpen()).toBe(false);
      expect(localComponent.activeMenuTrigger()).toBeNull();
      expect(mockKeyboardNav.isMobileMenuOpen()).toBe(false);
      expect(nav.classList.contains('mobile-open')).toBe(false);
      expect(document.activeElement).not.toBe(toggleBtn);
      expect(unobserveSpy).toHaveBeenCalledWith(nav);
      expect(observeSpy).toHaveBeenCalledTimes(2);

      callback(
        [
          {
            target: nav,
            borderBoxSize: [{ blockSize: 64, inlineSize: 1280 }],
          } as unknown as ResizeObserverEntry,
        ],
        {} as ResizeObserver
      );
      expect(document.documentElement.style.getPropertyValue('--nav-height')).toBe('64px');

      localFixture.destroy();
    } finally {
      globalThis.ResizeObserver = originalResizeObserver;
      document.documentElement.style.removeProperty('--nav-height');
    }
  });

  it('should render nav-reel-index-trigger only outside Desktop Cinema Mode and toggle Reel Index with trigger element', () => {
    // Hidden in Desktop Cinema Mode (.screen-indicator owns the trigger)
    expect(
      fixture.nativeElement.querySelector('[data-testid="nav-reel-index-trigger"]')
    ).toBeNull();

    // Visible in Classic Mode
    viewModeService.mode.set('standard');
    fixture.detectChanges();

    const trigger = fixture.nativeElement.querySelector(
      '[data-testid="nav-reel-index-trigger"]'
    ) as HTMLButtonElement | null;
    expect(trigger).toBeTruthy();
    expect(trigger?.getAttribute('aria-haspopup')).toBe('dialog');
    expect(trigger?.getAttribute('aria-expanded')).toBe('false');

    trigger?.click();
    expect(mockKeyboardNav.toggleReelIndex).toHaveBeenCalledWith(trigger);

    mockKeyboardNav.isReelIndexOpen.set(true);
    fixture.detectChanges();
    expect(trigger?.getAttribute('aria-expanded')).toBe('true');

    // Visible on mobile even when preferred mode is cinema
    viewModeService.mode.set('cinema');
    viewModeService.isDesktop.set(false);
    fixture.detectChanges();
    expect(
      fixture.nativeElement.querySelector('[data-testid="nav-reel-index-trigger"]')
    ).toBeTruthy();
  });
});
