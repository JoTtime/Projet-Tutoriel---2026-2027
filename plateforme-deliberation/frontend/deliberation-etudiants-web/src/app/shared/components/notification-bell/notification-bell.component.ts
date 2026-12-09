import { ChangeDetectionStrategy, Component, ElementRef, OnInit, inject, signal } from '@angular/core';

import { I18nService } from '../../../core/i18n/i18n.service';
import { TranslatePipe } from '../../../core/i18n/t.pipe';
import { NotificationType } from '../../../core/models/notification.model';
import { NotificationCenterService } from '../../../core/services/notification-center.service';
import { IconComponent } from '../icon/icon.component';

const TYPE_ICONS: Record<NotificationType, string> = {
  JURY_APPOINTED: 'gavel',
  RESIT_MARKS_RECORDED: 'repeat',
  PARAMETERS_CHANGED: 'sliders',
  DELIBERATION_CLOSED: 'fchk',
  DELIBERATION_REOPENED: 'hist'
};

/** Bell of the header with the list of in-app notifications (UC-29). */
@Component({
  selector: 'app-notification-bell',
  imports: [IconComponent, TranslatePipe],
  templateUrl: './notification-bell.component.html',
  styleUrl: './notification-bell.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'open.set(false)'
  }
})
export class NotificationBellComponent implements OnInit {
  private readonly host = inject(ElementRef<HTMLElement>);
  readonly center = inject(NotificationCenterService);
  readonly open = signal(false);
  readonly icons = TYPE_ICONS;
  readonly i18n = inject(I18nService);

  ngOnInit(): void {
    this.center.refresh();
  }

  toggle(): void {
    this.open.update((o) => !o);
  }

  onDocumentClick(event: MouseEvent): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) {
      this.open.set(false);
    }
  }
}
