import { ChangeDetectionStrategy, Component, inject, input, output } from '@angular/core';
import { LocaleService } from '@core';

@Component({
  selector: 'app-hero-scroll-indicator',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button
      type="button"
      class="scroll-indicator"
      [class.is-paused]="paused()"
      (click)="scrollRequested.emit()"
      data-testid="hero-scroll-button"
    >
      <span class="camera-focus" aria-hidden="true">
        <span class="focus-bracket deco-corner-bracket deco-corner-bracket--tl"></span>
        <span class="focus-bracket deco-corner-bracket deco-corner-bracket--tr"></span>
        <span class="focus-bracket deco-corner-bracket deco-corner-bracket--bl"></span>
        <span class="focus-bracket deco-corner-bracket deco-corner-bracket--br"></span>
        <span class="recording-symbol">▶</span>
      </span>
      <span class="scroll-label deco-kicker deco-kicker--bronze">{{ copy().hero.scroll }}</span>
      <span class="sr-only">{{ copy().hero.scrollToAboutSr }}</span>
    </button>
  `,
  styles: [
    `
      .scroll-indicator {
        display: flex;
        flex-direction: column;
        align-items: center;
        border: 0;
        background: 0;
        color: inherit;
        cursor: pointer;
        margin-top: clamp(1rem, 3vh, 2.5rem);
        padding: 0.5rem 1rem;
        gap: 0.5rem;
        &:is(:hover, :focus-visible) .focus-bracket {
          opacity: 1;
        }
      }

      .scroll-label {
        font-size: 0.7rem;
        letter-spacing: 0.3em;
        font-weight: 400;
      }

      .camera-focus {
        --cb-offset: 0;
        --cb-bw: 1.5px;
        position: relative;
        width: 40px;
        height: 40px;
        display: grid;
        place-items: center;
        margin-bottom: 0.5rem;
      }

      .focus-bracket {
        opacity: 0.6;
      }

      .recording-symbol {
        color: var(--color-gold);
        font-size: 1.2rem;
        padding-left: 2px;
      }

      @media (prefers-reduced-motion: no-preference) {
        .recording-symbol {
          animation: recBlink 1.5s ease-in-out infinite;
          animation-play-state: var(--ambient-play-state, running);
        }
      }

      .is-paused .recording-symbol {
        animation-play-state: paused;
      }

      @keyframes recBlink {
        0%,
        100% {
          opacity: 0.2;
          transform: scale(0.9);
        }
        50% {
          opacity: 1;
          transform: scale(1.1);
        }
      }
    `,
  ],
})
export class HeroScrollIndicatorComponent {
  readonly copy = inject(LocaleService).copy;
  readonly paused = input(false);
  readonly scrollRequested = output<void>();
}
