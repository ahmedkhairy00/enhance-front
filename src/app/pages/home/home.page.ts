import { Component, DestroyRef, ElementRef, HostListener, OnInit, afterNextRender, computed, effect, inject, signal, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DecimalPipe } from '@angular/common';
import { ContentService } from '../../core/content.service';
import { LanguageService } from '../../core/language.service';
import { ApiService } from '../../core/api.service';
import { MediaUrlPipe } from '../../core/media-url';
import { PagedResult, PropertySummary, PROPERTY_TYPES, ProjectSummary, Section, SectionItem, TeamMember } from '../../core/models';
import { NxSection } from '../../shared/nx-section/nx-section';
import { NxHero } from '../../shared/nx-hero/nx-hero';
import { NxSearchStrip } from '../../shared/nx-search-strip/nx-search-strip';
import { NxEyebrow } from '../../shared/nx-eyebrow/nx-eyebrow';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxPropertyCard } from '../../shared/nx-property-card/nx-property-card';
import { LeadForm } from '../../shared/lead-form/lead-form';
import { NxVisible } from '../../shared/nx-visible/nx-visible.directive';
import { PermissionsService } from '../../core/permissions.service';

/**
 * Turns a name into a stable number in 1..count, so the same record always lands on the same photograph
 * instead of shuffling on every render.
 */
function pick(seed: string, count: number): number {
  let sum = 0;
  for (let i = 0; i < seed.length; i++) sum = (sum * 31 + seed.charCodeAt(i)) % 100003;
  return (sum % count) + 1;
}

