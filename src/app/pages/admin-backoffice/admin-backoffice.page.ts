import { Component, DestroyRef, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { DatePipe, DecimalPipe } from '@angular/common';
import { ApiService } from '../../core/api.service';
import { MediaUrlPipe, mediaUrl } from '../../core/media-url';
import { AuthService } from '../../core/auth.service';
import { LanguageService } from '../../core/language.service';
import { AdminOverview, AdminUser, Campaign, ComponentState, Entitlement, Lead, Media, MissingTranslation, PagedResult, ProjectAdmin, Reports, RoutingRow, SitePage } from '../../core/models';
import { PermissionsService } from '../../core/permissions.service';
import { QueryStream } from '../../core/query-stream';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { UploadService } from '../../core/upload.service';
import { NxField } from '../../shared/nx-field/nx-field';
import { focusFirstInvalid } from '../../core/focus';
import { ThemeService } from '../../core/theme.service';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxBadge } from '../../shared/nx-badge/nx-badge';
import { NxAvatar } from '../../shared/nx-avatar/nx-avatar';
import { NxBrand } from '../../shared/nx-brand/nx-brand';

interface ContentPageSummary { id: string; slug: string; title: string; isPublished: boolean; sections: number }

interface ItemDraft { id: string; title: string; body: string; label: string; value: string; url: string }

interface SectionDraft { id: string; key: string; kind: string; eyebrow: string; title: string; subtitle: string; body: string; imageUrl: string; items: ItemDraft[] }

