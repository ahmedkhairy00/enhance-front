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
  /**
   * Where the item points. The server keeps it and writes a missing one as null, so it has to travel with the item on
   * every save: a payload that left it out cleared the link on every item each time the page was saved.
   */
  url?: string | null;
  media: PageMedia;
  translations: Record<string, PageText>;
}

export interface PageSection {
  id: string;
  key: string;
  kind: string;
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
  /**
   * The kinds the write accepts, as the API itself lists them. The console offers exactly these, so a kind the backend
   * adds later appears in the picker without a front-end change, and nothing the console offers can be refused.
   */
  kinds?: string[];
  /** The languages this workspace runs, and the one a missing field falls back to. */
  languages?: string[];
  defaultLanguage?: string;
}

/** A block the server has just created, in its own words: it owns the id and the key. */
export interface AddedBlock { id: string; key: string; kind: string; sortOrder?: number }

/** What replacing the page from a file answers: what the server did, in its own words. */
export interface PageReplaceAnswer {
  saved: boolean;
  sections: number;
  total?: number;
  updatedAt?: string;
  /** Blocks the file carried that the page did not have, with the ids and keys the server gave them. */
  created?: AddedBlock[];
  /** Keys the page had and the file did not carry. These blocks are gone. */
  removedKeys?: string[];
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
export const PAGE_BLOCKS: {
  key: string;
  label: string;
  hint: string;
  fields: string[];
  items: boolean;
  itemFields?: string[];
  /** What an item's field is called on this block, when the plain name would mislead. */
  itemFieldLabels?: Record<string, string>;
  /** What the item's own link is called on this block, and what it is for. */
  itemLink?: { label: string; hint: string };
}[] = [
  {
    key: 'hero', label: 'The opening slider',
    hint: 'The picture or video a visitor lands on, the headline over it and the one way in.',
    fields: ['eyebrow', 'title', 'subtitle', 'body', 'actionLabel', 'actionUrl'],
    items: true,
    // A slide's button is the item's own label and the item's own link, which is what the page reads. The block's
    // actionLabel and actionUrl are the single-slide hero's, used only when the block carries no slides at all.
    itemFields: ['title', 'body', 'label'],
    itemFieldLabels: { label: 'Button label' },
    itemLink: {
      label: "Where the slide's button goes",
      hint: 'A path like /contact, an anchor like #pricing, or a full link. Left empty, the button goes to the sign-up page.'
    }
  },
  { key: 'gate-gets', label: 'What a brokerage gets', hint: 'The six things the product does for a brokerage, one item each.', fields: ['title', 'body'], items: true },
  { key: 'holds', label: 'What the workspace holds', hint: 'The four records it keeps, one item each.', fields: ['title', 'body'], items: true },
  { key: 'who', label: 'Who it is for', hint: 'Two cards: the one-person office, and the company with managers and teams. One item each.', fields: ['title', 'body'], items: true },
  { key: 'day', label: 'A day with it', hint: 'What a working day looks like inside it.', fields: ['title', 'body'], items: true, itemFields: ['label', 'value'] },
  { key: 'evidence', label: 'What the desk looks like', hint: 'The screenshot block. Hidden while it carries no picture.', fields: ['title', 'body'], items: false },
  { key: 'gate-nots', label: 'What it does not do', hint: 'The limits, stated plainly. This block is the reason people trust the rest.', fields: ['title', 'body'], items: true },
  { key: 'price', label: 'The price', hint: 'Empty and hidden until there is a real offer to show. One item per thing the price covers. Nothing is ever generated here.', fields: ['title', 'subtitle', 'body', 'actionLabel', 'actionUrl'], items: true },
  { key: 'close', label: 'The closing call', hint: 'The last thing on the page, and the last way in.', fields: ['eyebrow', 'title', 'body', 'actionLabel', 'actionUrl'], items: false },
  {
    key: 'statement', label: 'A picture that fills the screen',
    hint: 'One full-bleed picture with a line on it. The breath between the opening and the desk.',
    fields: ['title', 'body'], items: true, itemFields: ['title', 'body']
  },
  {
    key: 'catalogue', label: 'The catalogue',
    hint: 'The properties screen, with the line that says what it does. One picture per block.',
    fields: ['eyebrow', 'title', 'body', 'subtitle'], items: false
  },
  {
    key: 'enquiries', label: 'The enquiries',
    hint: 'The desk\'s own screen: one list instead of five inboxes.', fields: ['eyebrow', 'title', 'body', 'subtitle'], items: false
  },
  {
    key: 'diary', label: 'The diary',
    hint: 'The calendar, with the viewings booked on it.', fields: ['eyebrow', 'title', 'body', 'subtitle'], items: false
  },
  {
    key: 'papers', label: 'The papers',
    hint: 'The contract, printed from the same record.', fields: ['eyebrow', 'title', 'body', 'subtitle'], items: false
  },
  { key: 'showcase', label: 'A picture that fills the screen', hint: 'One panel per item: a picture edge to edge with a line on it. A panel with no picture carries only its words.', fields: ['title', 'body'], items: true, itemFields: ['title', 'body'] },
  { key: 'pinned', label: 'A building held still', hint: 'One picture that stays while the lines beside it scroll past.', fields: ['title', 'body'], items: true, itemFields: ['title', 'body'] }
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
  items: { id?: string; sortOrder?: number; url?: string | null; imageUrl?: string | null; media: PageMedia | null; text: PageText }[];
}

export interface PublicPage {
  slug: string;
  updatedAt: string;
  sections: PublicPageSection[];
}
