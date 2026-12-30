import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { TranslatePipe } from '../../core/i18n/t.pipe';
import { AuthService } from '../../core/services/auth.service';
import { NAV_ITEMS } from '../../layout/nav-items';
import { IconComponent } from '../../shared/components/icon/icon.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';

/** Home of a role that has no dashboard of its own, such as a role created by a school: the pages it opens. */
@Component({
  selector: 'app-basic-home',
  imports: [RouterLink, IconComponent, TranslatePipe, PageHeaderComponent],
  template: `
    <app-page-header title="home.basic.title" subtitle="home.basic.sub" />
    @if (pages.length > 0) {
      <ul class="card">
        @for (page of pages; track page.path) {
          <li>
            <a [routerLink]="page.path"><app-icon [name]="page.icon" /><b>{{ page.label | t }}</b><app-icon name="cr" /></a>
          </li>
        }
      </ul>
    } @else {
      <p class="card none">{{ 'home.basic.none' | t }}</p>
    }
  `,
  styles: `
    :host {
      display: block;
    }

    ul {
      list-style: none;
      margin: 0;
      padding: 4px 18px;
      max-width: 560px;
    }

    li + li {
      border-top: 1px solid var(--line);
    }

    a {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 14px 0;
      font-size: 13px;
      color: var(--text);
      text-decoration: none;
    }

    a:hover b {
      color: var(--blue-text);
    }

    b {
      flex: 1;
      font-weight: 600;
    }

    .none {
      max-width: 560px;
      padding: 18px;
      font-size: 13px;
      color: var(--muted);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BasicHomeComponent {
  private readonly auth = inject(AuthService);
  readonly pages = NAV_ITEMS.filter((item) => item.permissions && this.auth.can(item.permissions));
}
