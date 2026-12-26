export const PROPERTY_TYPES = ['Apartment', 'Villa', 'Penthouse', 'Townhouse', 'Duplex', 'Office', 'Chalet'];
export const LISTING_STATUSES = ['draft', 'available', 'reserved', 'sold', 'offplan'];
/** The categories the API stores, exactly as it spells them. It rejects anything else with a 400 naming these. */
export const UNIT_CATEGORIES = ['apartment', 'villa', 'townhouse', 'duplex', 'penthouse', 'ground-floor-with-garden', 'chalet', 'administrative-office', 'commercial', 'land'];

export interface Language { code: string; name: string; nativeName: string; isRtl: boolean; isDefault: boolean }

export interface NavItem { id: string; label: string; url: string }

export interface SectionItem {
  id: string; title?: string | null; body?: string | null; label?: string | null;
  value?: string | null; icon?: string | null; imageUrl?: string | null; url?: string | null;
}

export type SectionKind =
  | 'hero' | 'featuredproperties' | 'categories' | 'offering' | 'stats'
  | 'testimonials' | 'cta' | 'contact' | 'projects' | 'richtext' | 'gallery' | 'team'
  /* The two layouts the platform page draws full-bleed. They are kinds on the platform page, not on a tenant's home
     page, and they are here so a block that arrives with one of them is typed rather than falling back to a string. */
  | 'showcase' | 'pinned';

export interface Section {
  id: string; key: string; kind: SectionKind; eyebrow?: string | null; title: string;
  subtitle?: string | null; body?: string | null; imageUrl?: string | null;
  actionLabel?: string | null; actionUrl?: string | null; items: SectionItem[];
  dataJson?: string | null;
  secondaryLabel?: string | null;
}

export interface SitePage { id: string; slug: string; title: string; metaDescription?: string | null; sections: Section[] }

export interface SiteContent {
  language: string; isRtl: boolean; defaultLanguage: string; languages: Language[];
  settings: Record<string, string>; navigation: NavItem[]; pages: SitePage[];
  strings?: Record<string, string>;
}

/**
 * The site's frame without its page documents. The landing page used to download every published page to render one
 * of them, so the frame comes on its own and the page the address needs is fetched separately. `hasPages` travels
 * with it because the menu decides from it whether its labels are the workspace's own.
 */
/**
 * What the app holds once the frame has arrived: the frame itself, plus the one page document this address renders.
 * A type rather than an interface on purpose - the contracts check compares every interface in this file with the
 * server's record of the same name, and this shape is not a server response: it is the frame and a page put together
 * in the browser.
 */
export type SiteState = SiteSummary & { pages: SitePage[] };

export interface SiteSummary {
  language: string; isRtl: boolean; defaultLanguage: string; languages: Language[];
  settings: Record<string, string>; navigation: NavItem[]; strings?: Record<string, string>;
  hasPages: boolean;
}

export interface SiteSetting { key: string; value: string; group: string }

export interface NavAdmin { id: string; label: string; url: string; sortOrder: number; isPublished: boolean }

export interface MediaVariant { label: string; width: number; height: number; url: string; contentType: string }

export interface Media {
  id: string; kind: 'image' | 'video'; status: string; url: string | null; posterUrl: string | null;
  lqip: string | null; width: number | null; height: number | null; durationSeconds: number | null;
  isCover: boolean; error: string | null; variants: MediaVariant[];
}

export interface PropertySummary {
  id: string; slug: string; title: string; excerpt: string | null; type: string; status: string;
  price: number; currency: string; bedrooms: number; bathrooms: number; areaSqm: number;
  city: string; district: string; isFeatured: boolean; coverUrl: string | null;
  coverLqip: string | null; projectName: string | null; mediaCount: number;
  category: string | null;
}

export interface PropertyDetail extends PropertySummary {
  description: string | null; parkingSpaces: number | null; floor: number | null; address: string | null;
  latitude: number | null; longitude: number | null; isPublished: boolean; projectId: string | null;
  projectSlug: string | null; agentId: string | null; agentName: string | null;
  features: string[]; media: Media[]; createdAt: string; updatedAt: string;
}

/**
 * The back office list. It carries two facts the public summary leaves out: whether a unit is published, and the
 * project id, so the list can filter by project instead of matching on a name two projects could share.
 */
