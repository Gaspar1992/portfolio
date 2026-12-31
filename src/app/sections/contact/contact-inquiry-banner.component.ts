import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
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
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SectionCopyLinkComponent],
  template: `
    @if (inquiryContext(); as ctx) {
      <div
        class="contact-inquiry-banner"
        tabindex="-1"
        data-testid="contact-inquiry-context"
      >
        <div class="inquiry-banner-header">
          <span class="inquiry-kicker deco-kicker deco-kicker--accent">{{ copy().contact.inquiryKicker }}</span>
          <div class="inquiry-banner-actions">
            <app-section-copy-link
              sectionId="contact"
              [hashParams]="inquiryCopyHashParams()"
              [sectionLabel]="inquiryCopyLabel()"
              buttonTestId="contact-inquiry-copy-link" />
            <button
              type="button"
              class="inquiry-clear-btn deco-btn"
              (click)="clearContext.emit()"
              data-testid="contact-clear-context"
            >
              {{ copy().contact.clearContext }}
            </button>
          </div>
        </div>
        <h3 class="inquiry-topic" data-testid="contact-inquiry-topic">
          {{ ctx.projectName }}
          @if (ctx.adrCode && ctx.adrTitle) {
            <span class="inquiry-adr-ref">· {{ ctx.adrCode }}: {{ ctx.adrTitle }}</span>
          }
        </h3>
        <p class="draft-subject" data-testid="contact-draft-subject">
          <strong>{{ copy().contact.draftSubjectLabel }}</strong>
          {{ correspondenceDraft().subject }}
        </p>
        <p class="inquiry-brief-preview" data-testid="contact-inquiry-brief">
          {{ ctx.briefText }}
        </p>
        <div class="inquiry-actions">
          @if (mailtoHref(); as mailto) {
            <a
              [href]="mailto"
              class="btn-deco btn-gold inquiry-direct-btn"
              [attr.aria-label]="copy().contact.sendEmailAriaPrefix + contactEmail()"
              data-testid="contact-inquiry-direct-action"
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
              data-testid="contact-inquiry-direct-action"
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
          <button
            type="button"
            class="btn-deco inquiry-copy-btn"
            (click)="copyInquiryBrief.emit()"
            data-testid="contact-copy-brief"
          >
            <span>{{ inquiryBriefCopied() ? copy().contact.architectureBriefCopied : copy().contact.copyArchitectureBrief }}</span>
          </button>
        </div>
      </div>
    } @else {
      <div
        class="contact-inquiry-banner contact-draft-box"
        data-testid="contact-correspondence-draft"
      >
        <div class="inquiry-banner-header">
          <span class="inquiry-kicker deco-kicker deco-kicker--accent">{{ copy().contact.draftKicker }}</span>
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
        </div>
        <p class="draft-subject" data-testid="contact-draft-subject">
          <strong>{{ copy().contact.draftSubjectLabel }}</strong>
          {{ correspondenceDraft().subject }}
        </p>
        <p class="draft-body" data-testid="contact-draft-body">
          {{ correspondenceDraft().body }}
        </p>
        <div class="inquiry-actions">
          @if (mailtoHref(); as mailto) {
            <a
              [href]="mailto"
              class="btn-deco btn-gold inquiry-direct-btn"
              [attr.aria-label]="copy().contact.sendEmailAriaPrefix + contactEmail()"
              data-testid="contact-draft-primary-action"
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
              data-testid="contact-draft-primary-action"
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
          <button
            type="button"
            class="btn-deco inquiry-copy-btn"
            (click)="copyActiveDraft.emit()"
            data-testid="contact-copy-draft"
          >
            <span>{{ draftCopied() ? copy().contact.draftCopied : copy().contact.copyDraft }}</span>
          </button>
        </div>
      </div>
    }
  `,
  styles: [
    `
      :host { display: block; }

      .contact-inquiry-banner {
        margin-block-end: 0.85rem;
        padding: 0.75rem 0.95rem;
        border: 1px solid var(--color-gold);
        background: var(--surface-elevated);
      }

      .inquiry-banner-header {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
        padding-bottom: 0.35rem;
        margin-bottom: 0.45rem;
        border-bottom: 1px solid color-mix(in srgb, var(--color-gold), transparent 55%);
      }

      .inquiry-kicker { font-size: 0.64rem; font-weight: 700; letter-spacing: 0.16em; }
      .inquiry-banner-actions { display: inline-flex; align-items: center; flex-wrap: wrap; gap: 0.5rem; }
      .inquiry-clear-btn { min-height: 45px; border-color: var(--border-control); padding: 0.35rem 0.75rem; font-size: 0.62rem; }
      .inquiry-topic { margin: 0 0 0.35rem; font: 700 0.82rem / 1.35 var(--font-display); letter-spacing: 0.11em; text-transform: uppercase; color: var(--ink-primary); }
      .inquiry-adr-ref { font-weight: 600; color: var(--ink-accent); }
      .draft-subject { margin: 0 0 0.35rem; font-size: 0.88rem; line-height: 1.4; color: var(--ink-primary); }
      .draft-body { margin: 0 0 0.75rem; font-size: 0.86rem; line-height: 1.5; color: var(--ink-secondary); }

      .inquiry-brief-preview {
        margin: 0 0 0.7rem;
        font-size: 0.86rem;
        line-height: 1.42;
        color: var(--ink-secondary);
        display: -webkit-box;
        -webkit-line-clamp: 2;
        line-clamp: 2;
        -webkit-box-orient: vertical;
        overflow: hidden;
      }

      .inquiry-actions { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 0.6rem; }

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

      @container section-container (max-width: 720px) {
        .inquiry-actions { grid-template-columns: 1fr; }
      }
    `,
  ],
})
export class ContactInquiryBannerComponent {
  readonly copy = inject(LocaleService).copy;

  readonly inquiryContext = input<ContactInquiryContextView | null>(null);
  readonly inquiryCopyHashParams = input<HashParamInput | null>(null);
  readonly inquiryCopyLabel = input<string>('');
  readonly correspondenceDraft = input.required<ContactDraftView>();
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
}
