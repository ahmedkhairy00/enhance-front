import { Component, ElementRef, OnDestroy, OnInit, inject, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { LanguageService } from '../../core/language.service';
import { focusFirstInvalid } from '../../core/focus';
import { NxField } from '../../shared/nx-field/nx-field';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxEyebrow } from '../../shared/nx-eyebrow/nx-eyebrow';
import { NxBrand } from '../../shared/nx-brand/nx-brand';

interface ResetPreview { email: string; phoneHint: string | null; requiresCode: boolean; expiresAt: string }

/**
 * The page the emailed link opens: choose a new password, and when the account has a number on it, type the six digit
 * code that went to that number first.
 *
 * Opening the link does not spend it. The token is spent by the API only when the password actually changes, so a
 * person who opens the mail on a phone and finishes on a laptop can come back inside the thirty minutes. Nothing is
 * sent to the phone until this page asks for it, so a mail scanner that opens every link sends no messages.
 */
@Component({
  selector: 'app-reset-password',
  imports: [ReactiveFormsModule, RouterLink, NxField, NxButton, NxEyebrow, NxBrand],
  template: `
    <main class="reset">
      <div class="reset__panel">
        <a class="reset__brand" routerLink="/"><nx-brand /></a>
        <nx-eyebrow [text]="t('reset.eyebrow', 'ACCOUNT')" />

        @if (state() === 'loading') {
          <h1 class="type-h1 reset__title">{{ t('reset.title', 'Choose a new password') }}</h1>
          <p class="reset__lede">{{ t('reset.loading', 'Checking the link...') }}</p>
        } @else if (state() === 'invalid') {
          <h1 class="type-h1 reset__title">{{ t('reset.invalidTitle', 'This link no longer works') }}</h1>
          <p class="reset__lede">{{ t('reset.invalidBody', 'It may have been used already, replaced by a newer one, or it is past its 30 minutes. Ask for a new link and it will work.') }}</p>
          <a class="reset__link" routerLink="/forgot-password">{{ t('reset.requestNew', 'Ask for a new link') }}</a>
        } @else if (state() === 'changed') {
          <h1 class="type-h1 reset__title">{{ t('reset.changedTitle', 'Your password has been changed') }}</h1>
          <p class="reset__lede">{{ t('reset.changedBody', 'Sign in with the new password. The old one no longer works.') }}</p>
          <a class="reset__link" [routerLink]="signInLink()">{{ t('reset.signIn', 'Sign in') }}</a>
        } @else {
          <h1 class="type-h1 reset__title">{{ t('reset.title', 'Choose a new password') }}</h1>
          <p class="reset__lede">{{ t('reset.lede', 'This link is for') }} <strong>{{ preview()?.email }}</strong>.</p>

          @if (!preview()?.requiresCode) {
            <p class="reset__note" role="status">{{ t('reset.noNumber', 'This account has no mobile number on file, so the link is all you need.') }}</p>
          }

          <form #resetForm [formGroup]="form" (ngSubmit)="submit()" novalidate class="reset__form">
            @if (preview()?.requiresCode) {
              <div class="reset__code">
                <nx-field id="reset-code" type="text" [label]="t('reset.code', 'Six digit code')" [required]="true"
                  formControlName="code" [error]="errorFor('code')" autocomplete="one-time-code"
                  [hint]="codeHint()" />
                <div class="reset__resend">
                  @if (codeSent()) {
                    <p class="reset__sent" role="status">{{ t('reset.sentTo', 'We sent a code to') }} {{ preview()?.phoneHint }}</p>
                  }
                  @if (resendIn() > 0) {
                    <p class="reset__wait">{{ t('reset.resendIn', 'Send it again in') }} {{ resendIn() }}s</p>
                  } @else {
                    <button type="button" class="reset__resend-button" (click)="sendCode()" [disabled]="sendingCode()">
                      {{ sendingCode() ? t('reset.sending', 'Sending...') : t('reset.resend', 'Send a new code') }}
                    </button>
                  }
                </div>
              </div>
            }

            <nx-field id="reset-new" type="password" [label]="t('reset.new', 'New password')" [required]="true"
              formControlName="newPassword" [error]="errorFor('newPassword')" autocomplete="new-password"
              [disabled]="passwordLocked()"
              [hint]="t('reset.newHint', '8 to 128 characters, with at least one number.')" />
            <nx-field id="reset-confirm" type="password" [label]="t('reset.confirm', 'Repeat the new password')" [required]="true"
              formControlName="confirmPassword" [error]="errorFor('confirmPassword')" autocomplete="new-password"
              [disabled]="passwordLocked()" />

            @if (failure()) { <p class="reset__failure" role="alert">{{ failure() }}</p> }

            <nx-button type="submit" size="lg" [block]="true" [busy]="saving()" [disabled]="passwordLocked()">
              {{ t('reset.submit', 'Change the password') }}
            </nx-button>
          </form>
        }
      </div>
    </main>
  `,
  styleUrl: './reset-password.page.scss'
})
export class ResetPasswordPage implements OnInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly language = inject(LanguageService);

  private readonly formEl = viewChild<ElementRef<HTMLFormElement>>('resetForm');
  private token = '';
  private workspaceSlug: string | null = null;

  readonly state = signal<'loading' | 'form' | 'invalid' | 'changed'>('loading');
  readonly preview = signal<ResetPreview | null>(null);
  readonly saving = signal(false);
  readonly sendingCode = signal(false);
  readonly codeSent = signal(false);
  readonly failure = signal<string | null>(null);
  readonly resendIn = signal(0);
  private readonly submitted = signal(false);
  private ticker: ReturnType<typeof setInterval> | null = null;

  readonly form = this.fb.nonNullable.group({
    code: [''],
    newPassword: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(128), Validators.pattern(/[0-9]/)]],
    confirmPassword: ['', [Validators.required]]
  });

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  /** The password fields stay shut until the code is in, which is the order the brief asks for. */
  passwordLocked(): boolean {
    const needsCode = this.preview()?.requiresCode ?? false;
    if (!needsCode) return false;
    return (this.form.controls.code.value ?? '').trim().length !== 6;
  }

  codeHint(): string {
    return this.preview()?.phoneHint
      ? `${this.t('reset.sentTo', 'We sent a code to')} ${this.preview()!.phoneHint}`
      : this.t('reset.codeHint', 'The six digits from the message we just sent.');
  }

  signInLink(): string {
    const email = this.preview()?.email;
    const query = email ? `?email=${encodeURIComponent(email)}` : '';
    return `/admin/login${query}`;
  }

  async ngOnInit(): Promise<void> {
    const params = this.route.snapshot.queryParamMap;
    this.token = params.get('token') ?? '';
    // The link names the workspace it was made in, so the sign-in after it lands in the right one.
    this.workspaceSlug = params.get('ws');
    if (this.workspaceSlug) this.api.setSessionTenant(this.workspaceSlug);

    if (!this.token) { this.state.set('invalid'); return; }

    try {
      const preview = await firstValueFrom(this.api.get<ResetPreview>(`/api/auth/password/reset/${encodeURIComponent(this.token)}`));
      this.preview.set(preview);
      this.state.set('form');
      if (preview.requiresCode) await this.sendCode();
    } catch {
      this.state.set('invalid');
    }
  }

  ngOnDestroy(): void {
    if (this.ticker) clearInterval(this.ticker);
  }

  /** Asks for a code, or for another one. The API holds the sixty seconds; this only counts them down. */
  async sendCode(): Promise<void> {
    this.sendingCode.set(true);
    this.failure.set(null);
    try {
      const sent = await firstValueFrom(this.api.post<{ resendInSeconds: number }>('/api/auth/password/code', { token: this.token }));
      this.codeSent.set(true);
      this.startCountdown(sent?.resendInSeconds ?? 60);
    } catch (error) {
      this.failure.set(this.describe(error, this.t('reset.codeFailed', 'The code was not sent. Try again in a minute.')));
    } finally {
      this.sendingCode.set(false);
    }
  }

  private startCountdown(seconds: number): void {
    if (this.ticker) clearInterval(this.ticker);
    this.resendIn.set(Math.max(0, Math.ceil(seconds)));
    this.ticker = setInterval(() => {
      const left = this.resendIn() - 1;
      this.resendIn.set(Math.max(0, left));
      if (left <= 0 && this.ticker) { clearInterval(this.ticker); this.ticker = null; }
    }, 1000);
  }

  errorFor(field: 'code' | 'newPassword' | 'confirmPassword'): string | null {
    if (!this.submitted()) return null;
    const control = this.form.controls[field];
    if (field === 'code') {
      if (this.passwordLocked() && (control.value ?? '').length > 0) return this.t('reset.codeSix', 'The code is six digits.');
      return null;
    }
    if (control.hasError('required')) return this.t('form.required', 'This field is required.');
    if (field === 'newPassword' && (control.hasError('minlength') || control.hasError('maxlength'))) {
      return this.t('reset.newHint', '8 to 128 characters, with at least one number.');
    }
    if (field === 'newPassword' && control.hasError('pattern')) return this.t('account.needsNumber', 'Include at least one number.');
    if (field === 'confirmPassword' && control.value !== this.form.controls.newPassword.value) {
      return this.t('account.mismatch', 'The two new passwords do not match.');
    }
    return null;
  }

  async submit(): Promise<void> {
    this.submitted.set(true);
    this.failure.set(null);
    if (this.passwordLocked()) {
      this.failure.set(this.t('reset.codeFirst', 'Type the six digit code first.'));
      return;
    }
    if (this.form.invalid) { focusFirstInvalid(this.formEl()?.nativeElement); return; }
    const { code, newPassword, confirmPassword } = this.form.getRawValue();
    if (newPassword !== confirmPassword) return;

    this.saving.set(true);
    try {
      await firstValueFrom(this.api.post('/api/auth/password/reset', {
        token: this.token,
        code: this.preview()?.requiresCode ? code.trim() : null,
        newPassword
      }));
      this.state.set('changed');
      if (this.ticker) { clearInterval(this.ticker); this.ticker = null; }
    } catch (error) {
      const body = (error as HttpErrorResponse)?.error as { code?: string; detail?: string; attemptsLeft?: number } | undefined;
      switch (body?.code) {
        case 'code_wrong':
          this.failure.set(body.attemptsLeft && body.attemptsLeft > 0
            ? `${this.t('reset.codeWrong', 'That code is not right.')} ${body.attemptsLeft} ${this.t('reset.triesLeft', 'tries left.')}`
            : this.t('reset.codeWrong', 'That code is not right.'));
          break;
        case 'code_expired':
          this.failure.set(this.t('reset.codeExpired', 'That code has expired. Send a new one.'));
          this.resendIn.set(0);
          break;
        case 'code_locked':
          this.failure.set(this.t('reset.codeLocked', 'Too many wrong codes. Send a new one.'));
          this.resendIn.set(0);
          break;
        case 'reset_link_invalid':
          this.state.set('invalid');
          break;
        default:
          this.failure.set(this.describe(error, this.t('reset.failed', 'The password was not changed. Try again.')));
      }
    } finally {
      this.saving.set(false);
    }
  }

  private describe(error: unknown, fallback: string): string {
    const body = (error as HttpErrorResponse)?.error as { detail?: string; errors?: Record<string, string[]> } | undefined;
    const fieldError = body?.errors?.['newPassword']?.[0];
    return fieldError ?? body?.detail ?? fallback;
  }
}
