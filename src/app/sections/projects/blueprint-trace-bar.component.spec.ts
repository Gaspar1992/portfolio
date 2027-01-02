import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { LocaleService, type ProfileProjectTraceStep } from '@core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BlueprintTraceBarComponent } from './blueprint-trace-bar.component';

describe('BlueprintTraceBarComponent', () => {
  let fixture: ComponentFixture<BlueprintTraceBarComponent>;
  let component: BlueprintTraceBarComponent;
  let localeService: LocaleService;

  const mockSteps: ProfileProjectTraceStep[] = [
    {
      id: 'step-1',
      order: 1,
      title: 'Typed Request Ingress',
      summary: 'Main-thread facade wraps untrusted regex input into a typed request envelope.',
      layerId: 'layer-1',
      nodeIndex: 0,
      activeChannels: 'upper',
    },
    {
      id: 'step-2',
      order: 2,
      title: 'Watchdog Worker Isolation',
      summary:
        'Untrusted pattern envelope enters dedicated Web Worker guarded by timeout watchdog.',
      layerId: 'layer-2',
      activeChannels: 'upper',
    },
    {
      id: 'step-3',
      order: 3,
      title: 'Bounded Safe Regex Output',
      summary: 'Worker returns a discriminated match or timeout result to Layer 3.',
      layerId: 'layer-3',
      nodeIndex: 0,
      activeChannels: 'lower',
    },
    {
      id: 'step-4',
      order: 4,
      title: 'Permission & Error Normalization',
      summary: 'Permission Guard probes feature support and maps native rejections.',
      layerId: 'layer-3',
      nodeIndex: 1,
      activeChannels: 'both',
    },
  ];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BlueprintTraceBarComponent],
    }).compileComponents();

    localeService = TestBed.inject(LocaleService);
    localeService.setLocale('en');

    fixture = TestBed.createComponent(BlueprintTraceBarComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('steps', mockSteps);
    fixture.componentRef.setInput('activeIndex', 1);
    fixture.detectChanges();
  });

  afterEach(() => {
    localeService.setLocale('en');
  });

  it('should render formatted step counter, title, summary, and polite live region', () => {
    const indicator = fixture.nativeElement.querySelector(
      '[data-testid="trace-step-indicator"]'
    ) as HTMLElement;
    const title = fixture.nativeElement.querySelector(
      '[data-testid="trace-step-title"]'
    ) as HTMLElement;
    const summary = fixture.nativeElement.querySelector(
      '[data-testid="trace-step-summary"]'
    ) as HTMLElement;
    const live = fixture.nativeElement.querySelector(
      '[data-testid="trace-live-status"]'
    ) as HTMLElement;

    expect(indicator.textContent?.trim()).toBe('Step 02 / 04');
    expect(title.textContent?.trim()).toBe('Watchdog Worker Isolation');
    expect(summary.textContent?.trim()).toContain('dedicated Web Worker');
    expect(live.getAttribute('aria-live')).toBe('polite');
    expect(live.textContent).toContain('Step 02 / 04');
    expect(live.textContent).toContain('Watchdog Worker Isolation');
  });

  it('should emit previousStep, togglePlay, and nextStep on button clicks', () => {
    const prevSpy = vi.fn();
    const playSpy = vi.fn();
    const nextSpy = vi.fn();
    component.previousStep.subscribe(prevSpy);
    component.togglePlay.subscribe(playSpy);
    component.nextStep.subscribe(nextSpy);

    (
      fixture.nativeElement.querySelector('[data-testid="trace-prev-btn"]') as HTMLButtonElement
    ).click();
    (
      fixture.nativeElement.querySelector('[data-testid="trace-play-btn"]') as HTMLButtonElement
    ).click();
    (
      fixture.nativeElement.querySelector('[data-testid="trace-next-btn"]') as HTMLButtonElement
    ).click();

    expect(prevSpy).toHaveBeenCalledTimes(1);
    expect(playSpy).toHaveBeenCalledTimes(1);
    expect(nextSpy).toHaveBeenCalledTimes(1);
  });

  it('should handle ArrowLeft, ArrowRight, Home, End, and Escape keyboard navigation', () => {
    const prevSpy = vi.fn();
    const nextSpy = vi.fn();
    const selectSpy = vi.fn();
    const exitSpy = vi.fn();
    component.previousStep.subscribe(prevSpy);
    component.nextStep.subscribe(nextSpy);
    component.stepSelected.subscribe(selectSpy);
    component.exitTrace.subscribe(exitSpy);

    const region = fixture.nativeElement.querySelector(
      '[data-testid="blueprint-trace-bar"]'
    ) as HTMLElement;

    region.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    region.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    region.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    region.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    region.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(prevSpy).toHaveBeenCalledTimes(1);
    expect(nextSpy).toHaveBeenCalledTimes(1);
    expect(selectSpy).toHaveBeenNthCalledWith(1, 0);
    expect(selectSpy).toHaveBeenNthCalledWith(2, 3);
    expect(exitSpy).toHaveBeenCalledTimes(1);
  });

  it('should disable play button and render guidance hint when autoPlayDisabled is true', () => {
    fixture.componentRef.setInput('autoPlayDisabled', true);
    fixture.detectChanges();

    const playBtn = fixture.nativeElement.querySelector(
      '[data-testid="trace-play-btn"]'
    ) as HTMLButtonElement;
    const hint = fixture.nativeElement.querySelector(
      '[data-testid="trace-autoplay-hint"]'
    ) as HTMLElement | null;

    expect(playBtn.disabled).toBe(true);
    expect(hint?.textContent).toContain('Auto-play is disabled');
  });

  it('should render localized Spanish copy when locale is switched to es', () => {
    localeService.setLocale('es');
    fixture.detectChanges();

    const bar = fixture.nativeElement.querySelector(
      '[data-testid="blueprint-trace-bar"]'
    ) as HTMLElement;
    expect(bar.textContent).toContain('Traza de ejecución');
    expect(bar.textContent).toContain('Paso 02 / 04');
    expect(bar.textContent).toContain('Anterior');
    expect(bar.textContent).toContain('Reproducir');
    expect(bar.textContent).toContain('Siguiente');
  });
});
