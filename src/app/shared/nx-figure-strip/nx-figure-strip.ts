import { Component, input } from '@angular/core';

/** One figure in the strip: a label, the number, and optionally what the number is made of. */
export interface ConsoleFigure {
  label: string;
  value: string | number;
  hint?: string;
}

/**
 * The console's figures, as one strip rather than a wall of cards.
 *
 * A card per number is the workspace console's shape: eight bordered boxes that each ask to be read on their own.
 * An operator watching a platform reads them as one line, so they are one line here, separated by hairlines, in
 * tabular figures that line up down the row.
 */
@Component({
  selector: 'nx-figure-strip',
  template: `
    <dl class="op-figures">
      @for (figure of figures(); track $index) {
        <div class="op-figures__item">
          <dt class="op-figures__label">{{ figure.label }}</dt>
          <dd class="op-figures__value">{{ figure.value }}</dd>
          @if (figure.hint) { <p class="op-figures__hint">{{ figure.hint }}</p> }
        </div>
      }
    </dl>
  `
})
export class NxFigureStrip {
  readonly figures = input<ConsoleFigure[]>([]);
}
