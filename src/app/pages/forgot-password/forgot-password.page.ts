import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { LanguageService } from '../../core/language.service';
import { focusFirstInvalid } from '../../core/focus';
import { NxField } from '../../shared/nx-field/nx-field';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxEyebrow } from '../../shared/nx-eyebrow/nx-eyebrow';
import { NxBrand } from '../../shared/nx-brand/nx-brand';

/**
 * Asking for a reset link. The API answers the same thing whether or not the address has an account, and this page
 * says the same thing back: "if that address has an account, the link is on its way". Nothing here can be used to
 * find out who works at a company.
 */
@Component({
  selector: 'app-forgot-password',
  imports: [ReactiveFormsModule, RouterLink, NxField, NxButton, NxEyebrow, NxBrand],
  template: `
    <main class="forgot">
      <div class="forgot__panel">
        <a class="forgot__brand" routerLink="/"><nx-brand /></a>
        <nx-eyebrow [text]="t('forgot.eyebrow', 'ACCOUNT')" />
        <h1 class="type-h1 forgot__title">{{ t('forgot.title', 'Forgot your password?') }}</h1>

        @if (sent()) {
          <p class="forgot__lede" role="status">{{ t('forgot.sentBody', 'If that address has an account here, the link is on its way. It works once, and it stops working after 30 minutes.') }}</p>
          <p class="forgot__lede">{{ t('forgot.sentTail', 'Nothing arrived? Look in the spam folder, then ask again in a minute.') }}</p>
          <a class="forgot__link" routerLink="/admin/login">{{ t('forgot.backToSignIn', 'Back to sign in') }}</a>
        } @else {
          <p class="forgot__lede">{{ t('forgot.lede', 'Type the email you sign in with, and we will send a link to choose a new password.') }}</p>
          <form #forgotForm [formGroup]="form" (ngSubmit)="submit()" novalidate class="forgot__form">
            <nx-field id="forgot-email" type="email" [label]="t('form.email', 'Email')" [required]="true"
              formControlName="email" [error]="errorFor('email')" autocomplete="username" />
            @if (failure()) { <p class="forgot__failure" role="alert">{{ failure() }}</p> }
            <nx-button type="submit" size="lg" [block]="true" [busy]="sending()">
              {{ t('forgot.submit', 'Send the link') }}
            </nx-button>
          </form>
          <a class="forgot__link" routerLink="/admin/login">{{ t('forgot.backToSignIn', 'Back to sign in') }}</a>
        }
      </div>
    </main>
  `,
  styleUrl: './forgot-password.page.scss'
})
export class ForgotPasswordPage {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ApiService);
  private readonly language = inject(LanguageService);

  private readonly formEl = viewChild<ElementRef<HTMLFormElement>>('forgotForm');
  readonly sending = signal(false);
  readonly sent = signal(false);
  readonly failure = signal<string | null>(null);
  private readonly submitted = signal(false);

  readonly form = this.fb.nonNullable.group({
    email: ['', [Validators.required, Validators.email]]
  });

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  errorFor(field: 'email'): string | null {
    if (!this.submitted()) return null;
    const control = this.form.controls[field];
    if (control.hasError('required')) return this.t('form.required', 'This field is required.');
    if (control.hasError('email')) return this.t('form.emailInvalid', 'Enter a valid email address.');
    return null;
  }

  async submit(): Promise<void> {
    this.submitted.set(true);
    this.failure.set(null);
    if (this.form.invalid) { focusFirstInvalid(this.formEl()?.nativeElement); return; }

    this.sending.set(true);
    try {
      // The language the page is in travels with the request, so the mail reads in it.
      await firstValueFrom(this.api.post('/api/auth/password/request', {
        email: this.form.controls.email.value.trim(),
        language: this.language.current()
      }));
      this.sent.set(true);
    } catch {
      // Even a refusal is answered the same way, so the page says the same thing. Only a network that is not there
      // at all lands here, and that is worth a sentence of its own.
      this.failure.set(this.t('forgot.failed', 'The request did not go through. Check the connection and try again.'));
    } finally {
      this.sending.set(false);
    }
  }
}
