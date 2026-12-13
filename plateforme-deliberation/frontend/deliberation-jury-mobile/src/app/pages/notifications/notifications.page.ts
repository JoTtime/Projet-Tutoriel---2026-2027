import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { IonContent } from '@ionic/angular/standalone';

import { I18nService } from '../../core/i18n/i18n.service';
import { TranslatePipe } from '../../core/i18n/t.pipe';
import { NotificationType } from '../../core/models/notification.model';
import { BackNavigationService } from '../../core/services/back-navigation.service';
import { NotificationCenterService } from '../../core/services/notification-center.service';
import { IconDirective } from '../../shared/components/icon.directive';

const ICONS: Record<NotificationType, string> = {
  JURY_APPOINTED: 'gavel',
  RESIT_MARKS_RECORDED: 'repeat',
  PARAMETERS_CHANGED: 'sliders',
  DELIBERATION_CLOSED: 'fchk',
  DELIBERATION_REOPENED: 'history'
};

/** In-app notifications (UC-29), opened from the bell. Not sent by e-mail, no push message. */
@Component({
  selector: 'app-notifications',
  imports: [IonContent, IconDirective, TranslatePipe],
  template: `
    <ion-content>
      <div class="ph2">
        <button class="bk" type="button" [attr.aria-label]="'common.back' | t" (click)="back()"><svg class="i" icon="chev"></svg></button>
        <h1>{{ 'notif.title' | t }}</h1>
        @if (center.unreadCount() > 0) {
          <button class="lnk" type="button" (click)="center.markAllRead()">{{ 'notif.markAll' | t }}</button>
        }
      </div>
      <div class="pgb">
        @if (!center.enabled()) {
          <p class="off" role="status">{{ 'notif.dotOff' | t }}</p>
        }
        <div class="grp">
          @for (n of center.items(); track n.id) {
            <button class="nf" type="button" [class.unread]="!n.readAt" (click)="center.markRead(n.id)">
              <span class="si" [class.t2]="!!n.readAt"><svg class="i" [icon]="icons[n.type]"></svg></span>
              <span class="tx">
                <strong>{{ 'notif.type.' + n.type | t }}@if (!n.readAt) {<i [attr.aria-label]="'notif.unread' | t"></i>}</strong>
                <span>{{ n.message }}</span>
                <small>{{ i18n.timeAgo(n.createdAt) }}@if (n.deliberationTag) { · <b>{{ n.deliberationTag }}</b>}</small>
              </span>
            </button>
          } @empty {
            <p class="empty">{{ 'notif.emptyShort' | t }}</p>
          }
        </div>
        <p class="nt foot"><svg class="i" icon="lock"></svg>{{ 'notif.footer' | t }}</p>
      </div>
    </ion-content>
  `,
  styles: `
    .nf {
      display: flex;
      gap: 12px;
      width: 100%;
      text-align: left;
      padding: 13px 14px;
      border-top: 1px solid var(--m-row-line);

      &:first-child {
        border-top: 0;
      }

      &.unread {
        background: var(--m-card-2);
      }
    }

    .tx {
      flex: 1;
      min-width: 0;
      font-size: 13.5px;
      line-height: 1.4;
      color: var(--muted);

      strong {
        display: flex;
        align-items: center;
        gap: 6px;
        color: var(--text);
        font-size: 14.5px;
        font-weight: 600;
      }

      i {
        width: 7px;
        height: 7px;
        border-radius: 50%;
        background: var(--blue);
      }

      small {
        display: block;
        margin-top: 3px;
        font-size: 12px;
      }

      b {
        color: var(--blue);
        font-weight: 600;
      }
    }

    .empty {
      margin: 0;
      padding: 20px 14px;
      color: var(--muted);
      font-size: 14px;
    }

    .off {
      margin: 0;
      padding: 10px 12px;
      border-radius: 12px;
      background: var(--amber-soft);
      color: var(--amber-ink);
      font-size: 13px;
    }

    .foot {
      display: flex;
      gap: 8px;
      align-items: center;

      .i {
        width: 15px;
        height: 15px;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class NotificationsPage {
  private readonly history = inject(BackNavigationService);
  readonly center = inject(NotificationCenterService);
  readonly icons = ICONS;
  readonly i18n = inject(I18nService);

  constructor() {
    if (this.center.items().length === 0) {
      this.center.refresh();
    }
  }

  back(): void {
    this.history.back();
  }
}
