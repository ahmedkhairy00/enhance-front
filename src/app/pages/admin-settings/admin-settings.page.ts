import { Component, OnInit, inject, signal } from '@angular/core';
import { ApiService } from '../../core/api.service';
import { LanguageService } from '../../core/language.service';
import { SiteSetting } from '../../core/models';
import { NxField } from '../../shared/nx-field/nx-field';
import { NxButton } from '../../shared/nx-button/nx-button';

interface Field { key: string; label: string; hint: string }

/**
 * The workspace's own details: the name the site prints and the contact details it shows. They were settings
 * with no screen, which left a changed phone number to a developer.
 */
@Component({
  selector: 'app-admin-settings',
  imports: [NxField, NxButton],
  template: `
    <div class="page">
      <header class="head">
        <p class="eyebrow">{{ t('settings.eyebrow', 'SITE') }}</p>
        <h1 class="type-h1">{{ t('settings.title', 'Your details') }}</h1>
        <p class="head__sub">{{ t('settings.sub', 'What the site prints about the business. Saved changes reach the live site on the next page load.') }}</p>
      </header>

      <section class="panel">
        <h2 class="type-h3">{{ t('settings.brand', 'Name') }}</h2>
        <div class="grid">
          @for (field of brandFields; track field.key) {
            <nx-field [id]="'setting-' + field.key" [label]="field.label" [hint]="field.hint"
              [value]="values()[field.key] ?? ''" (valueChange)="set(field.key, $event)" />
          }
        </div>
      </section>

      <section class="panel">
        <h2 class="type-h3">{{ t('settings.contact', 'Contact details') }}</h2>
        <div class="grid">
          @for (field of contactFields; track field.key) {
            <nx-field [id]="'setting-' + field.key" [label]="field.label" [hint]="field.hint"
              [value]="values()[field.key] ?? ''" (valueChange)="set(field.key, $event)" />
          }
        </div>
      </section>

      @if (extras().length) {
        <section class="panel">
          <h2 class="type-h3">{{ t('settings.other', 'Other settings') }}</h2>
          <p class="muted">{{ t('settings.otherHint', 'Settings this workspace already holds that the screen above does not name.') }}</p>
          <div class="grid">
            @for (setting of extras(); track setting.key) {
              <nx-field [id]="'setting-' + setting.key" [label]="setting.key" [hint]="setting.group"
                [value]="values()[setting.key] ?? ''" (valueChange)="set(setting.key, $event)" />
            }
          </div>
        </section>
      }

      <div class="actions">
        <nx-button [busy]="saving()" (pressed)="save()">{{ t('settings.save', 'Save details') }}</nx-button>
        @if (notice()) { <p class="notice" role="status">{{ notice() }}</p> }
      </div>
    </div>
  `,
  styleUrl: './admin-settings.page.scss'
})
export class AdminSettingsPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly language = inject(LanguageService);

  readonly values = signal<Record<string, string>>({});
  readonly extras = signal<SiteSetting[]>([]);
  readonly saving = signal(false);
  readonly notice = signal<string | null>(null);

  readonly brandFields: Field[] = [
    { key: 'brand.name', label: 'Site name', hint: 'The header, the footer and the browser tab.' },
    { key: 'brand.tagline', label: 'Tagline', hint: 'One line under the name, where the design has room for it.' },
    { key: 'brand.legalName', label: 'Registered name', hint: 'The name the business is registered under.' }
  ];

  readonly contactFields: Field[] = [
    { key: 'contact.email', label: 'Email', hint: 'Shown on the contact page.' },
    { key: 'contact.phone', label: 'Phone', hint: 'Shown on the contact page.' },
    { key: 'contact.whatsapp', label: 'WhatsApp number', hint: 'The number the WhatsApp button on your site opens, with the country code. Leave it empty and the button does not appear.' },
    { key: 'contact.address', label: 'Address', hint: 'Shown on the contact page.' },
    { key: 'contact.hours', label: 'Opening hours', hint: 'Shown on the contact page. Leave it empty rather than guessing.' }
  ];

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  async ngOnInit(): Promise<void> {
    try {
      const settings = await this.api.get<SiteSetting[]>('/api/admin/content/settings').toPromise() ?? [];
      const values: Record<string, string> = {};
      for (const setting of settings) values[setting.key] = setting.value;
      this.values.set(values);
      const known = new Set([...this.brandFields, ...this.contactFields].map(field => field.key));
      this.extras.set(settings.filter(setting => !known.has(setting.key)));
    } catch {
      this.notice.set(this.t('settings.loadFailed', 'The details could not be read just now.'));
    }
  }

  set(key: string, value: string): void {
    this.values.update(current => ({ ...current, [key]: value }));
    this.notice.set(null);
  }

  async save(): Promise<void> {
    this.saving.set(true);
    this.notice.set(null);
    try {
      const settings = Object.entries(this.values()).map(([key, value]) => ({ key, value }));
      await this.api.put('/api/admin/content/settings', { settings }).toPromise();
      this.notice.set(this.t('settings.saved', 'Saved. The site shows it on the next page load.'));
    } catch {
      this.notice.set(this.t('settings.saveFailed', 'That was not saved. Check the fields and try again.'));
    } finally {
      this.saving.set(false);
    }
  }
}
