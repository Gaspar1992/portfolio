import { Component, input, signal } from '@angular/core';
import {
  type ComponentFixture,
  DeferBlockBehavior,
  DeferBlockState,
  TestBed,
} from '@angular/core/testing';
import { KeyboardNavigationService, PlaybillDossierService, WebMcpInspectorService } from '@core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DeferredModalsHostComponent } from './deferred-modals-host.component';

@Component({
  selector: 'app-stub-retry-modal',
  template: '<div data-testid="stub-retry-modal">Recovered</div>',
})
class StubRetryModalComponent {
  readonly triggerElement = input<HTMLElement | null>(null);
}

describe('DeferredModalsHostComponent', () => {
  let fixture: ComponentFixture<DeferredModalsHostComponent>;
  let component: DeferredModalsHostComponent;
  let playbillService: PlaybillDossierService;
  let webMcpInspector: WebMcpInspectorService;

  const mockKeyboardNavService = {
    currentSectionIndex: signal(0),
    isNavigatingWithKeyboard: signal(false),
    isKeyboardPanelOpen: signal(false),
    isReelIndexOpen: signal(false),
    singleKeyShortcutsEnabled: signal(true),
    getAllSections: vi.fn().mockReturnValue([
      { id: 'hero', label: 'Home' },
      { id: 'about', label: 'About' },
    ]),
    getCurrentSection: vi.fn().mockReturnValue({ id: 'hero', label: 'Home' }),
    navigateToSection: vi.fn(),
    toggleReelIndex: vi.fn(() => {
      mockKeyboardNavService.isReelIndexOpen.update((open) => !open);
    }),
    closeReelIndex: vi.fn(() => {
      mockKeyboardNavService.isReelIndexOpen.set(false);
    }),
  };

  let triggerBtn: HTMLButtonElement;
  let kbToggleBtn: HTMLButtonElement;

  beforeEach(async () => {
    mockKeyboardNavService.isKeyboardPanelOpen.set(false);
    mockKeyboardNavService.isReelIndexOpen.set(false);
    mockKeyboardNavService.closeReelIndex.mockClear();
    mockKeyboardNavService.toggleReelIndex.mockClear();

    triggerBtn = document.createElement('button');
    triggerBtn.type = 'button';
    document.body.appendChild(triggerBtn);

    kbToggleBtn = document.createElement('button');
    kbToggleBtn.type = 'button';
    document.body.appendChild(kbToggleBtn);

    await TestBed.configureTestingModule({
      imports: [DeferredModalsHostComponent],
      deferBlockBehavior: DeferBlockBehavior.Manual,
      providers: [{ provide: KeyboardNavigationService, useValue: mockKeyboardNavService }],
    }).compileComponents();

    playbillService = TestBed.inject(PlaybillDossierService);
    playbillService.close();
    webMcpInspector = TestBed.inject(WebMcpInspectorService);
    webMcpInspector.close();

    fixture = TestBed.createComponent(DeferredModalsHostComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('isDesktopCinema', true);
    fixture.componentRef.setInput('reelIndexTriggerEl', triggerBtn);
    fixture.componentRef.setInput('keyboardToggleEl', kbToggleBtn);
    fixture.detectChanges();
  });

  afterEach(() => {
    triggerBtn.remove();
    kbToggleBtn.remove();
  });

  it('handles Reel Index @loading, @error, Escape focus restoration, retry, and status outputs', async () => {
    const mountedEvents: boolean[] = [];
    const statusEvents: string[] = [];
    let reloadCount = 0;

    component.reelIndexMountedChange.subscribe((v) => mountedEvents.push(v));
    component.reelIndexDeferStatusChange.subscribe((v) => statusEvents.push(v));
    component.reloadRequested.subscribe(() => {
      reloadCount += 1;
    });

    const host = fixture.nativeElement as HTMLElement;
    const deferBlocks = await fixture.getDeferBlocks();
    // 0: Reel Index, 1: Keyboard Shortcuts, 2: Playbill Dossier
    const reelIndexDefer = deferBlocks[0];
    expect(reelIndexDefer).toBeTruthy();

    await reelIndexDefer.render(DeferBlockState.Loading);
    fixture.detectChanges();
    expect(host.querySelector('[data-testid="reel-index-defer-loading"]')).toBeNull();
    expect(mountedEvents.at(-1)).toBe(true);

    const loadingDialog = host.querySelector<HTMLDialogElement>('dialog#reel-index-dialog');
    expect(loadingDialog).toBeTruthy();
    if (loadingDialog) {
      loadingDialog.showModal = vi.fn(() => {
        loadingDialog.open = true;
      }) as unknown as HTMLDialogElement['showModal'];
      loadingDialog.close = vi.fn(() => {
        loadingDialog.open = false;
        loadingDialog.dispatchEvent(new Event('close'));
      }) as unknown as HTMLDialogElement['close'];
    }

    mockKeyboardNavService.isReelIndexOpen.set(true);
    fixture.detectChanges();

    const loadingCard = host.querySelector<HTMLElement>('[data-testid="reel-index-defer-loading"]');
    expect(loadingCard?.textContent).toContain('Preparing the Film Program & Reel Index…');
    expect(statusEvents.at(-1)).toBe('Preparing the Film Program & Reel Index…');

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    fixture.detectChanges();
    expect(mockKeyboardNavService.closeReelIndex).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(triggerBtn);
    expect(statusEvents.at(-1)).toBe('');

    await reelIndexDefer.render(DeferBlockState.Error);
    fixture.detectChanges();

    const errorDialog = host.querySelector<HTMLDialogElement>('dialog#reel-index-dialog');
    if (errorDialog) {
      errorDialog.showModal = vi.fn(() => {
        errorDialog.open = true;
      }) as unknown as HTMLDialogElement['showModal'];
      errorDialog.close = vi.fn(() => {
        errorDialog.open = false;
        errorDialog.dispatchEvent(new Event('close'));
      }) as unknown as HTMLDialogElement['close'];
    }

    mockKeyboardNavService.isReelIndexOpen.set(true);
    fixture.detectChanges();

    const errorCard = host.querySelector<HTMLElement>('[data-testid="reel-index-defer-error"]');
    expect(errorCard?.getAttribute('role')).toBe('alert');
    expect(errorDialog?.getAttribute('aria-describedby')).toBe('reel-index-defer-error-desc');

    errorCard?.querySelector<HTMLButtonElement>('[data-testid="reel-index-defer-reload"]')?.click();
    expect(reloadCount).toBe(1);

    // Retry swaps into DeferredRetryOutletComponent
    const retryController = (
      component as unknown as {
        reelIndexRetry: {
          retry: () => Promise<void>;
          attempt: ReturnType<typeof signal<number>>;
          component: ReturnType<typeof signal<unknown>>;
          status: ReturnType<typeof signal<string>>;
        };
      }
    ).reelIndexRetry;
    vi.spyOn(retryController, 'retry').mockImplementation(async () => {
      retryController.attempt.set(1);
      retryController.component.set(StubRetryModalComponent);
      retryController.status.set('loaded');
    });

    errorCard?.querySelector<HTMLButtonElement>('[data-testid="reel-index-defer-retry"]')?.click();
    await Promise.resolve();
    fixture.detectChanges();

    expect(host.querySelector('[data-testid="stub-retry-modal"]')).toBeTruthy();
  });

  it('handles Keyboard Shortcuts @loading, @error, focus restoration, and retry', async () => {
    const host = fixture.nativeElement as HTMLElement;
    const deferBlocks = await fixture.getDeferBlocks();
    const kbDefer = deferBlocks[1];
    expect(kbDefer).toBeTruthy();

    await kbDefer.render(DeferBlockState.Loading);
    expect(host.querySelector('[data-testid="keyboard-shortcuts-defer-loading"]')).toBeNull();

    mockKeyboardNavService.isKeyboardPanelOpen.set(true);
    fixture.detectChanges();

    const loadingCard = host.querySelector<HTMLElement>(
      '[data-testid="keyboard-shortcuts-defer-loading"] #keyboard-panel'
    );
    expect(loadingCard?.getAttribute('role')).toBe('status');

    await kbDefer.render(DeferBlockState.Error);
    fixture.detectChanges();

    const errorWrap = host.querySelector<HTMLElement>(
      '[data-testid="keyboard-shortcuts-defer-error"]'
    );
    expect(errorWrap?.querySelector('#keyboard-panel')?.getAttribute('role')).toBe('alert');

    const focusSpy = vi.spyOn(kbToggleBtn, 'focus');
    errorWrap
      ?.querySelector<HTMLButtonElement>('[data-testid="keyboard-shortcuts-defer-close"]')
      ?.click();
    fixture.detectChanges();
    await Promise.resolve();

    expect(mockKeyboardNavService.isKeyboardPanelOpen()).toBe(false);
    expect(focusSpy).toHaveBeenCalledTimes(1);

    mockKeyboardNavService.isKeyboardPanelOpen.set(true);
    fixture.detectChanges();

    const retryController = (
      component as unknown as {
        keyboardShortcutsRetry: {
          retry: () => Promise<void>;
          attempt: ReturnType<typeof signal<number>>;
          component: ReturnType<typeof signal<unknown>>;
          status: ReturnType<typeof signal<string>>;
        };
      }
    ).keyboardShortcutsRetry;
    vi.spyOn(retryController, 'retry').mockImplementation(async () => {
      retryController.attempt.set(1);
      retryController.component.set(StubRetryModalComponent);
      retryController.status.set('loaded');
    });

    host
      .querySelector<HTMLButtonElement>('[data-testid="keyboard-shortcuts-defer-retry"]')
      ?.click();
    await Promise.resolve();
    fixture.detectChanges();

    expect(host.querySelector('[data-testid="stub-retry-modal"]')).toBeTruthy();
  });

  it('handles Playbill Dossier @loading, @error with EN/ES CV links, close, and retry', async () => {
    const host = fixture.nativeElement as HTMLElement;
    const deferBlocks = await fixture.getDeferBlocks();
    const playbillDefer = deferBlocks[2];
    expect(playbillDefer).toBeTruthy();

    await playbillDefer.render(DeferBlockState.Loading);
    expect(host.querySelector('[data-testid="playbill-defer-loading"]')).toBeNull();

    playbillService.open({ tab: 'cv' });
    fixture.detectChanges();

    const loadingCard = host.querySelector<HTMLElement>(
      '[data-testid="playbill-defer-loading"] #playbill-dossier-dialog'
    );
    expect(loadingCard?.getAttribute('role')).toBe('status');

    await playbillDefer.render(DeferBlockState.Error);
    fixture.detectChanges();

    const errorWrap = host.querySelector<HTMLElement>('[data-testid="playbill-defer-error"]');
    expect(errorWrap?.querySelector('#playbill-dossier-dialog')?.getAttribute('role')).toBe(
      'alert'
    );
    expect(
      errorWrap
        ?.querySelector<HTMLAnchorElement>('[data-testid="playbill-defer-cv-en"]')
        ?.getAttribute('href')
    ).toBe('cv-gaspar-rodriguez.pdf');
    expect(
      errorWrap
        ?.querySelector<HTMLAnchorElement>('[data-testid="playbill-defer-cv-es"]')
        ?.getAttribute('href')
    ).toBe('cv-gaspar-rodriguez-es.pdf');

    const retryController = (
      component as unknown as {
        playbillRetry: {
          retry: () => Promise<void>;
          attempt: ReturnType<typeof signal<number>>;
          component: ReturnType<typeof signal<unknown>>;
          status: ReturnType<typeof signal<string>>;
        };
      }
    ).playbillRetry;
    vi.spyOn(retryController, 'retry').mockImplementation(async () => {
      retryController.attempt.set(1);
      retryController.component.set(StubRetryModalComponent);
      retryController.status.set('loaded');
    });

    errorWrap?.querySelector<HTMLButtonElement>('[data-testid="playbill-defer-retry"]')?.click();
    await Promise.resolve();
    fixture.detectChanges();

    expect(host.querySelector('[data-testid="stub-retry-modal"]')).toBeTruthy();
  });

  it('handles WebMCP Live Inspector @loading, @error, close, and retry', async () => {
    const host = fixture.nativeElement as HTMLElement;
    const deferBlocks = await fixture.getDeferBlocks();
    const webMcpDefer = deferBlocks[3];
    expect(webMcpDefer).toBeTruthy();

    await webMcpDefer.render(DeferBlockState.Loading);
    expect(host.querySelector('[data-testid="webmcp-inspector-defer-loading"]')).toBeNull();

    webMcpInspector.open({ initialTool: 'get_projects' });
    fixture.detectChanges();

    const loadingCard = host.querySelector<HTMLElement>(
      '[data-testid="webmcp-inspector-defer-loading"] #webmcp-inspector-dialog'
    );
    expect(loadingCard?.getAttribute('role')).toBe('status');

    await webMcpDefer.render(DeferBlockState.Error);
    fixture.detectChanges();

    const errorWrap = host.querySelector<HTMLElement>(
      '[data-testid="webmcp-inspector-defer-error"]'
    );
    expect(errorWrap?.querySelector('#webmcp-inspector-dialog')?.getAttribute('role')).toBe(
      'alert'
    );

    const retryController = (
      component as unknown as {
        webMcpInspectorRetry: {
          retry: () => Promise<void>;
          attempt: ReturnType<typeof signal<number>>;
          component: ReturnType<typeof signal<unknown>>;
          status: ReturnType<typeof signal<string>>;
        };
      }
    ).webMcpInspectorRetry;
    vi.spyOn(retryController, 'retry').mockImplementation(async () => {
      retryController.attempt.set(1);
      retryController.component.set(StubRetryModalComponent);
      retryController.status.set('loaded');
    });

    errorWrap
      ?.querySelector<HTMLButtonElement>('[data-testid="webmcp-inspector-defer-retry"]')
      ?.click();
    await Promise.resolve();
    fixture.detectChanges();

    expect(host.querySelector('[data-testid="stub-retry-modal"]')).toBeTruthy();
  });
});
