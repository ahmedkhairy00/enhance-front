import { Component, ElementRef, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { PermissionsService } from '../../core/permissions.service';
import { AuthService } from '../../core/auth.service';
import { describeApiError } from '../../core/api-error';
import { LanguageService } from '../../core/language.service';
import { focusFirstInvalid } from '../../core/focus';
import { mediaUrl } from '../../core/media-url';
import {
  AdminUser, LISTING_STATUSES, Media, PagedResult, ProjectAdmin, PROPERTY_TYPES,
  PropertyDetail, PropertyUpsert, UNIT_CATEGORIES} from '../../core/models';
import { UploadService } from '../../core/upload.service';
import { NxField } from '../../shared/nx-field/nx-field';
import { NxTranslations, TranslationField } from '../../shared/nx-translations/nx-translations';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxConfirm } from '../../shared/nx-confirm/nx-confirm';

const CURRENCIES = ['EGP', 'AED', 'SAR', 'USD', 'EUR', 'GBP'];

interface Draft {
  title: string; description: string; type: string; status: string; price: string; currency: string;
  bedrooms: string; bathrooms: string; areaSqm: string; parkingSpaces: string; floor: string;
  city: string; district: string; address: string; latitude: string; longitude: string;
  projectId: string; agentId: string; isPublished: boolean; isFeatured: boolean; slug: string;
  features: string[]; category: string;
}

const blank = (): Draft => ({
  title: '', description: '', type: 'apartment', status: 'draft', price: '', currency: 'EGP',
  bedrooms: '0', bathrooms: '0', areaSqm: '', parkingSpaces: '', floor: '',
  city: '', district: '', address: '', latitude: '', longitude: '',
  projectId: '', agentId: '', isPublished: false, isFeatured: false, slug: '',
  features: [], category: ''
});

/**
 * One unit, every field the API takes, in the order a person fills it: what it is, what it costs, how it is laid
 * out, where it is, which project it belongs to, what it offers, whether it is published, and its photographs.
 * The same screen creates and edits; a new unit is created unpublished so nothing half-written appears on the site.
 */
