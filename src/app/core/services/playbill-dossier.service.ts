import { Injectable, signal } from '@angular/core';
import type { RecruiterRoleFocus } from '../utils/recruiter-brief';

export type PlaybillTab = 'brief' | 'cv';

export interface OpenPlaybillOptions {
  tab?: PlaybillTab;
  roleFocus?: RecruiterRoleFocus;
  trigger?: HTMLElement | null;
}

@Injectable({
  providedIn: 'root',
})
export class PlaybillDossierService {
  readonly isOpen = signal(false);
  readonly hasOpened = signal(false);
  readonly isDialogMounted = signal(false);
  readonly activeTab = signal<PlaybillTab>('brief');
  readonly roleFocus = signal<RecruiterRoleFocus>('frontend-architecture');
  readonly triggerElement = signal<HTMLElement | null>(null);

  setDialogMounted(mounted: boolean): void {
    this.isDialogMounted.set(mounted);
  }

  open(options: OpenPlaybillOptions = {}): void {
    if (options.tab) {
      this.activeTab.set(options.tab);
    } else {
      this.activeTab.set('brief');
    }

    if (options.roleFocus) {
      this.roleFocus.set(options.roleFocus);
    }

    if (options.trigger !== undefined) {
      this.triggerElement.set(options.trigger);
    } else if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      this.triggerElement.set(document.activeElement);
    }

    this.hasOpened.set(true);
    this.isOpen.set(true);
  }

  close(): void {
    this.isOpen.set(false);
  }

  setTab(tab: PlaybillTab): void {
    this.activeTab.set(tab);
  }

  setRoleFocus(roleFocus: RecruiterRoleFocus): void {
    this.roleFocus.set(roleFocus);
  }
}
