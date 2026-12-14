import { AfterViewInit, Component, ElementRef, OnDestroy, inject, input } from '@angular/core';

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
 *
 * On a phone the instrument panel is unusable sideways, so below 600px the same table becomes one card per row, with
 * each value carrying its column's own label beside it. The label is written from the column definition this table
 * already renders its header from, so a column has one name rather than a second vocabulary invented for small
 * screens; and it is written as real text in the cell, not painted with a pseudo-element, so a screen reader reads
 * the value with the column it belongs to. The header row stays in the document, hidden from sight but not from a
 * reader.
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
  `,
  styleUrl: './nx-data-table.scss'
})
export class NxDataTable implements AfterViewInit, OnDestroy {
  readonly columns = input<DataColumn[]>([]);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private observer?: MutationObserver;

  ngAfterViewInit(): void {
    const table = this.host.nativeElement.querySelector('table');
    if (!table) return;
    this.label();
    // Rows arrive from signals long after the view is created, so the labels follow them rather than being written
    // once: a row added later is a card like the others.
    this.observer = new MutationObserver(() => this.label());
    this.observer.observe(table, { childList: true, subtree: true });
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
  }

  /** Puts each cell's column name into the cell itself, once, for the card layout to read. */
  private label(): void {
    const labels = this.columns().map(column => column.label);
    if (!labels.length) return;
    for (const row of this.host.nativeElement.querySelectorAll('tbody tr')) {
      const cells = row.querySelectorAll('td');
      cells.forEach((cell, index) => {
        const name = labels[index];
        if (name && cell.getAttribute('data-label') !== name) cell.setAttribute('data-label', name);
      });
    }
  }
}
