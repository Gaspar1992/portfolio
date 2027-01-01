import { Component, ViewEncapsulation } from '@angular/core';

/**
 * Deferred style host for Experience film-reel, sprocket strip, and clapperboard
 * slate utilities owned exclusively by `ExperienceComponent`. Keeps these rules
 * out of the initial global stylesheet while preserving the 4 kB per-component
 * style budget and `@layer base` cascade order for Film Noir and print overrides.
 */
@Component({
  selector: 'app-experience-film-styles',
  template: '',
  encapsulation: ViewEncapsulation.None,
  host: {
    hidden: '',
    'aria-hidden': 'true',
  },
  styles: [
    `
      @layer base {
        .film-reel {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 0.5rem 1rem;
          background: var(--color-black);
          border: 2px solid var(--color-gold-dark);
          border-block-end: 1px solid var(--color-black);
          margin-block-end: -1px;
          font: 0.65rem / 1.2 var(--font-display);
          letter-spacing: 0.25em;
          color: var(--color-gold-light);
          text-transform: uppercase;
        }

        .reel-label {
          opacity: 0.7;
        }

        .film-strip {
          --perf: linear-gradient(
            to bottom,
            transparent 0 0.6rem,
            var(--film-sprocket-fill) 0.6rem 1.5rem,
            transparent 1.5rem 2.4rem
          );
          position: relative;
          list-style: none;
          margin: 0;
          padding: 2rem 3.5rem;
          background:
            var(--perf) left / 1.5rem 2.4rem repeat-y,
            var(--perf) right / 1.5rem 2.4rem repeat-y,
            var(--color-black);
          border-inline: 2px solid var(--color-gold-dark);
          border-block-end: 2px solid var(--color-gold-dark);
          box-shadow:
            inset 2.2rem 0 0 rgba(255, 255, 255, 0.03),
            inset -2.2rem 0 0 rgba(255, 255, 255, 0.03),
            var(--shadow-lg);
        }

        .frame-slate {
          display: flex;
          justify-content: space-between;
          align-items: center;
          gap: 0.45rem 0.75rem;
          padding: 0.35rem 0.8rem;
          background: linear-gradient(135deg, var(--color-black) 50%, var(--film-slate-stripe) 50%)
            0 0 / 0.6rem 0.6rem;
          border: 2px solid var(--color-gold);
          border-block-end: 0;
          font: 0.7rem / 1.2 var(--font-display);
          letter-spacing: 0.2em;
          color: var(--color-on-dark);
          text-shadow: 1px 1px 0 var(--color-black);
        }

        .slate-take,
        .slate-scene {
          background: #0d0d0dd9;
          padding: 0.1rem 0.5rem;
          border: 1px solid var(--color-gold-light);
          white-space: nowrap;
        }

        .slate-left,
        .slate-headliner-badge {
          display: inline-flex;
          align-items: center;
        }

        .slate-left {
          flex-wrap: wrap;
          gap: 0.65rem;
        }

        .slate-headliner-badge {
          padding: 0.14rem 0.55rem;
          background: var(--accent-gold-fill);
          color: var(--ink-on-accent);
          border: 1px solid var(--accent-gold-strong);
          font: 700 0.56rem / 1.25 var(--font-display);
          letter-spacing: 0.18em;
          text-transform: uppercase;
        }

        @container section-container (max-width: 720px) {
          .film-reel {
            flex-wrap: wrap;
            gap: 0.35rem 0.75rem;
            letter-spacing: 0.12em;
          }

          .film-strip {
            padding: 1.5rem 2.2rem;
            background-size:
              1rem 1.8rem,
              1rem 1.8rem,
              auto;
          }

          .reel-label {
            font-size: 0.55rem;
            white-space: nowrap;
          }

          .frame-slate {
            display: grid;
            grid-template-columns: auto minmax(0, 1fr);
            align-items: center;
            gap: 0.45rem 0.75rem;
            padding: 0.45rem 0.65rem;
            letter-spacing: 0.14em;
          }

          .slate-left {
            display: contents;
          }

          .slate-take {
            grid-column: 1;
            grid-row: 1;
            justify-self: start;
          }

          .slate-scene {
            grid-column: 2;
            grid-row: 1;
            justify-self: end;
          }

          .slate-headliner-badge {
            grid-column: 1 / -1;
            grid-row: 2;
            justify-self: start;
          }
        }
      }
    `,
  ],
})
export class ExperienceFilmStylesComponent {}
