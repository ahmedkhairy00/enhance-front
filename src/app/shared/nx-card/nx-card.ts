import { Component, input } from '@angular/core';

@Component({
  selector: 'nx-card',
  template: `<article class="card" [class.card--light]="onLight()" [class.card--flat]="flat()"><ng-content /></article>`,
  styleUrl: './nx-card.scss'
})
export class NxCard {
  readonly onLight = input(false);
  readonly flat = input(false);
}
