import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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

@Component({
  imports: [OverlayFocusDirective],
  template: `
    <button type="button" class="outside-btn">Outside</button>
    <div
      class="nested-overlay"
      tabindex="-1"
      [appOverlayFocus]="isOpen()"
      [overlayTrapFocus]="true"
    >
      <div class="section">
        <div class="group">
          <button type="button" class="btn-1">One</button>
          <button type="button" class="btn-2">Two</button>
          <button type="button" class="btn-3">Three</button>
          <button type="button" class="btn-4">Four</button>
          <button type="button" class="btn-5">Five</button>
        </div>
      </div>
    </div>
  `,
})
class TestNestedOverlayHostComponent {
  readonly isOpen = signal(true);
}

@Component({
  imports: [OverlayFocusDirective],
  template: `
    <button type="button" class="outside-btn">Outside</button>
    <div
      class="visibility-overlay"
      tabindex="-1"
      [appOverlayFocus]="isOpen()"
      [overlayTrapFocus]="true"
    >
      <div class="hidden-attr-group" hidden>
        <button type="button" class="in-hidden-attr">Hidden Attr</button>
      </div>
      <div class="inert-group" inert>
        <button type="button" class="in-inert">Inert</button>
      </div>
      <div class="aria-hidden-group" aria-hidden="true">
        <button type="button" class="in-aria-hidden">Aria Hidden</button>
      </div>
      <div class="visibility-hidden-group" style="visibility: hidden">
        <button type="button" class="in-vis-hidden">Vis Hidden</button>
      </div>
      <div class="display-none-group" style="display: none">
        <button type="button" class="in-display-none-1">Display None 1</button>
        <button type="button" class="in-display-none-2">Display None 2</button>
        <button type="button" class="in-display-none-3">Display None 3</button>
      </div>
      <button type="button" class="visible-first">Visible First</button>
      <button type="button" class="visible-middle">Visible Middle</button>
      <button type="button" class="visible-last">Visible Last</button>
      <button type="button" class="trailing-hidden" hidden>Trailing Hidden</button>
      <button type="button" class="trailing-vis-hidden" style="visibility: hidden">
        Trailing Vis Hidden
      </button>
    </div>
  `,
})
class TestVisibilityOverlayHostComponent {
  readonly isOpen = signal(true);
}

@Component({
  imports: [OverlayFocusDirective],
  template: `
    <button type="button" class="outside-btn">Outside</button>
    <div
      class="edge-overlay"
      tabindex="-1"
      [appOverlayFocus]="isOpen()"
      [overlayTrapFocus]="true"
    >
      @if (showSingleVisible()) {
        <button type="button" class="only-visible">Only Visible</button>
      }
      <button type="button" class="always-hidden" style="display: none">Always Hidden</button>
    </div>
  `,
})
class TestEdgeOverlayHostComponent {
  readonly isOpen = signal(true);
  readonly showSingleVisible = signal(true);
}

