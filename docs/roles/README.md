# What each role can see

Screens captured by `npm run check:role-screens` (`scripts/check-role-screens.mjs`) from the seeded workspace, one folder per role.

Each entry has two frames: `<nn>-<entry>-1440.png` is the screen at 1440 in English, `<nn>-<entry>-390.png` is the same screen at 390 in Arabic (right to left).
The check asserts, for every entry: the screen renders, no `role="alert"` panel appears, none of the product's own failure wording appears, no request answers 403, and the document does not scroll horizontally at either width.

Access is read from the API, not from the interface: each entry is gated on the per-route answer in `GET /api/permissions/me` (`routes[]`, `allowed` and `because`). Component keys are not used for gating, because several of them read true for roles that the API refuses.

## Admin (`admin@enhance.local`)

| entry | address | what renders | frames |
| --- | --- | --- | --- |
| Dashboard | `/admin/dashboard` | the screen itself | [dashboard-1440](admin/01-dashboard-1440.png) [dashboard-390](admin/01-dashboard-390.png) |
| Enquiries | `/admin/backoffice#leads` | the enquiries block of the back office | [enquiries-1440](admin/02-enquiries-1440.png) [enquiries-390](admin/02-enquiries-390.png) |
| Calendar | `/admin/appointments` | the screen itself | [calendar-1440](admin/03-calendar-1440.png) [calendar-390](admin/03-calendar-390.png) |
| Campaigns | `/admin/campaigns` | the screen itself | [campaigns-1440](admin/04-campaigns-1440.png) [campaigns-390](admin/04-campaigns-390.png) |
| Scheduled reports | `/admin/reports` | the screen itself | [scheduled-reports-1440](admin/05-scheduled-reports-1440.png) [scheduled-reports-390](admin/05-scheduled-reports-390.png) |
| People | `/admin/backoffice#people` | the people block of the back office | [people-1440](admin/06-people-1440.png) [people-390](admin/06-people-390.png) |
| Properties | `/admin/properties` | the screen itself | [properties-1440](admin/07-properties-1440.png) [properties-390](admin/07-properties-390.png) |
| Contracts | `/admin/contracts` | the screen itself | [contracts-1440](admin/08-contracts-1440.png) [contracts-390](admin/08-contracts-390.png) |
| Projects | `/admin/backoffice#projects` | the projects block of the back office | [projects-1440](admin/09-projects-1440.png) [projects-390](admin/09-projects-390.png) |
| Translations | `/admin/backoffice#translations` | the translations block of the back office | [translations-1440](admin/10-translations-1440.png) [translations-390](admin/10-translations-390.png) |
| Page text | `/admin/backoffice#content` | the page text block of the back office | [page-text-1440](admin/11-page-text-1440.png) [page-text-390](admin/11-page-text-390.png) |
| Media | `/admin/backoffice#media` | the media block of the back office | [media-1440](admin/12-media-1440.png) [media-390](admin/12-media-390.png) |
| Privileges | `/admin/backoffice#privileges` | the privileges block of the back office | [privileges-1440](admin/13-privileges-1440.png) [privileges-390](admin/13-privileges-390.png) |
| Plan | `/admin/backoffice#plan` | the plan block of the back office | [plan-1440](admin/14-plan-1440.png) [plan-390](admin/14-plan-390.png) |
| Reports | `/admin/backoffice#reports` | the reports block of the back office | [reports-1440](admin/15-reports-1440.png) [reports-390](admin/15-reports-390.png) |
| Hero | `/admin/hero` | the screen itself | [hero-1440](admin/16-hero-1440.png) [hero-390](admin/16-hero-390.png) |
| Site details | `/admin/settings` | the screen itself | [site-details-1440](admin/17-site-details-1440.png) [site-details-390](admin/17-site-details-390.png) |
| Menu | `/admin/menu` | the screen itself | [menu-1440](admin/18-menu-1440.png) [menu-390](admin/18-menu-390.png) |
| Interface text | `/admin/strings` | the screen itself | [interface-text-1440](admin/19-interface-text-1440.png) [interface-text-390](admin/19-interface-text-390.png) |
| Workspaces | `/admin/companies` | the screen itself | [workspaces-1440](admin/20-workspaces-1440.png) [workspaces-390](admin/20-workspaces-390.png) |
| Deleted records | `/admin/deleted` | the screen itself | [deleted-records-1440](admin/21-deleted-records-1440.png) [deleted-records-390](admin/21-deleted-records-390.png) |
| Platform console | `/admin/platform` | the screen itself | [platform-console-1440](admin/22-platform-console-1440.png) [platform-console-390](admin/22-platform-console-390.png) |
| Front page slider | `/admin/platform/hero` | the screen itself | [front-page-slider-1440](admin/23-front-page-slider-1440.png) [front-page-slider-390](admin/23-front-page-slider-390.png) |

