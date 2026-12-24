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
});
