# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: validation.spec.ts >> property editor >> a real description passes and a payload does not
- Location: e2e/validation.spec.ts:53:3

# Error details

```
Error: locator.fill: Error: Cannot type text into input[type=number]
Call log:
  - waiting for locator('#price-input')
    - locator resolved to <input type="number" placeholder="" id="price-input" aria-invalid="false" aria-required="true" class="field__control" _ngcontent-ng-c3639244294="" aria-describedby="price-hint"/>
    - fill("one million")
  - attempting fill action
    - waiting for element to be visible, enabled and editable

```

# Page snapshot

```yaml
- main [ref=e3]:
  - generic [ref=e5]:
    - complementary [ref=e6]:
      - paragraph [ref=e13]: Back office
      - navigation "Back office sections" [ref=e14]:
        - generic [ref=e15]:
          - paragraph [ref=e16]: Overview
          - list [ref=e17]:
            - listitem [ref=e18]:
              - link "Dashboard" [ref=e19] [cursor=pointer]:
                - /url: /admin/dashboard
        - generic [ref=e20]:
          - paragraph [ref=e21]: Back office
          - list [ref=e22]:
            - listitem [ref=e23]:
              - link "Enquiries" [ref=e24] [cursor=pointer]:
                - /url: /admin/backoffice#leads
            - listitem [ref=e25]:
              - link "Campaigns" [ref=e26] [cursor=pointer]:
                - /url: /admin/backoffice#campaigns
            - listitem [ref=e27]:
              - link "People" [ref=e28] [cursor=pointer]:
                - /url: /admin/backoffice#people
            - listitem [ref=e29]:
              - link "Properties" [ref=e30] [cursor=pointer]:
                - /url: /admin/properties
            - listitem [ref=e31]:
              - link "Projects" [ref=e32] [cursor=pointer]:
                - /url: /admin/backoffice#projects
            - listitem [ref=e33]:
              - link "Translations" [ref=e34] [cursor=pointer]:
                - /url: /admin/backoffice#translations
            - listitem [ref=e35]:
              - link "Page text" [ref=e36] [cursor=pointer]:
                - /url: /admin/backoffice#content
            - listitem [ref=e37]:
              - link "Media" [ref=e38] [cursor=pointer]:
                - /url: /admin/backoffice#media
            - listitem [ref=e39]:
              - link "Privileges" [ref=e40] [cursor=pointer]:
                - /url: /admin/backoffice#privileges
            - listitem [ref=e41]:
              - link "Plan" [ref=e42] [cursor=pointer]:
                - /url: /admin/backoffice#plan
            - listitem [ref=e43]:
              - link "Reports" [ref=e44] [cursor=pointer]:
                - /url: /admin/backoffice#reports
        - generic [ref=e45]:
          - paragraph [ref=e46]: Site
          - list [ref=e47]:
            - listitem [ref=e48]:
              - link "Hero" [ref=e49] [cursor=pointer]:
                - /url: /admin/hero
            - listitem [ref=e50]:
              - link "Site details" [ref=e51] [cursor=pointer]:
                - /url: /admin/settings
            - listitem [ref=e52]:
              - link "Menu" [ref=e53] [cursor=pointer]:
                - /url: /admin/menu
            - listitem [ref=e54]:
              - link "Interface text" [ref=e55] [cursor=pointer]:
                - /url: /admin/strings
        - generic [ref=e56]:
          - paragraph [ref=e57]: Workspace
          - list [ref=e58]:
            - listitem [ref=e59]:
              - link "Workspaces" [ref=e60] [cursor=pointer]:
                - /url: /admin/companies
            - listitem [ref=e61]:
              - link "Deleted records" [ref=e62] [cursor=pointer]:
                - /url: /admin/deleted
        - generic [ref=e63]:
          - paragraph [ref=e64]: Platform
          - list [ref=e65]:
            - listitem [ref=e66]:
              - link "Platform console" [ref=e67] [cursor=pointer]:
                - /url: /admin/platform
      - generic [ref=e68]:
        - paragraph [ref=e69]: Ahmed Khairy
        - paragraph [ref=e70]: Admin, PlatformOwner
        - link "Your password" [ref=e71] [cursor=pointer]:
          - /url: /admin/account
        - button "Sign out" [ref=e72] [cursor=pointer]
    - generic [ref=e73]:
      - paragraph [ref=e75]: Back office
      - main [ref=e76]:
        - generic [ref=e78]:
          - generic [ref=e80]:
            - link "← All properties" [ref=e81] [cursor=pointer]:
              - /url: /admin/properties
            - paragraph [ref=e82]: BACK OFFICE
            - heading "Add a unit" [level=1] [ref=e83]
          - generic [ref=e84]:
            - generic [ref=e85]:
              - heading "The unit" [level=2] [ref=e86]
              - generic [ref=e87]:
                - generic [ref=e89]:
                  - generic [ref=e90]: Title *
                  - textbox "Title" [invalid] [ref=e91]:
                    - /placeholder: ""
                    - text: "' or '1'='1"
                  - alert [ref=e92]: This field cannot contain a database statement.
                - generic [ref=e94]:
                  - generic [ref=e95]: Description
                  - textbox "Description" [ref=e96]:
                    - /placeholder: ""
                    - text: شقة بثلاث غرف نوم وحديقة خاصة، والتسليم بعد ستة أشهر.
                  - paragraph [ref=e97]: The paragraph a buyer reads on the property page.
                - generic [ref=e98]:
                  - generic [ref=e99]: Type
                  - combobox "Type" [ref=e100]:
                    - option "Apartment" [selected]
                    - option "Villa"
                    - option "Penthouse"
                    - option "Townhouse"
                    - option "Duplex"
                    - option "Office"
                    - option "Chalet"
                - generic [ref=e101]:
                  - generic [ref=e102]: Status
                  - combobox "Status" [ref=e103]:
                    - option "Draft" [selected]
                    - option "Available"
                    - option "Reserved"
                    - option "Sold"
                    - option "Off plan"
            - generic [ref=e104]:
              - heading "Price" [level=2] [ref=e105]
              - generic [ref=e106]:
                - generic [ref=e108]:
                  - generic [ref=e109]: Price *
                  - spinbutton "Price" [ref=e110]
                  - paragraph [ref=e111]: Numbers only, no separators.
                - generic [ref=e112]:
                  - generic [ref=e113]: Currency
                  - combobox "Currency" [ref=e114]:
                    - option "EGP" [selected]
                    - option "AED"
                    - option "SAR"
                    - option "USD"
                    - option "EUR"
                    - option "GBP"
            - generic [ref=e115]:
              - heading "Layout" [level=2] [ref=e116]
              - generic [ref=e117]:
                - generic [ref=e119]:
                  - generic [ref=e120]: Bedrooms
                  - spinbutton "Bedrooms" [ref=e121]: "0"
                - generic [ref=e123]:
                  - generic [ref=e124]: Bathrooms
                  - spinbutton "Bathrooms" [ref=e125]: "0"
                - generic [ref=e127]:
                  - generic [ref=e128]: Area in square metres *
                  - spinbutton "Area in square metres" [ref=e129]
                - generic [ref=e131]:
                  - generic [ref=e132]: Parking spaces
                  - spinbutton "Parking spaces" [ref=e133]
                  - paragraph [ref=e134]: Optional.
                - generic [ref=e136]:
                  - generic [ref=e137]: Floor
                  - spinbutton "Floor" [ref=e138]
                  - paragraph [ref=e139]: Optional.
            - generic [ref=e140]:
              - heading "Where it is" [level=2] [ref=e141]
              - generic [ref=e142]:
                - generic [ref=e144]:
                  - generic [ref=e145]: City *
                  - textbox "City" [ref=e146]:
                    - /placeholder: ""
                - generic [ref=e148]:
                  - generic [ref=e149]: District *
                  - textbox "District" [ref=e150]:
                    - /placeholder: ""
                - generic [ref=e152]:
                  - generic [ref=e153]: Address
                  - textbox "Address" [ref=e154]:
                    - /placeholder: ""
                  - paragraph [ref=e155]: Optional. The street and the building, as a buyer would read it.
                - generic [ref=e157]:
                  - generic [ref=e158]: Latitude
                  - spinbutton "Latitude" [ref=e159]
                  - paragraph [ref=e160]: Optional. Without coordinates the unit keeps its project pin on the map.
                - generic [ref=e162]:
                  - generic [ref=e163]: Longitude
                  - spinbutton "Longitude" [ref=e164]
                  - paragraph [ref=e165]: Optional.
            - generic [ref=e166]:
              - heading "Placement" [level=2] [ref=e167]
              - generic [ref=e168]:
                - generic [ref=e169]:
                  - generic [ref=e170]: Project
                  - combobox "Project" [ref=e171]:
                    - option "No project" [selected]
                    - option "The Grove"
                    - option "Marina Heights"
                    - option "Aurora Residences"
                - generic [ref=e172]:
                  - generic [ref=e173]: Agent
                  - combobox "Agent" [ref=e174]:
                    - option "Nobody assigned" [selected]
                    - option "Mona Adel"
                    - option "Omar Fahmy"
                    - option "Sara Mansour"
                    - option "Ahmed Khairy"
            - generic [ref=e175]:
              - heading "Features" [level=2] [ref=e176]
              - paragraph [ref=e177]: "One per row: Balcony, Covered parking, Sea view."
              - button "Add a feature" [ref=e180] [cursor=pointer]
            - generic [ref=e182]:
              - heading "Publication" [level=2] [ref=e183]
              - generic [ref=e184]:
                - generic [ref=e185] [cursor=pointer]:
                  - checkbox "Published on the site Off keeps the unit out of the public list and its page while you keep working on it." [ref=e186]
                  - generic [ref=e187]:
                    - strong [ref=e188]: Published on the site
                    - emphasis [ref=e189]: Off keeps the unit out of the public list and its page while you keep working on it.
                - generic [ref=e190] [cursor=pointer]:
                  - checkbox "Featured on the home page Featured units lead the home page slider." [ref=e191]
                  - generic [ref=e192]:
                    - strong [ref=e193]: Featured on the home page
                    - emphasis [ref=e194]: Featured units lead the home page slider.
                - generic [ref=e196]:
                  - generic [ref=e197]: Web address
                  - textbox "Web address" [ref=e198]:
                    - /placeholder: ""
                  - paragraph [ref=e199]: Optional. Left empty, it is built from the title.
            - generic [ref=e200]:
              - heading "Photographs" [level=2] [ref=e201]
              - paragraph [ref=e202]: The first photograph is the cover. Each image is compressed in the browser, then stored in several sizes.
              - paragraph [ref=e203]: Save the unit first, then add its photographs.
            - generic [ref=e204]:
              - button "Create the unit" [ref=e206] [cursor=pointer]
              - link "Cancel" [ref=e208] [cursor=pointer]:
                - /url: /admin/properties
```

