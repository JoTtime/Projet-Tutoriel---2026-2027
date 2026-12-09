import { Injectable, signal } from '@angular/core';

/** Side drawer of the app. When open, the whole page slides to the right and turns in 3D (see global.scss). */
@Injectable({ providedIn: 'root' })
export class DrawerService {
  readonly open = signal(false);

  show(): void {
    this.open.set(true);
  }

  hide(): void {
    this.open.set(false);
  }
}
