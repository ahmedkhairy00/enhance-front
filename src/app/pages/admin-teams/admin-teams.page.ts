import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { LanguageService } from '../../core/language.service';
import { PermissionsService } from '../../core/permissions.service';
import { RoleLabels } from '../../core/role-label';
import { describeApiError } from '../../core/api-error';
import { PagedResult } from '../../core/models';
import { NxField } from '../../shared/nx-field/nx-field';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxBadge } from '../../shared/nx-badge/nx-badge';

interface TeamMember { id: string; fullName: string; email: string | null; roles: string[] }
interface Team {
  id: string; name: string; isActive: boolean; managerUserId: string | null; managerName: string | null;
  memberCount: number; members: TeamMember[]; createdAt: string; updatedAt: string;
}
interface Person {
  id: string; email: string; fullName: string; jobTitle: string | null; isActive: boolean;
  roles: string[]; roleLabels?: string[]; teamId: string | null; teamName: string | null;
}

/** A confirmation the screen asks for in place, because it changes what somebody can see. */
interface Pending { kind: 'remove' | 'delete'; teamId: string; teamName: string; userId?: string; personName?: string }

/**
 * Teams: an admin makes one, names the manager, and moves sellers and brokers onto it. The boundary itself lives on
 * the server - a team's records are the records of the people on it, a manager reads the team they run, and the
 * admin reads everything - so this screen never filters a list of its own. It shows what the server says and says
 * plainly, before the change, what that change does to what somebody can see.
 *
 * A workspace with no teams is one team, which is how the product worked before teams existed. Making the first
 * team is therefore the moment the boundary switches on for everybody, and the screen says so before it happens.
 */
