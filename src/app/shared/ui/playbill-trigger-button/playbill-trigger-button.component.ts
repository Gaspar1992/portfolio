import {
  ChangeDetectionStrategy,
  Component,
  type ElementRef,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { PlaybillDossierService, type PlaybillTab } from '@core';

@Component({
  selector: 'app-playbill-trigger-button',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      #triggerButton
      type="button"
      [class]="buttonClass()"
      [attr.data-testid]="testId()"
      aria-haspopup="dialog"
      [attr.aria-controls]="
        playbillService.isOpen() && playbillService.isDialogMounted()
          ? 'playbill-dossier-dialog'
          : null
      "
      (click)="onActivate()"
    >
      <ng-content />
    </button>
  `,
  styles: [
    `
      :host {
        display: contents;
      }
    `,
  ],
})
export class PlaybillTriggerButtonComponent {
  protected readonly playbillService = inject(PlaybillDossierService);
  private readonly triggerButton = viewChild<ElementRef<HTMLButtonElement>>('triggerButton');

  readonly tab = input<PlaybillTab>('brief');
  readonly fallbackTrigger = input<HTMLElement | null>(null);
  readonly buttonClass = input('');
  readonly testId = input<string | null>(null);
  readonly activated = output<void>();

  get nativeElement(): HTMLButtonElement | undefined {
    return this.triggerButton()?.nativeElement;
  }

  focus(options?: FocusOptions): void {
    this.triggerButton()?.nativeElement.focus(options);
  }

  onActivate(): void {
    this.activated.emit();
    this.playbillService.open({
      tab: this.tab(),
      trigger: this.fallbackTrigger() ?? this.triggerButton()?.nativeElement ?? null,
    });
  }
}
