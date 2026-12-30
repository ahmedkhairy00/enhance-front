import { Component, ElementRef, OnInit, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { LanguageService } from '../../core/language.service';
import { NxField } from '../../shared/nx-field/nx-field';
import { NxPhoneField } from '../../shared/nx-phone-field/nx-phone-field';
import { RefusalBody, refusalFor } from '../../core/phone-refusal';
import { focusFirstInvalid } from '../../core/focus';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxAvatar } from '../../shared/nx-avatar/nx-avatar';
import { NxMediaUpload } from '../../shared/nx-media-upload/nx-media-upload';
import { AuthService } from '../../core/auth.service';


/**
 * Changing your own password. The API already answers this at POST /auth/change-password, and until this screen
 * existed nothing in the app called it: a person who forgot the password they signed up with had no way back in,
 * which matters most while mail is not being delivered.
 */
@Component({
  selector: 'app-admin-account',
  imports: [ReactiveFormsModule, NxField, NxPhoneField, NxButton, NxAvatar, NxMediaUpload],
  template: `
    <div class="container page">
      <header class="top">
        <p class="eyebrow">{{ t('account.eyebrow', 'ACCOUNT') }}</p>
        <h1 class="type-h1">{{ t('account.title', 'Your password') }}</h1>
        <p class="muted-on-dark">{{ t('account.lede', 'Choose a new password. You stay signed in on this device, and the new password is the one to use next time.') }}</p>
      </header>

      <section class="panel">
        <h2 class="type-h2">{{ t('account.photoTitle', 'Your photo') }}</h2>
        <p class="muted-on-dark">{{ t('account.photoLede', 'The face your colleagues see next to your name. It is yours to set, whatever your role.') }}</p>
        <div class="account-photo">
          <nx-avatar [src]="auth.user()?.avatarUrl ?? null" [name]="auth.user()?.fullName ?? ''" [size]="64" />
          <div class="account-photo__side">
            <nx-media-upload [directUpload]="false" [label]="t('account.photoChoose', 'Choose a photo')"
                             accept="image/*" (picked)="uploadPhoto($event)" />
            <!-- Only where there is a photo to take off. It asks before it acts, and it is a quiet button rather
                 than a warning: the picture comes back by choosing the same file again. -->
            @if (auth.user()?.avatarUrl) {
              <nx-button variant="ghost" size="md" [busy]="photoStatus() === 'removing'" (click)="removePhoto()">
                {{ removing() ? t('account.photoRemoveConfirm', 'Confirm removal') : t('account.photoRemove', 'Remove photo') }}
              </nx-button>
            }
            @if (photoStatus() === 'saving') { <p class="muted-on-dark" role="status">{{ t('common.saving', 'Saving') }}…</p> }
            @if (photoStatus() === 'saved') { <p class="notice" role="status">{{ t('account.photoSaved', 'Your photo has been saved.') }}</p> }
            @if (photoStatus() === 'removed') { <p class="notice" role="status">{{ t('account.photoRemoved', 'Your photo has been removed. Your initials show in its place.') }}</p> }
            @if (photoStatus() === 'error') { <p class="failure" role="alert">{{ photoError() }}</p> }
          </div>
        </div>
      </section>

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

      <!-- The number a reset code goes to. It is here, on the person's own screen, because they are the one who knows
           it; a person with no number still gets back in with the emailed link alone. -->
      <section class="panel">
        <h2 class="type-h2">{{ t('account.phoneTitle', 'Mobile number') }}</h2>
        <p class="muted-on-dark">{{ t('account.phoneLede', 'When you forget your password, the link comes by email and a six digit code comes to this number. Without one, the emailed link alone gets you back in.') }}</p>
        <form [formGroup]="phoneForm" (ngSubmit)="savePhone()" novalidate>
          <!-- The country sits in the field, so what will be dialled is never in doubt, and the API's own refusal
               of a number that is the wrong length for its country lands under the field rather than as a banner. -->
          <nx-phone-field id="account-phone" [label]="t('account.phone', 'Mobile number')"
            [value]="phoneForm.controls.phone.value"
            (valueChange)="phoneForm.controls.phone.setValue($event)"
            [error]="phoneRefusal()"
            [hint]="t('account.phoneHint', 'Pick the country, then type the number without its code. Leave it empty to remove it.')" />
          @if (phoneSaved()) { <p class="notice" role="status">{{ t('account.phoneSaved', 'Your mobile number has been saved.') }}</p> }
          @if (phoneFailure()) { <p class="failure" role="alert">{{ phoneFailure() }}</p> }
          <nx-button type="submit" [busy]="savingPhone()">{{ t('account.phoneSubmit', 'Save the number') }}</nx-button>
        </form>
      </section>
    </div>
  `,
  styleUrl: './admin-account.page.scss'
})
export class AdminAccountPage implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ApiService);
  private readonly language = inject(LanguageService);

  readonly auth = inject(AuthService);
  readonly saving = signal(false);
  readonly photoStatus = signal<'idle' | 'saving' | 'saved' | 'removing' | 'removed' | 'error'>('idle');
  readonly photoError = signal<string | null>(null);
  /** The remove control's second press: the first asks, the second does it. */
  readonly removing = signal(false);

  /**
   * The picture the uploader hands over once it has been cropped and turned. It goes to the endpoint the sales desk
   * already uses, and then the session is re-read so the new photo shows everywhere the person is named.
   */
  async uploadPhoto(file: File): Promise<void> {
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    this.removing.set(false);
    this.photoStatus.set('saving');
    this.photoError.set(null);
    try {
      await firstValueFrom(this.api.upload<{ avatarUrl: string }>('/api/me/avatar', form));
      await this.auth.restore();
      this.photoStatus.set('saved');
    } catch (error) {
      this.photoStatus.set('error');
      this.photoError.set((error as { error?: { detail?: string } })?.error?.detail ?? this.t('account.photoFailed', 'That photo could not be saved. Use a JPG, PNG or WebP image.'));
    }
  }

  /**
   * Taking the photo off. The API clears the address on the person and leaves the file where it is, so what comes
   * back is their initials everywhere the photo was: the session is re-read for the same reason the upload re-reads
   * it. Two presses, the way every other control here asks first, and the first press only arms the second.
   */
  async removePhoto(): Promise<void> {
    if (!this.removing()) {
      this.removing.set(true);
      return;
    }
    this.removing.set(false);
    this.photoStatus.set('removing');
    this.photoError.set(null);
    try {
      await firstValueFrom(this.api.delete<{ avatarUrl?: string | null }>('/api/me/avatar'));
      await this.auth.restore();
      this.photoStatus.set('removed');
    } catch {
      this.photoStatus.set('error');
      this.photoError.set(this.t('account.photoRemoveFailed', 'The photo was not removed. Try again.'));
    }
  }
  readonly changed = signal(false);
  readonly failure = signal<string | null>(null);
  readonly serverErrors = signal<Record<string, string>>({});
  readonly submitted = signal(false);

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly form = this.fb.nonNullable.group({
    currentPassword: ['', [Validators.required]],
    newPassword: ['', [Validators.required, Validators.minLength(8), Validators.maxLength(128), Validators.pattern(/[0-9]/)]],
    confirmPassword: ['', [Validators.required]]
  });

  readonly savingPhone = signal(false);
  readonly phoneSaved = signal(false);
  readonly phoneFailure = signal<string | null>(null);
  /** What the API said about the number itself, shown on the field rather than beside the form. */
  readonly phoneRefusal = signal<string | null>(null);
  readonly phoneForm = this.fb.nonNullable.group({ phone: [''] });

  async ngOnInit(): Promise<void> {
    // The number as the API holds it, so the field shows what is saved rather than an empty box.
    try {
      const me = await firstValueFrom(this.api.get<{ phoneNumber?: string | null }>('/api/auth/me'));
      if (me?.phoneNumber) this.phoneForm.controls.phone.setValue(me.phoneNumber);
    } catch {
      // A screen that cannot read the number still saves one; nothing here is worth a failure message.
    }
  }

  /**
   * Nothing is judged here. Whether a number is the right length for its country, and whether it belongs to that
   * country at all, is the API's rule; this screen sends what the field holds and shows what comes back.
   */
  async savePhone(): Promise<void> {
    this.phoneSaved.set(false);
    this.phoneFailure.set(null);
    this.phoneRefusal.set(null);
    this.savingPhone.set(true);
    try {
      const saved = await firstValueFrom(
        this.api.patch<{ phoneNumber: string | null }>('/api/auth/phone', { phone: this.phoneForm.controls.phone.value.trim() || null }));
      this.phoneForm.controls.phone.setValue(saved?.phoneNumber ?? '');
      this.phoneSaved.set(true);
    } catch (error) {
      const body = (error as HttpErrorResponse)?.error as RefusalBody | undefined;
      const refusal = refusalFor(body, 'phone', (key, fallback) => this.t(key, fallback), this.language.current());
      // A refusal of the number goes on the field; anything else (a dropped connection) stays a plain failure.
      if (refusal) this.phoneRefusal.set(refusal);
      else if (body?.detail) this.phoneRefusal.set(body.detail);
      else this.phoneFailure.set(this.t('account.phoneFailed', 'The number was not saved. Try again.'));
    } finally {
      this.savingPhone.set(false);
    }
  }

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
    // Every other form screen in the app does this and this one did not, so a refused save left a keyboard user on
    // the button with three alerts and nothing marked. focusFirstInvalid waits a turn for the marks to render.
    if (this.form.invalid) { focusFirstInvalid(this.host.nativeElement); return; }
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