@Component({
  selector: 'app-admin-teams',
  imports: [FormsModule, RouterLink, NxField, NxButton, NxBadge],
  templateUrl: './admin-teams.page.html',
  styleUrl: './admin-teams.page.scss'
})
export class AdminTeamsPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly language = inject(LanguageService);
  private readonly permissions = inject(PermissionsService);
  /** Bumped after a save so the name field is built fresh, without the error state of the form that was just sent. */
  readonly formRound = signal(0);
  readonly roleLabels = inject(RoleLabels);

  readonly allowed = computed(() => this.permissions.visible('admin.teams'));
  /** The people list is its own permission: a manager who runs a team may not read the people screen. */
  readonly canReadPeople = computed(() => this.permissions.can('GET', '/api/admin/users'));
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  readonly teams = signal<Team[]>([]);
  /**
   * Whether the team list was actually read. The screen's empty state - "you have not made a team yet" - is a claim
   * about the workspace, so it may only be made when the answer came back: a refused read used to leave the list
   * empty and the screen told a manager their workspace had no teams while it had one.
   */
  readonly teamsLoaded = signal(false);
  readonly people = signal<Person[]>([]);

  readonly name = signal('');
  readonly nameProblem = signal<string | null>(null);
  readonly managerId = signal<string | null>(null);
  readonly managerQuery = signal('');
  readonly pickingManager = signal(false);

  readonly openTeam = signal<string | null>(null);
  readonly memberQuery = signal('');
  readonly confirm = signal<Pending | null>(null);

  /** The surfaces the boundary is switched on for, read from the server's own scope: these are the records a team holds. */
  readonly scopes: { key: string; label: string }[] = [
    { key: 'teams.scopeLeads', label: 'Enquiries' },
    { key: 'teams.scopeCalendar', label: 'Calendar' },
    { key: 'teams.scopeContracts', label: 'Contracts' },
    { key: 'teams.scopeCampaigns', label: 'Campaigns' },
    { key: 'teams.scopeReports', label: 'Reports' },
    { key: 'teams.scopePeople', label: 'People and the dashboard' }
  ];

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  async ngOnInit(): Promise<void> {
    await this.permissions.load();
    if (!this.allowed()) { this.loading.set(false); return; }
    await this.load();
  }

  /**
   * The two reads are two different permissions and two different failures. They used to be one Promise.all inside one
   * try, which meant a refused people list - a manager does not hold admin.users - rejected the whole thing, left the
   * team list empty and made the screen tell that manager their workspace had no teams. One refused read costs the
   * picker it fills, never the screen.
   */
  private async load(): Promise<void> {
    this.error.set(null);
    try {
      this.teams.set(await firstValueFrom(this.api.get<Team[]>('/api/admin/teams')) ?? []);
      this.teamsLoaded.set(true);
    } catch (failure) {
      this.teams.set([]);
      this.teamsLoaded.set(false);
      this.error.set(describeApiError(failure, this.t.bind(this)));
      return;
    } finally {
      this.loading.set(false);
    }

    // The manager picker's list, asked for only when this account may read it. Skipping the call is what keeps a 403
    // out of the console; saying why the picker is empty is what keeps the screen from blaming the wrong thing.
    if (!this.canReadPeople()) { this.people.set([]); return; }
    try {
      const people = await firstValueFrom(this.api.get<PagedResult<Person>>('/api/admin/users', { pageSize: 200 }));
      this.people.set(people?.items ?? []);
    } catch { this.people.set([]); }
  }

  /** True before the first team exists, which is the moment the boundary switches on for everyone. */
  readonly firstTeam = computed(() => this.teamsLoaded() && this.teams().length === 0);

  /** A team is managed by a Manager or an Admin, and one person manages one team. */
  readonly managers = computed<Person[]>(() => {
    const query = this.managerQuery().trim().toLowerCase();
    return this.people().filter(person =>
      person.isActive &&
      person.roles.some(role => role === 'Manager' || role === 'Admin') &&
      !this.teams().some(team => team.managerUserId === person.id) &&
      (!query || person.fullName.toLowerCase().includes(query) || person.email.toLowerCase().includes(query)));
  });

  readonly managerName = computed(() => {
    const id = this.managerId();
    return id ? this.people().find(person => person.id === id)?.fullName ?? '' : '';
  });

  /**
   * Anybody in the workspace can be put on a team, except the admin: their view is the whole workspace whatever team
   * they are on, so putting them on one would change nothing and read as if it had. The manager is attached to the
   * team by name already, so they are not offered as a member either.
   */
  candidates(team: Team): Person[] {
    const query = this.memberQuery().trim().toLowerCase();
    return this.people().filter(person =>
      person.teamId !== team.id && person.isActive && person.id !== team.managerUserId &&
      !person.roles.some(role => role === 'Admin') &&
      (!query || person.fullName.toLowerCase().includes(query) || person.email.toLowerCase().includes(query)));
  }

  pickManager(id: string | null): void {
    this.managerId.set(this.managerId() === id ? null : id);
  }

  async createTeam(): Promise<void> {
    this.nameProblem.set(null);
    const name = this.name().trim();
    if (!name) { this.nameProblem.set(this.t('teams.nameRequired', 'Give the team a name.')); return; }
    if (this.teams().some(team => team.name.toLowerCase() === name.toLowerCase())) {
      this.nameProblem.set(this.t('teams.nameTaken', 'A team with that name already exists.'));
      return;
    }

    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.api.post<Team>('/api/admin/teams', { name, managerUserId: this.managerId() }));
      this.name.set('');
      this.formRound.update(n => n + 1);
      this.managerId.set(null);
      this.pickingManager.set(false);
      this.managerQuery.set('');
      this.notice.set(this.t('teams.created', 'The team was made.'));
      await this.load();
    } catch (failure) {
      this.nameProblem.set(this.refusal(failure, this.t('form.failed', 'That did not go through. Check the form and try again.')));
    } finally {
      this.busy.set(false);
    }
  }

  async setManager(team: Team, person: Person): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.api.put<Team>(`/api/admin/teams/${team.id}`, { name: team.name, managerUserId: person.id }));
      this.notice.set(this.t('teams.saved', 'Saved.'));
      await this.load();
    } catch (failure) {
      this.error.set(this.refusal(failure, this.t('form.failed', 'That did not go through. Check the form and try again.')));
    } finally {
      this.busy.set(false);
    }
  }

  async clearManager(team: Team): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.api.put<Team>(`/api/admin/teams/${team.id}`, { name: team.name, managerUserId: null }));
      this.notice.set(this.t('teams.saved', 'Saved.'));
      await this.load();
    } catch (failure) {
      this.error.set(describeApiError(failure, this.t.bind(this)));
    } finally {
      this.busy.set(false);
    }
  }

  async addMember(team: Team, person: Person): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      await firstValueFrom(this.api.put<void>(`/api/admin/users/${person.id}/team`, { teamId: team.id }));
      this.memberQuery.set('');
      this.notice.set(this.t('teams.moved', 'Moved.'));
      await this.load();
    } catch (failure) {
      this.error.set(this.refusal(failure, this.t('form.failed', 'That did not go through. Check the form and try again.')));
    } finally {
      this.busy.set(false);
    }
  }

  askRemove(team: Team, member: TeamMember): void {
    this.confirm.set({ kind: 'remove', teamId: team.id, teamName: team.name, userId: member.id, personName: member.fullName });
  }

  askDelete(team: Team): void {
    this.confirm.set({ kind: 'delete', teamId: team.id, teamName: team.name });
  }

  cancel(): void { this.confirm.set(null); }

  async confirmed(): Promise<void> {
    const pending = this.confirm();
    if (!pending) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      if (pending.kind === 'remove' && pending.userId) {
        await firstValueFrom(this.api.put<void>(`/api/admin/users/${pending.userId}/team`, { teamId: null }));
        this.notice.set(this.t('teams.moved', 'Moved.'));
      } else if (pending.kind === 'delete') {
        await firstValueFrom(this.api.delete<void>(`/api/admin/teams/${pending.teamId}`));
        this.notice.set(this.t('teams.deleted', 'The team was deleted.'));
        if (this.openTeam() === pending.teamId) this.openTeam.set(null);
      }
      this.confirm.set(null);
      await this.load();
    } catch (failure) {
      this.error.set(describeApiError(failure, this.t.bind(this)));
    } finally {
      this.busy.set(false);
    }
  }

  toggleTeam(id: string): void {
    this.openTeam.set(this.openTeam() === id ? null : id);
    this.memberQuery.set('');
  }

  /** The API's own sentence when it refuses, because it knows which rule was broken; ours only when it has none. */
  private refusal(failure: unknown, fallback: string): string {
    const detail = (failure as { error?: { detail?: string; title?: string; errors?: Record<string, string[]> } })?.error;
    const first = detail?.errors ? Object.values(detail.errors)[0]?.[0] : undefined;
    return first ?? detail?.detail ?? detail?.title ?? describeApiError(failure, this.t.bind(this)) ?? fallback;
  }
}