export interface PropertyAdminSummary {
  id: string; slug: string; title: string; excerpt: string | null; type: string; status: string;
  price: number; currency: string; bedrooms: number; bathrooms: number; areaSqm: number;
  city: string; district: string; isFeatured: boolean; coverUrl: string | null;
  coverLqip: string | null; projectName: string | null; mediaCount: number;
  projectId: string | null; isPublished: boolean; category: string | null;
  isVip?: boolean;
}

/** Exactly the body POST and PUT /api/admin/properties take, so the form cannot invent a field. */
export interface PropertyUpsert {
  title: string; description: string | null; type: string; status: string; price: number; currency: string;
  bedrooms: number; bathrooms: number; areaSqm: number; parkingSpaces: number | null; floor: number | null;
  city: string; district: string; address: string | null; latitude: number | null; longitude: number | null;
  projectId: string | null; agentId: string | null; isPublished: boolean; isFeatured: boolean;
  features: string[] | null; slug: string | null; category?: string | null; unitId?: string | null;
}

export interface PagedResult<T> { items: T[]; page: number; pageSize: number; total: number; totalPages: number }

export interface ProjectSummary {
  id: string; slug: string; name: string; description: string | null; city: string; district: string;
  status: string; completionDate: string | null; isFeatured: boolean; coverUrl: string | null;
  coverLqip: string | null; propertyCount: number;
  developerId: string | null; developerName: string | null; developerSlug: string | null;
}

export interface ProjectDetail extends ProjectSummary {
  developer: string | null; isPublished: boolean; media: Media[];
  properties: { id: string; slug: string; title: string; price: number; currency: string; bedrooms: number; areaSqm: number; coverUrl: string | null }[];
  updatedAt: string;
}

export interface RoutingRow {
  ownerId: string; name: string; email: string; openLeads: number; overdue: number;
  closedThisMonth: number; lastAssignedAt: string | null;
}

export interface AdminUser {
  id: string; email: string; fullName: string; jobTitle: string | null; isActive: boolean;
  roles: string[]; roleLabels?: string[]; createdAt: string; avatarUrl: string | null;
  teamId?: string | null; teamName?: string | null;
}

export interface AdminOverview {
  properties: number; publishedProperties: number; projects: number; leads: number; newLeads: number;
  users: number; activeUsers: number; mediaAssets: number; storageBytes: number; campaigns: number;
  translations: number; tenant: string; tenants: number;
  scope?: string;
}

export interface AssistantContext {
  budget?: number | null; currency?: string | null; location?: string | null; beds?: number | null;
  readiness?: string | null; preferredPropertyTitle?: string | null; transcript?: string[] | null;
}

export interface Lead {
  id: string; name: string; email: string; phone: string | null; message: string | null; status: string;
  source: string | null; propertyId: string | null; propertyTitle: string | null; createdAt: string;
  ownerId: string | null; ownerName: string | null; nextStep: string | null; nextStepDueAt: string | null;
  routingReason: string | null; followUpCount: number; isOverdue: boolean;
  assistantContext?: AssistantContext | null;
  isVip?: boolean;
  assignedAt?: string | null;
  /** Who last put this enquiry on the desk it is on. Null on rows written before the move was recorded. */
  lastMovedByName?: string | null;
  /** Who held it before the last move, as the server sends it. Null when the row has not changed hands. */
  previousOwnerName?: string | null;
}

/** One person an enquiry can be handed to, as the API answers: the roles that can hold one, and their load. */
export interface AssignablePerson { id: string; name: string; email: string; role: string; openEnquiries: number }

export interface Campaign {
  id: string; name: string; subject: string; audience: string; status: string; totalCount: number;
  sentCount: number; failedCount: number; skippedCount: number; blockCount?: number;
  preheader?: string | null; audienceRole?: string | null; createdAt: string;
  startedAt: string | null; completedAt: string | null;
  /** The teams the campaign is addressed to. Empty is the whole workspace, which is what a campaign always meant. */
  teamIds: string[]; teamNames: string[];
  /** Why it ended the way it did, when the reason is not the send itself - teams that were gone before it went out. */
  statusReason: string | null;
}

/** The workspace the session is signed into. A server one commit behind sends none, so it is optional. */
export interface WorkspaceRef { id: string; name: string; slug: string }

