/**
 * The bands the platform's front page lays out itself, in its own order.
 *
 * Two places need this and they must not disagree: the page renders the saved record only when that record carries at
 * least one of these bands, and the editor says what a save actually did. A single list keeps the sentence the editor
 * shows and the page the reader gets from drifting apart.
 */
export const PLATFORM_DESIGNED_BANDS: ReadonlySet<string> = new Set([
  'statement', 'catalogue', 'enquiries', 'diary', 'papers', 'price',
]);

/** True when a saved page carries at least one of the bands this design lays out. */
export const carriesDesignedBands = (sections: readonly { key: string }[] | null | undefined): boolean =>
  !!sections?.some(section => PLATFORM_DESIGNED_BANDS.has(section.key));
