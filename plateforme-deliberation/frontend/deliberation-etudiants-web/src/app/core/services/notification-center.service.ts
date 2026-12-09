import { Injectable, computed, inject, signal } from '@angular/core';

import { NotificationApi } from '../api/notification.api';
import { AppNotification } from '../models/notification.model';

/** Holds the notifications shown under the bell of the header. */
@Injectable({ providedIn: 'root' })
export class NotificationCenterService {
  private readonly api = inject(NotificationApi);

  readonly items = signal<AppNotification[]>([]);
  readonly unreadCount = computed(() => this.items().filter((n) => !n.readAt).length);

  refresh(): void {
    this.api.list().subscribe((items) => this.items.set(items));
  }

  markRead(id: number): void {
    this.api.markRead(id).subscribe(() =>
      this.items.update((list) =>
        list.map((n) => (n.id === id && !n.readAt ? { ...n, readAt: new Date().toISOString() } : n))
      )
    );
  }

  markAllRead(): void {
    this.api.markAllRead().subscribe(() => {
      const now = new Date().toISOString();
      this.items.update((list) => list.map((n) => (n.readAt ? n : { ...n, readAt: now })));
    });
  }
}
