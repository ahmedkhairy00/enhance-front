import { Component, input } from '@angular/core';

/** How a state reads at a glance: on, off, needs attention, or simply a fact. */
export type StatusState = 'on' | 'off' | 'warn' | 'plain';

/**
 * A state as a dot and a word, not a boxed badge.
 *
 * A badge is the public site's way of labelling a property; in a table of forty workspaces the boxes turn into
 * confetti and the eye stops seeing them. The dot carries the colour, the word carries the meaning.
 */
@Component({
  selector: 'nx-status-dot',
  template: `
    <span class="op-dot" [attr.data-state]="state()">
      <span class="op-dot__mark" aria-hidden="true"></span>
      <span class="op-dot__text"><ng-content /></span>
    </span>
  `
})
export class NxStatusDot {
  readonly state = input<StatusState>('plain');
}
