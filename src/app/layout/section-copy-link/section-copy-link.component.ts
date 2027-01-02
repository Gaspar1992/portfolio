import { Component, DestroyRef, inject, input, signal } from '@angular/core';
import {
  formatSectionHash,
  type HashParamInput,
  LocaleService,
  normalizeHashParams,
  parseSectionHash,
  RoleLensService,
} from '@core';

export type CopyLinkState = 'idle' | 'copied' | 'failed';

@Component({
  selector: 'app-section-copy-link',
  template: `
    <span class="section-copy-link-wrapper">
      <button
        type="button"
        class="section-copy-link-btn"
        [class.is-copied]="copyState() === 'copied'"
        [class.is-failed]="copyState() === 'failed'"
        (click)="copySectionLink()"
        [attr.aria-label]="copy().sectionCopyLink.copyLinkAriaPrefix + sectionLabel()"
        [attr.title]="
          copyState() === 'copied'
            ? copy().sectionCopyLink.copiedTitle
            : copyState() === 'failed'
              ? copy().sectionCopyLink.failedTitle
              : copy().sectionCopyLink.copyLinkAriaPrefix + sectionLabel()
        "
        [attr.data-testid]="buttonTestId()"
      >
        @if (copyState() === 'copied') {
          <svg
            class="copy-link-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <polyline points="20 6 9 17 4 12"></polyline>
          </svg>
        } @else if (copyState() === 'failed') {
          <svg
            class="copy-link-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <line x1="18" y1="6" x2="6" y2="18"></line>
            <line x1="6" y1="6" x2="18" y2="18"></line>
          </svg>
        } @else {
          <svg
            class="copy-link-icon"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"></path>
            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"></path>
          </svg>
        }
      </button>
      @if (copyState() !== 'idle') {
        <span
          class="copy-link-feedback"
          [class.is-copied]="copyState() === 'copied'"
          [class.is-failed]="copyState() === 'failed'"
          [attr.data-testid]="buttonTestId() + '-feedback'"
          aria-hidden="true"
        >{{
          copyState() === 'copied'
            ? copy().sectionCopyLink.copiedBadge
            : copy().sectionCopyLink.failedBadge
        }}</span>
      }
      <span
        class="sr-only"
        aria-live="polite"
        aria-atomic="true"
        [attr.data-testid]="buttonTestId() + '-status'"
      >{{ statusMessage() }}</span>
    </span>
  `,
  styles: [
    `
      .section-copy-link-wrapper {
        display: inline-flex;
        align-items: center;
        gap: 0.5rem;
        flex-shrink: 0;
        max-width: 100%;
      }

      .section-copy-link-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 2rem;
        height: 2rem;
        padding: 0;
        flex-shrink: 0;
        background: var(--surface-elevated);
        border: 1px solid var(--accent-gold);
        color: var(--ink-accent);
        cursor: pointer;
        transition:
          background-color var(--transition-fast),
          color var(--transition-fast),
          border-color var(--transition-fast);

        &:hover,
        &:focus-visible {
          background: var(--accent-gold-fill);
          color: var(--ink-on-accent);
          border-color: var(--accent-gold-strong);
        }

        &.is-copied {
          background: var(--accent-gold-fill);
          color: var(--ink-on-accent);
          border-color: var(--accent-gold-strong);
        }

        &.is-failed {
          background: var(--color-error);
          color: var(--color-on-dark);
          border-color: var(--color-error);
        }
      }

      @media (max-width: 1024px), (pointer: coarse) {
        .section-copy-link-btn {
          min-width: var(--touch-target-min, 44px);
          min-height: var(--touch-target-min, 44px);
          width: var(--touch-target-min, 44px);
          height: var(--touch-target-min, 44px);
        }
      }

      .copy-link-icon {
        width: 0.95rem;
        height: 0.95rem;
        display: block;
      }

      .copy-link-feedback {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        padding: 0.25rem 0.6rem;
        font-family: var(--font-display);
        font-size: 0.625rem;
        font-weight: 600;
        letter-spacing: 0.16em;
        line-height: 1.2;
        text-transform: uppercase;
        white-space: nowrap;
        border: 1px solid transparent;
        box-shadow: var(--shadow-sm);
        animation: copyFeedbackReveal 0.12s ease;

        &.is-copied {
          background: var(--accent-gold-fill);
          color: var(--ink-on-accent);
          border-color: var(--accent-gold-strong);
        }

        &.is-failed {
          background: var(--color-error);
          color: var(--color-on-dark);
          border-color: var(--color-error);
        }
      }

      @keyframes copyFeedbackReveal {
        from {
          opacity: 0;
          transform: translateX(-4px);
        }
        to {
          opacity: 1;
          transform: translateX(0);
        }
      }

      @media (prefers-reduced-motion: reduce) {
        .section-copy-link-btn,
        .copy-link-feedback {
          transition: none;
          animation: none;
        }
      }
    `,
  ],
})
export class SectionCopyLinkComponent {
  private static readonly SUCCESS_DISMISS_MS = 2000;
  private static readonly FAILURE_DISMISS_MS = 4000;

