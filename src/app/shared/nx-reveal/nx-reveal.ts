import { Directive, ElementRef, OnDestroy, OnInit, inject, input } from '@angular/core';

/**
 * Brings a block in as it reaches the viewport. The class it adds is the whole mechanism; the movement lives in
 * one rule in the global stylesheet so every screen reveals the same way.
 *
 * It fails open on purpose: a browser without IntersectionObserver, or a visitor who asked for less motion, gets
 * the content already in place rather than a page of blocks that never appear.
 */
@Directive({ selector: '[nxReveal]' })
export class NxReveal implements OnInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private observer: IntersectionObserver | null = null;

  /**
   * Milliseconds to hold the block back, so a row of four arrives one after the other instead of all at once.
   * The transform lets the attribute be written bare (`nxReveal`) as well as bound (`[nxReveal]="140"`).
   */
  readonly nxReveal = input(0, { transform: (value: number | string | null) => Number(value) || 0 });

  ngOnInit(): void {
    const element = this.host.nativeElement;
    element.classList.add('nx-reveal');
    element.style.setProperty('--reveal-delay', `${Math.max(0, this.nxReveal())}ms`);

    // Prerendering runs this with no window at all; the block is written in place and the browser only animates it later.
    const reduced =
      typeof window !== 'undefined' && (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false);
    if (reduced || typeof IntersectionObserver === 'undefined') {
      element.classList.add('is-in', 'is-settled');
      return;
    }

    // Already on screen when it is set up: show it now rather than waiting for an observer that only reports a
    // change. Without this, a block that is visible from the first paint but never scrolls can stay at opacity 0,
    // which is exactly what happened to the first full-bleed panel's words at 1440.
    const box = element.getBoundingClientRect();
    if (box.top < window.innerHeight && box.bottom > 0) {
      element.classList.add('is-in', 'is-settled');
      return;
    }

    this.observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        element.classList.add('is-in');
        // One arrival per block: an element that leaves and comes back does not replay.
        this.observer?.disconnect();
        this.observer = null;
      }
    }, { threshold: 0.12, rootMargin: '0px 0px -8% 0px' });
    this.observer.observe(element);
  }

  ngOnDestroy(): void {
    this.observer?.disconnect();
    this.observer = null;
  }
}
