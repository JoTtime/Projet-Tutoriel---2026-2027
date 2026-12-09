import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** The Institut Universitaire Saint Jean eagle (app logo), then the name: logo always before the name. */
@Component({
  selector: 'app-brand',
  template: `<img src="assets/images/iusj-badge.png" alt="" [style.width.px]="size()" [style.height.px]="size()" /><span>Delibero</span>`,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      font-weight: 700;
      letter-spacing: -0.01em;
    }

    img {
      flex: none;
      object-fit: contain;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BrandComponent {
  readonly size = input(32);
}