@Component({
  selector: 'app-home',
  imports: [MediaUrlPipe, RouterLink, DecimalPipe, NxSection, NxHero, NxSearchStrip, NxEyebrow, NxButton, NxPropertyCard, LeadForm, NxVisible],
  template: `
    @if (content.loading()) {
      <div class="container loading">{{ t('common.loading', 'Loading content') }}…</div>
    } @else {
      <!-- No branch for a failed content call: a site whose API is down, or whose workspace does not exist yet,
           is still a shop front. blocks() falls back to the composed landing page, so there is always something
           complete to look at instead of an error where the hero should be. -->
      @for (block of blocks(); track block.id) {
        @switch (block.kind) {
          @case ('hero') {
            <div [id]="block.key">
              <!-- The hero reads its words from the dictionary and from its own settings in the current
                   language, so the composed default content cannot leak English into another language. -->
              <nx-hero />
              <nx-search-strip />
            </div>

            @if (showCounts()) {
              <section class="counts-band" [attr.aria-label]="t('home.counts', 'The catalogue at a glance')">
                <div class="container counts-band__inner">
                  <div>
                    <span class="type-display-xl counts-band__value">{{ totals().properties }}</span>
                    <span class="type-caption counts-band__label">{{ t('home.count.properties', 'Properties') }}</span>
                  </div>
                  <div>
                    <span class="type-display-xl counts-band__value">{{ totals().projects }}</span>
                    <span class="type-caption counts-band__label">{{ t('home.count.projects', 'Projects') }}</span>
                  </div>
                  <!-- Two figures, not three. How many languages the software speaks is a fact about the software,
                       not about the homes, and a buyer reading a brokerage's site is not shopping for it. -->
                </div>
              </section>
            }
          }

          @case ('featuredproperties') {
            <nx-section surface="light" [anchor]="block.key">
              <header class="head">
                <div>
                  <nx-eyebrow [text]="block.eyebrow || ''" [onLight]="true" />
                  <h2 class="type-h1 head__title">
                    @for (line of titleLines(block.title); track $index) {
                      <span class="head__title-line" [class.head__title-line--accent]="$index === 1">{{ line }}</span>
                    }
                  </h2>
                  @if (block.subtitle) {
                    <p class="type-body-lg muted-on-light head__sub">{{ block.subtitle }}</p>
                  }
                </div>
              </header>

              <nav class="chips" [attr.aria-label]="t('properties.type', '')">
                <a class="chip chip--active" routerLink="/properties">{{ t('properties.any', '') }}</a>
                @for (option of propertyTypes; track option) {
                  <a class="chip" [routerLink]="['/properties']" [queryParams]="{ type: option }">{{ typeLabel(option) }}</a>
                }
              </nav>

              @if (featured().length) {
                <div class="cards">
                  @for (property of featured(); track property.id) {
                    <nx-property-card [property]="property" />
                  }
                </div>
              } @else {
                <p class="muted-on-light empty">{{ t('home.empty.properties', 'New homes are being added. Tell us what you are looking for and we will call you when one matches.') }}</p>
              }

              @if (block.actionLabel) {
                <div class="cards__foot">
                  <a class="cards__more" [routerLink]="block.actionUrl || '/properties'">{{ block.actionLabel }}</a>
                </div>
              }
            </nx-section>
          }

          @case ('projects') {
            <nx-section surface="dark" [anchor]="block.key">
              <header class="head">
                <div>
                  <nx-eyebrow [text]="block.eyebrow || ''" />
                  <h2 class="type-h1">{{ block.title }}</h2>
                  @if (block.subtitle) {
                    <p class="type-body-lg muted-on-dark head__sub">{{ block.subtitle }}</p>
                  }
                </div>
                @if (block.actionLabel) {
                  <a class="head__link head__link--light" [routerLink]="block.actionUrl || '/projects'">{{ block.actionLabel }}</a>
                }
              </header>

              @if (projects().length) {
                <div class="rail__head" [hidden]="!railOverflows()">
                  <button type="button" class="rail__arrow" [disabled]="railAtStart()" (click)="scrollRail(-1)"
                    [attr.aria-label]="t('common.previous', 'Previous')">
                    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
                  </button>
                  <button type="button" class="rail__arrow" [disabled]="railAtEnd()" (click)="scrollRail(1)"
                    [attr.aria-label]="t('common.next', 'Next')">
                    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 4l8 8-8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
                  </button>
                </div>
                <div class="projects" #rail (scroll)="updateRail()">
                  @for (project of projects(); track project.id) {
                    <a class="project" [routerLink]="['/projects', project.slug]">
                      <span class="project__media">
                        <img [src]="(project.coverUrl | mediaUrl) || projectImage(project)" [alt]="project.name" loading="lazy"
                          width="900" height="1125" (error)="projectImageFailed($event, project)" />
                      </span>
                      <span class="project__body">
                        <span class="type-caption project__meta">
                          {{ project.city }} · {{ project.propertyCount }} {{ t('common.properties', 'properties') }}
                        </span>
                        <span class="type-h2 project__name">{{ project.name }}</span>
                        @if (project.description) {
                          <span class="muted-on-dark project__desc">{{ project.description }}</span>
                        }
                        <span class="project__more">{{ t('common.view', 'View project') }}</span>
                      </span>
                    </a>
                  }
                </div>
              } @else {
                <p class="muted-on-dark empty">{{ t('home.empty.projects', 'Developments we represent will appear here as they launch.') }}</p>
              }
            </nx-section>
          }

          @case ('categories') {
            <nx-section surface="dark" [anchor]="block.key">
              <header class="categories__head">
                <nx-eyebrow [text]="block.eyebrow || ''" />
                <h2 class="type-h1 head__title head__title--inline">
                  @for (line of titleLines(block.title); track $index) {
                    <span class="head__title-line" [class.head__title-line--accent]="$index === 1">{{ line }}</span>
                  }
                </h2>
              </header>

              <!-- One tile per type the catalogue actually holds, in catalogue order: a type with nothing behind it
                   would be a dead link, and the reference's six columns carry its own Dubai inventory, not ours. -->
              <ul class="categories">
                @for (tile of categoryTiles(); track tile.type) {
                  <li class="categories__tile">
                    <a [routerLink]="['/properties']" [queryParams]="{ type: tile.type }">
                      <svg class="categories__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                        <path [attr.d]="typeGlyph(tile.type)" />
                      </svg>
                      <span class="categories__label">{{ typeLabel(tile.type) }}</span>
                      <span class="categories__count">{{ tile.count }}</span>
                    </a>
                  </li>
                }
              </ul>
            </nx-section>
          }

          @case ('stats') {
            <!-- The reference sets this band flat: a raised surface, the figures in a row divided by hairlines.
                 No photograph, no heading. A figure only appears when a workspace has put a value and a label
                 behind it, so nothing here is a promise the business has not made. -->
            <section class="stats-band" [id]="block.key">
              <div class="container">
                <dl class="stats__grid">
                  @for (item of block.items; track item.id) {
                    <div class="stats__item">
                      <dt class="stats__value">{{ item.value }}</dt>
                      <dd class="type-caption stats__label">{{ item.label }}</dd>
                    </div>
                  }
                </dl>
              </div>
            </section>
          }

          @case ('offering') {
            <nx-section surface="dark" [anchor]="block.key">
              <div class="offering">
                <figure class="offering__figure">
                  <img [src]="(block.imageUrl | mediaUrl) || '/assets/images/photos/why-us.jpg'" [alt]="block.title" loading="lazy"
                    width="900" height="1200" />
                  <!-- The badge is drawn only when a workspace has put a number and a label behind it; nothing is
                       seeded, because the number would be a claim about the business. -->
                  @if (badge(block); as b) {
                    <div class="offering__badge">
                      <span class="offering__badge-value">{{ b.value }}</span>
                      <span class="type-caption offering__badge-label">{{ b.label }}</span>
                    </div>
                  }
                </figure>
                <div class="offering__intro">
                  <nx-eyebrow [text]="block.eyebrow || ''" [onLight]="false" />
                  <h2 class="type-h1 head__title">
                    @for (line of titleLines(block.title); track $index) {
                      <span class="head__title-line" [class.head__title-line--accent]="$index === 1">{{ line }}</span>
                    }
                  </h2>
                  <span class="offering__rule" aria-hidden="true"></span>
                  @if (block.subtitle) {
                    <p class="type-body-lg muted-on-dark">{{ block.subtitle }}</p>
                  }
                  @if (block.actionLabel) {
                    <a class="head__link head__link--light" [routerLink]="block.actionUrl || '/properties'">{{ block.actionLabel }}</a>
                  }
                </div>
                <ul class="offering__items">
                  @for (item of block.items; track item.id) {
                    <li>
                      <!-- The reference draws a glyph above each promise; the number stays in the data but out of
                           the visual. -->
                      <svg class="offering__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                        @if ($index === 0) {
                          <path d="M12 3a4 4 0 1 1 0 8 4 4 0 0 1 0-8Zm0 8v10M8.5 21h7" />
                          <circle cx="12" cy="7" r="2" />
                        } @else if ($index === 1) {
                          <path d="M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6l7-3Z" />
                          <path d="M9 12l2 2 4-4" />
                        } @else if ($index === 2) {
                          <circle cx="8" cy="8" r="3.5" />
                          <path d="M10.5 10.5 19 19M16 16l2-2M18.5 18.5 20 17" />
                        } @else {
                          <path d="M4 20V4M4 20h16" />
                          <path d="M7 16l4-5 3 3 5-7" />
                        }
                      </svg>
                      <h3 class="type-h3">{{ item.title }}</h3>
                      <p class="muted-on-dark">{{ item.body }}</p>
                    </li>
                  }
                </ul>
              </div>
            </nx-section>
          }

          @case ('richtext') {
            <!-- A full-bleed photograph with words on it. Every word here is a slot: the workspace fills the
                 eyebrow, the heading (a | marks the line set in gold italic), the paragraph and the button.
                 Nothing is seeded, so until the business writes its own line this block renders nothing. -->
            @if (block.title || block.body) {
              <section class="vision" [id]="block.key">
                <img class="vision__img" [src]="(block.imageUrl | mediaUrl) || '/assets/images/photos/hero-2.jpg'" alt=""
                  loading="lazy" width="1920" height="1080" />
                <div class="vision__scrim" aria-hidden="true"></div>
                <div class="container vision__inner">
                  @if (block.eyebrow) {
                    <nx-eyebrow [text]="block.eyebrow" [onLight]="false" />
                  }
                  @if (block.title) {
                    <h2 class="type-display head__title vision__title">
                      @for (line of titleLines(block.title); track $index) {
                        <span class="head__title-line" [class.head__title-line--accent]="$index === titleLines(block.title).length - 1 && $index > 0">{{ line }}</span>
                      }
                    </h2>
                  }
                  @if (block.body) {
                    <p class="type-body-lg muted-on-dark vision__body">{{ block.body }}</p>
                  }
                  @if (block.actionLabel) {
                    <a class="vision__action" [routerLink]="block.actionUrl || '/properties'">{{ block.actionLabel }}</a>
                  }
                </div>
              </section>
            }
          }

          @case ('testimonials') {
            <!-- Nothing published, nothing shown: a heading over an empty block is worse than no block. -->
            @if (block.items.length) {
            <nx-section *nxVisible="'site.testimonials'" surface="dark" [anchor]="block.key">
              <header class="head">
                <div>
                  <nx-eyebrow [text]="block.eyebrow || ''" />
                  <h2 class="type-h1">{{ block.title }}</h2>
                </div>
              </header>
              <div class="quotes">
                @for (item of block.items; track item.id) {
                  <blockquote>
                    <p class="quotes__text">{{ item.body }}</p>
                    <footer class="quotes__who">{{ item.title }}<span>{{ item.label }}</span></footer>
                  </blockquote>
                }
              </div>
            </nx-section>
            }
          }

          @case ('team') {
            <!-- Cards come from the workspace's own staff accounts, never from seeded people. No staff, no block. -->
            @if (teamMembers().length) {
              <nx-section surface="dark" [anchor]="block.key">
                <header class="head">
                  <div>
                    <nx-eyebrow [text]="block.eyebrow || ''" />
                    <h2 class="type-h1 head__title">
                      @for (line of titleLines(block.title); track $index) {
                        <span class="head__title-line" [class.head__title-line--accent]="$index === 1">{{ line }}</span>
                      }
                    </h2>
                  </div>
                  <!-- The arrows are the hand control; the row also walks itself and holds still while it is being read. -->
                  @if (teamMembers().length > 1) {
                    <div class="rail__head head__rail">
                      <!-- A keyboard user has no hover, so the walk gets a real control: stop it, and it stays stopped. -->
                      @if (teamOverflows() || teamPaused()) {
                        <button type="button" class="rail__arrow rail__play" (click)="toggleTeam()"
                          [attr.aria-pressed]="teamPaused()"
                          [attr.aria-label]="teamPaused() ? t('home.teamPlay', 'Play the advisors row') : t('home.teamPause', 'Pause the advisors row')">
                          @if (teamPaused()) {
                            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M8 5l11 7-11 7z" fill="currentColor" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg>
                          } @else {
                            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 5v14M15 5v14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>
                          }
                        </button>
                      }
                      <button type="button" class="rail__arrow" [disabled]="teamAtStart()" (click)="scrollTeam(-1)"
                        [attr.aria-label]="t('common.previous', 'Previous')">
                        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
                      </button>
                      <button type="button" class="rail__arrow" [disabled]="teamAtEnd()" (click)="scrollTeam(1)"
                        [attr.aria-label]="t('common.next', 'Next')">
                        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M9 4l8 8-8 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>
                      </button>
                    </div>
                  }
                </header>
                <div class="team-rail" #teamRail (scroll)="updateTeamRail()"
                  (pointerenter)="pauseTeam()" (pointerleave)="resumeTeam()"
                  (focusin)="pauseTeam()" (focusout)="resumeTeam()">
                <ul class="team" [attr.aria-label]="block.title">
                  @for (member of teamMembers(); track member.fullName) {
                    <li class="team__card">
                      <div class="team__media">
                        @if (member.avatarUrl) {
                          <img [src]="member.avatarUrl" [alt]="member.fullName" loading="lazy" width="480" height="600" />
                        } @else {
                          <span class="team__initials" aria-hidden="true">{{ initials(member.fullName) }}</span>
                        }
                      </div>
                      <h3 class="type-h3 team__name">{{ member.fullName }}</h3>
                      @if (member.jobTitle) {
                        <p class="type-caption team__role">{{ member.jobTitle }}</p>
                      }
                    </li>
                  }
                </ul>
                </div>
              </nx-section>
            }
          }

          @case ('cta') {
            <section class="cta-band" [id]="block.key">
              <img class="cta-band__img" [src]="(block.imageUrl | mediaUrl) || '/assets/images/photos/hero-3.jpg'" alt="" loading="lazy"
                width="1920" height="800" />
              <div class="cta-band__scrim" aria-hidden="true"></div>
              <div class="container cta-band__inner">
                <div class="cta-band__words">
                  @if (block.eyebrow) {
                    <nx-eyebrow [text]="block.eyebrow" [onLight]="false" />
                  }
                  <h2 class="type-display head__title">
                    @for (line of titleLines(block.title); track $index) {
                      <span class="head__title-line" [class.head__title-line--accent]="$index === 1">{{ line }}</span>
                    }
                  </h2>
                  @if (block.body) {
                    <p class="type-body-lg muted-on-dark cta-band__body">{{ block.body }}</p>
                  }
                </div>
                @if (block.actionLabel) {
                  <a [routerLink]="block.actionUrl || '/contact'"><nx-button size="lg">{{ block.actionLabel }}</nx-button></a>
                }
              </div>
            </section>
          }

          @case ('contact') {
            <nx-section surface="dark" [anchor]="block.key">
              <div class="contact">
                <div class="contact__intro">
                  <nx-eyebrow [text]="block.eyebrow || ''" />
                  <h2 class="type-h1">{{ block.title }}</h2>
                  @if (block.subtitle) {
                    <p class="type-body-lg muted-on-dark">{{ block.subtitle }}</p>
                  }
                  @if (contactDetails().length) {
                    <dl class="contact__details">
                      @for (row of contactDetails(); track row.label) {
                        <div>
                          <dt class="type-caption">{{ row.label }}</dt>
                          <dd>{{ row.value }}</dd>
                        </div>
                      }
                    </dl>
                  }
                </div>
                <div class="contact__form"><app-lead-form /></div>
              </div>
            </nx-section>
          }

          @default {
            <nx-section surface="dark" [anchor]="block.key" [tight]="true">
              <div class="prose">
                <nx-eyebrow [text]="block.eyebrow || ''" />
                <h2 class="type-h2">{{ block.title }}</h2>
                @if (block.body) {
                  <p class="type-body-lg muted-on-dark">{{ block.body }}</p>
                }
              </div>
            </nx-section>
          }
        }
      }
    }
  `,
  styleUrl: './home.page.scss'
})
export class HomePage implements OnInit {
  readonly content = inject(ContentService);
  private readonly language = inject(LanguageService);
  private readonly permissions = inject(PermissionsService);
  private readonly api = inject(ApiService);