export interface SessionUser { id: string; email: string; fullName: string; jobTitle: string | null; isActive: boolean; roles: string[]; roleLabels?: string[]; createdAt: string; tenant?: WorkspaceRef | null; avatarUrl?: string | null }
export interface Session { token: string; expiresAt: string; user: SessionUser }

export interface ComponentState {
  key: string; label: string; group: string; description: string; visible: boolean; source: string;
}

export interface LimitState { key: string; label: string; limit: number; used: number; isReached: boolean }
export interface PlanFeatureLine { label: string; isIncluded: boolean }
export interface Entitlement {
  planCode: string; planName: string; status: string; currency: string; amount: number;
  trialEndsAt: string | null; renewsAt: string | null; isReadOnly: boolean;
  allowsCampaigns: boolean; allowsCustomDomain: boolean;
  limits: LimitState[]; features: PlanFeatureLine[];
}

export interface ReportKpi { key: string; label: string; value: string; hint: string | null }
export interface PropertyPerformance {
  id: string; title: string; city: string; status: string; price: number; currency: string;
  leads: number; closedLeads: number; agent: string | null;
}
export interface UserPerformance {
  id: string; name: string; email: string | null; role: string; properties: number; projects: number;
  leads: number; closedLeads: number; closedValue: number; score: number;
}
export interface MonthPoint { month: string; leads: number; closed: number; closedValue: number }
export interface StatusCount { status: string; count: number }
/** One bucket of the period series: a day (yyyy-MM-dd), an ISO week (yyyy-Www) or a month (yyyy-MM). */
export interface SeriesPoint { period: string; leads: number; closed: number; closedValue: number }
/** The same figures at three grains. Every bucket in the window is present, empty or not, so a gap is a real zero. */
export interface ReportSeries { daily: SeriesPoint[]; weekly: SeriesPoint[]; monthly: SeriesPoint[] }
/** One team against the others. Empty for a caller who does not read the whole workspace. */
export interface TeamComparison { id: string; name: string | null; manager: string | null; units: number; leads: number; closed: number; closedValue: number }

export interface Reports {
  kpis: ReportKpi[]; bestSelling: PropertyPerformance[]; worstSelling: PropertyPerformance[];
  topUsers: UserPerformance[]; leaderboard: UserPerformance[]; monthly: MonthPoint[]; leadsByStatus: StatusCount[];
  map: MapPoint[];
  series?: ReportSeries | null; teams?: TeamComparison[] | null;
  scope?: string;
}

export interface MapPoint {
  id: string; kind: string; name: string; city: string; district: string | null; slug: string;
  lat: number; lng: number; isExact: boolean; status: string; price: number; currency: string;
}

export interface MatchItem {
  propertyId: string; title: string; type: string; price: number; currency: string; bedrooms: number; areaSqm: number;
  city: string; district: string; projectId: string | null; projectName: string | null; projectOwnerName: string | null;
  deliveryDate: string | null; status: string;
}

export interface MatchLocation { city: string; count: number; from: number; to: number }

export interface MatchResult {
  location: string | null; budget: number | null; locations: MatchLocation[];
  matches: MatchItem[]; nearest: MatchItem | null; nearestGapPercent: number | null; note: string | null;
}

export interface ProjectAdmin {
  id: string; slug: string; name: string; description: string | null; city: string; district: string;
  developer: string | null; status: string; isPublished: boolean; isFeatured: boolean;
  completionDate: string | null; propertyCount: number; approvalReference: string | null;
  approvalAuthority: string | null; isAdvertisable: boolean; notAdvertisableReason: string | null;
  latitude: number | null; longitude: number | null; imageUrl: string | null;
  developerId: string | null; developerSlug: string | null;
  isVip?: boolean;
}

export interface DeveloperAdmin {
  id: string; slug: string; name: string; projectCount?: number;
}

export interface MissingTranslation { namespace: string; entityKey: string; field: string; defaultValue: string }

export interface ViewingSlot { startsAt: string; localTime: string; available: boolean }
export interface ViewingAvailability { timeZone: string; slotMinutes: number; slots: ViewingSlot[] }

export interface Viewing {
  id: string; propertyId: string; propertyTitle: string; propertySlug: string | null;
  name: string; email: string; phone: string | null; notes: string | null;
  startsAt: string; endsAt: string; durationMinutes: number; status: string;
  ownerId: string | null; ownerName: string | null; statusReason: string | null;
  createdAt: string; leadId: string | null;
}

