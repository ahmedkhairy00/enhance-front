import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, afterNextRender, inject, signal, viewChild } from '@angular/core';

/** What the scene module hands back: start and stop the turn, and draw one frame on demand. */
interface SceneHandle { start(): void; stop(): void; frame(t: number): void }

interface SceneModule {
  mount(canvas: HTMLCanvasElement, options?: { onStats?: (stats: unknown) => void }): SceneHandle;
}

declare global {
  interface Window { EnhanceMovingBuilding?: SceneModule }
}

/** The scene is a self-contained canvas program, fetched the first time a section needs it and never before. */
const SCENE_URL = 'assets/hero3d/hero-scene.js';
let fetched: Promise<SceneModule> | null = null;

function loadScene(): Promise<SceneModule> {
  if (!fetched) {
    fetched = new Promise<SceneModule>((resolve, reject) => {
      const script = document.createElement('script');
      script.type = 'module';
      script.src = SCENE_URL;
      script.onload = () => window.EnhanceMovingBuilding
        ? resolve(window.EnhanceMovingBuilding)
        : reject(new Error('the scene loaded but registered nothing'));
      script.onerror = () => reject(new Error('the scene could not be fetched'));
      document.head.appendChild(script);
    });
  }
  return fetched;
}

/** What a browser has to be able to do before it is asked to run this. */
function canRunHere(): boolean {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return false;
  const connection = (navigator as Navigator & {
    connection?: { saveData?: boolean; effectiveType?: string };
  }).connection;
  if (connection?.saveData) return false;
  if (connection?.effectiveType && /(^|-)2g$/.test(connection.effectiveType)) return false;
  return !!document.createElement('canvas').getContext('2d');
}

/**
 * The moving piece: a maquette that turns on its own, in its own section.
 *
 * Three things keep it cheap for the people who cannot afford it. Nothing is fetched until the section comes into
 * view, so a visitor who never scrolls this far pays nothing for it. A device that asks for reduced motion, saves
 * data, or is on a 2G connection gets the still picture and no script at all. And the picture is what paints first
 * in every case, so the section is never an empty band waiting for a canvas.
 */
@Component({
  selector: 'nx-moving-building',
  templateUrl: './nx-moving-building.html',
  styleUrl: './nx-moving-building.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class NxMovingBuilding implements OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');

  /** The still that stands in until the first frame is drawn, and instead of it on a device that cannot run it. */
  readonly poster = 'assets/images/landing/moving-building.jpg';

  /** Whether the canvas is drawing, which is the only thing that takes the still picture away. */
  readonly live = signal(false);

  private scene: SceneHandle | null = null;
  private observer: IntersectionObserver | null = null;
  private motion: MediaQueryList | null = null;
  private inView = false;
  private destroyed = false;
  private readonly onMotionChange = (): void => this.sync();

  constructor() {
    afterNextRender(() => this.watch());
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.observer?.disconnect();
    this.observer = null;
    this.motion?.removeEventListener('change', this.onMotionChange);
    this.scene?.stop();
    this.scene = null;
  }

  private watch(): void {
    this.motion = window.matchMedia?.('(prefers-reduced-motion: reduce)') ?? null;
    this.motion?.addEventListener('change', this.onMotionChange);

    if (typeof IntersectionObserver === 'undefined') {
      // No way to know when it is on screen, so it is treated as on screen from the start.
      this.inView = true;
      void this.start();
      return;
    }
    this.observer = new IntersectionObserver(entries => {
      this.inView = entries.some(entry => entry.isIntersecting);
      if (this.inView) void this.start();
      else this.scene?.stop();
    }, { rootMargin: '200px 0px' });
    this.observer.observe(this.host.nativeElement);
  }

  /** A person who turns reduced motion on mid-page keeps the picture; one who turns it off gets the turn. */
  private sync(): void {
    if (!canRunHere()) {
      this.scene?.stop();
      this.live.set(false);
      return;
    }
    if (this.inView) void this.start();
  }

  private async start(): Promise<void> {
    if (this.scene || this.destroyed || !canRunHere()) return;
    const canvas = this.canvas()?.nativeElement;
    if (!canvas) return;
    try {
      const scene = await loadScene();
      if (this.destroyed) return;
      this.scene = scene.mount(canvas);
      this.scene.start();
      this.live.set(true);
    } catch {
      // The picture stays, which is the whole fallback: nothing a visitor was reading disappears.
    }
  }
}