  private readonly featuredList = signal<PropertySummary[]>([]);
  private readonly projectList = signal<ProjectSummary[]>([]);
  private readonly propertyTotal = signal(0);
  private readonly projectTotal = signal(0);

  readonly featured = computed(() => this.featuredList());
  readonly projects = computed(() => this.projectList());
  /** The first featured home becomes the hero's photograph; without one the hero falls back to the brand mark. */
  readonly heroProperty = computed(() => this.featuredList()[0] ?? null);
  readonly brand = computed(() => this.content.settings('brand.name', 'Enhance'));

  /** Nothing counted yet means no counters: three zeroes read as a broken page, not as a new workspace. */
  /**
   * A band of zeros is worse than no band: a workspace that has not added a home yet sees the empty states of
   * each section instead, and the numbers appear with the first property or development.
   */
  readonly showCounts = computed(() => {
    // One band of figures, never two: a page whose own sections already carry a figures band does not get the
    // hero's band as well, or a visitor reads the same catalogue counted twice on one screen.
    // A stats section with nothing behind it renders an empty band, so it does not count as the page's own
    // figures; the catalogue totals take the slot instead of leaving the hero with no figures at all.
    // The page's own content only: blocks() is built from this answer, so asking it here would recurse.
    const hasOwnFigures = this.sections().some(section => section.kind === 'stats' && (section.items?.length ?? 0) > 0);
    return !hasOwnFigures && (this.propertyTotal() > 0 || this.projectList().length > 0);
  });

