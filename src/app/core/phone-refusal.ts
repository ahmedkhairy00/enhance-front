/**
 * Turning the API's refusal of a phone number into a sentence in the reader's language.
 *
 * The API answers with an English sentence under errors[field] and, beside it, a stable code with its values under
 * errorCodes[field]. The sentence is written once, in English, on the server; the code is what lets the same refusal
 * read in Arabic or German. So the sentence a person sees is composed here from the code, and the API's own sentence
 * is kept only for a code this build has never heard of, which is the one case where showing something is better
 * than showing nothing.
 *
 * The country is an ISO alpha-2 code, never a name, because the browser already knows every country's name in every
 * language: Intl.DisplayNames supplies it, so there is no second name table to drift.
 */
export interface RefusalCode { code: string; params?: Record<string, unknown>; }

export interface RefusalBody {
  errors?: Record<string, string[]>;
  errorCodes?: Record<string, RefusalCode>;
  detail?: string;
}

export type Translator = (key: string, fallback: string) => string;

/** The refusal that belongs to one field, or null when the API refused nothing about it. */
export function refusalFor(body: RefusalBody | undefined, field: string, t: Translator, locale: string): string | null {
  if (!body) return null;
  const errors = body.errors ?? {};
  const key = Object.keys(errors).find(name => name.toLowerCase() === field.toLowerCase());
  const coded = Object.keys(body.errorCodes ?? {}).find(name => name.toLowerCase() === field.toLowerCase());
  const entry = coded ? body.errorCodes![coded] : undefined;
  const sentence = key ? (errors[key] ?? [])[0] ?? '' : '';

  if (entry?.code) {
    const composed = compose(entry, t, locale);
    if (composed) return composed;
    // A code this build does not know: show the API's own sentence rather than an empty field.
    return sentence || null;
  }
  // No code at all, which is how every other field in the API answers today.
  return sentence || null;
}

function compose(entry: RefusalCode, t: Translator, locale: string): string | null {
  const p = entry.params ?? {};
  const country = countryName(p['country'], locale);
  const dial = str(p['dialCode']);
  const expected = lengths(p['expected'], t);
  const actual = str(p['actual']);

  switch (entry.code) {
    case 'no_country_code':
      return t('phone.err.noCountryCode', 'Add the country code, for example +20 100 000 0000.');
    case 'not_a_number':
      return t('phone.err.notANumber', 'That is not a phone number. Use digits only.');
    case 'bad_length':
      return fill(t('phone.err.badLength', 'A phone number has {min} to {max} digits.'),
        { min: str(p['min']), max: str(p['max']) });
    case 'wrong_length':
      return fill(t('phone.err.wrongLength', 'After {dialCode} a number in {country} has {expected} digits, and this one has {actual}.'),
        { dialCode: dial, country, expected, actual });
    case 'wrong_country':
      return fill(t('phone.err.wrongCountry', 'This number is not in {country}. Check the country or the number.'),
        { country });
    case 'unknown_country':
      return fill(t('phone.err.unknownCountry', 'We do not know the country {country} yet.'), { country });
    default:
      return null;
  }
}

/** "9" for Saudi, "9 or 10" for Egypt, joined with the reader's own word for "or". */
function lengths(value: unknown, t: Translator): string {
  const list = Array.isArray(value) ? value.map(v => str(v)).filter(Boolean) : [];
  if (!list.length) return '';
  if (list.length === 1) return list[0];
  const or = t('phone.or', 'or');
  return list.slice(0, -1).join(', ') + ' ' + or + ' ' + list[list.length - 1];
}

function countryName(iso: unknown, locale: string): string {
  const code = str(iso);
  if (!code) return '';
  try { return new Intl.DisplayNames([locale], { type: 'region' }).of(code) ?? code; } catch { return code; }
}

function str(value: unknown): string {
  if (value === null || value === undefined) return '';
  return String(value);
}

function fill(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (whole, name: string) => values[name] ?? whole);
}
