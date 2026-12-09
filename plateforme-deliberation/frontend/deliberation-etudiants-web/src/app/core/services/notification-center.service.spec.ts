import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { NotificationCenterService } from './notification-center.service';

describe('NotificationCenterService', () => {
  let center: NotificationCenterService;

  beforeEach(() => {
    center = TestBed.inject(NotificationCenterService);
  });

  it('counts unread notifications and marks them all as read', fakeAsync(() => {
    center.refresh();
    tick(200);
    expect(center.items().length).toBe(5);
    expect(center.unreadCount()).toBe(1);

    center.markAllRead();
    expect(center.unreadCount()).toBe(0);
  }));
});
