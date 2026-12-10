import { Component, DestroyRef, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { RoleLabels } from '../../core/role-label';
import { AuthService } from '../../core/auth.service';
import { PermissionsService } from '../../core/permissions.service';
import { LanguageService } from '../../core/language.service';
import { AdminOverview, MapPoint, Reports } from '../../core/models';

interface Bar { label: string; leads: number; closed: number; x1: number; x2: number; y1: number; y2: number; w: number; cx: number }

/**
 * The back office landing screen: the numbers that tell you how the workspace is doing today, then the
 * map of where the stock is. Everything on it is measured from the API; nothing is filled in when the
 * workspace is empty.
 */
@Component({
  selector: 'app-admin-dashboard',
  imports: [DatePipe, DecimalPipe, RouterLink],
  template: `
    <div class="page">
      <header class="head">
        <div>
          <p class="eyebrow">{{ t('dash.eyebrow', 'BACK OFFICE') }}</p>
          <h1 class="type-h1">{{ t('dash.title', 'Today at a glance') }}</h1>
          <p class="head__sub">
            {{ overview()?.tenant || t('dash.workspace', 'Workspace') }}
            @if (auth.workspace()?.slug; as slug) {
              · <a class="head__site" [href]="'/s/' + slug" target="_blank" rel="noopener">{{ t('dash.yourSite', 'Your site') }}: /s/{{ slug }}</a>
            }
            @if (auth.user()?.fullName) { · {{ auth.user()?.fullName }} }
            · {{ today | date: 'd MMM y' }}
          </p>
        </div>
      </header>

      @if (error()) {
        <p class="notice notice--error" role="status">{{ error() }}</p>
      }

      @if (reports(); as r) {
        <section class="kpis" [attr.aria-label]="t('dash.kpis', 'Key figures')">
          @for (kpi of kpis(); track kpi.key) {
            <article class="kpi">
              <span class="kpi__icon" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.5">
                  @switch (kpi.key) {
                    @case ('soldValue') { <path d="M3 17l5-5 3 3 4-6 6 6" /><path d="M3 21h18" /> }
                    @case ('pipelineValue') { <rect x="3" y="12" width="4" height="8" /><rect x="10" y="7" width="4" height="13" /><rect x="17" y="3" width="4" height="17" /> }
                    @case ('leads') { <path d="M4 5h16v11H8l-4 4z" /> }
                    @case ('conversion') { <path d="M4 20L20 4" /><circle cx="7" cy="7" r="2.5" /><circle cx="17" cy="17" r="2.5" /> }
                    @case ('properties') { <path d="M3 11l9-7 9 7" /><path d="M6 10v10h12V10" /> }
                    @case ('avgPrice') { <circle cx="12" cy="12" r="8" /><path d="M12 8v8M9.5 10h4a1.5 1.5 0 010 3h-3a1.5 1.5 0 000 3h4" /> }
                    @default { <circle cx="9" cy="8" r="3" /><path d="M3 20c0-3.3 2.7-5 6-5s6 1.7 6 5" /><path d="M16 8h5M18.5 5.5v5" /> }
                  }
                </svg>
              </span>
              <p class="kpi__label">{{ kpi.label }}</p>
              <p class="kpi__value">{{ kpi.value }}</p>
              @if (kpi.hint) { <p class="kpi__hint">{{ kpi.hint }}</p> }
            </article>
          }
        </section>

        @if (personal()) {
          @if (compareLine(); as line) { <p class="compare">{{ line }}</p> }
          <section class="card" [attr.aria-label]="t('dash.needsLook', 'Needs a look')">
            <header class="card__head">
              <h2 class="type-h3">{{ t('dash.needsLook', 'Needs a look') }}</h2>
              @if (newLeads()) {
                <a class="head__site" routerLink="/admin/backoffice" fragment="leads">{{ t('dash.needsLook.open', 'Open the board') }}</a>
              }
            </header>
            @if (attention().length) {
              <ul class="rows">
                @for (row of attention(); track row.key) {
                  <li class="rows__item">
                    <span class="rows__name">{{ row.label }}</span>
                    <span class="rows__meta">{{ row.hint }}</span>
                    <span class="rows__value">{{ row.count }}</span>
                  </li>
                }
              </ul>
            } @else {
              <p class="empty">{{ t('dash.needsLook.none', 'Nothing needs a look today.') }}</p>
            }
          </section>
        }

        <div class="grid">
          <section class="card" [attr.aria-label]="t('dash.leadsByMonth', 'Enquiries by month')">
            <header class="card__head">
              <h2 class="type-h3">{{ t('dash.leadsByMonth', 'Enquiries by month') }}</h2>
              <span class="legend">
                <span class="legend__dot legend__dot--leads"></span>{{ t('dash.enquiries', 'Enquiries') }}
                <span class="legend__dot legend__dot--closed"></span>{{ t('dash.closed', 'Closed') }}
              </span>
            </header>
            @if (bars().length) {
              <svg class="chart" viewBox="0 0 300 120" role="img" [attr.aria-label]="t('dash.leadsByMonth', 'Enquiries by month')">
                <line class="chart__axis" x1="0" y1="96" x2="300" y2="96" />
                @for (bar of bars(); track bar.label) {
                  <rect class="chart__bar chart__bar--leads" [attr.x]="bar.x1" [attr.y]="bar.y1" [attr.width]="bar.w" [attr.height]="96 - bar.y1" />
                  <rect class="chart__bar chart__bar--closed" [attr.x]="bar.x2" [attr.y]="bar.y2" [attr.width]="bar.w" [attr.height]="96 - bar.y2" />
                  <text class="chart__label" [attr.x]="bar.cx" y="112" text-anchor="middle">{{ bar.label }}</text>
                  <title>{{ bar.label }}: {{ bar.leads }} / {{ bar.closed }}</title>
                }
              </svg>
            } @else {
              <p class="empty">{{ t('dash.noMonths', 'No enquiries have come in yet. The chart fills as they arrive.') }}</p>
            }
          </section>

          <section class="card" [attr.aria-label]="t('dash.pipeline', 'Enquiries by status')">
            <header class="card__head">
              <h2 class="type-h3">{{ t('dash.pipeline', 'Enquiries by status') }}</h2>
            </header>
            @if (totalLeads() > 0) {
              <ul class="bars">
                @for (row of pipeline(); track row.label) {
                  <li class="bars__row">
                    <span class="bars__label">{{ row.label }}</span>
                    <span class="bars__track"><span class="bars__fill" [style.width.%]="row.pct"></span></span>
                    <span class="bars__value">{{ row.count }}</span>
                  </li>
                }
              </ul>
            } @else {
              <p class="empty">{{ t('dash.noPipeline', 'No enquiries yet, so every status is empty.') }}</p>
            }
          </section>

          <section class="card" [attr.aria-label]="t('dash.bestSelling', 'Best-selling properties')">
            <header class="card__head">
              <h2 class="type-h3">{{ t('dash.bestSelling', 'Best-selling properties') }}</h2>
            </header>
            @if (r.bestSelling.length) {
              <ul class="rows">
                @for (row of r.bestSelling; track row.id) {
                  <li class="rows__item">
                    <span class="rows__name">{{ row.title }}</span>
                    <span class="rows__meta">{{ row.city }} · {{ propertyStatus(row.status) }}</span>
                    <span class="rows__value">{{ row.leads }} {{ t('dash.leadsShort', 'enquiries') }}</span>
                  </li>
                }
              </ul>
            } @else {
              <p class="empty">{{ t('dash.noProperties', 'No published properties yet. Add one and it appears here with its enquiries.') }}</p>
            }
          </section>

          <section class="card" [attr.aria-label]="t('dash.leaderboard', 'Broker leaderboard')">
            <header class="card__head">
              <h2 class="type-h3">{{ t('dash.leaderboard', 'Broker leaderboard') }}</h2>
            </header>
            @if (r.leaderboard.length) {
              <ol class="rows">
                @for (row of r.leaderboard; track row.id; let i = $index) {
                  <li class="rows__item">
                    <span class="rows__rank">{{ i + 1 }}</span>
                    <span class="rows__name">{{ row.name }}</span>
                    <span class="rows__meta">{{ roleLabels.one(row.role) }} · {{ row.properties }} {{ t('dash.listings', 'listings') }}</span>
                    <span class="rows__value">{{ row.closedValue | number: '1.0-0' }}</span>
                  </li>
                }
              </ol>
            } @else {
              <p class="empty">{{ t('dash.noBrokers', 'No sales are recorded yet, so the ranking is empty.') }}</p>
            }
          </section>
        </div>

        <section class="card card--map" [attr.aria-label]="t('dash.map', 'Where the stock is')">
          <header class="card__head">
            <h2 class="type-h3">{{ t('dash.map', 'Where the stock is') }}</h2>
            <span class="card__count">{{ mapPoints().length }} {{ t('dash.points', 'points') }}</span>
          </header>
          @if (cities().length) {
            <div class="chips" role="group" [attr.aria-label]="t('dash.cityFilter', 'Filter by city')">
              <button class="chip" type="button" [class.is-on]="city() === null" (click)="pickCity(null)">{{ t('dash.allCities', 'All cities') }}</button>
              @for (name of cities(); track name) {
                <button class="chip" type="button" [class.is-on]="city() === name" (click)="pickCity(name)">{{ name }}</button>
              }
            </div>
          }
          <div class="map nx-map" #mapHost dir="ltr" [class.map--empty]="!mapPoints().length"></div>
          @if (!mapPoints().length) {
            <p class="empty">{{ t('dash.noMap', 'No project or property has a location yet. Save coordinates on a record and it appears here.') }}</p>
          } @else {
            <p class="card__foot">
              <span class="legend__dot legend__dot--exact"></span>{{ t('dash.exact', 'Saved coordinates') }}
              <span class="legend__dot legend__dot--approx"></span>{{ t('dash.approx', 'District centre, no coordinates saved') }}
            </p>
          }
        </section>
      } @else if (!error()) {
        <p class="empty">{{ t('dash.loading', 'Reading the workspace…') }}</p>
      }
    </div>
  `,
  styleUrl: './admin-dashboard.page.scss'
})
export class AdminDashboardPage {
  private readonly api = inject(ApiService);
  private readonly language = inject(LanguageService);
  readonly roleLabels = inject(RoleLabels);
  readonly auth = inject(AuthService);
  private readonly permissions = inject(PermissionsService);
  private readonly mapHost = viewChild<ElementRef<HTMLDivElement>>('mapHost');

  readonly reports = signal<Reports | null>(null);
  readonly overview = signal<AdminOverview | null>(null);
  readonly error = signal<string | null>(null);
  readonly city = signal<string | null>(null);
  readonly today = new Date();

  private layer: any = null;
  private map: any = null;

  constructor() {
    // The figures are picked by what the API allows, so the answer has to be in hand before the first call: asked any
    // earlier, both routes look refused and the panel shows an error on a screen the person is allowed to open.
    void (async () => {
      await this.permissions.load();
      await this.load();
    })();
    effect(() => {
      const host = this.mapHost()?.nativeElement;
      const points = this.mapPoints();
      if (!host) return;
      void this.drawMap(host, points);
    });
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  /** The server labels its figures in English; the screen says them in the reader's language. */
  readonly kpis = computed(() => {
    const rows = this.reports()?.kpis ?? [];
    const status = (name: string) => (this.reports()?.leadsByStatus ?? []).find(row => row.status === name)?.count ?? 0;
    const overview = this.overview();
    return rows.map(row => {
      const label = this.t(`dash.kpi.${row.key}`, row.label);
      const hint = {
        soldValue: this.t('dash.hintSold', 'Sum of properties marked sold'),
        pipelineValue: this.t('dash.hintPipeline', 'Sum of available listings'),
        leads: `${status('New')} ${this.t('dash.hintNew', 'new')}`,
        conversion: `${status('Closed')} ${this.t('dash.hintClosed', 'closed')}`,
        properties: `${overview?.publishedProperties ?? 0} ${this.t('admin.published', 'published')}`,
        avgPrice: this.t('dash.hintAvg', 'Published listings'),
        users: `${overview?.activeUsers ?? 0} ${this.t('admin.active', 'active')}`
      }[row.key] ?? row.hint ?? '';
      return { key: row.key, label, value: row.value, hint };
    });
  });

  /** The personal dashboard answers "what do I do today"; the workspace one answers "how is it going". */
  readonly personal = computed(() => this.reports()?.scope === 'mine');

  readonly newLeads = computed(() => (this.reports()?.leadsByStatus ?? []).find(row => row.status === 'New')?.count ?? 0);

  /**
   * What needs a look, from numbers the API already returns: enquiries nobody has worked, and the reader's own
   * published units that have drawn no enquiry at all. Nothing is estimated, and a quiet day says so.
   */
  readonly attention = computed(() => {
    const rows: { key: string; label: string; hint: string; count: number }[] = [];
    const fresh = this.newLeads();
    if (fresh) rows.push({
      key: 'leads',
      label: this.t('dash.needsLook.leads', 'Enquiries still new'),
      hint: this.t('dash.needsLook.leadsHint', 'Nobody has worked them yet.'),
      count: fresh
    });
    const idle = (this.reports()?.worstSelling ?? []).filter(row => row.leads === 0).length;
    if (idle) rows.push({
      key: 'units',
      label: this.t('dash.needsLook.units', 'Units with no enquiries'),
      hint: this.t('dash.needsLook.unitsHint', 'Published, and no enquiry has reached them.'),
      count: idle
    });
    return rows;
  });

  /**
   * This month against last, in enquiries and closings. The money figure the monthly points carry is the workspace
   * total repeated on every month rather than that month's sales, so it is deliberately not shown here.
   */
  readonly compareLine = computed(() => {
    if (!this.personal()) return '';
    const rows = this.reports()?.monthly ?? [];
    if (rows.length < 2) return '';
    const last = rows[rows.length - 2];
    const now = rows[rows.length - 1];
    const say = (point: { leads: number; closed: number }) =>
      `${point.leads} ${this.t('dash.compareLeads', 'enquiries')}, ${point.closed} ${this.t('dash.compareClosed', 'closed')}`;
    return `${this.t('dash.compareLast', 'Last month')} ${say(last)} · ${this.t('dash.compareNow', 'This month')} ${say(now)}`;
  });

  readonly totalLeads = computed(() => (this.reports()?.leadsByStatus ?? []).reduce((sum, row) => sum + row.count, 0));

  readonly bars = computed<Bar[]>(() => {
    const rows = this.reports()?.monthly ?? [];
    if (!rows.length) return [];
    const max = Math.max(1, ...rows.flatMap(row => [row.leads, row.closed]));
    const slot = 300 / rows.length;
    const width = Math.min(16, slot * 0.28);
    return rows.map((row, index) => {
      const leadsHeight = Math.round((row.leads / max) * 84);
      const closedHeight = Math.round((row.closed / max) * 84);
      return {
        label: row.month.slice(5),
        leads: row.leads,
        closed: row.closed,
        x1: +(index * slot + slot * 0.16).toFixed(1),
        x2: +(index * slot + slot * 0.16 + width + 3).toFixed(1),
        y1: 96 - leadsHeight,
        y2: 96 - closedHeight,
        w: +width.toFixed(1),
        cx: +(index * slot + slot / 2).toFixed(1)
      };
    });
  });

  /** A property's state is a token too: available, reserved, sold. Same rule, its own dictionary family. */
  propertyStatus(status: string): string {
    return this.t(`property.status.${status.toLowerCase()}`, status);
  }

  readonly pipeline = computed(() => {
    const rows = this.reports()?.leadsByStatus ?? [];
    const max = Math.max(1, ...rows.map(row => row.count));
    // The status comes back from the API as a token. It is a word on the screen, so it is read from the
    // dictionary in the reader's language, and an unknown token falls back to itself rather than to nothing.
    return rows.map(row => ({
      label: this.t(`lead.status.${row.status.toLowerCase()}`, row.status),
      count: row.count,
      pct: Math.round((row.count / max) * 100)
    }));
  });

  /** An older API has no map on the reports payload; the card then says there is nothing to place. */
  readonly mapPoints = computed(() => this.reports()?.map ?? []);

  readonly cities = computed(() => [...new Set(this.mapPoints().map(point => point.city))].sort());

  pickCity(name: string | null): void {
    this.city.set(name);
    void this.drawMarkers();
  }

  private async load(): Promise<void> {
    try {
      // Two routes, one set of figures: the team's for whoever may read them, and /mine - the same shape scoped to the
      // person asking - for everyone else. Asking the team route anyway is a 403 on every screen they open.
      const figures = this.permissions.can('GET', '/api/admin/reports')
        ? '/api/admin/reports'
        : this.permissions.can('GET', '/api/admin/reports/mine') ? '/api/admin/reports/mine' : null;
      const [reports, overview] = await Promise.all([
        figures ? this.api.get<Reports>(figures).toPromise() : Promise.resolve(null),
        this.api.get<AdminOverview>('/api/admin/overview').toPromise()
      ]);
      this.reports.set(reports ?? null);
      this.overview.set(overview ?? null);
      // No figures route at all is not a fault to report: a role with no reports access simply has no figures block,
      // and a notice saying the numbers could not be read would read as a broken product on the screen they land on.
      if (!figures) { this.error.set(null); return; }
      if (!reports) this.error.set(this.t('dash.noData', 'The figures could not be read just now.'));
    } catch (error) {
      // A refusal is not a fault: refreshing will never fix it, and telling somebody to refresh turns a
      // permission into a broken product. Say which of the two happened.
      const status = (error as { status?: number })?.status;
      this.error.set(
        status === 403 || status === 401
          ? this.t('dash.refused', 'This workspace has not given your role the figures. Ask an owner to turn them on.')
          : this.t('dash.failed', 'The figures could not be read just now. Refresh to try again.')
      );
    }
  }

  private async drawMap(host: HTMLDivElement, points: MapPoint[]): Promise<void> {
    const leaflet = await import('leaflet');
    const L = (leaflet as any).default ?? leaflet;
    if (!this.map) {
      // Leaflet's own prefix carries its logo, which reads as a foreign flag on this site. The credit line
      // that matters is the map data's, and that stays.
      this.map = L.map(host, { scrollWheelZoom: false, attributionControl: false }).setView([26.82, 30.8], 6);
      L.control.attribution({ prefix: false }).addTo(this.map);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 19
      }).addTo(this.map);
    }
    await this.drawMarkers(points);
  }

  private async drawMarkers(points = this.mapPoints()): Promise<void> {
    if (!this.map) return;
    const leaflet = await import('leaflet');
    const L = (leaflet as any).default ?? leaflet;
    if (this.layer) this.map.removeLayer(this.layer);
    const styles = getComputedStyle(document.documentElement);
    const gold = styles.getPropertyValue('--color-semantic-text-accent').trim() || '#c8a45c';
    const light = styles.getPropertyValue('--color-semantic-text-on-dark-muted').trim() || '#9a9a9a';
    const chosen = this.city();
    const shown = chosen ? points.filter(point => point.city === chosen) : points;
    this.layer = L.layerGroup(shown.map((point: MapPoint) => {
      const colour = point.isExact ? gold : light;
      const marker = L.circleMarker([point.lat, point.lng], {
        radius: point.kind === 'project' ? 9 : 6,
        color: colour,
        weight: point.isExact ? 2 : 1.5,
        dashArray: point.isExact ? undefined : '3 3',
        fillColor: colour,
        fillOpacity: point.isExact ? 0.7 : 0.25
      });
      const body = document.createElement('div');
      const title = document.createElement('strong');
      title.textContent = point.name;
      const meta = document.createElement('div');
      meta.textContent = [point.kind === 'project' ? this.t('dash.project', 'Project') : this.t('dash.property', 'Property'),
        point.city, point.district, point.status].filter(Boolean).join(' · ');
      const note = document.createElement('div');
      note.textContent = point.isExact
        ? this.t('dash.exactShort', 'Saved coordinates')
        : this.t('dash.approxShort', 'Placed at the district centre');
      body.append(title, meta, note);
      marker.bindPopup(body);
      return marker;
    })).addTo(this.map);
    if (shown.length) {
      this.map.fitBounds(L.latLngBounds(shown.map((point: MapPoint) => [point.lat, point.lng])).pad(0.25), { maxZoom: 12 });
    }
  }
}
