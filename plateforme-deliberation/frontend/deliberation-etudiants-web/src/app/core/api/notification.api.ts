import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { MockNotificationApi } from '../mocks/mock-notification.api';
import { AppNotification } from '../models/notification.model';

/**
 * In-app notifications of the signed-in user (UC-29).
 * No backend endpoint yet: the mock implementation is used. Expected endpoints:
 * GET /api/v1/notifications, POST /api/v1/notifications/{id}/read, POST /api/v1/notifications/read-all.
 */
@Injectable({ providedIn: 'root', useFactory: () => inject(MockNotificationApi) })
export abstract class NotificationApi {
  abstract list(): Observable<AppNotification[]>;
  abstract markRead(id: number): Observable<void>;
  abstract markAllRead(): Observable<void>;
}
