# Design

## The prototype

The visual reference for this app is a Figma Make file, "Enhance Real Estate Website":

https://www.figma.com/make/xQxoVR9VpkbVqv3G9sUBqu/Enhance-Real-Estate-Website?t=mOPAoPcsACeI7WvJ-1

The file is on version 3. The preview runs from the link without signing in; the design chat beside it needs a Figma account. Checked on 8 December 2026: the link answers 200 and the preview runs.

Layout, spacing, the type scale, the palette (ink, cream, gold), the dark and light themes and the tone of the copy all come from this prototype. Where this repo and the prototype disagree, the prototype wins and the code changes.

## What the prototype covers

- **Home.** Hero slider with three slides, a search bar (location, property type, bedrooms), featured properties and the section navigation.
- **Properties.** Six listings with a sort control (newest, price low to high, price high to low, largest area). Each card carries an availability badge, property type, bedrooms, bathrooms, area and the price in dollars and dirhams.
- **Property detail.** Description, a spec table (type, status, developer, year built), a Features and Amenities tab and a Contact Agent tab.
- **Projects.** A developments overview. The Atlas Tower card shows the project status and its unit count.
- **About.** The story, mission and vision of the agency.
- **Contact.** Address, phone, email, office hours, a WhatsApp line and an enquiry form (name, email, phone, what they are interested in, message).
- Every screen has a light and dark switch and an EN language control. "Book viewing" opens the contact form.

## How it maps to this repo

| Screen in the prototype | Route here | State |
| --- | --- | --- |
| Home | `/` | built |
| Properties | `/properties` | built |
| Property detail | `/properties/:slug` | built |
| Projects | `/projects` | built |
| Project detail | `/projects/:slug` | built; the prototype shows a project as a card in the developments list |
| About | `/offering` ("What we offer") | built under a different name, there is no `/about` route |
| Contact and enquiry | `/contact` | built |
| Book viewing | `/contact` | built as the enquiry form, there is no calendar |
| Assistant (find a home) | `/assistant` | built, not in the prototype |
| Admin sign in | `/admin/login` | built, not in the prototype |
| Admin back office | `/admin` | built, not in the prototype |
| Languages beyond English | the language control in the header | built: en, ar, es, de, fr in the app, content translated in the database. The prototype only switches EN |

The prototype is a static preview. Anything that needs data from the API (real listings, projects, media, content in five languages) is exercised in this repo, not there.

## Rules the code enforces

- `design-tokens.json` is the only source of colour, size and spacing values. `scripts/build-tokens.mjs` compiles it to CSS variables in `src/styles/_tokens.css` and to TypeScript constants in `src/app/core/tokens.ts`.
- `npm run check:design` fails the build if a component writes a raw colour or a raw pixel value. Run it after any design change.
- Shared components are standalone Angular components and each owns its own SCSS file.
- The light and dark themes are both generated from the same tokens, so a token change moves both.

## Changing the design

1. Change it in the prototype, or agree the change with the design owner first.
2. Update `design-tokens.json` (and the component SCSS if the change is structural).
3. Run `npm run build`, which recompiles the tokens, then `npm run check:design` and the other checks in the README.

## The composed home page, and what the hero save does to it

A workspace with no content of its own still gets a whole front page: the home page composes one from the brand
settings, the catalogue and the interface strings. That composed page is defined in one place,
`src/app/core/composed-home.ts` (`composedHomeSections`), and the home page renders it whenever the workspace has
no sections of its own.

The hero editor is the only section a tenant can create from the dashboard. Before this was fixed, the first save
there wrote a bare hero section and the composed page disappeared with it - the visitor's homepage was replaced by
one block. The page itself was never in the database, so nothing was destroyed, but the site a brokerage buys
vanished on the first save.

So the hero save now carries the composed page with it. `AdminHeroPage.save()` sends `seedSections`: the same
`composedHomeSections` list the home page renders, minus the hero (that request is what writes the hero). The API
writes those sections only when the target page has no sections at all, and ignores the array on a page that has
any. That gives three properties worth keeping:

- One request, so the page cannot be half-seeded.
- Saving the hero a second time finds a page with sections and writes nothing, so nothing is duplicated and a
  section the tenant deliberately deleted is not resurrected.
- A page that already has its own sections is never touched, so editing a hero cannot overwrite someone's page.

The composed list stays the front's definition. The API accepts the sections it is given and does not keep its own
copy of what a composed page looks like, so the two cannot drift apart. The section `id`s in the array are the
front's own labels; the API assigns the stored identifiers.

Two checks guard the page this touches: the document-width gate in `e2e/public.spec.ts` catches a page that
scrolls sideways, and the adjacent-cell gate beside it catches table cells that overlap without widening the
document - the class of defect the width gate cannot see, which is how the RTL enquiries table went unnoticed.
