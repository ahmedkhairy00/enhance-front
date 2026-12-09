import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { LanguageService } from '../../core/language.service';
import { NxField } from '../../shared/nx-field/nx-field';
import { NxButton } from '../../shared/nx-button/nx-button';

/**
 * Changing your own password. The API already answers this at POST /auth/change-password, and until this screen
 * existed nothing in the app called it: a person who forgot the password they signed up with had no way back in,
 * which matters most while mail is not being delivered.
 */
@Component({
  selector: 'app-admin-account',
  imports: [ReactiveFormsModule, NxField, NxButton],
  template: `
    <div class="container page">
      <header class="top">
        <p class="eyebrow">{{ t('account.eyebrow', 'ACCOUNT') }}</p>
        <h1 class="type-h1">{{ t('account.title', 'Your password') }}</h1>
        <p class="muted-on-dark">{{ t('account.lede', 'Choose a new password. You stay signed in on this device, and the new password is the one to use next time.') }}</p>
      </header>

      <section class="panel">
        <form [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <nx-field id="account-current" type="password" [label]="t('account.current', 'Current password')" [required]="true"
            formControlName="currentPassword" [error]="errorFor('currentPassword')" autocomplete="current-password" />
          <nx-field id="account-new" type="password" [label]="t('account.new', 'New password')" [required]="true"
            formControlName="newPassword" [error]="errorFor('newPassword')" autocomplete="new-password"
            [hint]="t('account.newHint', '8 to 128 characters, with at least one number.')" />
          <nx-field id="account-confirm" type="password" [label]="t('account.confirm', 'Repeat the new password')" [required]="true"
            formControlName="confirmPassword" [error]="errorFor('confirmPassword')" autocomplete="new-password" />

          @if (changed()) { <p class="notice" role="status">{{ t('account.changed', 'Your password has been changed.') }}</p> }
          @if (failure()) { <p class="failure" role="alert">{{ failure() }}</p> }

          <nx-button type="submit" size="lg" [busy]="saving()">{{ t('account.submit', 'Change the password') }}</nx-button>
        </form>
      </section>
    </div>
  `,
  styleUrl: './admin-account.page.scss'
})
export class AdminAccountPage {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ApiService);
  private readonly language = inject(LanguageService);

  readonly saving = signal(false);
  readonly changed = signal(false);
  readonly failure = signal<string | null>(null);
  readonly serverErrors = signal<Record<string, string>>({});
  readonly submitted = signal(false);

  readonly form = this.fb.nonNullable.group({
    currentPassword: ['', [Validators.required]],
    newPassword: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(128), Validators.pattern(/[0-9]/)]],
    confirmPassword: ['', [Validators.required]]
  });

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  errorFor(field: 'currentPassword' | 'newPassword' | 'confirmPassword'): string | null {
    const fromServer = this.serverErrors()[field];
    if (fromServer) return fromServer;
    if (!this.submitted()) return null;
    const control = this.form.controls[field];
    if (control.hasError('required')) return this.t('form.required', 'This field is required.');
    if (field === 'newPassword' && (control.hasError('minlength') || control.hasError('maxlength'))) {
      return this.t('account.tooShort', '8 to 128 characters, with at least one number.');
    }
    if (field === 'newPassword' && control.hasError('pattern')) {
      return this.t('account.needsNumber', 'Include at least one number.');
    }
    if (field === 'confirmPassword' && control.value !== this.form.controls.newPassword.value) {
      return this.t('account.mismatch', 'The two new passwords do not match.');
    }
    return null;
  }

  async submit(): Promise<void> {
    this.submitted.set(true);
    this.changed.set(false);
    this.failure.set(null);
    this.serverErrors.set({});
    if (this.form.invalid) return;
    const { currentPassword, newPassword, confirmPassword } = this.form.getRawValue();
    if (newPassword !== confirmPassword) return;

    this.saving.set(true);
    try {
      await firstValueFrom(this.api.post<void>('/api/auth/change-password', { currentPassword, newPassword }));
      this.changed.set(true);
      this.submitted.set(false);
      this.form.reset();
    } catch (error) {
      // A wrong current password comes back as one sentence, a short new one as an error on its own field.
      const body = (error as HttpErrorResponse)?.error as { errors?: Record<string, string[]>; detail?: string } | undefined;
      const newPasswordError = body?.errors?.['newPassword']?.[0];
      const detail = body?.detail ?? '';
      if (newPasswordError) {
        this.serverErrors.set({ newPassword: newPasswordError });
      } else if (/current password|incorrect password/i.test(detail)) {
        // The API answers a wrong current password in one sentence; it belongs on the field it is about.
        this.serverErrors.set({ currentPassword: detail });
      } else {
        this.failure.set(detail || this.t('account.failed', 'The password was not changed. Check the current password and try again.'));
      }
    } finally {
      this.saving.set(false);
    }
  }
}
