import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { KeyboardNavigationService } from '@core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NavigationComponent } from './navigation.component';

describe('NavigationComponent', () => {
  let component: NavigationComponent;
  let fixture: ComponentFixture<NavigationComponent>;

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
  };

  beforeEach(async () => {
    mockKeyboardNav.navigateToSection.mockClear();

    await TestBed.configureTestingModule({
      imports: [NavigationComponent],
      providers: [{ provide: KeyboardNavigationService, useValue: mockKeyboardNav }],
    }).compileComponents();

    fixture = TestBed.createComponent(NavigationComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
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

  it('should expose stable accessible text and aria-pressed state on .noir-toggle', () => {
    const noirToggle: HTMLButtonElement = fixture.nativeElement.querySelector('.noir-toggle');
    expect(noirToggle).toBeTruthy();
    expect(noirToggle.getAttribute('aria-label')).toBeNull();

    const label: HTMLElement | null = noirToggle.querySelector('.view-mode-label');
    expect(label?.textContent?.trim()).toBe('Noir theme');
    expect(noirToggle.querySelector('.sr-only')?.textContent).toBe(' theme');

    const initialPressed = noirToggle.getAttribute('aria-pressed');
    expect(initialPressed).toBe(String(component.isNoir()));

    noirToggle.click();
    fixture.detectChanges();

    expect(noirToggle.getAttribute('aria-pressed')).toBe(
      initialPressed === 'true' ? 'false' : 'true'
    );
    expect(label?.textContent?.trim()).toBe('Noir theme');
    expect(noirToggle.getAttribute('aria-label')).toBeNull();
  });

  it('should expose stable Cinema Mode label and aria-pressed state on .view-mode-toggle', () => {
    const viewToggle: HTMLButtonElement = fixture.nativeElement.querySelector('.view-mode-toggle');
    expect(viewToggle).toBeTruthy();
    expect(viewToggle.getAttribute('aria-label')).toBeNull();

    const label: HTMLElement | null = viewToggle.querySelector('.view-mode-label');
    expect(label?.textContent?.trim()).toBe('Cinema Mode');

    const initialPressed = viewToggle.getAttribute('aria-pressed');
    expect(initialPressed).toBe(String(component.isCinemaMode()));

    viewToggle.click();
    fixture.detectChanges();

    expect(viewToggle.getAttribute('aria-pressed')).toBe(
      initialPressed === 'true' ? 'false' : 'true'
    );
    expect(label?.textContent?.trim()).toBe('Cinema Mode');
    expect(viewToggle.getAttribute('aria-label')).toBeNull();
  });

  it('should render effects-toggle in both Cinema and Classic modes with stable label and aria-pressed', () => {
    const effectsButton = fixture.nativeElement.querySelector(
      '.effects-toggle'
    ) as HTMLButtonElement | null;
    expect(effectsButton).toBeTruthy();
    expect(effectsButton?.getAttribute('aria-label')).toBe('Pause ambient effects');
    expect(effectsButton?.getAttribute('aria-pressed')).toBe(String(component.effectsPaused()));

    const initialPaused = component.effectsPaused();
    effectsButton?.click();
    fixture.detectChanges();

    expect(component.effectsPaused()).toBe(!initialPaused);
    expect(effectsButton?.getAttribute('aria-pressed')).toBe(String(!initialPaused));
    expect(effectsButton?.getAttribute('aria-label')).toBe('Pause ambient effects');

    // Switch view mode and verify .effects-toggle remains rendered with preserved state
    component.toggleViewMode();
    fixture.detectChanges();

    const buttonAfterModeSwitch = fixture.nativeElement.querySelector(
      '.effects-toggle'
    ) as HTMLButtonElement | null;
    expect(buttonAfterModeSwitch).toBeTruthy();
    expect(buttonAfterModeSwitch?.getAttribute('aria-pressed')).toBe(String(!initialPaused));
    expect(buttonAfterModeSwitch?.getAttribute('aria-label')).toBe('Pause ambient effects');

    // Restore state for isolation
    if (component.effectsPaused() !== initialPaused) {
      component.toggleEffects();
    }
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
    ) as HTMLAnchorElement | null;
    expect(desktopCv).toBeTruthy();
    expect(desktopCv?.getAttribute('href')).toBe('cv-gaspar-rodriguez.pdf');
    expect(desktopCv?.hasAttribute('download')).toBe(true);

    const drawerCv = fixture.nativeElement.querySelector(
      '[data-testid="nav-drawer-cv-link"]'
    ) as HTMLAnchorElement | null;
    expect(drawerCv).toBeTruthy();
    expect(drawerCv?.getAttribute('href')).toBe('cv-gaspar-rodriguez.pdf');
    expect(drawerCv?.hasAttribute('download')).toBe(true);
  });

  it('should toggle locale between EN and ES and update CV hrefs and aria-pressed states', () => {
    const enBtn = fixture.nativeElement.querySelector(
      '[data-testid="lang-switch-en"]'
    ) as HTMLButtonElement | null;
    const esBtn = fixture.nativeElement.querySelector(
      '[data-testid="lang-switch-es"]'
    ) as HTMLButtonElement | null;
    const desktopCv = fixture.nativeElement.querySelector(
      '[data-testid="nav-cv-link"]'
    ) as HTMLAnchorElement | null;
    const drawerCv = fixture.nativeElement.querySelector(
      '[data-testid="nav-drawer-cv-link"]'
    ) as HTMLAnchorElement | null;

    expect(enBtn).toBeTruthy();
    expect(esBtn).toBeTruthy();
    expect(enBtn?.getAttribute('aria-pressed')).toBe('true');
    expect(esBtn?.getAttribute('aria-pressed')).toBe('false');
    expect(desktopCv?.getAttribute('href')).toBe('cv-gaspar-rodriguez.pdf');

    esBtn?.click();
    fixture.detectChanges();

    expect(enBtn?.getAttribute('aria-pressed')).toBe('false');
    expect(esBtn?.getAttribute('aria-pressed')).toBe('true');
    expect(desktopCv?.getAttribute('href')).toBe('cv-gaspar-rodriguez-es.pdf');
    expect(drawerCv?.getAttribute('href')).toBe('cv-gaspar-rodriguez-es.pdf');
    expect(desktopCv?.textContent).toContain('Descargar CV');

    // Restore EN for test isolation
    enBtn?.click();
    fixture.detectChanges();
    expect(desktopCv?.getAttribute('href')).toBe('cv-gaspar-rodriguez.pdf');
  });
});
