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
      [attr.aria-disabled]="disabled()"
      [disabled]="disabled()"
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
  readonly busy = input(false);
  readonly disabled = input(false);
  readonly block = input(false);
  readonly pressed = output<MouseEvent>();

  readonly classes = computed(() => ['btn', `btn--${this.variant()}`, `btn--${this.size()}`, this.block() ? 'btn--block' : ''].join(' '));
}
