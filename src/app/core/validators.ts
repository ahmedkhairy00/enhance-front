/**
 * One place for the checks every field in the app shares.
 *
 * Two rules shape it, and both came from real listings rather than from theory:
 *
 * 1. Long free text is not a short structured field. A property description, page text, a site's own copy and
 *    anything a visitor writes keep a length cap and a real markup check, and nothing else. A pattern that looks
 *    for SQL keywords refuses "Select from a range of premium finishes", and a pattern that looks for a quote
 *    followed by "or" refuses `The "master" and guest suites both face the pool`. Those are ordinary sentences in
 *    this product, so the keyword checks live on the short structured fields only: a name, a phone, a slug, a
 *    number, a title, a city.
 *
 * 2. A markup check looks for markup, not for a character. A tag, an event handler attribute, a javascript: or
 *    data: URI, an Angular template expression. A bare angle bracket is how people write "under 2 million < 3".
 *
 * The security boundary is the server. This is the layer that stops junk early and hands the person a sentence
 * they can act on, in their own language.
 */

export type FieldKind =
  | 'name'
  | 'email'
  | 'phone'
  | 'slug'
  | 'number'
  | 'shortText'
  | 'freeText'
  | 'html'
  | 'password'
  | 'birthDate'
  | 'nationalId';

export interface FieldIssue {
  /** The dictionary key that carries the sentence, so every language says the same thing in its own words. */
  key: string;
  /** English fallback, used only when the dictionary has no entry for the key. */
  message: string;
}

export interface FieldRules {
  /** Longest value accepted. 0 or omitted means the kind's own default. */
  max?: number;
  min?: number;
  required?: boolean;
}

/** The defaults each kind carries when a field does not say otherwise. */
const LIMITS: Record<FieldKind, { min: number; max: number }> = {
  // The server's NameMax: a name is accepted up to 120 characters there, so a form that stopped at 60 refused a
  // person the API would have taken.
  name: { min: 2, max: 120 },
  email: { min: 5, max: 254 },
  phone: { min: 8, max: 20 },
  slug: { min: 1, max: 120 },
  number: { min: 1, max: 24 },
  shortText: { min: 1, max: 160 },
  freeText: { min: 1, max: 4000 },
  html: { min: 1, max: 20000 },
  password: { min: 8, max: 128 },
  birthDate: { min: 10, max: 10 },
  nationalId: { min: 14, max: 14 }
};

/**
 * Turns every way of hiding a payload back into the characters it hides, before anything is matched: percent
 * escapes, HTML entities (named and numeric), and the unicode and hex escapes a script uses.
 */
export function decodeEscapes(value: string): string {
  let out = value;

  // %3Cscript%3E and double-encoded %253C
  for (let pass = 0; pass < 2; pass++) {
    try {
      const decoded = decodeURIComponent(out.replace(/\+/g, ' '));
      if (decoded === out) break;
      out = decoded;
    } catch {
      break;
    }
  }

  // &#60; &#x3C; &lt; &amp;
  out = out
    .replace(/&#x([0-9a-f]+);?/gi, (_, hex: string) => safeCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);?/g, (_, dec: string) => safeCodePoint(parseInt(dec, 10)))
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&amp;/gi, '&');

  // \u003C \x3C
  out = out
    .replace(/\\u([0-9a-f]{4})/gi, (_, hex: string) => safeCodePoint(parseInt(hex, 16)))
    .replace(/\\x([0-9a-f]{2})/gi, (_, hex: string) => safeCodePoint(parseInt(hex, 16)));

  return out;
}

function safeCodePoint(code: number): string {
  if (!Number.isFinite(code) || code < 0 || code > 0x10ffff) return '';
  try {
    return String.fromCodePoint(code);
  } catch {
    return '';
  }
}

/** A tag, an event handler, a script URI, or an Angular template expression. Nothing else counts as markup. */
export function markupIssue(value: string): FieldIssue | null {
  const text = decodeEscapes(value);

  if (/<\/?[a-z][a-z0-9-]*(\s[^<>]*)?\/?>/i.test(text)) {
    return { key: 'validate.markup', message: 'This field takes plain text, so remove the HTML.' };
  }
  if (/\son[a-z]+\s*=/i.test(text)) {
    return { key: 'validate.markup', message: 'This field takes plain text, so remove the event handler.' };
  }
  if (/(javascript|vbscript)\s*:/i.test(text) || /data\s*:\s*text\/html/i.test(text)) {
    return { key: 'validate.markup', message: 'Links here cannot run code, so remove the script address.' };
  }
  if (/\{\{[\s\S]*\}\}/.test(text)) {
    return { key: 'validate.markup', message: 'This field takes plain text, so remove the template expression.' };
  }
  return null;
}

/**
 * SQL shapes, for short structured fields only. Written to match a statement, not a word: "select" alone is a
 * menu label, and a quotation mark alone is punctuation.
 */
