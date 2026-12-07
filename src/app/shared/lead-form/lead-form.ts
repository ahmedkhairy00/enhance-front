import { Component, inject, input, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { LanguageService } from '../../core/language.service';
import { NxField } from '../nx-field/nx-field';
import { NxButton } from '../nx-button/nx-button';

@Component({
  selector: 'app-lead-form',
  imports: [ReactiveFormsModule, NxField, NxButton],
  template: `
    <form class="lead" [formGroup]="form" (ngSubmit)="submit()" novalidate>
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

      <nx-button type="submit" size="lg" [busy]="status() === 'sending'">{{ t('form.submit', 'Send enquiry') }}</nx-button>
    </form>
  `,
  styleUrl: './lead-form.scss'
})
export class LeadForm {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ApiService);
  private readonly language = inject(LanguageService);

  readonly propertyId = input<string | null>(null);
  readonly status = signal<'idle' | 'sending' | 'sent' | 'error'>('idle');
  private readonly submitted = signal(false);

  readonly form = this.fb.group({
    name: ['', [Validators.required, Validators.minLength(2)]],
    email: ['', [Validators.required, Validators.email]],
    phone: [''],
    message: [''],
    company: ['']
  });

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  errorFor(control: 'name' | 'email' | 'phone' | 'message'): string | null {
    if (!this.submitted()) return null;
    const field = this.form.get(control);
    if (!field || field.valid) return null;
    if (field.hasError('required')) return this.t('form.required', 'This field is required.');
    if (field.hasError('email')) return this.t('form.emailInvalid', 'Enter a valid email address.');
    if (field.hasError('minlength')) return this.t('form.tooShort', 'That is too short.');
    return this.t('form.invalid', 'Check this field.');
  }

  async submit(): Promise<void> {
    this.submitted.set(true);
    this.form.markAllAsTouched();
    if (this.form.invalid) return;

    this.status.set('sending');
    try {
      await this.api.post('/api/leads', {
        name: this.form.value.name,
        email: this.form.value.email,
        phone: this.form.value.phone || null,
        message: this.form.value.message || null,
        company: this.form.value.company || null,
        propertyId: this.propertyId(),
        source: 'website'
      }).toPromise();
      this.status.set('sent');
      this.form.reset({ company: '' });
      this.submitted.set(false);
    } catch {
      this.status.set('error');
    }
  }
}
