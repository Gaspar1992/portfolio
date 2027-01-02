import {
  Component,
  type ComponentRef,
  computed,
  effect,
  inject,
  input,
  signal,
  type Type,
  untracked,
  ViewContainerRef,
} from '@angular/core';

export type DeferredRetryStatus = 'idle' | 'loading' | 'loaded' | 'error';

export class DeferredViewRetry<T = unknown> {
  readonly attempt = signal(0);
  readonly status = signal<DeferredRetryStatus>('idle');
  readonly component = signal<Type<T> | null>(null);
  readonly isLoading = computed(() => this.status() === 'loading');

  private inFlight: Promise<void> | null = null;

  constructor(private readonly loader: () => Promise<Type<T>>) {}

  retry(): Promise<void> {
    if (this.inFlight) return this.inFlight;
    this.attempt.update((n) => n + 1);
    this.status.set('loading');
    const req = this.loader()
      .then((c) => {
        this.component.set(c);
        this.status.set('loaded');
      })
      .catch(() => this.status.set('error'))
      .finally(() => {
        if (this.inFlight === req) this.inFlight = null;
      });
    this.inFlight = req;
    return req;
  }
}

@Component({
  selector: 'app-deferred-retry-outlet',
  template: '',
})
export class DeferredRetryOutletComponent {
  private readonly vcr = inject(ViewContainerRef);

  readonly component = input<Type<unknown> | null>(null);
  readonly inputs = input<Readonly<Record<string, unknown>>>({});
  readonly outputs = input<Readonly<Record<string, (value: unknown) => void>>>({});
  readonly hostClass = input<string>('');

  private ref: ComponentRef<unknown> | null = null;

  constructor() {
    effect((onCleanup) => {
      const comp = this.component();
      if (!comp) return;
      const ref = this.vcr.createComponent(comp);
      this.ref = ref;
      const hostClasses = untracked(() => this.hostClass())
        .split(/\s+/)
        .filter(Boolean);
      const hostEl = ref.location.nativeElement as HTMLElement | null;
      if (hostClasses.length > 0 && hostEl?.classList) {
        hostEl.classList.add(...hostClasses);
      }
      for (const [k, v] of Object.entries(untracked(() => this.inputs()))) {
        ref.setInput(k, v);
      }
      const subs: Array<{ unsubscribe(): void }> = [];
      const inst = ref.instance as Record<
        string,
        { subscribe?: (fn: (v: unknown) => void) => { unsubscribe(): void } }
      >;
      for (const [k, fn] of Object.entries(untracked(() => this.outputs()))) {
        const sub = inst?.[k]?.subscribe?.(fn);
        if (sub) subs.push(sub);
      }
      ref.changeDetectorRef.detectChanges();
      onCleanup(() => {
        for (const s of subs) s.unsubscribe();
        ref.destroy();
        this.ref = null;
        this.vcr.clear();
      });
    });

    effect(() => {
      const vals = this.inputs();
      if (!this.ref) return;
      for (const [k, v] of Object.entries(vals)) {
        this.ref.setInput(k, v);
      }
    });
  }
}
