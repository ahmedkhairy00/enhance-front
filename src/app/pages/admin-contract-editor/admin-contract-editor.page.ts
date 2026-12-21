import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { LanguageService } from '../../core/language.service';
import { PermissionsService } from '../../core/permissions.service';
import { ContractDetail, ContractStatus, ContractType } from '../../core/models';
import { NxButton } from '../../shared/nx-button/nx-button';
import { NxField } from '../../shared/nx-field/nx-field';
import { NxSection } from '../../shared/nx-section/nx-section';

interface UnitOption { id: string; title: string }
interface LeadOption { id: string; name: string }

interface ContractForm {
  referenceNumber: string; type: ContractType; status: ContractStatus;
  propertyId: string; leadId: string;
  sellerName: string; sellerIdentifier: string; sellerAddress: string; sellerRepresentative: string;
  buyerName: string; buyerIdentifier: string; buyerAddress: string; buyerPhone: string;
  totalAmount: string; currency: string; depositAmount: string; installmentCount: string; installmentAmount: string;
  paymentTerms: string; issueDate: string; startDate: string; endDate: string;
}

/**
 * The contract editor. The wording is not here: this screen writes the record, and the body of the paper comes from
 * the workspace's own template, filled in with these values when somebody prints it.
 */
@Component({
  selector: 'app-admin-contract-editor',
  imports: [RouterLink, NxSection, NxField, NxButton],
  template: `
    <nx-section surface="dark" [tight]="true">
      <header class="head">
        <div>
          <p class="eyebrow">{{ t('contracts.eyebrow', 'BACK OFFICE') }}</p>
          <h1 class="type-display">
            {{ isNew() ? t('contracts.new', 'New contract') : (form().referenceNumber || t('contracts.edit', 'Contract')) }}
          </h1>
          @if (!isNew()) {
            <p class="hint">
              {{ t('contracts.version', 'Version') }} {{ detail()?.version ?? 1 }} ·
              {{ detail()?.documents?.length ?? 0 }} {{ t('contracts.printed', 'stored copies') }}
            </p>
          }
        </div>
        <a class="link" routerLink="/admin/contracts">{{ t('contracts.back', 'All contracts') }}</a>
      </header>

      @if (error()) { <p class="error" role="alert">{{ error() }}</p> }
      @if (notice()) { <p class="notice" role="status">{{ notice() }}</p> }

      <div class="grid">
        <div class="grid__cell">
          <nx-field [label]="t('contracts.reference', 'Contract number')" [hint]="t('contracts.referenceHint', 'Leave it empty and the workspace numbers it for you.')"
                    [value]="form().referenceNumber" (valueChange)="set('referenceNumber', $event)" />
        </div>
        <div class="grid__cell">
          <label class="label" for="contract-type">{{ t('contracts.type', 'Type') }}</label>
          <select id="contract-type" class="select" [value]="form().type" (change)="setType(value($event))">
            <option value="sale">{{ t('contracts.sale', 'Sale') }}</option>
            <option value="rent">{{ t('contracts.rent', 'Rent') }}</option>
            <option value="commercial">{{ t('contracts.commercial', 'Commercial lease') }}</option>
          </select>
        </div>
        <div class="grid__cell">
          <label class="label" for="contract-status">{{ t('contracts.status', 'Status') }}</label>
          <select id="contract-status" class="select" [value]="form().status" (change)="setStatus(value($event))">
            <option value="draft">{{ t('contracts.draft', 'Draft') }}</option>
            <option value="issued">{{ t('contracts.issued', 'Issued') }}</option>
            <option value="signed">{{ t('contracts.signed', 'Signed') }}</option>
            <option value="cancelled">{{ t('contracts.cancelled', 'Cancelled') }}</option>
          </select>
        </div>
        <div class="grid__cell">
          <label class="label" for="contract-unit">{{ t('contracts.unit', 'Unit') }}</label>
          <select id="contract-unit" class="select" [value]="form().propertyId" (change)="set('propertyId', value($event))">
            <option value="">{{ t('contracts.pickUnit', 'Choose a unit') }}</option>
            @for (unit of units(); track unit.id) { <option [value]="unit.id">{{ unit.title }}</option> }
          </select>
          @if (!canReadUnits() || unitsRefused()) {
            <p class="hint">{{ t('contracts.unitsRefused', 'Your account cannot read the unit list, so there is no unit to choose here. A workspace admin can switch the listings screen on for you.') }}</p>
          }
        </div>
        <div class="grid__cell">
          <label class="label" for="contract-lead">{{ t('contracts.enquiry', 'Enquiry (optional)') }}</label>
          <select id="contract-lead" class="select" [value]="form().leadId" (change)="set('leadId', value($event))">
            <option value="">{{ t('contracts.noEnquiry', 'Not from an enquiry') }}</option>
            @for (lead of leads(); track lead.id) { <option [value]="lead.id">{{ lead.name }}</option> }
          </select>
          @if (!canReadLeads() || leadsRefused()) {
            <p class="hint">{{ t('contracts.leadsRefused', 'Your account cannot read the enquiry list, so this contract cannot be linked to one. A workspace admin can switch the enquiries screen on for you.') }}</p>
          }
        </div>
      </div>

      <h2 class="group">{{ t('contracts.seller', 'Seller or landlord') }}</h2>
      <div class="grid">
        <div class="grid__cell"><nx-field [label]="t('contracts.name', 'Name')" [required]="true" [error]="errors()['sellerName']"
          [value]="form().sellerName" (valueChange)="set('sellerName', $event)" /></div>
        <div class="grid__cell"><nx-field [label]="t('contracts.identifier', 'Registration or ID')"
          [value]="form().sellerIdentifier" (valueChange)="set('sellerIdentifier', $event)" /></div>
        <div class="grid__cell"><nx-field [label]="t('contracts.address', 'Address')"
          [value]="form().sellerAddress" (valueChange)="set('sellerAddress', $event)" /></div>
        <div class="grid__cell"><nx-field [label]="t('contracts.representative', 'Representative')"
          [value]="form().sellerRepresentative" (valueChange)="set('sellerRepresentative', $event)" /></div>
      </div>

      <h2 class="group">{{ t('contracts.buyer', 'Buyer or tenant') }}</h2>
      <div class="grid">
        <div class="grid__cell"><nx-field [label]="t('contracts.name', 'Name')" [required]="true" [error]="errors()['buyerName']"
          [value]="form().buyerName" (valueChange)="set('buyerName', $event)" /></div>
        <div class="grid__cell"><nx-field [label]="t('contracts.identifier', 'Registration or ID')"
          [value]="form().buyerIdentifier" (valueChange)="set('buyerIdentifier', $event)" /></div>
        <div class="grid__cell"><nx-field [label]="t('contracts.address', 'Address')"
          [value]="form().buyerAddress" (valueChange)="set('buyerAddress', $event)" /></div>
        <div class="grid__cell"><nx-field [label]="t('contracts.phone', 'Phone')" type="tel" [error]="errors()['buyerPhone']"
          [value]="form().buyerPhone" (valueChange)="set('buyerPhone', $event)" /></div>
      </div>

      <h2 class="group">{{ t('contracts.money', 'Amounts and payment') }}</h2>
      <div class="grid">
        <div class="grid__cell"><nx-field [label]="t('contracts.total', 'Total amount')" type="number" [required]="true" [error]="errors()['totalAmount']"
          [value]="form().totalAmount" (valueChange)="set('totalAmount', $event)" /></div>
        <div class="grid__cell"><nx-field [label]="t('contracts.currency', 'Currency')" [value]="form().currency" (valueChange)="set('currency', $event)" /></div>
        <div class="grid__cell"><nx-field [label]="t('contracts.deposit', 'Deposit')" type="number" [error]="errors()['depositAmount']"
          [value]="form().depositAmount" (valueChange)="set('depositAmount', $event)" /></div>
        <div class="grid__cell"><nx-field [label]="t('contracts.installments', 'Number of instalments')" type="number"
          [value]="form().installmentCount" (valueChange)="set('installmentCount', $event)" /></div>
        <div class="grid__cell"><nx-field [label]="t('contracts.installment', 'Amount of each instalment')" type="number"
          [value]="form().installmentAmount" (valueChange)="set('installmentAmount', $event)" /></div>
        <div class="grid__cell grid__cell--wide"><nx-field [label]="t('contracts.terms', 'Payment terms')" type="textarea" [rows]="3"
          [value]="form().paymentTerms" (valueChange)="set('paymentTerms', $event)" /></div>
      </div>

      <h2 class="group">{{ t('contracts.dates', 'Dates') }}</h2>
      <div class="grid">
        <div class="grid__cell"><nx-field [label]="t('contracts.issueDate', 'Issue date')" type="text" [placeholder]="'YYYY-MM-DD'"
          [value]="form().issueDate" (valueChange)="set('issueDate', $event)" /></div>
        <div class="grid__cell"><nx-field [label]="t('contracts.startDate', 'Start date')" type="text" [placeholder]="'YYYY-MM-DD'"
          [value]="form().startDate" (valueChange)="set('startDate', $event)" /></div>
        <div class="grid__cell"><nx-field [label]="t('contracts.endDate', 'End date')" type="text" [placeholder]="'YYYY-MM-DD'"
          [value]="form().endDate" (valueChange)="set('endDate', $event)" /></div>
      </div>

      <div class="actions">
        <nx-button size="lg" [busy]="saving()" (pressed)="save()">{{ t('contracts.save', 'Save contract') }}</nx-button>
        @if (!isNew()) {
          <nx-button size="md" variant="outline" (pressed)="print()">{{ t('contracts.print', 'Print') }}</nx-button>
          <nx-button size="md" variant="outline" [busy]="exporting()" (pressed)="exportPdf()">{{ t('contracts.pdf', 'Download PDF') }}</nx-button>
          <nx-button size="md" variant="ghost" [busy]="deleting()" (pressed)="remove()">{{ t('contracts.delete', 'Delete') }}</nx-button>
        }
      </div>
    </nx-section>
  `,
  styleUrl: './admin-contract-editor.page.scss'
})
export class AdminContractEditorPage implements OnInit {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);
  private readonly language = inject(LanguageService);
  private readonly permissions = inject(PermissionsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);

  readonly detail = signal<ContractDetail | null>(null);
  readonly units = signal<UnitOption[]>([]);
  /** True when the list was refused rather than empty: the picker says so instead of pretending. */
  readonly unitsRefused = signal(false);
  readonly leads = signal<LeadOption[]>([]);
  readonly leadsRefused = signal(false);
  readonly errors = signal<Record<string, string>>({});
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly saving = signal(false);
  readonly exporting = signal(false);
  readonly deleting = signal(false);

  readonly id = signal<string | null>(null);
  readonly isNew = computed(() => this.id() === null);

  readonly form = signal<ContractForm>({
    referenceNumber: '', type: 'sale', status: 'draft', propertyId: '', leadId: '',
    sellerName: '', sellerIdentifier: '', sellerAddress: '', sellerRepresentative: '',
    buyerName: '', buyerIdentifier: '', buyerAddress: '', buyerPhone: '',
    totalAmount: '', currency: 'EGP', depositAmount: '', installmentCount: '', installmentAmount: '',
    paymentTerms: '', issueDate: new Date().toISOString().slice(0, 10), startDate: '', endDate: ''
  });

  /** Whether this reader may read the unit list and the enquiry list at all. */
  readonly canReadUnits = computed(() => this.permissions.can('GET', '/api/admin/properties'));
  readonly canReadLeads = computed(() => this.permissions.can('GET', '/api/admin/leads'));

  async ngOnInit(): Promise<void> {
    if (!this.auth.user()) await this.auth.restore();
    this.id.set(this.route.snapshot.paramMap.get('id'));

    // Both admin lists answer with a page: { items, page, pageSize, total }. Reading them as bare arrays leaves the
    // unit dropdown empty, which is how a contract ends up saved against no unit at all.
    //
    // Both are also lists a role may not read: a broker may write a contract and may not read the unit list, so the
    // call used to come back 403 and the screen drew an empty picker over the refusal - a control nobody could fill,
    // saying nothing about why. Ask first, and say what is missing when the answer is no.
    if (this.canReadUnits()) {
      try {
        const units = await firstValueFrom(this.api.get<{ items: { id: string; title: string }[] }>('/api/admin/properties', { pageSize: 100 }));
        this.units.set(AdminContractEditorPage.rows(units).map(unit => ({ id: unit.id, title: unit.title })));
      } catch { this.unitsRefused.set(true); }
    }

    if (this.canReadLeads()) {
      try {
        const leads = await firstValueFrom(this.api.get<{ items: { id: string; name: string }[] }>('/api/admin/leads', { pageSize: 100 }));
        this.leads.set(AdminContractEditorPage.rows(leads).map(lead => ({ id: lead.id, name: lead.name })));
      } catch { this.leadsRefused.set(true); }
    }

    if (this.id()) await this.load(this.id()!);
  }

  /** A list route answers with a page on some screens and a bare array on others; both are read here. */
  private static rows<T>(response: T[] | { items: T[] }): T[] {
    return Array.isArray(response) ? response : (response?.items ?? []);
  }

  t(key: string, fallback: string): string { return this.language.t(key, fallback); }

  value(event: Event): string { return (event.target as HTMLSelectElement).value; }

  setType(value: string): void { this.set('type', value === 'rent' || value === 'commercial' ? value : 'sale'); }

  setStatus(value: string): void {
    const allowed: ContractStatus[] = ['draft', 'issued', 'signed', 'cancelled'];
    if (allowed.includes(value as ContractStatus)) this.set('status', value as ContractStatus);
  }

  set<K extends keyof ContractForm>(key: K, value: ContractForm[K]): void {
    this.form.update(current => ({ ...current, [key]: value }));
    if (this.errors()[key as string]) this.errors.update(current => { const next = { ...current }; delete next[key as string]; return next; });
  }

  private async load(id: string): Promise<void> {
    try {
      const contract = await firstValueFrom(this.api.get<ContractDetail>(`/api/admin/contracts/${id}`));
      this.detail.set(contract);
      this.form.set({
        referenceNumber: contract.referenceNumber, type: contract.type, status: contract.status,
        propertyId: contract.propertyId, leadId: contract.leadId ?? '',
        sellerName: contract.sellerName, sellerIdentifier: contract.sellerIdentifier ?? '',
        sellerAddress: contract.sellerAddress ?? '', sellerRepresentative: contract.sellerRepresentative ?? '',
        buyerName: contract.buyerName, buyerIdentifier: contract.buyerIdentifier ?? '',
        buyerAddress: contract.buyerAddress ?? '', buyerPhone: contract.buyerPhone ?? '',
        totalAmount: String(contract.totalAmount), currency: contract.currency,
        depositAmount: contract.depositAmount === null ? '' : String(contract.depositAmount),
        installmentCount: contract.installmentCount === null ? '' : String(contract.installmentCount),
        installmentAmount: contract.installmentAmount === null ? '' : String(contract.installmentAmount),
        paymentTerms: contract.paymentTerms ?? '', issueDate: contract.issueDate,
        startDate: contract.startDate ?? '', endDate: contract.endDate ?? ''
      });
    } catch {
      this.error.set(this.t('contracts.loadOne', 'That contract did not load. It may belong to somebody else.'));
    }
  }

  private payload(): Record<string, unknown> {
    const form = this.form();
    const number = (value: string) => (value.trim() === '' ? null : Number(value));
    return {
      propertyId: form.propertyId,
      type: form.type,
      status: form.status,
      referenceNumber: form.referenceNumber.trim() === '' ? null : form.referenceNumber.trim(),
      leadId: form.leadId === '' ? null : form.leadId,
      sellerName: form.sellerName,
      sellerIdentifier: form.sellerIdentifier,
      sellerAddress: form.sellerAddress,
      sellerRepresentative: form.sellerRepresentative,
      buyerName: form.buyerName,
      buyerIdentifier: form.buyerIdentifier,
      buyerAddress: form.buyerAddress,
      buyerPhone: form.buyerPhone,
      totalAmount: number(form.totalAmount) ?? 0,
      currency: form.currency,
      depositAmount: number(form.depositAmount),
      installmentCount: number(form.installmentCount),
      installmentAmount: number(form.installmentAmount),
      paymentTerms: form.paymentTerms,
      issueDate: form.issueDate,
      startDate: form.startDate === '' ? null : form.startDate,
      endDate: form.endDate === '' ? null : form.endDate,
      ownerId: this.detail()?.ownerId ?? null
    };
  }

  async save(): Promise<void> {
    this.saving.set(true);
    this.error.set(null);
    this.notice.set(null);
    this.errors.set({});
    try {
      const body = this.payload();
      if (this.isNew()) {
        const created = await firstValueFrom(this.api.post<ContractDetail>('/api/admin/contracts', body));
        this.id.set(created.id);
        await this.router.navigateByUrl(`/admin/contracts/${created.id}`, { replaceUrl: true });
        await this.load(created.id);
        this.notice.set(this.t('contracts.saved', 'Saved.'));
      } else {
        const saved = await firstValueFrom(this.api.put<ContractDetail>(`/api/admin/contracts/${this.id()}`, body));
        this.detail.set(saved);
        this.notice.set(this.t('contracts.saved', 'Saved.'));
      }
    } catch (failure) {
      const body = (failure as { error?: { errors?: Record<string, string[]>; detail?: string } })?.error;
      if (body?.errors) {
        const flat: Record<string, string> = {};
        for (const [key, messages] of Object.entries(body.errors)) flat[key] = messages[0];
        this.errors.set(flat);
        this.error.set(this.t('contracts.fixFields', 'Some fields need attention. They are marked below.'));
      } else {
        this.error.set(body?.detail ?? this.t('contracts.saveFailed', 'That save did not go through.'));
      }
    } finally {
      this.saving.set(false);
    }
  }

  print(): void {
    if (this.id()) void this.router.navigate(['/admin/contracts', this.id(), 'print']);
  }

  async exportPdf(): Promise<void> {
    if (!this.id()) return;
    this.exporting.set(true);
    this.error.set(null);
    try {
      const blob = await firstValueFrom(this.api.download(`/api/admin/contracts/${this.id()}/pdf?lang=${this.language.current()}`));
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `${this.form().referenceNumber || 'contract'}-${this.language.current()}.pdf`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      this.error.set(this.t('contracts.pdfFailed', 'The PDF did not come back. Write the contract wording first, then try again.'));
    } finally {
      this.exporting.set(false);
    }
  }

  async remove(): Promise<void> {
    if (!this.id()) return;
    this.deleting.set(true);
    try {
      await firstValueFrom(this.api.delete(`/api/admin/contracts/${this.id()}`));
      await this.router.navigateByUrl('/admin/contracts');
    } catch {
      this.error.set(this.t('contracts.deleteFailed', 'That contract was not deleted.'));
      this.deleting.set(false);
    }
  }
}
