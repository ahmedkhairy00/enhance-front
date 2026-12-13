import { Component } from '@angular/core';
import { NxMovingBuilding } from '../../shared/nx-moving-building/nx-moving-building';

/**
 * Nothing but the moving piece, so it can be watched on its own before it is put anywhere near the front page.
 * It carries no words and no claims of its own: the section is the picture, and any words beside it are the
 * page's to write.
 */
@Component({
  selector: 'app-moving-building-demo',
  imports: [NxMovingBuilding],
  template: `<main class="demo"><nx-moving-building /></main>`,
  styles: [`
    :host { display: block; background: var(--ink-900, #08090C); }
    .demo { padding-block: 12vh; }
  `]
})
export class MovingBuildingDemoPage {}
