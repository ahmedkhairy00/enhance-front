import { Component, OnInit, computed, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { LanguageService } from '../../core/language.service';
import { PermissionsService } from '../../core/permissions.service';
import { describeApiError } from '../../core/api-error';
import { Media, PagedResult, PropertyAdminSummary } from '../../core/models';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxBadge } from '../../shared/nx-badge/nx-badge';
import { NxSection } from '../../shared/nx-section/nx-section';
import { NxMediaUpload, MediaUploadResult } from '../../shared/nx-media-upload/nx-media-upload';
import { NxTableCards } from '../../shared/nx-table-cards/nx-table-cards';

/** One piece of the email. The server decides what a type may hold; this is only what the editor collects. */
interface Block {
  type: string;
  title?: string;
  text?: string;
  url?: string;
  imageUrl?: string;
  alt?: string;
  propertyId?: string;
  projectId?: string;
}

interface AudienceRole { role: string; count: number }
interface ProjectRow {
  id: string; name: string; city: string; district: string; status: string; isPublished: boolean;
  propertyCount: number; imageUrl: string | null; isVip: boolean;
}
interface Audiences {
  users: number; leads: number; everyone: number; roles: AudienceRole[]; unitOwners: number;
  /** Leads an admin marked by hand. Not inferred from anything the lead did. */
  vips: number;
  /** True when the caller runs the workspace, so he is the one who chooses the teams a campaign is addressed to. */
  canTargetTeams: boolean;
  /**
   * The audiences this caller may choose, in the server's own words. The composer used to offer all six to
   * everybody while the server refused four of them to a broker at create, at send and again at resolution - four
   * choices that could only end in a refusal.
   */
  allowedAudiences: string[];
}

/** One audience the composer may offer, with its label key and the count the server gave it. */
interface AudienceChoice { value: string; label: string; count: number | null }
/** A team this workspace works in, as the target picker lists it. */
interface TeamOption { id: string; name: string; memberCount: number }
interface PreviewDto { html: string; text: string; blockCount: number; sizeBytes: number }
interface StarterDto { subject: string; preheader: string | null; blocks: Block[] }
interface TestDto { to: string; provider: string; subject: string; sentAt: string }
interface CampaignRow {
  id: string; name: string; subject: string; audience: string; audienceRole: string | null; status: string;
  totalCount: number; sentCount: number; failedCount: number; skippedCount: number; blockCount: number; createdAt: string;
  /** The teams the campaign is addressed to. Empty is the whole workspace. */
  teamIds?: string[]; teamNames?: string[];
  /** Why it ended the way it did, when the reason is not the send itself - teams that were gone before it went out. */
  statusReason?: string | null;
}
interface CampaignDetail extends CampaignRow {
  preheader: string | null; htmlBody: string; textBody: string | null; blocks: Block[];
}

const TYPES = ['hero', 'heading', 'text', 'image', 'video', 'button', 'listing', 'project', 'quote', 'divider', 'spacer'];

/**
 * The composer. A campaign is a list of blocks, and the preview beside it is not a drawing of the email: it is the
 * email, drawn by the same composer the worker uses, in a frame. Nothing on this screen renders the message itself,
 * which is what keeps the preview and the delivered mail from drifting apart.
 */
