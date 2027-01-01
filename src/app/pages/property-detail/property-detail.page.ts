import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { DecimalPipe } from '@angular/common';
import { ApiService } from '../../core/api.service';
import { MediaUrlPipe, mediaUrl } from '../../core/media-url';
import { bundledPropertyPhoto } from '../../core/bundled-photo';
import { LanguageService } from '../../core/language.service';
import { ContentService } from '../../core/content.service';
import { PropertyDetail } from '../../core/models';
import { NxSection } from '../../shared/nx-section/nx-section';
import { NxBadge } from '../../shared/nx-badge/nx-badge';
import { NxButton } from '../../shared/nx-button/nx-button';
import { LeadForm } from '../../shared/lead-form/lead-form';
import { ViewingForm } from '../../shared/viewing-form/viewing-form';

@Component({
  selector: 'app-property-detail',
  imports: [MediaUrlPipe, RouterLink, DecimalPipe, NxSection, NxBadge, NxButton, LeadForm, ViewingForm],
  template: `
    @if (loading()) {
      <div class="container loading">{{ t('common.loading', 'Loading') }}…</div>
    } @else if (!property()) {
      <div class="container loading" role="alert">{{ t('property.notFound', 'That property could not be found.') }}</div>
    } @else {
      <nx-section surface="dark" [tight]="true">
        <a class="back" routerLink="/properties">← {{ t('property.back', 'All properties') }}</a>
        <div class="head">
          <div>
            <p class="meta">{{ p()!.type }} · {{ p()!.district }}, {{ p()!.city }}</p>
            <h1 class="type-display">{{ p()!.title }}</h1>
          </div>
          <div class="head__price">
            <p class="price">{{ p()!.price | number: '1.0-0' }} {{ p()!.currency }}</p>
            <nx-badge [tone]="'available'">{{ p()!.status }}</nx-badge>
          </div>
        </div>

        <div class="gallery">
          <!-- The hero is the unit's first photograph; with none, the bundled picture for this slug stands in, the
               same one the listing card shows, so the page never opens on an empty space. -->
          @if (heroImage()) {
            <img class="gallery__hero" [src]="heroImage()" [alt]="p()!.title" loading="eager" width="1600" height="1000"
                 (error)="heroFailed()" />
          }
          @for (url of restImages(); track url) {
            <img [src]="url" [alt]="p()!.title" loading="lazy" width="1600" height="1000" />
          }
          <!-- A walkthrough attached to a unit was filtered out of this page entirely, so a paid video silently never
               appeared on the listing. It is drawn as a video, poster or not, and one that will not play says so. -->
          @for (video of videos(); track video.url) {
            @if (failedVideos().has(video.url)) {
              <p class="gallery__failed">{{ t('property.videoUnplayable', 'This walkthrough cannot be played right now.') }}</p>
            } @else {
              <video class="gallery__video" [src]="video.url" preload="metadata" controls playsinline
                     [attr.poster]="video.poster ?? heroImage()" (error)="videoFailed(video.url)"></video>
            }
          }
        </div>

        <div class="body">
          <div>
            <h2 class="type-h2">{{ t('property.about', 'About this property') }}</h2>
            <p class="type-body-lg muted-on-dark">{{ p()!.description }}</p>
            <ul class="features">
              @for (feature of p()!.features; track feature) { <li>{{ feature }}</li> }
            </ul>
            <dl class="facts">
              <div><dt>{{ t('property.beds', 'Bedrooms') }}</dt><dd>{{ p()!.bedrooms }}</dd></div>
              <div><dt>{{ t('property.baths', 'Bathrooms') }}</dt><dd>{{ p()!.bathrooms }}</dd></div>
              <div><dt>{{ t('property.area', 'Area') }}</dt><dd>{{ p()!.areaSqm | number: '1.0-0' }} m²</dd></div>
              <div><dt>{{ t('property.parking', 'Parking') }}</dt><dd>{{ p()!.parkingSpaces ?? '—' }}</dd></div>
              <div><dt>{{ t('property.agent', 'Advisor') }}</dt><dd>{{ p()!.agentName || '—' }}</dd></div>
              @if (p()!.projectName) {
                <div><dt>{{ t('property.project', 'Project') }}</dt><dd><a [routerLink]="['/projects', p()!.projectSlug]">{{ p()!.projectName }}</a></dd></div>
              }
            </dl>
          </div>
          <aside class="enquiry">
            <h2 class="type-h3">{{ t('property.enquire', 'Request a viewing') }}</h2>
            <app-viewing-form [propertyId]="p()!.id" />
            <h2 class="type-h3 enquiry__second">{{ t('property.ask', 'Ask an advisor') }}</h2>
            <app-lead-form [propertyId]="p()!.id" />
          </aside>
        </div>
      </nx-section>
    }
  `,
  styleUrl: './property-detail.page.scss'
})
export class PropertyDetailPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly route = inject(ActivatedRoute);
  private readonly language = inject(LanguageService);
  private readonly content = inject(ContentService);

  readonly property = signal<PropertyDetail | null>(null);
  readonly loading = signal(true);
  /** A hero that stops resolving must not leave a hole: the bundled picture takes over, as it does on the card. */
  private readonly heroBroken = signal(false);
  private readonly photos = computed(() => (this.property()?.media ?? [])
    .filter(media => media.kind === 'image')
    .map(media => mediaUrl(media.url))
    .filter((url): url is string => !!url));
  readonly heroImage = computed(() => {
    const photos = this.photos();
    return !this.heroBroken() && photos.length ? photos[0] : bundledPropertyPhoto(this.property()?.slug ?? '');
  });
  readonly restImages = computed(() => this.photos().slice(1));

  /**
   * The unit's walkthroughs. A stored-as-sent video has no poster frame, so the page falls back to the hero picture
   * rather than a black box; the video element itself is what makes it playable.
   */
  readonly videos = computed(() => (this.property()?.media ?? [])
    .filter(media => media.kind === 'video' && !!media.url)
    .map(media => ({ url: mediaUrl(media.url) ?? '', poster: mediaUrl(media.posterUrl) }))
    .filter(video => !!video.url));

  readonly failedVideos = signal<Set<string>>(new Set());

  videoFailed(url: string): void {
    this.failedVideos.set(new Set([...this.failedVideos(), url]));
  }
  p(): PropertyDetail | null { return this.property(); }

  async ngOnInit(): Promise<void> {
    if (!this.content.site()) await this.content.load();
    const slug = this.route.snapshot.paramMap.get('slug');
    try {
      const property = await this.api.get<PropertyDetail>(`/api/properties/${slug}`, { lang: this.language.current() }).toPromise();
      this.property.set(property ?? null);
    } finally {
      this.loading.set(false);
    }
  }

  heroFailed(): void { this.heroBroken.set(true); }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }
}
