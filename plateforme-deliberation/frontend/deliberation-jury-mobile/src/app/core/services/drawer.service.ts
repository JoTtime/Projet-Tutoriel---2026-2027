import { DOCUMENT, Injectable, inject, signal } from '@angular/core';

/** Length of the drawer animation in global.scss (0.38 s), plus a margin. */
const MOVE_MS = 450;

/** Side drawer of the app. When open, the whole page slides to the right and turns in 3D (see global.scss). */
@Injectable({ providedIn: 'root' })
export class DrawerService {
  private readonly document = inject(DOCUMENT);
  private timer?: ReturnType<typeof setTimeout>;

  readonly open = signal(false);

  show(): void {
    this.moving();
    // One frame later: the glass is already simplified when the page starts to move.
    requestAnimationFrame(() => this.open.set(true));
  }

  hide(): void {
    this.moving();
    this.open.set(false);
  }

  /** Marks ion-app as moving for the length of the animation (light glass, corners kept). */
  private moving(): void {
    const app = this.document.querySelector('ion-app');
    if (!app) {
      return;
    }
    app.classList.add('drawer-moving');
    clearTimeout(this.timer);
    this.timer = setTimeout(() => app.classList.remove('drawer-moving'), MOVE_MS);
  }
}
