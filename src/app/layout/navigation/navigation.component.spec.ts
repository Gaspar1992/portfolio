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
      { id: 'skills', label: 'Skills' },
      { id: 'education', label: 'Education' },
      { id: 'projects', label: 'Projects' },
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
});
