import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, input, model, signal, viewChild } from '@angular/core';
import { LanguageService } from '../../core/language.service';
import { DIAL_COUNTRIES } from '../../core/dial-countries';

interface Row { iso: string; dial: string; name: string; nameEn: string; }

/**
 * A phone number with its country beside it. The country's dialling code sits in the field itself, so what will be
 * dialled is never in doubt, and the list is the whole world with a search over the name and the code.
 *
 * The number is handed on with its code already on the front, because that is the one form the API stores. Nothing
 * here decides whether a number is long enough for its country: the API owns that rule, and when it refuses one its
 * own message is shown under the field.
 *
 * A code typed by hand is offered as its own row, so a country newer than the shipped list is not a dead end.
 */
@Component({
  selector: 'nx-phone-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="phone" [class.phone--invalid]="!!error()">
      @if (label()) {
        <label class="phone__label" [attr.for]="id()">{{ label() }}@if (required()) { <span aria-hidden="true"> *</span> }</label>
      }
      <div class="phone__box">
        <button type="button" class="phone__code" [attr.aria-label]="t('phone.pick', 'Country code') + ': ' + dial()"
          [attr.aria-expanded]="open()" aria-haspopup="listbox" (click)="toggle()">
          <span class="phone__dial" dir="ltr">{{ dial() }}</span>
          <span class="phone__chevron" aria-hidden="true"></span>
        </button>
        <input class="phone__input" [id]="id()" type="tel" dir="ltr" autocomplete="tel-national"
          [value]="digits()" [attr.aria-invalid]="!!error()" [attr.aria-describedby]="error() ? id() + '-error' : (hint() ? id() + '-hint' : null)"
          [attr.aria-required]="required()" [placeholder]="t('phone.number', '100 000 0000')"
          (input)="onDigits($any($event.target).value)" />
      </div>

      @if (open()) {
        <div class="phone__panel" role="dialog" [attr.aria-label]="t('phone.list', 'Countries')">
          <input class="phone__search" #search type="search" autocomplete="off" [value]="query()"
            [attr.placeholder]="t('phone.search', 'Search for a country or a code')"
            [attr.aria-label]="t('phone.search', 'Search for a country or a code')"
            (input)="query.set($any($event.target).value)" (keydown.escape)="close()" />
          <ul class="phone__list" role="listbox">
            @if (manualCode(); as code) {
              <li>
                <button type="button" class="phone__option phone__option--manual" role="option" [attr.aria-selected]="false"
                  (click)="chooseDial(code)">
                  <span class="phone__name">{{ t('phone.useCode', 'Use this code') }}</span>
                  <span class="phone__codeText" dir="ltr">{{ code }}</span>
                </button>
              </li>
            }
            @for (row of matches(); track row.iso) {
              <li>
                <button type="button" class="phone__option" role="option" [attr.aria-selected]="row.dial === dial()"
                  (click)="choose(row)">
                  <img class="phone__flag" [src]="flagSrc(row.iso)" alt="" width="20" height="15"
                    loading="lazy" decoding="async" (error)="flagFailed($event)" />
                  <span class="phone__name">{{ row.name }}</span>
                  <span class="phone__codeText" dir="ltr">{{ row.dial }}</span>
                </button>
              </li>
            }
            @if (!matches().length && !manualCode()) {
              <li class="phone__empty">{{ t('phone.none', 'No country matches that.') }}</li>
            }
          </ul>
        </div>
      }

      @if (error()) { <p class="phone__error" [id]="id() + '-error'" role="alert">{{ error() }}</p> }
      @else if (hint()) { <p class="phone__hint" [id]="id() + '-hint'">{{ hint() }}</p> }
    </div>
  `,
  styleUrl: './nx-phone-field.scss',
})
export class NxPhoneField {
  private readonly language = inject(LanguageService);
  private readonly searchBox = viewChild<ElementRef<HTMLInputElement>>('search');

  readonly id = input('phone');
  readonly label = input('');
  readonly hint = input('');
  readonly error = input<string | null>(null);
  readonly required = input(false);
  readonly value = model('');

  /** Egypt first, selected until somebody picks another country. */
  readonly dial = signal('+20');
  readonly digits = signal('');
  readonly open = signal(false);
  readonly query = signal('');

  private readonly names = computed<Row[]>(() => {
    const locale = this.language.current() || 'en';
    let display: Intl.DisplayNames | null = null;
    let english: Intl.DisplayNames | null = null;
    try { display = new Intl.DisplayNames([locale], { type: 'region' }); } catch { display = null; }
    try { english = new Intl.DisplayNames(['en'], { type: 'region' }); } catch { english = null; }
    const rows = DIAL_COUNTRIES.map(c => ({
      iso: c.iso, dial: c.dial,
      name: display?.of(c.iso) ?? c.iso,
      // Kept only to search with, so somebody reading Arabic can still type "Egypt" and find مصر.
      nameEn: english?.of(c.iso) ?? c.iso,
    }));
    const egypt = rows.filter(r => r.iso === 'EG');
    const rest = rows.filter(r => r.iso !== 'EG').sort((a, b) => a.name.localeCompare(b.name, locale));
    return [...egypt, ...rest];
  });

  readonly matches = computed<Row[]>(() => {
    const q = this.query().trim().toLowerCase();
    if (!q) return this.names();
    return this.names().filter(r =>
      r.name.toLowerCase().includes(q) || r.nameEn.toLowerCase().includes(q) ||
      r.iso.toLowerCase().includes(q) || r.dial.replace('+', '').startsWith(q.replace('+', '')));
  });

  /** A code typed by hand, offered only when the search looks like one and is not already in the list. */
  readonly manualCode = computed<string | null>(() => {
    const raw = this.query().trim();
    if (!/^\+?\d{1,4}$/.test(raw)) return null;
    const code = raw.startsWith('+') ? raw : '+' + raw;
    return this.names().some(r => r.dial === code) ? null : code;
  });

  constructor() {
    effect(() => {
      const incoming = this.value();
      if (!incoming) { this.digits.set(''); return; }
      const parsed = this.split(incoming);
      this.dial.set(parsed.dial);
      this.digits.set(parsed.digits);
    });
  }

  private split(raw: string): { dial: string; digits: string } {
    const clean = raw.replace(/[\s\-()]/g, '');
    if (!clean.startsWith('+')) return { dial: this.dial(), digits: clean.replace(/\D/g, '') };
    const known = [...DIAL_COUNTRIES.map(c => c.dial)].sort((a, b) => b.length - a.length);
    const hit = known.find(code => clean.startsWith(code));
    return hit ? { dial: hit, digits: clean.slice(hit.length) } : { dial: this.dial(), digits: clean.replace(/\D/g, '') };
  }

  toggle(): void {
    this.open.set(!this.open());
    if (this.open()) {
      this.query.set('');
      setTimeout(() => this.searchBox()?.nativeElement.focus(), 0);
    }
  }

  close(): void { this.open.set(false); }

  choose(row: Row): void {
    this.dial.set(row.dial);
    this.close();
    this.emit();
  }

  chooseDial(code: string): void {
    this.dial.set(code);
    this.close();
    this.emit();
  }

  onDigits(raw: string): void {
    this.digits.set(raw.replace(/[^\d\s]/g, ''));
    this.emit();
  }

  /** The one form the API stores: the dialling code, then the digits with no spaces. */
  private emit(): void {
    const digits = this.digits().replace(/\D/g, '');
    this.value.set(digits ? `${this.dial()}${digits}` : '');
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  flagSrc(iso: string): string { return flagSrc(iso); }

  /** A code the set has no file for keeps a neutral placeholder instead of a broken image. */
  flagFailed(event: Event): void {
    const img = event.target as HTMLImageElement | null;
    if (img && !img.src.endsWith(FLAG_FALLBACK)) img.src = FLAG_FALLBACK;
  }
}

/**
 * Each country's flag is its own small SVG, served from our own origin under /flags and named by its ISO code. It is
 * loaded only when the list opens and only for the rows in view, so the console's first paint never waits for it and
 * nothing is fetched from a third party. A code the set does not carry draws a neutral placeholder rather than an
 * empty box.
 */
const FLAG_FALLBACK = 'flags/_none.svg';

function flagSrc(iso: string): string {
  const code = (iso ?? '').toLowerCase();
  return /^[a-z]{2}$/.test(code) ? `flags/${code}.svg` : FLAG_FALLBACK;
}