@Component({
  selector: 'app-admin-campaigns',
  imports: [RouterLink, NxSection, NxButton, NxBadge, NxMediaUpload, NxTableCards],
  templateUrl: './admin-campaigns.page.html',
  styleUrl: './admin-campaigns.page.scss'
})
export class AdminCampaignsPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly language = inject(LanguageService);
  private readonly permissions = inject(PermissionsService);
  readonly auth = inject(AuthService);

  readonly types = TYPES;
  readonly allowed = computed(() => this.permissions.visible('admin.campaigns'));

  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly testing = signal(false);
  readonly sending = signal(false);
  readonly confirming = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);

  readonly campaignId = signal<string | null>(null);
  readonly name = signal('');
  readonly subject = signal('');
  readonly preheader = signal('');
  readonly blocks = signal<Block[]>([]);

  /** A copy of the campaign to the signed-in admin, so he can see exactly what went out. */
  readonly copyToMe = signal(false);
  readonly audience = signal('everyone');
  readonly audienceRole = signal('');
  readonly customRecipients = signal('');
  readonly audiences = signal<Audiences | null>(null);

  /**
   * The audiences this person may actually address, from the server's own list. The six were hardcoded before, so a
   * broker was offered Everyone, Staff, One role and typed addresses while the server refused all four at create, at
   * send and again at resolution - a dead end rather than a leak, but still a screen offering what it withholds.
   *
   * A response with no list (an older API, or a role the server says may compose nothing) falls back to the full set,
   * because hiding every choice would leave the composer unusable rather than honest.
   */
  // Opening a campaign whose audience this person may not address must not leave the picker on a value the server
  // would refuse: it moves to the first audience they may use.
  private readonly keepAudienceAllowed = effect(() => {
    const choices = this.audienceChoices();
    if (!choices.length) return;
    if (!choices.some(choice => choice.value === this.audience())) this.audience.set(choices[0].value);
  });

  readonly audienceChoices = computed<AudienceChoice[]>(() => {
    const data = this.audiences();
    const allowed = data?.allowedAudiences?.length ? new Set(data.allowedAudiences) : null;
    const all: AudienceChoice[] = [
      { value: 'everyone', label: 'campaigns.audienceEveryone', count: data?.everyone ?? 0 },
      { value: 'users', label: 'campaigns.audienceUsers', count: data?.users ?? 0 },
      { value: 'leads', label: 'campaigns.audienceLeads', count: data?.leads ?? 0 },
      { value: 'vip', label: 'campaigns.audienceVip', count: data?.vips ?? 0 },
      { value: 'role', label: 'campaigns.audienceRole', count: null },
      { value: 'custom', label: 'campaigns.audienceCustom', count: null }
    ];
    return allowed ? all.filter(choice => allowed.has(choice.value)) : all;
  });

  audienceLabel(choice: AudienceChoice): string {
    const labels: Record<string, [string, string]> = {
      everyone: ['campaigns.audienceEveryone', 'Everyone'],
      users: ['campaigns.audienceUsers', 'Staff'],
      leads: ['campaigns.audienceLeads', 'People who enquired'],
      vip: ['campaigns.audienceVip', 'VIP list'],
      role: ['campaigns.audienceRole', 'One role'],
      custom: ['campaigns.audienceCustom', 'Addresses typed here']
    };
    const [key, fallback] = labels[choice.value] ?? ['campaigns.audience', choice.value];
    return this.t(key, fallback);
  }
  /** The teams this workspace works in. Empty for anyone who does not run the workspace, who picks no target. */
  readonly teams = signal<TeamOption[]>([]);
  /** The teams this campaign is addressed to. Empty is the whole workspace, which is what a campaign always meant. */
  readonly targetTeams = signal<string[]>([]);

  readonly properties = signal<PropertyAdminSummary[]>([]);
  readonly projects = signal<ProjectRow[]>([]);

  /** The picker: which shelf is open, what is being searched for, and what is ticked. */
  readonly shelf = signal<'units' | 'projects'>('units');
  readonly shelfOpen = signal(false);
  readonly shelfSearch = signal('');
  readonly picked = signal<string[]>([]);
  readonly media = signal<Media[]>([]);
  readonly picking = signal<number | null>(null);

  readonly previewHtml = signal<SafeHtml | null>(null);
  readonly previewText = signal('');
  readonly previewBytes = signal(0);
  readonly previewError = signal<string | null>(null);
  readonly drawing = signal(false);
  readonly tab = signal<'email' | 'text'>('email');
  readonly width = signal<'desktop' | 'mobile'>('desktop');

  readonly campaigns = signal<CampaignRow[]>([]);
  readonly testTo = signal('');

  private timer: ReturnType<typeof setTimeout> | undefined;

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  /** One reader for every input, so a field and its signal cannot disagree about how the value is taken. */
  checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  value(event: Event): string {
    return (event.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value;
  }

  async ngOnInit(): Promise<void> {
    await this.permissions.load();
    if (!this.allowed()) { this.loading.set(false); return; }
    await Promise.all([this.loadAudiences(), this.loadProperties(), this.loadProjects(), this.loadMedia(), this.loadCampaigns()]);
    await this.loadTeams();
    this.testTo.set(this.auth.user()?.email ?? '');
    await this.startFromStarter();
    this.loading.set(false);
  }

  // ---- loading -------------------------------------------------------------------------------------------

  /**
   * The numbers beside the audience picker. They are asked for the target that is ticked, not for the workspace: a
   * team's numbers are the numbers the send will use, and the server answers with the same boundary it mails.
   */
  private async loadAudiences(): Promise<void> {
    const target = this.targetTeams();
    // The teams are a query parameter, not part of the path: the request is still GET /api/admin/audiences, which is
    // the one route the server exposes, and building the string by hand put the query inside the route the contracts
    // gate reads - so the front claimed a route that does not exist. Pass them as params and the route stays a route.
    try { this.audiences.set(await firstValueFrom(this.api.get<Audiences>('/api/admin/audiences', { teams: target.length ? target.join(',') : undefined }))); }
    catch { this.audiences.set(null); }
  }

  private async loadTeams(): Promise<void> {
    if (!this.audiences()?.canTargetTeams) { this.teams.set([]); return; }
    try {
      const rows = await firstValueFrom(this.api.get<TeamOption[]>('/api/admin/teams'));
      this.teams.set(rows.map(row => ({ id: row.id, name: row.name, memberCount: row.memberCount })));
    } catch { this.teams.set([]); }
  }

  /** Ticking a team re-asks the count for the target that is now picked, so the number is the one the send will use. */
  async toggleTeam(id: string): Promise<void> {
    const chosen = this.targetTeams();
    this.targetTeams.set(chosen.includes(id) ? chosen.filter(other => other !== id) : [...chosen, id]);
    await this.loadAudiences();
  }

  async addressWholeWorkspace(): Promise<void> {
    if (this.targetTeams().length === 0) return;
    this.targetTeams.set([]);
    await this.loadAudiences();
  }

  /** The teams a saved campaign is addressed to, in one line for the list. */
  rowTarget(row: CampaignRow): string {
    const names = row.teamNames ?? [];
    if (names.length) return names.join(' · ');
    return this.t('campaigns.wholeWorkspace', 'The whole workspace');
  }

  /** What the campaign is addressed to, in the words the picker uses. */
  targetLabel(): string {
    const names = this.targetTeams()
      .map(id => this.teams().find(team => team.id === id)?.name)
      .filter((name): name is string => !!name);
    if (names.length) return names.join(' · ');
    // The line under the picker says who the send reaches. A person who cannot target teams does not reach the whole
    // workspace: the server resolves the audience inside their own book, so the sentence has to say that rather than
    // repeating a scope they were never given.
    return this.audiences()?.canTargetTeams
      ? this.t('campaigns.wholeWorkspace', 'The whole workspace')
      : this.t('campaigns.ownBook', 'Your own clients');
  }

  private async loadProperties(): Promise<void> {
    // The property picker reads /api/admin/properties, which also requires admin.listings: a Manager who may write
    // campaigns but not the inventory must not be refused on this screen. Ask before calling.
    if (!this.permissions.can('GET', '/api/admin/properties')) { this.properties.set([]); return; }
    try {
      const page = await firstValueFrom(this.api.get<PagedResult<PropertyAdminSummary>>('/api/admin/properties', { pageSize: 100 }));
      this.properties.set(page.items ?? []);
    } catch { this.properties.set([]); }
  }

  private async loadProjects(): Promise<void> {
    // A broker composes to his own book and does not hold admin.listings, so the project picker is not his to read.
    // Ask first, the way loadProperties above does, instead of taking a 403 for an answer.
    if (!this.permissions.can('GET', '/api/admin/projects')) { this.projects.set([]); return; }
    try { this.projects.set(await firstValueFrom(this.api.get<ProjectRow[]>('/api/admin/projects')) ?? []); }
    catch { this.projects.set([]); }
  }

  private async loadMedia(): Promise<void> {
    // The same: the media library is the catalogue's, and a composer that offers it to somebody who cannot read it
    // leaves two of its pickers empty and two refusals in the console.
    if (!this.permissions.can('GET', '/api/admin/media')) { this.media.set([]); return; }
    try {
      const page = await firstValueFrom(this.api.get<PagedResult<Media>>('/api/admin/media', { pageSize: 40 }));
      this.media.set((page.items ?? []).filter(m => m.kind === 'image' && m.url));
    } catch { this.media.set([]); }
  }

  private async loadCampaigns(): Promise<void> {
    try {
      const page = await firstValueFrom(this.api.get<PagedResult<CampaignRow>>('/api/admin/campaigns', { pageSize: 20 }));
      this.campaigns.set(page.items ?? []);
    } catch { this.campaigns.set([]); }
  }

  private async startFromStarter(): Promise<void> {
    try {
      const starter = await firstValueFrom(this.api.get<StarterDto>('/api/admin/campaigns/starter'));
      this.subject.set(starter.subject ?? '');
      this.preheader.set(starter.preheader ?? '');
      this.blocks.set((starter.blocks ?? []).map(b => ({ ...b })));
      this.queuePreview();
    } catch {
      this.blocks.set([]);
    }
  }

  // ---- editing -------------------------------------------------------------------------------------------

  add(type: string): void {
    const block: Block = { type };
    if (type === 'heading' || type === 'button' || type === 'hero') block.title = '';
    if (type === 'text' || type === 'quote' || type === 'image' || type === 'hero') block.text = '';
    this.blocks.set([...this.blocks(), block]);
    this.queuePreview();
  }

  set(index: number, field: keyof Block, event: Event): void {
    const value = this.value(event);
    const list = [...this.blocks()];
    const block = { ...list[index] };
    if (value === '') delete (block as unknown as Record<string, unknown>)[field];
    else (block as unknown as Record<string, unknown>)[field] = value;
    list[index] = block;
    this.blocks.set(list);
    this.queuePreview();
  }

  move(index: number, step: number): void {
    const list = [...this.blocks()];
    const target = index + step;
    if (target < 0 || target >= list.length) return;
    [list[index], list[target]] = [list[target], list[index]];
    this.blocks.set(list);
    this.queuePreview();
  }

  remove(index: number): void {
    this.blocks.set(this.blocks().filter((_, i) => i !== index));
    if (this.picking() === index) this.picking.set(null);
    this.queuePreview();
  }

  pickMedia(index: number, url: string | null): void {
    if (url) {
      const list = [...this.blocks()];
      list[index] = { ...list[index], imageUrl: url };
      this.blocks.set(list);
    }
    this.picking.set(null);
    this.queuePreview();
  }

  /**
   * A picture the shared uploader brought back. The block takes the address the API answered with, which is the only
   * address guaranteed to still exist when the email is drawn.
   */
  onPicture(index: number, result: MediaUploadResult): void {
    const list = [...this.blocks()];
    list[index] = { ...list[index], imageUrl: result.url };
    this.blocks.set(list);
    this.queuePreview();
  }

  /**
   * A film, or a cover for one. No inbox plays a film, so the block keeps the film's own address for the play control
   * and the cover the server drew from it as the picture a reader actually sees.
   */
  onFilm(index: number, result: MediaUploadResult): void {
    const list = [...this.blocks()];
    const block = { ...list[index] };
    if (result.media.kind === 'video') {
      block.url = result.url;
      if (result.media.posterUrl) block.imageUrl = result.media.posterUrl;
    } else {
      block.imageUrl = result.url;
    }
    list[index] = block;
    this.blocks.set(list);
    this.queuePreview();
  }

  /** The units on the open shelf, narrowed by what has been typed. A price and a photo are what he picks from. */
  /** The admin's own VIP marks come first, then the catalogue in its usual order: the picker opens on his picks. */
  private vipFirst<T extends { isVip?: boolean }>(rows: T[]): T[] {
    return [...rows].sort((a, b) => Number(!!b.isVip) - Number(!!a.isVip));
  }

  readonly shelfUnits = computed(() => {
    const term = this.shelfSearch().trim().toLowerCase();
    const all = this.vipFirst(this.properties());
    if (!term) return all.slice(0, 60);
    return all.filter(p => `${p.title} ${p.city} ${p.district}`.toLowerCase().includes(term)).slice(0, 60);
  });

  readonly shelfProjects = computed(() => {
    const term = this.shelfSearch().trim().toLowerCase();
    const all = this.vipFirst(this.projects());
    if (!term) return all.slice(0, 60);
    return all.filter(p => `${p.name} ${p.city} ${p.district}`.toLowerCase().includes(term)).slice(0, 60);
  });

  /**
   * The VIP mark, set from the picker itself so it is one click away from the thing being picked. It is his mark on
   * a record, not something the system works out, so the row only changes once the server has taken it.
   */
  async toggleVip(kind: 'unit' | 'project', id: string, next: boolean): Promise<void> {
    const path = kind === 'unit' ? `/api/admin/properties/${id}/vip` : `/api/admin/projects/${id}/vip`;
    try {
      await firstValueFrom(this.api.patch(path, { isVip: next }));
      if (kind === 'unit') this.properties.set(this.properties().map(p => p.id === id ? { ...p, isVip: next } : p));
      else this.projects.set(this.projects().map(p => p.id === id ? { ...p, isVip: next } : p));
    } catch (error) {
      this.error.set(describeApiError(error, (k, f) => this.t(k, f)));
    }
  }

  isPicked(id: string): boolean { return this.picked().includes(id); }

  togglePick(id: string): void {
    this.picked.set(this.isPicked(id) ? this.picked().filter(x => x !== id) : [...this.picked(), id]);
  }

  openShelf(shelf: 'units' | 'projects'): void {
    this.shelf.set(shelf);
    this.shelfOpen.set(true);
    this.shelfSearch.set('');
    this.picked.set([]);
  }

  /** Everything ticked goes into the email in the order it was ticked, as blocks the renderer already knows. */
  addPicked(): void {
    const shelf = this.shelf();
    const added: Block[] = this.picked().map(id =>
      shelf === 'units' ? { type: 'listing', propertyId: id } : { type: 'project', projectId: id });
    if (added.length === 0) return;
    this.blocks.set([...this.blocks(), ...added]);
    this.picked.set([]);
    this.shelfOpen.set(false);
    this.queuePreview();
  }

  typeLabel(type: string): string {
    return this.t(`campaigns.block.${type}`, type);
  }

  // ---- audience ------------------------------------------------------------------------------------------

  readonly audienceCount = computed(() => {
    const data = this.audiences();
    switch (this.audience()) {
      case 'users': return data?.users ?? 0;
      case 'leads': return data?.leads ?? 0;
      case 'vip': return data?.vips ?? 0;
      case 'role': return data?.roles.find(r => r.role === this.audienceRole())?.count ?? 0;
      case 'custom': return this.customRecipients().split(/[\s,;]+/).filter(line => line.includes('@')).length;
      default: return data?.everyone ?? 0;
    }
  });

  // ---- preview -------------------------------------------------------------------------------------------

  /** Typing redraws the frame, but only once the person stops for a moment: every keystroke is a render on the server. */
  queuePreview(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => void this.refreshPreview(), 600);
  }

  async refreshPreview(): Promise<void> {
    if (this.timer) { clearTimeout(this.timer); this.timer = undefined; }
    if (this.blocks().length === 0) {
      this.previewHtml.set(null);
      this.previewText.set('');
      this.previewBytes.set(0);
      this.previewError.set(null);
      return;
    }
    this.drawing.set(true);
    this.previewError.set(null);
    try {
      const result = await firstValueFrom(this.api.post<PreviewDto>('/api/admin/campaigns/preview', {
        subject: this.subject(), preheader: this.preheader(), blocks: this.blocks().map(this.clean)
      }));
      this.previewHtml.set(this.sanitizer.bypassSecurityTrustHtml(result.html));
      this.previewText.set(result.text ?? '');
      this.previewBytes.set(result.sizeBytes ?? 0);
    } catch (error) {
      this.previewError.set(this.problem(error));
    } finally {
      this.drawing.set(false);
    }
  }

  private clean(block: Block): Block {
    const out: Block = { type: block.type };
    for (const key of ['title', 'text', 'url', 'imageUrl', 'alt', 'propertyId', 'projectId'] as (keyof Block)[]) {
      const value = block[key];
      if (typeof value === 'string' && value.trim() !== '') (out as unknown as Record<string, unknown>)[key] = value.trim();
    }
    return out;
  }

  // ---- saving and sending ---------------------------------------------------------------------------------

  private payload(): unknown {
    const kind = this.audience();
    return {
      name: this.name().trim(),
      subject: this.subject().trim(),
      preheader: this.preheader().trim() || null,
      blocks: this.blocks().map(this.clean),
      htmlBody: null,
      textBody: null,
      audience: kind,
      audienceRole: kind === 'role' ? this.audienceRole() : null,
      customRecipients: kind === 'custom' ? this.customRecipients() : null,
      // Typed addresses are the whole target; a team has nothing to narrow there.
      teamIds: kind === 'custom' ? null : this.targetTeams()
    };
  }

  /** The draft is what a test and a send act on, so both of them save first and never send a body that was not stored. */
  async saveDraft(announce = true): Promise<string | null> {
    if (!this.name().trim() || !this.subject().trim()) {
      this.error.set(this.t('campaigns.needsName', 'A campaign needs a name and a subject line.'));
      return null;
    }
    if (this.blocks().length === 0) {
      this.error.set(this.t('campaigns.needsBlock', 'Add at least one block.'));
      return null;
    }
    this.saving.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      const id = this.campaignId();
      if (id) {
        await firstValueFrom(this.api.put<CampaignRow>(`/api/admin/campaigns/${id}`, this.payload()));
      } else {
        const created = await firstValueFrom(this.api.post<CampaignRow>('/api/admin/campaigns', this.payload()));
        this.campaignId.set(created.id);
      }
      if (announce) this.notice.set(this.t('campaigns.saved', 'Draft saved.'));
      await this.loadCampaigns();
      return this.campaignId();
    } catch (error) {
      this.error.set(this.problem(error));
      return null;
    } finally {
      this.saving.set(false);
    }
  }

  async sendTest(): Promise<void> {
    if (!this.testTo().trim()) {
      this.error.set(this.t('campaigns.needsTestAddress', 'Type the address the test should go to.'));
      return;
    }
    const id = await this.saveDraft(false);
    if (!id) return;
    this.testing.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      const result = await firstValueFrom(this.api.post<TestDto>(`/api/admin/campaigns/${id}/test`, { to: this.testTo().trim() }));
      this.notice.set(this.t('campaigns.testSent', 'The test went out through') + ' ' + result.provider + '.');
    } catch (error) {
      this.error.set(this.problem(error));
    } finally {
      this.testing.set(false);
    }
  }

  askToSend(): void {
    if (this.audienceCount() === 0) {
      this.error.set(this.t('campaigns.audienceEmpty', 'This group is empty. Nothing would be sent.'));
      return;
    }
    this.error.set(null);
    this.confirming.set(true);
  }

  async send(): Promise<void> {
    const id = await this.saveDraft(false);
    if (!id) { this.confirming.set(false); return; }
    this.sending.set(true);
    this.error.set(null);
    this.notice.set(null);
    try {
      const result = await firstValueFrom(this.api.post<{ copyWarning?: string | null }>(
        `/api/admin/campaigns/${id}/send`, { copyToMe: this.copyToMe() }));
      this.notice.set(result?.copyWarning
        ? this.t('campaigns.queuedNoCopy', 'The campaign is queued, but the copy to you could not be sent.')
        : this.t('campaigns.queued', 'The campaign is queued. It sends in the background.'));
      this.confirming.set(false);
      await this.loadCampaigns();
    } catch (error) {
      this.error.set(this.problem(error));
    } finally {
      this.sending.set(false);
    }
  }

  async edit(row: CampaignRow): Promise<void> {
    this.error.set(null);
    this.notice.set(null);
    try {
      const detail = await firstValueFrom(this.api.get<CampaignDetail>(`/api/admin/campaigns/${row.id}`));
      this.campaignId.set(detail.id);
      this.name.set(detail.name);
      this.subject.set(detail.subject);
      this.preheader.set(detail.preheader ?? '');
      this.blocks.set((detail.blocks ?? []).map(b => ({ ...b })));
      this.audience.set(detail.audience || 'everyone');
      this.audienceRole.set(detail.audienceRole ?? '');
      this.targetTeams.set(detail.teamIds ?? []);
      await this.loadAudiences();
      this.queuePreview();
    } catch (error) {
      this.error.set(this.problem(error));
    }
  }

  startNew(): void {
    this.campaignId.set(null);
    this.name.set('');
    this.targetTeams.set([]);
    void this.loadAudiences();
    void this.startFromStarter();
    this.notice.set(null);
    this.error.set(null);
  }

  private problem(error: unknown): string {
    const body = (error as { error?: { detail?: string; title?: string; errors?: Record<string, string[]> } })?.error;
    if (body?.errors) {
      const first = Object.values(body.errors)[0];
      if (first?.length) return first[0];
    }
    return body?.detail || body?.title || describeApiError(error, (key, fallback) => this.t(key, fallback));
  }

  /** A price the way a person reads it, in the currency the unit is priced in. */
  money(value: number, currency: string): string {
    try { return new Intl.NumberFormat(this.language.current(), { style: 'currency', currency, maximumFractionDigits: 0 }).format(value); }
    catch { return `${value} ${currency}`; }
  }

  sizeLabel(): string {
    const bytes = this.previewBytes();
    return bytes >= 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${bytes} B`;
  }

  when(value: string): string {
    try { return new Intl.DateTimeFormat(this.language.current(), { dateStyle: 'medium' }).format(new Date(value)); }
    catch { return value; }
  }
}
