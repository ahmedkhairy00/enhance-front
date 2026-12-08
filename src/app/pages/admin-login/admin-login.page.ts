import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../core/auth.service';
import { LanguageService } from '../../core/language.service';
import { NxField } from '../../shared/nx-field/nx-field';
import { NxButton } from '../../shared/nx-button/nx-button';
import { focusFirstInvalid } from '../../core/focus';
import { describeApiError } from '../../core/api-error';

@Component({
  selector: 'app-admin-login',
  imports: [ReactiveFormsModule, RouterLink, NxField, NxButton],
  template: `
    <div class="shell">
      <div class="card">
        <p class="eyebrow">{{ t('admin.eyebrow', 'BACK OFFICE') }}</p>
        <h1 class="type-h1">{{ t('admin.login', 'Sign in') }}</h1>
        <p class="muted-on-dark">{{ t('admin.loginHint', 'Staff accounts only.') }}</p>
        <form #loginForm [formGroup]="form" (ngSubmit)="submit()" novalidate>
          <nx-field id="email" type="email" [label]="t('form.email', 'Email')" [required]="true" formControlName="email"
            [error]="errorFor('email')" autocomplete="username" />
          <nx-field id="password" type="password" [label]="t('form.password', 'Password')" [required]="true" formControlName="password"
            [error]="errorFor('password')" autocomplete="current-password" />
          @if (failure()) { <p class="failure" role="alert">{{ failure() }}</p> }
          <nx-button type="submit" size="lg" [busy]="busy()">{{ t('admin.signIn', 'Sign in') }}</nx-button>
        </form>
        <a class="back" routerLink="/">← {{ t('admin.backToSite', 'Back to the site') }}</a>
      </div>
    </div>
  `,
  styleUrl: './admin-login.page.scss'
})
export class AdminLoginPage {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly language = inject(LanguageService);

  private readonly formEl = viewChild<ElementRef<HTMLFormElement>>('loginForm');
  readonly busy = signal(false);
  readonly failure = signal<string | null>(null);
  private readonly submitted = signal(false);

  readonly form = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]]
  });

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  errorFor(control: 'email' | 'password'): string | null {
    if (!this.submitted()) return null;
    const field = this.form.get(control);
    if (!field || field.valid) return null;
    if (field.hasError('required')) return this.t('form.required', 'This field is required.');
    if (field.hasError('email')) return this.t('form.emailInvalid', 'Enter a valid email address.');
    return this.t('form.invalid', 'Check this field.');
  }

  async submit(): Promise<void> {
    this.submitted.set(true);
    if (this.form.invalid) { focusFirstInvalid(this.formEl()?.nativeElement); }
    this.failure.set(null);
    if (this.form.invalid) return;
    this.busy.set(true);
    try {
      await this.auth.login(this.form.value.email!, this.form.value.password!);
      await this.router.navigateByUrl('/admin');
    } catch (error) {
      this.failure.set(describeApiError(error, (key, fallback) => this.t(key, fallback)));
    } finally {
      this.busy.set(false);
    }
  }
}