  /** A row with no value is a label pointing at nothing, so only the details that exist are shown. */
  readonly contactDetails = computed(() => [
    { label: this.t('contact.email', 'Email'), value: this.content.settings('contact.email') },
    { label: this.t('contact.phone', 'Phone'), value: this.content.settings('contact.phone') },
    { label: this.t('contact.address', 'Address'), value: this.content.settings('contact.address') },
    { label: this.t('contact.hours', 'Hours'), value: this.content.settings('contact.hours') }
  ].filter(row => row.value));

  readonly propertyTypes = PROPERTY_TYPES;

  /** How many homes each type holds, straight from the catalogue, so a tile's number is never invented. */
  readonly teamMembers = signal<TeamMember[]>([]);
  private readonly typeCounts = signal<Record<string, number>>({});
  readonly categoryTiles = computed(() => {
    const counts = this.typeCounts();
    return PROPERTY_TYPES
      .filter(type => (counts[type] ?? 0) > 0)
      .map(type => ({ type, count: counts[type] }));
  });

  /** One line glyph per property type, so a tile's icon says which type it is rather than which column it landed in. */
  private readonly typeGlyphs: Record<string, string> = {
    Apartment: 'M5 21V4h9v17M14 21V9h5v12M3 21h18M9 8h1M9 12h1M9 16h1',
    Villa: 'M3 11 12 4l9 7M5 10v10h14V10M10 20v-5h4v5',
    Penthouse: 'M4 21V9h16v12M2 21h20M9 5h6M9 12h2M13 12h2M9 16h2M13 16h2',
    Townhouse: 'M4 21V11h5v10M9 21V8h6v13M15 21V12h5v9M2 21h20M11 12h2M11 16h2',
    Duplex: 'M4 10h16v11H4zM8 10V5h8v5M4 15h16',
    Office: 'M4 21V6h10v15M14 21V11h6v10M3 21h18M7 10h1M10 10h1M7 14h1M10 14h1M17 15h1M17 18h1',
    Chalet: 'M3 20 12 6l9 14M6 20l6-9 6 9M2 20h20M12 20v-4'
  };