@Component({
  selector: 'app-admin-property-editor',
  imports: [FormsModule, RouterLink, NxField, NxButton, NxConfirm, NxTranslations],
  template: `
    <div class="page" #host>
      <header class="head">
        <div class="head__text">
          <a class="back" routerLink="/admin/properties">← {{ t('propEdit.back', 'All properties') }}</a>
          <p class="eyebrow">{{ t('admin.eyebrow', 'BACK OFFICE') }}</p>
          <h1 class="type-h1">{{ isNew() ? t('propEdit.newTitle', 'Add a unit') : t('propEdit.editTitle', 'Edit the unit') }}</h1>
          @if (!isNew() && slug()) {
            <p class="head__sub">
              {{ form().title }}
              @if (form().isPublished) {
                · <a class="link" [href]="publicUrl()" target="_blank" rel="noopener">{{ t('propEdit.view', 'View on the site') }}</a>
              } @else {
                · <span>{{ t('propEdit.notLive', 'Not on the site yet.') }}</span>
              }
            </p>
          }
        </div>
      </header>

      @if (loading()) {
        <p class="hint">{{ t('common.loading', 'Loading') }}…</p>
      } @else if (loadError()) {
        <p class="error" role="alert">{{ loadError() }}</p>
        <a class="link" routerLink="/admin/properties">{{ t('propEdit.back', 'All properties') }}</a>
      } @else {
        @if (banner()) {
          <p class="{{ bannerTone() === 'ok' ? 'notice' : 'error' }}" role="status">{{ banner() }}</p>
        }

        <form class="form" (ngSubmit)="save()" novalidate>
          <section class="panel">
            <h2 class="type-h3">{{ t('propEdit.essentials', 'The unit') }}</h2>
            <div class="grid">
              <nx-field class="wide" [id]="'title'" [label]="t('propEdit.title', 'Title')" [required]="true"
                [hint]="t('propEdit.titleHint', 'What the card and the property page call it. Up to 240 characters.')"
                [value]="form().title" [error]="errors()['title']" (valueChange)="set('title', $event)" />
              <nx-field class="wide" [id]="'description'" type="textarea" [rows]="5"
                [label]="t('propEdit.description', 'Description')"
                [hint]="t('propEdit.descriptionHint', 'The paragraph a buyer reads on the property page.')"
                [value]="form().description" (valueChange)="set('description', $event)" />
              <label class="pick">
                <span>{{ t('propEdit.type', 'Type') }}</span>
                <select id="type" (change)="set('type', $any($event.target).value)">
                  @for (option of types; track option) { <option [value]="option.toLowerCase()" [selected]="option.toLowerCase() === form().type">{{ typeLabel(option) }}</option> }
                </select>
              </label>
              <label class="pick">
                <span>{{ t('propEdit.status', 'Status') }}</span>
                <select id="status" (change)="set('status', $any($event.target).value)">
                  @for (option of statuses; track option) { <option [value]="option" [selected]="option === form().status">{{ statusLabel(option) }}</option> }
                </select>
              </label>
              <label class="pick">
                <span>{{ t('propEdit.category', 'Category') }}</span>
                <select id="category" (change)="set('category', $any($event.target).value)">
                  <option value="" [selected]="!form().category">{{ t('propEdit.categoryNone', 'Not set') }}</option>
                  @for (option of categories; track option) { <option [value]="option" [selected]="option === form().category">{{ categoryLabel(option) }}</option> }
                </select>
              </label>
            </div>
          </section>

          <section class="panel">
            <h2 class="type-h3">{{ t('propEdit.money', 'Price') }}</h2>
            <div class="grid">
              <nx-field [id]="'price'" type="number" [label]="t('propEdit.price', 'Price')" [required]="true"
                [hint]="t('propEdit.priceHint', 'Numbers only, no separators.')"
                [value]="form().price" [error]="errors()['price']" (valueChange)="set('price', $event)" />
              <label class="pick">
                <span>{{ t('propEdit.currency', 'Currency') }}</span>
                <select id="currency" (change)="set('currency', $any($event.target).value)">
                  @for (option of currencies; track option) { <option [value]="option" [selected]="option === form().currency">{{ option }}</option> }
                </select>
              </label>
            </div>
          </section>

          <section class="panel">
            <h2 class="type-h3">{{ t('propEdit.layout', 'Layout') }}</h2>
            <div class="grid">
              <nx-field [id]="'bedrooms'" type="number" [label]="t('propEdit.bedrooms', 'Bedrooms')"
                [value]="form().bedrooms" [error]="errors()['bedrooms']" (valueChange)="set('bedrooms', $event)" />
              <nx-field [id]="'bathrooms'" type="number" [label]="t('propEdit.bathrooms', 'Bathrooms')"
                [value]="form().bathrooms" [error]="errors()['bathrooms']" (valueChange)="set('bathrooms', $event)" />
              <nx-field [id]="'areaSqm'" type="number" [label]="t('propEdit.area', 'Area in square metres')" [required]="true"
                [value]="form().areaSqm" [error]="errors()['areaSqm']" (valueChange)="set('areaSqm', $event)" />
              <nx-field [id]="'parkingSpaces'" type="number" [label]="t('propEdit.parking', 'Parking spaces')"
                [hint]="t('propEdit.optional', 'Optional.')"
                [value]="form().parkingSpaces" [error]="errors()['parkingSpaces']" (valueChange)="set('parkingSpaces', $event)" />
              <nx-field [id]="'floor'" type="number" [label]="t('propEdit.floor', 'Floor')"
                [hint]="t('propEdit.optional', 'Optional.')"
                [value]="form().floor" [error]="errors()['floor']" (valueChange)="set('floor', $event)" />
            </div>
          </section>

          <section class="panel">
            <h2 class="type-h3">{{ t('propEdit.location', 'Where it is') }}</h2>
            <div class="grid">
              <nx-field [id]="'city'" [label]="t('propEdit.city', 'City')" [required]="true"
                [value]="form().city" [error]="errors()['city']" (valueChange)="set('city', $event)" />
              <nx-field [id]="'district'" [label]="t('propEdit.district', 'District')" [required]="true"
                [value]="form().district" [error]="errors()['district']" (valueChange)="set('district', $event)" />
              <nx-field class="wide" [id]="'address'" [label]="t('propEdit.address', 'Address')"
                [hint]="t('propEdit.addressHint', 'Optional. The street and the building, as a buyer would read it.')"
                [value]="form().address" (valueChange)="set('address', $event)" />
              <nx-field [id]="'latitude'" type="number" [label]="t('propEdit.latitude', 'Latitude')"
                [hint]="t('propEdit.coordsHint', 'Optional. Without coordinates the unit keeps its project pin on the map.')"
                [value]="form().latitude" [error]="errors()['latitude']" (valueChange)="set('latitude', $event)" />
              <nx-field [id]="'longitude'" type="number" [label]="t('propEdit.longitude', 'Longitude')"
                [hint]="t('propEdit.optional', 'Optional.')"
                [value]="form().longitude" [error]="errors()['longitude']" (valueChange)="set('longitude', $event)" />
            </div>
          </section>

          <section class="panel">
            <h2 class="type-h3">{{ t('propEdit.placement', 'Placement') }}</h2>
            <div class="grid">
              <label class="pick">
                <span>{{ t('propEdit.project', 'Project') }}</span>
                <select id="projectId" (change)="set('projectId', $any($event.target).value)">
                  <option value="" [selected]="!form().projectId">{{ t('propEdit.noProject', 'No project') }}</option>
                  @for (option of projects(); track option.id) { <option [value]="option.id" [selected]="option.id === form().projectId">{{ option.name }}</option> }
                </select>
              </label>
              @if (canAssignAgent()) {
                <label class="pick">
                  <span>{{ t('propEdit.agent', 'Agent') }}</span>
                  <select id="agentId" (change)="set('agentId', $any($event.target).value)">
                    <option value="" [selected]="!form().agentId">{{ t('propEdit.noAgent', 'Nobody assigned') }}</option>
                    @for (option of agents(); track option.id) { <option [value]="option.id" [selected]="option.id === form().agentId">{{ option.fullName }}</option> }
                  </select>
                </label>
              } @else {
                <div class="pick">
                  <span>{{ t('propEdit.agent', 'Agent') }}</span>
                  <p class="hint">{{ agentName() ?? t('propEdit.noAgent', 'Nobody assigned') }}</p>
                  <p class="hint">{{ t('propEdit.agentAdminOnly', 'Assigning a unit to an agent is an admin task.') }}</p>
                </div>
              }
            </div>
          </section>

          <section class="panel">
            <h2 class="type-h3">{{ t('propEdit.features', 'Features') }}</h2>
            <p class="hint">{{ t('propEdit.featuresHint', 'One per row: Balcony, Covered parking, Sea view.') }}</p>
            @if (form().features.length) {
              <ul class="features">
                @for (feature of form().features; track $index) {
                  <li class="features__row">
                    <input class="features__input" type="text" [value]="feature" [attr.aria-label]="t('propEdit.feature', 'Feature') + ' ' + ($index + 1)"
                      (input)="setFeature($index, $any($event.target).value)" />
                    <button class="features__remove" type="button" [attr.aria-label]="t('propEdit.removeFeature', 'Remove this feature')"
                      (click)="removeFeature($index)">×</button>
                  </li>
                }
              </ul>
            }
            <div>
              <nx-button variant="outline" (pressed)="addFeature()">{{ t('propEdit.addFeature', 'Add a feature') }}</nx-button>
            </div>
          </section>

          <section class="panel">
            <h2 class="type-h3">{{ t('propEdit.publishing', 'Publication') }}</h2>
            <div class="grid">
              <label class="check">
                <input id="isPublished" type="checkbox" [checked]="form().isPublished" (change)="toggle('isPublished', $any($event.target).checked)" />
                <span>
                  <strong>{{ t('propEdit.isPublished', 'Published on the site') }}</strong>
                  <em>{{ t('propEdit.isPublishedHint', 'Off keeps the unit out of the public list and its page while you keep working on it.') }}</em>
                </span>
              </label>
              <label class="check">
                <input id="isFeatured" type="checkbox" [checked]="form().isFeatured" (change)="toggle('isFeatured', $any($event.target).checked)" />
                <span>
                  <strong>{{ t('propEdit.isFeatured', 'Featured on the home page') }}</strong>
                  <em>{{ t('propEdit.isFeaturedHint', 'Featured units lead the home page slider.') }}</em>
                </span>
              </label>
              <nx-field class="wide" [id]="'slug'" [label]="t('propEdit.slug', 'Web address')"
                [hint]="t('propEdit.slugHint', 'Optional. Left empty, it is built from the title.')"
                [value]="form().slug" (valueChange)="set('slug', $event)" />
            </div>
          </section>

          <section class="panel" id="photo-section">
            <h2 class="type-h3">{{ t('propEdit.photos', 'Photographs and walkthroughs') }}</h2>
            <p class="hint">{{ t('propEdit.photosHint', 'Photographs and video both live here. The first photograph is the cover - a video cannot be one, because a cover is the picture a card shows.') }}</p>

            @if (isNew()) {
              <label class="upload">
                <span class="upload__label">{{ t('propEdit.addPhotos', 'Add media') }}</span>
                <input id="photo-files" type="file" accept="image/*" multiple [disabled]="saving()" (change)="chooseNewPhotos($event)" />
              </label>
              <p class="hint">{{ t('propEdit.photosOnCreate', 'They go up as soon as the unit is saved. If one fails, the unit stays saved and the one that failed is named.') }}</p>
              @if (newPhotos().length) {
                <ul class="media">
                  @for (photo of newPhotos(); track photo.name) {
                    <li class="media__card">
                      <img class="media__image" [src]="photo.preview" [alt]="t('admin.photo', 'Photo')" />
                      <p class="media__cover">{{ photoState(photo) }}</p>
                    </li>
                  }
                </ul>
              }
            } @else {
              <label class="upload">
                <span class="upload__label">{{ t('propEdit.addPhotos', 'Add media') }}</span>
                <input id="photo-files" type="file" accept="image/*" multiple [disabled]="uploading()" (change)="onFiles($event)" />
              </label>
              @if (uploading()) {
                <p class="notice" role="status">{{ t('propEdit.uploading', 'Uploading') }}… {{ uploadProgress() ?? 0 }}%</p>
              }
              @if (!photos().length) {
                <p class="hint">{{ t('propEdit.noPhotos', 'No photographs yet.') }}</p>
              } @else {
                <ul class="media">
                  @for (photo of photos(); track photo.id) {
                    <li class="media__card">
                      <!-- A walkthrough is a video, not a photograph. Drawing every attachment in an img element turned
                           one into a broken tile; a video element with no poster is the honest thing to draw, and a
                           video that will not play says so instead of showing a broken frame. -->
                      @if (photo.kind === 'video') {
                        @if (failedVideos().has(photo.id)) {
                          <p class="media__failed">{{ t('propEdit.videoUnplayable', 'This video cannot be played. Remove it and add it again.') }}</p>
                        } @else {
                          <div class="media__video">
                            <video class="media__image" [src]="mediaUrlOf(photo.url)" preload="metadata" muted playsinline
                                   [attr.poster]="photo.posterUrl ? mediaUrlOf(photo.posterUrl) : null"
                                   (error)="videoFailed(photo.id)"></video>
                            <!-- A video with no poster is a dark rectangle: a play mark and the length are what tell a
                                 person they attached a walkthrough rather than an empty image. -->
                            <span class="media__play" aria-hidden="true">▶</span>
                            @if (durationOf(photo)) {
                              <span class="media__duration">{{ durationOf(photo) }}</span>
                            }
                          </div>
                        }
                      } @else {
                        <img class="media__image" [src]="thumb(photo)" [alt]="t('admin.photo', 'Photo')" loading="lazy" />
                      }
                      @if (photo.isCover) {
                        <p class="media__cover">{{ t('admin.cover', 'Cover') }}</p>
                      }
                      <div class="media__actions">
                        <!-- A cover is the picture a card shows, so a walkthrough is not offered as one. -->
                        @if (!photo.isCover && photo.kind !== 'video') {
                          <nx-button size="md" variant="ghost" [busy]="busyPhoto() === photo.id" (pressed)="makeCover(photo)">
                            {{ t('propEdit.makeCover', 'Make cover') }}
                          </nx-button>
                        }
                        <nx-button size="md" variant="ghost" [ariaLabel]="t('propEdit.removePhoto', 'Remove this photograph')" (pressed)="askRemovePhoto(photo)">
                          {{ t('admin.delete', 'Delete') }}
                        </nx-button>
                      </div>
                    </li>
                  }
                </ul>
              }
            }
          </section>

          <div class="actions">
            <nx-button type="submit" [busy]="saving()">{{ isNew() ? t('propEdit.create', 'Create the unit') : t('propEdit.save', 'Save the unit') }}</nx-button>
            <a class="link" routerLink="/admin/properties">{{ t('admin.cancel', 'Cancel') }}</a>
            @if (!isNew()) {
              <button class="danger" type="button" (click)="askDeleteUnit()">{{ t('propEdit.delete', 'Delete this unit') }}</button>
            }
          </div>
        </form>

        <!-- The record's own title and description stay on the form above; this is the second reading in each
             other language, shown beside them so nobody mistakes a translation for their own field. -->
        <nx-translations namespace="property" [entityKey]="propertyId()" [fields]="translationFields()" />
      }
    </div>

    @if (pendingPhoto(); as photo) {
      <nx-confirm
        [title]="t('propEdit.removePhotoTitle', 'Remove this photograph?')"
        [body]="t('propEdit.removePhotoBody', 'The file is deleted from storage and leaves this unit. Unlike a unit, a removed photograph cannot be brought back from Deleted records.')"
        [confirmLabel]="t('propEdit.removePhoto', 'Remove this photograph')"
        [workingLabel]="t('props.deleteWorking', 'Deleting') + '…'"
        [cancelLabel]="t('admin.cancel', 'Cancel')"
        [busy]="busyPhoto() === photo.id"
        (confirmed)="removePhoto(photo)"
        (cancelled)="pendingPhoto.set(null)" />
    }

    @if (pendingDeleteUnit()) {
      <nx-confirm
        [title]="t('props.deleteTitle', 'Delete this unit?') + ' ' + form().title"
        [body]="t('props.deleteBody', 'It leaves this list and the public site straight away. Nothing is erased: the unit moves to Deleted records, where you can put it back. Any viewing booked for it that has not happened yet is cancelled, and those buyers still need to be told.')"
        [confirmLabel]="t('props.deleteConfirm', 'Delete the unit')"
        [workingLabel]="t('props.deleteWorking', 'Deleting') + '…'"
        [cancelLabel]="t('admin.cancel', 'Cancel')"
        [busy]="deleting()"
        (confirmed)="deleteUnit()"
        (cancelled)="pendingDeleteUnit.set(false)" />
    }
  `,
  styleUrl: './admin-property-editor.page.scss'
})
export class AdminPropertyEditorPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly permissions = inject(PermissionsService);
  private readonly language = inject(LanguageService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly uploader = inject(UploadService);
  private readonly host = inject(ElementRef<HTMLElement>);

  readonly types = PROPERTY_TYPES;
  readonly statuses = LISTING_STATUSES;
  readonly categories = UNIT_CATEGORIES;
  readonly currencies = CURRENCIES;

  readonly isNew = signal(true);
  readonly propertyId = signal<string | null>(null);
  readonly slug = signal<string | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly banner = signal<string | null>(null);
  readonly bannerTone = signal<'ok' | 'bad'>('ok');
  readonly errors = signal<Record<string, string | null>>({});
  readonly form = signal<Draft>(blank());

  /** What the panel offers to translate, each with the unit's own text as the reference. */
  readonly translationFields = computed<TranslationField[]>(() => [
    { name: 'title', label: this.t('propEdit.title', 'Title'), stored: this.form().title },
    { name: 'description', label: this.t('propEdit.description', 'Description'), stored: this.form().description }
  ]);
  readonly projects = signal<ProjectAdmin[]>([]);
  readonly agents = signal<AdminUser[]>([]);
  /** Whether this person may read the people list at all; without it the agent field is read-only, not empty. */
  readonly canAssignAgent = signal(false);
  /** The assigned agent as the unit itself reports it, for a person who may not read the people list. */
  readonly agentName = signal<string | null>(null);
  readonly photos = signal<Media[]>([]);
  readonly uploading = signal(false);
  readonly uploadProgress = signal<number | null>(null);
  readonly busyPhoto = signal<string | null>(null);
  readonly pendingPhoto = signal<Media | null>(null);

  /**
   * Photographs chosen while the unit does not exist yet. They are held here and sent one at a time once the create
   * has answered with an id, because a photograph is stored against a unit. Nothing about saving depends on them.
   */
  readonly newPhotos = signal<{ file: File; name: string; preview: string; state: 'waiting' | 'uploading' | 'done' | 'failed'; percent: number; error: string | null }[]>([]);

  chooseNewPhotos(event: Event): void {
    const input = event.target as HTMLInputElement;
    const files = [...(input.files ?? [])];
    input.value = '';
    if (!files.length) return;
    const added = files.map(file => ({ file, name: file.name, preview: URL.createObjectURL(file), state: 'waiting' as const, percent: 0, error: null }));
    this.newPhotos.update(current => [...current, ...added]);
  }

  photoState(photo: { name: string; state: string; percent: number; error: string | null }): string {
    if (photo.state === 'failed') return `${photo.name}: ${photo.error ?? this.t('propEdit.photoFailed', 'That photograph was not uploaded.')}`;
    if (photo.state === 'done') return `${photo.name}: ${this.t('propEdit.photoDone', 'Uploaded')}`;
    if (photo.state === 'uploading') return `${photo.name}: ${this.t('propEdit.uploading', 'Uploading')}… ${photo.percent}%`;
    return `${photo.name}: ${this.t('propEdit.photoWaiting', 'Waiting')}`;
  }

  /**
   * Sends the chosen photographs to a unit that now exists. It never throws: a failed picture is recorded against its
   * own name and the rest carry on, because the unit is already saved and losing one picture must not lose it.
   */
  private async uploadNewPhotos(propertyId: string): Promise<string[]> {
    const pending = this.newPhotos();
    if (!pending.length) return [];
    const failed: string[] = [];
    let cover = false;
    for (const photo of pending) {
      this.newPhotos.update(current => current.map(item => item === photo ? { ...item, state: 'uploading', percent: 0 } : item));
      try {
        await this.uploader.upload(photo.file, {
          propertyId,
          isCover: cover,
          onProgress: percent => this.newPhotos.update(current => current.map(item => item === photo ? { ...item, percent } : item))
        });
        cover = true;
        this.newPhotos.update(current => current.map(item => item === photo ? { ...item, state: 'done', percent: 100 } : item));
      } catch (error) {
        const message = this.failure(error, this.t('propEdit.photoFailed', 'That photograph was not uploaded.'));
        failed.push(`${photo.name}: ${message}`);
        this.newPhotos.update(current => current.map(item => item === photo ? { ...item, state: 'failed', error: message } : item));
      }
    }
    return failed;
  }
  readonly pendingDeleteUnit = signal(false);
  readonly deleting = signal(false);

  /**
   * The unit on the workspace's own site. The site answers under /s/<workspace>, so a link without it works only in a
   * browser that already carries the workspace and lands everyone else on the platform's page.
   */
  readonly publicUrl = computed(() => {
    const slug = this.auth.workspace()?.slug;
    const site = slug ? `/s/${slug}` : '';
    return `${location.origin}${site}/properties/${this.slug() ?? ''}`;
  });

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  async ngOnInit(): Promise<void> {
    const id = this.route.snapshot.paramMap.get('id');
    const isNew = !id || id === 'new';
    this.isNew.set(isNew);
    if (!isNew) this.propertyId.set(id);

    try {
      if (!this.auth.user()) await this.auth.restore();
      // The permission component, not the role: a Manager granted admin.listings runs the inventory too.
      await this.permissions.load();
      if (!this.auth.isAuthenticated() || !this.permissions.visible('admin.listings')) {
        this.loadError.set(this.t('props.notAdmin', 'Managing the inventory is an admin task. Ask an admin for access.'));
        return;
      }
      await this.loadChoices();
      if (!isNew) {
        await this.loadProperty(id!);
        // A unit saved from the create screen lands here, and the next thing it needs is its photographs.
        const state = history.state as { created?: boolean; photoFailures?: string[] } | null;
        if (state?.created) {
          const failed = state.photoFailures ?? [];
          // The unit is saved either way. What failed is named, with the reason the server gave, so nothing is
          // silently missing from the listing the person just wrote.
          this.bannerTone.set(failed.length ? 'bad' : 'ok');
          this.banner.set(failed.length
            ? `${this.t('propEdit.createdSomePhotos', 'The unit was saved, but these photographs were not uploaded:')} ${failed.join('; ')}`
            : this.t('propEdit.created', 'Unit created with its photographs.'));
        }
      }
    } catch (error) {
      this.loadError.set(this.failure(error, this.t('propEdit.loadFailed', 'That unit could not be read just now.')));
    } finally {
      this.loading.set(false);
    }
  }

  set<K extends keyof Draft>(key: K, value: Draft[K]): void {
    this.form.update(current => ({ ...current, [key]: value }));
    if (key !== 'features') this.errors.update(current => ({ ...current, [key as string]: null }));
    this.banner.set(null);
  }

  toggle(key: 'isPublished' | 'isFeatured', value: boolean): void { this.set(key, value); }

  addFeature(): void { this.form.update(current => ({ ...current, features: [...current.features, ''] })); }

  setFeature(index: number, value: string): void {
    this.form.update(current => {
      const features = [...current.features];
      features[index] = value;
      return { ...current, features };
    });
  }

  removeFeature(index: number): void {
    this.form.update(current => ({ ...current, features: current.features.filter((_, i) => i !== index) }));
  }

  typeLabel(type: string): string { return type.charAt(0).toUpperCase() + type.slice(1); }
  statusLabel(status: string): string { return this.t(`property.status.${status}`, status.charAt(0).toUpperCase() + status.slice(1)); }
  categoryLabel(category: string): string {
    const words = category.replace(/-/g, ' ');
    return this.t(`property.category.${category}`, words.charAt(0).toUpperCase() + words.slice(1));
  }

  /** Videos whose source would not load: a tile that says so beats a broken frame nobody can explain. */
  readonly failedVideos = signal<Set<string>>(new Set());

  videoFailed(id: string): void {
    this.failedVideos.set(new Set([...this.failedVideos(), id]));
  }

  /** The length of a walkthrough, as a person reads it: 1:05, not 65 seconds. */
  durationOf(photo: Media): string {
    const seconds = Math.round(photo.durationSeconds ?? 0);
    if (!seconds) return '';
    const minutes = Math.floor(seconds / 60);
    return `${minutes}:${String(seconds % 60).padStart(2, '0')}`;
  }

  mediaUrlOf(url: string | null): string {
    return mediaUrl(url) ?? '';
  }

  thumb(photo: Media): string {
    const smallest = [...(photo.variants ?? [])].sort((a, b) => a.width - b.width)[0];
    return mediaUrl(smallest?.url ?? photo.url) ?? '';
  }

  async onFiles(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = [...(input.files ?? [])];
    input.value = '';
    const id = this.propertyId();
    if (!files.length || !id) return;

    this.uploading.set(true);
    this.banner.set(null);
    try {
      let first = this.photos().length === 0;
      for (const file of files) {
        this.uploadProgress.set(0);
        await this.uploader.upload(file, {
          propertyId: id,
          isCover: first,
          onProgress: percent => this.uploadProgress.set(percent)
        });
        first = false;
      }
      await this.loadPhotos(id);
    } catch (error) {
      this.bannerTone.set('bad');
      this.banner.set(this.failure(error, this.t('propEdit.photoFailed', 'That photograph was not uploaded.')));
    } finally {
      this.uploading.set(false);
      this.uploadProgress.set(null);
    }
  }

  askRemovePhoto(photo: Media): void { this.pendingPhoto.set(photo); }

  async makeCover(photo: Media): Promise<void> {
    const id = this.propertyId();
    if (!id) return;
    this.busyPhoto.set(photo.id);
    try {
      await this.api.post(`/api/admin/media/${photo.id}/cover`, {}).toPromise();
      await this.loadPhotos(id);
    } catch (error) {
      this.bannerTone.set('bad');
      this.banner.set(this.failure(error, this.t('admin.coverFailed', 'The cover was not changed.')));
    } finally {
      this.busyPhoto.set(null);
    }
  }

  async removePhoto(photo: Media): Promise<void> {
    const id = this.propertyId();
    if (!id) return;
    this.busyPhoto.set(photo.id);
    try {
      await this.api.delete(`/api/admin/media/${photo.id}`).toPromise();
      this.pendingPhoto.set(null);
      await this.loadPhotos(id);
    } catch (error) {
      this.pendingPhoto.set(null);
      this.bannerTone.set('bad');
      this.banner.set(this.failure(error, this.t('admin.deleteFailed', 'That file was not deleted.')));
    } finally {
      this.busyPhoto.set(null);
    }
  }

  askDeleteUnit(): void { this.pendingDeleteUnit.set(true); }

  async deleteUnit(): Promise<void> {
    const id = this.propertyId();
    if (!id) return;
    this.deleting.set(true);
    try {
      await this.api.delete(`/api/admin/properties/${id}`).toPromise();
      this.pendingDeleteUnit.set(false);
      await this.router.navigateByUrl('/admin/properties');
    } catch (error) {
      this.pendingDeleteUnit.set(false);
      this.bannerTone.set('bad');
      this.banner.set(this.failure(error, this.t('props.deleteFailed', 'That unit was not deleted. Try again.')));
    } finally {
      this.deleting.set(false);
    }
  }

  async save(): Promise<void> {
    const errors = this.validate();
    this.errors.set(errors);
    if (Object.keys(errors).length) {
      this.bannerTone.set('bad');
      this.banner.set(this.t('propEdit.checkFields', 'Check the fields marked in red.'));
      focusFirstInvalid(this.host.nativeElement as HTMLElement);
      return;
    }

    this.saving.set(true);
    this.banner.set(null);
    try {
      const body = this.body();
      if (this.isNew()) {
        const created = await this.api.post<{ id: string; slug: string }>('/api/admin/properties', body).toPromise();
        if (!created?.id) throw new Error('The server did not return the new unit.');
        // The unit exists from here on. Whatever happens to its photographs, it is saved.
        const photoFailures = await this.uploadNewPhotos(created.id);
        await this.router.navigate(['/admin/properties', created.id], { state: { created: true, photoFailures } });
      } else {
        await this.api.put(`/api/admin/properties/${this.propertyId()}`, body).toPromise();
        this.bannerTone.set('ok');
        this.banner.set(this.t('admin.saved', 'Saved.'));
        await this.loadProperty(this.propertyId()!);
      }
    } catch (error) {
      this.bannerTone.set('bad');
      this.banner.set(this.failure(error, this.t('propEdit.saveFailed', 'That was not saved. Check the fields and try again.')));
    } finally {
      this.saving.set(false);
    }
  }

  private validate(): Record<string, string | null> {
    const form = this.form();
    const errors: Record<string, string | null> = {};
    const required = this.t('propEdit.required', 'This is required.');
    const number = this.t('propEdit.numberInvalid', 'Enter a number.');

    if (!form.title.trim()) errors['title'] = required;
    else if (form.title.trim().length > 240) errors['title'] = this.t('propEdit.titleLong', 'Keep the title to 240 characters or fewer.');
    if (!form.city.trim()) errors['city'] = required;
    if (!form.district.trim()) errors['district'] = required;

    const price = Number(form.price);
    if (form.price.trim() === '' || Number.isNaN(price)) errors['price'] = required;
    else if (price < 0) errors['price'] = this.t('propEdit.priceNegative', 'A price cannot be negative.');

    const area = Number(form.areaSqm);
    if (form.areaSqm.trim() === '' || Number.isNaN(area)) errors['areaSqm'] = required;
    else if (area <= 0) errors['areaSqm'] = this.t('propEdit.areaInvalid', 'The area has to be greater than zero.');

    for (const key of ['bedrooms', 'bathrooms', 'parkingSpaces', 'floor'] as const) {
      const value = form[key].trim();
      if (!value) continue;
      const parsed = Number(value);
      if (Number.isNaN(parsed) || parsed < 0 || !Number.isInteger(parsed)) errors[key] = number;
    }

    for (const key of ['latitude', 'longitude'] as const) {
      const value = form[key].trim();
      if (!value) continue;
      const parsed = Number(value);
      const limit = key === 'latitude' ? 90 : 180;
      if (Number.isNaN(parsed) || Math.abs(parsed) > limit) {
        errors[key] = this.t('propEdit.coordinateInvalid', 'Enter a number between -' + limit + ' and ' + limit + '.');
      }
    }

    return errors;
  }

  private body(): PropertyUpsert {
    const form = this.form();
    const int = (value: string): number => (value.trim() === '' ? 0 : Math.trunc(Number(value)));
    const optionalInt = (value: string): number | null => (value.trim() === '' ? null : Math.trunc(Number(value)));
    const optionalNumber = (value: string): number | null => (value.trim() === '' ? null : Number(value));

    return {
      title: form.title.trim(),
      description: form.description.trim() ? form.description.trim() : null,
      type: form.type,
      status: form.status,
      category: form.category || null,
      price: Number(form.price),
      currency: form.currency,
      bedrooms: int(form.bedrooms),
      bathrooms: int(form.bathrooms),
      areaSqm: Number(form.areaSqm),
      parkingSpaces: optionalInt(form.parkingSpaces),
      floor: optionalInt(form.floor),
      city: form.city.trim(),
      district: form.district.trim(),
      address: form.address.trim() ? form.address.trim() : null,
      latitude: optionalNumber(form.latitude),
      longitude: optionalNumber(form.longitude),
      projectId: form.projectId || null,
      agentId: form.agentId || null,
      isPublished: form.isPublished,
      isFeatured: form.isFeatured,
      features: form.features.map(feature => feature.trim()).filter(Boolean),
      slug: form.slug.trim() ? form.slug.trim() : null
    };
  }

  /** The detail read is the only place a draft comes back: the public read hides it by design. */
  private async loadProperty(id: string): Promise<void> {
    const property = await this.api.get<PropertyDetail>(`/api/admin/properties/${id}`).toPromise();
    if (!property) throw new Error('The unit was not returned.');
    this.slug.set(property.slug);
    this.form.set({
      title: property.title ?? '',
      description: property.description ?? '',
      type: (property.type ?? '').toLowerCase(),
      status: property.status,
      price: String(property.price ?? ''),
      currency: property.currency || 'EGP',
      bedrooms: String(property.bedrooms ?? 0),
      bathrooms: String(property.bathrooms ?? 0),
      areaSqm: String(property.areaSqm ?? ''),
      parkingSpaces: property.parkingSpaces === null || property.parkingSpaces === undefined ? '' : String(property.parkingSpaces),
      floor: property.floor === null || property.floor === undefined ? '' : String(property.floor),
      city: property.city ?? '',
      district: property.district ?? '',
      address: property.address ?? '',
      latitude: property.latitude === null || property.latitude === undefined ? '' : String(property.latitude),
      longitude: property.longitude === null || property.longitude === undefined ? '' : String(property.longitude),
      projectId: property.projectId ?? '',
      agentId: property.agentId ?? '',
      isPublished: property.isPublished,
      isFeatured: property.isFeatured,
      slug: property.slug ?? '',
      category: property.category ?? '',
      features: property.features ?? []
    });
    // The unit names its own agent, so a person who may not read the people list still sees who has it.
    this.agentName.set(property.agentName ?? null);
    await this.loadPhotos(id);
  }

  private async loadPhotos(id: string): Promise<void> {
    const result = await this.api
      .get<PagedResult<Media>>('/api/admin/media', { propertyId: id, pageSize: 60 })
      .toPromise();
    this.photos.set(result?.items ?? []);
  }

  /**
   * The pickers the form offers.
   *
   * People are a granted privilege rather than a role: the API answers 403 to a manager who was not granted
   * admin.users, and that refusal is correct. Asking anyway is what was wrong - and because both reads shared one
   * Promise.all, the refusal took the project picker with it and then replaced the whole screen with an error, so a
   * manager holding admin.listings could not create a unit at all and was told their role was the problem. Each read
   * is now asked only when the session says this person may make it, and neither can fail the other.
   */
  private async loadChoices(): Promise<void> {
    const mayReadPeople = this.permissions.can('GET', '/api/admin/users');
    this.canAssignAgent.set(mayReadPeople);
    const [projects, users] = await Promise.all([
      this.optional<ProjectAdmin[]>('/api/admin/projects'),
      mayReadPeople ? this.optional<PagedResult<AdminUser>>('/api/admin/users', { pageSize: 100 }) : Promise.resolve(null)
    ]);
    this.projects.set(projects ?? []);
    this.agents.set((users?.items ?? []).filter(user => user.isActive));
  }

  /** A read the screen can live without: it answers null instead of failing the form the person came here to fill. */
  private optional<T>(path: string, params?: Record<string, string | number | boolean | null | undefined>): Promise<T | null> {
    return this.api.get<T>(path, params).toPromise().then(result => result ?? null).catch(() => null);
  }

  private failure(error: unknown, fallback: string): string {
    const detail = (error as { error?: { detail?: string } })?.error?.detail;
    if (detail) return detail;
    const status = (error as { status?: number })?.status;
    if (status === 400 || status === 409 || status === 403) return fallback;
    return describeApiError(error, (key, value) => this.t(key, value));
  }
}
