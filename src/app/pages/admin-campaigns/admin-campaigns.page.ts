import { Component, OnInit, computed, inject, signal } from '@angular/core';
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

/** One piece of the email. The server decides what a type may hold; this is only what the editor collects. */
interface Block {
  type: string;
  title?: string;
  text?: string;
  url?: string;
  imageUrl?: string;
  alt?: string;
  propertyId?: string;
}

interface AudienceRole { name: string; count: number }
interface Audiences { users: number; leads: number; everyone: number; roles: AudienceRole[]; unitOwners: number }
interface PreviewDto { html: string; text: string; blockCount: number; sizeBytes: number }
interface StarterDto { subject: string; preheader: string | null; blocks: Block[] }
interface TestDto { to: string; provider: string; subject: string; sentAt: string }
interface CampaignRow {
  id: string; name: string; subject: string; audience: string; audienceRole: string | null; status: string;
  totalCount: number; sentCount: number; failedCount: number; skippedCount: number; blockCount: number; createdAt: string;
}
interface CampaignDetail extends CampaignRow {
  preheader: string | null; htmlBody: string; textBody: string | null; blocks: Block[];
}

const TYPES = ['hero', 'heading', 'text', 'image', 'video', 'button', 'listing', 'quote', 'divider', 'spacer'];

/**
 * The composer. A campaign is a list of blocks, and the preview beside it is not a drawing of the email: it is the
 * email, drawn by the same composer the worker uses, in a frame. Nothing on this screen renders the message itself,
 * which is what keeps the preview and the delivered mail from drifting apart.
 */
@Component({
  selector: 'app-admin-campaigns',
  imports: [RouterLink, NxSection, NxButton, NxBadge],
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

  readonly audience = signal('everyone');
  readonly audienceRole = signal('');
  readonly customRecipients = signal('');
  readonly audiences = signal<Audiences | null>(null);

  readonly properties = signal<PropertyAdminSummary[]>([]);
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
  value(event: Event): string {
    return (event.target as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement).value;
  }

  async ngOnInit(): Promise<void> {
    await this.permissions.load();
    if (!this.allowed()) { this.loading.set(false); return; }
    await Promise.all([this.loadAudiences(), this.loadProperties(), this.loadMedia(), this.loadCampaigns()]);
    this.testTo.set(this.auth.user()?.email ?? '');
    await this.startFromStarter();
    this.loading.set(false);
  }

  // ---- loading -------------------------------------------------------------------------------------------

  private async loadAudiences(): Promise<void> {
    try { this.audiences.set(await firstValueFrom(this.api.get<Audiences>('/api/admin/audiences'))); }
    catch { this.audiences.set(null); }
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

  private async loadMedia(): Promise<void> {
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

  typeLabel(type: string): string {
    return this.t(`campaigns.block.${type}`, type);
  }

  // ---- audience ------------------------------------------------------------------------------------------

  readonly audienceCount = computed(() => {
    const data = this.audiences();
    switch (this.audience()) {
      case 'users': return data?.users ?? 0;
      case 'leads': return data?.leads ?? 0;
      case 'role': return data?.roles.find(r => r.name === this.audienceRole())?.count ?? 0;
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
    for (const key of ['title', 'text', 'url', 'imageUrl', 'alt', 'propertyId'] as (keyof Block)[]) {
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
      customRecipients: kind === 'custom' ? this.customRecipients() : null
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
      await firstValueFrom(this.api.post(`/api/admin/campaigns/${id}/send`, {}));
      this.notice.set(this.t('campaigns.queued', 'The campaign is queued. It sends in the background.'));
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
      this.queuePreview();
    } catch (error) {
      this.error.set(this.problem(error));
    }
  }

  startNew(): void {
    this.campaignId.set(null);
    this.name.set('');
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

  sizeLabel(): string {
    const bytes = this.previewBytes();
    return bytes >= 1024 ? `${(bytes / 1024).toFixed(1)} KB` : `${bytes} B`;
  }

  when(value: string): string {
    try { return new Intl.DateTimeFormat(this.language.current(), { dateStyle: 'medium' }).format(new Date(value)); }
    catch { return value; }
  }
}
