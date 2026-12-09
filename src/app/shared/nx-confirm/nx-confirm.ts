import { Component, ElementRef, input, output } from '@angular/core';

let counter = 0;

/**
 * One plain-spoken confirmation for a destructive press. It says what will happen and what can be undone,
 * because "Are you sure?" tells nobody anything, and it starts on the safe button so a stray Enter cancels.
 */
@Component({
  selector: 'nx-confirm',
  template: `
    <div class="backdrop" (click)="cancelled.emit()"></div>
    <div class="dialog" role="dialog" aria-modal="true" [attr.aria-labelledby]="titleId" [attr.aria-describedby]="bodyId"
      (keydown.escape)="cancelled.emit()">
      <h2 class="dialog__title" [id]="titleId">{{ title() }}</h2>
      <p class="dialog__body" [id]="bodyId">{{ body() }}</p>
      <div class="dialog__actions">
        <button #cancel type="button" class="dialog__cancel" (click)="cancelled.emit()">{{ cancelLabel() }}</button>
        <button type="button" class="dialog__danger" [attr.aria-busy]="busy()" [disabled]="busy()" (click)="confirmed.emit()">
          {{ busy() ? workingLabel() : confirmLabel() }}
        </button>
      </div>
    </div>
  `,
  styleUrl: './nx-confirm.scss'
})
export class NxConfirm {
  readonly title = input('');
  readonly body = input('');
  readonly confirmLabel = input('Delete');
  readonly workingLabel = input('Deleting');
  readonly cancelLabel = input('Cancel');
  readonly busy = input(false);
  readonly confirmed = output<void>();
  readonly cancelled = output<void>();

  readonly titleId = `confirm-title-${++counter}`;
  readonly bodyId = `confirm-body-${++counter}`;

  constructor(host: ElementRef<HTMLElement>) {
    // The safe choice takes focus, so Escape or Enter never deletes anything by accident.
    setTimeout(() => host.nativeElement.querySelector<HTMLElement>('.dialog__cancel')?.focus(), 0);
  }
}