## Manager (`omar@enhance.local`)

| entry | address | what renders | frames |
| --- | --- | --- | --- |
| Dashboard | `/admin/dashboard` | the screen itself | [dashboard-1440](manager/01-dashboard-1440.png) [dashboard-390](manager/01-dashboard-390.png) |
| Enquiries | `/admin/backoffice#leads` | the enquiries block of the back office | [enquiries-1440](manager/02-enquiries-1440.png) [enquiries-390](manager/02-enquiries-390.png) |
| Calendar | `/admin/appointments` | the screen itself | [calendar-1440](manager/03-calendar-1440.png) [calendar-390](manager/03-calendar-390.png) |
| Campaigns | `/admin/campaigns` | the screen itself | [campaigns-1440](manager/04-campaigns-1440.png) [campaigns-390](manager/04-campaigns-390.png) |
| Contracts | `/admin/contracts` | the screen itself | [contracts-1440](manager/05-contracts-1440.png) [contracts-390](manager/05-contracts-390.png) |
| Translations | `/admin/backoffice#translations` | the translations block of the back office | [translations-1440](manager/06-translations-1440.png) [translations-390](manager/06-translations-390.png) |
| Page text | `/admin/backoffice#content` | the page text block of the back office | [page-text-1440](manager/07-page-text-1440.png) [page-text-390](manager/07-page-text-390.png) |
| Media | `/admin/backoffice#media` | the media block of the back office | [media-1440](manager/08-media-1440.png) [media-390](manager/08-media-390.png) |
| Plan | `/admin/backoffice#plan` | the plan block of the back office | [plan-1440](manager/09-plan-1440.png) [plan-390](manager/09-plan-390.png) |
| Reports | `/admin/backoffice#reports` | the reports block of the back office | [reports-1440](manager/10-reports-1440.png) [reports-390](manager/10-reports-390.png) |
| Hero | `/admin/hero` | the screen itself | [hero-1440](manager/11-hero-1440.png) [hero-390](manager/11-hero-390.png) |
| Site details | `/admin/settings` | the screen itself | [site-details-1440](manager/12-site-details-1440.png) [site-details-390](manager/12-site-details-390.png) |
| Menu | `/admin/menu` | the screen itself | [menu-1440](manager/13-menu-1440.png) [menu-390](manager/13-menu-390.png) |
| Interface text | `/admin/strings` | the screen itself | [interface-text-1440](manager/14-interface-text-1440.png) [interface-text-390](manager/14-interface-text-390.png) |

## Sales (`sara@enhance.local`)

