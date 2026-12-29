import { Component, computed, inject, signal } from '@angular/core';
import { LocaleService, ProfileService } from '@core';
import { SectionCopyLinkComponent } from '@layout/section-copy-link/section-copy-link.component';
import { DisclosurePanelComponent } from '@shared/ui/disclosure-panel/disclosure-panel.component';
import { SectionAsyncStateComponent } from '@shared/ui/section-async-state/section-async-state.component';

@Component({
  selector: 'app-certifications',
  imports: [DisclosurePanelComponent, SectionAsyncStateComponent, SectionCopyLinkComponent],
  template: `
    <section 
      class="section-transition certs-section" 
      id="certifications"
      aria-labelledby="certs-title"
      role="region"
      data-testid="certifications-section">
      <div class="container">
        <div class="section-heading-row">
          <h2 class="text-center" id="certs-title">{{ copy().certifications.title }}</h2>
          <app-section-copy-link
            sectionId="certifications"
            [sectionLabel]="copy().certifications.title" />
        </div>
        
        <div class="divider-deco mb-6" aria-hidden="true">
          <div class="divider-icon">
            <span aria-hidden="true">✓</span>
          </div>
        </div>
        
        @if (profile() === null && error()) {
          <app-section-async-state
            mode="error"
            [sectionTitle]="copy().certifications.title"
            [retrying]="isLoading()"
            variant="compact"
            (retry)="retryLoad()"
          />
        } @else if (profile() === null && isLoading()) {
          <app-section-async-state
            mode="loading"
            [sectionTitle]="copy().certifications.title"
            variant="compact"
          />
        } @else if (profile() !== null) {
          @if (localeSwitchError()) {
            <app-section-async-state
              mode="locale-error"
              [sectionTitle]="copy().certifications.title"
              [retrying]="isLoading()"
              (retry)="retryLoad()"
            />
          }
          @if ((profile()?.certifications?.length ?? 0) === 0) {
            <p class="text-center" role="status" data-testid="certifications-empty">{{ copy().certifications.emptyMessage }}</p>
          } @else {
          <ul class="certs-list" role="list" [attr.aria-label]="copy().certifications.listAriaLabel" data-testid="certifications-list">
            @for (cert of featuredCertifications(); track cert.id) {
              <li class="cert-list-item">
                <article class="cert-item card-deco" [attr.aria-labelledby]="'cert-' + cert.id" data-testid="certification-card">
                  <div class="cert-medallion" aria-hidden="true">
                    <div class="star-shape"></div>
                    <span class="medallion-text">{{ getBadge(cert.issuingOrganization) }}</span>
                  </div>
                  <div class="cert-info">
                    <h3 [id]="'cert-' + cert.id" data-testid="certification-name">{{ cert.name }}</h3>
                    <div class="cert-meta">
                      <span class="cert-org" data-testid="certification-org">{{ cert.issuingOrganization }}</span>
                      <span class="cert-dates">
                        <time [attr.datetime]="cert.issueDate">{{ formatDate(cert.issueDate) }}</time>
                        @if (cert.expirationDate) {
                          — <time [attr.datetime]="cert.expirationDate">{{ formatDate(cert.expirationDate) }}</time>
                        }
                      </span>
                    </div>
                    @if (cert.credentialUrl) {
                      <a [href]="cert.credentialUrl" 
                         target="_blank" 
                         rel="noopener noreferrer"
                         class="cert-link"
                         [attr.aria-label]="copy().certifications.viewCredentialAriaPrefix + cert.name"
                         data-testid="certification-link">
                        {{ copy().certifications.viewCredential }}
                      </a>
                    }
                  </div>
                </article>
              </li>
            }
          </ul>

          @if (archivedCertifications().length > 0) {
            <app-disclosure-panel
              class="certs-archive"
              [label]="copy().certifications.archivePrefix + ' · ' + archivedCertifications().length + ' ' + copy().certifications.additionalCredentialsPlural"
              toggleId="certifications-archive-toggle"
              panelId="certifications-archive-panel"
              containerTestId="certifications-archive"
              toggleTestId="certifications-archive-toggle"
              panelTestId="certifications-archive-panel"
              [(expanded)]="isArchiveOpen">
              <ul class="certs-list certs-list-archive" role="list" [attr.aria-label]="copy().certifications.archivedListAriaLabel">
                @for (cert of archivedCertifications(); track cert.id) {
                  <li class="cert-list-item">
                    <article class="cert-item card-deco" [attr.aria-labelledby]="'cert-' + cert.id" data-testid="certification-card">
                      <div class="cert-medallion" aria-hidden="true">
                        <div class="star-shape"></div>
                        <span class="medallion-text">{{ getBadge(cert.issuingOrganization) }}</span>
                      </div>
                      <div class="cert-info">
                        <h3 [id]="'cert-' + cert.id" data-testid="certification-name">{{ cert.name }}</h3>
                        <div class="cert-meta">
                          <span class="cert-org" data-testid="certification-org">{{ cert.issuingOrganization }}</span>
                          <span class="cert-dates">
                            <time [attr.datetime]="cert.issueDate">{{ formatDate(cert.issueDate) }}</time>
                            @if (cert.expirationDate) {
                              — <time [attr.datetime]="cert.expirationDate">{{ formatDate(cert.expirationDate) }}</time>
                            }
                          </span>
                        </div>
                        @if (cert.credentialUrl) {
                          <a [href]="cert.credentialUrl"
                             target="_blank"
                             rel="noopener noreferrer"
                             class="cert-link"
                             [attr.aria-label]="copy().certifications.viewCredentialAriaPrefix + cert.name"
                             data-testid="certification-link">
                            {{ copy().certifications.viewCredential }}
                          </a>
                        }
                      </div>
                    </article>
                  </li>
                }
              </ul>
            </app-disclosure-panel>
          }
          }
        }

        @if (honors().length > 0) {
          <div class="honors-subsection" data-testid="honors-subsection">
            <h3 class="honors-heading text-center" id="honors-title">{{ copy().certifications.honorsHeading }}</h3>
            <div class="certs-list" role="list" aria-labelledby="honors-title" data-testid="honors-list">
              @for (honor of honors(); track honor.title + '-' + $index) {
                <article
                  class="cert-item card-deco"
                  role="listitem"
                  [attr.aria-labelledby]="'honor-' + $index"
                  data-testid="honor-card">
                  <div class="cert-medallion" aria-hidden="true">
                    <div class="star-shape"></div>
                    <span class="medallion-text">★</span>
                  </div>
                  <div class="cert-info">
                    <h4 [id]="'honor-' + $index" [title]="honor.title" data-testid="honor-title">{{ honor.title }}</h4>
                    @if (honor.description && honor.description.trim()) {
                      <p class="honor-description" data-testid="honor-description">{{ honor.description }}</p>
                    }
                  </div>
                </article>
              }
            </div>
          </div>
        }
      </div>
    </section>
  `,
  styles: [
    `
    .certs-list {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1.25rem;
      max-width: 960px;
      margin: 0 auto;
      padding: 0;
      list-style: none;
    }

    .cert-list-item {
      display: flex;
    }

    .cert-list-item > .cert-item {
      width: 100%;
    }

    .cert-item {
      display: flex;
      align-items: flex-start;
      gap: 1rem;
      padding: 1.15rem 1.25rem;
      height: 100%;
    }

    .cert-medallion {
      width: 54px;
      height: 54px;
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      filter: drop-shadow(0 2px 8px rgba(0,0,0,0.2));
      transition: transform 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275);
    }

    .cert-item:hover .cert-medallion {
      transform: scale(1.1) rotate(5deg);
    }

    .star-shape {
      position: absolute;
      width: 100%;
      height: 100%;
      background: var(--color-gold);
      clip-path: polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%);
    }

    .star-shape::after {
      content: '';
      position: absolute;
      inset: 6px;
      background: var(--color-black);
      clip-path: polygon(50% 0%, 61% 35%, 98% 35%, 68% 57%, 79% 91%, 50% 70%, 21% 91%, 32% 57%, 2% 35%, 39% 35%);
    }

    .medallion-text {
      position: relative;
      z-index: 1;
      color: var(--color-gold-light);
      font-family: var(--font-display);
      font-size: 0.65rem;
      font-weight: 700;
      letter-spacing: 0.05em;
      text-shadow: 0 0 10px rgba(180, 140, 60, 0.4);
    }

    .cert-info {
      min-width: 0;
      flex: 1;
    }

    .cert-info h3,
    .cert-info h4 {
      margin-bottom: 0.25rem;
      font-size: 1rem;
      line-height: 1.4;
      overflow-wrap: break-word;
    }

    .cert-meta {
      display: flex;
      flex-direction: column;
      gap: 0.25rem;
      margin-top: 0.5rem;
    }

    .cert-org {
      font-size: 0.9rem;
      color: var(--color-bronze);
      font-weight: 500;
    }

    .cert-dates {
      font-size: 0.85rem;
      color: var(--color-gold-text);
    }

    .cert-link {
      display: inline-block;
      margin-block-start: 0.4rem;
      font-family: var(--font-display);
      font-size: 0.75rem;
      letter-spacing: 0.1em;
      text-transform: uppercase;
      color: var(--color-gold-text);
    }

    @media (max-width: 1024px), (pointer: coarse) {
      .cert-link {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: var(--touch-target-min, 44px);
        min-height: var(--touch-target-min, 44px);
        margin-block-start: 0.75rem;
        padding: 0.6rem 1.25rem;
        border: 1px solid var(--accent-gold);
        font-weight: 600;
        letter-spacing: 0.14em;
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
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .cert-link {
        transition: none;
      }
    }

    .certs-archive {
      max-width: 960px;
      margin: 1.5rem auto 0;
    }

    .honors-subsection {
      max-width: 960px;
      margin: 2.25rem auto 0;
    }

    .honors-heading {
      margin-block-end: 1.25rem;
      font-family: var(--font-display);
      font-size: 1.1rem;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: var(--color-gold-text);
    }

    .honor-description {
      margin-top: 0.4rem;
      margin-bottom: 0;
      font-size: 0.9rem;
      line-height: 1.5;
      color: var(--color-bronze);
    }

    @container section-container (max-width: 720px) {
      .certs-list {
        grid-template-columns: 1fr;
      }
      .cert-item {
        flex-direction: column;
        align-items: center;
        text-align: center;
      }
    }
  `,
  ],
})
export class CertificationsComponent {
  private readonly localeService = inject(LocaleService);
  private readonly profileService = inject(ProfileService);

