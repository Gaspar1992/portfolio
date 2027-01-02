import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  Injector,
  inject,
  signal,
} from '@angular/core';
import { KeyboardNavigationService, LocaleService, ProfileService, UpperCasePipe } from '@core';
import { PlaybillTriggerButtonComponent } from '@shared/ui/playbill-trigger-button/playbill-trigger-button.component';
import { ProductionCreditsComponent } from '@shared/ui/production-credits/production-credits.component';

const EMPTY_PREFETCH_SET: ReadonlySet<string> = new Set();

@Component({
  selector: 'app-cinema-the-end',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [PlaybillTriggerButtonComponent, ProductionCreditsComponent, UpperCasePipe],
  styles: `
    :host {
      display: contents;
    }
    .the-end-production-credits-placeholder {
      min-height: 48px;
      width: 100%;
    }
  `,
  template: `
    <section
      class="cinema-slide cinema-the-end-slide"
      id="the-end"
      [attr.aria-label]="copy().app.endSlideAriaLabel"
    >
      <div class="the-end-frame">
        <span class="the-end-badge" aria-hidden="true">{{ copy().app.endBadge }}</span>
        <h2 class="the-end-title">{{ copy().app.endTitle }}</h2>
        <div class="divider-deco mb-4" aria-hidden="true">
          <div class="divider-icon">
            <span>✦</span>
          </div>
        </div>
        <p class="the-end-author">{{ shell()?.fullName | uppercase }}</p>
        @if (shell()?.headline; as headline) {
          <p class="the-end-headline">{{ headline }}</p>
        }
        <p class="the-end-credits">{{ copy().app.endCredits }}</p>
        <div class="the-end-actions" data-testid="the-end-actions">
          <app-playbill-trigger-button
            tab="cv"
            buttonClass="btn-deco btn-gold the-end-cta"
            testId="the-end-cv-link"
          >
            <span>{{ copy().nav.downloadCv }}</span>
          </app-playbill-trigger-button>
          @if (shell()?.linkedInUrl; as linkedInUrl) {
            <a
              href="{{ linkedInUrl }}"
              target="_blank"
              rel="noopener noreferrer"
              class="btn-deco the-end-cta"
              data-testid="the-end-linkedin-link"
            >
              <span
                ><span [attr.lang]="localeService.isSpanish() ? 'en' : null">LinkedIn</span
                ><span class="sr-only">{{ copy().contact.profileSr }}</span></span
              >
            </a>
          }
          <button
            type="button"
            class="btn-deco the-end-cta"
            (click)="copyRecruiterBrief()"
            data-testid="the-end-copy-brief"
          >
            <span>{{
              briefCopied()
                ? copy().contact.recruiterBriefCopied
                : copy().contact.copyRecruiterBrief
            }}</span>
          </button>
          <button class="btn-rewind" type="button" (click)="rewindToStart()">
            <span aria-hidden="true">↺</span>
            <span
              >{{ copy().app.rewindReel
              }}<span class="sr-only">{{ copy().app.rewindReelSr }}</span></span
            >
          </button>
        </div>
        @defer (on viewport; prefetch when shouldPrefetchTheEnd()) {
          <app-production-credits class="the-end-production-credits"></app-production-credits>
        } @placeholder {
          <div
            class="the-end-production-credits the-end-production-credits-placeholder"
            aria-hidden="true"
          ></div>
        }
        <span
          class="sr-only"
          role="status"
          aria-live="polite"
          aria-atomic="true"
          data-testid="the-end-brief-status"
          >{{ briefStatusMessage() }}</span
        >
      </div>
    </section>
  `,
})
export class CinemaTheEndComponent {
  protected readonly profileService = inject(ProfileService);
  protected readonly shell = this.profileService.shell;
  protected readonly localeService = inject(LocaleService);
  protected readonly copy = this.localeService.copy;
  private readonly keyboardNav = inject(KeyboardNavigationService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  private briefResetTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private briefAnnounceTimeoutId: ReturnType<typeof setTimeout> | null = null;
  private isDestroyed = false;

  protected readonly briefCopied = signal(false);
  protected readonly briefStatusMessage = signal('');
  protected readonly shouldPrefetchTheEnd = computed(() =>
    (this.keyboardNav.prefetchedSections?.() ?? EMPTY_PREFETCH_SET).has('the-end')
  );

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.isDestroyed = true;
      this.clearBriefTimers();
    });
  }

  rewindToStart(): void {
    this.keyboardNav.navigateToSection(0);
  }

  async copyRecruiterBrief(): Promise<void> {
    let copied = false;
    try {
      const { RecruiterBriefService } = await import('@core/services/recruiter-brief.service');
      if (this.isDestroyed) return;
      copied = await this.injector.get(RecruiterBriefService).copyBrief(this.shell());
    } catch {
      copied = false;
    }
    if (this.isDestroyed) return;

    this.briefCopied.set(copied);
    this.announceBriefStatus(
      copied
        ? this.copy().contact.recruiterBriefCopiedStatus
        : this.copy().contact.recruiterBriefCopyErrorStatus
    );
  }

  private announceBriefStatus(message: string): void {
    this.clearBriefTimers();

    if (this.briefStatusMessage() === message) {
      this.briefStatusMessage.set('');
      this.briefAnnounceTimeoutId = setTimeout(() => {
        this.briefAnnounceTimeoutId = null;
        this.briefStatusMessage.set(message);
      }, 0);
    } else {
      this.briefStatusMessage.set(message);
    }

    this.briefResetTimeoutId = setTimeout(() => {
      this.briefResetTimeoutId = null;
      this.briefCopied.set(false);
      this.briefStatusMessage.set('');
    }, 2000);
  }

  private clearBriefTimers(): void {
    if (this.briefAnnounceTimeoutId !== null) {
      clearTimeout(this.briefAnnounceTimeoutId);
      this.briefAnnounceTimeoutId = null;
    }
    if (this.briefResetTimeoutId !== null) {
      clearTimeout(this.briefResetTimeoutId);
      this.briefResetTimeoutId = null;
    }
  }
}