  typeGlyph(type: string): string {
    return this.typeGlyphs[type] ?? this.typeGlyphs['Apartment'];
  }

  /** The heading breaks where the content puts a | mark; the second line is the one set in gold. */
  titleLines(title: string): string[] {
    return (title || '').split('|').map(part => part.trim()).filter(part => part.length > 0);
  }

  readonly totals = computed(() => ({
    properties: this.propertyTotal().toLocaleString('en-US'),
    projects: String(this.projectTotal()),
    languages: String(this.language.languages().length)
  }));

  private readonly sections = computed<Section[]>(() => this.content.page('home')?.sections ?? []);

  /**
   * What the home page shows. A workspace with content renders its own sections in their own order; a
   * brand-new one has none, and an empty page is not a landing page, so it gets a composed one built from
   * the brand settings, the catalogue and the interface strings. Nothing here is a claim about the
   * business: the numbers come from the catalogue itself.
   */
  readonly blocks = computed<Section[]>(() => {
    const fromContent = this.sections();
    return fromContent.length ? fromContent : this.defaultBlocks();
  });

  async ngOnInit(): Promise<void> {
    if (!this.content.site()) await this.content.load();
    await this.permissions.load();
    // The catalogue is a bonus on this page, not a requirement: when the call fails the sections show their
    // empty states rather than the page failing to render.
    try {
      // The grid shows the featured few; the counters must speak for the whole catalogue, so the totals come
      // from unfiltered calls rather than from the length of the lists the page happens to render.
      const [properties, projects, catalogue, everyProject] = await Promise.all([
        this.api.get<PagedResult<PropertySummary>>('/api/properties', { pageSize: 3, featured: true, lang: this.language.current() }).toPromise(),
        this.api.get<ProjectSummary[]>('/api/projects', { featured: true, lang: this.language.current() }).toPromise(),
        this.api.get<PagedResult<PropertySummary>>('/api/properties', { pageSize: 1, lang: this.language.current() }).toPromise(),
        this.api.get<ProjectSummary[]>('/api/projects', { lang: this.language.current() }).toPromise()
      ]);
      this.featuredList.set(properties?.items ?? []);
      this.propertyTotal.set(catalogue?.total ?? properties?.total ?? properties?.items?.length ?? 0);
      this.projectTotal.set(everyProject?.length ?? projects?.length ?? 0);
      this.projectList.set(projects ?? []);
      // The arrows' disabled state depends on the rendered rail, which does not exist until this list paints.
      setTimeout(() => this.updateRail());
      const counts = await Promise.all(this.propertyTypes.map(async type => {
        const page = await this.api.get<PagedResult<PropertySummary>>('/api/properties',
          { pageSize: 1, type, lang: this.language.current() }).toPromise();
        return [type, page?.total ?? 0] as [string, number];
      }));
      this.typeCounts.set(Object.fromEntries(counts));
    } catch {
      this.featuredList.set([]);
      this.propertyTotal.set(0);
      this.projectTotal.set(0);
      this.projectList.set([]);
    }
    // The team block is staff accounts, so it is fetched on its own: a failure here leaves the block hidden
    // rather than emptying the catalogue above it.
    try {
      const team = await this.api.get<TeamMember[]>('/api/content/team', { lang: this.language.current() }).toPromise();
      this.teamMembers.set(team ?? []);
    } catch {
      this.teamMembers.set([]);
    }
  }

