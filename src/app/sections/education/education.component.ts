import { Component, computed, inject } from '@angular/core';
import { DateRangePipe, type ProfileCertification, ProfileService } from '@core';

@Component({
  selector: 'app-education',
  imports: [DateRangePipe],
  template: `
    <section
      class="section-transition education-section"
      id="education"
      aria-labelledby="education-title"
      role="region"
      data-testid="education-section"
    >
      <div class="container">
        <h2 class="text-center" id="education-title">Academy Training</h2>

        <div class="divider-deco mb-6" aria-hidden="true">
          <div class="divider-icon">
            <span aria-hidden="true">🎓</span>
          </div>
        </div>
        @if ((profile()?.education?.length ?? 0) === 0) {
          <p class="text-center" role="status" data-testid="education-empty">
            No education information available.
          </p>
        } @else {
          <ul
            class="grid grid-2 education-list"
            role="list"
            aria-label="Academic education"
            data-testid="education-grid"
          >
            @for (edu of profile()?.education; track edu.id) {
              <li class="education-list-item">
                <article
                  class="diploma"
                  [attr.aria-labelledby]="'edu-' + edu.id"
                  data-testid="education-card"
                >
                  <!-- Sello central decorativo -->
                  <div class="diploma-seal" aria-hidden="true">
                    <span class="seal-inner">✦</span>
                  </div>

                  <div class="diploma-body">
                    <p class="diploma-presents">This certifies that</p>
                    <time
                      class="diploma-year"
                      [attr.datetime]="edu.startDate"
                      data-testid="education-year"
                    >
                      {{ edu.startDate | dateRange: edu.endDate }}
                    </time>
                    <h3
                      class="diploma-degree"
                      [id]="'edu-' + edu.id"
                      data-testid="education-degree"
                    >
                      {{ edu.degree }}
                    </h3>
                    <div class="diploma-rule" aria-hidden="true"></div>
                    <p
                      class="diploma-school"
                      role="doc-subtitle"
                      data-testid="education-school"
                    >
                      {{ edu.school }}
                    </p>
                    <p class="diploma-field">{{ edu.fieldOfStudy }}</p>
                    @if (edu.grade) {
                      <span class="diploma-grade"
                        ><span class="sr-only">Grade: </span>{{ edu.grade }}</span
                      >
                    }
                  </div>

                  <!-- Ornamentos de esquina -->
                  <span class="diploma-corner diploma-corner--tl" aria-hidden="true">◆</span>
                  <span class="diploma-corner diploma-corner--tr" aria-hidden="true">◆</span>
                  <span class="diploma-corner diploma-corner--bl" aria-hidden="true">◆</span>
                  <span class="diploma-corner diploma-corner--br" aria-hidden="true">◆</span>
                </article>
              </li>
            }
          </ul>
        }

        @if (additionalCourses().length > 0) {
          <details
            class="training-collapsible"
            data-testid="education-courses"
          >
            <summary
              class="training-summary"
              data-testid="education-courses-toggle"
            >
              <span>Additional Training &amp; Courses</span>
              <span class="training-count" aria-hidden="true"
                >· {{ additionalCourses().length }}</span
              >
            </summary>

            <ul
              class="training-list"
              aria-label="Additional training and courses"
              data-testid="education-courses-list"
            >
              @for (course of additionalCourses(); track course.id) {
                <li
                  class="training-item card-deco"
                  data-testid="education-course-item"
                >
                  <div class="training-item-body">
                    <p
                      class="training-name"
                      [title]="course.name"
                      data-testid="education-course-name"
                    >
                      {{ course.name }}
                    </p>
                    <div class="training-meta">
                      <span
                        class="training-org"
                        data-testid="education-course-org"
                        >{{ course.issuingOrganization }}</span
                      >
                      @if (course.issueDate) {
                        <span class="training-sep" aria-hidden="true">·</span>
                        <time
                          class="training-year"
                          [attr.datetime]="course.issueDate"
                          data-testid="education-course-year"
                        >
                          {{ formatYear(course.issueDate) }}
                        </time>
                      }
                      @if (course.expirationDate) {
                        <span class="training-sep" aria-hidden="true">—</span>
                        <time
                          class="training-year"
                          [attr.datetime]="course.expirationDate"
                        >
                          {{ formatYear(course.expirationDate) }}
                        </time>
                      }
                    </div>
                  </div>

                  @if (course.credentialUrl) {
                    <a
                      [href]="course.credentialUrl"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="training-link"
                      [attr.aria-label]="'View credential for ' + course.name"
                      data-testid="education-course-link"
                    >
                      View Credential
                    </a>
                  }
                </li>
              }
            </ul>
          </details>
        }
      </div>
    </section>
  `,
  styles: [
    `
    .education-list {
      list-style: none;
      margin: 0;
      padding: 0;
    }

    .education-list-item {
      display: flex;
    }

    .education-list-item > .diploma {
      width: 100%;
    }

    /* ===== DIPLOMA FRAME ===== */
    .diploma {
      position: relative;
      text-align: center;
      padding: 2.5rem 2rem;

      /* Textura pergamino via gradiente */
      background:
        repeating-linear-gradient(
          0deg,
          transparent,
          transparent 28px,
          rgba(180, 150, 80, 0.04) 28px,
          rgba(180, 150, 80, 0.04) 29px
        ),
        var(--color-white);

      /* Marco doble dorado */
      border: 2px solid var(--color-gold);
      outline: 6px solid var(--color-cream-dark);
      outline-offset: -10px;

      box-shadow:
        0 4px 24px rgba(0,0,0,0.10),
        inset 0 0 40px rgba(180,140,60,0.04);

      transition: box-shadow 0.3s ease, transform 0.3s ease;
    }

    .diploma:hover {
      box-shadow:
        0 8px 32px rgba(0,0,0,0.16),
        inset 0 0 40px rgba(180,140,60,0.06);
      transform: translateY(-3px);
    }

    /* Ornamentos de esquina */
    .diploma-corner {
      position: absolute;
      font-size: 0.55rem;
      color: var(--color-gold);
      line-height: 1;
    }
    .diploma-corner--tl { top: 6px;    left: 6px; }
    .diploma-corner--tr { top: 6px;    right: 6px; }
    .diploma-corner--bl { bottom: 6px; left: 6px; }
    .diploma-corner--br { bottom: 6px; right: 6px; }

    /* Sello central superior */
    .diploma-seal {
      width: 52px;
      height: 52px;
      margin: 0 auto 1.5rem;
      border-radius: 50%;
      background: var(--color-black);
      border: 2px solid var(--color-gold);
      display: flex;
      align-items: center;
      justify-content: center;
      box-shadow:
        0 0 0 3px var(--color-cream-dark),
        0 0 0 5px var(--color-gold-dark);
    }

    .seal-inner {
      color: var(--color-gold);
      font-size: 1.1rem;
    }

    /* Cuerpo */
    .diploma-presents {
      font-family: var(--font-heading);
      font-style: italic;
      font-size: 0.8rem;
      color: var(--color-black-soft);
      letter-spacing: 0.05em;
      margin-bottom: 0.4rem;
    }

    .diploma-year {
      display: block;
      font-family: var(--font-display);
      font-size: 0.75rem;
      letter-spacing: 0.2em;
      color: var(--color-gold-text);
      margin-bottom: 0.75rem;
    }

    .diploma-degree {
      font-family: var(--font-heading);
      font-size: 1.3rem;
      font-weight: 700;
      color: var(--color-text);
      line-height: 1.3;
      margin-bottom: 0.75rem;
    }

    /* Línea ornamental separadora */
    .diploma-rule {
      width: 60%;
      height: 1px;
      margin: 0.75rem auto;
      background: linear-gradient(
        90deg,
        transparent,
        var(--color-gold),
        transparent
      );
    }

    .diploma-school {
      font-family: var(--font-heading);
      font-style: italic;
      font-size: 1rem;
      color: var(--color-text);
      margin-bottom: 0.4rem;
    }

    .diploma-field {
      font-size: 0.88rem;
      color: var(--color-black-soft);
      margin-bottom: 1rem;
    }

    .diploma-grade {
      display: inline-block;
      font-family: var(--font-display);
      font-size: 0.7rem;
      letter-spacing: 0.15em;
      padding: 0.3rem 0.9rem;
      border: 1px solid var(--color-gold);
      color: var(--color-gold-text);
      text-transform: uppercase;
    }

    /* ===== ADDITIONAL TRAINING & COURSES ===== */
    .training-collapsible {
      margin-block-start: 2rem;
    }

    .training-summary {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 0.5rem;
      padding: 0.8rem 1.25rem;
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
        background: var(--color-gold);
        color: var(--color-white);
      }
    }

    .training-collapsible[open] .training-summary::before {
      transform: rotate(90deg);
    }

    .training-count {
      opacity: 0.85;
    }

    .training-list {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 1rem;
      margin-block-start: 1.25rem;
      list-style: none;
      padding: 0;
    }

    .training-item {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 0.5rem;
      padding: 1rem 1.25rem;
    }

    .training-item-body {
      min-width: 0;
    }

    .training-name {
      font-family: var(--font-heading);
      font-size: 0.98rem;
      font-weight: 600;
      line-height: 1.35;
      color: var(--color-text);
      margin-block-end: 0.35rem;
    }

    .training-meta {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.4rem;
      font-size: 0.84rem;
    }

    .training-org {
      color: var(--color-bronze);
      font-weight: 500;
    }

    .training-sep {
      color: var(--color-gold);
    }

    .training-year {
      font-family: var(--font-display);
      font-size: 0.76rem;
      letter-spacing: 0.1em;
      color: var(--color-gold-text);
    }

    .training-link {
      align-self: flex-start;
      font-family: var(--font-display);
      font-size: 0.72rem;
      letter-spacing: 0.12em;
      text-transform: uppercase;
      color: var(--color-gold-text);
    }

    @container section-container (max-width: 720px) {
      .training-list {
        grid-template-columns: 1fr;
      }
    }

    /* Responsive */
    @media (max-width: 768px) {
      .diploma {
        padding: 2rem 1.25rem;
      }
    }
  `,
  ],
})
export class EducationComponent {
  profile = inject(ProfileService).profile;

  readonly additionalCourses = computed(() => {
    const certs = this.profile()?.certifications ?? [];
    return [...certs].sort((a, b) => {
      const priorityDiff = this.getCoursePriority(a) - this.getCoursePriority(b);
      if (priorityDiff !== 0) {
        return priorityDiff;
      }
      return this.getTimestamp(b.issueDate) - this.getTimestamp(a.issueDate);
    });
  });

  formatYear(dateString: string | null): string {
    if (!dateString) {
      return '';
    }
    const year = new Date(dateString).getFullYear();
    return Number.isNaN(year) ? dateString : year.toString();
  }

  private getCoursePriority(cert: ProfileCertification): number {
    if (/universit|university|universidad/i.test(cert.issuingOrganization)) {
      return 0;
    }
    if (/angular/i.test(cert.name)) {
      return 1;
    }
    return 2;
  }

  private getTimestamp(dateString: string | null): number {
    if (!dateString) {
      return 0;
    }
    const time = new Date(dateString).getTime();
    return Number.isNaN(time) ? 0 : time;
  }
}
