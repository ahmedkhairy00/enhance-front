import { Component, ElementRef, OnInit, inject, signal, viewChild } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { LanguageService } from '../../core/language.service';
import { ValidationService } from '../../core/validation.service';
import { focusFirstInvalid } from '../../core/focus';
import { NxField } from '../../shared/nx-field/nx-field';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxEyebrow } from '../../shared/nx-eyebrow/nx-eyebrow';
import { NxBrand } from '../../shared/nx-brand/nx-brand';

/**
 * Starts a workspace. The address of the workspace is generated from the company name rather than chosen,
 * so the page shows the address it will get while the name is being typed: a workspace whose address does
 * not match the site it is served from cannot be reached, and there is no screen to rename it afterwards.
 */
@Component({
  selector: 'app-signup',
  imports: [ReactiveFormsModule, RouterLink, NxField, NxButton, NxEyebrow, NxBrand],
  template: `
    <main class="signup">
      <div class="signup__panel">
        <a class="signup__brand" routerLink="/"><nx-brand /></a>
        <nx-eyebrow [text]="t('signup.eyebrow', 'New workspace')" />
        <h1 class="type-h1 signup__title">{{ t('signup.title', 'Start your workspace') }}</h1>
        <p class="signup__lede">
          @if (trialDays(); as days) {
            {{ t('signup.ledeTrial', 'Free trial:') }} {{ days }} {{ t('signup.days', 'days') }}
            @if (trialPlanName(); as planName) { {{ t('signup.onPlan', 'on') }} {{ planName }} }{{ t('signup.ledeTail', '. No card, and your data stays when the trial ends.') }}
          } @else {
            {{ t('signup.lede', 'A free trial, no card, and your data stays when the trial ends.') }}
          }
        </p>

        <form #signupForm [formGroup]="form" (ngSubmit)="submit()" novalidate class="signup__form">
          <nx-field id="signup-company" [label]="t('signup.company', 'Company name')" [required]="true"
            formControlName="companyName" [error]="errorFor('companyName')" autocomplete="organization"
            (valueChange)="onCompanyChange()" />

          <p class="signup__slug" aria-live="polite">
            <span class="type-caption signup__slug-label">{{ t('signup.slugLabel', 'Workspace address') }}</span>
            <span class="signup__slug-value">{{ slugPreview() }}</span>
          </p>
          <p class="signup__slug-rule">
            {{ t('signup.slugRule', 'The address is built from the company name: lowercase, and anything that is not a letter or a digit becomes a dash. It cannot be changed later, and the site only finds the workspace when the address matches.') }}
          </p>

          <nx-field id="signup-name" [label]="t('signup.fullName', 'Your name')" [required]="true"
            formControlName="fullName" [error]="errorFor('fullName')" autocomplete="name" />
          <nx-field id="signup-email" type="email" [label]="t('signup.email', 'Work email')" [required]="true"
            formControlName="email" [error]="errorFor('email')" autocomplete="email" />
          <nx-field id="signup-password" type="password" [label]="t('signup.password', 'Password')" [required]="true"
            formControlName="password" [error]="errorFor('password')" autocomplete="new-password"
            [hint]="t('signup.passwordHint', 'At least 8 characters.')" />

          @if (failure()) {
            <p class="signup__failure" role="alert">{{ failure() }}</p>
          }

          <nx-button type="submit" size="lg" [block]="true" [busy]="sending()">
            {{ t('signup.submit', 'Create workspace') }}
          </nx-button>
        </form>

        <p class="signup__foot">
          {{ t('signup.haveAccount', 'Already have a workspace?') }}
          <a routerLink="/admin/login">{{ t('signup.signIn', 'Sign in') }}</a>
        </p>
      </div>
    </main>
  `,
  styleUrl: './signup.page.scss'
})
export class SignupPage implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly language = inject(LanguageService);
  private readonly validation = inject(ValidationService);
  private readonly auth = inject(AuthService);

  /**
   * The trial the page promises, read from the same public answer the workspace is created from, so the number on
   * the page cannot drift from the number the workspace gets. Null until it arrives: the sentence then promises a
   * free trial without a length rather than a made up one.
   */
  readonly trialDays = signal<number | null>(null);
  readonly trialPlanName = signal<string | null>(null);

  private readonly formEl = viewChild<ElementRef<HTMLFormElement>>('signupForm');
  readonly sending = signal(false);
  readonly failure = signal<string | null>(null);
  private readonly serverErrors = signal<Record<string, string[]>>({});
  private readonly slug = signal('workspace');

  readonly form = this.fb.nonNullable.group({
    companyName: ['', [Validators.required]],
    fullName: ['', [Validators.required]],
    email: ['', [Validators.required]],
    password: ['', [Validators.required]]
  });

  async ngOnInit(): Promise<void> {
    void this.loadTrialTerms();
    await this.validation.load();
    const { name, email } = this.validation.rules().lengths;
    this.form.controls.companyName.addValidators(Validators.minLength(name.min));
    this.form.controls.fullName.addValidators(Validators.minLength(name.min));
    this.form.controls.email.addValidators(this.validation.email());
    this.form.controls.password.addValidators(Validators.minLength(email.max > 0 ? this.validation.rules().lengths.password.min : 8));
    this.form.updateValueAndValidity({ emitEvent: false });
    this.onCompanyChange();
  }

  private async loadTrialTerms(): Promise<void> {
    try {
      const offer = await firstValueFrom(this.api.get<{ planCode: string; planName: string; trialDays: number }>('/api/public/trial'));
      if (typeof offer?.trialDays === 'number' && offer.trialDays > 0) this.trialDays.set(offer.trialDays);
      this.trialPlanName.set(offer?.planName ?? null);
    } catch {
      this.trialDays.set(null);
    }
  }

  /** The address the workspace will get, shown while the name is typed rather than discovered afterwards. */
  onCompanyChange(): void {
    const name = this.form.controls.companyName.value;
    const normalised = name
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    this.slug.set(normalised || 'workspace');
  }

  slugPreview(): string {
    return this.slug();
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  errorFor(field: 'companyName' | 'fullName' | 'email' | 'password'): string | null {
    const control = this.form.controls[field];
    const fromServer = this.serverErrors()[field]?.[0];
    if (fromServer) return fromServer;
    if (!control.touched && !control.dirty) return null;
    if (control.hasError('required')) return this.t('signup.required', 'This field is required.');
    if (control.hasError('minlength')) return this.t('signup.tooShort', 'That is too short.');
    if (control.hasError('email')) return this.t('form.emailInvalid', 'That does not look like an email address.');
    return null;
  }

  async submit(): Promise<void> {
    this.failure.set(null);
    this.serverErrors.set({});
    this.form.markAllAsTouched();

    if (this.form.invalid) {
      const element = this.formEl()?.nativeElement;
      if (element) focusFirstInvalid(element);
      return;
    }

    this.sending.set(true);
    const email = this.form.controls.email.value.trim();
    const password = this.form.controls.password.value;
    try {
      await firstValueFrom(this.api.post('/api/auth/signup', {
        companyName: this.form.controls.companyName.value.trim(),
        fullName: this.form.controls.fullName.value.trim(),
        email,
        password
      }));
    } catch (error: unknown) {
      const body = (error as { error?: { errors?: Record<string, string[]>; detail?: string } })?.error;
      if (body?.errors && Object.keys(body.errors).length) {
        this.serverErrors.set(body.errors);
      } else {
        this.failure.set(body?.detail || this.t('signup.failed', 'We could not create the workspace. Please try again.'));
      }
      this.sending.set(false);
      return;
    }

    // The workspace exists from here on. The signup answer carries no session, so the same credentials are used to
    // open one: a visitor who has just created a workspace should be inside it, not asked to type the password again.
    try {
      await this.auth.login(email, password);
      this.sending.set(false);
      await this.router.navigate(['/admin/dashboard']);
    } catch {
      // The account is real even though the sign-in did not take. Say so instead of showing a failure that would
      // send someone to create a second workspace.
      this.sending.set(false);
      await this.router.navigate(['/admin/login'], { queryParams: { email, created: '1' } });
    }
  }
}