  /** A card without a photograph shows the person's initials rather than someone else's face. */
  initials(name: string): string {
    return (name || '').split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase() ?? '').join('');
  }

  /** A development without a cover of its own borrows one from the bundled set, chosen by its slug. */
  /** The projects rail: a real scroller, so touch and trackpad work without the arrows. */
  private readonly rail = viewChild<ElementRef<HTMLElement>>('rail');
  readonly railAtStart = signal(true);
  readonly railAtEnd = signal(false);
  /** Arrows on a rail that fits are two dead controls; they appear only when there is something to scroll to. */
  readonly railOverflows = signal(false);

  updateRail(): void {
    const el = this.rail()?.nativeElement;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const pos = Math.abs(el.scrollLeft);
    this.railAtStart.set(pos <= 2);
    this.railAtEnd.set(pos >= max - 2);
    this.railOverflows.set(max > 4);
  }

  constructor() {
    afterNextRender(() => this.updateRail());
    // The advisors arrive after the page paints, so the walk starts when they land, not when the block renders.
    effect(() => { if (this.teamMembers().length > 1) this.startTeam(); });
    inject(DestroyRef).onDestroy(() => this.stopTeam());
  }

  scrollRail(direction: number): void {
    const el = this.rail()?.nativeElement;
    if (!el) return;
    const card = el.querySelector<HTMLElement>('.project');
    const step = card ? card.getBoundingClientRect().width + 24 : Math.round(el.clientWidth * 0.8);
    // In Arabic the rail starts on the right, so the arrows mirror with it.
    const mirrored = getComputedStyle(el).direction === 'rtl' ? -1 : 1;
    el.scrollBy({ left: mirrored * direction * step, behavior: 'smooth' });
  }

  /** The team rail: one row of advisors that walks itself, and still answers a finger, a trackpad or the arrows. */
  private readonly teamRail = viewChild<ElementRef<HTMLElement>>('teamRail');
  readonly teamAtStart = signal(true);
  readonly teamAtEnd = signal(false);
  private teamTimer: ReturnType<typeof setInterval> | null = null;
  private teamHeld = false;
  /** Whether the row is wider than its box, which is the only time the walk can move and the only time a stop control means anything. */
  readonly teamOverflows = signal(false);
  /** The keyboard stop: once pressed it stays stopped until the visitor presses it again. */
  readonly teamPaused = signal(false);

  updateTeamRail(): void {
    const el = this.teamRail()?.nativeElement;
    if (!el) return;
    const max = el.scrollWidth - el.clientWidth;
    const pos = Math.abs(el.scrollLeft);
    this.teamAtStart.set(pos <= 2);
    this.teamAtEnd.set(pos >= max - 2);
    this.teamOverflows.set(max > 4);
  }

  toggleTeam(): void {
    this.teamPaused.set(!this.teamPaused());
    if (!this.teamPaused()) this.startTeam();
  }

  scrollTeam(direction: number): void {
    const el = this.teamRail()?.nativeElement;
    if (!el) return;
    const card = el.querySelector<HTMLElement>('.team__card');
    const step = card ? card.getBoundingClientRect().width + 24 : Math.round(el.clientWidth * 0.8);
    // Arabic reads right to left, so the row starts on the right and the arrows follow it.
    const mirrored = getComputedStyle(el).direction === 'rtl' ? -1 : 1;
    el.scrollBy({ left: mirrored * direction * step, behavior: 'smooth' });
  }

  /** A visitor reading the row, or holding it, stops the walk; it picks up again when they let go. */
  pauseTeam(): void { this.teamHeld = true; }
  resumeTeam(): void { this.teamHeld = false; }

  private startTeam(): void {
    this.stopTeam();
    // The stop control appears only once the row is known to be wider than its box, and that is a post-paint fact.
    setTimeout(() => this.updateTeamRail());
    // Someone who asked the system for less motion gets a row they drive themselves, not one that moves under them.
    if (typeof window === 'undefined' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (this.teamMembers().length < 2) return;
    this.teamTimer = setInterval(() => {
      if (this.teamHeld || this.teamPaused() || document.visibilityState === 'hidden') return;
      const el = this.teamRail()?.nativeElement;
      if (!el) return;
      const max = el.scrollWidth - el.clientWidth;
      if (max <= 4) return;
      // At the end it returns to the first advisor rather than sitting on the last one.
      if (Math.abs(el.scrollLeft) >= max - 4) el.scrollTo({ left: 0, behavior: 'smooth' });
      else this.scrollTeam(1);
    }, 4500);
  }

  private stopTeam(): void {
    if (this.teamTimer !== null) { clearInterval(this.teamTimer); this.teamTimer = null; }
  }

  @HostListener('window:resize')
  onRailResize(): void {
    this.updateRail();
    this.updateTeamRail();
  }

  projectImage(project: ProjectSummary): string {
    return `/assets/images/project-${pick(project.slug, 3)}.jpg`;
  }

  /** A cover that no longer resolves (a deleted upload, a moved file) must not leave an empty box behind. */
  projectImageFailed(event: Event, project: ProjectSummary): void {
    const img = event.target as HTMLImageElement;
    if (img.dataset['fallback'] === 'true') return;
    img.dataset['fallback'] = 'true';
    img.src = this.projectImage(project);
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  /** Filter chips carry the catalogue's own values; the dictionary names them in the reader's language. */
  typeLabel(type: string): string { return this.t(`property.type.${type.toLowerCase()}`, type); }

  /** A section's badge, when its settings carry both halves. Malformed settings render nothing rather than throw. */
  badge(section: Section): { value: string; label: string } | null {
    if (!section.dataJson) return null;
    try {
      const badge = (JSON.parse(section.dataJson) as { badge?: { value?: unknown; label?: unknown } }).badge;
      return badge?.value && badge?.label ? { value: String(badge.value), label: String(badge.label) } : null;
    } catch {
      return null;
    }
  }

  private defaultBlocks(): Section[] {
    const item = (index: number, title: string, body: string): SectionItem => ({
      id: `default-${index}`, title, body, value: String(index).padStart(2, '0'),
      label: null, icon: null, imageUrl: null, url: null
    });
    const counts = this.totals();

    return [
      {
        id: 'default-hero', key: 'home-hero', kind: 'hero',
        eyebrow: this.t('home.hero.eyebrow', 'Luxury real estate'),
        title: this.content.settings('brand.tagline') || this.t('home.hero.title', 'Homes worth the move'),
        subtitle: this.t('home.hero.subtitle', 'A curated catalogue of homes, with verified pricing, honest photography and an advisor who answers.'),
        body: null, imageUrl: null,
        actionLabel: this.t('home.hero.cta', 'Browse properties'), actionUrl: '/properties',
        items: [
          item(1, this.t('home.hero.point1.title', 'Verified listings'), this.t('home.hero.point1.body', 'Every home is inspected before it is published.')),
          item(2, this.t('home.hero.point2.title', 'Direct advisors'), this.t('home.hero.point2.body', 'You talk to the advisor who knows the building.')),
          item(3, this.t('home.hero.point3.title', 'Clear pricing'), this.t('home.hero.point3.body', 'Price, fees and payment plan stated up front.'))
        ]
      },
      {
        id: 'default-featured', key: 'home-featured', kind: 'featuredproperties',
        eyebrow: this.t('home.featured.eyebrow', 'Selected homes'),
        title: this.t('home.featured.title', 'Featured properties'),
        subtitle: this.t('home.featured.subtitle', 'Hand-picked from the catalogue this week.'),
        body: null, imageUrl: null,
        actionLabel: this.t('home.featured.cta', 'View all properties'), actionUrl: '/properties',
        items: []
      },
      {
        id: 'default-projects', key: 'home-projects', kind: 'projects',
        eyebrow: this.t('home.projects.eyebrow', 'Developments'),
        title: this.t('home.projects.title', 'Landmark projects'),
        subtitle: this.t('home.projects.subtitle', 'New developments we represent, with availability and completion dates.'),
        body: null, imageUrl: null,
        actionLabel: this.t('home.projects.cta', 'See all projects'), actionUrl: '/projects',
        items: []
      },
      // No figures section here: the composed page counts the catalogue in the band under its hero,
      // and the same two numbers twice on one page read as padding rather than as information.

      {
        id: 'default-offering', key: 'home-offering', kind: 'offering',
        eyebrow: this.t('home.offering.eyebrow', 'What we do for you'),
        title: this.t('home.offering.title', 'Homes, viewings|and someone to ask'),
        subtitle: this.t('home.offering.subtitle', "Search the catalogue, book a viewing into an advisor's diary, and keep one person on your search from the first call to the keys."),
        body: null, imageUrl: null,
        actionLabel: this.t('home.offering.cta', 'Browse homes'), actionUrl: '/properties',
        items: [
          item(1, this.t('home.offering.item1.title', 'Search the catalogue'), this.t('home.offering.item1.body', 'Filter on district, type, price and bedrooms, and open any home with its photographs, plans and the advisor who knows it.')),
          item(2, this.t('home.offering.item2.title', 'Book a viewing'), this.t('home.offering.item2.body', "Pick a time from the advisor's diary on the unit page, and the confirmation reaches you without a phone call.")),
          item(3, this.t('home.offering.item3.title', 'One advisor on your search'), this.t('home.offering.item3.body', 'The person who answers knows the building and stays with you from the first call to the keys.')),
          item(4, this.t('home.offering.item4.title', 'The districts you ask for'), this.t('home.offering.item4.body', 'Written the way buyers ask: by district name, with the price in the currency you quote.'))
        ]
      },
      // Advisors are staff accounts, so a workspace that has them shows them even before anyone composes a page:
      // the composed page is the shop front a new brokerage gets, and its people are the most human thing on it.
      ...(this.teamMembers().length ? [{
        id: 'default-team', key: 'home-team', kind: 'team',
        eyebrow: this.t('home.team.eyebrow', 'The people'),
        title: this.t('home.team.title', 'Meet our|advisors'),
        subtitle: null, body: null, imageUrl: null, actionLabel: null, actionUrl: null, items: []
      } as Section] : []),
      {
        id: 'default-contact', key: 'home-contact', kind: 'contact',
        eyebrow: this.t('home.contact.eyebrow', 'Contact'),
        title: this.t('home.contact.title', 'Talk to an advisor'),
        subtitle: this.t('home.contact.subtitle', 'Tell us what you are looking for and we will come back with a short list.'),
        body: null, imageUrl: null, actionLabel: null, actionUrl: null,
        items: []
      }
    ];
  }
}
