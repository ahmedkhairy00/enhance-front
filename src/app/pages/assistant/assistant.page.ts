import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { LanguageService } from '../../core/language.service';
import { AssistantContext, MatchItem, MatchLocation, MatchResult } from '../../core/models';
import { NxField } from '../../shared/nx-field/nx-field';
import { NxButton } from '../../shared/nx-button/nx-button';
import { LeadForm } from '../../shared/lead-form/lead-form';

type Step = 'location' | 'budget' | 'beds' | 'readiness' | 'results' | 'contact';
interface Line { from: 'you' | 'assistant'; text: string }

/**
 * The site assistant. It asks four questions, answers with real published stock through /api/match,
 * then hands the visitor to the enquiry form with the whole conversation attached to the lead.
 * Every price it shows comes from the API; nothing is computed or invented here.
 *
 * Two behaviours are defaults, not decisions, so his answer changes a value and not the code:
 *  - booking: 'handover' (the advisor arranges the viewing; the assistant never books a slot).
 *  - equal matches: all of them are shown, closest to the stated budget first, and the visitor picks.
 */
@Component({
  selector: 'app-assistant',
  imports: [ReactiveFormsModule, DecimalPipe, NxField, NxButton, LeadForm],
  template: `
    <section class="ask">
      <p class="ask__eyebrow">{{ t('assistant.eyebrow', 'Private search') }}</p>
      <h1 class="ask__title">{{ t('assistant.title', 'Tell us what you are looking for') }}</h1>
      <p class="ask__lede">{{ t('assistant.lede', 'Four questions, then what actually exists right now. No account, no phone call.') }}</p>

      <div class="ask__panel">
        @if (log().length) {
          <ol class="ask__log" aria-live="polite">
            @for (line of log(); track $index) {
              <li class="ask__line" [class.ask__line--you]="line.from === 'you'">{{ line.text }}</li>
            }
          </ol>
        }

        @switch (step()) {
          @case ('location') {
            <form class="ask__form" [formGroup]="form" (ngSubmit)="answerLocation()" novalidate>
              <nx-field id="ask-location" [label]="t('assistant.location', 'Where are you looking?')" formControlName="location"
                [hint]="t('assistant.locationHint', 'A city, a district or a project name.')" />
              <nx-button type="submit" size="lg">{{ t('assistant.continue', 'Continue') }}</nx-button>
            </form>
            @if (locations().length) {
              <div class="ask__chips">
                @for (place of locations(); track place.city) {
                  <button type="button" class="chip" (click)="pickLocation(place.city)">
                    {{ place.city }} · {{ place.from | number: '1.0-0' }}–{{ place.to | number: '1.0-0' }}
                  </button>
                }
              </div>
            }
          }
          @case ('budget') {
            <form class="ask__form" [formGroup]="form" (ngSubmit)="answerBudget()" novalidate>
              <nx-field id="ask-budget" type="number" [label]="t('assistant.budget', 'What is your budget?')" formControlName="budget"
                [hint]="budgetHint()" />
              <nx-button type="submit" size="lg">{{ t('assistant.continue', 'Continue') }}</nx-button>
            </form>
          }
          @case ('beds') {
            <p class="ask__question">{{ t('assistant.beds', 'How many bedrooms?') }}</p>
            <div class="ask__chips">
              @for (n of bedOptions; track n) {
                <button type="button" class="chip" (click)="pickBeds(n)">{{ n }} {{ t('assistant.bedrooms', 'bedrooms') }}</button>
              }
              <button type="button" class="chip" (click)="pickBeds(null)">{{ t('assistant.any', 'Any') }}</button>
            </div>
          }
          @case ('readiness') {
            <p class="ask__question">{{ t('assistant.readiness', 'Ready to move, or off-plan?') }}</p>
            <div class="ask__chips">
              <button type="button" class="chip" (click)="pickReadiness('ready')">{{ t('assistant.ready', 'Ready') }}</button>
              <button type="button" class="chip" (click)="pickReadiness('offplan')">{{ t('assistant.offplan', 'Off-plan') }}</button>
              <button type="button" class="chip" (click)="pickReadiness(null)">{{ t('assistant.either', 'Either') }}</button>
            </div>
          }
          @case ('results') {
            <div class="ask__results">
              @if (result()?.matches?.length) {
                <p class="ask__question">{{ t('assistant.found', 'This is what is available right now:') }}</p>
                <ul class="ask__list">
                  @for (item of sortedMatches(); track item.propertyId) {
                    <li class="match">
                      <div class="match__head">
                        <h2 class="match__title">{{ item.title }}</h2>
                        <p class="match__price">{{ item.price | number: '1.0-0' }} {{ item.currency }}</p>
                      </div>
                      <p class="match__meta">
                        {{ item.district }}, {{ item.city }} · {{ item.bedrooms }} {{ t('assistant.bedrooms', 'bedrooms') }} ·
                        {{ item.areaSqm | number: '1.0-0' }} m²
                        @if (item.projectName) { · {{ item.projectName }} }
                      </p>
                      <nx-button size="md" variant="outline" (click)="askAbout(item)">{{ t('assistant.askAbout', 'Ask about this one') }}</nx-button>
                    </li>
                  }
                </ul>
              } @else if (result()?.nearest) {
                <p class="ask__question">{{ nearestSentence() }}</p>
                <nx-button size="md" variant="outline" (click)="askAbout(result()!.nearest!)">{{ t('assistant.askNearest', 'Ask about the closest one') }}</nx-button>
              } @else {
                <p class="ask__question">{{ t('assistant.nothing', 'Nothing in that selection right now. An advisor can tell you what is coming.') }}</p>
              }
              <button type="button" class="ask__restart" (click)="restart()">{{ t('assistant.restart', 'Start again') }}</button>
            </div>
          }
          @case ('contact') {
            <app-lead-form
              [projectId]="selected()?.projectId ?? null"
              [preferredPropertyTitle]="selected()?.title ?? null"
              [assistantContext]="context()" />
          }
        }
      </div>
    </section>
  `,
  styleUrl: './assistant.page.scss'
})
export class AssistantPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly language = inject(LanguageService);
  private readonly fb = inject(FormBuilder);

  readonly step = signal<Step>('location');
  readonly log = signal<Line[]>([]);
  readonly locations = signal<MatchLocation[]>([]);
  readonly result = signal<MatchResult | null>(null);
  readonly selected = signal<MatchItem | null>(null);
  readonly bedOptions = [1, 2, 3, 4, 5];

  readonly form = this.fb.group({
    location: [''],
    budget: [null as number | null]
  });

  /** The transcript travels with the lead, so the salesperson reads the visitor's own words in order. */
  readonly context = computed<AssistantContext>(() => {
    const value = this.form.value;
    return {
      budget: value.budget ?? null,
      currency: 'EGP',
      location: value.location || null,
      beds: this.beds(),
      readiness: this.readiness(),
      preferredPropertyTitle: this.selected()?.title ?? null,
      transcript: this.log().map(line => `${line.from === 'you' ? 'Visitor' : 'Assistant'}: ${line.text}`)
    };
  });

  private readonly beds = signal<number | null>(null);
  private readonly readiness = signal<string | null>(null);

  async ngOnInit(): Promise<void> {
    try {
      const stock = await firstValueFrom(this.api.get<MatchResult>('/api/match'));
      this.locations.set((stock.locations ?? []).slice(0, 5));
    } catch {
      this.locations.set([]);
    }
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  budgetHint(): string {
    const range = this.rangeFor(this.form.value.location);
    return range
      ? this.t('assistant.budgetHint', 'In ') + `${range.city}: ${range.from.toLocaleString()} – ${range.to.toLocaleString()}`
      : this.t('assistant.budgetHintAny', 'Any amount, in EGP.');
  }

  sortedMatches(): MatchItem[] {
    const budget = this.form.value.budget;
    const items = this.result()?.matches ?? [];
    if (!budget) return items;
    // Equal matches: closest to the stated budget first, all of them shown so the visitor chooses.
    return [...items].sort((a, b) => Math.abs(a.price - budget) - Math.abs(b.price - budget));
  }

  nearestSentence(): string {
    const nearest = this.result()?.nearest;
    const gap = this.result()?.nearestGapPercent;
    if (!nearest) return '';
    const price = `${nearest.price.toLocaleString()} ${nearest.currency}`;
    const where = `${nearest.district}, ${nearest.city}`;
    if (gap === null || gap === undefined) return `${nearest.title} in ${where} at ${price}.`;
    const direction = gap > 0
      ? this.t('assistant.above', '% above your budget')
      : this.t('assistant.below', '% below your budget');
    return `${this.t('assistant.closest', 'The closest is')} ${nearest.title} ${this.t('assistant.in', 'in')} ${where} ` +
      `${this.t('assistant.at', 'at')} ${price}, ${Math.abs(gap)}${direction}.`;
  }

  pickLocation(city: string): void { this.form.patchValue({ location: city }); this.answerLocation(); }

  answerLocation(): void {
    const value = (this.form.value.location ?? '').trim();
    this.log.update(lines => [...lines, { from: 'you', text: value || this.t('assistant.anywhere', 'Anywhere') }]);
    this.step.set('budget');
  }

  answerBudget(): void {
    const raw = this.form.value.budget;
    const budget = typeof raw === 'number' ? raw : Number(raw);
    const value = Number.isFinite(budget) && budget > 0 ? budget : null;
    this.form.patchValue({ budget: value });
    this.log.update(lines => [...lines, {
      from: 'you',
      text: value ? `${value.toLocaleString()} EGP` : this.t('assistant.noBudget', 'No fixed budget')
    }]);
    this.step.set('beds');
  }

  pickBeds(beds: number | null): void {
    this.beds.set(beds);
    this.log.update(lines => [...lines, { from: 'you', text: beds ? `${beds} ${this.t('assistant.bedrooms', 'bedrooms')}` : this.t('assistant.any', 'Any') }]);
    this.step.set('readiness');
  }

  async pickReadiness(readiness: string | null): Promise<void> {
    this.readiness.set(readiness);
    const label = readiness === 'ready' ? this.t('assistant.ready', 'Ready') : readiness === 'offplan' ? this.t('assistant.offplan', 'Off-plan') : this.t('assistant.either', 'Either');
    this.log.update(lines => [...lines, { from: 'you', text: label }]);
    this.step.set('results');
    await this.search();
  }

  private async search(): Promise<void> {
    const value = this.form.value;
    try {
      const result = await firstValueFrom(this.api.get<MatchResult>('/api/match', {
        location: value.location || null,
        budget: value.budget ?? null,
        beds: this.beds(),
        readiness: this.readiness()
      }));
      this.result.set(result);
    } catch {
      this.result.set(null);
    }
  }

  askAbout(item: MatchItem): void {
    this.selected.set(item);
    this.log.update(lines => [...lines, { from: 'you', text: `${this.t('assistant.interested', 'I am interested in')} ${item.title}` }]);
    this.step.set('contact');
  }

  restart(): void {
    this.form.reset();
    this.beds.set(null);
    this.readiness.set(null);
    this.selected.set(null);
    this.result.set(null);
    this.log.set([]);
    this.step.set('location');
  }

  private rangeFor(location: string | null | undefined): MatchLocation | null {
    if (!location) return null;
    const needle = location.trim().toLowerCase();
    return this.locations().find(place => place.city.toLowerCase() === needle) ?? null;
  }
}
