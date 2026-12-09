import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { LanguageService } from '../../core/language.service';
import { ContractPlaceholder, ContractPlaceholders, ContractTemplate } from '../../core/models';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxSection } from '../../shared/nx-section/nx-section';

/**
 * The workspace's own wording. The product ships none: this screen starts empty, lists the tokens that may be used,
 * and refuses a token that is not on that list, so a template cannot print a hole where a value belongs.
 */
@Component({
  selector: 'app-admin-contract-template',
  imports: [RouterLink, NxSection, NxButton],
  template: `
    <nx-section surface="dark" [tight]="true">
      <header class="head">
        <div>
          <p class="eyebrow">{{ t('contracts.eyebrow', 'BACK OFFICE') }}</p>
          <h1 class="type-display">{{ t('contracts.templateTitle', 'Contract wording') }}</h1>
          <p class="hint">{{ t('contracts.note', catalogue()?.note ?? 'Write the body of the contract in your own words.') }}</p>
        </div>
        <a class="link" routerLink="/admin/contracts">{{ t('contracts.back', 'All contracts') }}</a>
      </header>

      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
      @if (notice()) { <p class="notice" role="status">{{ notice() }}</p> }

      <div class="langs" role="group" [attr.aria-label]="t('contracts.language', 'Language of the paper')">
        @for (option of languages; track option.code) {
          <nx-button size="md" [variant]="lang() === option.code ? 'primary' : 'outline'"
                     [attr.aria-pressed]="lang() === option.code" (pressed)="use(option.code)">{{ option.label }}</nx-button>
        }
      </div>

      <div class="body">
        <div class="body__editor">
          <label class="label" [attr.for]="'template-' + lang()">{{ t('contracts.body', 'Contract body') }}</label>
          <textarea class="editor" [id]="'template-' + lang()" [attr.dir]="direction()" [rows]="18"
                    [value]="body()" (input)="body.set(value($event))"
                    [placeholder]="t('contracts.bodyPlaceholder', 'Write the body here and put a token where a value belongs.')"></textarea>
          <div class="body__actions">
            <nx-button size="lg" [busy]="saving()" (pressed)="save()">{{ t('contracts.saveBody', 'Save wording') }}</nx-button>
            @if (template()?.updatedAt) {
              <span class="hint">{{ t('contracts.savedAt', 'Last saved') }} {{ when(template()!.updatedAt!) }}</span>
            }
          </div>
        </div>

        <aside class="tokens" [attr.aria-label]="t('contracts.tokens', 'Placeholders')">
          <h2 class="group">{{ t('contracts.tokens', 'Placeholders') }}</h2>
          <p class="hint">{{ t('contracts.tokensHint', 'Click one to add it at the end of the body.') }}</p>
          <ul class="tokens__list">
            @for (item of items(); track item.key) {
              <li>
                <button class="token" type="button" (click)="insert(item)">
                  <code>{{ '{{' + item.key + '}}' }}</code>
                  <span>{{ t('contracts.token.' + item.key, item.label) }}</span>
                  <em>{{ item.sample }}</em>
                </button>
              </li>
            }
          </ul>
        </aside>
      </div>
    </nx-section>
  `,
  styleUrl: './admin-contract-template.page.scss'
})
export class AdminContractTemplatePage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly language = inject(LanguageService);

  /**
   * The paper starts in the reader's own language when the product prints contracts in it, and in English otherwise:
   * a paper can only be written in a language the workspace can print, so a reader working in Spanish or German
   * still gets a paper the server will accept.
   */
  readonly lang = signal(this.language.current() === 'ar' ? 'ar' : 'en');
  readonly body = signal('');
  readonly template = signal<ContractTemplate | null>(null);
  readonly catalogue = signal<ContractPlaceholders | null>(null);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  readonly languages = [{ code: 'en', label: 'English' }, { code: 'ar', label: 'العربية' }];
  readonly direction = computed(() => (this.lang() === 'ar' ? 'rtl' : 'ltr'));
  readonly items = computed<ContractPlaceholder[]>(() => this.catalogue()?.items ?? []);

  async ngOnInit(): Promise<void> {
    if (!this.auth.user()) await this.auth.restore();
    await this.load();
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  value(event: Event): string { return (event.target as HTMLTextAreaElement).value; }

  when(iso: string): string {
    return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));
  }

  insert(item: ContractPlaceholder): void {
    this.body.update(current => `${current}${current && !current.endsWith('\n') ? '\n' : ''}{{${item.key}}}`);
  }

  async use(code: string): Promise<void> {
    this.lang.set(code);
    await this.load();
  }

  async save(): Promise<void> {
    this.saving.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      const saved = await firstValueFrom(
        this.api.put<ContractTemplate>('/api/admin/contracts/template', { languageCode: this.lang(), body: this.body() }));
      this.template.set(saved);
      this.notice.set(this.t('contracts.bodySaved', 'Wording saved. Contracts printed from now on use it.'));
    } catch (failure) {
      const body = (failure as { error?: { errors?: Record<string, string[]>; detail?: string } })?.error;
      this.error.set(body?.errors?.['body']?.[0] ?? body?.detail ?? this.t('contracts.bodyFailed', 'That wording was not saved.'));
    } finally {
      this.saving.set(false);
    }
  }

  private async load(): Promise<void> {
    try {
      const [template, catalogue] = await Promise.all([
        firstValueFrom(this.api.get<ContractTemplate>('/api/admin/contracts/template', { lang: this.lang() })),
        firstValueFrom(this.api.get<ContractPlaceholders>('/api/admin/contracts/placeholders', { lang: this.lang() }))
      ]);
      this.template.set(template);
      this.catalogue.set(catalogue);
      this.body.set(template.body);
    } catch {
      this.error.set(this.t('contracts.templateFailed', 'The wording did not load.'));
    }
  }
}
