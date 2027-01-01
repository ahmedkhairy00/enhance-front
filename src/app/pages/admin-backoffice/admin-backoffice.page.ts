import { Component, DestroyRef, ElementRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { DatePipe, DecimalPipe } from '@angular/common';
import { ApiService } from '../../core/api.service';
import { RoleLabels } from '../../core/role-label';
import { MediaUrlPipe, mediaUrl } from '../../core/media-url';
import { AuthService } from '../../core/auth.service';
import { LanguageService } from '../../core/language.service';
import { AdminOverview, AdminUser, AssignablePerson, Campaign, DeveloperAdmin, Entitlement, Lead, Media, MissingTranslation, PagedResult, ProjectAdmin, Reports, RoutingRow, SitePage } from '../../core/models';
import { PermissionsService } from '../../core/permissions.service';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { firstValueFrom } from 'rxjs';
import { describeApiError } from '../../core/api-error';
import { UploadService } from '../../core/upload.service';
import { NxField } from '../../shared/nx-field/nx-field';
import { NxTranslations, TranslationField } from '../../shared/nx-translations/nx-translations';
import { focusFirstInvalid } from '../../core/focus';
import { ThemeService } from '../../core/theme.service';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxBadge } from '../../shared/nx-badge/nx-badge';
import { NxTableCards } from '../../shared/nx-table-cards/nx-table-cards';
import { NxAvatar } from '../../shared/nx-avatar/nx-avatar';
import { NxMediaUpload } from '../../shared/nx-media-upload/nx-media-upload';
import { NxConfirm } from '../../shared/nx-confirm/nx-confirm';
import { NxBrand } from '../../shared/nx-brand/nx-brand';

interface ContentPageSummary { id: string; slug: string; title: string; isPublished: boolean; sections: number }

interface ItemDraft { id: string; title: string; body: string; label: string; value: string; url: string }

interface SectionDraft { id: string; key: string; kind: string; eyebrow: string; title: string; subtitle: string; body: string; imageUrl: string; items: ItemDraft[] }

interface PrivilegeComponentRef { key: string; label: string; description: string }

interface PrivilegeModuleRef { key: string; label: string; components: PrivilegeComponentRef[] }

interface PrivilegeCatalogue { componentCount: number; modules: PrivilegeModuleRef[]; roles: { name: string; userCount: number; label?: string }[] }

interface RolePrivilegePayload {
  role: string;
  components: { key: string; label: string; group: string; description: string; visible: boolean; source: string }[];
  on: number; total: number; set: number;
}

interface UserPrivilegePayload {
  user: { id: string; fullName: string; email: string; roles: string[]; roleLabels?: string[] };
  role: string | null;
  components: { key: string; moduleKey: string; moduleLabel: string; label: string; description: string;
    visible: boolean; source: 'user' | 'role' | 'default'; inheritedFrom: string | null }[];
  counts: { on: number; total: number; overrides: number };
}

interface PrivilegeRow { key: string; label: string; description: string; visible: boolean; source: 'user' | 'role' | 'default'; inheritedFrom: string | null }

interface PrivilegeModuleView { key: string; label: string; rows: PrivilegeRow[]; on: number; total: number; allOn: boolean; mixed: boolean }

interface PendingReset { kind: 'row' | 'module' | 'all'; moduleKey?: string; key?: string; label?: string }

/** Server sentences that carry no machine-readable code yet, mapped to the code their wording stands for. */
const SERVER_MESSAGE_CODES: Record<string, string> = {
  'That email already has an account on the platform.': 'email.exists',
  'That email already has an account.': 'email.exists'
};

