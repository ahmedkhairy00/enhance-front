/**
 * Moves focus to the first field the form marked invalid, so a keyboard or screen-reader user lands on
 * the problem instead of hunting for it. Waits one turn, because the error is rendered after the click.
 */
export function focusFirstInvalid(host: HTMLElement | null | undefined): void {
  if (!host) return;
  setTimeout(() => host.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), 0);
}
