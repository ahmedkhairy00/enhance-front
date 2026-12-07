import { Component, computed, input, model } from '@angular/core';

@Component({
  selector: 'nx-field',
  template: `
    <div class="field" [class.field--invalid]="!!error()" [class.field--disabled]="disabled()">
      @if (label()) {
        <label class="field__label" [attr.for]="id()">{{ label() }}@if (required()) { <span aria-hidden="true"> *</span> }</label>
      }
      @if (type() === 'textarea') {
        <textarea class="field__control" [id]="id()" [rows]="rows()" [placeholder]="placeholder()" [value]="value()"
          [attr.aria-invalid]="!!error()" [attr.aria-describedby]="describedBy()" [attr.aria-required]="required()"
          [disabled]="disabled()" (input)="onInput($event)"></textarea>
      } @else {
        <input class="field__control" [id]="id()" [type]="type()" [placeholder]="placeholder()" [value]="value()"
          [attr.autocomplete]="autocomplete()" [attr.aria-invalid]="!!error()" [attr.aria-describedby]="describedBy()"
          [attr.aria-required]="required()" [disabled]="disabled()" (input)="onInput($event)" />
      }
      @if (error()) {
        <p class="field__error" [id]="id() + '-error'" role="alert">{{ error() }}</p>
      } @else if (hint()) {
        <p class="field__hint" [id]="id() + '-hint'">{{ hint() }}</p>
      }
    </div>
  `,
  styleUrl: './nx-field.scss'
})
export class NxField {
  readonly id = input<string>(`field-${Math.random().toString(36).slice(2, 9)}`);
  readonly label = input('');
  readonly type = input<'text' | 'email' | 'tel' | 'password' | 'number' | 'search' | 'textarea'>('text');
  readonly placeholder = input('');
  readonly hint = input('');
  readonly error = input<string | null>(null);
  readonly required = input(false);
  readonly disabled = input(false);
  readonly rows = input(5);
  readonly autocomplete = input<string | null>(null);
  readonly value = model('');

  readonly describedBy = computed(() => {
    if (this.error()) return `${this.id()}-error`;
    if (this.hint()) return `${this.id()}-hint`;
    return null;
  });

  onInput(event: Event): void {
    const target = event.target as HTMLInputElement | HTMLTextAreaElement;
    this.value.set(target.value);
  }
}
