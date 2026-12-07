import { Component, input } from '@angular/core';

@Component({
  selector: 'nx-eyebrow',
  template: `<p class="eyebrow" [class.eyebrow--light]="onLight()">{{ text() }}</p>`,
  styleUrl: './nx-eyebrow.scss'
})
export class NxEyebrow {
  readonly text = input('');
  readonly onLight = input(false);
}
