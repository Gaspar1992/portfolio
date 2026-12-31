import { Component, signal, viewChild } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { LocaleService } from '@core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ModalDialogComponent, type ModalDialogVariant } from './modal-dialog.component';

@Component({
  imports: [ModalDialogComponent],
  template: `
    <button #trigger type="button" data-testid="trigger" (click)="isOpen.set(true)">Open</button>
    <app-modal-dialog
      [open]="isOpen"
      [variant]="variant()"
      dialogId="test-modal"
      dialogTestId="test-modal"
      closeButtonTestId="test-modal-close"
      titleId="test-modal-title"
      kicker="Test Kicker"
      title="Test Modal"
      [closeLabel]="closeLabel()"
      [triggerElement]="trigger"
      [restoreFocusOnClose]="restoreFocusOnClose()"
      [passthroughKeys]="passthroughKeys()"
      (closed)="onClosed()"
    >
      <p>Modal content</p>
      <button type="button" data-testid="inner-action">Action</button>
    </app-modal-dialog>
  `,
})
class TestHostComponent {
  readonly modalDialog = viewChild(ModalDialogComponent);
  readonly isOpen = signal(false);
  readonly variant = signal<ModalDialogVariant>('centered');
  readonly restoreFocusOnClose = signal(true);
  readonly closeLabel = signal<string | null>('Close test modal');
  readonly passthroughKeys = signal<readonly string[]>([]);
  readonly closeCount = signal(0);

  onClosed(): void {
    this.closeCount.update((n) => n + 1);
    this.isOpen.set(false);
  }
}

