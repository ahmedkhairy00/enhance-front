import { Component, computed, input, output } from '@angular/core';

type Variant = 'primary' | 'outline' | 'ghost' | 'light';
type Size = 'md' | 'lg';

@Component({
  selector: 'nx-button',
  template: `
    <button
      [type]="type()"
      [class]="classes()"
      [attr.aria-busy]="busy()"
      [attr.aria-disabled]="disabled() || busy()"
      [attr.aria-label]="ariaLabel()"
      [disabled]="disabled() || busy()"
      (click)="pressed.emit($event)">
      <span class="label"><ng-content></ng-content></span>
      @if (busy()) { <span class="spinner" aria-hidden="true"></span> }
    </button>
  `,
  styleUrl: './nx-button.scss'
})
export class NxButton {
  readonly variant = input<Variant>('primary');
  readonly size = input<Size>('md');
  readonly type = input<'button' | 'submit'>('button');
  /**
   * Working, not just spinning. A busy button is disabled too: it used to show a spinner and stay pressable, so a
   * second press sent the same thing twice - two enquiries from one visitor, and the same shape on every other form
   * that posts and then waits. The spinner says what is happening; disabled says stop pressing.
   */
  readonly busy = input(false);
  readonly disabled = input(false);
  readonly block = input(false);
  /** Gives a repeated button its own name, so "Restore" is not five identical buttons to a screen reader. */
  readonly ariaLabel = input<string | null>(null);
  readonly pressed = output<MouseEvent>();

  readonly classes = computed(() => ['btn', `btn--${this.variant()}`, `btn--${this.size()}`, this.block() ? 'btn--block' : ''].join(' '));
}
