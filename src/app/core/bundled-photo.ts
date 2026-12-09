/**
 * A unit without photographs of its own still needs a picture. Five photographs ship with the site, and the slug
 * picks one, so the same unit always gets the same one on the grid and on its own page instead of changing between
 * renders.
 */
export function bundledPropertyPhoto(slug: string): string {
  let sum = 0;
  for (const char of slug) sum = (sum * 31 + char.charCodeAt(0)) % 100003;
  return `/assets/images/photos/property-${(sum % 5) + 1}.jpg`;
}