@Component({
  selector: 'app-admin-backoffice',
  imports: [MediaUrlPipe, ReactiveFormsModule, DatePipe, DecimalPipe, RouterLink, NxField, NxButton, NxBadge, NxAvatar, NxBrand],
  template: `
    <div class="container page">
      <header class="top">
        <div>
          <div class="top__brand">
            <nx-brand [size]="26" />
            <p class="eyebrow">{{ t('admin.eyebrow', 'BACK OFFICE') }}</p>
          </div>
          <h1 class="type-h1">{{ t('admin.title', 'Everything, in one place') }}</h1>
          <p class="muted-on-dark">{{ overview()?.tenant }} · {{ auth.user()?.fullName }} · {{ auth.user()?.roles?.join(', ') }}</p>
        </div>
        <div class="top__actions">
          <a class="top__link" routerLink="/admin/hero">{{ t('admin.heroEdit', 'Hero') }}</a>
          <a class="top__link" routerLink="/admin/companies">{{ t('admin.companies', 'Workspaces') }}</a>
          <a class="top__link" routerLink="/admin/deleted">{{ t('admin.deletedRecords', 'Deleted records') }}</a>
          <nx-button variant="outline" (pressed)="logout()">{{ t('admin.signOut', 'Sign out') }}</nx-button>
        </div>
      </header>

      @if (overview(); as o) {
        <dl class="stat-grid">
          <div><dt>{{ t('admin.properties', 'Properties') }}</dt><dd>{{ o.properties }} <span>{{ o.publishedProperties }} {{ t('admin.published', 'published') }}</span></dd></div>
          <div><dt>{{ t('admin.projects', 'Projects') }}</dt><dd>{{ o.projects }}</dd></div>
          <div><dt>{{ t('admin.leads', 'Leads') }}</dt><dd>{{ o.leads }} <span>{{ o.newLeads }} {{ t('admin.new', 'new') }}</span></dd></div>
          <div><dt>{{ t('admin.users', 'Users') }}</dt><dd>{{ o.users }} <span>{{ o.activeUsers }} {{ t('admin.active', 'active') }}</span></dd></div>
          <div><dt>{{ t('admin.media', 'Media') }}</dt><dd>{{ o.mediaAssets }} <span>{{ o.storageBytes / 1048576 | number: '1.0-1' }} MB</span></dd></div>
          <div><dt>{{ t('admin.campaigns', 'Campaigns') }}</dt><dd>{{ o.campaigns }}</dd></div>
        </dl>
      }

      @if (isAdmin()) {
      <section class="panel" id="campaigns-send">
        <h2 class="type-h2">{{ t('admin.sendOne', 'Send one email to everyone') }}</h2>
        <p class="muted-on-dark">{{ t('admin.sendHint', 'Users and leads in this tenant. Every recipient gets an unsubscribe link.') }}</p>
        <form #campaignForm [formGroup]="form" (ngSubmit)="createCampaign()" class="form-grid composer">
          <nx-field id="campaign-name" [label]="t('admin.campaignName', 'Campaign name')" [required]="true" formControlName="name" [error]="errorFor('name')" />
          <nx-field id="campaign-subject" [label]="t('admin.subject', 'Subject')" [required]="true" formControlName="subject" [error]="errorFor('subject')" />
          <div class="form-grid__wide">
            <nx-field id="campaign-body" type="textarea" [label]="t('admin.body', 'Message (HTML allowed)')" [required]="true" [rows]="6" formControlName="body" [error]="errorFor('body')" />
          </div>
          <label class="audience">
            <span>{{ t('admin.audience', 'Audience') }}</span>
            <select formControlName="audience">
              <option value="everyone">{{ t('admin.everyone', 'Everyone') }} ({{ audiences()?.everyone ?? 0 }})</option>
              <option value="users">{{ t('admin.usersOnly', 'Users') }} ({{ audiences()?.users ?? 0 }})</option>
              <option value="leads">{{ t('admin.leadsOnly', 'Leads') }} ({{ audiences()?.leads ?? 0 }})</option>
            </select>
          </label>
          @if (campaignMessage()) { <p class="notice" role="status">{{ campaignMessage() }}</p> }
          <nx-button type="submit" [busy]="sending()">{{ t('admin.createAndSend', 'Create and send') }}</nx-button>
        </form>
      </section>

      }
      @if (isAdmin()) {
      <section class="panel" id="campaigns">
        <h2 class="type-h2">{{ t('admin.recentCampaigns', 'Campaigns') }}</h2>
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>{{ t('admin.subject', 'Subject') }}</th><th>{{ t('admin.audience', 'Audience') }}</th><th>{{ t('admin.status', 'Status') }}</th><th>{{ t('admin.sent', 'Sent') }}</th><th>{{ t('admin.date', 'Date') }}</th></tr></thead>
            <tbody>
              @for (campaign of campaigns(); track campaign.id) {
                <tr>
                  <td>{{ campaign.subject }}</td>
                  <td>{{ campaign.audience }}</td>
                  <td><nx-badge [tone]="campaign.status === 'sent' ? 'available' : 'neutral'">{{ campaign.status }}</nx-badge></td>
                  <td>{{ campaign.sentCount }} / {{ campaign.totalCount }}</td>
                  <td>{{ campaign.createdAt | date: 'short' }}</td>
                </tr>
              } @empty {
                <tr><td colspan="5" class="muted-on-dark">{{ t('admin.noCampaigns', 'No campaigns yet.') }}</td></tr>
              }
            </tbody>
                  </table>
        </div>
      </section>

      }
      @if (isAdmin()) {
      <section class="panel" id="people">
        <h2 class="type-h2">{{ t('admin.people', 'People') }}</h2>
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>{{ t('admin.photo', 'Photo') }}</th><th>{{ t('admin.name', 'Name') }}</th><th>{{ t('form.email', 'Email') }}</th><th>{{ t('admin.role', 'Role') }}</th><th>{{ t('admin.status', 'Status') }}</th><th>{{ t('admin.avatar', 'Change photo') }}</th></tr></thead>
            <tbody>
              @for (user of users(); track user.id) {
                <tr>
                  <td><nx-avatar [src]="user.avatarUrl" [name]="user.fullName" [size]="36" /></td>
                  <td>{{ user.fullName }}</td>
                  <td>{{ user.email }}</td>
                  <td>{{ user.roles.join(', ') }}</td>
                  <td><nx-badge [tone]="user.isActive ? 'available' : 'sold'">{{ user.isActive ? 'active' : 'disabled' }}</nx-badge></td>
                  <td>
                    <label class="avatar-pick">
                      <input type="file" accept="image/*" (change)="uploadAvatar(user.id, $event)" />
                      <span>{{ t('admin.choose', 'Choose') }}</span>
                    </label>
                  </td>
                </tr>
              }
            </tbody>
                  </table>
        </div>
      </section>

      }
      @if (isManager() && routing().length) {
        <section class="panel" id="routing">
          <h2 class="type-h2">{{ t('admin.routingTitle', 'Who works which enquiry') }}</h2>
          <p class="muted-on-dark">{{ t('admin.routingHint', 'Each enquiry goes to the property advisor, or to whoever has the fewest open enquiries.') }}</p>
          <div class="table-wrap">
            <table class="table">
              <thead><tr><th>{{ t('admin.name', 'Name') }}</th><th>{{ t('admin.openLeads', 'Open enquiries') }}</th><th>{{ t('admin.overdue', 'Overdue') }}</th><th>{{ t('admin.closedMonth', 'Closed (30 days)') }}</th></tr></thead>
              <tbody>
                @for (row of routing(); track row.ownerId) {
                  <tr><td>{{ row.name }}</td><td>{{ row.openLeads }}</td><td>{{ row.overdue }}</td><td>{{ row.closedThisMonth }}</td></tr>
                }
              </tbody>
                      </table>
          </div>
        </section>
      }
      @if (isAdmin()) {
        <section class="panel" id="projects">
          <h2 class="type-h2">{{ t('admin.projectsTitle', 'Projects and their advertising approval') }}</h2>
          <p class="muted-on-dark">{{ t('admin.projectsHint', 'A project cannot be advertised until its approval is on file: the decree, or the city agency statement that authorises advertising it.') }}</p>
          @if (projectNotice()) { <p class="muted-on-dark" role="status">{{ projectNotice() }}</p> }
          <div class="toolbar">
            <nx-button size="md" variant="outline" (click)="startCreate()">{{ t('admin.newProject', 'New project') }}</nx-button>
            @if (projectFormOpen()) {
              <nx-button size="md" variant="ghost" (click)="cancelProjectForm()">{{ t('admin.cancel', 'Cancel') }}</nx-button>
            }
          </div>
          @if (projectFormOpen()) {
            <form class="form-grid" [formGroup]="projectForm" (ngSubmit)="saveProjectForm()" novalidate>
              <nx-field id="project-name" [label]="t('admin.name', 'Name')" [required]="true" formControlName="name" />
              <nx-field id="project-slug" [label]="t('admin.slug', 'Slug')" formControlName="slug"
                [hint]="t('admin.slugHint', 'Leave empty to build it from the name.')" />
              <nx-field id="project-city" [label]="t('admin.city', 'City')" [required]="true" formControlName="city" />
              <nx-field id="project-district" [label]="t('admin.district', 'District')" formControlName="district" />
              <nx-field id="project-developer" [label]="t('admin.developer', 'Developer')" formControlName="developer" />
              <div class="field">
                <label class="field__label" for="project-completion">{{ t('admin.completion', 'Completion') }}</label>
                <input id="project-completion" class="field__control" type="date" formControlName="completionDate" />
              </div>
              <div class="field">
                <label class="field__label" for="project-status">{{ t('admin.status', 'Status') }}</label>
                <select id="project-status" class="field__control" formControlName="status">
                  <option value="comingsoon">{{ t('admin.comingSoon', 'Coming soon') }}</option>
                  <option value="selling">{{ t('admin.selling', 'Selling') }}</option>
                  <option value="completed">{{ t('admin.completed', 'Completed') }}</option>
                </select>
              </div>
              <div class="form-grid__wide">
                <nx-field id="project-description" type="textarea" [rows]="3" [label]="t('admin.description', 'Description')" formControlName="description" />
              </div>
              <nx-field id="project-approval-reference" [label]="t('admin.approvalReference', 'Approval reference')" formControlName="approvalReference"
                [hint]="t('admin.approvalHint', 'The decree or the city agency statement that authorises advertising this project.')" />
              <nx-field id="project-approval-authority" [label]="t('admin.approvalAuthority', 'Issued by')" formControlName="approvalAuthority" />
              <label class="check"><input type="checkbox" formControlName="isPublished" /> {{ t('admin.published', 'Published') }}</label>
              <label class="check"><input type="checkbox" formControlName="isFeatured" /> {{ t('admin.featured', 'Featured') }}</label>
              <nx-button type="submit" size="lg" [busy]="savingProjectForm()">
                {{ editingProject() ? t('admin.saveProject', 'Save project') : t('admin.createProject', 'Create project') }}
              </nx-button>
            </form>
          }
          <ul class="approval-list">
            @for (p of projects(); track p.id) {
              <li class="approval-row">
                <div class="approval-row__project">
                  <p class="approval-row__name">{{ p.name }}</p>
                  <p class="approval-row__meta">{{ p.city }} · {{ p.propertyCount }} {{ t('admin.units', 'units') }}</p>
                </div>
                <div class="approval-row__badges">
                  <nx-badge [tone]="p.isPublished ? 'available' : 'neutral'" [onLight]="theme.theme() === 'light'">{{ p.status }}</nx-badge>
                  <nx-badge [tone]="p.isAdvertisable ? 'sold' : 'neutral'" [onLight]="theme.theme() === 'light'">{{ p.isAdvertisable ? t('admin.yes', 'Yes') : t('admin.no', 'No') }}</nx-badge>
                  @if (!p.isAdvertisable && p.notAdvertisableReason) {
                    <span class="approval-row__reason">{{ p.notAdvertisableReason }}</span>
                  }
                </div>
                <div class="approval-row__field">
                  <label class="approval-row__label" [attr.for]="'approval-ref-' + p.id">{{ t('admin.approvalReference', 'Approval reference') }}</label>
                  <input [id]="'approval-ref-' + p.id" class="field__control approval" [value]="draftFor(p).reference"
                    (input)="setDraft(p.id, 'reference', $any($event.target).value)" />
                </div>
                <div class="approval-row__field">
                  <label class="approval-row__label" [attr.for]="'approval-auth-' + p.id">{{ t('admin.approvalAuthority', 'Issued by') }}</label>
                  <input [id]="'approval-auth-' + p.id" class="field__control approval" [value]="draftFor(p).authority"
                    (input)="setDraft(p.id, 'authority', $any($event.target).value)" />
                </div>
                <div class="approval-row__actions">
                  <nx-button size="md" variant="outline" [busy]="savingProject() === p.id" (click)="saveApproval(p)">{{ t('admin.save', 'Save') }}</nx-button>
                  <nx-button size="md" variant="ghost" (click)="editProject(p)">{{ t('admin.edit', 'Edit') }}</nx-button>
                </div>
              </li>
            }
          </ul>
        </section>
      }
      @if (isAdmin()) {
        <section class="panel" id="translations">
          <h2 class="type-h2">{{ t('admin.translationsTitle', 'Content in every language') }}</h2>
          <p class="muted-on-dark">{{ t('admin.translationsHint', 'Every string on the site that has no translation yet, with the English text beside it. Adding one changes the site without a deploy.') }}</p>
          <div class="toolbar">
            <label class="field__label" for="translation-language">{{ t('admin.language', 'Language') }}</label>
            <select id="translation-language" class="field__control language-select" [value]="translationLanguage()"
              (change)="setTranslationLanguage($any($event.target).value)">
              @for (l of language.languages(); track l.code) {
                <option [value]="l.code" [selected]="l.code === translationLanguage()">{{ l.nativeName }} ({{ l.code }})</option>
              }
            </select>
          </div>
          @if (translationNotice()) { <p class="muted-on-dark" role="status">{{ translationNotice() }}</p> }
          @if (!missingTranslations().length) {
            <p class="muted-on-dark">{{ t('admin.translationsComplete', 'Nothing missing in this language.') }}</p>
          } @else {
            <p class="muted-on-dark">{{ missingTranslations().length }} {{ t('admin.translationsMissing', 'strings have no translation yet.') }}</p>
            <div class="table-wrap">
              <table class="table">
                <thead><tr><th>{{ t('admin.string', 'String') }}</th><th>{{ t('admin.english', 'English') }}</th><th>{{ t('admin.translation', 'Translation') }}</th><th></th></tr></thead>
                <tbody>
                  @for (row of missingTranslations(); track translationKey(row)) {
                    <tr>
                      <td><span class="muted-on-dark">{{ row.namespace }} · {{ row.field }}</span><br />{{ row.entityKey }}</td>
                      <td>{{ row.defaultValue }}</td>
                      <td>
                        <input class="field__control approval" [value]="draftTranslation(row)"
                          (input)="setTranslationDraft(row, $any($event.target).value)"
                          [attr.aria-label]="t('admin.translation', 'Translation') + ' ' + row.entityKey" />
                      </td>
                      <td><nx-button size="md" variant="outline" [busy]="savingTranslation() === translationKey(row)" (click)="saveTranslation(row)">{{ t('admin.save', 'Save') }}</nx-button></td>
                    </tr>
                  }
                </tbody>
                          </table>
            </div>
          }
        </section>
      }
      <section class="panel" id="leads">
        <h2 class="type-h2">{{ t('admin.leadsTitle', 'Enquiries') }}</h2>
        <div class="table-wrap">
          <table class="table">
            <thead><tr><th>{{ t('admin.name', 'Name') }}</th><th>{{ t('admin.owner', 'Owner') }}</th><th>{{ t('admin.property', 'Property') }}</th><th>{{ t('admin.nextStep', 'Next step') }}</th><th>{{ t('admin.status', 'Status') }}</th><th>{{ t('admin.date', 'Date') }}</th></tr></thead>
            <tbody>
              @for (lead of leads(); track lead.id) {
                <tr>
                  <td>{{ lead.name }}<br /><span class="muted-on-dark">{{ lead.email }}</span></td>
                  <td>{{ lead.ownerName || t('admin.unassigned', 'Unassigned') }}</td>
                  <td>{{ lead.propertyTitle || '—' }}</td>
                  <td>
                    {{ lead.nextStep || '—' }}
                    @if (lead.isOverdue) { <nx-badge tone="sold">{{ t('admin.overdue', 'Overdue') }}</nx-badge> }
                  </td>
                  <td><nx-badge [tone]="lead.status === 'new' ? 'reserved' : 'neutral'">{{ lead.status }}</nx-badge></td>
                  <td>{{ lead.createdAt | date: 'short' }}</td>
                </tr>
              }
            </tbody>
                  </table>
        </div>
      </section>

      @if (isAdmin() && plan(); as p) {
        <section class="panel" id="plan">
          <h2 class="type-h2">{{ t('admin.planTitle', 'Plan and limits') }}</h2>
          <p class="muted-on-dark">
            {{ p.planName }} · {{ p.status }} · {{ p.amount | number: '1.0-0' }} {{ p.currency }} {{ t('admin.perMonth', 'per month') }}
            @if (p.renewsAt) { · {{ t('admin.renews', 'Renews') }} {{ p.renewsAt | date: 'mediumDate' }} }
          </p>
          <ul class="limits">
            @for (limit of p.limits; track limit.key) {
              <li>
                <span class="limits__label">{{ limit.label }}</span>
                <span class="limits__value">{{ limit.used }} / {{ limit.limit }}</span>
                <span class="limits__bar"><span class="limits__fill" [style.width.%]="limit.limit ? (limit.used / limit.limit) * 100 : 0"></span></span>
              </li>
            }
          </ul>
        </section>
      }

      @if (reports(); as r) {
        <section class="panel" id="reports">
          <h2 class="type-h2">{{ t('admin.reportsTitle', 'Reports') }}</h2>
          <dl class="stat-grid">
            @for (kpi of r.kpis; track kpi.key) {
              <div><dt>{{ kpi.label }}</dt><dd>{{ kpi.value }} <span>{{ kpi.hint }}</span></dd></div>
            }
          </dl>

          <div class="reports-grid">
            <div>
              <h3 class="type-h3">{{ t('admin.bestSelling', 'Best selling') }}</h3>
              <div class="table-wrap">
                <table class="table">
                  <thead><tr><th>{{ t('admin.property', 'Property') }}</th><th>{{ t('admin.leads', 'Leads') }}</th><th>{{ t('admin.closed', 'Closed') }}</th></tr></thead>
                  <tbody>
                    @for (item of r.bestSelling; track item.id) {
                      <tr><td>{{ item.title }}<br /><span class="muted-on-dark">{{ item.city }}</span></td><td>{{ item.leads }}</td><td>{{ item.closedLeads }}</td></tr>
                    }
                  </tbody>
                              </table>
              </div>
            </div>
            <div>
              <h3 class="type-h3">{{ t('admin.worstSelling', 'Needs attention') }}</h3>
              <div class="table-wrap">
                <table class="table">
                  <thead><tr><th>{{ t('admin.property', 'Property') }}</th><th>{{ t('admin.leads', 'Leads') }}</th><th>{{ t('admin.status', 'Status') }}</th></tr></thead>
                  <tbody>
                    @for (item of r.worstSelling; track item.id) {
                      <tr><td>{{ item.title }}<br /><span class="muted-on-dark">{{ item.city }}</span></td><td>{{ item.leads }}</td><td>{{ item.status }}</td></tr>
                    }
                  </tbody>
                              </table>
              </div>
            </div>
          </div>

          <h3 class="type-h3">{{ t('admin.leaderboard', 'Sales leaderboard') }}</h3>
          <div class="table-wrap">
            <table class="table">
              <thead><tr><th>{{ t('admin.name', 'Name') }}</th><th>{{ t('admin.role', 'Role') }}</th><th>{{ t('admin.properties', 'Properties') }}</th><th>{{ t('admin.leads', 'Leads') }}</th><th>{{ t('admin.closed', 'Closed') }}</th><th>{{ t('admin.closedValue', 'Closed value') }}</th></tr></thead>
              <tbody>
                @for (person of r.leaderboard; track person.id) {
                  <tr><td>{{ person.name }}</td><td>{{ person.role }}</td><td>{{ person.properties }}</td><td>{{ person.leads }}</td><td>{{ person.closedLeads }}</td><td>{{ person.closedValue | number: '1.0-0' }}</td></tr>
                } @empty {
                  <tr><td colspan="6" class="muted-on-dark">{{ t('admin.noSales', 'No sales activity yet.') }}</td></tr>
                }
              </tbody>
                      </table>
          </div>

          <h3 class="type-h3">{{ t('admin.topUsers', 'Most active people') }}</h3>
          <ul class="people">
            @for (person of r.topUsers; track person.id) {
              <li><strong>{{ person.name }}</strong> · {{ person.role }} · {{ person.properties }} {{ t('admin.properties', 'Properties') }} · {{ person.leads }} {{ t('admin.leads', 'Leads') }}</li>
            }
          </ul>
        </section>
      }

      @if (isAdmin()) {
      <section class="panel" id="content">
        <h2 class="type-h2">{{ t('admin.contentTitle', 'Page text') }}</h2>
        <p class="muted-on-dark">{{ t('admin.contentHint', 'Every section title, subtitle and paragraph on the site is edited here. English is the base text; another language is stored as a translation of that section, and an empty field falls back to English.') }}</p>
        <div class="toolbar">
          <label class="field__label" for="content-page">{{ t('admin.page', 'Page') }}</label>
          <select id="content-page" class="field__control language-select" (change)="setContentPage($any($event.target).value)">
            <option value="" [selected]="contentPage() === ''">{{ t('admin.choosePage', 'Choose a page') }}</option>
            @for (p of contentPages(); track p.id) {
              <option [value]="p.slug" [selected]="p.slug === contentPage()">{{ p.title }} ({{ p.slug }})</option>
            }
          </select>
          <label class="field__label" for="content-language">{{ t('admin.language', 'Language') }}</label>
          <select id="content-language" class="field__control language-select" (change)="setSectionLanguage($any($event.target).value)">
            @for (l of language.languages(); track l.code) {
              <option [value]="l.code" [selected]="l.code === sectionLanguage()">{{ l.nativeName }} ({{ l.code }})</option>
            }
          </select>
        </div>
        @if (sectionMessage()) { <p class="notice" role="status">{{ sectionMessage() }}</p> }
        @if (!contentPage()) {
          <p class="muted-on-dark">{{ t('admin.choosePageHint', 'Choose a page to see its sections.') }}</p>
        } @else if (!sectionDrafts().length) {
          <p class="muted-on-dark">{{ t('admin.noSections', 'This page has no sections yet.') }}</p>
        } @else {
          @for (draft of sectionDrafts(); track draft.id) {
            <article class="section-edit">
              <header class="section-edit__head">
                <h3 class="type-h3">{{ draft.key }}</h3>
                <span class="muted-on-dark">{{ draft.kind }}</span>
              </header>
              <nx-field [id]="'section-' + draft.id + '-eyebrow'" [label]="t('admin.sectionEyebrow', 'Small line above the title')"
                [value]="draft.eyebrow" (valueChange)="setDraftField(draft.id, 'eyebrow', $event)" />
              <nx-field [id]="'section-' + draft.id + '-title'" [label]="t('admin.sectionTitle', 'Title')"
                [value]="draft.title" (valueChange)="setDraftField(draft.id, 'title', $event)" />
              <nx-field [id]="'section-' + draft.id + '-subtitle'" [label]="t('admin.sectionSubtitle', 'Subtitle')" [type]="'textarea'" [rows]="2"
                [value]="draft.subtitle" (valueChange)="setDraftField(draft.id, 'subtitle', $event)" />
              <nx-field [id]="'section-' + draft.id + '-body'" [label]="t('admin.sectionBody', 'Text')" [type]="'textarea'" [rows]="4"
                [value]="draft.body" (valueChange)="setDraftField(draft.id, 'body', $event)" />
              <nx-field [id]="'section-' + draft.id + '-image'" [label]="t('admin.sectionImage', 'Image address')"
                [hint]="t('admin.sectionImageHint', 'The address of an image already uploaded in the media library. Leave it empty for a section without a picture.')"
                [value]="draft.imageUrl" (valueChange)="setDraftField(draft.id, 'imageUrl', $event)" />
              <nx-button size="md" variant="outline" (click)="saveSection(draft)">
                {{ savingSection() === draft.id ? t('admin.saving', 'Saving') : t('admin.saveSection', 'Save section') }}
              </nx-button>

              <div class="section-items">
                <h4 class="type-h4">{{ t('admin.itemsTitle', 'Rows inside this section') }}</h4>
                @if (!draft.items.length) {
                  <p class="muted-on-dark">{{ t('admin.noItems', 'This section has no rows. Add one if it needs a list of cards or figures.') }}</p>
                }
                @for (item of draft.items; track item.id) {
                  <div class="section-item">
                    <nx-field [id]="'item-' + item.id + '-title'" [label]="t('admin.itemTitle', 'Row title')"
                      [value]="item.title" (valueChange)="setDraftItemField(draft.id, item.id, 'title', $event)" />
                    <nx-field [id]="'item-' + item.id + '-body'" [label]="t('admin.itemBody', 'Row text')" [type]="'textarea'" [rows]="2"
                      [value]="item.body" (valueChange)="setDraftItemField(draft.id, item.id, 'body', $event)" />
                    <div class="section-item__row">
                      <nx-field [id]="'item-' + item.id + '-label'" [label]="t('admin.itemLabel', 'Label')"
                        [value]="item.label" (valueChange)="setDraftItemField(draft.id, item.id, 'label', $event)" />
                      <nx-field [id]="'item-' + item.id + '-value'" [label]="t('admin.itemValue', 'Value')"
                        [value]="item.value" (valueChange)="setDraftItemField(draft.id, item.id, 'value', $event)" />
                      <nx-field [id]="'item-' + item.id + '-url'" [label]="t('admin.itemUrl', 'Link')"
                        [value]="item.url" (valueChange)="setDraftItemField(draft.id, item.id, 'url', $event)" />
                    </div>
                    <div class="section-item__actions">
                      <nx-button size="md" variant="ghost" (click)="saveItem(draft.id, item)">
                        {{ savingItem() === item.id ? t('admin.saving', 'Saving') : t('admin.saveItem', 'Save row') }}
                      </nx-button>
                      <nx-button size="md" variant="ghost" (click)="removeItem(draft.id, item.id)">
                        {{ pendingItemDelete() === item.id ? t('admin.confirmDelete', 'Confirm delete') : t('admin.deleteRow', 'Delete row') }}
                      </nx-button>
                    </div>
                  </div>
                }
                <nx-button size="md" variant="ghost" (click)="addItem(draft.id)">{{ t('admin.addRow', 'Add row') }}</nx-button>
              </div>
            </article>
          }
        }
      </section>

      }
      @if (isAdmin()) {
      <section class="panel" id="media">
        <h2 class="type-h2">{{ t('admin.mediaTitle', 'Media library') }}</h2>
        <p class="muted-on-dark">{{ t('admin.mediaHint', 'Photos and videos attached to a project. The browser compresses each image, then sends it in 10 MB parts, and a dropped connection resumes where it stopped.') }}</p>
        <div class="toolbar">
          <label class="field__label" for="media-target">{{ t('admin.project', 'Project') }}</label>
          <select id="media-target" class="field__control language-select" (change)="setMediaTarget($any($event.target).value)">
            <option value="" [selected]="mediaTarget() === ''">{{ t('admin.chooseProject', 'Choose a project') }}</option>
            @for (p of projects(); track p.id) {
              <option [value]="p.id" [selected]="p.id === mediaTarget()">{{ p.name }}</option>
            }
          </select>
          <label class="upload">
            <span>{{ t('admin.pickFile', 'Choose a file') }}</span>
            <input id="media-file" type="file" accept="image/*,video/*" multiple [disabled]="!mediaTarget()" (change)="onFile($event)" />
          </label>
        </div>
        @if (uploadProgress() !== null) { <p class="notice">{{ uploadProgress() }}%</p> }
        @if (uploadMessage()) { <p class="notice" role="status">{{ uploadMessage() }}</p> }
        @if (!mediaTarget()) {
          <p class="muted-on-dark">{{ t('admin.mediaPickProject', 'Choose a project to see and add its media.') }}</p>
        } @else if (!media().length) {
          <p class="muted-on-dark">{{ t('admin.mediaEmpty', 'No media on this project yet.') }}</p>
        } @else {
          <ul class="media-grid">
            @for (m of media(); track m.id) {
              <li class="media-card">
                @if (thumbUrl(m); as thumb) {
                  <img class="media-card__image" [src]="thumb | mediaUrl" [alt]="t('admin.image', 'Photo')" loading="lazy" />
                } @else if (m.kind === 'video' && m.url) {
                  <video class="media-card__image" [src]="m.url | mediaUrl" preload="metadata" muted playsinline></video>
                }
                <p class="media-card__meta">
                  <span class="muted-on-dark">{{ m.kind }} · {{ m.status }}</span>
                  @if (m.isCover) { <nx-badge tone="reserved" [onLight]="theme.theme() === 'light'">{{ t('admin.cover', 'Cover') }}</nx-badge> }
                </p>
                <div class="media-card__actions">
                  @if (!m.isCover) { <nx-button size="md" variant="outline" (click)="makeCover(m)">{{ t('admin.makeCover', 'Make cover') }}</nx-button> }
                  <nx-button size="md" variant="ghost" (click)="removeMedia(m)">
                    {{ pendingDelete() === m.id ? t('admin.confirmDelete', 'Confirm delete') : t('admin.delete', 'Delete') }}
                  </nx-button>
                </div>
              </li>
            }
          </ul>
        }
      </section>

      }
      @if (isAdmin()) {
      <section class="panel" id="privileges">
        <header class="panel__head">
          <div>
            <h2 class="type-h2">{{ t('admin.permissionsTitle', 'Privilege management') }}</h2>
            <p class="muted-on-dark">{{ t('admin.permissionsHint', 'Assign and manage what each role and each person can open. The server checks every request.') }}</p>
          </div>
          <span class="panel__tag">{{ components().length }} {{ t('admin.privilegesCount', 'privileges') }}</span>
        </header>

        <div class="privilege-card">
          <div class="privilege-card__head">
            <span class="privilege-card__mark" aria-hidden="true"></span>
            <h3 class="privilege-card__title">{{ t('admin.assignTitle', 'Assign privileges') }}</h3>
          </div>

          <div class="field">
            <label class="field__label" for="permissionSubject">
              {{ t('admin.selectUser', 'Select user or role') }} <span class="field__required" aria-hidden="true">**</span>
            </label>
            <select id="permissionSubject" class="field__control" [class.field__control--invalid]="permissionRequired()"
              [value]="permissionSubject()" (change)="setPermissionSubject($any($event.target).value)">
              <option value="" [selected]="permissionSubject() === ''">{{ t('admin.selectPlaceholder', 'Choose a role or a person') }}</option>
              <optgroup [label]="t('admin.rolesGroup', 'Role templates')">
                @for (role of permissionRoles; track role) {
                  <option [value]="'role:' + role" [selected]="permissionSubject() === 'role:' + role">{{ t('admin.rolePrefix', 'Role') }}: {{ role }}</option>
                }
              </optgroup>
              <optgroup [label]="t('admin.usersGroup', 'One person only')">
                @for (user of users(); track user.id) {
                  <option [value]="'user:' + user.id" [selected]="permissionSubject() === 'user:' + user.id">{{ user.fullName }} · {{ user.roles.join(', ') }}</option>
                }
              </optgroup>
            </select>
            @if (permissionRequired()) {
              <p class="field__error" role="alert">{{ t('admin.selectRequired', 'A role or a person is required.') }}</p>
            }
          </div>

          <div class="privileges">
            <h4 class="privileges__title">{{ t('admin.availablePrivileges', 'Available privileges') }}</h4>
            <p class="privileges__intro">{{ t('admin.availableHint', 'Switch a privilege on or off for the selection above. A person override wins over the role.') }}</p>

            @if (permissionSubject() === '') {
              <p class="privileges__empty">{{ t('admin.privilegesEmpty', 'The list unlocks once you choose a role or a person.') }}</p>
            } @else {
              <ul class="privileges__list">
                @for (component of components(); track component.key) {
                  <li class="privilege">
                    <button type="button" role="switch" class="switch" [class.switch--on]="visibleFor(component.key)"
                      [attr.aria-checked]="visibleFor(component.key)" [attr.aria-label]="component.label"
                      (click)="togglePermission(component.key)">
                      <span class="switch__knob" aria-hidden="true"></span>
                    </button>
                    <div class="privilege__text">
                      <span class="privilege__name">
                        {{ component.label }}
                        @if (isOverride(component.key)) {
                          <em class="privilege__tag">{{ t('admin.overrideTag', 'Override') }}</em>
                        }
                      </span>
                      <span class="privilege__desc">{{ t('admin.accessTo', 'Access to') }} {{ component.label }}</span>
                    </div>
                  </li>
                }
              </ul>
            }
          </div>
        </div>
      </section>
      }
    </div>
  `,
  styleUrl: './admin-backoffice.page.scss'
})
export class AdminBackofficePage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  readonly language = inject(LanguageService);
  readonly auth = inject(AuthService);

  readonly isAdmin = computed(() => this.auth.user()?.roles.includes('Admin') ?? false);
  readonly isManager = computed(() => this.isAdmin() || (this.auth.user()?.roles.includes('Manager') ?? false));
  readonly overview = signal<AdminOverview | null>(null);
  readonly routing = signal<RoutingRow[]>([]);
  readonly users = signal<AdminUser[]>([]);
  readonly leads = signal<Lead[]>([]);
  readonly campaigns = signal<Campaign[]>([]);
  readonly audiences = signal<{ users: number; leads: number; everyone: number } | null>(null);
  readonly sending = signal(false);
  readonly plan = signal<Entitlement | null>(null);
  readonly reports = signal<Reports | null>(null);
  readonly components = signal<ComponentState[]>([]);
  readonly permissionSubject = signal('');
  readonly permissionRoles = ['Admin', 'Manager', 'Sales', 'Editor', 'Customer'];
  readonly uploadProgress = signal<number | null>(null);
  readonly contentPages = signal<ContentPageSummary[]>([]);
  readonly contentPage = signal('');
  readonly sectionLanguage = signal('en');
  readonly sectionDrafts = signal<SectionDraft[]>([]);
  readonly savingSection = signal<string | null>(null);
  readonly savingItem = signal<string | null>(null);
  readonly pendingItemDelete = signal<string | null>(null);
  readonly sectionMessage = signal<string | null>(null);
  readonly mediaTarget = signal('');
  readonly media = signal<Media[]>([]);
  readonly pendingDelete = signal<string | null>(null);
  readonly uploadMessage = signal<string | null>(null);
  private readonly permissions = inject(PermissionsService);
  private readonly uploader = inject(UploadService);
  readonly campaignMessage = signal<string | null>(null);
  private readonly submitted = signal(false);
  private readonly campaignEl = viewChild<ElementRef<HTMLFormElement>>('campaignForm');
  readonly theme = inject(ThemeService);
  readonly projects = signal<ProjectAdmin[]>([]);
  readonly projectNotice = signal<string | null>(null);
  readonly savingProject = signal<string | null>(null);
  private readonly drafts = signal<Record<string, { reference: string; authority: string }>>({});
  readonly translationLanguage = signal('ar');
  readonly missingTranslations = signal<MissingTranslation[]>([]);
  readonly translationNotice = signal<string | null>(null);
  readonly savingTranslation = signal<string | null>(null);
  private readonly translationDrafts = signal<Record<string, string>>({});
  readonly projectFormOpen = signal(false);
  readonly editingProject = signal<string | null>(null);
  readonly savingProjectForm = signal(false);
  readonly projectForm = this.fb.group({
    name: [''], slug: [''], city: [''], district: [''], developer: [''], description: [''],
    completionDate: [''], status: ['selling'], approvalReference: [''], approvalAuthority: [''],
    isPublished: [true], isFeatured: [false]
  });
  private readonly overrides = signal<{ componentKey: string; roleName: string | null; userId: string | null; isVisible: boolean }[]>([]);

  readonly form = this.fb.group({
    name: ['', [Validators.required]],
    subject: ['', [Validators.required]],
    body: ['', [Validators.required]],
    audience: ['everyone', [Validators.required]]
  });

  async ngOnInit(): Promise<void> {
    if (!this.auth.user()) await this.auth.restore();
    if (!this.auth.isAuthenticated()) { await this.router.navigateByUrl('/admin/login'); return; }
    await this.refresh();
    await Promise.all([this.loadPlan(), this.loadPermissions(), this.loadReports(), this.loadRouting()]);
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  errorFor(control: 'name' | 'subject' | 'body'): string | null {
    if (!this.submitted()) return null;
    const field = this.form.get(control);
    if (!field || field.valid) return null;
    return this.t('form.required', 'This field is required.');
  }

  async createCampaign(): Promise<void> {
    this.submitted.set(true);
    this.campaignMessage.set(null);
    if (this.form.invalid) { focusFirstInvalid(this.campaignEl()?.nativeElement); return; }
    this.sending.set(true);
    try {
      const campaign = await this.api.post<Campaign>('/api/admin/campaigns', {
        name: this.form.value.name, subject: this.form.value.subject,
        htmlBody: this.form.value.body, audience: this.form.value.audience
      }).toPromise();
      if (campaign) {
        await this.api.post(`/api/admin/campaigns/${campaign.id}/send`, {}).toPromise();
        this.campaignMessage.set(this.t('admin.queued', 'Queued. Recipients are being sent one by one.'));
        this.form.reset({ audience: 'everyone' });
        this.submitted.set(false);
        setTimeout(() => void this.refresh(), 2500);
      }
    } catch {
      this.campaignMessage.set(this.t('admin.campaignFailed', 'The campaign was not created. Check the fields and try again.'));
    } finally {
      this.sending.set(false);
    }
  }

  async loadRouting(): Promise<void> {
    try {
      const result = await this.api.get<{ team: RoutingRow[] }>('/api/admin/leads/routing').toPromise();
      this.routing.set(result?.team ?? []);
    } catch {
      this.routing.set([]);
    }
  }

  async loadPlan(): Promise<void> {
    try { this.plan.set(await this.api.get<Entitlement>('/api/billing/subscription').toPromise() ?? null); } catch { this.plan.set(null); }
  }

  async loadReports(): Promise<void> {
    const role = this.auth.user()?.roles ?? [];
    if (!role.includes('Admin') && !role.includes('Manager')) { this.reports.set(null); return; }
    try { this.reports.set(await this.api.get<Reports>('/api/admin/reports').toPromise() ?? null); } catch { this.reports.set(null); }
  }

  /** The privilege subject is a filter like any other: switching it cancels the request in flight. */
  private readonly permissionResults = new QueryStream<string, PermissionPayload>(
    subject => this.api.get<PermissionPayload>('/api/admin/permissions', { subject }),
    { debounceMs: 0 }
  );

  loadPermissions(): void {
    if (!this.auth.isAdmin()) { this.components.set([]); return; }
    this.permissionResults.select(this.permissionSubject());
  }

  readonly permissionRequired = computed(() => this.permissionSubject() === '');

  constructor() {
    this.permissionResults.stream$.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe(result => {
      if (result.status !== 'loaded') { if (result.status === 'error') this.components.set([]); return; }
      this.components.set(result.data?.components ?? []);
      this.overrides.set(result.data?.overrides ?? []);
    });
  }

  setPermissionSubject(subject: string): void {
    this.permissionSubject.set(subject);
    this.loadPermissions();
  }

  private subject(): { roleName: string | null; userId: string | null } {
    const value = this.permissionSubject();
    if (value.startsWith('user:')) return { roleName: null, userId: value.slice(5) };
    return { roleName: value.replace('role:', ''), userId: null };
  }

  /** Visibility comes from the server, resolved for the selected subject: person, then role, then visible. */
  visibleFor(key: string): boolean {
    const component = this.components().find(c => c.key === key);
    return component ? component.visible : true;
  }

  /** True when the selected person's own switch is set differently from their role template. */
  isOverride(key: string): boolean {
    if (!this.permissionSubject().startsWith('user:')) return false;
    return this.components().find(c => c.key === key)?.source === 'user';
  }

  /**
   * The switch moves the moment it is clicked, and moves back if the save fails. Re-reading the subject afterwards
   * is not enough on its own: the list stream drops a repeated selection of the same subject, so the screen kept the
   * old value even though the save had gone through.
   */
  async togglePermission(key: string): Promise<void> {
    const next = !this.visibleFor(key);
    const subject = this.subject();
    this.setVisibleLocally(key, next, subject.userId ? 'user' : 'role');
    try {
      await this.api.put(`/api/admin/permissions`, { componentKey: key, roleName: subject.roleName, userId: subject.userId, isVisible: next }).toPromise();
      // Read the subject back after every write. The list stream drops a repeated selection of the same subject, so
      // asking it again is not a read: this one goes to the server and replaces what the screen is showing.
      const fresh = await this.api.get<PermissionPayload>('/api/admin/permissions', { subject: this.permissionSubject() }).toPromise();
      if (fresh) {
        this.components.set(fresh.components ?? []);
        this.overrides.set(fresh.overrides ?? []);
      }
      await this.permissions.load(true);
    } catch {
      this.setVisibleLocally(key, !next, undefined);
      this.uploadMessage.set(this.t('admin.permissionFailed', 'The permission was not saved.'));
    }
  }

  private setVisibleLocally(key: string, visible: boolean, source: string | undefined): void {
    this.components.update(list => list.map(component => component.key === key
      ? { ...component, visible, source: source ?? component.source }
      : component));
  }

  async uploadAvatar(userId: string, event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    try {
      await this.api.upload(`/api/admin/users/${userId}/avatar`, form).toPromise();
      await this.refresh();
    } catch {
      this.uploadMessage.set(this.t('admin.avatarFailed', 'The photo was not saved. Use a JPG, PNG or WebP image.'));
    } finally {
      input.value = '';
    }
  }

  async onFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    if (!files.length) return;
    this.uploadMessage.set(null);
    const projectId = this.mediaTarget();
    if (!projectId) { this.uploadMessage.set(this.t('admin.mediaPickProject', 'Choose a project to see and add its media.')); return; }
    let done = 0;
    try {
      for (const file of files) {
        this.uploadProgress.set(0);
        const media = await this.uploader.upload(file, { projectId, onProgress: percent => this.uploadProgress.set(percent) });
        done++;
        if (files.length === 1) {
          this.uploadMessage.set(media.kind === 'video'
            ? this.t('admin.uploadDoneVideo', 'Uploaded. The video is stored as sent.')
            : this.t('admin.uploadDone', 'Uploaded and converted to WebP.') + ' ' + (media.variants?.length ?? 0) + ' ' + this.t('admin.sizes', 'sizes'));
        }
      }
      if (files.length > 1) {
        this.uploadMessage.set(done + ' ' + this.t('admin.filesUploaded', 'files uploaded.'));
      }
      await this.loadMedia();
    } catch (error) {
      const reason = error instanceof Error ? error.message : this.t('admin.uploadFailed', 'The upload failed.');
      this.uploadMessage.set(done ? reason + ' ' + done + ' ' + this.t('admin.filesUploaded', 'files uploaded.') : reason);
    } finally {
      this.uploadProgress.set(null);
      input.value = '';
    }
  }

  /** The smallest WebP rendition, so the grid never loads a full size original. */
  thumbUrl(asset: Media): string | null {
    // A stored-as-sent video has no poster frame; the grid shows the video element instead.
    if (asset.kind === 'video') return mediaUrl(asset.posterUrl);
    const smallest = [...(asset.variants ?? [])].sort((a, b) => a.width - b.width)[0];
    return mediaUrl(smallest?.url ?? asset.url);
  }

  async setContentPage(slug: string): Promise<void> {
    this.contentPage.set(slug);
    this.sectionMessage.set(null);
    if (!slug) { this.sectionDrafts.set([]); return; }
    try {
      const page = await this.api.get<SitePage>(`/api/admin/content/pages/${slug}`).toPromise();
      this.sectionDrafts.set((page?.sections ?? []).map(section => ({
        id: section.id,
        key: section.key,
        kind: section.kind,
        eyebrow: section.eyebrow ?? '',
        title: section.title ?? '',
        subtitle: section.subtitle ?? '',
        body: section.body ?? '',
        imageUrl: section.imageUrl ?? '',
        items: (section.items ?? []).map(item => ({
          id: item.id,
          title: item.title ?? '',
          body: item.body ?? '',
          label: item.label ?? '',
          value: item.value ?? '',
          url: item.url ?? ''
        }))
      })));
    } catch {
      this.sectionDrafts.set([]);
      this.sectionMessage.set(this.t('admin.pageLoadFailed', 'That page could not be loaded.'));
    }
  }

  setSectionLanguage(code: string): void { this.sectionLanguage.set(code); }

  setDraftField(id: string, field: 'eyebrow' | 'title' | 'subtitle' | 'body' | 'imageUrl', value: string): void {
    this.sectionDrafts.update(list => list.map(draft => draft.id === id ? { ...draft, [field]: value } : draft));
  }

  async saveSection(draft: SectionDraft): Promise<void> {
    this.savingSection.set(draft.id);
    this.sectionMessage.set(null);
    try {
      await this.api.put(`/api/admin/content/sections/${draft.id}`, {
        language: this.sectionLanguage(),
        eyebrow: draft.eyebrow,
        title: draft.title,
        subtitle: draft.subtitle,
        body: draft.body,
        imageUrl: draft.imageUrl
      }).toPromise();
      this.sectionMessage.set(this.t('admin.sectionSaved', 'Saved') + ' · ' + draft.key);
    } catch {
      this.sectionMessage.set(this.t('admin.sectionFailed', 'The section was not saved.'));
    } finally {
      this.savingSection.set(null);
    }
  }

  setDraftItemField(sectionId: string, itemId: string, field: 'title' | 'body' | 'label' | 'value' | 'url', value: string): void {
    this.sectionDrafts.update(list => list.map(section => section.id !== sectionId ? section : {
      ...section,
      items: section.items.map(item => item.id === itemId ? { ...item, [field]: value } : item)
    }));
  }

  async saveItem(sectionId: string, item: ItemDraft): Promise<void> {
    this.savingItem.set(item.id);
    this.sectionMessage.set(null);
    try {
      await this.api.put(`/api/admin/content/sections/${sectionId}/items/${item.id}`, {
        language: this.sectionLanguage(),
        title: item.title,
        body: item.body,
        label: item.label,
        value: item.value,
        url: item.url
      }).toPromise();
      this.sectionMessage.set(this.t('admin.itemSaved', 'Row saved'));
    } catch {
      this.sectionMessage.set(this.t('admin.itemFailed', 'That row was not saved.'));
    } finally {
      this.savingItem.set(null);
    }
  }

  async addItem(sectionId: string): Promise<void> {
    this.sectionMessage.set(null);
    try {
      await this.api.post(`/api/admin/content/sections/${sectionId}/items`, {
        language: this.sectionLanguage(),
        title: this.t('admin.newRow', 'New row')
      }).toPromise();
      await this.setContentPage(this.contentPage());
      this.sectionMessage.set(this.t('admin.itemAdded', 'Row added. Fill it in and save it.'));
    } catch {
      this.sectionMessage.set(this.t('admin.itemAddFailed', 'The row was not added.'));
    }
  }

  async removeItem(sectionId: string, itemId: string): Promise<void> {
    if (this.pendingItemDelete() !== itemId) { this.pendingItemDelete.set(itemId); return; }
    try {
      await this.api.delete(`/api/admin/content/sections/${sectionId}/items/${itemId}`).toPromise();
      this.pendingItemDelete.set(null);
      await this.setContentPage(this.contentPage());
    } catch {
      this.sectionMessage.set(this.t('admin.itemDeleteFailed', 'That row was not deleted.'));
    }
  }

  private async loadContentPages(): Promise<void> {
    try {
      this.contentPages.set(await this.api.get<ContentPageSummary[]>('/api/admin/content/pages').toPromise() ?? []);
    } catch { this.contentPages.set([]); }
  }

  async setMediaTarget(projectId: string): Promise<void> {
    this.mediaTarget.set(projectId);
    this.pendingDelete.set(null);
    await this.loadMedia();
  }

  async makeCover(asset: Media): Promise<void> {
    try {
      await this.api.post(`/api/admin/media/${asset.id}/cover`, {}).toPromise();
      await this.loadMedia();
    } catch { this.uploadMessage.set(this.t('admin.coverFailed', 'The cover was not changed.')); }
  }

  /** Two clicks: the first asks, the second deletes. A single click must not remove a photo. */
  async removeMedia(asset: Media): Promise<void> {
    if (this.pendingDelete() !== asset.id) { this.pendingDelete.set(asset.id); return; }
    try {
      await this.api.delete(`/api/admin/media/${asset.id}`).toPromise();
      this.pendingDelete.set(null);
      await this.loadMedia();
    } catch { this.uploadMessage.set(this.t('admin.deleteFailed', 'That file was not deleted.')); }
  }

  private async loadMedia(): Promise<void> {
    const projectId = this.mediaTarget();
    if (!projectId) { this.media.set([]); return; }
    try {
      const result = await this.api.get<PagedResult<Media>>('/api/admin/media', { projectId, pageSize: 40 }).toPromise();
      this.media.set(result?.items ?? []);
    } catch { this.media.set([]); }
  }

  async logout(): Promise<void> {
    this.auth.logout();
    await this.router.navigateByUrl('/admin/login');
  }

  /** Each panel loads on its own: a salesperson is refused the admin panels, and that must not blank the page. */
  private async refresh(): Promise<void> {
    await this.loadContentPages();
    const [overview, users, leads, campaigns, audiences] = await Promise.allSettled([
      this.api.get<AdminOverview>('/api/admin/overview').toPromise(),
      this.api.get<PagedResult<AdminUser>>('/api/admin/users', { pageSize: 20 }).toPromise(),
      this.api.get<PagedResult<Lead>>('/api/admin/leads', { pageSize: 20 }).toPromise(),
      this.api.get<PagedResult<Campaign>>('/api/admin/campaigns', { pageSize: 10 }).toPromise(),
      this.api.get<{ users: number; leads: number; everyone: number }>('/api/admin/audiences').toPromise()
    ]);

    const value = <T>(result: PromiseSettledResult<T | null | undefined>): T | null =>
      result.status === 'fulfilled' ? (result.value ?? null) : null;

    this.overview.set(value(overview));
    this.users.set(value(users)?.items ?? []);
    this.leads.set(value(leads)?.items ?? []);
    this.campaigns.set(value(campaigns)?.items ?? []);
    this.audiences.set(value(audiences));
    await this.loadProjects();
    await this.loadMissingTranslations();
  }

  /** The draft a row is editing, so typing does not overwrite the saved value until Save is pressed. */
  draftFor(project: ProjectAdmin): { reference: string; authority: string } {
    return this.drafts()[project.id] ?? { reference: project.approvalReference ?? '', authority: project.approvalAuthority ?? '' };
  }

  setDraft(id: string, field: 'reference' | 'authority', value: string): void {
    const current = this.drafts()[id] ?? { reference: '', authority: '' };
    this.drafts.set({ ...this.drafts(), [id]: { ...current, [field]: value } });
  }

  async saveApproval(project: ProjectAdmin): Promise<void> {
    const draft = this.draftFor(project);
    this.savingProject.set(project.id);
    this.projectNotice.set(null);
    try {
      await this.api.put(`/api/admin/projects/${project.id}`, {
        name: project.name, description: project.description, city: project.city, district: project.district,
        developer: project.developer, completionDate: project.completionDate, status: project.status,
        isPublished: project.isPublished, isFeatured: project.isFeatured, slug: project.slug,
        approvalReference: draft.reference.trim() || null, approvalAuthority: draft.authority.trim() || null,
        latitude: project.latitude, longitude: project.longitude
      }).toPromise();
      // Drop the draft so the row shows what was actually saved, not the empty strings typed over it.
      const remaining = { ...this.drafts() };
      delete remaining[project.id];
      this.drafts.set(remaining);
      await this.loadProjects();
      this.projectNotice.set(this.t('admin.saved', 'Saved.'));
    } catch {
      this.projectNotice.set(this.t('admin.saveFailed', 'That was not saved. Try again.'));
    } finally {
      this.savingProject.set(null);
    }
  }

  translationKey(row: MissingTranslation): string { return `${row.namespace}|${row.entityKey}|${row.field}`; }

  draftTranslation(row: MissingTranslation): string { return this.translationDrafts()[this.translationKey(row)] ?? ''; }

  setTranslationDraft(row: MissingTranslation, value: string): void {
    this.translationDrafts.set({ ...this.translationDrafts(), [this.translationKey(row)]: value });
  }

  async setTranslationLanguage(code: string): Promise<void> {
    this.translationLanguage.set(code);
    this.translationDrafts.set({});
    await this.loadMissingTranslations();
  }

  async saveTranslation(row: MissingTranslation): Promise<void> {
    const key = this.translationKey(row);
    const value = this.draftTranslation(row).trim();
    if (!value) { this.translationNotice.set(this.t('admin.translationEmpty', 'Type the translation first.')); return; }
    this.savingTranslation.set(key);
    this.translationNotice.set(null);
    try {
      await this.api.post('/api/admin/content/translations', {
        translations: [{
          languageCode: this.translationLanguage(), namespace: row.namespace,
          entityKey: row.entityKey, field: row.field, value
        }]
      }).toPromise();
      const remaining = { ...this.translationDrafts() };
      delete remaining[key];
      this.translationDrafts.set(remaining);
      await this.loadMissingTranslations();
      this.translationNotice.set(this.t('admin.translationSaved', 'Saved.'));
    } catch {
      this.translationNotice.set(this.t('admin.translationFailed', 'That was not saved. Try again.'));
    } finally {
      this.savingTranslation.set(null);
    }
  }

  private async loadMissingTranslations(): Promise<void> {
    try {
      const result = await this.api.get<{ items: MissingTranslation[] }>('/api/admin/content/missing',
        { language: this.translationLanguage(), take: 100 }).toPromise();
      this.missingTranslations.set(result?.items ?? []);
    } catch { this.missingTranslations.set([]); }
  }

  startCreate(): void {
    this.editingProject.set(null);
    this.projectForm.reset({ status: 'selling', isPublished: true, isFeatured: false, name: '', slug: '', city: '', district: '', developer: '', description: '', completionDate: '', approvalReference: '', approvalAuthority: '' });
    this.projectFormOpen.set(true);
    this.projectNotice.set(null);
  }

  editProject(project: ProjectAdmin): void {
    this.editingProject.set(project.id);
    this.projectForm.reset({
      name: project.name, slug: project.slug, city: project.city, district: project.district,
      developer: project.developer ?? '', description: project.description ?? '',
      completionDate: project.completionDate ?? '', status: project.status,
      approvalReference: project.approvalReference ?? '', approvalAuthority: project.approvalAuthority ?? '',
      isPublished: project.isPublished, isFeatured: project.isFeatured
    });
    this.projectFormOpen.set(true);
    this.projectNotice.set(null);
  }

  cancelProjectForm(): void {
    this.projectFormOpen.set(false);
    this.editingProject.set(null);
  }

  async saveProjectForm(): Promise<void> {
    const value = this.projectForm.value;
    if (!value.name?.trim() || !value.city?.trim()) {
      this.projectNotice.set(this.t('admin.projectNeedsNameAndCity', 'A project needs a name and a city.'));
      return;
    }
    this.savingProjectForm.set(true);
    this.projectNotice.set(null);
    const body = {
      name: value.name.trim(), description: value.description || null, city: value.city.trim(),
      district: value.district || '', developer: value.developer || null,
      completionDate: value.completionDate || null, status: value.status,
      isPublished: !!value.isPublished, isFeatured: !!value.isFeatured, slug: value.slug || null,
      approvalReference: value.approvalReference?.trim() || null, approvalAuthority: value.approvalAuthority?.trim() || null
    };
    try {
      const id = this.editingProject();
      if (id) await this.api.put(`/api/admin/projects/${id}`, body).toPromise();
      else await this.api.post('/api/admin/projects', body).toPromise();
      await this.loadProjects();
      this.projectFormOpen.set(false);
      this.editingProject.set(null);
      this.projectNotice.set(this.t('admin.projectSaved', 'Project saved.'));
    } catch {
      this.projectNotice.set(this.t('admin.projectSaveFailed', 'That project was not saved. Check the fields and try again.'));
    } finally {
      this.savingProjectForm.set(false);
    }
  }

  private async loadProjects(): Promise<void> {
    try { this.projects.set(await this.api.get<ProjectAdmin[]>('/api/admin/projects').toPromise() ?? []); }
    catch { this.projects.set([]); }
  }

}

interface PermissionPayload {
  components: ComponentState[];
  overrides: { componentKey: string; roleName: string | null; userId: string | null; isVisible: boolean }[];
}
