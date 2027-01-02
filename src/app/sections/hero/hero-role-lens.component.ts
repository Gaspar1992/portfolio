import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { LocaleService, RoleLensService } from '@core';
import {
  getRoleFocusLabel,
  getRoleFocusOptions,
  type RecruiterRoleFocus,
} from '@core/utils/role-lens';

@Component({
  selector: 'app-hero-role-lens',
  template: `
    <div class="hero-role-lens" data-testid="hero-role-lens">
      <span class="hero-role-heading deco-kicker deco-kicker--bronze">{{
        copy().hero.roleLensHeading
      }}</span>
      <div class="hero-role-controls">
        <!-- biome-ignore lint/a11y/useSemanticElements: Preserves Art Deco segmented control while exposing an accessible group -->
        <div
          class="hero-role-group deco-segmented"
          role="group"
          [attr.aria-label]="copy().hero.roleLensGroupAriaLabel"
          data-testid="hero-role-group"
        >
          @for (option of roleOptions(); track option.id) {
            <button
              type="button"
              class="hero-role-btn deco-segmented-btn"
              [class.is-active]="roleFocus() === option.id"
              [attr.aria-pressed]="roleFocus() === option.id"
              [attr.data-testid]="'hero-role-' + option.id"
              (click)="selectRoleFocus(option.id)"
            >
              {{ option.label }}
            </button>
          }
        </div>
        <button
          type="button"
          class="hero-role-copy-btn deco-btn deco-btn--compact print-hidden"
          [class.is-copied]="copyLinkState() === 'copied'"
          [class.is-failed]="copyLinkState() === 'failed'"
          data-testid="hero-role-copy-link"
          (click)="copyRoleLensLink()"
        >
          <svg
            class="hero-role-copy-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.9"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            @if (copyLinkState() === 'copied') {
              <polyline points="20 6 9 17 4 12"></polyline>
            } @else {
              <rect x="9" y="9" width="13" height="13" rx="1"></rect>
              <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
            }
          </svg>
          <span>{{ copyLinkButtonLabel() }}</span>
          <span class="sr-only"> — {{ activeRoleLabel() }}</span>
        </button>
      </div>
      <span
        class="sr-only"
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-testid="hero-role-status"
      >{{ roleStatusMessage() }}</span>
    </div>
  `,
  styles: [
    `
      :host { display: block; width: 100%; }
      .hero-role-lens { display: flex; flex-direction: column; align-items: center; gap: 0.35rem; margin: 0.15rem auto; }
      .hero-role-controls, .hero-role-group { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; }
      .hero-role-controls { gap: 0.45rem; }
      .hero-role-btn { padding: 0.38rem 0.7rem; }
      .hero-role-btn + .hero-role-btn { border-left: 1px solid var(--border-control-gold); }
      .hero-role-copy-btn {
        background: var(--surface-elevated); color: var(--ink-accent);
        &.is-copied { background: var(--accent-gold-fill); color: var(--ink-on-accent); border-color: var(--accent-gold-strong); }
        &.is-failed { background: var(--color-error); color: var(--color-on-dark); border-color: var(--color-error); }
      }
      .hero-role-copy-icon { width: 0.85rem; height: 0.85rem; flex-shrink: 0; }
      @media (max-width: 1024px), (pointer: coarse) {
        .hero-role-btn, .hero-role-copy-btn { min-height: 44px; min-width: 44px; }
      }
      @media (max-width: 600px) {
        .hero-role-lens { gap: 0.25rem; margin: 0.1rem auto; }
        .hero-role-controls { gap: 0.35rem; width: 100%; }
        .hero-role-group { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); width: 100%; }
        .hero-role-btn { padding: 0.25rem 0.35rem; font-size: 0.6rem; letter-spacing: 0.05em; line-height: 1.15; }
      }
    `,
  ],
})
export class HeroRoleLensComponent {
  private readonly localeService = inject(LocaleService);
  private readonly roleLensService = inject(RoleLensService);
  private readonly destroyRef = inject(DestroyRef);

  readonly copy = this.localeService.copy;
  readonly roleFocus = this.roleLensService.roleFocus;
  readonly roleOptions = computed(() => getRoleFocusOptions(this.localeService.locale()));
  readonly activeRoleLabel = computed(() =>
    getRoleFocusLabel(this.roleFocus(), this.localeService.locale())
  );
  readonly copyLinkState = signal<'idle' | 'copied' | 'failed'>('idle');
  readonly roleStatusMessage = signal('');
  readonly copyLinkButtonLabel = computed(() => {
    const state = this.copyLinkState();
    const heroCopy = this.copy().hero;
    if (state === 'copied') return heroCopy.roleLensCopied;
    if (state === 'failed') return heroCopy.roleLensCopyFailed;
    return heroCopy.roleLensCopyLink;
  });

  private copyResetTimerId: ReturnType<typeof setTimeout> | null = null;
  private statusAnnounceTimerId: ReturnType<typeof setTimeout> | null = null;
  private isDestroyed = false;

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.isDestroyed = true;
      this.clearRoleTimers();
    });
  }

  selectRoleFocus(roleFocus: RecruiterRoleFocus): void {
    this.roleLensService.setRoleFocus(roleFocus);
    const label = getRoleFocusLabel(roleFocus, this.localeService.locale());
    this.announceRoleStatus(`${this.copy().hero.roleLensStatusPrefix}${label}`);
  }

  async copyRoleLensLink(): Promise<void> {
    const targetUrl = this.roleLensService.buildShareableUrl(this.localeService.locale());
    if (!targetUrl) {
      return;
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(targetUrl);
        if (this.isDestroyed) return;
        this.copyLinkState.set('copied');
        this.announceRoleStatus(this.copy().hero.roleLensCopiedStatus, 2000);
        return;
      } catch {
        if (this.isDestroyed) return;
      }
    }

    this.copyLinkState.set('failed');
    this.announceRoleStatus(this.copy().hero.roleLensCopyErrorStatus, 4000);
  }

  private announceRoleStatus(message: string, resetCopyStateMs?: number): void {
    this.clearRoleTimers();
    if (this.roleStatusMessage() === message) {
      this.roleStatusMessage.set('');
      this.statusAnnounceTimerId = setTimeout(() => {
        this.statusAnnounceTimerId = null;
        this.roleStatusMessage.set(message);
      }, 0);
    } else {
      this.roleStatusMessage.set(message);
    }

    if (resetCopyStateMs !== undefined) {
      this.copyResetTimerId = setTimeout(() => {
        this.copyResetTimerId = null;
        this.copyLinkState.set('idle');
      }, resetCopyStateMs);
    }
  }

  private clearRoleTimers(): void {
    if (this.statusAnnounceTimerId !== null) {
      clearTimeout(this.statusAnnounceTimerId);
      this.statusAnnounceTimerId = null;
    }
    if (this.copyResetTimerId !== null) {
      clearTimeout(this.copyResetTimerId);
      this.copyResetTimerId = null;
    }
  }
}
