/**
 * The price bands the search strip and the catalogue's filter both offer, written once so the two cannot drift.
 *
 * A band is a range, and the request carries both ends: a band labelled 1,000,000 – 3,000,000 asks for homes
 * between those two prices, not for everything under three million. The top band has no ceiling, so it carries a
 * floor and no maximum rather than a maximum of zero, which would ask for nothing.
 *
 * Numbers are formatted in the reader's own digits and compact notation; the currency belongs to the workspace,
 * so a band says what it covers and the results show the prices themselves.
 */
export interface PriceBand {
  /** What goes in the address bar and the select's value, e.g. `1000000-3000000` or `10000000-`. */
  readonly value: string;
  readonly min: number | null;
  readonly max: number | null;
  readonly label: string;
}

export function priceBands(locale: string): PriceBand[] {
  const compact = (value: number): string =>
    new Intl.NumberFormat(locale, { notation: 'compact', maximumFractionDigits: 0 }).format(value);
  const edges: Array<[number, number | null]> = [
    [0, 1000000],
    [1000000, 3000000],
    [3000000, 6000000],
    [6000000, 10000000],
    [10000000, null]
  ];
  return edges.map(([min, max]) => ({
    value: `${min}-${max ?? ''}`,
    min,
    max,
    label: max === null ? `${compact(min)}+` : `${compact(min)} – ${compact(max)}`
  }));
}

/** Reads a band value back out of an address bar, and returns nothing when it is not one the catalogue offers. */
export function findPriceBand(bands: readonly PriceBand[], value: string | null): PriceBand | undefined {
  return value ? bands.find(band => band.value === value) : undefined;
}
