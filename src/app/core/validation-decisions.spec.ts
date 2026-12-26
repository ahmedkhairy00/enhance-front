import { describe, expect, it } from 'vitest';
import { validate } from './validators';

/**
 * The client's decisions against the server's, on the same inputs.
 *
 * Every case here is also a case in the API's own boundary table (ValidationBoundaryTests on the backend), and the
 * expected answer is the server's. The rule values cannot differ - check-validation-parity.mjs fails the build if the
 * frontend's copies drift from RuleSet - so what this spec adds is that the function the forms actually call reaches
 * the same decision on the same input. A field validated with the wrong kind, or a limit read from the wrong place,
 * shows up here and nowhere else.
 */
const accepts = (kind: Parameters<typeof validate>[0], value: string, rules = {}) =>
  validate(kind, value, rules) === null;

describe('the enquiry form decisions match the server', () => {
  it('takes a name of two characters and refuses one of them', () => {
    expect(accepts('name', 'Al')).toBe(true);
    expect(accepts('name', 'A')).toBe(false);
  });

  it('takes a name at the server maximum and refuses one above it', () => {
    // The server accepts 120 and refuses 121; the frontend used to stop at 60.
    expect(accepts('name', 'a'.repeat(120))).toBe(true);
    expect(accepts('name', 'a'.repeat(121))).toBe(false);
  });

  it('refuses an empty name only when the field is required', () => {
    expect(accepts('name', '   ', { required: true })).toBe(false);
    expect(accepts('name', '   ')).toBe(true);
  });

  it('takes an Arabic name', () => {
    expect(accepts('name', 'أحمد خيري')).toBe(true);
  });

  it('refuses an address with no at sign or no domain dot', () => {
    expect(accepts('email', 'not-an-email')).toBe(false);
    expect(accepts('email', 'ali@example')).toBe(false);
    expect(accepts('email', 'ali@example.com')).toBe(true);
  });

  it('takes an international phone and refuses three digits', () => {
    expect(accepts('phone', '+201000000000')).toBe(true);
    expect(accepts('phone', '123')).toBe(false);
  });

  it('refuses a negative price and takes a positive one', () => {
    expect(accepts('number', '-1')).toBe(false);
    expect(accepts('number', '1')).toBe(true);
  });

  it('refuses a slug with spaces, because the server would rewrite it rather than store it', () => {
    // The server normalises a submitted slug; the form asks for one that needs no rewriting so the address a person
    // sees is the address they typed.
    expect(accepts('slug', 'hello-world')).toBe(true);
    expect(accepts('slug', 'Hello World')).toBe(false);
  });
});
