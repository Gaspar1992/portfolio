import { Injectable, signal } from '@angular/core';

export type WebMcpInspectorInitialArgs = Record<string, string | boolean | null | undefined>;

export interface OpenWebMcpInspectorOptions {
  initialTool?: string;
  initialArgs?: WebMcpInspectorInitialArgs;
  trigger?: HTMLElement | null;
}

@Injectable({
  providedIn: 'root',
})
export class WebMcpInspectorService {
  readonly isOpen = signal(false);
  readonly hasOpened = signal(false);
  readonly isDialogMounted = signal(false);
  readonly initialTool = signal<string>('get_projects');
  readonly initialArgs = signal<WebMcpInspectorInitialArgs | null>(null);
  readonly triggerElement = signal<HTMLElement | null>(null);
  readonly restoreFocusOnClose = signal(true);

  setDialogMounted(mounted: boolean): void {
    this.isDialogMounted.set(mounted);
  }

  open(options: OpenWebMcpInspectorOptions = {}): void {
    this.initialTool.set(options.initialTool?.trim() || 'get_projects');
    this.initialArgs.set(options.initialArgs ? { ...options.initialArgs } : null);
    this.restoreFocusOnClose.set(true);

    if (options.trigger !== undefined) {
      this.triggerElement.set(options.trigger);
    } else if (typeof document !== 'undefined' && document.activeElement instanceof HTMLElement) {
      this.triggerElement.set(document.activeElement);
    }

    this.hasOpened.set(true);
    this.isOpen.set(true);
  }

  close(restoreFocus = true): void {
    this.restoreFocusOnClose.set(restoreFocus);
    this.initialArgs.set(null);
    this.isOpen.set(false);
  }
}