# Test source

```ts
  1   | import { expect, test } from '@playwright/test';
  2   | 
  3   | /**
  4   |  * The shared checks, as a person meets them: the sentence appears under the field that is wrong, in the language
  5   |  * they are reading, and ordinary copy never trips it.
  6   |  */
  7   | 
  8   | const SHOTS = '/downloads/e2e-shots';
  9   | 
  10  | async function fill(page: import('@playwright/test').Page, id: string, value: string): Promise<void> {
  11  |   const field = page.locator(`#${id}-input`);
> 12  |   await field.fill(value);
      |               ^ Error: locator.fill: Error: Cannot type text into input[type=number]
  13  |   await field.blur();
  14  |   await page.waitForTimeout(150);
  15  | }
  16  | 
  17  | async function errorUnder(page: import('@playwright/test').Page, id: string): Promise<string> {
  18  |   const message = page.locator(`#${id}-error`);
  19  |   if ((await message.count()) === 0) return '';
  20  |   return (await message.innerText({ timeout: 2000 }).catch(() => '')).trim();
  21  | }
  22  | 
  23  | test.describe('sign up form', () => {
  24  |   test('an ordinary name passes and a script does not', async ({ page }) => {
  25  |     await page.addInitScript(() => localStorage.setItem('enhance.lang', 'en'));
  26  |     await page.goto('/signup', { waitUntil: 'domcontentloaded' });
  27  |     await page.waitForTimeout(800);
  28  | 
  29  |     await fill(page, 'signup-name', 'Ahmed Khairy');
  30  |     expect(await errorUnder(page, 'signup-name')).toBe('');
  31  | 
  32  |     await fill(page, 'signup-name', '<img src=x onerror=alert(1)>');
  33  |     expect(await errorUnder(page, 'signup-name')).toContain('Remove the HTML');
  34  |     await page.screenshot({ path: `${SHOTS}/validation--signup-name-markup--en.png`, fullPage: true });
  35  | 
  36  |     await fill(page, 'signup-name', 'أحمد خيري');
  37  |     expect(await errorUnder(page, 'signup-name')).toBe('');
  38  |   });
  39  | 
  40  |   test('the same sentence arrives in Arabic', async ({ page }) => {
  41  |     await page.addInitScript(() => localStorage.setItem('enhance.lang', 'ar'));
  42  |     await page.goto('/signup', { waitUntil: 'domcontentloaded' });
  43  |     await page.waitForTimeout(800);
  44  |     await fill(page, 'signup-name', '<script>alert(1)</script>');
  45  |     const message = await errorUnder(page, 'signup-name');
  46  |     expect(message).toContain('HTML');
  47  |     expect(message, 'the sentence is Arabic').toMatch(/[\u0600-\u06FF]/);
  48  |     await page.screenshot({ path: `${SHOTS}/validation--signup-name-markup--ar.png`, fullPage: true });
  49  |   });
  50  | });
  51  | 
  52  | test.describe('property editor', () => {
  53  |   test('a real description passes and a payload does not', async ({ page, request }) => {
  54  |     const login = await request.post('http://127.0.0.1:5080/api/auth/login', {
  55  |       data: { email: 'admin@enhance.local', password: 'TestHero2026!' }
  56  |     });
  57  |     const token = (await login.json()).token as string;
  58  |     await page.addInitScript(
  59  |       ([t]) => {
  60  |         localStorage.setItem('enhance.token', t as string);
  61  |         localStorage.setItem('enhance.tenant', 'enhance');
  62  |         localStorage.setItem('enhance.lang', 'en');
  63  |       },
  64  |       [token]
  65  |     );
  66  |     await page.goto('/admin/properties/new', { waitUntil: 'domcontentloaded' });
  67  |     await page.waitForTimeout(1200);
  68  | 
  69  |     await fill(page, 'description', 'Select from a range of premium finishes, and the "master" and guest suites both face the pool.');
  70  |     expect(await errorUnder(page, 'description'), 'ordinary copy is not a payload').toBe('');
  71  | 
  72  |     await fill(page, 'description', 'Nice flat. <svg onload=alert(1)>');
  73  |     expect(await errorUnder(page, 'description')).toContain('Remove the HTML');
  74  |     await page.screenshot({ path: `${SHOTS}/validation--property-description-markup--en.png`, fullPage: true });
  75  | 
  76  |     await fill(page, 'description', 'شقة بثلاث غرف نوم وحديقة خاصة، والتسليم بعد ستة أشهر.');
  77  |     expect(await errorUnder(page, 'description')).toBe('');
  78  | 
  79  |     await fill(page, 'title', "' or '1'='1");
  80  |     expect(await errorUnder(page, 'title')).toContain('database statement');
  81  | 
  82  |     await fill(page, 'price', 'one million');
  83  |     expect(await errorUnder(page, 'price')).toContain('Enter a number');
  84  | 
  85  |     await fill(page, 'price', '1,500,000');
  86  |     expect(await errorUnder(page, 'price')).toBe('');
  87  |   });
  88  | });
  89  | 
  90  | test.describe('the enquiry form on the public site', () => {
  91  |   test('a phone number is checked and a long message is not treated as a keyword field', async ({ page }) => {
  92  |     await page.addInitScript(() => localStorage.setItem('enhance.lang', 'en'));
  93  |     await page.goto('/contact', { waitUntil: 'domcontentloaded' });
  94  |     await page.waitForTimeout(900);
  95  | 
  96  |     const phone = page.locator('input[type="tel"]').first();
  97  |     await phone.fill('12');
  98  |     await phone.blur();
  99  |     await page.waitForTimeout(150);
  100 |     const phoneError = await page.locator('[role="alert"]').first().innerText().catch(() => '');
  101 |     expect(phoneError.length).toBeGreaterThan(0);
  102 |   });
  103 | });
  104 | 
```