import { describe, expect, it } from 'vitest';
import { decodeEscapes, markupIssue, sqlIssue, validate } from './validators';

/**
 * The passing cases matter as much as the failing ones: a validator that refuses a real listing is a bug in the
 * product. Every sentence below is the kind of thing this app actually stores.
 */

const ORDINARY = {
  descriptions: [
    'Select from a range of premium finishes, from brushed oak to honed marble.',
    'The "master" and guest suites both face the pool, and the kitchen opens onto the terrace.',
    'A three-bedroom apartment under 3 < 4 million EGP, with a private garden and covered parking.',
    'Duplex with a roof terrace, 2 minutes from the corniche. Delivered with air conditioning.',
    'شقة بثلاث غرف نوم وحديقة خاصة، قريبة من الكورنيش، والتسليم بعد ستة أشهر.',
    'فيلا مستقلة في الشيخ زايد، بها مسبح خاص وحديقة واسعة، والمساحة 450 متر مربع.',
    'مكتب إداري مفروش بالكامل في التجمع الخامس، والخدمات متكاملة.',
    'Ground floor with a 60 m2 garden. Pets are welcome, subject to the building rules.',
    'Unit 12B — third floor, elevator, storage room, and a parking space. Price includes the meter.',
    'Luxury is not the chandelier; it is the silence you hear when the windows are closed.'
  ],
  names: ['Ahmed Khairy', 'Sara Mansour', 'Omar El-Fatmy', 'Nour', "Ali O'Neil", 'محمد عبد الرحمن', 'زينب', 'Jean-Luc Picard', 'منى عادل'],
  addresses: ['12 Nile Street, Zamalek', 'فيلا 7، شارع التسعين الشمالي، التجمع الخامس', 'Building 4B, District 2, Sheikh Zayed', 'طريق الأوتوستراد، المعادي'],
  prices: ['1500000', '1,500,000', '980000.50', '12500'],
  titles: ['Sea view duplex in Sheikh Zayed', 'شقة للبيع في المعادي', 'Sea-View Duplex, Phase 2'],
  phones: ['+201124861015', '+20 112 486 1015', '01012345678', '+971 50 123 4567']
};

const HOSTILE = {
  tags: [
    '<script>alert(1)</script>',
    '<img src=x onerror="alert(1)">',
    '<svg onload=alert(1)>',
    'text before <iframe src="https://evil.example"></iframe>',
    '<b>bold</b>'
  ],
  handlers: ['" onmouseover="alert(1)', 'x onerror =alert(1)'],
  uris: ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg=='],
  templates: ['{{constructor.constructor("alert(1)")()}}', 'Hello {{ 7*7 }}'],
  encoded: [
    '%3Cscript%3Ealert(1)%3C/script%3E',
    '&lt;script&gt;alert(1)&lt;/script&gt;',
    '&#60;script&#62;alert(1)&#60;/script&#62;',
    '&#x3C;script&#x3E;alert(1)&#x3C;/script&#x3E;',
    '\\u003Cscript\\u003Ealert(1)\\u003C/script\\u003E',
    '\\x3Cscript\\x3Ealert(1)'
  ],
  sql: ["' or '1'='1", "' OR 1=1 --", "'; DROP TABLE Properties; --", '1 UNION SELECT password FROM Users', 'admin" --']
};

describe('decodeEscapes', () => {
  it('turns every encoding back into the characters it hides', () => {
    for (const payload of HOSTILE.encoded) {
      expect(decodeEscapes(payload).toLowerCase()).toContain('<script>');
    }
  });
});

describe('free text: ordinary copy must pass', () => {
  it('accepts property descriptions that a keyword pattern would refuse', () => {
    for (const text of ORDINARY.descriptions) {
      expect(validate('freeText', text), text).toBeNull();
    }
  });

  it('accepts the same copy through the page text field', () => {
    expect(validate('freeText', 'Select from our portfolio of landmark projects.')).toBeNull();
  });
});

describe('free text: markup must fail', () => {
  it('refuses real tags, handlers, script addresses and template expressions', () => {
    const payloads = [...HOSTILE.tags, ...HOSTILE.handlers, ...HOSTILE.uris, ...HOSTILE.templates, ...HOSTILE.encoded];
    for (const payload of payloads) {
      const issue = validate('freeText', `Nice apartment. ${payload}`);
      expect(issue, payload).not.toBeNull();
      expect(issue?.key, payload).toMatch(/validate\.markup/);
    }
  });

  it('refuses the payload even when it is the whole value', () => {
    for (const payload of HOSTILE.tags) {
      expect(validate('freeText', payload), payload).not.toBeNull();
    }
  });
});

