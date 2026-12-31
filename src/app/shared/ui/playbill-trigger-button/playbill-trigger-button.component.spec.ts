import { Component, signal } from '@angular/core';
import { type ComponentFixture, TestBed } from '@angular/core/testing';
import { PlaybillDossierService, type PlaybillTab } from '@core';
import { vi } from 'vitest';
import { PlaybillTriggerButtonComponent } from './playbill-trigger-button.component';

@Component({
  imports: [PlaybillTriggerButtonComponent],
  template: `
    <button #fallbackBtn type="button" data-testid="fallback-btn">Fallback</button>
    <app-playbill-trigger-button
      [tab]="tab()"
      [fallbackTrigger]="useFallback() ? fallbackBtn : null"
      [buttonClass]="buttonClass()"
      [testId]="testId()"
      (activated)="onActivated()"
    >
      <span>Preview &amp; Download CV</span>
    </app-playbill-trigger-button>
  `,
})
class TestHostComponent {
  readonly tab = signal<PlaybillTab>('brief');
  readonly useFallback = signal(false);
  readonly buttonClass = signal('btn-deco btn-gold');
  readonly testId = signal('test-playbill-trigger');
  activatedCount = 0;

  onActivated(): void {
    this.activatedCount += 1;
  }
}

describe('PlaybillTriggerButtonComponent', () => {
  let fixture: ComponentFixture<TestHostComponent>;
  let hostComponent: TestHostComponent;
  let playbillService: PlaybillDossierService;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TestHostComponent],
    }).compileComponents();

    playbillService = TestBed.inject(PlaybillDossierService);
    fixture = TestBed.createComponent(TestHostComponent);
    hostComponent = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders a native button with dialog semantics and no link attributes', () => {
    const button = fixture.nativeElement.querySelector(
      '[data-testid="test-playbill-trigger"]'
    ) as HTMLButtonElement | null;

    expect(button).toBeTruthy();
    expect(button?.tagName).toBe('BUTTON');
    expect(button?.getAttribute('type')).toBe('button');
    expect(button?.getAttribute('aria-haspopup')).toBe('dialog');
    expect(button?.getAttribute('aria-controls')).toBeNull();
    expect(button?.hasAttribute('href')).toBe(false);
    expect(button?.hasAttribute('download')).toBe(false);
    expect(button?.className).toContain('btn-deco');
    expect(button?.className).toContain('btn-gold');
    expect(button?.textContent?.trim()).toBe('Preview & Download CV');

    playbillService.open({ tab: 'brief', trigger: button });
    fixture.detectChanges();
    expect(button?.getAttribute('aria-controls')).toBeNull();

    playbillService.setDialogMounted(true);
    fixture.detectChanges();
    expect(button?.getAttribute('aria-controls')).toBe('playbill-dossier-dialog');

    playbillService.close();
    fixture.detectChanges();
    expect(button?.getAttribute('aria-controls')).toBeNull();

    playbillService.open({ tab: 'cv', trigger: button });
    fixture.detectChanges();
    expect(button?.getAttribute('aria-controls')).toBe('playbill-dossier-dialog');

    playbillService.setDialogMounted(false);
    fixture.detectChanges();
    expect(button?.getAttribute('aria-controls')).toBeNull();
  });

  it('opens PlaybillDossierService with configured tab and button as focus trigger', () => {
    const openSpy = vi.spyOn(playbillService, 'open');
    const button = fixture.nativeElement.querySelector(
      '[data-testid="test-playbill-trigger"]'
    ) as HTMLButtonElement;

    hostComponent.tab.set('cv');
    fixture.detectChanges();

    button.click();

    expect(hostComponent.activatedCount).toBe(1);
    expect(openSpy).toHaveBeenCalledWith({
      tab: 'cv',
      trigger: button,
    });
  });

  it('uses fallbackTrigger when provided and emits activated before opening the dialog', () => {
    const callOrder: string[] = [];
    const fallbackBtn = fixture.nativeElement.querySelector(
      '[data-testid="fallback-btn"]'
    ) as HTMLButtonElement;
    const button = fixture.nativeElement.querySelector(
      '[data-testid="test-playbill-trigger"]'
    ) as HTMLButtonElement;

    vi.spyOn(hostComponent, 'onActivated').mockImplementation(() => {
      callOrder.push('activated');
    });
    const openSpy = vi.spyOn(playbillService, 'open').mockImplementation(() => {
      callOrder.push('open');
    });

    hostComponent.useFallback.set(true);
    fixture.detectChanges();

    button.click();

    expect(callOrder).toEqual(['activated', 'open']);
    expect(openSpy).toHaveBeenCalledWith({
      tab: 'brief',
      trigger: fallbackBtn,
    });
  });
});
