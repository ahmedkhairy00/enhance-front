import { Component, DestroyRef, ElementRef, Injector, OnInit, afterNextRender, inject, signal, viewChild } from '@angular/core';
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
        @if (canFit()) {
          <nx-button size="md" variant="outline" (pressed)="toggleFit()">{{
            fitted() ? t('contracts.actualSize', 'Actual size') : t('contracts.fitWidth', 'Fit to width') }}</nx-button>
        }
        <nx-button size="md" [busy]="loading()" (pressed)="print()">{{ t('contracts.print', 'Print') }}</nx-button>
        <nx-button size="md" variant="outline" [busy]="exporting()" (pressed)="exportPdf()">{{ t('contracts.pdf', 'Download PDF') }}</nx-button>
      </div>
    </div>

    @if (error()) { <p class="bar__error" role="alert">{{ error() }}</p> }

    @if (document(); as paper) {
      <div class="paper" #paper>
        <article class="sheet" #sheet [attr.dir]="paper.direction" [attr.lang]="paper.languageCode">
          <header class="sheet__head">
            @if (logo()) {
              <img class="sheet__logo" [src]="logo()!" [alt]="workspace()" />
            }
            @if (workspace()) {
              <p class="sheet__workspace">{{ workspace() }}</p>
            }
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
      </div>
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
  /**
   * The company the buyer is dealing with, which is the workspace's own name - not the platform's. It arrives from
   * /api/public/tenant, the same answer the server uses for the PDF (WorkspaceNameAsync: the tenant's name, then the
   * brand setting, then the product's name), so the page and the file that is mailed never disagree about who issued
   * the contract. Empty until it arrives: a sheet with no name is better than one with the wrong name on it.
   */
  readonly workspace = signal('');
  readonly logo = signal<string | null>(null);

  readonly languages = [{ code: 'en', label: 'English' }, { code: 'ar', label: 'العربية' }];

  /**
   * The sheet is 210mm because that is the paper it prints on, and a phone has to be able to see all of it. Left at
   * its own size, the sheet widened the document to 794px, the layout viewport grew with it, and the phone showed the
   * left half of the contract with no way to pan to the right one - the page itself was not scrollable, the window was
   * simply too narrow for what was in it. So the sheet keeps its 210mm inside a container that scrolls sideways, and
   * on a window narrower than the sheet the whole page is scaled down to fit it, with a control to read it at its own
   * size. The scale is a screen decision only: printing resets it, so the paper that comes out is unchanged.
   */
  readonly fitted = signal(true);
  readonly canFit = signal(false);
  private readonly paper = viewChild<ElementRef<HTMLElement>>('paper');
  private readonly sheetEl = viewChild<ElementRef<HTMLElement>>('sheet');
  private readonly injector = inject(Injector);

  constructor() {
    const onResize = () => this.applyFit();
    addEventListener('resize', onResize);
    inject(DestroyRef).onDestroy(() => removeEventListener('resize', onResize));
  }

  /** Fit the whole page in the window, or read it at its own size and pan. */
  toggleFit(): void {
    this.fitted.update(fitted => !fitted);
    this.applyFit();
  }

  private applyFit(): void {
    const paper = this.paper()?.nativeElement;
    const sheet = this.sheetEl()?.nativeElement;
    if (!paper || !sheet) return;
    const style = getComputedStyle(paper);
    const available = paper.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    // Measured at its own size, because the fitted width is the thing being worked out.
    sheet.style.setProperty('--paper-zoom', '1');
    const natural = sheet.getBoundingClientRect().width;
    if (!natural || available <= 0) return;
    const scale = Math.min(1, available / natural);
    this.canFit.set(scale < 0.999);
    sheet.style.setProperty('--paper-zoom', String(this.fitted() ? scale : 1));
  }

  async ngOnInit(): Promise<void> {
    if (!this.auth.user()) await this.auth.restore();
    this.id.set(this.route.snapshot.paramMap.get('id') ?? '');
    const requested = this.route.snapshot.queryParamMap.get('lang');
    this.lang.set(requested ?? this.language.current());
    await Promise.all([this.load(), this.loadWorkspace()]);
  }

  /** Who issued this paper. A failure here leaves the head as it was rather than failing the sheet. */
  private async loadWorkspace(): Promise<void> {
    try {
      const profile = await firstValueFrom(this.api.get<{ name?: string | null; logoUrl?: string | null }>('/api/public/tenant'));
      const name = (profile?.name ?? '').trim();
      if (name) this.workspace.set(name);
      if (profile?.logoUrl) this.logo.set(profile.logoUrl);
    } catch (failure) {
      // The paper still prints, but a failed read would quietly put the product's name back on a customer's contract -
      // the defect this page was fixed for. So it says so, once, and only in the console: nobody is meant to read it
      // on the sheet, and a warning that reaches the page would be worse than the fallback.
      console.warn('contract print: the workspace profile did not load, so the sheet head falls back', failure);
      if (!this.workspace()) this.workspace.set('Enhance');
    }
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
      // The sheet is in the view now, so it can be measured: after the render that draws it, never before.
      afterNextRender(() => this.applyFit(), { injector: this.injector });
    } catch (failure) {
      const detail = (failure as { error?: { detail?: string } })?.error?.detail;
      this.error.set(detail ?? this.t('contracts.noBody', 'This workspace has no contract wording in this language yet.'));
      this.document.set(null);
    } finally {
      this.loading.set(false);
    }
  }
}
