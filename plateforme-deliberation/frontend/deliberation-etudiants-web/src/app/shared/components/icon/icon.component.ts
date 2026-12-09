import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Stroke icon from the sprite of index.html: <app-icon name="bell" />. */
@Component({
  selector: 'app-icon',
  template: `<svg class="i" aria-hidden="true" focusable="false"><use [attr.href]="'#i-' + name()" /></svg>`,
  styles: `
    :host {
      display: contents;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class IconComponent {
  readonly name = input.required<string>();
}