describe('OverlayFocusDirective memoization and boundary short-circuiting', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should short-circuit interior Tab and Shift+Tab without scanning non-boundary controls', async () => {
    await TestBed.configureTestingModule({
      imports: [TestNestedOverlayHostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(TestNestedOverlayHostComponent);
    fixture.detectChanges();

    const overlay = fixture.nativeElement.querySelector('.nested-overlay') as HTMLElement;
    const section = fixture.nativeElement.querySelector('.section') as HTMLElement;
    const group = fixture.nativeElement.querySelector('.group') as HTMLElement;
    const btn1 = fixture.nativeElement.querySelector('.btn-1') as HTMLButtonElement;
    const btn2 = fixture.nativeElement.querySelector('.btn-2') as HTMLButtonElement;
    const btn3 = fixture.nativeElement.querySelector('.btn-3') as HTMLButtonElement;
    const btn4 = fixture.nativeElement.querySelector('.btn-4') as HTMLButtonElement;
    const btn5 = fixture.nativeElement.querySelector('.btn-5') as HTMLButtonElement;

    const getComputedStyleSpy = vi.spyOn(window, 'getComputedStyle');

    // Interior forward Tab: only checks last control (btn5) and its ancestors up to overlay
    btn3.focus();
    const forwardTab = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    overlay.dispatchEvent(forwardTab);

    expect(forwardTab.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(btn3);
    const forwardChecked = getComputedStyleSpy.mock.calls.map(([el]) => el);
    expect(forwardChecked).toEqual([btn5, group, section, overlay]);
    expect(forwardChecked).not.toContain(btn1);
    expect(forwardChecked).not.toContain(btn2);
    expect(forwardChecked).not.toContain(btn3);
    expect(forwardChecked).not.toContain(btn4);

    // Interior Shift+Tab: only checks first control (btn1) and its ancestors up to overlay
    getComputedStyleSpy.mockClear();
    const backwardTab = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    overlay.dispatchEvent(backwardTab);

    expect(backwardTab.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(btn3);
    const backwardChecked = getComputedStyleSpy.mock.calls.map(([el]) => el);
    expect(backwardChecked).toEqual([btn1, group, section, overlay]);
    expect(backwardChecked).not.toContain(btn5);
  });

  it('should memoize shared ancestor visibility across boundary wrap and hidden sibling scans', async () => {
    await TestBed.configureTestingModule({
      imports: [TestNestedOverlayHostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(TestNestedOverlayHostComponent);
    fixture.detectChanges();

    const overlay = fixture.nativeElement.querySelector('.nested-overlay') as HTMLElement;
    const section = fixture.nativeElement.querySelector('.section') as HTMLElement;
    const group = fixture.nativeElement.querySelector('.group') as HTMLElement;
    const btn1 = fixture.nativeElement.querySelector('.btn-1') as HTMLButtonElement;
    const btn5 = fixture.nativeElement.querySelector('.btn-5') as HTMLButtonElement;

    const getComputedStyleSpy = vi.spyOn(window, 'getComputedStyle');

    // Wrap forward from btn5 -> btn1: shared ancestors (group, section, overlay) are checked only once
    btn5.focus();
    const wrapTab = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    overlay.dispatchEvent(wrapTab);

    expect(wrapTab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(btn1);
    const checkedElements = getComputedStyleSpy.mock.calls.map(([el]) => el);
    expect(checkedElements).toEqual([btn5, group, section, overlay, btn1]);
    expect(checkedElements.filter((el) => el === group)).toHaveLength(1);
    expect(checkedElements.filter((el) => el === section)).toHaveLength(1);
    expect(checkedElements.filter((el) => el === overlay)).toHaveLength(1);
  });

  it('should skip hidden, inert, aria-hidden, display:none, and visibility:hidden ancestors and cache hidden containers', async () => {
    await TestBed.configureTestingModule({
      imports: [TestVisibilityOverlayHostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(TestVisibilityOverlayHostComponent);
    fixture.detectChanges();

    const overlay = fixture.nativeElement.querySelector('.visibility-overlay') as HTMLElement;
    const displayNoneGroup = fixture.nativeElement.querySelector(
      '.display-none-group'
    ) as HTMLElement;
    const visibleFirst = fixture.nativeElement.querySelector('.visible-first') as HTMLButtonElement;
    const visibleMiddle = fixture.nativeElement.querySelector(
      '.visible-middle'
    ) as HTMLButtonElement;
    const visibleLast = fixture.nativeElement.querySelector('.visible-last') as HTMLButtonElement;

    const getComputedStyleSpy = vi.spyOn(window, 'getComputedStyle');

    // Wrap forward from visibleLast -> visibleFirst, skipping all hidden/inert/aria-hidden/display:none/visibility:hidden controls
    visibleLast.focus();
    const forwardWrap = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    overlay.dispatchEvent(forwardWrap);

    expect(forwardWrap.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(visibleFirst);

    // The shared display:none container with 3 buttons should only have getComputedStyle called once
    const displayNoneGroupCalls = getComputedStyleSpy.mock.calls.filter(
      ([el]) => el === displayNoneGroup
    );
    expect(displayNoneGroupCalls).toHaveLength(1);

    // Wrap backward from visibleFirst -> visibleLast
    const backwardWrap = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    overlay.dispatchEvent(backwardWrap);

    expect(backwardWrap.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(visibleLast);

    // Dynamic visibility change between keypresses uses a fresh cache
    visibleFirst.style.display = 'none';
    const wrapAfterDynamicHide = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    overlay.dispatchEvent(wrapAfterDynamicHide);

    expect(wrapAfterDynamicHide.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(visibleMiddle);
  });

  it('should wrap a single visible control on both Tab and Shift+Tab and no-op when zero visible controls exist', async () => {
    await TestBed.configureTestingModule({
      imports: [TestEdgeOverlayHostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(TestEdgeOverlayHostComponent);
    fixture.detectChanges();

    const overlay = fixture.nativeElement.querySelector('.edge-overlay') as HTMLElement;
    const onlyVisible = fixture.nativeElement.querySelector('.only-visible') as HTMLButtonElement;
    const outsideBtn = fixture.nativeElement.querySelector('.outside-btn') as HTMLButtonElement;

    // Single visible control wraps to itself on Tab and Shift+Tab
    onlyVisible.focus();
    const forwardTab = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    overlay.dispatchEvent(forwardTab);
    expect(forwardTab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(onlyVisible);

    const backwardTab = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    overlay.dispatchEvent(backwardTab);
    expect(backwardTab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(onlyVisible);

    // Zero visible controls: both Tab and Shift+Tab prevent default and keep focus on host container
    fixture.componentInstance.showSingleVisible.set(false);
    fixture.detectChanges();

    outsideBtn.focus();
    const zeroForward = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    overlay.dispatchEvent(zeroForward);
    expect(zeroForward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(overlay);

    const zeroBackward = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    overlay.dispatchEvent(zeroBackward);
    expect(zeroBackward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(overlay);
  });

  it('should focus the overlay host container on open and trap Tab when zero focusable descendants exist', async () => {
    @Component({
      imports: [OverlayFocusDirective],
      template: `
        <button type="button" class="outside-btn">Outside</button>
        <div
          class="empty-overlay"
          [appOverlayFocus]="isOpen()"
          overlayInitialFocus="button:not([disabled])"
          [overlayTrapFocus]="true"
        >
          <p>Loading…</p>
        </div>
      `,
    })
    class EmptyOverlayHostComponent {
      readonly isOpen = signal(false);
    }

    await TestBed.configureTestingModule({
      imports: [EmptyOverlayHostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(EmptyOverlayHostComponent);
    fixture.detectChanges();

    const overlay = fixture.nativeElement.querySelector('.empty-overlay') as HTMLElement;
    fixture.componentInstance.isOpen.set(true);
    fixture.detectChanges();

    expect(overlay.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(overlay);

    const forwardTab = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    overlay.dispatchEvent(forwardTab);
    expect(forwardTab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(overlay);

    const backwardTab = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    overlay.dispatchEvent(backwardTab);
    expect(backwardTab.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(overlay);
  });

  it('should scan only the target edge when focus is outside host and allow normal Tab when focus is on host itself', async () => {
    await TestBed.configureTestingModule({
      imports: [TestNestedOverlayHostComponent],
    }).compileComponents();

    const fixture = TestBed.createComponent(TestNestedOverlayHostComponent);
    fixture.detectChanges();

    const overlay = fixture.nativeElement.querySelector('.nested-overlay') as HTMLElement;
    const outsideBtn = fixture.nativeElement.querySelector('.outside-btn') as HTMLButtonElement;
    const btn1 = fixture.nativeElement.querySelector('.btn-1') as HTMLButtonElement;
    const btn5 = fixture.nativeElement.querySelector('.btn-5') as HTMLButtonElement;

    const getComputedStyleSpy = vi.spyOn(window, 'getComputedStyle');

    // Focus outside host + forward Tab -> focuses first visible control without scanning last
    outsideBtn.focus();
    const outsideForward = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    overlay.dispatchEvent(outsideForward);

    expect(outsideForward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(btn1);
    expect(getComputedStyleSpy.mock.calls.map(([el]) => el)).not.toContain(btn5);

    // Focus outside host + Shift+Tab -> focuses last visible control without scanning first
    getComputedStyleSpy.mockClear();
    outsideBtn.focus();
    const outsideBackward = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    overlay.dispatchEvent(outsideBackward);

    expect(outsideBackward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(btn5);
    expect(getComputedStyleSpy.mock.calls.map(([el]) => el)).not.toContain(btn1);

    // Focus on host itself -> host.contains(host) is true, so neither Tab nor Shift+Tab traps
    overlay.focus();
    const hostForward = new KeyboardEvent('keydown', {
      key: 'Tab',
      bubbles: true,
      cancelable: true,
    });
    overlay.dispatchEvent(hostForward);
    expect(hostForward.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(overlay);

    const hostBackward = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: true,
      bubbles: true,
      cancelable: true,
    });
    overlay.dispatchEvent(hostBackward);
    expect(hostBackward.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(overlay);
  });
});
