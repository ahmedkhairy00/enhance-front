/**
 * Every piece of wording the public site shows that is not page content: labels, buttons, empty states,
 * form fields and messages. The back office edits these in each language; this list is the index of what
 * exists, grouped by the screen it belongs to, so the editor cannot silently miss a string.
 */
export const PUBLIC_STRING_GROUPS: { key: string; keys: string[] }[] = [
  { key: "assistant", keys: ["assistant.any", "assistant.askAbout", "assistant.askNearest", "assistant.bedrooms", "assistant.beds", "assistant.budget", "assistant.continue", "assistant.either", "assistant.eyebrow", "assistant.failed", "assistant.found", "assistant.lede", "assistant.location", "assistant.locationHint", "assistant.nothing", "assistant.offplan", "assistant.readiness", "assistant.ready", "assistant.restart", "assistant.title"] },
  { key: "common", keys: ["common.loading", "common.next", "common.previous", "common.properties", "common.saving", "common.view"] },
  { key: "contact", keys: ["contact.address", "contact.email", "contact.hours", "contact.phone"] },
  { key: "footer", keys: ["footer.company", "footer.contact", "footer.email", "footer.emailPlaceholder", "footer.newsletter", "footer.properties", "footer.rights", "footer.subscribe"] },
  { key: "form", keys: ["form.email", "form.failed", "form.message", "form.name", "form.phone", "form.sent", "form.submit"] },
  { key: "hero", keys: ["hero.search", "hero.searchLabel", "hero.searchPlaceholder"] },
  { key: "home", keys: ["home.count.languages", "home.count.projects", "home.count.properties", "home.counts", "home.empty.projects", "home.empty.properties"] },
  { key: "nav", keys: ["nav.admin", "nav.bookViewing", "nav.dark", "nav.desk", "nav.language", "nav.light", "nav.menu"] },
  { key: "project", keys: ["project.all", "project.city", "project.completion", "project.developer", "project.district", "project.enquire", "project.noUnits", "project.notFound", "project.units", "project.unitsEyebrow", "project.unitsTitle"] },
  { key: "projects", keys: ["projects.eyebrow", "projects.subtitle", "projects.title"] },
  { key: "properties", keys: ["properties.any", "properties.apply", "properties.beds", "properties.empty", "properties.eyebrow", "properties.found", "properties.overview", "properties.price", "properties.search", "properties.subtitle", "properties.title", "properties.type"] },
  { key: "property", keys: ["property.about", "property.agent", "property.area", "property.ask", "property.back", "property.baths", "property.beds", "property.enquire", "property.notFound", "property.parking", "property.project"] },
  { key: "sales", keys: ["sales.cancel", "sales.confirm", "sales.customers", "sales.done", "sales.generalEnquiry", "sales.myCustomers", "sales.nextWeek", "sales.noCustomers", "sales.noToday", "sales.noUpcoming", "sales.notStaff", "sales.overdue", "sales.overdueShort", "sales.photo", "sales.signIn", "sales.signInLink", "sales.stepDone", "sales.title", "sales.today", "sales.todayViewings", "sales.unassigned", "sales.upcoming"] },
  { key: "signup", keys: ["signup.company", "signup.email", "signup.eyebrow", "signup.fullName", "signup.haveAccount", "signup.lede", "signup.password", "signup.passwordHint", "signup.signIn", "signup.slugLabel", "signup.slugRule", "signup.submit", "signup.title"] },
  { key: "viewing", keys: ["viewing.assigned", "viewing.book", "viewing.booked", "viewing.day", "viewing.noDays", "viewing.noTimes", "viewing.notes", "viewing.time", "viewing.with"] },
];

export const PUBLIC_STRING_KEYS: string[] = PUBLIC_STRING_GROUPS.flatMap(group => group.keys);
