/** The platform page as the console and the public read carry it. One shape on a block and on an item. */
export type MediaType = 'image' | 'video' | null;

export interface PageMedia {
  type: MediaType;
  url: string | null;
  posterUrl: string | null;
}

/** The words a block or an item carries in one language. Which keys exist depends on the block's kind. */
export type PageText = Record<string, string>;

export interface PageItem {
  id?: string;
  sortOrder?: number;
  media: PageMedia;
  translations: Record<string, PageText>;
}

export interface PageSection {
  id: string;
  key: string;
  kind: string;
  /** False on a block the page cannot do without, such as the hero. The console greys its remove control out. */
  canRemove?: boolean;
  isVisible: boolean;
  sortOrder?: number;
  media: PageMedia;
  translations: Record<string, PageText>;
  items: PageItem[];
}

export interface ConsolePage {
  slug: string;
  updatedAt: string;
  sections: PageSection[];
  /** The languages this workspace runs, and the one a missing field falls back to. */
  languages?: string[];
  defaultLanguage?: string;
  /**
   * The kinds a block can be, in the order the picker should offer them. Read from the server rather than listed here,
   * so a kind added on the backend shows up in the console without a front change.
   */
  kinds?: string[];
}

/**
 * What adding or removing one block answers. The write counts the page rather than sending it back, so the console
 * reads the page again after an action; `added` names the key the server chose, which is the block to select.
 */
export interface PageAction {
  saved: boolean;
  sections: number;
  total: number;
  updatedAt: string;
  added?: { id: string; key: string; kind: string; sortOrder: number };
  removed?: string;
}

/** What the write takes back: the same page, without the fields the server owns. */
export interface PageWrite {
  slug: string;
  sections: {
    id: string;
    key: string;
    kind: string;
    isVisible: boolean;
    media: PageMedia;
    translations: Record<string, PageText>;
    items: { id?: string; media: PageMedia; translations: Record<string, PageText> }[];
  }[];
}

/**
 * The nine blocks the page is made of, in the order a visitor reads them, with the fields each one carries.
 * A kind outside this list is rendered by the page as plain text, so the console offers it a title and a body only.
 */
export const PAGE_BLOCKS: { key: string; label: string; hint: string; fields: string[]; items: boolean; itemFields?: string[] }[] = [
  { key: 'hero', label: 'The opening slider', hint: 'The picture or video a visitor lands on, the headline over it and the one way in.', fields: ['eyebrow', 'title', 'subtitle', 'body', 'actionLabel', 'actionUrl'], items: true },
  { key: 'gate-gets', label: 'What a brokerage gets', hint: 'The six things the product does for a brokerage, one item each.', fields: ['title', 'body'], items: true },
  { key: 'holds', label: 'What the workspace holds', hint: 'The four records it keeps, one item each.', fields: ['title', 'body'], items: true },
  { key: 'who', label: 'Who it is for', hint: 'The four people it is built for, one item each.', fields: ['title', 'body'], items: true },
  { key: 'day', label: 'A day with it', hint: 'What a working day looks like inside it.', fields: ['title', 'body'], items: true, itemFields: ['label', 'value'] },
  { key: 'evidence', label: 'What the desk looks like', hint: 'The screenshot block. Hidden while it carries no picture.', fields: ['title', 'body'], items: false },
  { key: 'gate-nots', label: 'What it does not do', hint: 'The limits, stated plainly. This block is the reason people trust the rest.', fields: ['title', 'body'], items: true },
  { key: 'price', label: 'The price', hint: 'Empty and hidden until there is a real offer to show. One item per thing the price covers. Nothing is ever generated here.', fields: ['title', 'subtitle', 'body', 'actionLabel', 'actionUrl'], items: true },
  { key: 'close', label: 'The closing call', hint: 'The last thing on the page, and the last way in.', fields: ['title', 'body', 'actionLabel', 'actionUrl'], items: false }
];

export const FIELD_LABELS: Record<string, string> = {
  eyebrow: 'Small line above the title',
  title: 'Title',
  subtitle: 'Line under the title',
  body: 'Body',
  actionLabel: 'Button label',
  actionUrl: 'Button address',
  label: 'Label',
  value: 'Value'
};

/**
 * The fields the API stores on a block and on an item. Anything outside these lists is refused by the write, so the
 * screen offers exactly these and nothing it cannot save.
 */
export const SECTION_FIELDS = ['eyebrow', 'title', 'subtitle', 'body', 'actionLabel', 'actionUrl'];
export const ITEM_FIELDS = ['title', 'body', 'label', 'value'];

export function blockFor(key: string) {
  return PAGE_BLOCKS.find(block => block.key === key) ?? { key, label: key, hint: '', fields: ['title', 'body'], items: false };
}

export function emptyMedia(): PageMedia { return { type: null, url: null, posterUrl: null }; }

/** One block as the public read sends it: only the blocks that are on, in order, in one language. */
export interface PublicPageSection {
  id: string;
  key: string;
  kind: string;
  sortOrder?: number;
  media: PageMedia | null;
  text: PageText;
  items: { id?: string; sortOrder?: number; url?: string | null; media: PageMedia | null; text: PageText }[];
}

export interface PublicPage {
  slug: string;
  updatedAt: string;
  sections: PublicPageSection[];
}
