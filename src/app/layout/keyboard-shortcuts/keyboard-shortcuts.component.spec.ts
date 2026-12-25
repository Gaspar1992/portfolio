import { signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { KeyboardNavigationService } from '@core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KeyboardShortcutsComponent } from './keyboard-shortcuts.component';

describe('KeyboardShortcutsComponent', () => {
  let component: KeyboardShortcutsComponent;
  let fixture: ComponentFixture<KeyboardShortcutsComponent>;
  let dialogEl: HTMLDialogElement;
  let showModalSpy: ReturnType<typeof vi.fn>;
  let closeSpy: ReturnType<typeof vi.fn>;

  const mockKeyboardNav = {
    isKeyboardPanelOpen: signal(false),
    currentSectionIndex: signal(0),
    isNavigatingWithKeyboard: signal(false),
    singleKeyShortcutsEnabled: signal(true),
    toggleSingleKeyShortcuts: vi.fn(() => {
      mockKeyboardNav.singleKeyShortcutsEnabled.update((enabled) => !enabled);
    }),
    getTotalSections: vi.fn().mockReturnValue(8),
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
  };

  beforeEach(async () => {
    mockKeyboardNav.isKeyboardPanelOpen.set(false);
    mockKeyboardNav.currentSectionIndex.set(0);
    mockKeyboardNav.isNavigatingWithKeyboard.set(false);
    mockKeyboardNav.singleKeyShortcutsEnabled.set(true);
    mockKeyboardNav.toggleSingleKeyShortcuts.mockClear();

    await TestBed.configureTestingModule({
      imports: [KeyboardShortcutsComponent],
      providers: [{ provide: KeyboardNavigationService, useValue: mockKeyboardNav }],
    }).compileComponents();

    fixture = TestBed.createComponent(KeyboardShortcutsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();

    dialogEl = fixture.nativeElement.querySelector('#keyboard-panel') as HTMLDialogElement;
    showModalSpy = vi.fn(() => {
      dialogEl.open = true;
    });
    closeSpy = vi.fn(() => {
      dialogEl.open = false;
      dialogEl.dispatchEvent(new Event('close'));
    });
    dialogEl.showModal = showModalSpy as unknown as HTMLDialogElement['showModal'];
    dialogEl.close = closeSpy as unknown as HTMLDialogElement['close'];
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should toggle panel open and closed', () => {
    expect(component.isPanelOpen()).toBe(false);

    component.togglePanel();
    expect(component.isPanelOpen()).toBe(true);
    expect(mockKeyboardNav.isKeyboardPanelOpen()).toBe(true);

    component.togglePanel();
    expect(component.isPanelOpen()).toBe(false);
    expect(mockKeyboardNav.isKeyboardPanelOpen()).toBe(false);
  });

  it('should make panel visible when toggled open even without keyboard navigation', () => {
    expect(component.isVisible()).toBe(false);

    component.togglePanel();
    expect(component.isVisible()).toBe(true);
  });

  it('should close panel explicitly', () => {
    component.isPanelOpen.set(true);
    mockKeyboardNav.isKeyboardPanelOpen.set(true);

    component.closePanel();
    expect(component.isPanelOpen()).toBe(false);
    expect(mockKeyboardNav.isKeyboardPanelOpen()).toBe(false);
  });

  it('should compute current section label', () => {
    mockKeyboardNav.currentSectionIndex.set(1);
    expect(component.currentSectionLabel()).toBe('About');

    mockKeyboardNav.currentSectionIndex.set(3);
    expect(component.currentSectionLabel()).toBe('Skills');
  });

  it('should close panel when Escape key is pressed', () => {
    component.isPanelOpen.set(true);

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));

    expect(component.isPanelOpen()).toBe(false);
  });

  it('should render #keyboard-panel as a native dialog labeled by .shortcuts-title', () => {
    expect(dialogEl.tagName).toBe('DIALOG');
    const titleId = dialogEl.getAttribute('aria-labelledby');
    expect(titleId).toBeTruthy();

    const titleEl = fixture.nativeElement.querySelector(`#${titleId}`);
    expect(titleEl).toBeTruthy();
    expect(titleEl.classList.contains('shortcuts-title')).toBe(true);
  });

  it('should open with showModal(), focus .close-btn, and restore focus to .keyboard-toggle on close', () => {
    const toggleBtn = fixture.nativeElement.querySelector('.keyboard-toggle') as HTMLButtonElement;
    const closeBtn = fixture.nativeElement.querySelector('.close-btn') as HTMLButtonElement;

    toggleBtn.click();
    fixture.detectChanges();

    expect(showModalSpy).toHaveBeenCalledTimes(1);
    expect(dialogEl.open).toBe(true);
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(closeBtn);

    closeBtn.click();
    fixture.detectChanges();

    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(dialogEl.open).toBe(false);
    expect(toggleBtn.classList.contains('hidden')).toBe(false);
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(toggleBtn);
  });

  it('should restore focus to .keyboard-toggle when dismissed with Escape', () => {
    const toggleBtn = fixture.nativeElement.querySelector('.keyboard-toggle') as HTMLButtonElement;

    toggleBtn.click();
    fixture.detectChanges();

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    fixture.detectChanges();

    expect(component.isPanelOpen()).toBe(false);
    expect(mockKeyboardNav.isKeyboardPanelOpen()).toBe(false);
    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(toggleBtn.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(toggleBtn);
  });

  it('should synchronize native cancel and close events back to component and service signals', () => {
    component.togglePanel();
    fixture.detectChanges();
    expect(component.isPanelOpen()).toBe(true);
    expect(mockKeyboardNav.isKeyboardPanelOpen()).toBe(true);

    const cancelEvent = new Event('cancel', { cancelable: true });
    dialogEl.dispatchEvent(cancelEvent);
    fixture.detectChanges();

    expect(cancelEvent.defaultPrevented).toBe(true);
    expect(component.isPanelOpen()).toBe(false);
    expect(mockKeyboardNav.isKeyboardPanelOpen()).toBe(false);

    component.togglePanel();
    fixture.detectChanges();
    dialogEl.open = false;
    dialogEl.dispatchEvent(new Event('close'));
    fixture.detectChanges();

    expect(component.isPanelOpen()).toBe(false);
    expect(mockKeyboardNav.isKeyboardPanelOpen()).toBe(false);
  });

  it('should render accessible single-key shortcuts switch and toggle preference on click', () => {
    const switchBtn = fixture.nativeElement.querySelector(
      'button.shortcuts-switch'
    ) as HTMLButtonElement | null;
    expect(switchBtn).toBeTruthy();
    expect(switchBtn?.getAttribute('aria-pressed')).toBe('true');
    expect(switchBtn?.textContent?.trim()).toBe('ON');

    switchBtn?.click();
    fixture.detectChanges();

    expect(mockKeyboardNav.toggleSingleKeyShortcuts).toHaveBeenCalledTimes(1);
    expect(switchBtn?.getAttribute('aria-pressed')).toBe('false');
    expect(switchBtn?.textContent?.trim()).toBe('OFF');
  });

  it('should toggle single-character shortcuts and visually mark only single-character bindings as disabled', () => {
    const switchBtn = fixture.nativeElement.querySelector(
      '#keyboard-panel button.shortcuts-switch'
    ) as HTMLButtonElement;
    const singleCharItems = Array.from(
      fixture.nativeElement.querySelectorAll('.shortcut-item[data-single-char-shortcut="true"]')
    ) as HTMLElement[];
    const nonPrintableItems = Array.from(
      fixture.nativeElement.querySelectorAll('.shortcut-item:not([data-single-char-shortcut])')
    ) as HTMLElement[];

    expect(singleCharItems.length).toBe(5);
    expect(nonPrintableItems.length).toBe(5);
    expect(singleCharItems.every((item) => !item.classList.contains('shortcut-disabled'))).toBe(
      true
    );

    switchBtn.click();
    fixture.detectChanges();

    expect(mockKeyboardNav.toggleSingleKeyShortcuts).toHaveBeenCalledTimes(1);
    expect(switchBtn.getAttribute('aria-pressed')).toBe('false');
    expect(switchBtn.textContent?.trim()).toBe('OFF');
    expect(singleCharItems.every((item) => item.classList.contains('shortcut-disabled'))).toBe(
      true
    );
    expect(nonPrintableItems.every((item) => !item.classList.contains('shortcut-disabled'))).toBe(
      true
    );

    switchBtn.click();
    fixture.detectChanges();

    expect(switchBtn.getAttribute('aria-pressed')).toBe('true');
    expect(switchBtn.textContent?.trim()).toBe('ON');
    expect(singleCharItems.every((item) => !item.classList.contains('shortcut-disabled'))).toBe(
      true
    );
  });

  it('should keep focus trapping between close button and switch inside #keyboard-panel', () => {
    const toggleBtn = fixture.nativeElement.querySelector('.keyboard-toggle') as HTMLButtonElement;
    const closeBtn = fixture.nativeElement.querySelector('.close-btn') as HTMLButtonElement;
    const switchBtn = fixture.nativeElement.querySelector(
      '#keyboard-panel button.shortcuts-switch'
    ) as HTMLButtonElement;

    toggleBtn.click();
    fixture.detectChanges();
    expect(document.activeElement).toBe(closeBtn);

    // Shift+Tab from first focusable wraps to switch button
    dialogEl.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, cancelable: true })
    );
    expect(document.activeElement).toBe(switchBtn);

    // Tab from last focusable wraps back to close button
    dialogEl.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', cancelable: true }));
    expect(document.activeElement).toBe(closeBtn);
  });

  it('should dismiss #keyboard-panel on backdrop click and block stray shortcut keydowns', () => {
    const toggleBtn = fixture.nativeElement.querySelector('.keyboard-toggle') as HTMLButtonElement;
    const switchBtn = fixture.nativeElement.querySelector(
      '#keyboard-panel button.shortcuts-switch'
    ) as HTMLButtonElement;

    toggleBtn.click();
    fixture.detectChanges();
    expect(component.isPanelOpen()).toBe(true);

    const windowListener = vi.fn();
    window.addEventListener('keydown', windowListener);
    try {
      for (const key of ['1', 'c', 't', 'p']) {
        switchBtn.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      }
      expect(windowListener).not.toHaveBeenCalled();
    } finally {
      window.removeEventListener('keydown', windowListener);
    }

    dialogEl.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();

    expect(component.isPanelOpen()).toBe(false);
    expect(mockKeyboardNav.isKeyboardPanelOpen()).toBe(false);
    expect(document.activeElement).toBe(toggleBtn);
  });
});
