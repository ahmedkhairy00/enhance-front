import { Component, ElementRef, OnInit, inject, signal, viewChild } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { AuthService } from '../../core/auth.service';
import { PermissionsService } from '../../core/permissions.service';
import { adminLandingPath } from '../../core/admin-landing';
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
          @if (notice()) { <p class="notice" role="status">{{ notice() }}</p> }
          @if (failure()) { <p class="failure" role="alert">{{ failure() }}</p> }
          <nx-button type="submit" size="lg" [busy]="busy()">{{ t('admin.signIn', 'Sign in') }}</nx-button>
        </form>
        <a class="forgot" routerLink="/forgot-password">{{ t('admin.forgot', 'Forgot your password?') }}</a>
        <a class="back" routerLink="/">← {{ t('admin.backToSite', 'Back to the site') }}</a>
      </div>
    </div>
  `,
  styleUrl: './admin-login.page.scss'
})
export class AdminLoginPage implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly language = inject(LanguageService);
  private readonly permissions = inject(PermissionsService);

  /** A line that explains why this page opened, such as a workspace that was created but not signed in to. */
  readonly notice = signal<string | null>(null);

  private readonly formEl = viewChild<ElementRef<HTMLFormElement>>('loginForm');
  readonly busy = signal(false);
  readonly failure = signal<string | null>(null);
  private readonly submitted = signal(false);

  readonly form = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]]
  });

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    const email = params.get('email');
    if (email) this.form.controls.email.setValue(email);
    // A session that ended on its own says so here, where the person has just arrived, not on the screen it
    // dropped them from. A workspace mismatch is not the same thing as an expired session and does not get the
    // same words: nothing about their own workspace went wrong.
    const ended = this.auth.endedReason();
    if (ended) {
      this.notice.set(ended === 'workspace'
        ? this.t('admin.sessionOtherWorkspace', 'This sign-in belongs to a different workspace than the one this browser was pointed at. Sign in again.')
        : this.t('admin.sessionEnded', 'Your session has ended. Sign in again.'));
      this.auth.endedReason.set(null);
    }
    if (params.get('created') === '1') {
      this.notice.set(this.t('admin.accountCreated', 'Your workspace is ready. Sign in with the email and the password you chose.'));
    }
  }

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
      // A different person may be signing in on this browser: the previous answer must not decide where this one
      // lands. Read it for this person, then open the screen their role starts on - the platform owner's companies,
      // or the workspace's dashboard for everyone else.
      this.permissions.reset();
      await this.permissions.load();
      await this.router.navigateByUrl(adminLandingPath(this.permissions.states()));
    } catch (error) {
      // A sign-in that failed for a reason the server can name gets that reason. The generic sentence is what sent
      // people retyping a correct password, so it is the last resort rather than the answer.
      const status = (error as { status?: number })?.status ?? 0;
      const detail = (error as { error?: { detail?: string } })?.error?.detail?.trim();
      this.failure.set(status === 404 && detail
        ? detail
        : describeApiError(error, (key, fallback) => this.t(key, fallback)));
    } finally {
      this.busy.set(false);
    }
  }
}
