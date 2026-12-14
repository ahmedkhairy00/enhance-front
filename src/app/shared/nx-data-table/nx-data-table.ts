import { Component, input } from '@angular/core';

/** One column of a console table. `numeric` right-aligns the cell and gives it tabular figures. */
export interface DataColumn {
  label: string;
  numeric?: boolean;
}

/**
 * The console's table: a dense, hairline-ruled grid whose header stays put while the rows move.
 *
 * The rows are projected, so a screen keeps its own markup for what is inside a cell and this owns only the frame.
 * It is deliberately not the workspace console's table: that one is a set of cards with a row per card, this one is
 * an instrument panel, and the two should not be able to be mistaken for each other.
 */
@Component({
  selector: 'nx-data-table',
  template: `
    <div class="op-table__wrap">
      <table class="op-table">
        <thead>
          <tr>
            @for (column of columns(); track $index) {
              <th scope="col" [class.num]="column.numeric">{{ column.label }}</th>
            }
          </tr>
        </thead>
        <tbody>
          <ng-content />
        </tbody>
      </table>
    </div>
  `
})
export class NxDataTable {
  readonly columns = input<DataColumn[]>([]);
}
