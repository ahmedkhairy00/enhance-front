import { AfterViewInit, Directive, ElementRef, Input, OnDestroy, inject } from '@angular/core';

/**
 * One responsive treatment for every console table, so a phone shows a card per row instead of a sideways scroll.
 *
 * The table stays a table: the header row is kept in the document for a screen reader, and each cell carries a real
 * label element, not a painted one, so the column a value belongs to is read out rather than only shown. Below 600px
 * the row becomes a card and each cell sits on its own line with its column label beside the value; above 600px
 * nothing changes at all.
 *
 * Usage: `<table class="table" nxTableCards>` and, when the first cell is not the row's title,
 * `[titleColumn]="2"`. Nothing else is needed per table: the labels come from the table's own header row, so a table
 * that gains or loses a column needs no second edit here.
 */
@Directive({ selector: '[nxTableCards]' })
export class NxTableCards implements AfterViewInit, OnDestroy {
  private readonly host = inject(ElementRef<HTMLTableElement>);
  /** Which cell reads as the card's title. A table whose first cell is a name leaves this alone. */
  @Input() titleColumn = 0;

  private observer?: MutationObserver;

  ngAfterViewInit(): void {
    const table = this.host.nativeElement as HTMLTableElement;
    table.classList.add('table--cards');
    this.apply();
    // Rows arrive from signals long after the view is created; labels follow them instead of being written once.
    this.observer = new MutationObserver(() => this.apply());
    this.observer.observe(table, { childList: true, subtree: true });
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
  }

  private apply(): void {
    const table = this.host.nativeElement as HTMLTableElement;
    const heads = [...table.querySelectorAll('thead th')].map(th => (th.textContent ?? '').trim());
    if (!heads.length) return;
    for (const row of table.querySelectorAll('tbody tr')) {
      const cells = [...row.querySelectorAll(':scope > td')];
      cells.forEach((cell, index) => {
        const label = heads[index] ?? '';
        cell.setAttribute('data-label', label);
        cell.classList.toggle('table__cell--title', index === this.titleColumn);
        // A cell holding a control is not a value to read: it gets its own full-width row so a thumb can reach it.
        cell.classList.toggle('table__cell--control', !!cell.querySelector('select, input, textarea, button'));
        if (!cell.querySelector(':scope > .table__cell-label')) {
          const span = document.createElement('span');
          span.className = 'table__cell-label';
          span.textContent = label;
          cell.insertBefore(span, cell.firstChild);
        }
      });
    }
  }
}