export interface SalesCustomer {
  leadId: string; name: string; email: string; phone: string | null; status: string;
  nextStep: string | null; nextStepDueAt: string | null; isOverdue: boolean;
  propertyTitle: string | null; createdAt: string;
}

export interface SalesWorkspace {
  userId: string; name: string; avatarUrl: string | null; role: string;
  todayViewings: number; upcomingViewings: number; openCustomers: number;
  overdueFollowUps: number; unassignedViewings: number;
  today: Viewing[]; upcoming: Viewing[]; customers: SalesCustomer[];
}

export type ContractStatus = 'draft' | 'issued' | 'signed' | 'cancelled';
export type ContractType = 'sale' | 'rent' | 'commercial';

/** One row on the contracts list: enough to find the contract, not enough to print it. */
export interface ContractSummary {
  id: string; referenceNumber: string; type: ContractType; status: ContractStatus;
  propertyId: string; unitTitle: string; projectName: string | null;
  buyerName: string; totalAmount: number; currency: string;
  issueDate: string; startDate: string | null; endDate: string | null;
  ownerId: string | null; ownerName: string | null; createdByName: string | null;
  version: number; documentCount: number; updatedAt: string;
}

/** A frozen render: the wording with the record's values in it, as it was the day it was printed. */
export interface ContractDocument {
  id: string; contractId: string; referenceNumber: string; languageCode: string;
  direction: 'ltr' | 'rtl'; contractVersion: number; title: string; body: string; lines: string[];
  sheet: ContractLine[]; createdAt: string; createdByName: string | null;
}

/** One line of the frozen copy, in the direction its own words call for. */
export interface ContractLine { direction: 'ltr' | 'rtl'; parts: ContractLinePart[] }

/** A piece of a line: the workspace's own words, or one value the render dropped in. */
export interface ContractLinePart { text: string; isValue: boolean }

export interface ContractDetail extends ContractSummary {
  unitSlug: string | null; leadId: string | null; leadName: string | null;
  sellerName: string; sellerIdentifier: string | null; sellerAddress: string | null; sellerRepresentative: string | null;
  buyerIdentifier: string | null; buyerAddress: string | null; buyerPhone: string | null;
  depositAmount: number | null; installmentCount: number | null; installmentAmount: number | null;
  paymentTerms: string | null; createdAt: string;
  canEdit: boolean; canAssign: boolean; documents: ContractDocument[];
}

export interface ContractTemplate {
  type: ContractType; languageCode: string; direction: 'ltr' | 'rtl'; body: string;
  updatedAt: string | null; updatedByName: string | null; unknownPlaceholders: string[];
}

/** One row of the wording shelf: a type and a language, how long its body is, and when it was last saved. */
export interface ContractTemplateRow {
  type: ContractType; languageCode: string; length: number;
  updatedAt: string | null; updatedByName: string | null;
}

export interface ContractPlaceholder { key: string; label: string; sample: string }
export interface ContractPlaceholders { language: string; direction: string; note: string; items: ContractPlaceholder[]; sheet: string }

export interface DeletedRecord {
  kind: 'project' | 'property' | 'lead' | 'user' | 'contract';
  id: string; label: string; reference: string;
  deletedAt: string | null; deletedByUserId: string | null; deletedBy: string | null; deletedReason: string | null;
}

/**
 * A person on the public site's team block, from /api/content/team. Named for where it comes from, because the
 * backend has a second TeamMember for the teams feature (id, email, roles) that the front does not read yet.
 */
export interface ContentTeamMember { fullName: string; jobTitle?: string | null; avatarUrl?: string | null }

/** One person whose appointments the calendar can show, with how many of them fall inside the range. */
export interface AppointmentBroker { id: string; name: string; avatarUrl: string | null; role: string; count: number }

/** One day of the grid. A day with nothing on it is sent too, so the screen never has to guess at a gap. */
export interface AppointmentDay { date: string; appointments: Viewing[] }

/**
 * A whole calendar screen in one answer. `brokerId` is the scope the server actually applied; it is left out of the
 * payload when the answer covers everyone, so a screen reads a missing value as "the whole team".
 */
export interface AppointmentCalendar {
  timeZone: string; from: string; to: string; viewerId: string; canSeeEveryone: boolean;
  brokerId?: string | null; unassigned: number; total: number;
  brokers: AppointmentBroker[]; days: AppointmentDay[];
}