  profile = this.profileService.profile;
  readonly copy = this.localeService.copy;
  readonly isLoading = computed(() => this.profileService.isLoading?.() ?? false);
  readonly error = computed(() => this.profileService.error?.() ?? null);
  readonly localeSwitchError = computed(() => this.profileService.localeSwitchError?.() ?? null);

  constructor() {
    if (this.profileService.requestFullProfile) {
      this.profileService.requestFullProfile();
    } else {
      void this.profileService.ensureFullProfileLoaded?.().catch(() => undefined);
    }
  }

  retryLoad(): void {
    void this.profileService.retryLoad?.();
  }

  readonly featuredCertifications = computed(() => {
    const certs = this.profile()?.certifications ?? [];
    const featured = certs.filter((cert) => cert.featured === true);
    return featured.length > 0 ? featured : certs.slice(0, 4);
  });

  readonly archivedCertifications = computed(() => {
    const certs = this.profile()?.certifications ?? [];
    const hasFeatured = certs.some((cert) => cert.featured === true);
    return hasFeatured ? certs.filter((cert) => cert.featured !== true) : certs.slice(4);
  });
  readonly isArchiveOpen = signal(false);

  readonly honors = computed(() => this.profile()?.honors ?? []);

  getBadge(organization: string): string {
    if (organization.includes('Amazon') || organization.includes('AWS')) return 'AWS';
    if (organization.includes('Google') || organization.includes('GCP')) return 'GCP';
    return organization.substring(0, 3).toUpperCase();
  }

  formatDate(dateString: string | null): string {
    if (!dateString?.trim()) return '';
    const parsed = new Date(dateString);
    return Number.isNaN(parsed.getTime()) ? '' : parsed.getUTCFullYear().toString();
  }
}
