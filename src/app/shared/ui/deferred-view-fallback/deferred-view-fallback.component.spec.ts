import { Component, input, output, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LOCALE_STORAGE_KEY, LocaleService } from '@core';
import { afterEach, vi } from 'vitest';
import { ModalScrollLockService } from '../modal-scroll-lock.service';
import { DeferredRetryOutletComponent, DeferredViewRetry } from './deferred-chunk-retry';
import { DeferredViewFallbackComponent } from './deferred-view-fallback.component';

@Component({
  selector: 'app-test-retried-child',
  template: `<button type="button" data-testid="retried-child-btn" (click)="closed.emit()">{{ label() }}</button>`,
})
class TestRetriedChildComponent {
  readonly label = input('Default');
  readonly closed = output<void>();
}

@Component({
  imports: [DeferredViewFallbackComponent],
  template: `
    <button #triggerBtn type="button" [class.hidden]="open()" data-testid="host-trigger">Open</button>
    @if (open()) {
      <app-deferred-view-fallback
        [mode]="mode()"
        [layout]="layout()"
        containerId="test-dialog-id"
        testIdPrefix="test-defer"
        [kicker]="kicker()"
        [title]="title()"
        [description]="description()"
        [triggerElement]="triggerBtn"
        (retry)="retryCount.set(retryCount() + 1)"
        (reload)="reloadCount.set(reloadCount() + 1)"
        (closed)="open.set(false)"
      >
        <a href="cv-gaspar-rodriguez.pdf" download data-testid="projected-cv-link">CV</a>
      </app-deferred-view-fallback>
    }
  `,
})
class FallbackTestHostComponent {
  readonly open = signal(true);
  readonly mode = signal<'loading' | 'error'>('error');
  readonly layout = signal<'modal' | 'inline'>('modal');
  readonly kicker = signal('Test Kicker');
  readonly title = signal('Test Error Title');
  readonly description = signal('Custom description');
  readonly retryCount = signal(0);
  readonly reloadCount = signal(0);
}

@Component({
  imports: [DeferredRetryOutletComponent],
  template: `
    <app-deferred-retry-outlet
      [component]="retry.component()"
      [inputs]="{ label: label() }"
      [outputs]="outputs"
    />
  `,
})
class RetryOutletTestHostComponent {
  readonly label = signal('Initial');
  readonly closedCount = signal(0);
  readonly outputs = {
    closed: () => this.closedCount.update((c) => c + 1),
  };
  shouldFail = true;
  readonly retry = new DeferredViewRetry(() =>
    this.shouldFail
      ? Promise.reject(new Error('Chunk failed'))
      : Promise.resolve(TestRetriedChildComponent)
  );
}

