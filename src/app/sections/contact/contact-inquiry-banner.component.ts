import {
  Component,
  computed,
  type ElementRef,
  effect,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { type HashParamInput, LocaleService } from '@core';
import { SectionCopyLinkComponent } from '@layout/section-copy-link/section-copy-link.component';

export interface ContactInquiryContextView {
  projectName: string;
  adrCode?: string | null;
  adrTitle?: string | null;
  briefText: string;
}

export interface ContactDraftView {
  subject: string;
  body: string;
}

@Component({
  selector: 'app-contact-inquiry-banner',
  imports: [SectionCopyLinkComponent],
  template: `
    <div
      class="contact-inquiry-banner"
      [class.contact-draft-box]="!inquiryContext()"
      [attr.tabindex]="inquiryContext() ? -1 : null"
      [attr.data-testid]="inquiryContext() ? 'contact-inquiry-context' : 'contact-correspondence-draft'"
    >
      <div class="inquiry-banner-header">
        <span class="inquiry-kicker deco-kicker deco-kicker--accent">
          {{ inquiryContext() ? copy().contact.inquiryKicker : copy().contact.draftKicker }}
        </span>
        <div class="inquiry-banner-actions">
          @if (inquiryContext()) {
            <app-section-copy-link
              sectionId="contact"
              [hashParams]="inquiryCopyHashParams()"
              [sectionLabel]="inquiryCopyLabel()"
              buttonTestId="contact-inquiry-copy-link"
            />
          }
          @if (canResetDraft()) {
            <button
              type="button"
              class="inquiry-clear-btn deco-btn"
              (click)="resetDraft.emit()"
              data-testid="contact-reset-draft"
            >
              {{ copy().contact.resetDraft }}
            </button>
          }
          @if (inquiryContext()) {
            <button
              type="button"
              class="inquiry-clear-btn deco-btn"
              (click)="clearContext.emit()"
              data-testid="contact-clear-context"
            >
              {{ copy().contact.clearContext }}
            </button>
          }
        </div>
      </div>

      @if (inquiryContext(); as ctx) {
        <h3 class="inquiry-topic" data-testid="contact-inquiry-topic">
          {{ ctx.projectName }}
          @if (ctx.adrCode && ctx.adrTitle) {
            <span class="inquiry-adr-ref">· {{ ctx.adrCode }}: {{ ctx.adrTitle }}</span>
          }
        </h3>
      }

      <div
        class="quick-context-chips"
        role="group"
        [attr.aria-label]="copy().contact.quickContextAriaLabel"
        data-testid="contact-quick-context-chips"
      >
        <button
          type="button"
          class="context-chip deco-btn"
          [class.is-active]="contextFieldsVisible() || !!senderCompany().trim()"
          [attr.aria-expanded]="contextFieldsVisible()"
          [attr.aria-controls]="contextFieldsVisible() ? 'contact-context-fields' : null"
          (click)="openContextField('company')"
          data-testid="contact-chip-company"
        >
          {{ copy().contact.addCompanyChip }}
        </button>
        <button
          type="button"
          class="context-chip deco-btn"
          [class.is-active]="contextFieldsVisible() || !!roleOrFocus().trim()"
          [attr.aria-expanded]="contextFieldsVisible()"
          [attr.aria-controls]="contextFieldsVisible() ? 'contact-context-fields' : null"
          (click)="openContextField('role')"
          data-testid="contact-chip-role"
        >
          {{ copy().contact.addRoleChip }}
        </button>
        <button
          type="button"
          class="context-chip deco-btn"
          (click)="appendTimeline.emit()"
          data-testid="contact-chip-timeline"
        >
          {{ copy().contact.addTimelineChip }}
        </button>
      </div>

      @if (contextFieldsVisible()) {
        <div
          id="contact-context-fields"
          class="context-fields-grid"
          data-testid="contact-context-fields"
        >
          <div class="draft-field">
            <label class="draft-field-label" for="contact-context-company">
              {{ copy().contact.companyLabel }}
            </label>
            <input
              #companyInput
              id="contact-context-company"
              type="text"
              class="draft-input"
              maxlength="120"
              [placeholder]="copy().contact.companyPlaceholder"
              [value]="senderCompany()"
              (input)="onCompanyInput($event)"
              data-testid="contact-context-company"
            />
          </div>
          <div class="draft-field">
            <label class="draft-field-label" for="contact-context-role">
              {{ copy().contact.roleFocusLabel }}
            </label>
            <input
              #roleInput
              id="contact-context-role"
              type="text"
              class="draft-input"
              maxlength="120"
              [placeholder]="copy().contact.roleFocusPlaceholder"
              [value]="roleOrFocus()"
              (input)="onRoleInput($event)"
              data-testid="contact-context-role"
            />
          </div>
        </div>
      }

      <div class="draft-field">
        <label class="draft-field-label" for="contact-draft-subject">
          {{ copy().contact.draftSubjectLabel }}
        </label>
        <input
          id="contact-draft-subject"
          type="text"
          class="draft-input"
          [value]="correspondenceDraft().subject"
          (input)="onSubjectInput($event)"
          data-testid="contact-draft-subject"
        />
      </div>

      <div class="draft-field">
        <label class="draft-field-label" for="contact-draft-body">
          {{ copy().contact.draftBodyLabel }}
        </label>
        <textarea
          id="contact-draft-body"
          class="draft-textarea"
          rows="3"
          [value]="correspondenceDraft().body"
          (input)="onBodyInput($event)"
          data-testid="contact-draft-body"
        ></textarea>
      </div>

      <div class="draft-meta-row">
        @if (inquiryContext()) {
          <button
            type="button"
            class="brief-toggle-btn deco-btn"
            [attr.aria-expanded]="briefExpanded()"
            aria-controls="contact-inquiry-brief-panel"
            (click)="toggleBrief()"
            data-testid="contact-toggle-brief"
          >
            {{ briefExpanded() ? copy().contact.hideFullBrief : copy().contact.showFullBrief }}
          </button>
        }
        <span class="draft-sync-note">{{ copy().contact.liveSyncNote }}</span>
      </div>

      @if (inquiryContext(); as ctx) {
        <p
          id="contact-inquiry-brief-panel"
          class="inquiry-brief-preview"
          [class.is-expanded]="briefExpanded()"
          data-testid="contact-inquiry-brief"
        >
          {{ ctx.briefText }}
        </p>
      }

      <div class="inquiry-actions">
        @if (mailtoHref(); as mailto) {
          <a
            [href]="mailto"
            class="btn-deco btn-gold inquiry-direct-btn"
            [attr.aria-label]="copy().contact.sendEmailAriaPrefix + contactEmail()"
            [attr.data-testid]="inquiryContext() ? 'contact-inquiry-direct-action' : 'contact-draft-primary-action'"
          >
            <svg
              class="inquiry-action-icon"
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="none"
              stroke="currentColor"
              stroke-width="1.9"
              aria-hidden="true"
              focusable="false"
            >
              <rect x="3" y="5" width="18" height="14" rx="1"></rect>
              <path d="M3 7l9 6 9-6"></path>
            </svg>
            <span>{{ copy().contact.emailAboutArchitecture }}</span>
          </a>
        } @else if (linkedInUrl(); as url) {
          <a
            [href]="url"
            target="_blank"
            rel="noopener noreferrer"
            (click)="copyDraftForLinkedIn.emit()"
            class="btn-deco btn-gold inquiry-direct-btn"
            [attr.data-testid]="inquiryContext() ? 'contact-inquiry-direct-action' : 'contact-draft-primary-action'"
          >
            <svg
              class="inquiry-action-icon"
              viewBox="0 0 24 24"
              width="16"
              height="16"
              fill="currentColor"
              aria-hidden="true"
              focusable="false"
            >
              <path
                d="M4.98 3.5C4.98 4.88 3.87 6 2.5 6S0 4.88 0 3.5 1.12 1 2.5 1s2.48 1.12 2.48 2.5zM.5 8h4V23h-4V8zm7.5 0h3.8v2.05h.05c.53-1 1.83-2.05 3.77-2.05 4.03 0 4.78 2.65 4.78 6.1V23h-4v-7.9c0-1.88-.03-4.3-2.62-4.3-2.62 0-3.02 2.05-3.02 4.16V23h-4V8z"
              />
            </svg>
            <span>{{ copy().contact.copyMessageAndOpenLinkedIn }}</span>
          </a>
        }
        @if (inquiryContext()) {
          <button
            type="button"
            class="btn-deco inquiry-copy-btn"
            (click)="copyInquiryBrief.emit()"
            data-testid="contact-copy-brief"
          >
            <span>{{ inquiryBriefCopied() ? copy().contact.architectureBriefCopied : copy().contact.copyArchitectureBrief }}</span>
          </button>
        } @else {
          <button
            type="button"
            class="btn-deco inquiry-copy-btn"
            (click)="copyActiveDraft.emit()"
            data-testid="contact-copy-draft"
          >
            <span>{{ draftCopied() ? copy().contact.draftCopied : copy().contact.copyDraft }}</span>
          </button>
        }
      </div>
    </div>
  `,
  styles: [
    `
      :host { display: block; }

      .contact-inquiry-banner {
        margin-block-end: 0.6rem;
        padding: 0.55rem 0.85rem;
        border: 1px solid var(--color-gold);
        background: var(--surface-elevated);
      }

      .inquiry-banner-header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.4rem;
        padding-bottom: 0.3rem;
        margin-bottom: 0.35rem;
        border-bottom: 1px solid color-mix(in srgb, var(--color-gold), transparent 55%);
      }

      .inquiry-kicker { font-size: 0.64rem; font-weight: 700; letter-spacing: 0.16em; }
      .inquiry-banner-actions { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 0.4rem; }

      .inquiry-clear-btn,
      .context-chip,
      .brief-toggle-btn {
        min-height: var(--touch-target-min);
        border-color: var(--border-control);
        padding: 0.25rem 0.6rem;
        font-size: 0.62rem;
        letter-spacing: 0.12em;
      }

      .context-chip {
        background: var(--surface-card);
        color: var(--ink-secondary);
        &.is-active,
        &:is(:hover, :focus-visible) {
          border-color: var(--accent-gold-strong);
          color: var(--ink-accent);
          background: var(--surface-subtle);
        }
      }

      .inquiry-topic {
        margin: 0 0 0.35rem;
        font: 700 0.8rem / 1.3 var(--font-display);
        letter-spacing: 0.11em;
        text-transform: uppercase;
        color: var(--ink-primary);
      }

      .inquiry-adr-ref { font-weight: 600; color: var(--ink-accent); }

      .quick-context-chips {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem;
        margin-bottom: 0.35rem;
      }

      .context-fields-grid {
        display: grid;
        grid-template-columns: repeat(2, minmax(0, 1fr));
        gap: 0.4rem;
        margin-bottom: 0.35rem;
      }

      .draft-field { margin-bottom: 0.35rem; }

      .draft-field-label {
        display: block;
        margin-bottom: 0.15rem;
        font: 700 0.6rem / 1.15 var(--font-display);
        letter-spacing: 0.16em;
        text-transform: uppercase;
        color: var(--ink-accent);
      }

      .draft-input,
      .draft-textarea {
        width: 100%;
        border: 1px solid var(--border-control);
        background: var(--surface-card);
        color: var(--ink-primary);
        font-family: var(--font-body);
        font-size: 0.84rem;
        line-height: 1.38;
        padding: 0.4rem 0.6rem;
        border-radius: 0;
        transition: border-color var(--transition-fast);

        &::placeholder { color: var(--ink-muted); opacity: 0.85; }
        &:focus-visible {
          outline: var(--focus-ring-width) solid var(--focus-ring-color);
          outline-offset: 2px;
          border-color: var(--accent-gold-strong);
        }
      }

      .draft-input { min-height: var(--touch-target-min); }
      .draft-textarea { min-height: 4.1rem; resize: vertical; }

      .draft-meta-row {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.4rem;
        margin-bottom: 0.35rem;
      }

      .draft-sync-note {
        margin-inline-start: auto;
        font-family: var(--font-body);
        font-size: 0.74rem;
        font-style: italic;
        color: var(--ink-muted);
      }

      .inquiry-brief-preview {
        margin: 0 0 0.55rem;
        padding: 0.45rem 0.65rem;
        border-inline-start: 2px solid var(--color-gold);
        background: var(--surface-card);
        font-size: 0.82rem;
        line-height: 1.45;
        color: var(--ink-secondary);

        &:not(.is-expanded) {
          display: -webkit-box;
          -webkit-line-clamp: 2;
          line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
      }

      .inquiry-actions { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 0.55rem; }

      .inquiry-direct-btn,
      .inquiry-copy-btn {
        width: 100%;
        min-height: var(--touch-target-min);
        gap: 0.5rem;
        font-size: 0.7rem;
        letter-spacing: 0.13em;
        padding: 0.55rem 0.85rem;
        :is(svg, span) { position: relative; z-index: 1; }
      }

      .inquiry-action-icon { width: 0.95rem; height: 0.95rem; flex-shrink: 0; }

      @media (prefers-reduced-motion: reduce) {
        .draft-input,
        .draft-textarea { transition: none; }
      }

      @container section-container (max-width: 720px) {
        .context-fields-grid,
        .inquiry-actions { grid-template-columns: 1fr; }
      }
    `,
  ],
})
export class ContactInquiryBannerComponent {
  readonly copy = inject(LocaleService).copy;
  private readonly companyInput = viewChild<ElementRef<HTMLInputElement>>('companyInput');
  private readonly roleInput = viewChild<ElementRef<HTMLInputElement>>('roleInput');

  readonly inquiryContext = input<ContactInquiryContextView | null>(null);
  readonly inquiryCopyHashParams = input<HashParamInput | null>(null);
  readonly inquiryCopyLabel = input<string>('');
  readonly correspondenceDraft = input.required<ContactDraftView>();
  readonly senderCompany = input<string>('');
  readonly roleOrFocus = input<string>('');
  readonly mailtoHref = input<string | null>(null);
  readonly contactEmail = input<string | null>(null);
  readonly linkedInUrl = input<string | null>(null);
  readonly canResetDraft = input<boolean>(false);
  readonly inquiryBriefCopied = input<boolean>(false);
  readonly draftCopied = input<boolean>(false);

  readonly clearContext = output<void>();
  readonly resetDraft = output<void>();
  readonly copyDraftForLinkedIn = output<void>();
  readonly copyInquiryBrief = output<void>();
  readonly copyActiveDraft = output<void>();
  readonly subjectChange = output<string>();
  readonly bodyChange = output<string>();
  readonly senderCompanyChange = output<string>();
  readonly roleOrFocusChange = output<string>();
  readonly appendTimeline = output<void>();

  readonly briefExpanded = signal(false);
  private readonly contextPanelRequested = signal(false);
  readonly contextFieldsVisible = computed(
    () =>
      this.contextPanelRequested() ||
      Boolean(this.senderCompany().trim() || this.roleOrFocus().trim())
  );
  private lastBriefKey: string | null = null;

  constructor() {
    effect(() => {
      const ctx = this.inquiryContext();
      const nextKey = ctx ? `${ctx.projectName}\0${ctx.briefText}` : null;
      if (this.lastBriefKey !== nextKey) {
        this.briefExpanded.set(false);
        this.lastBriefKey = nextKey;
      }
    });
  }

  toggleBrief(): void {
    this.briefExpanded.update((value) => !value);
  }

  openContextField(target: 'company' | 'role'): void {
    const wasVisible = this.contextFieldsVisible();
    this.contextPanelRequested.set(true);
    const focusTarget = () => {
      const inputEl =
        target === 'company' ? this.companyInput()?.nativeElement : this.roleInput()?.nativeElement;
      inputEl?.focus();
    };
    if (wasVisible) {
      focusTarget();
    } else {
      setTimeout(focusTarget, 0);
    }
  }

  onSubjectInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    if (target) {
      this.subjectChange.emit(target.value);
    }
  }

  onBodyInput(event: Event): void {
    const target = event.target as HTMLTextAreaElement | null;
    if (target) {
      this.bodyChange.emit(target.value);
    }
  }

  onCompanyInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    if (target) {
      this.senderCompanyChange.emit(target.value);
    }
  }

  onRoleInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    if (target) {
      this.roleOrFocusChange.emit(target.value);
    }
  }
}
