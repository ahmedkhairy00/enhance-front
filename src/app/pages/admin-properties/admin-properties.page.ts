import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { PermissionsService } from '../../core/permissions.service';
import { AuthService } from '../../core/auth.service';
import { describeApiError } from '../../core/api-error';
import { LanguageService } from '../../core/language.service';
import { LISTING_STATUSES, PagedResult, PropertyAdminSummary, UNIT_CATEGORIES } from '../../core/models';
import { MediaUrlPipe } from '../../core/media-url';
import { NxField } from '../../shared/nx-field/nx-field';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxBadge } from '../../shared/nx-badge/nx-badge';
import { NxConfirm } from '../../shared/nx-confirm/nx-confirm';

/**
 * The inventory. Until now a unit could only be added, priced or removed by whoever wrote the seed, which made the
 * owner a spectator in his own catalogue. This screen lists every unit with the facts a buyer asks for first,
 * searches and filters across them, and hands each row to the editor. Deleting here is the same soft delete the
 * rest of the back office uses, so it lands in Deleted records and can be put back.
 */
@Component({
  selector: 'app-admin-properties',
  imports: [DecimalPipe, RouterLink, MediaUrlPipe, NxField, NxButton, NxBadge, NxConfirm],
  template: `
    <div class="page">
      <header class="head">
        <div class="head__text">
          <p class="eyebrow">{{ t('admin.eyebrow', 'BACK OFFICE') }}</p>
          <h1 class="type-h1">{{ t('props.title', 'Properties') }}</h1>
          <p class="head__sub">{{ t('props.sub', 'Every unit in your inventory, with what a buyer asks first. A saved change reaches the public site on the next page load.') }}</p>
        </div>
        @if (ready() && signedIn() && mayWrite()) {
          <nx-button (pressed)="create()">{{ t('props.new', 'Add a unit') }}</nx-button>
        }
      </header>

      @if (!ready()) {
        <p class="hint">{{ t('common.loading', 'Loading') }}…</p>
      } @else if (!signedIn()) {
        <p class="hint">{{ t('props.signIn', 'Sign in with your work account to manage the inventory.') }}</p>
        <a class="link" routerLink="/admin/login">{{ t('props.signInLink', 'Sign in') }}</a>
      } @else if (!mayRead()) {
        <p class="hint">{{ t('props.notAdmin', 'Managing the inventory is an admin task. Ask an admin for access.') }}</p>
        <a class="link" routerLink="/admin/dashboard">{{ t('trash.back', 'Back to the dashboard') }}</a>
      } @else {
        <div class="toolbar">
          <nx-field class="toolbar__search" type="search" [label]="t('properties.search', 'Search')"
            [placeholder]="t('props.searchHint', 'Title, city, district or project')"
            [value]="query()" (valueChange)="setQuery($event)" />
          <label class="pick">
            <span>{{ t('admin.project', 'Project') }}</span>
            <select id="filter-project" [value]="project()" (change)="setProject($any($event.target).value)">
              <option value="">{{ t('props.allProjects', 'All projects') }}</option>
              @for (option of projectOptions(); track option.id) { <option [value]="option.id">{{ option.name }}</option> }
            </select>
          </label>
          <label class="pick">
            <span>{{ t('props.status', 'Status') }}</span>
            <select id="filter-status" [value]="status()" (change)="setStatus($any($event.target).value)">
              <option value="">{{ t('props.allStatuses', 'Any status') }}</option>
              @for (option of statuses; track option) {
                <option [value]="option" [selected]="option === status()">{{ statusLabel(option) }}</option>
              }
            </select>
          </label>
          <label class="pick">
            <span>{{ t('props.category', 'Category') }}</span>
            <select id="filter-category" [value]="category()" (change)="setCategory($any($event.target).value)">
              <option value="">{{ t('props.allCategories', 'Any category') }}</option>
              @for (option of categories; track option) { <option [value]="option">{{ categoryLabel(option) }}</option> }
            </select>
          </label>
          <label class="pick">
            <span>{{ t('props.visibility', 'Visibility') }}</span>
            <select id="filter-visibility" [value]="visibility()" (change)="setVisibility($any($event.target).value)">
              <option value="">{{ t('props.anyVisibility', 'Shown and hidden') }}</option>
              <option value="published">{{ t('props.onlyPublished', 'Published only') }}</option>
              <option value="hidden">{{ t('props.onlyHidden', 'Hidden only') }}</option>
            </select>
          </label>
        </div>

        @if (notice()) {
          <p class="notice" role="status">
            {{ notice() }}
            <a class="link" routerLink="/admin/deleted">{{ t('props.deletedLink', 'Open Deleted records') }}</a>
          </p>
        }
        @if (error()) { <p class="error" role="alert">{{ error() }}</p> }

        <p class="count" role="status">
          {{ total() }} {{ total() === 1 ? t('props.unitOne', 'unit') : t('props.units', 'units') }}
          @if (filtered() !== total()) { · {{ t('props.showing', 'showing') }} {{ filtered() }} }
        </p>

        @if (!rows().length) {
          <div class="empty">
            <p class="hint">{{ total() ? t('props.emptyFiltered', 'No unit matches these filters.') : t('props.empty', 'No units yet. Add the first one.') }}</p>
            @if (!total() && mayWrite()) { <nx-button (pressed)="create()">{{ t('props.new', 'Add a unit') }}</nx-button> }
          </div>
        } @else {
          <div class="tbl-scroll">
          <table class="tbl">
            <caption class="visually-hidden">{{ t('props.caption', 'Every unit in this workspace') }}</caption>
            <!-- Widths are given per column so a long unit title wraps inside its own cell instead of taking the
                 space the numbers need. Without them the browser sizes the table to its widest content, the row
                 grows to a card and the page scrolls sideways. -->
            <colgroup>
              <col class="col-unit" />
              <col class="col-price" />
              <col class="col-layout" />
              <col class="col-status" />
              <col class="col-published" />
              <col class="col-actions" />
            </colgroup>
            <thead>
              <tr>
                <th scope="col">{{ t('props.thUnit', 'Unit') }}</th>
                <th scope="col" class="num">{{ t('props.thPrice', 'Price') }}</th>
                <th scope="col">{{ t('props.thLayout', 'Beds / baths') }}</th>
                <th scope="col">{{ t('props.thStatus', 'Status') }}</th>
                <th scope="col">{{ t('props.thVisibility', 'Published') }}</th>
                <th scope="col"><span class="visually-hidden">{{ t('props.thActions', 'Actions') }}</span></th>
              </tr>
            </thead>
            <tbody>
              @for (row of rows(); track row.id) {
                <tr>
                  <td [attr.data-label]="t('props.thUnit', 'Unit')">
                    <span class="unit">
                      <a class="unit__title" [routerLink]="['/admin/properties', row.id]">{{ row.title }}</a>
                      <span class="unit__sub">
                        {{ row.city }} · {{ row.district }} · {{ typeLabel(row.type) }}
                        @if (row.projectName) { · {{ row.projectName }} }
                      </span>
                    </span>
                  </td>
                  <td [attr.data-label]="t('props.thPrice', 'Price')" class="num">
                    {{ row.price | number: '1.0-0' }} <span class="cur">{{ row.currency }}</span>
                  </td>
                  <td [attr.data-label]="t('props.thLayout', 'Beds / baths')" class="layout">
                    {{ row.bedrooms }} / {{ row.bathrooms }}
                    <span class="layout__area">{{ row.areaSqm | number: '1.0-0' }} m²</span>
                  </td>
                  <td [attr.data-label]="t('props.thStatus', 'Status')">
                    <nx-badge [tone]="tone(row.status)">{{ statusLabel(row.status) }}</nx-badge>
                  </td>
                  <td [attr.data-label]="t('props.thVisibility', 'Published')">
                    <span class="flag" [class.flag--on]="row.isPublished" [class.flag--off]="!row.isPublished">
                      {{ row.isPublished ? t('props.live', 'Published') : t('props.hidden', 'Hidden') }}
                    </span>
                  </td>
                  <td class="actions-cell" [attr.data-label]="t('props.thActions', 'Actions')">
                    @if (mayWrite()) {
                    <div class="actions">
                      <nx-button size="md" variant="outline" [ariaLabel]="t('admin.edit', 'Edit') + ' ' + row.title" (pressed)="edit(row)">
                        {{ t('admin.edit', 'Edit') }}
                      </nx-button>
                      <nx-button size="md" variant="ghost" [ariaLabel]="t('admin.delete', 'Delete') + ' ' + row.title" (pressed)="askDelete(row)">
                        {{ t('admin.delete', 'Delete') }}
                      </nx-button>
                    </div>
                    } @else {
                      <a class="link" [routerLink]="['/admin/properties', row.id]">{{ t('props.open', 'Open') }}</a>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
          </div>
        }
      }
    </div>

    @if (pending(); as victim) {
      <nx-confirm
        [title]="t('props.deleteTitle', 'Delete this unit?') + ' ' + victim.title"
        [body]="t('props.deleteBody', 'It leaves this list and the public site straight away. Nothing is erased: the unit moves to Deleted records, where you can put it back. Any viewing booked for it that has not happened yet is cancelled, and those buyers still need to be told.')"
        [confirmLabel]="t('props.deleteConfirm', 'Delete the unit')"
        [workingLabel]="t('props.deleteWorking', 'Deleting') + '…'"
        [cancelLabel]="t('admin.cancel', 'Cancel')"
        [busy]="deleting()"
        (confirmed)="confirmDelete()"
        (cancelled)="cancelDelete()" />
    }
  `,
  styleUrl: './admin-properties.page.scss'
})
export class AdminPropertiesPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly permissions = inject(PermissionsService);
  private readonly language = inject(LanguageService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly statuses = LISTING_STATUSES;
  readonly categories = UNIT_CATEGORIES;
  readonly items = signal<PropertyAdminSummary[]>([]);
  readonly ready = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly query = signal('');
  readonly project = signal('');
  readonly status = signal('');
  readonly visibility = signal('');
  readonly category = signal('');
  readonly pending = signal<PropertyAdminSummary | null>(null);
  readonly deleting = signal(false);

  readonly signedIn = computed(() => this.auth.isAuthenticated());
  /**
   * Who may run the inventory is the `admin.listings` permission component, not the Admin role: a workspace can grant
   * it to a Manager. The route asks the same question before it opens, so this is the second half of one answer.
   */
  readonly isAdmin = computed(() => this.permissions.visible('admin.listings'));

  /**
   * What this person may do with the inventory, asked as two questions rather than one.
   *
   * Reading the catalogue and changing it are different permissions since the read pair moved onto
   * admin.listings.read: a Sales advisor holds the read and not the write, so gating the whole screen on the write
   * showed them "managing the inventory is an admin task" over a catalogue the API would have answered. The screen
   * reads when they may read, and offers the controls only when they may write.
   */
  readonly mayRead = computed(() => this.permissions.can('GET', '/api/admin/properties'));
  readonly mayWrite = computed(() => this.permissions.visible('admin.listings'));

  readonly projectOptions = computed(() => {
    const seen = new Map<string, string>();
    for (const item of this.items()) {
      if (item.projectId && item.projectName && !seen.has(item.projectId)) seen.set(item.projectId, item.projectName);
    }
    return [...seen.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name));
  });

  readonly total = computed(() => this.items().length);

  readonly rows = computed(() => {
    const term = this.query().trim().toLowerCase();
    const project = this.project();
    const status = this.status();
    const visibility = this.visibility();
    const category = this.category();
    return this.items().filter(item => {
      if (project && item.projectId !== project) return false;
      if (status && item.status !== status) return false;
      if (category && (item.category ?? '') !== category) return false;
      if (visibility === 'published' && !item.isPublished) return false;
      if (visibility === 'hidden' && item.isPublished) return false;
      if (!term) return true;
      return [item.title, item.city, item.district, item.projectName ?? '', item.type, item.slug]
        .some(value => value.toLowerCase().includes(term));
    });
  });

  readonly filtered = computed(() => this.rows().length);

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  async ngOnInit(): Promise<void> {
    // A figure on the dashboard opens this list on the set it counted: ?status=sold is the sold units, and
    // ?visibility=published is the published ones. Anything the list does not filter on is ignored rather than
    // trusted, so a hand-typed address cannot put the screen in a state it cannot show.
    const asked = this.route.snapshot.queryParamMap;
    const status = asked.get('status');
    if (status && LISTING_STATUSES.includes(status)) this.status.set(status);
    const visibility = asked.get('visibility');
    if (visibility === 'published' || visibility === 'hidden') this.visibility.set(visibility);
    try {
      if (!this.auth.user()) await this.auth.restore();
      if (!this.signedIn() || !this.mayRead()) return;
      await this.load();
    } catch (error) {
      this.error.set(describeApiError(error, (key, fallback) => this.t(key, fallback)));
    } finally {
      this.ready.set(true);
    }
  }

  setQuery(value: string): void { this.query.set(value); }
  setProject(value: string): void { this.project.set(value); }
  setStatus(value: string): void { this.status.set(value); }
  setVisibility(value: string): void { this.visibility.set(value); }
  setCategory(value: string): void { this.category.set(value); }
  categoryLabel(category: string): string {
    const words = category.replace(/-/g, ' ');
    return this.t(`property.category.${category}`, words.charAt(0).toUpperCase() + words.slice(1));
  }

  create(): void { void this.router.navigateByUrl('/admin/properties/new'); }
  edit(row: PropertyAdminSummary): void { void this.router.navigate(['/admin/properties', row.id]); }

  askDelete(row: PropertyAdminSummary): void {
    this.notice.set(null);
    this.pending.set(row);
  }

  cancelDelete(): void { this.pending.set(null); }

  async confirmDelete(): Promise<void> {
    const victim = this.pending();
    if (!victim) return;
    this.deleting.set(true);
    this.error.set(null);
    try {
      await this.api.delete(`/api/admin/properties/${victim.id}`).toPromise();
      this.pending.set(null);
      this.notice.set(this.t('props.deleted', 'Unit deleted. It is in Deleted records if you want it back.'));
      await this.load();
    } catch (error) {
      this.pending.set(null);
      this.error.set(describeApiError(error, (key, fallback) => this.t(key, fallback)));
    } finally {
      this.deleting.set(false);
    }
  }

  statusLabel(status: string): string {
    return this.t(`property.status.${status}`, status.charAt(0).toUpperCase() + status.slice(1));
  }

  typeLabel(type: string): string {
    return type.charAt(0).toUpperCase() + type.slice(1);
  }

  tone(status: string): 'available' | 'reserved' | 'sold' | 'offplan' | 'neutral' {
    switch (status) {
      case 'available': return 'available';
      case 'reserved': return 'reserved';
      case 'sold': return 'sold';
      case 'offplan': return 'offplan';
      default: return 'neutral';
    }
  }

  /**
   * The admin list is paged at 100 and takes no filters, so the whole inventory is read once and searched here.
   * At a few hundred units that is one cheap request; if it ever outgrows this, the filter belongs on the server.
   */
  private async load(): Promise<void> {
    this.error.set(null);
    const all: PropertyAdminSummary[] = [];
    for (let page = 1; page <= 5; page++) {
      const result = await this.api
        .get<PagedResult<PropertyAdminSummary>>('/api/admin/properties', { page, pageSize: 100 })
        .toPromise();
      if (!result) break;
      all.push(...(result.items ?? []));
      if (all.length >= result.total || !result.items?.length) break;
    }
    this.items.set(all);
  }
}
