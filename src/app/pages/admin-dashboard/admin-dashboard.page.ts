import { Component, DestroyRef, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe, DecimalPipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { RoleLabels } from '../../core/role-label';
import { AuthService } from '../../core/auth.service';
import { PermissionsService } from '../../core/permissions.service';
import { LanguageService } from '../../core/language.service';
import { AdminOverview, MapPoint, Reports } from '../../core/models';
import { NxBadge } from '../../shared/nx-badge/nx-badge';
import { ThemeService } from '../../core/theme.service';

/**
 * Where a figure goes when it is pressed: the screen that holds the set it counts, and - for a role the API does not
 * let into that screen - the panel on this page that shows the same set. A card never offers a screen that would
 * refuse the person pressing it.
 */
interface KpiTarget { route: string; path: string; query?: Record<string, string>; fragment?: string; panel: string }

interface Bar { label: string; leads: number; closed: number; x1: number; x2: number; y1: number; y2: number; w: number; cx: number }

/**
 * The back office landing screen: the numbers that tell you how the workspace is doing today, then the
 * map of where the stock is. Everything on it is measured from the API; nothing is filled in when the
 * workspace is empty.
 */
@Component({
  selector: 'app-admin-dashboard',
  imports: [DatePipe, DecimalPipe, RouterLink, NxBadge],
  template: `
    <div class="page">
      @if (refused(); as path) {
        <p class="refused" role="status">
          {{ path.startsWith('/api/platform')
            ? t('dash.notPlatform', 'The platform console belongs to the platform owner. This is your dashboard.')
            : t('dash.notAllowed', 'That screen is not open to your role. Ask a workspace admin if you need it.') }}
        </p>
      }
      <header class="head">
        <div>
          <p class="eyebrow">{{ t('dash.eyebrow', 'BACK OFFICE') }}</p>
          <h1 class="type-h1">{{ t('dash.title', 'Today at a glance') }}</h1>
          <p class="head__sub">
            {{ overview()?.tenant || auth.workspace()?.slug || t('dash.workspace', 'Workspace') }}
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

      @if (nothingToShow() && roleCovers().length) {
        <p class="role-line">{{ t('dash.roleCovers', 'Your role covers') }}: {{ roleCovers().join(' · ') }}</p>
      }

      @if (reports(); as r) {
        <section class="kpis" [attr.aria-label]="t('dash.kpis', 'Key figures')">
          @for (kpi of kpis(); track kpi.key) {
            @let to = target(kpi.key);
            <a class="kpi" [routerLink]="to.path" [queryParams]="to.query" [fragment]="to.fragment" (click)="opened(to)">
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
              <span class="kpi__go" aria-hidden="true">
                <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5">
                  <path d="M9 5l7 7-7 7" />
                </svg>
              </span>
            </a>
          }
        </section>

        @if (personal() && compareLine(); as line) { <p class="compare">{{ line }}</p> }

        <div class="grid">
          @if (!nothingToShow() && mayRead('/api/admin/leads')) {
            <section class="card" [attr.aria-label]="t('dash.leadsByMonth', 'Enquiries by month')">
              <header class="card__head">
                <h2 class="type-h3">{{ t('dash.leadsByMonth', 'Enquiries by month') }}</h2>
                <span class="legend">
                  <span class="legend__dot legend__dot--leads"></span>{{ t('dash.enquiries', 'Enquiries') }}
                  <span class="legend__dot legend__dot--closed"></span>{{ t('dash.closed', 'Closed') }}
                </span>
              </header>
              @if (series().points.length) {
                <svg class="chart" viewBox="0 0 300 120" role="img" [attr.aria-label]="t('dash.leadsByMonth', 'Enquiries by month')">
                  <defs>
                    <linearGradient id="dash-area" x1="0" y1="0" x2="0" y2="1">
                      <stop class="chart__stop chart__stop--from" offset="0" />
                      <stop class="chart__stop chart__stop--to" offset="1" />
                    </linearGradient>
                  </defs>
                  <line class="chart__axis" x1="0" y1="96" x2="300" y2="96" />
                  <path class="chart__area" [attr.d]="series().area" />
                  <path class="chart__line" [attr.d]="series().leads" />
                  <path class="chart__line chart__line--closed" [attr.d]="series().closed" />
                  @for (point of series().points; track point.label) {
                    <circle class="chart__dot" [attr.cx]="point.cx" [attr.cy]="point.cy" r="2" />
                    <text class="chart__label" [attr.x]="point.cx" y="112" text-anchor="middle">{{ point.label }}</text>
                    <title>{{ point.label }}: {{ point.leads }} / {{ point.closed }}</title>
                  }
                </svg>
              } @else {
                <p class="empty">{{ t('dash.noMonths', 'No enquiries have come in yet. The chart fills as they arrive.') }}</p>
              }
            </section>
          } @else if (!nothingToShow()) {
            <section class="card"><p class="empty">{{ t('dash.notYourRole', 'Not part of your role.') }}</p></section>
          }

        <!-- The card that names the enquiries nobody has worked belongs on every dashboard, not only the personal
             one: an admin's own dashboard is where he lands, and it was the one screen that never pointed at the
             board. What differs by scope is the numbers, and the API already scopes those. -->
        @if (!nothingToShow() && mayRead('/api/admin/leads')) {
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
        } @else if (!nothingToShow()) {
          <section class="card"><p class="empty">{{ t('dash.notYourRole', 'Not part of your role.') }}</p></section>
        }

          @if (!nothingToShow() && mayRead('/api/admin/leads')) {
            <section class="card" id="panel-pipeline" [attr.aria-label]="t('dash.pipeline', 'Enquiries by status')">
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
          } @else if (!nothingToShow()) {
            <section class="card"><p class="empty">{{ t('dash.notYourRole', 'Not part of your role.') }}</p></section>
          }

          @if (!nothingToShow() && mayRead('/api/admin/properties')) {
            <section class="card" id="panel-best-selling" [attr.aria-label]="t('dash.bestSelling', 'Best-selling properties')">
              <header class="card__head">
                <h2 class="type-h3">{{ t('dash.bestSelling', 'Best-selling properties') }}</h2>
              </header>
              @if (r.bestSelling.length) {
                <ul class="rows">
                  @for (row of r.bestSelling; track row.id) {
                    <li class="rows__item">
                      <span class="rows__name">{{ row.title }}</span>
                      <span class="rows__meta">{{ row.city }}
                        <nx-badge [tone]="badgeTone(row.status)" [onLight]="theme.theme() === 'light'">{{ propertyStatus(row.status) }}</nx-badge>
                      </span>
                      <span class="rows__value">{{ row.leads }} {{ t('dash.leadsShort', 'enquiries') }}</span>
                    </li>
                  }
                </ul>
              } @else {
                <p class="empty">{{ t('dash.noProperties', 'No published properties yet. Add one and it appears here with its enquiries.') }}</p>
              }
            </section>
          } @else if (!nothingToShow()) {
            <section class="card"><p class="empty">{{ t('dash.notYourRole', 'Not part of your role.') }}</p></section>
          }

          @if (!nothingToShow() && mayRead('/api/admin/users')) {
            <section class="card" id="panel-leaderboard" [attr.aria-label]="t('dash.leaderboard', 'Broker leaderboard')">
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
          } @else if (!nothingToShow()) {
            <section class="card"><p class="empty">{{ t('dash.notYourRole', 'Not part of your role.') }}</p></section>
          }
        </div>

        @if (!nothingToShow() && mayRead('/api/admin/properties')) {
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
        } @else if (!nothingToShow()) {
          <section class="card"><p class="empty">{{ t('dash.notYourRole', 'Not part of your role.') }}</p></section>
        }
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
  readonly theme = inject(ThemeService);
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

  /**
   * The address the person was sent away from, when a guard moved them here. A screen they may not open says so on
   * the page they land on, instead of leaving them to wonder which part of the address they mistyped.
   */
  readonly refused = signal<string | null>(null);
  private readonly route = inject(ActivatedRoute);

  constructor() {
    this.refused.set(this.route.snapshot.queryParamMap.get('refused'));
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

  /**
   * The section each figure counts, keyed by the API's own name for it. The first entry is the screen; when the API
   * does not let this person into that screen, the panel below is where the same set is shown, so pressing a figure
   * always arrives somewhere that holds it rather than at a screen that would turn the person away.
   */
  private readonly kpiTargets: Record<string, KpiTarget> = {
    soldValue: { route: '/api/admin/properties', path: '/admin/properties', query: { status: 'sold' }, panel: 'panel-best-selling' },
    pipelineValue: { route: '/api/admin/properties', path: '/admin/properties', query: { status: 'available' }, panel: 'panel-best-selling' },
    leads: { route: '/api/admin/leads', path: '/admin/backoffice', fragment: 'leads', panel: 'panel-pipeline' },
    conversion: { route: '/api/admin/leads', path: '/admin/backoffice', fragment: 'leads', panel: 'panel-pipeline' },
    properties: { route: '/api/admin/properties', path: '/admin/properties', panel: 'panel-best-selling' },
    avgPrice: { route: '/api/admin/properties', path: '/admin/properties', query: { visibility: 'published' }, panel: 'panel-best-selling' },
    users: { route: '/api/admin/users', path: '/admin/backoffice', fragment: 'people', panel: 'panel-leaderboard' }
  };

  /**
   * A section that is drawn only once its own data arrives is not in the page yet when the router does its single
   * scroll, which leaves the person at the top of the screen they asked for. So the section is looked for again after
   * it appears - the same patience the sidebar uses when it opens a section.
   */
  opened(to: { fragment?: string }): void {
    const id = to.fragment;
    if (!id) return;
    let tries = 0;
    const reveal = (): void => {
      const target = document.getElementById(id);
      // The page above a section grows as its own rows arrive, which pushes the section back out of view after the
      // first scroll. So it is put back while that settles, and the watching stops on its own.
      if (target) {
        const top = target.getBoundingClientRect().top;
        if (top < 0 || top > window.innerHeight / 2) target.scrollIntoView({ block: 'start' });
      }
      if (++tries > 25) return;
      setTimeout(reveal, 100);
    };
    setTimeout(reveal, 120);
  }

  /** Where this figure leads for this person, answered by the same route answer every guarded screen asks. */
  target(key: string): { path: string; query: Record<string, string>; fragment?: string } {
    const to = this.kpiTargets[key];
    if (!to) return { path: '/admin/dashboard', query: {} };
    if (this.permissions.can('GET', to.route)) return { path: to.path, query: to.query ?? {}, fragment: to.fragment };
    return { path: '/admin/dashboard', query: {}, fragment: to.panel };
  }

  /** The server labels its figures in English; the screen says them in the reader's language. */
  readonly kpis = computed(() => {
    // A tile whose own route this role may not read is not shown. Rendering it as 0 would say "there is none" about a
    // number the person is not allowed to see, which is a claim the data does not support.
    // On the personal dashboard the figures are the reader's own, read from /api/admin/reports/mine, so they stay even
    // when the workspace-wide screen behind them is refused - the number is theirs to see. On the workspace dashboard a
    // figure whose route this role may not read is not shown: a zero there would say "there is none" about a set the
    // person is not allowed to look at.
    const rows = (this.reports()?.kpis ?? []).filter(row => {
      if (this.personal()) return true;
      const route = this.kpiTargets[row.key]?.route;
      return !route || this.permissions.can('GET', route);
    });
    const status = (name: string) => (this.reports()?.leadsByStatus ?? []).find(row => row.status === name)?.count ?? 0;
    const overview = this.overview();
    return rows.map(row => {
      // On the personal dashboard these are the reader's own numbers, and a label that reads like the workspace's
      // ("Sum of properties marked sold" over a 0) tells them the brokerage sold nothing. The label says whose it is.
      const label = this.personal()
        ? this.t(`dash.mine.${row.key}`, this.mineFallback(row.key, row.label))
        : this.t(`dash.kpi.${row.key}`, row.label);
      // Every hint describes the number above it and nothing else. Where it would only restate the label, it is dropped.
      const hint = {
        soldValue: this.personal()
          ? this.t('dash.mine.hintSold', 'Sale prices of the units you have sold')
          : this.t('dash.hintSold', 'Sum of properties marked sold'),
        pipelineValue: this.personal()
          ? this.t('dash.mine.hintPipeline', 'Asking prices of your available units')
          : this.t('dash.hintPipeline', 'Sum of available listings'),
        leads: `${status('New')} ${this.t('dash.hintNew', 'new')}`,
        conversion: `${status('Closed')} ${this.t('dash.hintClosed', 'closed')}`,
        properties: this.personal()
          ? this.t('dash.mine.hintProperties', 'Units you look after')
          : `${overview?.publishedProperties ?? 0} ${this.t('admin.published', 'published')}`,
        avgPrice: this.personal()
          ? this.t('dash.mine.hintAvg', 'Average asking price of your published units')
          : this.t('dash.hintAvg', 'Average asking price of published units'),
        users: this.personal()
          ? this.t('dash.mine.hintUsers', 'Your team')
          : `${overview?.activeUsers ?? 0} ${this.t('admin.active', 'active')}`
      }[row.key] ?? row.hint ?? '';
      return { key: row.key, label, value: row.value, hint };
    });
  });

  /**
   * What this role does have, for the case where it has none of the key figures. The list is drawn from the same
   * permission map the tiles use, so it cannot drift from what the API actually lets the person read - a screen added
   * later appears here by virtue of its route, not because somebody remembered to write it down.
   */
  readonly roleCovers = computed(() => {
    const candidates: { route: string; key: string; label: string }[] = [
      { route: '/api/admin/leads', key: 'dash.haveEnquiries', label: 'Enquiries' },
      { route: '/api/admin/appointments', key: 'dash.haveCalendar', label: 'The calendar' },
      { route: '/api/admin/contracts', key: 'dash.haveContracts', label: 'Contracts' },
      { route: '/api/admin/properties', key: 'dash.haveProperties', label: 'Properties' },
      { route: '/api/admin/projects', key: 'dash.haveProjects', label: 'Projects' },
      { route: '/api/admin/campaigns', key: 'dash.haveCampaigns', label: 'Campaigns' },
      { route: '/api/admin/media', key: 'dash.haveMedia', label: 'Media' },
      { route: '/api/admin/teams', key: 'dash.haveTeams', label: 'Teams' },
      { route: '/api/admin/reports/mine', key: 'dash.haveOwnFigures', label: 'Your own figures' }
    ];
    return candidates.filter(row => this.permissions.can('GET', row.route)).map(row => this.t(row.key, row.label));
  });

  /**
   * True when every panel on this dashboard would answer "not part of your role": a screen of six refusals tells the
   * person what they cannot do and nothing about what they can, so the line above says the second thing once.
   */
  readonly nothingToShow = computed(() =>
    !this.mayRead('/api/admin/leads') && !this.mayRead('/api/admin/properties') && !this.mayRead('/api/admin/users'));

  /** The wording for a figure that is the reader's own rather than the workspace's. */
  private mineFallback(key: string, label: string): string {
    return ({
      soldValue: 'Your sold value',
      pipelineValue: 'Your available pipeline',
      leads: 'Your enquiries',
      conversion: 'Your enquiry to closed',
      properties: 'Your properties',
      avgPrice: 'Your average price',
      users: 'Your team'
    } as Record<string, string>)[key] ?? `Your ${label.toLowerCase()}`;
  }

  /** Whether this role may read the list behind a panel; if not, the panel says so instead of claiming emptiness. */
  mayRead(route: string): boolean { return this.permissions.can('GET', route); }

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

  /**
   * The six months as a smooth line and a filled area, which reads the trend at a glance. The points are the same
   * monthly numbers the API sends; nothing is interpolated into the figures, only the line between them is curved.
   */
  readonly series = computed(() => {
    const rows = this.reports()?.monthly ?? [];
    if (!rows.length) {
      return { points: [] as { label: string; cx: number; cy: number; leads: number; closed: number }[], leads: '', closed: '', area: '' };
    }
    const max = Math.max(1, ...rows.flatMap(row => [row.leads, row.closed]));
    const left = 10, right = 290, top = 8, base = 96;
    const step = rows.length === 1 ? 0 : (right - left) / (rows.length - 1);
    const x = (index: number) => +(left + index * step).toFixed(1);
    const y = (value: number) => +(base - (value / max) * (base - top)).toFixed(1);
    const leadsY = rows.map(row => y(row.leads));
    const closedY = rows.map(row => y(row.closed));
    const curve = (values: number[]) => {
      let path = `M ${x(0)} ${values[0]}`;
      if (rows.length === 1) return `${path} L ${right} ${values[0]}`;
      for (let i = 0; i < values.length - 1; i++) {
        const mid = +((x(i) + x(i + 1)) / 2).toFixed(1);
        path += ` C ${mid} ${values[i]}, ${mid} ${values[i + 1]}, ${x(i + 1)} ${values[i + 1]}`;
      }
      return path;
    };
    const leadsPath = curve(leadsY);
    return {
      points: rows.map((row, index) => ({
        label: row.month.slice(5), cx: x(index), cy: leadsY[index], leads: row.leads, closed: row.closed
      })),
      leads: leadsPath,
      closed: curve(closedY),
      area: `${leadsPath} L ${x(rows.length - 1)} ${base} L ${x(0)} ${base} Z`
    };
  });

  /** The unit's state is a token too; the pill takes the tone that belongs to it. */
  badgeTone(status: string): 'neutral' | 'available' | 'reserved' | 'sold' | 'offplan' {
    switch (status.toLowerCase()) {
      case 'available': return 'available';
      case 'reserved': return 'reserved';
      case 'sold': return 'sold';
      case 'offplan': return 'offplan';
      default: return 'neutral';
    }
  }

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
      // A session that has just ended is not this workspace refusing anything: the frame is already sending the
      // person to the sign-in page, and a sentence about withheld figures would be the last thing they read before
      // it, blaming their own workspace for a refusal it did not make.
      if (!this.auth.token()) { this.error.set(null); return; }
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