describe('free text: SQL keywords are not a reason to refuse a sentence', () => {
  it('accepts ordinary text that mentions a database word', () => {
    expect(validate('freeText', "Select from our list of available units and drop by the office.")).toBeNull();
    expect(validate('freeText', "We delete from our listings anything that is sold.")).toBeNull();
  });
});

describe('short structured fields', () => {
  it('accepts ordinary names, titles, prices and phones', () => {
    for (const name of ORDINARY.names) expect(validate('name', name), name).toBeNull();
    for (const title of ORDINARY.titles) expect(validate('shortText', title), title).toBeNull();
    for (const price of ORDINARY.prices) expect(validate('number', price), price).toBeNull();
    for (const phone of ORDINARY.phones) expect(validate('phone', phone), phone).toBeNull();
    for (const address of ORDINARY.addresses) expect(validate('shortText', address), address).toBeNull();
  });

  it('refuses SQL shapes and markup in a title or a name', () => {
    for (const payload of HOSTILE.sql) {
      expect(validate('shortText', payload), payload).not.toBeNull();
    }
    expect(validate('shortText', '<script>alert(1)</script>')).not.toBeNull();
    expect(validate('name', 'Ahmed <img src=x onerror=alert(1)>')).not.toBeNull();
  });

  it('refuses digits in a person name and a letter in a price', () => {
    expect(validate('name', 'Ahmed 123')).not.toBeNull();
    expect(validate('number', 'one million')).not.toBeNull();
  });

  it('refuses a slug with capitals or spaces', () => {
    expect(validate('slug', 'Sea View Duplex')).not.toBeNull();
    expect(validate('slug', 'sea-view-duplex')).toBeNull();
  });
});

describe('dates, identity numbers and passwords', () => {
  it('accepts a birth date in the past and refuses a future one', () => {
    expect(validate('birthDate', '1994-01-17')).toBeNull();
    expect(validate('birthDate', '2999-01-01')?.key).toBe('validate.birthDateFuture');
    expect(validate('birthDate', '17/01/1994')?.key).toBe('validate.birthDate');
  });

  it('accepts 14 digits of a national identity number and refuses anything else', () => {
    expect(validate('nationalId', '29401170101234')).toBeNull();
    expect(validate('nationalId', '2940117010123')).not.toBeNull();
    expect(validate('nationalId', '2940117010123a')).not.toBeNull();
  });

  it('keeps the password rule the server enforces', () => {
    expect(validate('password', 'Enhance2026!')).toBeNull();
    expect(validate('password', 'short1')?.key).toBe('validate.passwordShort');
    expect(validate('password', 'noNumbersHere')?.key).toBe('validate.passwordNumber');
  });
});

describe('required and length', () => {
  it('says a required field is empty and lets an optional one through', () => {
    expect(validate('shortText', '   ', { required: true })?.key).toBe('validate.required');
    expect(validate('shortText', '   ')).toBeNull();
  });

  it('refuses a value over the cap and states the cap', () => {
    const issue = validate('shortText', 'x'.repeat(200), { max: 120 });
    expect(issue?.key).toBe('validate.tooLong');
    expect(issue?.message).toContain('120');
  });
});

describe('the campaign body is the one field that is deliberately HTML', () => {
  it('accepts markup there and still caps its length', () => {
    expect(validate('html', '<p>Hello <strong>there</strong></p>')).toBeNull();
    expect(validate('html', `<p>${'x'.repeat(25000)}</p>`)?.key).toBe('validate.tooLong');
  });
});

describe('issue helpers stand on their own', () => {
  it('reports markup and SQL separately', () => {
    expect(markupIssue('<img src=x onerror=alert(1)>')?.key).toBe('validate.markup');
    expect(markupIssue('A flat under 2 < 3 million')).toBeNull();
    expect(sqlIssue("' or '1'='1")?.key).toBe('validate.sql');
    expect(sqlIssue('Select from a range of finishes')).toBeNull();
  });
});
