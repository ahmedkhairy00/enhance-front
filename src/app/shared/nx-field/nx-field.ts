import { Component, computed, forwardRef, input, model, output } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';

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
          [disabled]="disabled() || controlDisabled()" (input)="onInput($event)" (blur)="onBlur()"></textarea>
      } @else {
        <input class="field__control" [id]="id()" [type]="type()" [placeholder]="placeholder()" [value]="value()"
          [attr.autocomplete]="autocomplete()" [attr.aria-invalid]="!!error()" [attr.aria-describedby]="describedBy()"
          [attr.aria-required]="required()" [disabled]="disabled() || controlDisabled()" (input)="onInput($event)" (blur)="onBlur()" />
      }
      @if (error()) {
        <p class="field__error" [id]="id() + '-error'" role="alert">{{ error() }}</p>
      } @else if (hint()) {
        <p class="field__hint" [id]="id() + '-hint'">{{ hint() }}</p>
      }
    </div>
  `,
  styleUrl: './nx-field.scss',
  // The field is a form control in its own right, so formControlName binds to it the way it would to an <input>.
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => NxField), multi: true }]
})
export class NxField implements ControlValueAccessor {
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
  readonly controlDisabled = model(false);

  readonly describedBy = computed(() => {
    if (this.error()) return `${this.id()}-error`;
    if (this.hint()) return `${this.id()}-hint`;
    return null;
  });

  /** Emits on every keystroke, for screens that keep the answer themselves instead of a FormGroup. */
  readonly valueChange = output<string>();

  private onChange: (value: string) => void = () => {};
  private onTouched: () => void = () => {};

  onInput(event: Event): void {
    const target = event.target as HTMLInputElement | HTMLTextAreaElement;
    this.value.set(target.value);
    this.onChange(target.value);
    this.valueChange.emit(target.value);
  }

  onBlur(): void { this.onTouched(); }

  writeValue(value: string | null): void { this.value.set(value ?? ''); }
  registerOnChange(fn: (value: string) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(isDisabled: boolean): void { this.controlDisabled.set(isDisabled); }
}
