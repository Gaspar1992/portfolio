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

  it('should close mobile menu on Escape and return focus to toggle button', () => {
    const button = fixture.nativeElement.querySelector('.mobile-menu-toggle') as HTMLButtonElement;
    const focusSpy = vi.spyOn(button, 'focus');

    button.click();
    fixture.detectChanges();
    expect(component.mobileMenuOpen()).toBe(true);
    expect(button.getAttribute('aria-expanded')).toBe('true');

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();

    expect(component.mobileMenuOpen()).toBe(false);
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(focusSpy).toHaveBeenCalledTimes(1);
  });

  it('should not focus toggle button on Escape when mobile menu is already closed', () => {
    const button = fixture.nativeElement.querySelector('.mobile-menu-toggle') as HTMLButtonElement;
    const focusSpy = vi.spyOn(button, 'focus');

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();

    expect(component.mobileMenuOpen()).toBe(false);
    expect(focusSpy).not.toHaveBeenCalled();
  });
});
