import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { LanguageService } from '../../core/language.service';
import { ContractDocument } from '../../core/models';
import { NxButton } from '../../shared/nx-button/nx-button';

/**
 * The paper. Everything above the sheet is screen furniture and disappears in the browser's own print dialog; what is
 * left is one A4 page in the direction the contract was written in. The text comes from the stored copy, so printing
 * it again next year shows the same words.
 *
 * Each line is laid out in the direction its own words call for, and each value the render dropped into a line sits in
 * its own <bdi>, so an English amount inside an Arabic sentence keeps its order instead of dragging the sentence
 * around it. The direction is decided where the copy is frozen, not guessed here from the page language.
 */
@Component({
  selector: 'app-contract-print',
  imports: [RouterLink, NxButton],
  template: `
    <div class="bar" [attr.dir]="'ltr'">
      <a class="bar__link" [routerLink]="['/admin/contracts', id()]">{{ t('contracts.backToContract', 'Back to the contract') }}</a>
      <div class="bar__actions">
        <div class="bar__langs" role="group" [attr.aria-label]="t('contracts.language', 'Language of the paper')">
          @for (option of languages; track option.code) {
            <nx-button size="md" [variant]="lang() === option.code ? 'primary' : 'outline'"
                       [attr.aria-pressed]="lang() === option.code" (pressed)="use(option.code)">{{ option.label }}</nx-button>
          }
        </div>
        <nx-button size="md" [busy]="loading()" (pressed)="print()">{{ t('contracts.print', 'Print') }}</nx-button>
        <nx-button size="md" variant="outline" [busy]="exporting()" (pressed)="exportPdf()">{{ t('contracts.pdf', 'Download PDF') }}</nx-button>
      </div>
    </div>

    @if (error()) { <p class="bar__error" role="alert">{{ error() }}</p> }

    @if (document(); as paper) {
      <article class="sheet" [attr.dir]="paper.direction" [attr.lang]="paper.languageCode">
        <header class="sheet__head">
          <p class="sheet__workspace">{{ workspace }}</p>
          <p class="sheet__reference">{{ paper.referenceNumber }}</p>
        </header>
        <h1 class="sheet__title">{{ paper.title }}</h1>
        <div class="sheet__body">
          @for (line of paper.sheet; track $index) {
            @if (line.parts.length === 0) {
              <div class="sheet__gap"></div>
            } @else {
              <p class="sheet__line" [attr.dir]="line.direction">@for (part of line.parts; track $index) {@if (part.isValue) {<bdi>{{ part.text }}</bdi>} @else {<span>{{ part.text }}</span>}}</p>
            }
          }
        </div>
        <footer class="sheet__foot">
          <span>{{ frozenLine(paper) }}</span>
          <span class="sheet__stamp" dir="ltr">{{ when(paper.createdAt) }}</span>
        </footer>
      </article>
    } @else if (loading()) {
      <p class="bar__loading">{{ t('common.loading', 'Loading') }}…</p>
    }
  `,
  styleUrl: './contract-print.page.scss'
})
export class ContractPrintPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly language = inject(LanguageService);
  private readonly route = inject(ActivatedRoute);

  readonly id = signal('');
  readonly lang = signal('en');
  readonly document = signal<ContractDocument | null>(null);
  readonly loading = signal(true);
  readonly exporting = signal(false);
  readonly error = signal<string | null>(null);
  readonly workspace = 'Enhance';

  readonly languages = [{ code: 'en', label: 'English' }, { code: 'ar', label: 'العربية' }];

  async ngOnInit(): Promise<void> {
    if (!this.auth.user()) await this.auth.restore();
    this.id.set(this.route.snapshot.paramMap.get('id') ?? '');
    const requested = this.route.snapshot.queryParamMap.get('lang');
    this.lang.set(requested ?? this.language.current());
    await this.load();
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  /** The foot of the sheet is part of the paper, so it is written in the paper's language, not the reader's. */
  frozenLine(paper: ContractDocument): string {
    return paper.languageCode === 'ar'
      ? `نسخة محفوظة · إصدار ${paper.contractVersion}`
      : `Frozen copy · version ${paper.contractVersion}`;
  }

  /**
   * The moment the copy was frozen, written the one way both this page and the PDF write it: a month name and digits,
   * so the paper in the drawer and the file that was mailed carry the same date in the same order.
   */
  when(iso: string): string {
    return new Intl.DateTimeFormat('en-GB',
      { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
      .format(new Date(iso))
      .replace(',', ' at');
  }

  async use(code: string): Promise<void> {
    this.lang.set(code);
    await this.load();
  }

  print(): void { window.print(); }

  async exportPdf(): Promise<void> {
    this.exporting.set(true);
    this.error.set(null);
    try {
      const blob = await firstValueFrom(this.api.download(`/api/admin/contracts/${this.id()}/pdf?lang=${this.lang()}`));
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${this.document()?.referenceNumber ?? 'contract'}-${this.lang()}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      this.error.set(this.t('contracts.pdfFailed', 'The PDF did not come back. Write the contract wording first, then try again.'));
    } finally {
      this.exporting.set(false);
    }
  }

  private async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const document = await firstValueFrom(
        this.api.post<ContractDocument>(`/api/admin/contracts/${this.id()}/documents`, { language: this.lang() }));
      this.document.set(document);
    } catch (failure) {
      const detail = (failure as { error?: { detail?: string } })?.error?.detail;
      this.error.set(detail ?? this.t('contracts.noBody', 'This workspace has no contract wording in this language yet.'));
      this.document.set(null);
    } finally {
      this.loading.set(false);
    }
  }
}
