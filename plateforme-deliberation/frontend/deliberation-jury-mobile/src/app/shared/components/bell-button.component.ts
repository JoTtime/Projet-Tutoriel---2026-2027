import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';

import { I18nService } from '../../core/i18n/i18n.service';
import { NotificationCenterService } from '../../core/services/notification-center.service';
import { GlassDirective } from './glass.directive';
import { IconDirective } from './icon.directive';

/** Glass bell of the photo headers (Home and Profile). Opens the in-app notifications. */
@Component({
  selector: 'app-bell-button',
  imports: [RouterLink, IconDirective, GlassDirective],
  template: `
    <a class="bell lg" glass routerLink="/notifications" [attr.aria-label]="label()">
      <svg class="i" icon="bell"></svg>
      @if (center.showDot()) {
        <i></i>
      }
    </a>
  `,
  styles: `
    .bell {
      position: relative;
      width: 42px;
      height: 42px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      color: var(--bell-ink, #fff);
      background: rgba(255, 255, 255, 0.16);
      border: 1px solid var(--bell-ring, rgba(255, 255, 255, 0.3));
      -webkit-backdrop-filter: blur(10px);
      backdrop-filter: blur(10px);
    }

    i {
      position: absolute;
      top: 9px;
      right: 10px;
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: #e8705f;
      border: 2px solid var(--blue);
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class BellButtonComponent {
  readonly center = inject(NotificationCenterService);
  private readonly i18n = inject(I18nService);
  readonly label = computed(() => {
    const n = this.center.unreadCount();
    return n > 0 && this.center.enabled() ? this.i18n.t('notif.bellAria', { count: n }) : this.i18n.t('notif.title');
  });
}
