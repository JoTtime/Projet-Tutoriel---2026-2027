import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { TranslatePipe } from '../../../core/i18n/t.pipe';
import { IconComponent } from '../icon/icon.component';

/**
 * Header of a page: an optional back link and "Read only" chip, the title, one line of context,
 * and the actions (projected content) on the right. title, subtitle and backLabel are translation keys.
 * Styles: .page-head in styles.scss.
 */
@Component({
  selector: 'app-page-header',
  imports: [RouterLink, TranslatePipe, IconComponent],
  templateUrl: './page-header.component.html',
  styles: `
    :host {
      display: block;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class PageHeaderComponent {
  readonly title = input.required<string>();
  readonly subtitle = input('');
  readonly back = input('');
  readonly backLabel = input('');
  readonly readOnly = input(false);
}
