import { computed, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { KeyboardNavigationService, ViewModeService } from '@core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { KeyboardShortcutsComponent } from './keyboard-shortcuts.component';

describe('KeyboardShortcutsComponent', () => {
  let component: KeyboardShortcutsComponent;
  let fixture: ComponentFixture<KeyboardShortcutsComponent>;
  let dialogEl: HTMLDialogElement;
  let showModalSpy: ReturnType<typeof vi.fn>;
  let closeSpy: ReturnType<typeof vi.fn>;

  const mockMode = signal<'cinema' | 'standard'>('cinema');
  const mockIsDesktop = signal(true);
  const mockViewMode = {
    mode: mockMode,
    isDesktop: mockIsDesktop,
    isDesktopCinema: computed(() => mockMode() === 'cinema' && mockIsDesktop()),
  };

  const mockKeyboardNav = {
    isKeyboardPanelOpen: signal(false),
    currentSectionIndex: signal(0),
    isNavigatingWithKeyboard: signal(false),
    singleKeyShortcutsEnabled: signal(true),
    toggleSingleKeyShortcuts: vi.fn(() => {
      mockKeyboardNav.singleKeyShortcutsEnabled.update((enabled) => !enabled);
    }),
    getTotalSections: vi.fn(() => (mockViewMode.isDesktopCinema() ? 9 : 8)),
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
    mockViewMode.mode.set('cinema');
    mockViewMode.isDesktop.set(true);
    mockKeyboardNav.isKeyboardPanelOpen.set(false);
    mockKeyboardNav.currentSectionIndex.set(0);
    mockKeyboardNav.isNavigatingWithKeyboard.set(false);
    mockKeyboardNav.singleKeyShortcutsEnabled.set(true);
    mockKeyboardNav.toggleSingleKeyShortcuts.mockClear();

    await TestBed.configureTestingModule({
      imports: [KeyboardShortcutsComponent],
      providers: [
        { provide: KeyboardNavigationService, useValue: mockKeyboardNav },
        { provide: ViewModeService, useValue: mockViewMode },
      ],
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

    expect(singleCharItems.length).toBe(6);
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

  it('should allow ? keydown inside #keyboard-panel to bubble to window while blocking other shortcuts', () => {
    const toggleBtn = fixture.nativeElement.querySelector('.keyboard-toggle') as HTMLButtonElement;
    const closeBtn = fixture.nativeElement.querySelector('.close-btn') as HTMLButtonElement;

    toggleBtn.click();
    fixture.detectChanges();
    expect(document.activeElement).toBe(closeBtn);

    const windowListener = vi.fn((event: KeyboardEvent) => {
      if (event.key === '?' && mockKeyboardNav.singleKeyShortcutsEnabled()) {
        mockKeyboardNav.isKeyboardPanelOpen.update((open) => !open);
      }
    });
    window.addEventListener('keydown', windowListener);

    try {
      closeBtn.dispatchEvent(new KeyboardEvent('keydown', { key: '?', bubbles: true }));
      fixture.detectChanges();

      expect(windowListener).toHaveBeenCalledTimes(1);
      expect(component.isPanelOpen()).toBe(false);
      expect(mockKeyboardNav.isKeyboardPanelOpen()).toBe(false);
      expect(document.activeElement).toBe(toggleBtn);

      // Reopen with single-key shortcuts disabled: ? propagates but leaves panel open, Escape closes it
      mockKeyboardNav.singleKeyShortcutsEnabled.set(false);
      toggleBtn.click();
      fixture.detectChanges();
      expect(component.isPanelOpen()).toBe(true);

      closeBtn.dispatchEvent(new KeyboardEvent('keydown', { key: '?', bubbles: true }));
      fixture.detectChanges();
      expect(component.isPanelOpen()).toBe(true);

      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
      fixture.detectChanges();
      expect(component.isPanelOpen()).toBe(false);
      expect(document.activeElement).toBe(toggleBtn);
    } finally {
      window.removeEventListener('keydown', windowListener);
    }
  });

  it('should show Projection Controls, reel labels, 1–9, C, T, P, and ? in Desktop Cinema mode', () => {
    mockViewMode.isDesktop.set(true);
    mockViewMode.mode.set('cinema');
    fixture.detectChanges();

    const kicker = fixture.nativeElement.querySelector('.modal-kicker')?.textContent?.trim();
    const groupTitles = Array.from(
      fixture.nativeElement.querySelectorAll('.shortcut-group-title')
    ).map((el) => (el as HTMLElement).textContent?.trim());
    const descriptions = Array.from(fixture.nativeElement.querySelectorAll('.shortcut-desc')).map(
      (el) => (el as HTMLElement).textContent?.trim()
    );
    const kbdTexts = Array.from(fixture.nativeElement.querySelectorAll('.shortcut-keys kbd')).map(
      (el) => (el as HTMLElement).textContent?.trim()
    );
    const prefDesc = fixture.nativeElement
      .querySelector('#single-key-shortcuts-desc')
      ?.textContent?.trim();

    expect(kicker).toBe('Projection Controls');
    expect(groupTitles).toEqual(['Navigation', 'Projection']);
    expect(descriptions).toContain('Prev / Next reel');
    expect(descriptions).toContain('Jump to reel');
    expect(descriptions).toContain('First / Last reel');
    expect(descriptions).toContain('Film program / Reel index');
    expect(descriptions).toContain('Cinema mode');
    expect(descriptions).toContain('Pause effects');
    expect(kbdTexts).toContain('9');
    expect(kbdTexts).toContain('K');
    expect(kbdTexts).toContain('C');
    expect(kbdTexts).toContain('T');
    expect(kbdTexts).toContain('P');
    expect(kbdTexts).toContain('?');
    expect(prefDesc).toBe('Enable 1–9, K, C, T, P, ?');
  });

  it('should show section labels, 1–8, C, T, and ? and hide P in Desktop Classic mode', () => {
    mockViewMode.isDesktop.set(true);
    mockViewMode.mode.set('standard');
    fixture.detectChanges();

    const kicker = fixture.nativeElement.querySelector('.modal-kicker')?.textContent?.trim();
    const groupTitles = Array.from(
      fixture.nativeElement.querySelectorAll('.shortcut-group-title')
    ).map((el) => (el as HTMLElement).textContent?.trim());
    const descriptions = Array.from(fixture.nativeElement.querySelectorAll('.shortcut-desc')).map(
      (el) => (el as HTMLElement).textContent?.trim()
    );
    const kbdTexts = Array.from(fixture.nativeElement.querySelectorAll('.shortcut-keys kbd')).map(
      (el) => (el as HTMLElement).textContent?.trim()
    );
    const prefDesc = fixture.nativeElement
      .querySelector('#single-key-shortcuts-desc')
      ?.textContent?.trim();

    expect(kicker).toBe('Keyboard Controls');
    expect(groupTitles).toEqual(['Navigation', 'Controls']);
    expect(descriptions).toContain('Prev / Next section');
    expect(descriptions).toContain('Jump to section');
    expect(descriptions).toContain('First / Last section');
    expect(descriptions).not.toContain('Prev / Next reel');
    expect(descriptions).toContain('Cinema mode');
    expect(descriptions).not.toContain('Pause effects');
    expect(kbdTexts).toContain('8');
    expect(kbdTexts).not.toContain('9');
    expect(kbdTexts).toContain('C');
    expect(kbdTexts).toContain('T');
    expect(kbdTexts).not.toContain('P');
    expect(kbdTexts).toContain('?');
    expect(prefDesc).toBe('Enable 1–8, C, T, ?');
  });

  it('should show section labels, 1–8, T, and ? and hide C and P on mobile viewports', () => {
    mockViewMode.isDesktop.set(false);
    mockViewMode.mode.set('cinema');
    fixture.detectChanges();

    const kicker = fixture.nativeElement.querySelector('.modal-kicker')?.textContent?.trim();
    const groupTitles = Array.from(
      fixture.nativeElement.querySelectorAll('.shortcut-group-title')
    ).map((el) => (el as HTMLElement).textContent?.trim());
    const descriptions = Array.from(fixture.nativeElement.querySelectorAll('.shortcut-desc')).map(
      (el) => (el as HTMLElement).textContent?.trim()
    );
    const kbdTexts = Array.from(fixture.nativeElement.querySelectorAll('.shortcut-keys kbd')).map(
      (el) => (el as HTMLElement).textContent?.trim()
    );
    const prefDesc = fixture.nativeElement
      .querySelector('#single-key-shortcuts-desc')
      ?.textContent?.trim();

    expect(kicker).toBe('Keyboard Controls');
    expect(groupTitles).toEqual(['Navigation', 'Controls']);
    expect(descriptions).toContain('Prev / Next section');
    expect(descriptions).toContain('Jump to section');
    expect(descriptions).toContain('First / Last section');
    expect(descriptions).not.toContain('Cinema mode');
    expect(descriptions).not.toContain('Pause effects');
    expect(kbdTexts).toContain('8');
    expect(kbdTexts).not.toContain('9');
    expect(kbdTexts).not.toContain('C');
    expect(kbdTexts).toContain('T');
    expect(kbdTexts).not.toContain('P');
    expect(kbdTexts).toContain('?');
    expect(prefDesc).toBe('Enable 1–8, T, ?');
  });
});