| entry | address | what renders | frames |
| --- | --- | --- | --- |
| Dashboard | `/admin/dashboard` | the screen itself | [dashboard-1440](sales/01-dashboard-1440.png) [dashboard-390](sales/01-dashboard-390.png) |
| Enquiries | `/admin/backoffice#leads` | the enquiries block of the back office | [enquiries-1440](sales/02-enquiries-1440.png) [enquiries-390](sales/02-enquiries-390.png) |
| Calendar | `/admin/appointments` | the screen itself | [calendar-1440](sales/03-calendar-1440.png) [calendar-390](sales/03-calendar-390.png) |
| Contracts | `/admin/contracts` | the screen itself | [contracts-1440](sales/04-contracts-1440.png) [contracts-390](sales/04-contracts-390.png) |
| Translations | `/admin/backoffice#translations` | the translations block of the back office | [translations-1440](sales/05-translations-1440.png) [translations-390](sales/05-translations-390.png) |
| Page text | `/admin/backoffice#content` | the page text block of the back office | [page-text-1440](sales/06-page-text-1440.png) [page-text-390](sales/06-page-text-390.png) |
| Media | `/admin/backoffice#media` | the media block of the back office | [media-1440](sales/07-media-1440.png) [media-390](sales/07-media-390.png) |
| Plan | `/admin/backoffice#plan` | the plan block of the back office | [plan-1440](sales/08-plan-1440.png) [plan-390](sales/08-plan-390.png) |
| Reports | `/admin/backoffice#reports` | the reports block of the back office | [reports-1440](sales/09-reports-1440.png) [reports-390](sales/09-reports-390.png) |
| Hero | `/admin/hero` | the screen itself | [hero-1440](sales/10-hero-1440.png) [hero-390](sales/10-hero-390.png) |
| Site details | `/admin/settings` | the screen itself | [site-details-1440](sales/11-site-details-1440.png) [site-details-390](sales/11-site-details-390.png) |
| Menu | `/admin/menu` | the screen itself | [menu-1440](sales/12-menu-1440.png) [menu-390](sales/12-menu-390.png) |
| Interface text | `/admin/strings` | the screen itself | [interface-text-1440](sales/13-interface-text-1440.png) [interface-text-390](sales/13-interface-text-390.png) |

## Editor (`mona@enhance.local`)

| entry | address | what renders | frames |
| --- | --- | --- | --- |
| Dashboard | `/admin/dashboard` | the screen itself | [dashboard-1440](editor/01-dashboard-1440.png) [dashboard-390](editor/01-dashboard-390.png) |
| Enquiries | `/admin/backoffice#leads` | the enquiries block of the back office | [enquiries-1440](editor/02-enquiries-1440.png) [enquiries-390](editor/02-enquiries-390.png) |
| Calendar | `/admin/appointments` | the screen itself | [calendar-1440](editor/03-calendar-1440.png) [calendar-390](editor/03-calendar-390.png) |
| Translations | `/admin/backoffice#translations` | the translations block of the back office | [translations-1440](editor/04-translations-1440.png) [translations-390](editor/04-translations-390.png) |
| Page text | `/admin/backoffice#content` | the page text block of the back office | [page-text-1440](editor/05-page-text-1440.png) [page-text-390](editor/05-page-text-390.png) |
| Media | `/admin/backoffice#media` | the media block of the back office | [media-1440](editor/06-media-1440.png) [media-390](editor/06-media-390.png) |
| Plan | `/admin/backoffice#plan` | the plan block of the back office | [plan-1440](editor/07-plan-1440.png) [plan-390](editor/07-plan-390.png) |
| Reports | `/admin/backoffice#reports` | the reports block of the back office | [reports-1440](editor/08-reports-1440.png) [reports-390](editor/08-reports-390.png) |
| Hero | `/admin/hero` | the screen itself | [hero-1440](editor/09-hero-1440.png) [hero-390](editor/09-hero-390.png) |
| Site details | `/admin/settings` | the screen itself | [site-details-1440](editor/10-site-details-1440.png) [site-details-390](editor/10-site-details-390.png) |
| Menu | `/admin/menu` | the screen itself | [menu-1440](editor/11-menu-1440.png) [menu-390](editor/11-menu-390.png) |
| Interface text | `/admin/strings` | the screen itself | [interface-text-1440](editor/12-interface-text-1440.png) [interface-text-390](editor/12-interface-text-390.png) |

