import { Component, computed, forwardRef, inject, input, model, output, signal } from '@angular/core';
import { LanguageService } from '../../core/language.service';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { FieldKind, messageFor, validate } from '../../core/validators';

@Component({
  selector: 'nx-field',
  template: `
    <div class="field" [class.field--invalid]="!!shownError()" [class.field--disabled]="disabled()">
      @if (label()) {
        <label class="field__label" [attr.for]="controlId()">{{ label() }}@if (required()) { <span aria-hidden="true"> *</span> }</label>
      }
      @if (type() === 'textarea') {
        <textarea class="field__control" [id]="controlId()" [rows]="rows()" [placeholder]="placeholder()" [value]="value()"
          [attr.aria-invalid]="!!shownError()" [attr.aria-describedby]="describedBy()" [attr.aria-required]="required()"
          [disabled]="disabled() || controlDisabled()" (input)="onInput($event)" (blur)="onBlur()"></textarea>
      } @else if (type() === 'password') {
        <div class="field__wrap">
          <input class="field__control" [id]="controlId()" [type]="inputType()" [placeholder]="placeholder()" [value]="value()"
            [attr.dir]="latinOrder()" [class.field__control--latin-rtl]="latinAlignRtl()" [attr.autocomplete]="autocomplete()" [attr.aria-invalid]="!!shownError()" [attr.aria-describedby]="describedBy()"
            [attr.aria-required]="required()" [disabled]="disabled() || controlDisabled()" (input)="onInput($event)" (blur)="onBlur()" />
          <button class="field__reveal" type="button" [attr.aria-label]="revealLabel()"
            [attr.aria-pressed]="revealed()" [title]="revealLabel()"
            (mousedown)="$event.preventDefault()" (click)="toggleReveal()">
            @if (revealed()) {
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><path d="M3 3l18 18"/><path d="M10.6 6.3A9.7 9.7 0 0 1 12 6c5 0 9 6 9 6a17 17 0 0 1-3 3.6"/><path d="M6.2 8.4A17 17 0 0 0 3 12s4 6 9 6a9.5 9.5 0 0 0 4.1-.9"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>
            } @else {
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true"><path d="M3 12s4-6 9-6 9 6 9 6-4 6-9 6-9-6-9-6Z"/><circle cx="12" cy="12" r="3"/></svg>
            }
          </button>
        </div>
      } @else {
        <input class="field__control" [id]="controlId()" [type]="type()" [placeholder]="placeholder()" [value]="value()"
          [attr.dir]="latinOrder()" [class.field__control--latin-rtl]="latinAlignRtl()" [attr.autocomplete]="autocomplete()" [attr.aria-invalid]="!!shownError()" [attr.aria-describedby]="describedBy()"
          [attr.aria-required]="required()" [disabled]="disabled() || controlDisabled()" (input)="onInput($event)" (blur)="onBlur()" />
      }
      @if (shownError()) {
        <p class="field__error" [id]="id() + '-error'" role="alert">{{ shownError() }}</p>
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
  /**
   * What this field is. The shared checks in core/validators decide what a value may contain, and every form that
   * uses the field gets the same answer in the same words. Long free text is a different kind from a name.
   */
  readonly kind = input<FieldKind>('shortText');
  /** A cap the screen wants tighter than the kind's own, such as a page title of 90 characters. */
  readonly maxLength = input<number | null>(null);
  /** True once the person has left the field, so a form does not shout at somebody who has not typed yet. */
  private readonly touched = signal(false);

  /**
   * Put the field back to untouched, so a form that has just saved does not go on showing the error it showed while
   * the person was typing. Clearing the value alone leaves the field looking refused on an empty box.
   */
  resetTouched(): void { this.touched.set(false); }
  readonly controlDisabled = model(false);

  /**
   * An email or a password is Latin text even inside an Arabic page. Left to the page's direction, a value like
   * Enhance2026! renders as !Enhance2026, which reads as a wrong password.
   */
  readonly latinOrder = computed(() => (this.type() === 'email' || this.type() === 'password' ? 'ltr' : null));
  /** True when a Latin-order value has to keep the right edge of an Arabic form. */
  readonly latinAlignRtl = computed(() => !!this.latinOrder() && this.language.isRtl());

  /** A password the person cannot read back is a password they mistype; the reveal button is part of the field. */
  readonly revealed = signal(false);
  private readonly language = inject(LanguageService);
  readonly showLabel = input('');
  readonly hideLabel = input('');
  /** Falls back to the dictionary so the button is never English inside an Arabic form. */
  readonly revealLabel = computed(() => this.revealed()
    ? (this.hideLabel() || this.language.t('form.hidePassword', 'Hide password'))
    : (this.showLabel() || this.language.t('form.showPassword', 'Show password')));
  readonly inputType = computed(() => (this.type() === 'password' && this.revealed() ? 'text' : this.type()));

  toggleReveal(): void { this.revealed.update(v => !v); }

  /** The shared check, run on the value the person has typed. A screen's own message always wins. */
  readonly localError = computed<string | null>(() => {
    if (!this.touched()) return null;
    const issue = validate(this.kind(), this.value(), { required: this.required(), max: this.maxLength() ?? undefined });
    return issue ? messageFor(issue, (key, fallback) => this.language.t(key, fallback)) : null;
  });
  readonly shownError = computed(() => this.error() ?? this.localError());

  /** The id on the control itself. The element the page placed keeps the id it was given, so a document never
   *  carries two elements with the same id, and a label always points at the control and not at the wrapper. */
  readonly controlId = computed(() => `${this.id()}-input`);

  readonly describedBy = computed(() => {
    if (this.shownError()) return `${this.id()}-error`;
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

  onBlur(): void {
    this.touched.set(true);
    this.onTouched();
  }

  writeValue(value: string | null): void { this.value.set(value ?? ''); }
  registerOnChange(fn: (value: string) => void): void { this.onChange = fn; }
  registerOnTouched(fn: () => void): void { this.onTouched = fn; }
  setDisabledState(isDisabled: boolean): void { this.controlDisabled.set(isDisabled); }
}
