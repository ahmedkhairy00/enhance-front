import { Component, ElementRef, OnInit, inject, input, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { LanguageService } from '../../core/language.service';
import { NxField } from '../nx-field/nx-field';
import { NxButton } from '../nx-button/nx-button';
import { ValidationService } from '../../core/validation.service';
import { AssistantContext } from '../../core/models';
import { focusFirstInvalid } from '../../core/focus';

@Component({
  selector: 'app-lead-form',
  imports: [ReactiveFormsModule, NxField, NxButton],
  template: `
    <form class="lead" #leadForm [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <nx-field id="lead-name" [label]="t('form.name', 'Name')" [required]="true" formControlName="name"
        [error]="errorFor('name')" autocomplete="name" />
      <nx-field id="lead-email" type="email" [label]="t('form.email', 'Email')" [required]="true" formControlName="email"
        [error]="errorFor('email')" autocomplete="email" />
      <nx-field id="lead-phone" type="tel" [label]="t('form.phone', 'Phone')" formControlName="phone"
        [error]="errorFor('phone')" autocomplete="tel" />
      <nx-field id="lead-message" type="textarea" [label]="t('form.message', 'Message')" [rows]="4" formControlName="message"
        [error]="errorFor('message')" />
      <div class="lead__trap" aria-hidden="true">
        <label for="lead-company">Company</label>
        <input id="lead-company" type="text" formControlName="company" tabindex="-1" autocomplete="off" />
      </div>

      @if (status() === 'sent') {
        <p class="lead__success" role="status">{{ t('form.sent', 'Thank you. An advisor will reply within one working day.') }}</p>
      }
      @if (status() === 'error') {
        <p class="lead__error" role="alert">{{ t('form.failed', 'We could not send that. Please try again or call us.') }}</p>
      }

      <!-- Disabled while it is sending, not only spinning: the button stayed pressable, so a second tap posted the
           same person to the board twice. -->
      <nx-button type="submit" size="lg" [busy]="status() === 'sending'" [disabled]="status() === 'sending'">{{ t('form.submit', 'Send enquiry') }}</nx-button>
    </form>
  `,
  styleUrl: './lead-form.scss'
})
export class LeadForm implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ApiService);
  private readonly language = inject(LanguageService);
  private readonly validation = inject(ValidationService);

  private readonly formEl = viewChild<ElementRef<HTMLFormElement>>('leadForm');
  readonly propertyId = input<string | null>(null);
  readonly projectId = input<string | null>(null);
  readonly preferredPropertyTitle = input<string | null>(null);
  readonly assistantContext = input<AssistantContext | null>(null);
  readonly status = signal<'idle' | 'sending' | 'sent' | 'error'>('idle');
  private readonly submitted = signal(false);

  readonly form = this.fb.group({
    name: ['', [Validators.required]],
    email: ['', [Validators.required]],
    phone: [''],
    message: [''],
    company: ['']
  });

  /** The rules are the server's: fetched once, then applied to this form. */
  async ngOnInit(): Promise<void> {
    await this.validation.load();
    this.form.get('name')?.setValidators([Validators.required, this.validation.nameLength()]);
    this.form.get('email')?.setValidators([Validators.required, this.validation.email()]);
    this.form.get('phone')?.setValidators([this.validation.phone()]);
    this.form.get('message')?.setValidators([this.validation.messageLength()]);
    this.form.updateValueAndValidity({ emitEvent: false });
    // Typing again after a send means a second enquiry, so the thank-you makes way for the form it belongs to.
    this.form.valueChanges.subscribe(() => {
      if (this.status() === 'sent') this.status.set('idle');
    });
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  errorFor(control: 'name' | 'email' | 'phone' | 'message'): string | null {
    if (!this.submitted()) return null;
    const field = this.form.get(control);
    if (!field || field.valid) return null;
    if (field.hasError('required')) return this.t('form.required', 'This field is required.');
    if (field.hasError('email')) return this.t('form.emailInvalid', 'Enter a valid email address.');
    if (field.hasError('phone')) return this.t('form.phoneInvalid', 'Enter a valid phone number, with the country code if it is not local.');
    if (field.hasError('minlength')) return this.t('form.tooShort', 'That is too short.');
    if (field.hasError('maxlength')) return this.t('form.tooLong', 'That is too long.');
    const server = field.getError('server');
    if (server) return server as string;
    return this.t('form.invalid', 'Check this field.');
  }

  async submit(): Promise<void> {
    // One enquiry per press, and none while it is in flight. Without this a second press - an impatient visitor,
    // or a key pressed twice - sends a second enquiry, and a press after the thank-you is worse: the form has just
    // been emptied, so the visitor is shown "This field is required." under the fields that just succeeded, with
    // the thank-you still on screen, and reasonably sends again.
    if (this.status() === 'sending' || this.status() === 'sent') return;
    this.submitted.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid) { focusFirstInvalid(this.formEl()?.nativeElement); return; }

    this.status.set('sending');
    try {
      await this.api.post('/api/leads', {
        name: this.form.value.name,
        email: this.form.value.email,
        phone: this.form.value.phone || null,
        message: this.form.value.message || null,
        company: this.form.value.company || null,
        propertyId: this.propertyId(),
        projectId: this.projectId(),
        assistantContext: this.assistantContext(),
        source: 'website'
      }).toPromise();
      // Clear the form before the thank-you is drawn, and clear the submitted flag with it: resetting the values
      // while the flag was still set drew "This field is required" on every emptied field at the same moment as the
      // thank-you, so a sent enquiry looked like a rejected one.
      this.submitted.set(false);
      this.form.reset({ company: '' });
      this.form.markAsPristine();
      this.form.markAsUntouched();
      this.status.set('sent');
    } catch (error) {
      // Show the server's own field messages, so the two sides never tell the visitor different things.
      let mapped = false;
      for (const field of ['name', 'email', 'phone', 'message'] as const) {
        const message = this.validation.serverError(error, field);
        const control = this.form.get(field);
        if (message && control) { control.setErrors({ server: message }); mapped = true; }
      }
      this.status.set(mapped ? 'idle' : 'error');
    }
  }
}