describe('ModalDialogComponent', () => {
  let fixture: ComponentFixture<TestHostComponent>;
  let host: TestHostComponent;
  let dialogEl: HTMLDialogElement;
  let showModalSpy: ReturnType<typeof vi.fn>;
  let closeSpy: ReturnType<typeof vi.fn>;
  let cinemaViewport: HTMLDivElement;
  let snapContainer: HTMLDivElement;

  beforeEach(async () => {
    cinemaViewport = document.createElement('div');
    cinemaViewport.className = 'cinema-screen-viewport';
    snapContainer = document.createElement('div');
    snapContainer.className = 'snap-container';
    document.body.append(cinemaViewport, snapContainer);

    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(TestHostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();

    dialogEl = fixture.nativeElement.querySelector('dialog#test-modal') as HTMLDialogElement;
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

  afterEach(() => {
    fixture.destroy();
    cinemaViewport.remove();
    snapContainer.remove();
    document.documentElement.classList.remove('modal-scroll-locked');
    document.documentElement.style.overflowY = '';
    document.documentElement.style.overscrollBehavior = '';
  });

  it('should support centered and docked-right layout variants', () => {
    expect(dialogEl.classList.contains('art-deco-modal--centered')).toBe(true);
    expect(dialogEl.classList.contains('art-deco-modal--docked-right')).toBe(false);

    host.variant.set('docked-right');
    fixture.detectChanges();

    expect(dialogEl.classList.contains('art-deco-modal--docked-right')).toBe(true);
    expect(dialogEl.classList.contains('art-deco-modal--centered')).toBe(false);
  });

  it('should open with showModal, lock viewport scroll containers, focus close button, and restore scroll and focus on close', () => {
    const trigger = fixture.nativeElement.querySelector(
      '[data-testid="trigger"]'
    ) as HTMLButtonElement;
    const closeBtn = fixture.nativeElement.querySelector(
      '[data-testid="test-modal-close"]'
    ) as HTMLButtonElement;

    trigger.click();
    fixture.detectChanges();

    expect(showModalSpy).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(closeBtn);
    expect(cinemaViewport.classList.contains('modal-scroll-locked')).toBe(true);
    expect(snapContainer.classList.contains('modal-scroll-locked')).toBe(true);
    expect(cinemaViewport.style.overflowY).toBe('hidden');
    expect(snapContainer.style.overflowY).toBe('hidden');

    closeBtn.click();
    fixture.detectChanges();

    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(host.closeCount()).toBe(1);
    expect(document.activeElement).toBe(trigger);
    expect(cinemaViewport.classList.contains('modal-scroll-locked')).toBe(false);
    expect(snapContainer.classList.contains('modal-scroll-locked')).toBe(false);
    expect(cinemaViewport.style.overflowY).toBe('');
    expect(snapContainer.style.overflowY).toBe('');
  });

  it('should dismiss on backdrop click but ignore clicks inside modal frame', () => {
    host.isOpen.set(true);
    fixture.detectChanges();

    const frame = dialogEl.querySelector('.modal-frame') as HTMLElement;
    frame.click();
    fixture.detectChanges();
    expect(host.isOpen()).toBe(true);

    dialogEl.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();
    expect(host.isOpen()).toBe(false);
    expect(host.closeCount()).toBe(1);
  });

  it('should block propagation of single-key shortcut keydowns while allowing Escape and Tab', () => {
    host.isOpen.set(true);
    fixture.detectChanges();

    const windowListener = vi.fn();
    window.addEventListener('keydown', windowListener);

    try {
      const innerBtn = fixture.nativeElement.querySelector(
        '[data-testid="inner-action"]'
      ) as HTMLButtonElement;

      for (const key of ['1', '9', 'c', 't', 'p', '?']) {
        innerBtn.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      }
      expect(windowListener).not.toHaveBeenCalled();

      innerBtn.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
      expect(windowListener).toHaveBeenCalledTimes(1);

      innerBtn.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(windowListener).toHaveBeenCalledTimes(2);
    } finally {
      window.removeEventListener('keydown', windowListener);
    }
  });

  it('should allow opted-in passthroughKeys to propagate while keeping other keys isolated', () => {
    host.passthroughKeys.set(['?']);
    host.isOpen.set(true);
    fixture.detectChanges();

    const windowListener = vi.fn();
    window.addEventListener('keydown', windowListener);

    try {
      const innerBtn = fixture.nativeElement.querySelector(
        '[data-testid="inner-action"]'
      ) as HTMLButtonElement;

      for (const key of ['1', '9', 'c', 't', 'p']) {
        innerBtn.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      }
      expect(windowListener).not.toHaveBeenCalled();

      innerBtn.dispatchEvent(new KeyboardEvent('keydown', { key: '?', bubbles: true }));
      expect(windowListener).toHaveBeenCalledTimes(1);
    } finally {
      window.removeEventListener('keydown', windowListener);
    }
  });

  it('should release viewport scroll lock if destroyed while open', () => {
    host.isOpen.set(true);
    fixture.detectChanges();

    expect(cinemaViewport.classList.contains('modal-scroll-locked')).toBe(true);
    expect(snapContainer.classList.contains('modal-scroll-locked')).toBe(true);

    fixture.destroy();

    expect(cinemaViewport.classList.contains('modal-scroll-locked')).toBe(false);
    expect(snapContainer.classList.contains('modal-scroll-locked')).toBe(false);
    expect(cinemaViewport.style.overflowY).toBe('');
    expect(snapContainer.style.overflowY).toBe('');
  });

  it('should skip restoring focus on programmatic close when restoreFocusOnClose is false, while still restoring focus on Escape', () => {
    const trigger = fixture.nativeElement.querySelector(
      '[data-testid="trigger"]'
    ) as HTMLButtonElement;

    host.restoreFocusOnClose.set(false);
    host.isOpen.set(true);
    fixture.detectChanges();

    host.isOpen.set(false);
    fixture.detectChanges();
    expect(document.activeElement).not.toBe(trigger);

    host.isOpen.set(true);
    fixture.detectChanges();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    fixture.detectChanges();

    expect(host.isOpen()).toBe(false);
    expect(document.activeElement).toBe(trigger);
  });

  it('should close synchronously via closeImmediately, release scroll lock, skip duplicate effect close, and blur trigger focus', () => {
    const trigger = fixture.nativeElement.querySelector(
      '[data-testid="trigger"]'
    ) as HTMLButtonElement;

    const nativeCloseSpy = vi.fn(() => {
      dialogEl.open = false;
      trigger.focus();
      dialogEl.dispatchEvent(new Event('close'));
    });
    dialogEl.close = nativeCloseSpy as unknown as HTMLDialogElement['close'];

    trigger.click();
    fixture.detectChanges();

    expect(dialogEl.open).toBe(true);
    expect(cinemaViewport.classList.contains('modal-scroll-locked')).toBe(true);
    expect(snapContainer.classList.contains('modal-scroll-locked')).toBe(true);

    host.restoreFocusOnClose.set(false);
    host.isOpen.set(false);
    host.modalDialog()?.closeImmediately(true);

    expect(nativeCloseSpy).toHaveBeenCalledTimes(1);
    expect(dialogEl.open).toBe(false);
    expect(host.closeCount()).toBe(0);
    expect(document.activeElement).not.toBe(trigger);
    expect(cinemaViewport.classList.contains('modal-scroll-locked')).toBe(false);
    expect(snapContainer.classList.contains('modal-scroll-locked')).toBe(false);
    expect(cinemaViewport.style.overflowY).toBe('');
    expect(snapContainer.style.overflowY).toBe('');

    fixture.detectChanges();

    expect(nativeCloseSpy).toHaveBeenCalledTimes(1);
    expect(host.closeCount()).toBe(0);
    expect(document.activeElement).not.toBe(trigger);
  });

  it('should localize close text and default closeLabel while preserving explicit closeLabel', async () => {
    const localeService = TestBed.inject(LocaleService);
    const closeBtn = fixture.nativeElement.querySelector(
      '[data-testid="test-modal-close"]'
    ) as HTMLButtonElement;

    expect(closeBtn.textContent?.trim()).toBe('Close ×');
    expect(closeBtn.getAttribute('aria-label')).toBe('Close test modal');

    host.closeLabel.set(null);
    fixture.detectChanges();
    expect(closeBtn.getAttribute('aria-label')).toBe('Close dialog');

    localeService.setLocale('es');
    await localeService.loadCopy();
    fixture.detectChanges();
    try {
      expect(closeBtn.textContent?.trim()).toBe('Cerrar ×');
      expect(closeBtn.getAttribute('aria-label')).toBe('Cerrar diálogo');

      host.closeLabel.set('Cerrar diálogo personalizado');
      fixture.detectChanges();
      expect(closeBtn.getAttribute('aria-label')).toBe('Cerrar diálogo personalizado');
    } finally {
      localeService.setLocale('en');
      fixture.detectChanges();
    }
  });

  it('should reset .modal-body scrollTop to 0 when reopened', () => {
    host.isOpen.set(true);
    fixture.detectChanges();

    const modalBody = dialogEl.querySelector('.modal-body') as HTMLElement;
    expect(modalBody).toBeTruthy();

    modalBody.scrollTop = 240;
    expect(modalBody.scrollTop).toBe(240);

    host.isOpen.set(false);
    fixture.detectChanges();

    host.isOpen.set(true);
    fixture.detectChanges();

    expect(modalBody.scrollTop).toBe(0);
  });

  it('should render modal header as a div without implicit header or footer landmarks inside the dialog', () => {
    host.isOpen.set(true);
    fixture.detectChanges();

    expect(dialogEl.querySelector('header')).toBeNull();
    expect(dialogEl.querySelector('footer')).toBeNull();
    expect(dialogEl.querySelector('div.modal-header')).toBeTruthy();

    const titleEl = dialogEl.querySelector<HTMLHeadingElement>('h3#test-modal-title');
    expect(titleEl?.textContent?.trim()).toBe('Test Modal');
    expect(dialogEl.getAttribute('aria-labelledby')).toBe('test-modal-title');
  });
});