  private readonly destroyRef = inject(DestroyRef);
  private readonly localeService = inject(LocaleService);
  private readonly roleLensService = inject(RoleLensService);
  readonly copy = this.localeService.copy;
  private resetTimerId: ReturnType<typeof setTimeout> | null = null;
  private announceTimerId: ReturnType<typeof setTimeout> | null = null;
  private isDestroyed = false;

  readonly sectionId = input.required<string>();
  readonly sectionLabel = input.required<string>();
  readonly hashParams = input<HashParamInput | null>(null);
  readonly buttonTestId = input<string>('section-copy-link');

  readonly copyState = signal<CopyLinkState>('idle');
  readonly statusMessage = signal('');

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.isDestroyed = true;
      this.clearTimers();
    });
  }

  async copySectionLink(): Promise<void> {
    const targetUrl = this.buildSectionUrl();
    if (!targetUrl) return;

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(targetUrl);
        if (this.isDestroyed) return;
        this.copyState.set('copied');
        const t = this.copy().sectionCopyLink;
        this.announceStatus(
          `${t.copiedStatusPrefix}${this.sectionLabel()}${t.copiedStatusSuffix}`,
          SectionCopyLinkComponent.SUCCESS_DISMISS_MS
        );
      } catch {
        if (this.isDestroyed) return;
        this.copyState.set('failed');
        this.announceStatus(
          `${this.copy().sectionCopyLink.copyErrorStatusPrefix}${this.sectionLabel()}`,
          SectionCopyLinkComponent.FAILURE_DISMISS_MS
        );
      }
      return;
    }

    this.copyState.set('failed');
    this.announceStatus(
      `${this.copy().sectionCopyLink.copyErrorStatusPrefix}${this.sectionLabel()}`,
      SectionCopyLinkComponent.FAILURE_DISMISS_MS
    );
  }

  private buildSectionUrl(): string {
    const rawId = this.sectionId().replace(/^#/, '').trim();
    if (!rawId || typeof window === 'undefined' || !window.location?.href) {
      return '';
    }
    const parsed = parseSectionHash(rawId);
    const mergedParams = {
      ...(parsed?.params ?? {}),
      ...normalizeHashParams(this.hashParams()),
    };
    const formattedHash = parsed
      ? formatSectionHash(parsed.sectionId, parsed.subPath, mergedParams)
      : formatSectionHash(rawId, null, mergedParams);
    if (!formattedHash) {
      return '';
    }
    try {
      const url = new URL(window.location.href);
      if (this.localeService.locale() === 'es') {
        url.searchParams.set('lang', 'es');
      } else if (url.searchParams.has('lang')) {
        url.searchParams.set('lang', 'en');
      }
      this.roleLensService.applyFocusParam(url);
      url.hash = formattedHash.slice(1);
      return url.toString();
    } catch {
      return formattedHash;
    }
  }

  private announceStatus(message: string, dismissMs: number): void {
    this.clearTimers();

    if (this.statusMessage() === message) {
      this.statusMessage.set('');
      this.announceTimerId = setTimeout(() => {
        this.announceTimerId = null;
        this.statusMessage.set(message);
      }, 0);
    } else {
      this.statusMessage.set(message);
    }

    this.resetTimerId = setTimeout(() => {
      this.resetTimerId = null;
      this.copyState.set('idle');
      this.statusMessage.set('');
    }, dismissMs);
  }

  private clearTimers(): void {
    if (this.announceTimerId !== null) {
      clearTimeout(this.announceTimerId);
      this.announceTimerId = null;
    }
    if (this.resetTimerId !== null) {
      clearTimeout(this.resetTimerId);
      this.resetTimerId = null;
    }
  }
}
