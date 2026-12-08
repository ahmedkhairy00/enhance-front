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
