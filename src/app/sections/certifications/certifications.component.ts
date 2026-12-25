import { Component, computed, inject, signal } from '@angular/core';
import { ProfileService } from '@core';
import { SectionCopyLinkComponent } from '@layout';

@Component({
  selector: 'app-certifications',
  imports: [SectionCopyLinkComponent],
  template: `
    <section 
      class="section-transition certs-section" 
      id="certifications"
      aria-labelledby="certs-title"
      role="region"
      data-testid="certifications-section">
      <div class="container">
        <div class="section-heading-row">
          <h2 class="text-center" id="certs-title">Credentials</h2>
          <app-section-copy-link
            sectionId="certifications"
            sectionLabel="Credentials" />
        </div>
        
        <div class="divider-deco mb-6" aria-hidden="true">
          <div class="divider-icon">
            <span aria-hidden="true">✓</span>
          </div>
        </div>
        
        @if ((profile()?.certifications?.length ?? 0) === 0) {
          <p class="text-center" role="status" data-testid="certifications-empty">No certifications available.</p>
        } @else {
          <ul class="certs-list" role="list" aria-label="Certifications obtained" data-testid="certifications-list">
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
                         [attr.aria-label]="'View credential for ' + cert.name"
                         data-testid="certification-link">
                        View Credential
                      </a>
                    }
                  </div>
                </article>
              </li>
            }
          </ul>

          @if (archivedCertifications().length > 0) {
            <details
              class="certs-archive"
              data-testid="certifications-archive"
              (toggle)="onArchiveToggle($event)">
              <summary class="certs-archive-toggle">
                Archive · {{ archivedCertifications().length }} Additional Credentials
              </summary>
              @if (isArchiveOpen()) {
                <ul class="certs-list certs-list-archive" role="list" aria-label="Archived certifications">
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
                             [attr.aria-label]="'View credential for ' + cert.name"
                             data-testid="certification-link">
                            View Credential
                          </a>
                        }
                      </div>
                    </article>
                    </li>
                  }
                </ul>
              }
            </details>
          }
        }

        @if (honors().length > 0) {
          <div class="honors-subsection" data-testid="honors-subsection">
            <h3 class="honors-heading text-center" id="honors-title">Honors &amp; Awards</h3>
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

    .certs-archive {
      max-width: 960px;
      margin: 1.5rem auto 0;
    }

    .certs-archive-toggle {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.5rem;
      padding: 0.75rem 1.25rem;
      border: 1px solid var(--color-gold);
      background: var(--color-cream-light);
      font-family: var(--font-display);
      font-size: 0.78rem;
      letter-spacing: 0.16em;
      text-transform: uppercase;
      color: var(--color-gold-text);
      cursor: pointer;
      list-style: none;
      transition: background-color 0.25s ease, color 0.25s ease;

      &::-webkit-details-marker {
        display: none;
      }

      &::before {
        content: '▸';
        transition: transform 0.2s ease;
      }

      &:hover {
        background: var(--accent-gold-fill);
        color: var(--ink-on-accent);
      }
    }

    .certs-archive[open] .certs-archive-toggle::before {
      transform: rotate(90deg);
    }

    .certs-list-archive {
      margin-block-start: 1.25rem;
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
  profile = inject(ProfileService).profile;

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

  onArchiveToggle(event: Event): void {
    const details = event.target as HTMLDetailsElement | null;
    this.isArchiveOpen.set(Boolean(details?.open));
  }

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
