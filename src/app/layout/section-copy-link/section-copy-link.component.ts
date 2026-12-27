import { Component, DestroyRef, inject, input, signal } from '@angular/core';
import { LocaleService } from '@core';

@Component({
  selector: 'app-section-copy-link',
  template: `
    <span class="section-copy-link-wrapper">
      <button
        type="button"
        class="section-copy-link-btn"
        [class.is-copied]="copied()"
        (click)="copySectionLink()"
        [attr.aria-label]="copy().sectionCopyLink.copyLinkAriaPrefix + sectionLabel()"
        [attr.title]="copied() ? copy().sectionCopyLink.copiedTitle : copy().sectionCopyLink.copyLinkTitle"
        [attr.data-testid]="buttonTestId()"
      >
        @if (copied()) {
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
        flex-shrink: 0;
      }

      .section-copy-link-btn {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        width: 2rem;
        height: 2rem;
        padding: 0;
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
      }

      .copy-link-icon {
        width: 0.95rem;
        height: 0.95rem;
        display: block;
      }

      @media (prefers-reduced-motion: reduce) {
        .section-copy-link-btn {
          transition: none;
        }
      }
    `,
  ],
})
export class SectionCopyLinkComponent {
  private readonly destroyRef = inject(DestroyRef);
  readonly copy = inject(LocaleService).copy;
  private resetTimerId: ReturnType<typeof setTimeout> | null = null;
  private announceTimerId: ReturnType<typeof setTimeout> | null = null;
  private isDestroyed = false;

  readonly sectionId = input.required<string>();
  readonly sectionLabel = input.required<string>();
  readonly buttonTestId = input<string>('section-copy-link');

  readonly copied = signal(false);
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
        this.copied.set(true);
        const t = this.copy().sectionCopyLink;
        this.announceStatus(`${t.copiedStatusPrefix}${this.sectionLabel()}${t.copiedStatusSuffix}`);
      } catch {
        if (this.isDestroyed) return;
        this.copied.set(false);
        this.announceStatus(
          `${this.copy().sectionCopyLink.copyErrorStatusPrefix}${this.sectionLabel()}`
        );
      }
      return;
    }

    this.copied.set(false);
    this.announceStatus(
      `${this.copy().sectionCopyLink.copyErrorStatusPrefix}${this.sectionLabel()}`
    );
  }

  private buildSectionUrl(): string {
    const id = this.sectionId().replace(/^#/, '').trim();
    if (!id || typeof window === 'undefined' || !window.location?.href) {
      return '';
    }
    try {
      const url = new URL(window.location.href);
      url.hash = id;
      return url.toString();
    } catch {
      return `#${id}`;
    }
  }

  private announceStatus(message: string): void {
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
      this.copied.set(false);
      this.statusMessage.set('');
    }, 2000);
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
