import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { OverlayFocusDirective } from './overlay-focus.directive';

@Component({
  imports: [OverlayFocusDirective],
  template: `
    <button #trigger type="button" class="trigger" [class.hidden]="isOpen()">Open</button>
    <div
      class="overlay"
      [appOverlayFocus]="isOpen()"
      [overlayTrigger]="trigger"
      [overlayInitialFocus]="initialFocus()"
      [overlayRestoreFocusOnClose]="restoreOnClose()"
      [overlayTrapFocus]="trapFocus()"
      (overlayEscape)="onEscape()"
    >
      <button #closeBtn type="button" class="close-btn">Close</button>
      <button type="button" class="secondary-btn">Secondary</button>
      <button type="button" class="hidden-btn" style="display: none">Hidden</button>
    </div>
  `,
  styles: `
    .hidden {
      display: none;
    }
  `,
})
class TestOverlayHostComponent {
  readonly isOpen = signal(false);
  readonly initialFocus = signal<HTMLElement | string | null>('.close-btn');
  readonly restoreOnClose = signal(true);
  readonly trapFocus = signal(false);
  escapeCount = 0;

  onEscape(): void {
    this.escapeCount += 1;
    this.isOpen.set(false);
  }
}

describe('OverlayFocusDirective', () => {
  let fixture: ComponentFixture<TestOverlayHostComponent>;
  let host: TestOverlayHostComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestOverlayHostComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(TestOverlayHostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should move focus to the initial focus target when opened', () => {
    const closeBtn = fixture.nativeElement.querySelector('.close-btn') as HTMLButtonElement;

    host.isOpen.set(true);
    fixture.detectChanges();

    expect(document.activeElement).toBe(closeBtn);
  });

  it('should restore focus to the trigger after it becomes visible on close', () => {
    const trigger = fixture.nativeElement.querySelector('.trigger') as HTMLButtonElement;
    const closeBtn = fixture.nativeElement.querySelector('.close-btn') as HTMLButtonElement;

    host.isOpen.set(true);
    fixture.detectChanges();
    expect(trigger.classList.contains('hidden')).toBe(true);
    expect(document.activeElement).toBe(closeBtn);

    host.isOpen.set(false);
    fixture.detectChanges();

    expect(trigger.classList.contains('hidden')).toBe(false);
    expect(document.activeElement).toBe(trigger);
  });

  it('should emit overlayEscape and restore focus on Escape when open', () => {
    const trigger = fixture.nativeElement.querySelector('.trigger') as HTMLButtonElement;

    host.isOpen.set(true);
    fixture.detectChanges();

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    fixture.detectChanges();

    expect(host.escapeCount).toBe(1);
    expect(host.isOpen()).toBe(false);
    expect(document.activeElement).toBe(trigger);
  });

  it('should ignore Escape when closed', () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    fixture.detectChanges();

    expect(host.escapeCount).toBe(0);
  });

  it('should skip restoring focus on programmatic close when overlayRestoreFocusOnClose is false', () => {
    const trigger = fixture.nativeElement.querySelector('.trigger') as HTMLButtonElement;
    const closeBtn = fixture.nativeElement.querySelector('.close-btn') as HTMLButtonElement;

    host.restoreOnClose.set(false);
    host.isOpen.set(true);
    fixture.detectChanges();
    expect(document.activeElement).toBe(closeBtn);

    host.isOpen.set(false);
    fixture.detectChanges();

    expect(document.activeElement).not.toBe(trigger);
  });

  it('should still restore focus on Escape dismissal when overlayRestoreFocusOnClose is false', () => {
    const trigger = fixture.nativeElement.querySelector('.trigger') as HTMLButtonElement;

    host.restoreOnClose.set(false);
    host.isOpen.set(true);
    fixture.detectChanges();

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    fixture.detectChanges();

    expect(host.escapeCount).toBe(1);
    expect(host.isOpen()).toBe(false);
    expect(document.activeElement).toBe(trigger);
  });

  it('should not trap Tab on non-DIALOG overlay when overlayTrapFocus is false', () => {
    const overlay = fixture.nativeElement.querySelector('.overlay') as HTMLElement;
    const secondaryBtn = fixture.nativeElement.querySelector('.secondary-btn') as HTMLButtonElement;

    host.trapFocus.set(false);
    host.isOpen.set(true);
    fixture.detectChanges();

    secondaryBtn.focus();
    const tabEvent = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    overlay.dispatchEvent(tabEvent);

    expect(tabEvent.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(secondaryBtn);
  });

  it('should trap Tab and Shift+Tab on non-DIALOG overlay when overlayTrapFocus is true, skipping hidden elements', () => {
    const overlay = fixture.nativeElement.querySelector('.overlay') as HTMLElement;
    const closeBtn = fixture.nativeElement.querySelector('.close-btn') as HTMLButtonElement;
    const secondaryBtn = fixture.nativeElement.querySelector('.secondary-btn') as HTMLButtonElement;

    host.trapFocus.set(true);
    host.isOpen.set(true);
    fixture.detectChanges();

    // Forward Tab from last visible element wraps to first (skips display:none .hidden-btn)
    secondaryBtn.focus();
    const forwardTab = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    overlay.dispatchEvent(forwardTab);

    expect(forwardTab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(closeBtn);

    // Shift+Tab from first visible element wraps to last visible element
    const backwardTab = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    overlay.dispatchEvent(backwardTab);

    expect(backwardTab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(secondaryBtn);
  });
});
