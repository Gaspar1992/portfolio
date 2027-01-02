import { Component, input, output, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { LOCALE_STORAGE_KEY, LocaleService } from '@core';
import { afterEach, vi } from 'vitest';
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
        kicker="Test Kicker"
        title="Test Error Title"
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
      hostClass="cinema-slide"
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

  it('renders dialog semantics, inner role="status", and a visible Close button in modal loading mode', () => {
    TestBed.configureTestingModule({ imports: [FallbackTestHostComponent] });
    const fixture = TestBed.createComponent(FallbackTestHostComponent);
    fixture.componentInstance.mode.set('loading');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const wrap = host.querySelector('[data-testid="test-defer-loading"]');
    const card = wrap?.querySelector<HTMLElement>('#test-dialog-id');
    const status = card?.querySelector<HTMLElement>('[role="status"]');
    const closeBtn = card?.querySelector<HTMLButtonElement>('[data-testid="test-defer-close"]');
    const labelledBy = card?.getAttribute('aria-labelledby');
    expect(wrap).toBeTruthy();
    expect(card?.getAttribute('role')).toBe('dialog');
    expect(card?.getAttribute('aria-modal')).toBe('true');
    expect(labelledBy).toBeTruthy();
    expect(card?.querySelector(`#${labelledBy}`)?.textContent?.trim()).toBe('Test Kicker');
    expect(status?.getAttribute('aria-live')).toBe('polite');
    expect(status?.textContent).toContain('Custom description');
    expect(closeBtn).toBeTruthy();
    expect(document.activeElement).toBe(closeBtn);
  });

  it('renders dialog semantics, inner role="alert", projected content, and Retry/Reload/Close actions in modal error mode', () => {
    TestBed.configureTestingModule({ imports: [FallbackTestHostComponent] });
    const fixture = TestBed.createComponent(FallbackTestHostComponent);
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const card = host.querySelector<HTMLElement>('#test-dialog-id');
    const alert = card?.querySelector<HTMLElement>('[role="alert"]');
    const labelledBy = card?.getAttribute('aria-labelledby');
    expect(card?.getAttribute('role')).toBe('dialog');
    expect(card?.getAttribute('aria-modal')).toBe('true');
    expect(labelledBy).toBeTruthy();
    expect(card?.querySelector(`#${labelledBy}`)?.textContent?.trim()).toBe('Test Error Title');
    expect(alert).toBeTruthy();
    expect(host.querySelector('[data-testid="projected-cv-link"]')).toBeTruthy();

    host.querySelector<HTMLButtonElement>('[data-testid="test-defer-retry"]')?.click();
    host.querySelector<HTMLButtonElement>('[data-testid="test-defer-reload"]')?.click();
    expect(fixture.componentInstance.retryCount()).toBe(1);
    expect(fixture.componentInstance.reloadCount()).toBe(1);
  });

  it('preserves inline fallback semantics without dialog attributes or Close button in loading and error modes', () => {
    TestBed.configureTestingModule({ imports: [FallbackTestHostComponent] });
    const fixture = TestBed.createComponent(FallbackTestHostComponent);
    fixture.componentInstance.layout.set('inline');
    fixture.componentInstance.mode.set('loading');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const loadingCard = host.querySelector<HTMLElement>('#test-dialog-id');
    expect(loadingCard?.getAttribute('role')).toBe('status');
    expect(loadingCard?.getAttribute('aria-live')).toBe('polite');
    expect(loadingCard?.getAttribute('aria-modal')).toBeNull();
    expect(host.querySelector('[data-testid="test-defer-close"]')).toBeNull();

    fixture.componentInstance.mode.set('error');
    fixture.componentInstance.description.set('');
    fixture.detectChanges();

    const errorCard = host.querySelector<HTMLElement>('#test-dialog-id');
    expect(errorCard?.getAttribute('role')).toBe('alert');
    expect(errorCard?.getAttribute('aria-modal')).toBeNull();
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

    const childHost = (fixture.nativeElement as HTMLElement).querySelector(
      'app-test-retried-child'
    );
    expect(childHost?.classList.contains('cinema-slide')).toBe(true);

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
});