export function sqlIssue(value: string): FieldIssue | null {
  const text = decodeEscapes(value);

  const statement =
    /\b(union\s+(all\s+)?select|select\s+[\s\S]{0,80}?\s+from\s|insert\s+into\s|delete\s+from\s|drop\s+(table|database)\s|update\s+[\s\S]{0,40}?\s+set\s|exec(ute)?\s*\(|xp_cmdshell)\b/i;
  if (statement.test(text)) {
    return { key: 'validate.sql', message: 'This field cannot contain a database statement.' };
  }
  if (/(--|\/\*|\*\/)/.test(text) && /['";]/.test(text)) {
    return { key: 'validate.sql', message: 'This field cannot contain a database statement.' };
  }
  // ' or '1'='1 and its relatives, including the quote-less 1=1 form after a quote.
  if (/['"]\s*(or|and)\s+['"]?\s*\d+\s*['"]?\s*=\s*['"]?\s*\d+/i.test(text) || /['"]\s*;\s*/i.test(text)) {
    return { key: 'validate.sql', message: 'This field cannot contain a database statement.' };
  }
  return null;
}

const NAME = /^[\p{L}\p{M}][\p{L}\p{M}\s'’.-]*$/u;
const PHONE = /^\+?[\d\s()\-.]{7,19}\d$/;
const EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const NUMBER = /^-?\d+(\.\d+)?$/;

/** The one entry point every field calls. Returns the first thing wrong with the value, or null. */
export function validate(kind: FieldKind, raw: string, rules: FieldRules = {}): FieldIssue | null {
  const value = (raw ?? '').toString();
  const trimmed = value.trim();

  if (!trimmed) {
    return rules.required
      ? { key: 'validate.required', message: 'This field is required.' }
      : null;
  }

  const limits = LIMITS[kind];
  const min = rules.min ?? limits.min;
  const max = rules.max ?? limits.max;
  if (trimmed.length < min) {
    return kind === 'password'
      ? { key: 'validate.passwordShort', message: `Use at least ${min} characters.` }
      : { key: 'validate.tooShort', message: `Use at least ${min} characters.` };
  }
  if (value.length > max) {
    return { key: 'validate.tooLong', message: `Use at most ${max} characters.` };
  }

  // A number field is a price, an area or a count: the server refuses a negative price by name, so the form must
  // refuse it too rather than let the person submit and read the refusal back.
  if (kind === 'number' && trimmed.startsWith('-')) {
    return { key: 'validate.negative', message: 'Use a number above zero.' };
  }

  // Markup is never acceptable in a plain-text field, whatever its length. The campaign body is the one field
  // that is deliberately HTML, so it is the one kind that skips this.
  if (kind !== 'html') {
    const markup = markupIssue(value);
    if (markup) return markup;
  }

  // Keyword checks belong to short structured fields only; see the note at the top of the file.
  const structured: FieldKind[] = ['name', 'phone', 'slug', 'number', 'shortText', 'email', 'nationalId'];
  if (structured.includes(kind)) {
    const sql = sqlIssue(value);
    if (sql) return sql;
  }

  switch (kind) {
    case 'name':
      return NAME.test(trimmed)
        ? null
        : { key: 'validate.name', message: 'Use letters, spaces, a hyphen or an apostrophe. No digits.' };
    case 'email':
      return EMAIL.test(trimmed) ? null : { key: 'validate.email', message: 'Enter an email address like name@example.com.' };
    case 'phone':
      return PHONE.test(trimmed) ? null : { key: 'validate.phone', message: 'Enter a phone number with 8 to 15 digits.' };
    case 'slug':
      return SLUG.test(trimmed)
        ? null
        : { key: 'validate.slug', message: 'Use lower-case letters, numbers and single hyphens, like sea-view-duplex.' };
    case 'number': {
      // 1,500,000 and 1 500 000 are how people write a price; the separators are not part of the number.
      const numeric = trimmed.replace(/[,\s]/g, '');
      return NUMBER.test(numeric) ? null : { key: 'validate.number', message: 'Enter a number.' };
    }
    case 'nationalId':
      return /^\d{14}$/.test(trimmed)
        ? null
        : { key: 'validate.nationalId', message: 'Enter the 14 digits of the national identity number.' };
    case 'birthDate': {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
        return { key: 'validate.birthDate', message: 'Enter the date as year-month-day, like 1994-01-17.' };
      }
      const date = new Date(`${trimmed}T00:00:00Z`);
      if (Number.isNaN(date.getTime())) {
        return { key: 'validate.birthDate', message: 'Enter the date as year-month-day, like 1994-01-17.' };
      }
      const now = new Date();
      if (date.getTime() > now.getTime()) {
        return { key: 'validate.birthDateFuture', message: 'A birth date cannot be in the future.' };
      }
      const age = (now.getTime() - date.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
      if (age < 18 || age > 120) {
        return { key: 'validate.birthDateRange', message: 'Enter a birth date for a person aged 18 to 120.' };
      }
      return null;
    }
    case 'password': {
      const limitsPassword = LIMITS.password;
      if (trimmed.length < limitsPassword.min) {
        return { key: 'validate.passwordShort', message: `Use at least ${limitsPassword.min} characters.` };
      }
      if (!/\d/.test(value)) {
        return { key: 'validate.passwordNumber', message: 'Include at least one number.' };
      }
      return null;
    }
    default:
      return null;
  }
}

/** The sentence a person reads for a failed check, from the dictionary, in the language they are reading. */
export function messageFor(issue: FieldIssue, t: (key: string, fallback: string) => string): string {
  return t(issue.key, issue.message);
}