@Component({
  selector: 'app-admin-backoffice',
  imports: [MediaUrlPipe, ReactiveFormsModule, DatePipe, DecimalPipe, RouterLink, NxField, NxButton, NxBadge, NxAvatar, NxBrand, NxMediaUpload, NxTableCards, NxConfirm, NxTranslations],
  template: `
    <div class="container page">
      <header class="top">
        <div>
          <div class="top__brand">
            <nx-brand [size]="26" />
            <p class="eyebrow">{{ t('admin.eyebrow', 'BACK OFFICE') }}</p>
          </div>
          <h1 class="type-h1">{{ t('admin.title', 'Everything, in one place') }}</h1>
          <p class="muted-on-dark">
            @if (auth.workspaceName(); as workspace) { <span class="top__workspace">{{ workspace }}</span> · }
            {{ auth.user()?.fullName }} · {{ roleLabels.workspaceText(auth.user()?.roles, auth.user()?.roleLabels) }}
          </p>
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
          <!-- A figure this role may not read is not shown at all: a zero says "there is none", and the route is
               refused, so the only honest tile is no tile. -->
          @if (can('/api/admin/properties')) {
            <div><dt>{{ t('admin.properties', 'Properties') }}</dt><dd>{{ o.properties }} <span>{{ o.publishedProperties }} {{ t('admin.published', 'published') }}</span></dd></div>
          }
          @if (can('/api/admin/projects')) {
            <div><dt>{{ t('admin.projects', 'Projects') }}</dt><dd>{{ o.projects }}</dd></div>
          }
          @if (can('/api/admin/leads')) {
            <div><dt>{{ t('admin.leads', 'Leads') }}</dt><dd>{{ o.leads }} <span>{{ o.newLeads }} {{ t('admin.new', 'new') }}</span></dd></div>
          }
          @if (can('/api/admin/users')) {
            <!-- Two numbers, each named: how many people the workspace holds, and how many of them can sign in. -->
            <div><dt>{{ t('admin.users', 'Users') }}</dt><dd>{{ o.users }} <span>{{ t('admin.peopleTotal', 'people') }} · {{ o.activeUsers }} {{ t('admin.active', 'active') }}</span></dd></div>
          }
          @if (can('/api/admin/media')) {
            <div><dt>{{ t('admin.media', 'Media') }}</dt><dd>{{ o.mediaAssets }} <span>{{ o.storageBytes / 1048576 | number: '1.0-1' }} MB</span></dd></div>
          }
          @if (can('/api/admin/campaigns')) {
            <div><dt>{{ t('admin.campaigns', 'Campaigns') }}</dt><dd>{{ o.campaigns }}</dd></div>
          }
        </dl>
      }

      @if (can('/api/admin/users')) {
      <section class="panel" id="people">
        <h2 class="type-h2">{{ t('admin.people', 'People') }}</h2>

        <!-- The one thing a new workspace needs first: a way to add the people who work in it. -->
        <!-- (submit), not (ngSubmit): this form carries no formGroup, so Angular binds a plain DOM event and
             ngSubmit would never fire. The default action is stopped so the page is not reloaded. -->
        <form class="add-person" (submit)="addPerson($event)">
          <h3 class="type-h3">{{ t('admin.addPerson', 'Add a person') }}</h3>
          <p class="muted-on-dark">{{ t('admin.addPersonHint', 'They sign in with this email and the password you set here, and change it from their own password screen.') }}</p>
          @for (round of [personFormRound()]; track round) {
            <div class="add-person__grid">
              <nx-field id="new-person-name" [label]="t('admin.name', 'Name')" [required]="true"
                [error]="personError('fullName')" [(value)]="newName" />
              <nx-field id="new-person-email" type="email" [label]="t('form.email', 'Email')" [required]="true"
                [error]="personError('email')" [(value)]="newEmail" />
              <nx-field id="new-person-job" [label]="t('admin.jobTitle', 'Job title')"
                [error]="personError('jobTitle')" [(value)]="newJob" />
              <nx-field id="new-person-password" type="password" [label]="t('admin.tempPassword', 'Password you give them')"
                [hint]="t('admin.tempPasswordHint', 'At least eight characters.')" [required]="true"
                [error]="personError('password')" [(value)]="newPassword" />
              <label class="add-person__select">
                <span class="add-person__label">{{ t('admin.role', 'Role') }}</span>
                <select [value]="newRole()" (change)="newRole.set($any($event.target).value)">
                  @for (role of assignableRoles; track role) {
                    <option [value]="role">{{ roleLabels.one(role) }}</option>
                  }
                </select>
                @if (personError('role')) { <span class="add-person__error" role="alert">{{ personError('role') }}</span> }
              </label>
            </div>
          }
          @if (personMessage()) {
            <p class="notice" [class.notice--bad]="personFailed()" role="status">{{ personMessage() }}</p>
          }
          <div class="add-person__photo">
            <nx-avatar [src]="newPhotoPreview()" [name]="newName() || newEmail() || '?'" [size]="44" />
            <div class="add-person__photoText">
              <nx-media-upload [directUpload]="false" [label]="t('admin.photoOptional', 'Photo (optional)')"
                               accept="image/*" (picked)="chooseNewPhoto($event)" />
              <p class="add-person__photoHint">{{ t('admin.photoOptionalHint', 'Left empty, the person keeps their initials until you add a photo from their row.') }}</p>
            </div>
          </div>
          <nx-button type="submit" [busy]="addingPerson()">{{ t('admin.addPersonAction', 'Add the person') }}</nx-button>
        </form>

        @if (switchNotice()) { <p class="notice" [class.notice--bad]="switchFailed()" role="status">{{ switchNotice() }}</p> }
        @if (pendingSwitch(); as person) {
          <nx-confirm
            [title]="(person.isActive ? t('admin.switchOffTitle', 'Switch this person off?') : t('admin.switchOnTitle', 'Switch this person back on?')) + ' ' + person.fullName"
            [body]="person.isActive
              ? t('admin.switchOffBody', 'They cannot sign in any more, and the session they are holding now stops working on their next request. Nothing is deleted: their name stays on every enquiry, viewing and contract they touched, and you can switch them back on here at any time.')
              : t('admin.switchOnBody', 'They can sign in again and use the console as their role allows. Nothing else about them changes.')"
            [confirmLabel]="person.isActive ? t('admin.switchOff', 'Switch off') : t('admin.switchOn', 'Switch on')"
            [workingLabel]="t('admin.switchWorking', 'Working') + '…'"
            [cancelLabel]="t('admin.cancel', 'Cancel')"
            [busy]="switching() === person.id"
            (confirmed)="confirmSwitch()"
            (cancelled)="cancelSwitch()" />
        }
        @if (switchHoldsWork(); as held) {
          <div class="notice notice--bad" role="alert">
            <p>{{ t('admin.switchHeldWork', 'This person still holds open enquiries, so switching them off would leave work nobody can open. Hand the enquiries over first: they move by the same rule a new one follows, and every move is recorded.') }}</p>
            <nx-button size="md" (click)="handoverAndSwitchOff()" [busy]="switching() === held.id">
              {{ t('admin.switchHandover', 'Hand the enquiries over, then switch off') }}
            </nx-button>
          </div>
        }

        <div class="table-wrap">
          <table class="table" nxTableCards>
            <thead><tr><th>{{ t('admin.photo', 'Photo') }}</th><th>{{ t('admin.name', 'Name') }}</th><th>{{ t('form.email', 'Email') }}</th><th>{{ t('admin.role', 'Role') }}</th><th>{{ t('admin.status', 'Status') }}</th><th>{{ t('admin.avatar', 'Change photo') }}</th><th>{{ t('admin.access', 'Access') }}</th></tr></thead>
            <tbody>
              @for (user of users(); track user.id) {
                <tr>
                  <td><nx-avatar [src]="user.avatarUrl" [name]="user.fullName" [size]="36" /></td>
                  <td>{{ user.fullName }}</td>
                  <td>{{ user.email }}</td>
                  <td>{{ roleLabels.workspaceText(user.roles, user.roleLabels) }}</td>
                  <td><nx-badge [tone]="user.isActive ? 'available' : 'sold'">{{ user.isActive ? 'active' : 'disabled' }}</nx-badge></td>
                  <td>
                    <nx-media-upload [directUpload]="false" [label]="t('admin.choose', 'Choose')"
                                     accept="image/*" (picked)="uploadAvatar(user.id, $event)" />
                  </td>
                  <td>
                    <!-- The owner is the one account nobody sits above, so the switch is not offered on his row: the
                         API refuses it, and a control that always refuses reads as a broken screen. -->
                    @if (isWorkspaceOwner(user)) {
                      <span class="muted-on-dark">{{ t('admin.ownerNoSwitch', 'The owner cannot be switched off') }}</span>
                    } @else {
                      <nx-button size="md" variant="outline"
                                 [busy]="switching() === user.id"
                                 (click)="askSwitch(user)">
                        {{ user.isActive ? t('admin.switchOff', 'Switch off') : t('admin.switchOn', 'Switch on') }}
                      </nx-button>
                    }
                  </td>
                </tr>
              }
            </tbody>
                  </table>
        </div>
      </section>

      }
      @if (can('/api/admin/leads/routing') && routing().length) {
        <section class="panel" id="routing">
          <h2 class="type-h2">{{ t('admin.routingTitle', 'Who works which enquiry') }}</h2>
          <p class="muted-on-dark">{{ t('admin.routingHint', 'Each enquiry goes to the property advisor, or to whoever has the fewest open enquiries.') }}</p>
          <div class="table-wrap">
            <table class="table" nxTableCards>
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
      @if (can('/api/admin/projects')) {
        <section class="panel" id="projects">
          <h2 class="type-h2">{{ t('admin.projectsTitle', 'Projects and their advertising approval') }}</h2>
          <p class="muted-on-dark">{{ t('admin.projectsHint', 'A project cannot be advertised until its approval is on file: the decree, or the city agency statement that authorises advertising it.') }}</p>
          @if (projectNotice()) { <p class="muted-on-dark" role="status">{{ projectNotice() }}</p> }
          <div class="toolbar">
            <nx-button size="md" variant="outline" (click)="startCreate()">{{ t('admin.newProject', 'New project') }}</nx-button>
            @if (projectFormOpen()) {
              <nx-button size="md" variant="ghost" (click)="cancelProjectForm()">{{ t('admin.cancel', 'Cancel') }}</nx-button>
            }
            <div class="field">
              <label class="field__label" for="filter-developer">{{ t('admin.developer', 'Developer') }}</label>
              <select id="filter-developer" class="field__control" (change)="setDeveloperFilter($any($event.target).value)">
                <option value="" [selected]="filterDeveloper() === ''">{{ t('admin.allDevelopers', 'All developers') }}</option>
                @for (d of developers(); track d.id) {
                  <option [value]="d.id" [selected]="filterDeveloper() === d.id">{{ d.name }}</option>
                }
              </select>
            </div>
          </div>
          @if (projectFormOpen()) {
            <form class="form-grid" [formGroup]="projectForm" (ngSubmit)="saveProjectForm()" novalidate>
              <nx-field id="project-name" [label]="t('admin.name', 'Name')" [required]="true" formControlName="name" />
              <nx-field id="project-slug" [label]="t('admin.slug', 'Slug')" formControlName="slug"
                [hint]="t('admin.slugHint', 'Leave empty to build it from the name.')" />
              <nx-field id="project-city" [label]="t('admin.city', 'City')" [required]="true" formControlName="city" />
              <nx-field id="project-district" [label]="t('admin.district', 'District')" formControlName="district" />
              <div class="field">
                <label class="field__label" for="project-developer">{{ t('admin.developer', 'Developer') }}</label>
                <select id="project-developer" class="field__control" formControlName="developerId" (change)="syncProjectDeveloper()">
                  <option value="">{{ t('admin.noDeveloper', 'No developer') }}</option>
                  @for (d of developers(); track d.id) {
                    <option [value]="d.id">{{ d.name }}</option>
                  }
                </select>
                <p class="muted-on-dark">{{ t('admin.developerHint', 'Pick the developer record. The project shows that record name.') }}</p>
              </div>
              <div class="field">
                <label class="field__label" for="project-completion">{{ t('admin.completion', 'Completion') }}</label>
                <!-- A typed date, in the order this product writes dates. The browser's own date box prints its
                     format from the browser's locale, so an Egyptian operator on an English browser was asked for
                     mm/dd/yyyy on his own product. -->
                <input id="project-completion" class="field__control" type="text" inputmode="numeric"
                  [placeholder]="t('admin.datePlaceholder', 'dd/mm/yyyy')" formControlName="completionDate"
                  [attr.aria-describedby]="'project-completion-hint'" />
                <p class="muted-on-dark" id="project-completion-hint">{{ t('admin.dateHint', 'Day, then month, then year: 31/12/2026.') }}</p>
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
              @if (!editingProject()) {
                <div class="project-photos">
                  <nx-media-upload [directUpload]="false" [label]="t('admin.projectPhotos', 'Photographs (optional)')"
                                   accept="image/*" (picked)="addProjectPhoto($event)" />
                  <p class="muted-on-dark">{{ t('admin.projectPhotosHint', 'They go up as soon as the project is saved. If one fails, the project stays saved and the one that failed is named.') }}</p>
                  @if (projectPhotos().length) {
                    <ul class="photo-list">
                      @for (photo of projectPhotos(); track photo.name) {
                        <li>{{ projectPhotoLine(photo) }}</li>
                      }
                    </ul>
                  }
                </div>
              }
              <nx-button type="submit" size="lg" [busy]="savingProjectForm()">
                {{ editingProject() ? t('admin.saveProject', 'Save project') : t('admin.createProject', 'Create project') }}
              </nx-button>
            </form>

            <!-- Only once the project exists: a translation is keyed by its id. The project's own name and
                 description stay in the form above, so a translation is never mistaken for the record itself. -->
            @if (editingProject()) {
              <nx-translations namespace="project" [entityKey]="editingProject()" [fields]="projectTranslationFields()" />
            }
          }
          <ul class="approval-list">
            @for (p of visibleProjects(); track p.id) {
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
      @if (can('/api/admin/content/translations')) {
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
              <table class="table" nxTableCards>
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
          <table class="table" nxTableCards>
            <thead><tr><th>{{ t('admin.name', 'Name') }}</th><th>{{ t('admin.owner', 'Owner') }}</th><th>{{ t('admin.property', 'Property') }}</th><th>{{ t('admin.nextStep', 'Next step') }}</th><th>{{ t('admin.status', 'Status') }}</th><th>{{ t('admin.vip', 'VIP') }}</th><th>{{ t('admin.date', 'Date') }}</th></tr></thead>
            <tbody>
              @if (loading()) {
                <tr><td colspan="7" class="muted-on-dark">{{ t('common.loading', 'Loading') }}…</td></tr>
              } @else if (!leads().length) {
                <tr><td colspan="7" class="muted-on-dark">{{ t('admin.noLeads', 'No enquiries yet. One sent from your site lands here with the unit it came from.') }}</td></tr>
              }
              @for (lead of leads(); track lead.id) {
                <tr>
                  <td>{{ lead.name }}<br /><span class="muted-on-dark">{{ lead.email }}</span></td>
                  <td>
                    @if (canAssign()) {
                      <select class="assign" [disabled]="assigning() === lead.id"
                              [attr.aria-label]="t('admin.assignTo', 'Hand this enquiry to')"
                              (change)="assignLead(lead, $any($event.target).value)">
                        <option value="" [selected]="!lead.ownerId">{{ t('admin.unassigned', 'Unassigned') }}</option>
                        @if (lead.ownerId && !onTeam(lead.ownerId)) {
                          <option [value]="lead.ownerId" selected>{{ lead.ownerName }}</option>
                        }
                        @for (person of assignable(); track person.id) {
                          <option [value]="person.id" [selected]="person.id === lead.ownerId">{{ person.name }}</option>
                        }
                      </select>
                      <!-- A workspace with nobody to hand work to says so, instead of showing a dropdown that opens on
                           the name already there and nothing else. Only after the answer: an empty list on first paint
                           is a question not yet asked, and a failed read is not a workspace with nobody in it. -->
                      @if (assignableAnswered() && !assignable().length) {
                        <span class="assign-note">{{ t('admin.assignNobody', 'There is nobody to hand this to yet. Add a person with the Sales or Manager role.') }}</span>
                      }
                      <!-- Only a person's move is named. The row an enquiry was created on was placed by the routing
                           rule, which is not somebody, and printing its internal name in an Arabic console is the
                           wrong language in the wrong place. -->
                      @if (lead.lastMovedByName) {
                        <span class="assign-note">{{ t('admin.movedBy', 'Moved by') }} {{ lead.lastMovedByName }}</span>
                      }
                      <!-- Who held it before the last move. The API has sent this since the handover was recorded;
                           the row dropped it, so "hand it over and his name stays on it" was true only in the data. -->
                      @if (lead.previousOwnerName) {
                        <span class="assign-note">{{ t('admin.previousOwner', 'Previously') }} {{ lead.previousOwnerName }}</span>
                      }
                    } @else {
                      {{ lead.ownerName || t('admin.unassigned', 'Unassigned') }}
                    }
                  </td>
                  <td>{{ lead.propertyTitle || '—' }}</td>
                  <td>
                    {{ lead.nextStep || '—' }}
                    @if (lead.isOverdue) { <nx-badge tone="sold">{{ t('admin.overdue', 'Overdue') }}</nx-badge> }
                  </td>
                  <td>
                    <nx-badge [tone]="lead.status === 'new' ? 'reserved' : lead.status === 'closed' ? 'sold' : 'neutral'">{{ statusLabel(lead.status) }}</nx-badge>
                    <!-- The status of an enquiry is work, not a label: closing one is what stops it holding a person's
                         account open when they leave. The control sits with the owner select and VIP because it is the
                         same kind of act, and the two statuses that take the enquiry out of the open work ask first. -->
                    @if (canAssign()) {
                      <select class="assign status" [disabled]="statusSaving() === lead.id"
                              [attr.aria-label]="t('admin.leadStatus', 'Change the status of this enquiry')"
                              (change)="askStatus(lead, $any($event.target))">
                        @for (option of leadStatuses; track option) {
                          <option [value]="option" [selected]="option === lead.status">{{ statusLabel(option) }}</option>
                        }
                      </select>
                    }
                  </td>
                  <td>
                    <button type="button" class="vip" [class.vip--on]="lead.isVip"
                            [title]="lead.isVip ? t('admin.vipOff', 'Remove the VIP mark') : t('admin.vipOn', 'Mark as VIP')"
                            (click)="toggleLeadVip(lead)">
                      {{ t('admin.vip', 'VIP') }}
                    </button>
                  </td>
                  <td>{{ lead.createdAt | date: 'short' }}</td>
                </tr>
              }
            </tbody>
                  </table>
        </div>
        @if (assignNotice()) { <p class="muted-on-dark" role="status">{{ assignNotice() }}</p> }
        @if (assignError()) { <p class="muted-on-dark" role="alert">{{ assignError() }}</p> }
      </section>

      <!-- Closing or marking spam is the one status change that takes work out of every count on this screen, so it
           says what it does before it does it. The dialog is outside the table because a row is replaced on save. -->
      @if (pendingStatus(); as pending) {
        <nx-confirm
          [title]="pending.status === 'spam'
            ? t('admin.spamTitle', 'Mark this enquiry as spam?') + ' ' + pending.lead.name
            : t('admin.closeTitle', 'Close this enquiry?') + ' ' + pending.lead.name"
          [body]="pending.status === 'spam'
            ? t('admin.spamBody', 'It stops being open work: it leaves the totals on this screen, and it stops holding the account open when you switch the person off. It stays on the board with their name on it, and you can set it back to another status at any time.')
            : t('admin.closeBody', 'It stops being open work: it leaves the totals on this screen, and it stops holding the account open when you switch the person off. It stays on the board with their name on it, and you can set it back to another status at any time.')"
          [confirmLabel]="pending.status === 'spam' ? t('admin.markSpam', 'Mark as spam') : t('admin.closeIt', 'Close it')"
          [workingLabel]="t('admin.switchWorking', 'Working') + '…'"
          [cancelLabel]="t('admin.cancel', 'Cancel')"
          [busy]="statusSaving() === pending.lead.id"
          (confirmed)="confirmStatus()"
          (cancelled)="cancelStatus()" />
      }

      @if (can('/api/billing/subscription') && plan(); as p) {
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
          <p class="muted-on-dark" id="reports-scope">
            {{ reportsMine()
              ? t('admin.reportsOwn', 'Your own figures: your units, your leads and your conversion.')
              : t('admin.reportsTeam', 'The figures for the whole workspace.') }}
          </p>
          <dl class="stat-grid">
            @for (kpi of r.kpis; track kpi.key) {
              <div><dt>{{ kpi.label }}</dt><dd>{{ kpi.value }} <span>{{ kpi.hint }}</span></dd></div>
            }
          </dl>

          <div class="reports-grid">
            <div>
              <h3 class="type-h3">{{ t('admin.bestSelling', 'Best selling') }}</h3>
              <div class="table-wrap">
                <table class="table" nxTableCards>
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
                <table class="table" nxTableCards>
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
            <table class="table" nxTableCards>
              <thead><tr><th>{{ t('admin.name', 'Name') }}</th><th>{{ t('admin.role', 'Role') }}</th><th>{{ t('admin.properties', 'Properties') }}</th><th>{{ t('admin.leads', 'Leads') }}</th><th>{{ t('admin.closed', 'Closed') }}</th><th>{{ t('admin.closedValue', 'Closed value') }}</th></tr></thead>
              <tbody>
                @for (person of r.leaderboard; track person.id) {
                  <tr><td>{{ person.name }}</td><td>{{ roleLabels.one(person.role) }}</td><td>{{ person.properties }}</td><td>{{ person.leads }}</td><td>{{ person.closedLeads }}</td><td>{{ person.closedValue | number: '1.0-0' }}</td></tr>
                } @empty {
                  <tr><td colspan="6" class="muted-on-dark">{{ loading() ? t('common.loading', 'Loading') + '…' : t('admin.noSales', 'No sales activity yet.') }}</td></tr>
                }
              </tbody>
                      </table>
          </div>

          <h3 class="type-h3">{{ t('admin.topUsers', 'Most active people') }}</h3>
          <ul class="people">
            @for (person of r.topUsers; track person.id) {
              <li><strong>{{ person.name }}</strong> · {{ roleLabels.one(person.role) }} · {{ person.properties }} {{ t('admin.properties', 'Properties') }} · {{ person.leads }} {{ t('admin.leads', 'Leads') }}</li>
            }
          </ul>
        </section>
      }

      @if (can('/api/admin/content/pages')) {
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
      @if (can('/api/admin/media')) {
      <section class="panel" id="media">
        <h2 class="type-h2">{{ t('admin.mediaTitle', 'Media library') }}</h2>
        <p class="muted-on-dark">{{ t('admin.mediaHint', 'Browse photos and videos across this workspace. Choose a project before uploading; All projects includes assets without a project.') }}</p>
        <div class="toolbar">
          <label class="field__label" for="media-target">{{ t('admin.mediaFilter', 'Filter by project') }}</label>
          <select id="media-target" class="field__control language-select" (change)="setMediaTarget($any($event.target).value)">
            <option value="" [selected]="mediaTarget() === ''">{{ t('admin.allProjects', 'All projects') }}</option>
            @for (p of projects(); track p.id) {
              <option [value]="p.id" [selected]="p.id === mediaTarget()">{{ p.name }}</option>
            }
          </select>
          <label class="upload">
            <span>{{ t('admin.pickFile', 'Choose a file') }}</span>
            <input id="media-file" type="file" accept="image/*,video/*" multiple [disabled]="!mediaTarget()" (change)="onFile($event)" />
          </label>
        </div>
        @if (!mediaTarget()) { <p class="muted-on-dark media-upload-hint">{{ t('admin.mediaUploadProject', 'Choose a project before uploading.') }}</p> }
        @if (uploadProgress() !== null) { <p class="notice">{{ uploadProgress() }}%</p> }
        @if (uploadMessage()) { <p class="notice" role="status">{{ uploadMessage() }}</p> }
        @if (!media().length) {
          <p class="muted-on-dark">{{ loading() ? t('common.loading', 'Loading') + '…' : (mediaTarget() ? t('admin.mediaEmpty', 'No media on this project yet.') : t('admin.mediaEmptyAll', 'No media in this workspace yet.')) }}</p>
        } @else {
          <ul class="media-grid">
            @for (m of media(); track m.id) {
              <li class="media-card">
                @if (m.status === 'failed') {
                  <div class="media-card__preview-unavailable">{{ t('admin.mediaPreviewUnavailable', 'Preview unavailable') }}</div>
                } @else if (thumbUrl(m); as thumb) {
                  <img class="media-card__image" [src]="thumb | mediaUrl" [alt]="t('admin.image', 'Photo')" loading="lazy" />
                } @else if (m.kind === 'video' && m.url) {
                  <video class="media-card__image" [src]="m.url | mediaUrl" preload="metadata" muted playsinline></video>
                }
                <p class="media-card__meta">
                  <span class="media-card__status" [class.media-card__status--failed]="m.status === 'failed'">
                    {{ m.kind }} · {{ m.status === 'failed' ? t('admin.mediaFailed', 'Failed') : m.status }}
                  </span>
                  @if (m.isCover) { <nx-badge tone="reserved" [onLight]="theme.theme() === 'light'">{{ t('admin.cover', 'Cover') }}</nx-badge> }
                </p>
                @if (m.status === 'failed') {
                  <p class="media-card__error">{{ m.kind === 'video' ? t('admin.mediaVideoFailedReason', 'The video could not be converted.') : t('admin.mediaFailedReason', 'The file could not be processed.') }}</p>
                  @if (m.error) {
                    <details class="media-card__details">
                      <summary>{{ t('admin.mediaErrorDetails', 'Technical details') }}</summary>
                      <p class="media-card__error media-card__error--detail">{{ m.error }}</p>
                    </details>
                  }
                }
                <div class="media-card__actions">
                  @if (mediaTarget() && m.status === 'ready' && !m.isCover) { <nx-button size="md" variant="outline" (click)="makeCover(m)">{{ t('admin.makeCover', 'Make cover') }}</nx-button> }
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
      @if (can('/api/admin/permissions')) {
      <section class="panel" id="privileges">
        <header class="panel__head">
          <div>
            <h2 class="type-h2">{{ t('admin.privilegesTitle', 'Privilege management') }}</h2>
            <p class="muted-on-dark">{{ t('admin.permissionsHint', 'Assign and manage what each role and each person can open. The server checks every request.') }}</p>
          </div>
          <span class="panel__tag">{{ catalogue()?.componentCount ?? 0 }} {{ t('admin.privilegesCount', 'privileges') }}</span>
        </header>

        <div class="privilege-card">
          <div class="privilege-card__head">
            <span class="privilege-card__mark" aria-hidden="true"></span>
            <h3 class="privilege-card__title">{{ t('admin.assignTitle', 'Who gets what') }}</h3>
          </div>

          <div class="segmented" role="tablist" [attr.aria-label]="t('admin.privilegesTitle', 'Privilege management')">
            <button type="button" role="tab" class="segmented__item" [class.segmented__item--on]="privilegeMode() === 'role'"
              [attr.aria-selected]="privilegeMode() === 'role'" (click)="setPrivilegeMode('role')">
              {{ t('admin.modeRole', 'By role') }}
            </button>
            <button type="button" role="tab" class="segmented__item" [class.segmented__item--on]="privilegeMode() === 'person'"
              [attr.aria-selected]="privilegeMode() === 'person'" (click)="setPrivilegeMode('person')">
              {{ t('admin.modePerson', 'By person') }}
            </button>
          </div>

          @if (privilegeMode() === 'role') {
            <div class="field">
              <label class="field__label" for="privilegeRole">{{ t('admin.roleLabel', 'Role') }}</label>
              <select id="privilegeRole" class="field__control" [value]="privilegeRole()" (change)="pickPrivilegeRole($any($event.target).value)">
                <option value="" [selected]="privilegeRole() === ''">{{ t('admin.rolePlaceholder', 'Choose a role') }}</option>
                @for (role of catalogue()?.roles ?? []; track role.name) {
                  <option [value]="role.name" [selected]="privilegeRole() === role.name">{{ roleLabels.one(role.name, role.label) }} · {{ role.userCount }}</option>
                }
              </select>
              <p class="hint">{{ t('admin.templateHint', 'Everyone with this role starts with this set. A person can still be given more or less.') }}</p>
            </div>
          } @else {
            <div class="picker">
              <div class="field">
                <label class="field__label" for="privilegeRoleFilter">{{ t('admin.roleFilter', 'Filter by role') }}</label>
                <select id="privilegeRoleFilter" class="field__control" [value]="privilegeRoleFilter()" (change)="privilegeRoleFilter.set($any($event.target).value)">
                  <option value="">{{ t('admin.allRoles', 'All roles') }}</option>
                  @for (role of catalogue()?.roles ?? []; track role.name) {
                    <option [value]="role.name" [selected]="privilegeRoleFilter() === role.name">{{ roleLabels.one(role.name, role.label) }}</option>
                  }
                </select>
              </div>
              <div class="field">
                <label class="field__label" for="privilegePerson">{{ t('admin.personLabel', 'Person') }}</label>
                <select id="privilegePerson" class="field__control" [value]="privilegePerson()" (change)="pickPrivilegePerson($any($event.target).value)">
                  <option value="" [selected]="privilegePerson() === ''">{{ t('admin.personPlaceholder', 'Choose a person') }}</option>
                  @for (person of filteredPeople(); track person.id) {
                    <option [value]="person.id" [selected]="privilegePerson() === person.id" [title]="person.email">{{ person.fullName }}</option>
                  }
                </select>
                @if (privilegePersonEmail()) {
                  <p class="hint">{{ privilegePersonEmail() }}</p>
                }
              </div>
            </div>
          }

          @if (privilegeOwnerTarget()) {
            <!-- The API refuses to hide anything from the owner. Saying so here stops the toggle reading as broken. -->
            <p class="hint hint--owner" role="status">{{ t('admin.ownerCannotRestrict', 'This is the workspace owner. Nobody sits above them, so nothing can be hidden from them - the switches below will refuse and stay on.') }}</p>
          }

          @if (privilegeLoading()) {
            <div class="skeleton" aria-live="polite">
              <p class="skeleton__line">{{ t('admin.privilegeLoading', 'Reading the privileges') }}…</p>
              <span class="skeleton__bar"></span>
              <span class="skeleton__bar"></span>
              <span class="skeleton__bar skeleton__bar--short"></span>
            </div>
          } @else if (privilegeError()) {
            <div class="error-block" role="alert">
              <p class="error-block__text">{{ privilegeError() }}</p>
              <button type="button" class="ghost" (click)="loadPrivileges()">{{ t('admin.retry', 'Try again') }}</button>
            </div>
          } @else if (!privilegeReady()) {
            <p class="privileges__empty">{{ privilegeMode() === 'role' ? t('admin.emptyRole', 'Choose a role to see what it can open.') : t('admin.emptyPerson', 'Choose a person to see what they can open.') }}</p>
          } @else {
            <div class="privileges">
              <div class="privileges__bar">
                <p class="privileges__count" aria-live="polite">
                  <strong>{{ privilegeOn() }}</strong> / {{ privilegeTotal() }} {{ t('admin.on', 'on') }}
                  @if (privilegeMode() === 'person') {
                    <span class="privileges__note">· {{ privilegeOverrides() }} {{ t('admin.setForPerson', 'set for this person, the rest come from') }} {{ privilegeRoleName() ?? t('admin.defaultTag', 'Default') }}</span>
                  }
                </p>
                <div class="privileges__tools">
                  @if (privilegeMode() === 'person' && privilegeOverrides() > 0) {
                    <button type="button" class="link" (click)="askResetAll()">{{ t('admin.resetAll', 'Reset all overrides') }}</button>
                  }
                  <button type="button" class="ghost" (click)="expandAll()">{{ t('admin.expandAll', 'Expand all') }}</button>
                  <button type="button" class="ghost" (click)="collapseAll()">{{ t('admin.collapseAll', 'Collapse all') }}</button>
                </div>
              </div>

              @if (privilegeNotice()) {
                <p class="error" role="status">{{ privilegeNotice() }}</p>
              }

              <ul class="modules">
                @for (module of privilegeModules(); track module.key) {
                  <li class="module">
                    <div class="module__head">
                      <button type="button" class="module__toggle" [attr.aria-expanded]="isModuleOpen(module.key)"
                        [attr.aria-controls]="'module-' + module.key" (click)="toggleModule(module.key)">
                        <span class="module__chevron" aria-hidden="true"></span>
                        <span class="module__name">{{ module.label }}</span>
                        <span class="module__count">{{ module.on }}/{{ module.total }}</span>
                      </button>
                      <span class="module__all">
                        <span class="module__all-label">{{ t('admin.allSwitch', 'All') }}</span>
                        <button type="button" role="switch" class="switch" [class.switch--on]="module.allOn" [class.switch--mixed]="module.mixed"
                          [attr.aria-checked]="module.mixed ? 'mixed' : module.allOn" [attr.aria-label]="module.label + ' ' + t('admin.allSwitch', 'All')"
                          [disabled]="busyKey() !== null" (click)="setModule(module)">
                          <span class="switch__knob" aria-hidden="true"></span>
                        </button>
                      </span>
                    </div>
                    @if (isModuleOpen(module.key)) {
                      <ul class="rows" [id]="'module-' + module.key">
                        @for (row of module.rows; track row.key) {
                          <li class="row">
                            <button type="button" role="switch" class="switch" [class.switch--on]="row.visible"
                              [attr.aria-checked]="row.visible" [attr.aria-label]="row.label"
                              [disabled]="busyKey() !== null" (click)="togglePrivilege(row)">
                              <span class="switch__knob" aria-hidden="true"></span>
                            </button>
                            <div class="row__text">
                              <span class="row__name">
                                {{ row.label }}
                                @if (privilegeMode() === 'person') {
                                  @if (row.source === 'user') {
                                    <em class="row__tag row__tag--own">{{ t('admin.ownTag', 'Own') }}</em>
                                  } @else if (row.source === 'role') {
                                    <em class="row__tag">{{ t('admin.fromRole', 'From') }} {{ row.inheritedFrom ?? privilegeRoleName() }}</em>
                                  } @else {
                                    <em class="row__tag">{{ t('admin.defaultTag', 'Default') }}</em>
                                  }
                                }
                              </span>
                              <span class="row__desc">{{ row.description }}</span>
                            </div>
                            @if (privilegeMode() === 'person' && row.source === 'user') {
                              <button type="button" class="row__reset" [disabled]="busyKey() !== null" (click)="askResetRow(row)">
                                {{ t('admin.resetRow', 'Reset') }}
                              </button>
                            }
                          </li>
                        }
                      </ul>
                    }
                  </li>
                }
              </ul>
            </div>
          }
        </div>
      </section>

      @if (pendingReset(); as pending) {
        <div class="dialog" role="dialog" aria-modal="true" aria-labelledby="reset-title">
          <button type="button" class="dialog__backdrop" [attr.aria-label]="t('admin.resetCancel', 'Keep it')" (click)="cancelReset()"></button>
          <div class="dialog__panel">
            <h3 class="dialog__title" id="reset-title">{{ resetTitle(pending) }}</h3>
            <p class="dialog__body">{{ resetBody(pending) }}</p>
            <div class="dialog__actions">
              <button type="button" class="ghost" #resetCancel (click)="cancelReset()">{{ t('admin.resetCancel', 'Keep it') }}</button>
              <button type="button" class="primary" [disabled]="busyKey() !== null" (click)="runReset()">{{ t('admin.resetConfirm', 'Reset') }}</button>
            </div>
          </div>
        </div>
      }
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

  /** The label the API sent for a role, printed instead of the internal identifier. */
  readonly roleLabels = inject(RoleLabels);


  /**
   * Whether this person may reach a route, answered by the API. Each block on this page asks about the route it reads,
   * so a section is shown to whoever the server will answer for - not to a role name spelled out here, which is how
   * People, Projects, Media, Privileges and the rest came to render for a Sales user the API refuses.
   */
  can(path: string): boolean { return this.permissions.can('GET', path); }
  readonly overview = signal<AdminOverview | null>(null);
  /**
   * Whether the lists have been answered yet. This component had no such signal, so every list in it rendered its
   * empty state from first paint and corrected itself when the data landed - "No enquiries yet" over nine enquiries
   * that were already on their way. The empty state may only appear after a response has said the list is empty.
   */
  readonly loading = signal(true);
  readonly routing = signal<RoutingRow[]>([]);
  readonly users = signal<AdminUser[]>([]);

  /**
   * Switching a person off is a membership question, not a deletion: the account stays, their name stays on every
   * record they touched, and the API already refuses the two ways this goes wrong quietly - the workspace owner, and
   * somebody still holding open enquiries. This screen asks before it does it, says what it means, and offers the
   * hand-over the API asks for instead of leaving the admin to find it.
   */
  readonly switching = signal<string | null>(null);
  readonly pendingSwitch = signal<AdminUser | null>(null);
  readonly switchHoldsWork = signal<AdminUser | null>(null);
  readonly switchNotice = signal<string | null>(null);
  readonly switchFailed = signal(false);

  /** The one account with nobody above it. The API refuses it, so the screen does not offer it. */
  isWorkspaceOwner(user: AdminUser): boolean {
    return (user.roles ?? []).some(role => role === 'Admin');
  }

  askSwitch(user: AdminUser): void {
    this.switchNotice.set(null);
    this.switchHoldsWork.set(null);
    this.pendingSwitch.set(user);
  }

  cancelSwitch(): void { this.pendingSwitch.set(null); }

  async confirmSwitch(): Promise<void> {
    const person = this.pendingSwitch();
    if (!person) return;
    this.pendingSwitch.set(null);
    await this.setPersonActive(person, !person.isActive);
  }

  private async setPersonActive(person: AdminUser, active: boolean): Promise<void> {
    this.switching.set(person.id);
    this.switchFailed.set(false);
    this.switchHoldsWork.set(null);
    try {
      await firstValueFrom(this.api.patch(`/api/admin/users/${person.id}/active`, { isActive: active }));
      this.users.set(this.users().map(row => row.id === person.id ? { ...row, isActive: active } : row));
      this.switchNotice.set(active
        ? `${person.fullName} ${this.t('admin.switchedOn', 'can sign in again.')}`
        : `${person.fullName} ${this.t('admin.switchedOff', 'can no longer sign in. Their name stays on everything they worked.')}`);
    } catch (error) {
      const body = (error as { error?: { detail?: string; openLeads?: number } })?.error;
      // The API answers 409 with the count when the person still holds work. That is not a failure to report as one:
      // it is the next step, and the screen offers it.
      if ((error as { status?: number })?.status === 409 && body?.openLeads) {
        this.switchHoldsWork.set(person);
        return;
      }
      this.switchFailed.set(true);
      this.switchNotice.set(body?.detail || describeApiError(error, (key, fallback) => this.t(key, fallback)));
    } finally {
      this.switching.set(null);
    }
  }

  /** Hand every open enquiry over by the routing rule, then switch the person off - the two halves of one action. */
  async handoverAndSwitchOff(): Promise<void> {
    const person = this.switchHoldsWork();
    if (!person) return;
    this.switching.set(person.id);
    try {
      await firstValueFrom(this.api.post(`/api/admin/users/${person.id}/handover`, {}));
      this.switchHoldsWork.set(null);
      await this.setPersonActive(person, false);
    } catch (error) {
      this.switchFailed.set(true);
      this.switchNotice.set(describeApiError(error, (key, fallback) => this.t(key, fallback)));
    } finally {
      this.switching.set(null);
    }
  }

  // ---------------------------------------------------------------- adding a person
  /**
   * The roles a new person can be given, in the order the product means them. Admin is not one of them: a workspace
   * has one Admin, its owner, and the API refuses a second one rather than creating somebody the owner cannot switch
   * off. The list is the API's own role set, and a role the server has never heard of is refused with a field message.
   */
  readonly assignableRoles = ['Manager', 'Sales', 'Editor', 'Customer'];
  readonly newName = signal('');
  readonly newEmail = signal('');
  readonly newJob = signal('');
  readonly newRole = signal('Sales');
  readonly newPassword = signal('');
  readonly addingPerson = signal(false);

  /**
   * The photo chosen on the form. It is held here rather than sent with the create call, because the picture is
   * stored against a person and that person has no id until the create has answered. Optional at every step: no
   * photo means the initials avatar exactly as before, and a photo that fails to save cannot undo the account.
   */
  readonly newPhoto = signal<File | null>(null);
  readonly newPhotoPreview = signal<string | null>(null);

  chooseNewPhoto(file: File | null): void {
    const previous = this.newPhotoPreview();
    if (previous) URL.revokeObjectURL(previous);
    this.newPhoto.set(file ?? null);
    this.newPhotoPreview.set(file ? URL.createObjectURL(file) : null);
  }
  readonly personMessage = signal('');
  readonly personFailed = signal(false);
  /** The server's own refusals, on the box it named, so a seat limit or a taken email reads where the person is typing. */
  readonly personFieldErrors = signal<Record<string, string>>({});
  /** Bumped after a save so the fields are built fresh, without the error state of the form that was just sent. */
  readonly personFormRound = signal(0);

  personError(field: string): string | null { return this.personFieldErrors()[field] ?? null; }

  async addPerson(event?: Event): Promise<void> {
    event?.preventDefault();
    if (this.addingPerson()) return;
    this.addingPerson.set(true);
    this.personFieldErrors.set({});
    this.personMessage.set('');
    try {
      const created = await firstValueFrom(this.api.post<{ id: string }>('/api/admin/users', {
        email: this.newEmail().trim(),
        fullName: this.newName().trim() || this.newEmail().trim(),
        password: this.newPassword(),
        role: this.newRole(),
        jobTitle: this.newJob().trim() || null
      }));
      // The account exists before the picture is tried, through the same uploader the person's own row uses.
      const photo = this.newPhoto();
      let photoSaved = false;
      if (photo && created?.id) {
        const form = new FormData();
        form.append('file', photo);
        try {
          await firstValueFrom(this.api.upload(`/api/admin/users/${created.id}/avatar`, form));
          photoSaved = true;
        } catch {
          photoSaved = false;
        }
      }
      this.personMessage.set(photo
        ? (photoSaved
            ? this.t('admin.personAddedWithPhoto', 'The person was added with their photo.')
            : this.t('admin.personAddedPhotoFailed', 'The person was added, but the photo was not saved. Add it from their row.'))
        : this.t('admin.personAdded', 'The person was added. They sign in with the password you set.'));
      this.personFailed.set(false);
      this.chooseNewPhoto(null);
      this.newName.set(''); this.newEmail.set(''); this.newJob.set(''); this.newPassword.set('');
      this.personFormRound.update(n => n + 1);
      const page = await firstValueFrom(this.api.get<PagedResult<AdminUser>>('/api/admin/users', { pageSize: 200 }));
      this.users.set(page?.items ?? []);
    } catch (error) {
      const body = (error as {
        error?: {
          errors?: Record<string, string[]>;
          errorCodes?: Record<string, { code?: string } | undefined>;
          detail?: string;
          title?: string;
        };
      }).error;
      const fields: Record<string, string> = {};
      for (const [key, value] of Object.entries(body?.errors ?? {})) {
        // The API sends a code beside the sentence so a screen never has to read English to know what happened.
        // A code this console has wording for is shown in the console's language; anything else keeps the server's
        // sentence rather than inventing one.
        const code = body?.errorCodes?.[key]?.code;
        // Two endpoints still send this one without a code, so its sentence is recognised by its own wording until
        // the API carries the code. Anything unrecognised keeps the server's sentence rather than a guess.
        const fromCode = code ? this.t(`error.code.${code}`, '') : '';
        const fromMessage = SERVER_MESSAGE_CODES[value?.[0] ?? ''];
        // A code this console has no wording for is not an answer: the sentence it stands for may still be known.
        const translated = fromCode || (fromMessage ? this.t(`error.code.${fromMessage}`, '') : '');
        fields[key] = translated || value?.[0] || '';
      }
      this.personFieldErrors.set(fields);
      const named = Object.keys(fields).length > 0;
      this.personFailed.set(true);
      // A seat limit or a workspace rule is not a field, so it is said in words above the button rather than lost.
      this.personMessage.set(named ? '' : (body?.detail ?? describeApiError(error, (key, fallback) => this.t(key, fallback))));
    } finally {
      this.addingPerson.set(false);
    }
  }
  readonly leads = signal<Lead[]>([]);

  /**
   * The VIP mark on a person, set from the row he is on. It is the admin's own judgement and it is what the VIP
   * campaign goes to, so it is saved the moment it is pressed and the row only changes once the server has taken it.
   */
  readonly assigning = signal<string | null>(null);
  readonly assignNotice = signal<string | null>(null);
  readonly assignError = signal<string | null>(null);

  /** The statuses an enquiry can be in, in the order the product means them. The API stores these five. */
  readonly leadStatuses = ['new', 'contacted', 'qualified', 'closed', 'spam'];
  readonly statusSaving = signal<string | null>(null);
  /** A status change that takes work out of the open counts, waiting for a yes. */
  readonly pendingStatus = signal<{ lead: Lead; status: string } | null>(null);

  /**
   * The people this person may hand an enquiry to, asked of the API directly.
   *
   * It used to read the routing board, which only lists people in the Sales and Manager roles. A workspace whose only
   * account was its admin therefore got a dropdown with nothing in it but the name already on the row: the control
   * looked broken because there was nobody behind it. This list is the answer the assign endpoint itself accepts -
   * every person in reach who can hold an enquiry - so the picker can neither offer somebody the server refuses nor
   * hide somebody it would take.
   */
  readonly assignable = signal<AssignablePerson[]>([]);

  /**
   * Whether the assignable list has been answered. The sentence "there is nobody to hand this to" is a claim about the
   * workspace, so it waits for the answer: it used to render from the empty default on the first paint, over a
   * dropdown that already held the row's own owner, and it stayed up whenever the read failed.
   */
  readonly assignableAnswered = signal(false);

  /** The API decides who may hand work out; ask it rather than keeping a copy of the rule here. */
  readonly canAssign = computed(() => this.permissions.routes().some(route =>
    route.method.toUpperCase() === 'PUT' && route.allowed && /^\/api\/admin\/leads\/\{[^}]+\}\/owner$/.test(route.path)));

  onTeam(ownerId: string): boolean { return this.assignable().some(person => person.id === ownerId); }

  async loadAssignable(): Promise<void> {
    try {
      const result = await firstValueFrom(this.api.get<{ people: AssignablePerson[] }>('/api/admin/leads/assignable'));
      this.assignable.set(result?.people ?? []);
      this.assignableAnswered.set(true);
    } catch {
      // A refused or failed read leaves the list empty and the sentence unshown: no answer is not "nobody exists".
      this.assignable.set([]);
    }
  }

  async assignLead(lead: Lead, ownerId: string): Promise<void> {
    if (ownerId === (lead.ownerId ?? '')) return;
    const person = this.assignable().find(row => row.id === ownerId);
    this.assigning.set(lead.id);
    this.assignError.set(null);
    this.assignNotice.set(null);
    try {
      // The owner the screen was showing goes with the request. If somebody else moved this enquiry while it was on
      // screen, the API refuses by name instead of letting the second move silently overwrite the first.
      const saved = await firstValueFrom(this.api.put<{ ownerId: string | null; ownerName: string | null; movedBy: string }>(
        `/api/admin/leads/${lead.id}/owner`, { ownerId: ownerId || null, sawOwnerId: lead.ownerId ?? '' }));
      this.leads.set(this.leads().map(row => row.id === lead.id
        ? { ...row, ownerId: saved?.ownerId ?? null, ownerName: saved?.ownerName ?? null, lastMovedByName: saved?.movedBy ?? null }
        : row));
      this.assignNotice.set(ownerId
        ? `${this.t('admin.assigned', 'Handed to')} ${saved?.ownerName ?? person?.name ?? ''}`.trim()
        : this.t('admin.assignedNobody', 'Back in the unassigned pool.'));
      await Promise.all([this.loadRouting(), this.loadAssignable()]);
    } catch (error) {
      const body = (error as { error?: { detail?: string; errorCode?: string } })?.error;
      const detail = body?.detail;
      this.assignError.set(
        body?.errorCode === 'lead.moved_on'
          ? this.t('admin.assignMovedOn', 'Somebody else moved this enquiry while you were looking at it. Reload the board to see who has it now.')
          : detail || this.t('admin.assignFailed', 'That enquiry could not be handed to that person.'));
      // The board on screen is now older than the server, so re-read it rather than leave a row that disagrees.
      if (body?.errorCode === 'lead.moved_on') await this.refresh();
    } finally {
      this.assigning.set(null);
    }
  }

  /**
   * A status chosen on the row. Contacted and Qualified are ordinary work and are saved at once; Closed and Spam take
   * the enquiry out of every open count on this screen and out of the work that holds a person's account open when
   * they are switched off, so those two ask first. The control is put back to the status the row still has while the
   * question is open, so the screen never shows a change that has not happened.
   */
  askStatus(lead: Lead, select: HTMLSelectElement): void {
    const next = select.value;
    if (next === lead.status) return;
    if (next === 'closed' || next === 'spam') {
      select.value = lead.status;
      this.pendingStatus.set({ lead, status: next });
      return;
    }
    void this.saveStatus(lead, next);
  }

  confirmStatus(): void {
    const pending = this.pendingStatus();
    if (!pending) return;
    this.pendingStatus.set(null);
    void this.saveStatus(pending.lead, pending.status);
  }

  cancelStatus(): void { this.pendingStatus.set(null); }

  private async saveStatus(lead: Lead, status: string): Promise<void> {
    this.statusSaving.set(lead.id);
    this.assignError.set(null);
    this.assignNotice.set(null);
    try {
      await firstValueFrom(this.api.patch(`/api/admin/leads/${lead.id}/status`, { status }));
      this.leads.set(this.leads().map(row => row.id === lead.id ? { ...row, status } : row));
      this.assignNotice.set(`${lead.name} · ${this.statusLabel(status)}`);
      // Closing or reopening moves an enquiry in or out of every open count on this screen: the routing board, the
      // figures on the cards, the closed share in the reports, and the campaign audience. They are re-read from the
      // API rather than adjusted here, because a copy of the server's counting rule is right until the rule changes.
      await Promise.all([this.loadRouting(), this.loadOverview(), this.loadReports(), this.loadAudiences()]);
    } catch (error) {
      this.assignError.set(describeApiError(error, (key, fallback) => this.t(key, fallback)));
      // The row still shows the old status, so the control has to agree with it again.
      this.leads.set(this.leads().map(row => row.id === lead.id ? { ...row } : row));
    } finally {
      this.statusSaving.set(null);
    }
  }

  async toggleLeadVip(lead: Lead): Promise<void> {
    try {
      await firstValueFrom(this.api.patch(`/api/admin/leads/${lead.id}/vip`, { isVip: !lead.isVip }));
      this.leads.set(this.leads().map(row => row.id === lead.id ? { ...row, isVip: !lead.isVip } : row));
    } catch (error) {
      this.privilegeError.set(describeApiError(error, (key, fallback) => this.t(key, fallback)));
    }
  }
  readonly campaigns = signal<Campaign[]>([]);
  readonly audiences = signal<{ users: number; leads: number; everyone: number } | null>(null);
  readonly sending = signal(false);
  readonly plan = signal<Entitlement | null>(null);
  readonly reports = signal<Reports | null>(null);
  /** True when the numbers on screen are the reader's own, from /api/admin/reports/mine. */
  readonly reportsMine = signal(false);
  readonly privilegeMode = signal<'role' | 'person'>('role');
  readonly privilegeRole = signal('');
  readonly privilegePerson = signal('');
  readonly privilegeRoleFilter = signal('');
  readonly catalogue = signal<PrivilegeCatalogue | null>(null);
  readonly roleSet = signal<RolePrivilegePayload | null>(null);
  readonly userSet = signal<UserPrivilegePayload | null>(null);
  readonly privilegeLoading = signal(false);
  readonly privilegeError = signal<string | null>(null);
  readonly privilegeNotice = signal<string | null>(null);
  readonly openModules = signal<Set<string>>(new Set());
  readonly busyKey = signal<string | null>(null);
  readonly pendingReset = signal<PendingReset | null>(null);
  private readonly resetCancelButton = viewChild<ElementRef<HTMLButtonElement>>('resetCancel');
  readonly people = signal<AdminUser[]>([]);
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

  /**
   * Photographs chosen while the project does not exist yet. Held here and sent one at a time once the create has
   * answered with an id, because a photograph is stored against a project. Nothing about saving depends on them.
   */
  readonly projectPhotos = signal<{ file: File; name: string; state: 'waiting' | 'uploading' | 'done' | 'failed'; percent: number; error: string | null }[]>([]);

  addProjectPhoto(file: File | null): void {
    if (!file) return;
    this.projectPhotos.update(current => [...current, { file, name: file.name, state: 'waiting', percent: 0, error: null }]);
  }

  projectPhotoLine(photo: { name: string; state: string; percent: number; error: string | null }): string {
    if (photo.state === 'failed') return `${photo.name}: ${photo.error ?? this.t('admin.photoFailed', 'That photograph was not uploaded.')}`;
    if (photo.state === 'done') return `${photo.name}: ${this.t('propEdit.photoDone', 'Uploaded')}`;
    if (photo.state === 'uploading') return `${photo.name}: ${this.t('propEdit.uploading', 'Uploading')}… ${photo.percent}%`;
    return `${photo.name}: ${this.t('propEdit.photoWaiting', 'Waiting')}`;
  }

  /**
   * Sends the chosen photographs to a project that now exists. It never throws: a failed picture is recorded against
   * its own name and the rest carry on, because the project is already saved and losing one picture must not lose it.
   */
  private async uploadProjectPhotos(projectId: string): Promise<string[]> {
    const pending = this.projectPhotos();
    if (!pending.length) return [];
    const failed: string[] = [];
    for (const photo of pending) {
      this.projectPhotos.update(current => current.map(item => item === photo ? { ...item, state: 'uploading', percent: 0 } : item));
      try {
        await this.uploader.upload(photo.file, {
          projectId,
          onProgress: percent => this.projectPhotos.update(current => current.map(item => item === photo ? { ...item, percent } : item))
        });
        this.projectPhotos.update(current => current.map(item => item === photo ? { ...item, state: 'done', percent: 100 } : item));
      } catch (error) {
        const message = describeApiError(error, (key, fallback) => this.t(key, fallback));
        failed.push(`${photo.name}: ${message}`);
        this.projectPhotos.update(current => current.map(item => item === photo ? { ...item, state: 'failed', error: message } : item));
      }
    }
    return failed;
  }
  readonly developers = signal<DeveloperAdmin[]>([]);
  readonly filterDeveloper = signal('');
  readonly visibleProjects = computed(() => {
    const id = this.filterDeveloper();
    return id ? this.projects().filter(p => p.developerId === id) : this.projects();
  });
  /** What the panel offers to translate, each with the project's own text as the reference. */
  readonly projectTranslationFields = computed<TranslationField[]>(() => [
    { name: 'name', label: this.t('admin.name', 'Name'), stored: this.projectForm.value.name ?? '' },
    { name: 'description', label: this.t('admin.description', 'Description'), stored: this.projectForm.value.description ?? '' }
  ]);

  readonly projectForm = this.fb.group({
    name: [''], slug: [''], city: [''], district: [''], developer: [''], developerId: [''], description: [''],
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
    await Promise.all([this.loadPlan(), this.loadCatalogue(), this.loadReports(), this.loadRouting(), this.loadAssignable()]);
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  /** An enquiry's state in the reader's language, with the value the API sent as the last resort. */
  statusLabel(status: string): string { return this.t(`lead.status.${status}`, status); }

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

  /**
   * The figures on the cards. A failed read leaves the ones already on screen: they are the last thing the server
   * said, and a stale number is better than a screen that empties itself after a save that worked.
   */
  async loadOverview(): Promise<void> {
    if (!this.can('/api/admin/overview')) return;
    try { this.overview.set(await this.api.get<AdminOverview>('/api/admin/overview').toPromise() ?? null); } catch { /* keep the figures already on screen */ }
  }

  /** How many people and enquiries a campaign would reach. Same rule as the cards: never emptied by a failed read. */
  async loadAudiences(): Promise<void> {
    if (!this.can('/api/admin/audiences')) return;
    try { this.audiences.set(await this.api.get<{ users: number; leads: number; everyone: number }>('/api/admin/audiences').toPromise() ?? null); } catch { /* keep the figures already on screen */ }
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
    // Two routes, one screen: the team's numbers for whoever may read them, and /mine - the same shape scoped to the
    // person asking - for everyone else. The API answers which, so no role is named here.
    const team = this.can('/api/admin/reports');
    const path = team ? '/api/admin/reports' : this.can('/api/admin/reports/mine') ? '/api/admin/reports/mine' : null;
    this.reportsMine.set(!team);
    if (!path) { this.reports.set(null); return; }
    try { this.reports.set(await this.api.get<Reports>(path).toPromise() ?? null); } catch { this.reports.set(null); }
  }

  // ---- Privileges: the role is the template, a person carries overrides on top of it ----

  readonly filteredPeople = computed(() => {
    const role = this.privilegeRoleFilter();
    if (!role) return this.people();
    return this.people().filter(person => (person.roles ?? []).includes(role));
  });

  readonly privilegePersonEmail = computed(() =>
    this.people().find(person => person.id === this.privilegePerson())?.email ?? '');

  readonly privilegeModules = computed<PrivilegeModuleView[]>(() => {
    const catalogue = this.catalogue();
    if (!catalogue) return [];
    const values = new Map<string, PrivilegeRow>();
    if (this.privilegeMode() === 'role') {
      for (const component of this.roleSet()?.components ?? []) {
        values.set(component.key, { key: component.key, label: component.label, description: component.description,
          visible: component.visible, source: component.source === 'role' ? 'role' : 'default', inheritedFrom: null });
      }
    } else {
      for (const component of this.userSet()?.components ?? []) {
        values.set(component.key, { key: component.key, label: component.label, description: component.description,
          visible: component.visible, source: component.source, inheritedFrom: component.inheritedFrom });
      }
    }
    return catalogue.modules.map(module => {
      const rows = module.components.map(component => values.get(component.key) ?? {
        key: component.key, label: component.label, description: component.description,
        visible: true, source: 'default' as const, inheritedFrom: null
      });
      const on = rows.filter(row => row.visible).length;
      return { key: module.key, label: module.label, rows, on, total: rows.length, allOn: on === rows.length, mixed: on > 0 && on < rows.length };
    });
  });

  readonly privilegeOn = computed(() => this.privilegeModules().reduce((sum, module) => sum + module.on, 0));
  readonly privilegeTotal = computed(() => this.privilegeModules().reduce((sum, module) => sum + module.total, 0));
  readonly privilegeOverrides = computed(() => this.privilegeMode() === 'person'
    ? this.userSet()?.counts.overrides ?? 0
    : this.roleSet()?.set ?? 0);
  readonly privilegeRoleName = computed(() => this.privilegeMode() === 'role'
    ? this.roleSet()?.role ?? null
    : this.userSet()?.role ?? null);
  /** The owner cannot be restricted by design, and the screen has to say so rather than let a toggle look broken. */
  readonly privilegeOwnerTarget = computed(() => {
    if (this.privilegeMode() === 'role') return this.privilegeRole() === 'Admin';
    const person = this.people().find(p => p.id === this.privilegePerson());
    return !!person && (person.roles ?? []).includes('Admin');
  });

  readonly privilegeReady = computed(() => this.privilegeMode() === 'role' ? this.privilegeRole() !== '' : this.privilegePerson() !== '');

  async setPrivilegeMode(mode: 'role' | 'person'): Promise<void> {
    if (this.privilegeMode() === mode) return;
    this.privilegeMode.set(mode);
    this.privilegeNotice.set(null);
    this.privilegeError.set(null);
    this.roleSet.set(null);
    this.userSet.set(null);
    if (mode === 'person' && this.people().length === 0) await this.loadPeople();
    if (this.privilegeReady()) await this.loadPrivileges();
  }

  async loadPeople(): Promise<void> {
    try {
      const page = await firstValueFrom(this.api.get<PagedResult<AdminUser>>('/api/admin/users', { pageSize: 200 }));
      this.people.set(page.items ?? []);
    } catch {
      this.people.set([]);
    }
  }

  async loadCatalogue(): Promise<void> {
    if (this.catalogue()) return;
    if (!this.can('/api/admin/permissions')) { return; }
    try {
      this.catalogue.set(await firstValueFrom(this.api.get<PrivilegeCatalogue>('/api/admin/permissions/catalogue')));
    } catch (error) {
      this.privilegeError.set(describeApiError(error, (key, fallback) => this.t(key, fallback)));
    }
  }

  /** The subject is in the path, so a request can never carry a role and a person at once. */
  private hasPrivilegeSubject(): boolean {
    return this.privilegeMode() === 'role' ? this.privilegeRole() !== '' : this.privilegePerson() !== '';
  }

  async pickPrivilegeRole(role: string): Promise<void> {
    this.privilegeRole.set(role);
    await this.loadPrivileges();
  }

  async pickPrivilegePerson(id: string): Promise<void> {
    this.privilegePerson.set(id);
    await this.loadPrivileges();
  }

  /** Always read the set back from the server: the answer the API enforces is the only one worth showing. */
  async loadPrivileges(): Promise<void> {
    await this.loadCatalogue();
    if (!this.hasPrivilegeSubject()) {
      this.roleSet.set(null);
      this.userSet.set(null);
      this.privilegeError.set(null);
      return;
    }
    this.privilegeLoading.set(true);
    this.privilegeError.set(null);
    try {
      if (this.privilegeMode() === 'role') {
        this.roleSet.set(await firstValueFrom(
          this.api.get<RolePrivilegePayload>(`/api/admin/permissions/role/${encodeURIComponent(this.privilegeRole())}`)));
      } else {
        this.userSet.set(await firstValueFrom(
          this.api.get<UserPrivilegePayload>(`/api/admin/permissions/user/${this.privilegePerson()}`)));
      }
      if (this.openModules().size === 0) {
        const first = this.catalogue()?.modules[0]?.key;
        if (first) this.openModules.set(new Set([first]));
      }
    } catch (error) {
      this.roleSet.set(null);
      this.userSet.set(null);
      this.privilegeError.set(describeApiError(error, (key, fallback) => this.t(key, fallback)));
    } finally {
      this.privilegeLoading.set(false);
    }
  }

  isModuleOpen(key: string): boolean { return this.openModules().has(key); }

  toggleModule(key: string): void {
    const next = new Set(this.openModules());
    if (next.has(key)) next.delete(key); else next.add(key);
    this.openModules.set(next);
  }

  expandAll(): void { this.openModules.set(new Set(this.privilegeModules().map(module => module.key))); }

  collapseAll(): void { this.openModules.set(new Set()); }

  /** One row, written where the server expects the subject: never a role and a person in the same request. */
  private writeRow(key: string, isVisible: boolean): Promise<unknown> {
    return this.privilegeMode() === 'role'
      ? firstValueFrom(this.api.put(`/api/admin/permissions/role/${encodeURIComponent(this.privilegeRole())}/${encodeURIComponent(key)}`, { isVisible }))
      : firstValueFrom(this.api.put(`/api/admin/permissions/user/${this.privilegePerson()}/${encodeURIComponent(key)}`, { isVisible }));
  }

  private writeModule(moduleKey: string, isVisible: boolean): Promise<unknown> {
    return this.privilegeMode() === 'role'
      ? firstValueFrom(this.api.put(`/api/admin/permissions/role/${encodeURIComponent(this.privilegeRole())}/module/${moduleKey}`, { isVisible }))
      : firstValueFrom(this.api.put(`/api/admin/permissions/user/${this.privilegePerson()}/module/${moduleKey}`, { isVisible }));
  }

  private clearRow(key: string): Promise<unknown> {
    return firstValueFrom(this.api.delete(`/api/admin/permissions/user/${this.privilegePerson()}/${encodeURIComponent(key)}`));
  }

  private clearModule(moduleKey: string): Promise<unknown> {
    return firstValueFrom(this.api.delete(`/api/admin/permissions/user/${this.privilegePerson()}/overrides/${moduleKey}`));
  }

  private clearEverything(): Promise<unknown> {
    return firstValueFrom(this.api.delete(`/api/admin/permissions/user/${this.privilegePerson()}/overrides`));
  }

  async togglePrivilege(row: PrivilegeRow): Promise<void> {
    if (!this.hasPrivilegeSubject() || this.busyKey()) return;
    this.busyKey.set(row.key);
    this.privilegeNotice.set(null);
    try {
      await this.writeRow(row.key, !row.visible);
      await this.loadPrivileges();
      await this.permissions.load(true);
    } catch (error) {
      this.privilegeNotice.set(describeApiError(error, (key, fallback) => this.t(key, fallback)));
    } finally {
      this.busyKey.set(null);
    }
  }

  async setModule(module: PrivilegeModuleView): Promise<void> {
    if (!this.hasPrivilegeSubject() || this.busyKey()) return;
    this.busyKey.set(`module:${module.key}`);
    this.privilegeNotice.set(null);
    try {
      await this.writeModule(module.key, !module.allOn);
      await this.loadPrivileges();
      await this.permissions.load(true);
    } catch (error) {
      this.privilegeNotice.set(describeApiError(error, (key, fallback) => this.t(key, fallback)));
    } finally {
      this.busyKey.set(null);
    }
  }

  askResetRow(row: PrivilegeRow): void {
    this.pendingReset.set({ kind: 'row', key: row.key, label: row.label });
    this.focusResetCancel();
  }

  /** The safe choice takes the focus, so a stray Enter keeps the privilege instead of resetting it. */
  private focusResetCancel(): void {
    setTimeout(() => this.resetCancelButton()?.nativeElement.focus(), 0);
  }

  askResetModule(module: PrivilegeModuleView): void {
    this.pendingReset.set({ kind: 'module', moduleKey: module.key, label: module.label });
    this.focusResetCancel();
  }

  askResetAll(): void {
    this.pendingReset.set({ kind: 'all' });
    this.focusResetCancel();
  }

  cancelReset(): void { this.pendingReset.set(null); }

  resetTitle(pending: PendingReset): string {
    if (pending.kind === 'all') return this.t('admin.resetTitleAll', 'Reset every override for this person?');
    if (pending.kind === 'module') return `${this.t('admin.resetTitleModule', 'Reset this module?')} ${pending.label ?? ''}`.trim();
    return `${this.t('admin.resetTitleRow', 'Reset this privilege?')} ${pending.label ?? ''}`.trim();
  }

  resetBody(pending: PendingReset): string {
    if (pending.kind === 'all') return this.t('admin.resetBodyAll', 'The person goes back to exactly what their role gives. Nothing else changes.');
    return this.t('admin.resetBodyRow', 'It goes back to what the role gives. Nothing else changes.');
  }

  async runReset(): Promise<void> {
    const pending = this.pendingReset();
    if (!pending || !this.privilegePerson() || this.privilegeMode() !== 'person') return;
    this.busyKey.set('reset');
    this.privilegeNotice.set(null);
    try {
      if (pending.kind === 'row') await this.clearRow(pending.key ?? '');
      else if (pending.kind === 'module') await this.clearModule(pending.moduleKey ?? '');
      else await this.clearEverything();
      this.pendingReset.set(null);
      await this.loadPrivileges();
      await this.permissions.load(true);
    } catch (error) {
      this.privilegeNotice.set(this.t('admin.resetFailed', 'The reset did not go through.'));
    } finally {
      this.busyKey.set(null);
    }
  }

  /** The picture the uploader hands back once it has been cropped and turned, stored against that person. */
  async uploadAvatar(userId: string, file: File): Promise<void> {
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    try {
      await this.api.upload(`/api/admin/users/${userId}/avatar`, form).toPromise();
      await this.refresh();
    } catch {
      this.uploadMessage.set(this.t('admin.avatarFailed', 'The photo was not saved. Use a JPG, PNG or WebP image.'));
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
      const page = await this.api.get<SitePage>(`/api/admin/content/pages/${slug}`, { lang: this.sectionLanguage() }).toPromise();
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

  /**
   * The dropdown names the language every save writes. The boxes have to follow it, or an owner typing Arabic is
   * reading the default language over his own words: the read answers in the language asked for, and asking again is
   * what puts that language on the screen.
   */
  setSectionLanguage(code: string): void {
    if (code === this.sectionLanguage()) return;
    this.sectionLanguage.set(code);
    void this.setContentPage(this.contentPage());
  }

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
    try {
      const result = await this.api.get<PagedResult<Media>>('/api/admin/media', projectId
        ? { projectId, pageSize: 40 }
        : { pageSize: 40 }).toPromise();
      this.media.set(result?.items ?? []);
    } catch { this.media.set([]); }
  }

  async logout(): Promise<void> {
    this.auth.logout();
    await this.router.navigateByUrl('/admin/login');
  }

  /** Each panel loads on its own: a salesperson is refused the admin panels, and that must not blank the page. */
  private async refresh(): Promise<void> {
    try {
    await this.loadContentPages();
    // Only ask for what the API will answer for: a refused call is a 403 in the console and nothing on the screen.
    const maybe = <T>(path: string, call: () => Promise<T | null | undefined>) =>
      this.can(path) ? call() : Promise.resolve(null);
    const [overview, users, leads, campaigns, audiences] = await Promise.allSettled([
      maybe<AdminOverview>('/api/admin/overview', () => this.api.get<AdminOverview>('/api/admin/overview').toPromise()),
      maybe<PagedResult<AdminUser>>('/api/admin/users', () => this.api.get<PagedResult<AdminUser>>('/api/admin/users', { pageSize: 20 }).toPromise()),
      maybe<PagedResult<Lead>>('/api/admin/leads', () => this.api.get<PagedResult<Lead>>('/api/admin/leads', { pageSize: 20 }).toPromise()),
      maybe<PagedResult<Campaign>>('/api/admin/campaigns', () => this.api.get<PagedResult<Campaign>>('/api/admin/campaigns', { pageSize: 10 }).toPromise()),
      maybe<{ users: number; leads: number; everyone: number }>('/api/admin/audiences', () => this.api.get<{ users: number; leads: number; everyone: number }>('/api/admin/audiences').toPromise())
    ]);

    const value = <T>(result: PromiseSettledResult<T | null | undefined>): T | null =>
      result.status === 'fulfilled' ? (result.value ?? null) : null;

    this.overview.set(value(overview));
    this.users.set(value(users)?.items ?? []);
    this.leads.set(value(leads)?.items ?? []);
    this.campaigns.set(value(campaigns)?.items ?? []);
    this.audiences.set(value(audiences));
    await Promise.all([this.loadProjects(), this.loadDevelopers()]);
    if (this.can('/api/admin/media')) await this.loadMedia();
    await this.loadMissingTranslations();
    } finally {
      this.loading.set(false);
    }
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
    this.projectForm.reset({ status: 'selling', isPublished: true, isFeatured: false, name: '', slug: '', city: '', district: '', developer: '', developerId: '', description: '', completionDate: '', approvalReference: '', approvalAuthority: '' });
    this.projectFormOpen.set(true);
    this.projectNotice.set(null);
  }

  /** A stored date, printed in the order this product writes dates: day, then month, then year. */
  private dmy(iso: string | null | undefined): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
    return match ? `${match[3]}/${match[2]}/${match[1]}` : '';
  }

  /** Back to the one shape the API stores. A date that does not exist is refused rather than rolled into the next month. */
  private isoFromDmy(text: string): string | null | 'bad' {
    const trimmed = text.trim();
    if (!trimmed) return null;
    const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(trimmed);
    if (!match) return 'bad';
    const day = Number(match[1]);
    const month = Number(match[2]);
    const year = Number(match[3]);
    const date = new Date(Date.UTC(year, month - 1, day));
    if (date.getUTCFullYear() !== year || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return 'bad';
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  editProject(project: ProjectAdmin): void {
    this.editingProject.set(project.id);
    this.projectForm.reset({
      name: project.name, slug: project.slug, city: project.city, district: project.district,
      developer: project.developer ?? '', developerId: project.developerId ?? '', description: project.description ?? '',
      completionDate: this.dmy(project.completionDate), status: project.status,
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
    const completion = this.isoFromDmy(String(value.completionDate ?? ''));
    if (completion === 'bad') {
      this.projectNotice.set(this.t('admin.completionBad', 'Completion date: day, then month, then year, like 31/12/2026.'));
      return;
    }
    this.savingProjectForm.set(true);
    this.projectNotice.set(null);
    const body = {
      name: value.name.trim(), description: value.description || null, city: value.city.trim(),
      district: value.district || '', developer: value.developer || null, developerId: value.developerId || null,
      completionDate: completion, status: value.status,
      isPublished: !!value.isPublished, isFeatured: !!value.isFeatured, slug: value.slug || null,
      approvalReference: value.approvalReference?.trim() || null, approvalAuthority: value.approvalAuthority?.trim() || null
    };
    try {
      const id = this.editingProject();
      let photoFailures: string[] = [];
      if (id) {
        await this.api.put(`/api/admin/projects/${id}`, body).toPromise();
      } else {
        const created = await firstValueFrom(this.api.post<{ id: string; slug: string }>('/api/admin/projects', body));
        // The project exists from here on. Whatever happens to its photographs, it is saved.
        photoFailures = created?.id ? await this.uploadProjectPhotos(created.id) : [];
      }
      await this.loadProjects();
      this.projectFormOpen.set(false);
      this.editingProject.set(null);
      this.projectPhotos.set([]);
      this.projectNotice.set(photoFailures.length
        ? `${this.t('admin.projectSavedSomePhotos', 'The project was saved, but these photographs were not uploaded:')} ${photoFailures.join('; ')}`
        : this.t('admin.projectSaved', 'Project saved.'));
    } catch {
      this.projectNotice.set(this.t('admin.projectSaveFailed', 'That project was not saved. Check the fields and try again.'));
    } finally {
      this.savingProjectForm.set(false);
    }
  }

  /** The project shows the name of the developer record, so the picker keeps the two in step. */
  syncProjectDeveloper(): void {
    const id = this.projectForm.value.developerId;
    const developer = this.developers().find(d => d.id === id);
    this.projectForm.patchValue({ developer: developer?.name ?? '' }, { emitEvent: false });
  }

  setDeveloperFilter(id: string): void { this.filterDeveloper.set(id); }

  private async loadDevelopers(): Promise<void> {
    if (!this.can('/api/admin/developers')) { this.developers.set([]); return; }
    try { this.developers.set(await this.api.get<DeveloperAdmin[]>('/api/admin/developers').toPromise() ?? []); }
    catch { this.developers.set([]); }
  }

  private async loadProjects(): Promise<void> {
    if (!this.can('/api/admin/projects')) { this.projects.set([]); return; }
    try { this.projects.set(await this.api.get<ProjectAdmin[]>('/api/admin/projects').toPromise() ?? []); }
    catch { this.projects.set([]); }
  }

}
