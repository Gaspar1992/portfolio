import { ApplicationRef, PLATFORM_ID } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PrintLifecycleService } from './print-lifecycle.service';

describe('PrintLifecycleService', () => {
  const originalMatchMedia = window.matchMedia;

  beforeEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn((query: string) => ({
        matches: false,
        media: query,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
      })),
    });
  });

  afterEach(() => {
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: originalMatchMedia,
    });
    vi.restoreAllMocks();
  });

  it('should default isPrinting to false, respond to beforeprint/afterprint, and flush ApplicationRef.tick() synchronously', () => {
    TestBed.configureTestingModule({});
    const appRef = TestBed.inject(ApplicationRef);
    const tickSpy = vi.spyOn(appRef, 'tick');
    const service = TestBed.inject(PrintLifecycleService);

    expect(service.isPrinting()).toBe(false);
    expect(tickSpy).not.toHaveBeenCalled();

    window.dispatchEvent(new Event('beforeprint'));
    expect(service.isPrinting()).toBe(true);
    expect(tickSpy).toHaveBeenCalledTimes(1);

    window.dispatchEvent(new Event('afterprint'));
    expect(service.isPrinting()).toBe(false);
    expect(tickSpy).toHaveBeenCalledTimes(2);
  });

  it('should initialize from matchMedia("print") and react to media query changes with synchronous tick', () => {
    const mediaChangeListeners: Array<(event: MediaQueryListEvent) => void> = [];
    const addEventListener = vi.fn((event: string, listener: (e: MediaQueryListEvent) => void) => {
      if (event === 'change') {
        mediaChangeListeners.push(listener);
      }
    });
    const removeEventListener = vi.fn();

    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      writable: true,
      value: vi.fn().mockReturnValue({
        matches: true,
        media: 'print',
        addEventListener,
        removeEventListener,
      }),
    });

    TestBed.configureTestingModule({});
    const appRef = TestBed.inject(ApplicationRef);
    const tickSpy = vi.spyOn(appRef, 'tick');
    const service = TestBed.inject(PrintLifecycleService);

    expect(service.isPrinting()).toBe(true);
    expect(tickSpy).not.toHaveBeenCalled();
    expect(addEventListener).toHaveBeenCalledWith('change', expect.any(Function));
    expect(mediaChangeListeners.length).toBe(1);

    mediaChangeListeners[0]({ matches: false } as MediaQueryListEvent);
    expect(service.isPrinting()).toBe(false);
    expect(tickSpy).toHaveBeenCalledTimes(1);

    mediaChangeListeners[0]({ matches: true } as MediaQueryListEvent);
    expect(service.isPrinting()).toBe(true);
    expect(tickSpy).toHaveBeenCalledTimes(2);

    TestBed.resetTestingModule();
    expect(removeEventListener).toHaveBeenCalledWith('change', expect.any(Function));
  });

  it('should remove window print listeners on destroy', () => {
    const removeSpy = vi.spyOn(window, 'removeEventListener');

    TestBed.configureTestingModule({});
    TestBed.inject(PrintLifecycleService);
    TestBed.resetTestingModule();

    expect(removeSpy).toHaveBeenCalledWith('beforeprint', expect.any(Function));
    expect(removeSpy).toHaveBeenCalledWith('afterprint', expect.any(Function));
  });

  it('should remain inactive and avoid window listeners on server platform', () => {
    const addSpy = vi.spyOn(window, 'addEventListener');

    TestBed.configureTestingModule({
      providers: [{ provide: PLATFORM_ID, useValue: 'server' }],
    });

    const service = TestBed.inject(PrintLifecycleService);
    expect(service.isPrinting()).toBe(false);
    expect(addSpy).not.toHaveBeenCalledWith('beforeprint', expect.any(Function));
    expect(addSpy).not.toHaveBeenCalledWith('afterprint', expect.any(Function));
  });
});
