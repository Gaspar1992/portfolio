import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-cinema-stage-environment',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: ':host { display: contents; }',
  template: `
    <div class="film-grain" aria-hidden="true"></div>
    <div class="cinema-stage-environment" aria-hidden="true">
      <div class="cinema-theater-room">
        <div class="theater-backwall"></div>

        <!-- Arquitectura de pared lateral derecha en fuga -->
        <div class="theater-wall-right">
          <div class="wall-pilasters"></div>
          <div class="wall-boiserie"></div>
          <div class="theater-sconce theater-sconce-far">
            <div class="sconce-fixture"></div>
            <div class="sconce-glow"></div>
          </div>
          <div class="theater-sconce">
            <div class="sconce-fixture"></div>
            <div class="sconce-glow"></div>
          </div>
        </div>

        <!-- Telón de terciopelo carmesí y bambalina Art Deco -->
        <div class="theater-curtain theater-curtain-left"></div>
        <div class="theater-curtain theater-curtain-right"></div>
        <div class="theater-valance"></div>

        <!-- Cabina de proyección en la parte superior posterior -->
        <div class="theater-projector-booth">
          <div class="booth-port"></div>
          <div class="booth-lens-glow"></div>
        </div>

        <!-- Moldura superior Art Deco -->
        <div class="theater-crown-moulding"></div>

        <!-- Base del proscenio bajo la pantalla -->
        <div class="theater-stage-apron">
          <div class="apron-screen-reflection"></div>
        </div>

        <!-- Silueta de butacas de terciopelo en primer plano -->
        <div class="theater-seats"></div>

        <!-- Matices de profundidad y halo ambiental -->
        <div class="theater-screen-ambient-glow"></div>
        <div class="theater-ambient-depth"></div>
      </div>
    </div>
  `,
})
export class CinemaStageEnvironmentComponent {}
