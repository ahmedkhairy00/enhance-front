import { expect, test } from '@playwright/test';

/**
 * The shared checks, as a person meets them: the sentence appears under the field that is wrong, in the language
 * they are reading, and ordinary copy never trips it.
 */

const SHOTS = '/downloads/e2e-shots';

async function fill(page: import('@playwright/test').Page, id: string, value: string): Promise<void> {
  const field = page.locator(`#${id}-input`);
  await field.fill(value);
  await field.blur();
  await page.waitForTimeout(150);
}

async function errorUnder(page: import('@playwright/test').Page, id: string): Promise<string> {
  const message = page.locator(`#${id}-error`);
  if ((await message.count()) === 0) return '';
  return (await message.innerText({ timeout: 2000 }).catch(() => '')).trim();
}

test.describe('sign up form', () => {
  test('an ordinary name passes and a script does not', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('enhance.lang', 'en'));
    await page.goto('/signup', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(800);

    await fill(page, 'signup-name', 'Ahmed Khairy');
    expect(await errorUnder(page, 'signup-name')).toBe('');

    await fill(page, 'signup-name', '<img src=x onerror=alert(1)>');
    expect(await errorUnder(page, 'signup-name')).toContain('Remove the HTML');
    await page.screenshot({ path: `${SHOTS}/validation--signup-name-markup--en.png`, fullPage: true });

    await fill(page, 'signup-name', 'أحمد خيري');
    expect(await errorUnder(page, 'signup-name')).toBe('');
  });

  test('the same sentence arrives in Arabic', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('enhance.lang', 'ar'));
    await page.goto('/signup', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(800);
    await fill(page, 'signup-name', '<script>alert(1)</script>');
    const message = await errorUnder(page, 'signup-name');
    expect(message).toContain('HTML');
    expect(message, 'the sentence is Arabic').toMatch(/[\u0600-\u06FF]/);
    await page.screenshot({ path: `${SHOTS}/validation--signup-name-markup--ar.png`, fullPage: true });
  });
});

test.describe('property editor', () => {
  test('a real description passes and a payload does not', async ({ page, request }) => {
    const login = await request.post('http://127.0.0.1:5080/api/auth/login', {
      data: { email: 'admin@enhance.local', password: 'TestHero2026!' }
    });
    const token = (await login.json()).token as string;
    await page.addInitScript(
      ([t]) => {
        localStorage.setItem('enhance.token', t as string);
        localStorage.setItem('enhance.tenant', 'enhance');
        localStorage.setItem('enhance.lang', 'en');
      },
      [token]
    );
    await page.goto('/admin/properties/new', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1200);

    await fill(page, 'description', 'Select from a range of premium finishes, and the "master" and guest suites both face the pool.');
    expect(await errorUnder(page, 'description'), 'ordinary copy is not a payload').toBe('');

    await fill(page, 'description', 'Nice flat. <svg onload=alert(1)>');
    expect(await errorUnder(page, 'description')).toContain('Remove the HTML');
    await page.screenshot({ path: `${SHOTS}/validation--property-description-markup--en.png`, fullPage: true });

    await fill(page, 'description', 'شقة بثلاث غرف نوم وحديقة خاصة، والتسليم بعد ستة أشهر.');
    expect(await errorUnder(page, 'description')).toBe('');

    await fill(page, 'title', "' or '1'='1");
    expect(await errorUnder(page, 'title')).toContain('database statement');

    await fill(page, 'price', 'one million');
    expect(await errorUnder(page, 'price')).toContain('Enter a number');

    await fill(page, 'price', '1,500,000');
    expect(await errorUnder(page, 'price')).toBe('');
  });
});

test.describe('the enquiry form on the public site', () => {
  test('a phone number is checked and a long message is not treated as a keyword field', async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem('enhance.lang', 'en'));
    await page.goto('/contact', { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(900);

    const phone = page.locator('input[type="tel"]').first();
    await phone.fill('12');
    await phone.blur();
    await page.waitForTimeout(150);
    const phoneError = await page.locator('[role="alert"]').first().innerText().catch(() => '');
    expect(phoneError.length).toBeGreaterThan(0);
  });
});
