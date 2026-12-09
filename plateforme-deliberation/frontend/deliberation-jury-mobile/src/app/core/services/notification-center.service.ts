import { Injectable, computed, inject, signal } from '@angular/core';

import { NotificationApi } from '../api/notification.api';
import { AppNotification } from '../models/notification.model';

const ENABLED_KEY = 'delibero.jury.notifications';

/** In-app notifications (UC-29). Delibero sends no e-mail and no push message. */
@Injectable({ providedIn: 'root' })
export class NotificationCenterService {
  private readonly api = inject(NotificationApi);

  readonly items = signal<AppNotification[]>([]);
  /** Switch "Notifications" of the profile: hides the red dot when off. Kept on the phone. */
  readonly enabled = signal(localStorage.getItem(ENABLED_KEY) !== 'off');
  readonly unreadCount = computed(() => this.items().filter((n) => !n.readAt).length);
  readonly showDot = computed(() => this.enabled() && this.unreadCount() > 0);

  refresh(): void {
    this.api.list().subscribe((items) => this.items.set(items));
  }

  setEnabled(on: boolean): void {
    this.enabled.set(on);
    localStorage.setItem(ENABLED_KEY, on ? 'on' : 'off');
  }

  markRead(id: number): void {
    this.api.markRead(id).subscribe(() =>
      this.items.update((list) => list.map((n) => (n.id === id && !n.readAt ? { ...n, readAt: new Date().toISOString() } : n)))
    );
  }

  markAllRead(): void {
    this.api.markAllRead().subscribe(() => {
      const now = new Date().toISOString();
      this.items.update((list) => list.map((n) => (n.readAt ? n : { ...n, readAt: now })));
    });
  }
}