describe('DeferredViewFallbackComponent', () => {
  afterEach(() => {
    localStorage.removeItem(LOCALE_STORAGE_KEY);
    window.history.replaceState({}, '', window.location.pathname);
  });

  it('renders role="status" and aria-live="polite" in loading mode with containerId', () => {
    TestBed.configureTestingModule({ imports: [FallbackTestHostComponent] });
    const fixture = TestBed.createComponent(FallbackTestHostComponent);
    fixture.componentInstance.mode.set('loading');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const wrap = host.querySelector('[data-testid="test-defer-loading"]');
    const card = wrap?.querySelector<HTMLElement>('#test-dialog-id');
    expect(wrap).toBeTruthy();
    expect(card?.getAttribute('role')).toBe('status');
    expect(card?.getAttribute('aria-live')).toBe('polite');
    expect(card?.textContent).toContain('Custom description');
  });

  it('renders role="alert", projected content, and Retry/Reload/Close actions in modal error mode', () => {
    TestBed.configureTestingModule({ imports: [FallbackTestHostComponent] });
    const fixture = TestBed.createComponent(FallbackTestHostComponent);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const card = host.querySelector<HTMLElement>('#test-dialog-id');
    expect(card?.getAttribute('role')).toBe('alert');
    expect(host.querySelector('[data-testid="projected-cv-link"]')).toBeTruthy();

    host.querySelector<HTMLButtonElement>('[data-testid="test-defer-retry"]')?.click();
    host.querySelector<HTMLButtonElement>('[data-testid="test-defer-reload"]')?.click();
    expect(fixture.componentInstance.retryCount()).toBe(1);
    expect(fixture.componentInstance.reloadCount()).toBe(1);
  });

  it('omits Close button in inline error mode and uses default localized error description when description is empty', () => {
    TestBed.configureTestingModule({ imports: [FallbackTestHostComponent] });
    const fixture = TestBed.createComponent(FallbackTestHostComponent);
    fixture.componentInstance.layout.set('inline');
    fixture.componentInstance.description.set('');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-testid="test-defer-close"]')).toBeNull();
    expect(host.querySelector('[data-testid="test-defer-retry"]')).toBeTruthy();
    expect(host.querySelector('[data-testid="test-defer-reload"]')).toBeTruthy();
    expect(host.textContent).toContain('This view could not be loaded right now.');
  });

  it('dismisses on Escape key and restores focus to the originating trigger element', async () => {
    TestBed.configureTestingModule({ imports: [FallbackTestHostComponent] });
    const fixture = TestBed.createComponent(FallbackTestHostComponent);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const trigger = host.querySelector<HTMLButtonElement>('[data-testid="host-trigger"]');
    expect(trigger?.classList.contains('hidden')).toBe(true);
    const focusSpy = vi.spyOn(trigger!, 'focus');

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();

    expect(fixture.componentInstance.open()).toBe(false);
    expect(trigger?.classList.contains('hidden')).toBe(false);
    await Promise.resolve();
    expect(focusSpy).toHaveBeenCalledTimes(1);
  });

  it('renders Spanish button labels when locale switches to es', async () => {
    TestBed.configureTestingModule({ imports: [FallbackTestHostComponent] });
    const localeService = TestBed.inject(LocaleService);
    const fixture = TestBed.createComponent(FallbackTestHostComponent);
    fixture.componentInstance.description.set('');
    localeService.setLocale('es');
    TestBed.flushEffects();
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    await vi.waitFor(() => {
      TestBed.flushEffects();
      fixture.detectChanges();
      expect(host.querySelector('[data-testid="test-defer-retry"]')?.textContent?.trim()).toBe(
        'Reintentar'
      );
      expect(host.querySelector('[data-testid="test-defer-reload"]')?.textContent?.trim()).toBe(
        'Recargar página'
      );
      expect(host.querySelector('[data-testid="test-defer-close"]')?.textContent?.trim()).toBe(
        'Cerrar'
      );
    });
  });

  it('DeferredViewRetry + DeferredRetryOutletComponent recovers after failure and wires inputs/outputs', async () => {
    TestBed.configureTestingModule({ imports: [RetryOutletTestHostComponent] });
    const fixture = TestBed.createComponent(RetryOutletTestHostComponent);
    const comp = fixture.componentInstance;
    fixture.detectChanges();

    await comp.retry.retry();
    expect(comp.retry.attempt()).toBe(1);
    expect(comp.retry.status()).toBe('error');
    expect(comp.retry.component()).toBeNull();

    comp.shouldFail = false;
    await comp.retry.retry();
    TestBed.flushEffects();
    fixture.detectChanges();

    expect(comp.retry.attempt()).toBe(2);
    expect(comp.retry.status()).toBe('loaded');

    const childBtn = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(
      '[data-testid="retried-child-btn"]'
    );
    expect(childBtn?.textContent?.trim()).toBe('Initial');

    comp.label.set('Updated');
    TestBed.flushEffects();
    fixture.detectChanges();
    expect(childBtn?.textContent?.trim()).toBe('Updated');

    childBtn?.click();
    expect(comp.closedCount()).toBe(1);
  });

  it('opens a native <dialog> with showModal() once across loading-to-error transitions and manages scroll lock', async () => {
    const originalShowModal = HTMLDialogElement.prototype.showModal;
    const originalClose = HTMLDialogElement.prototype.close;
    const showModalSpy = vi.fn(function (this: HTMLDialogElement) {
      this.setAttribute('open', '');
    });
    const closeSpy = vi.fn(function (this: HTMLDialogElement) {
      this.removeAttribute('open');
    });
    HTMLDialogElement.prototype.showModal = showModalSpy;
    HTMLDialogElement.prototype.close = closeSpy;

    try {
      TestBed.configureTestingModule({ imports: [FallbackTestHostComponent] });
      const scrollLock = TestBed.inject(ModalScrollLockService);
      const fixture = TestBed.createComponent(FallbackTestHostComponent);
      fixture.componentInstance.mode.set('loading');
      fixture.detectChanges();
      TestBed.flushEffects();

      const host = fixture.nativeElement as HTMLElement;
      const dialog = host.querySelector<HTMLDialogElement>('[data-testid="test-defer-loading"]');
      expect(dialog?.tagName).toBe('DIALOG');
      expect(showModalSpy).toHaveBeenCalledTimes(1);
      expect(dialog?.open).toBe(true);
      await vi.waitFor(() => {
        expect(scrollLock.isLocked()).toBe(true);
      });

      // Switching mode on the same instance must not re-call showModal() on an already-open dialog
      fixture.componentInstance.mode.set('error');
      fixture.detectChanges();
      TestBed.flushEffects();

      expect(showModalSpy).toHaveBeenCalledTimes(1);
      expect(dialog?.getAttribute('data-testid')).toBe('test-defer-error');
      expect(dialog?.open).toBe(true);
      expect(scrollLock.isLocked()).toBe(true);

      fixture.destroy();
      expect(closeSpy).toHaveBeenCalled();
      expect(scrollLock.isLocked()).toBe(false);
    } finally {
      HTMLDialogElement.prototype.showModal = originalShowModal;
      HTMLDialogElement.prototype.close = originalClose;
    }
  });

  it('binds aria-labelledby to rendered kicker/title and falls back to aria-label when both are absent', () => {
    TestBed.configureTestingModule({ imports: [FallbackTestHostComponent] });
    const fixture = TestBed.createComponent(FallbackTestHostComponent);
    fixture.componentInstance.mode.set('loading');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const dialog = host.querySelector<HTMLDialogElement>('dialog.df-wrap--modal');
    const loadingLabelledBy = dialog?.getAttribute('aria-labelledby');
    expect(loadingLabelledBy).toBe('test-dialog-id-kicker');
    expect(dialog?.getAttribute('aria-label')).toBeNull();
    expect(host.querySelector(`#${loadingLabelledBy}`)?.textContent?.trim()).toBe('Test Kicker');

    fixture.componentInstance.mode.set('error');
    fixture.detectChanges();
    const errorLabelledBy = dialog?.getAttribute('aria-labelledby');
    expect(errorLabelledBy).toBe('test-dialog-id-title');
    expect(dialog?.getAttribute('aria-label')).toBeNull();
    expect(host.querySelector(`#${errorLabelledBy}`)?.textContent?.trim()).toBe('Test Error Title');

    fixture.componentInstance.kicker.set('');
    fixture.componentInstance.title.set('');
    fixture.detectChanges();
    expect(dialog?.getAttribute('aria-labelledby')).toBeNull();
    expect(dialog?.getAttribute('aria-label')).toBe('Custom description');
  });

  it('renders a focusable Close button in modal loading mode, focuses it initially, and restores focus on close', async () => {
    TestBed.configureTestingModule({ imports: [FallbackTestHostComponent] });
    const fixture = TestBed.createComponent(FallbackTestHostComponent);
    fixture.componentInstance.mode.set('loading');
    fixture.detectChanges();
    TestBed.flushEffects();

    const host = fixture.nativeElement as HTMLElement;
    const closeBtn = host.querySelector<HTMLButtonElement>('[data-testid="test-defer-close"]');
    expect(closeBtn).toBeTruthy();
    expect(document.activeElement).toBe(closeBtn);

    const trigger = host.querySelector<HTMLButtonElement>('[data-testid="host-trigger"]');
    expect(trigger).toBeTruthy();
    const focusSpy = vi.spyOn(trigger as HTMLButtonElement, 'focus');

    closeBtn?.click();
    fixture.detectChanges();
    await Promise.resolve();

    expect(fixture.componentInstance.open()).toBe(false);
    expect(focusSpy).toHaveBeenCalledTimes(1);
  });

  it('handles native dialog cancel, backdrop click, and keydown propagation', () => {
    TestBed.configureTestingModule({ imports: [FallbackTestHostComponent] });
    const fixture = TestBed.createComponent(FallbackTestHostComponent);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const dialog = host.querySelector<HTMLDialogElement>('dialog.df-wrap--modal');
    expect(dialog).toBeTruthy();

    // Non-Escape/non-Tab keydown stops propagation; Tab propagates
    const propagatedKeys: string[] = [];
    const hostKeyListener = (e: KeyboardEvent) => propagatedKeys.push(e.key);
    host.addEventListener('keydown', hostKeyListener);

    dialog?.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    dialog?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    expect(propagatedKeys).toEqual(['Tab']);
    host.removeEventListener('keydown', hostKeyListener);

    // Native cancel event calls preventDefault and dismisses
    const cancelEvent = new Event('cancel', { cancelable: true });
    dialog?.dispatchEvent(cancelEvent);
    fixture.detectChanges();
    expect(cancelEvent.defaultPrevented).toBe(true);
    expect(fixture.componentInstance.open()).toBe(false);

    // Re-open and test backdrop click (event.target === dialog)
    fixture.componentInstance.open.set(true);
    fixture.detectChanges();
    const reopenedDialog = host.querySelector<HTMLDialogElement>('dialog.df-wrap--modal');
    reopenedDialog?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.open()).toBe(false);
  });

  it('preserves inline layout as a non-modal div without dialog semantics, scroll lock, or Close button', () => {
    TestBed.configureTestingModule({ imports: [FallbackTestHostComponent] });
    const scrollLock = TestBed.inject(ModalScrollLockService);
    const fixture = TestBed.createComponent(FallbackTestHostComponent);
    fixture.componentInstance.layout.set('inline');
    fixture.componentInstance.mode.set('loading');
    fixture.detectChanges();
    TestBed.flushEffects();

    const host = fixture.nativeElement as HTMLElement;
    const wrap = host.querySelector<HTMLElement>('[data-testid="test-defer-loading"]');
    expect(wrap?.tagName).toBe('DIV');
    expect(host.querySelector('dialog')).toBeNull();
    expect(host.querySelector('[data-testid="test-defer-close"]')).toBeNull();
    expect(scrollLock.isLocked()).toBe(false);
  });
});
