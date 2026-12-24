import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { PLATFORM_ID } from '@angular/core';
import { Router } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { MessageService } from 'primeng/api';
import { NotificationService } from './notification.service';
import { NOTIFICATIONS_API } from './notification.api';
import { ApiService } from '../api/api.service';
import { AuthService } from '../auth/auth.service';
import { OrderService } from '../order/order.service';
import { ProductService } from '../product/product.service';

describe('NOTIFICATIONS_API & NotificationService', () => {
  let apiSpy: jasmine.SpyObj<ApiService>;
  let authSpy: jasmine.SpyObj<AuthService>;
  let routerSpy: jasmine.SpyObj<Router>;
  let orderNotification$: Subject<{ id: string; type: 'new' | 'update' }>;
  let productSpy: jasmine.SpyObj<ProductService>;

  function setup(platformId = 'browser', authenticated = true, storedNotifs?: string) {
    localStorage.clear();
    if (storedNotifs !== undefined) {
      localStorage.setItem('admin_notifications', storedNotifs);
    }

    apiSpy = jasmine.createSpyObj('ApiService', ['get', 'post']);
    apiSpy.get.and.returnValue(of([]));
    apiSpy.post.and.returnValue(of(undefined));

    authSpy = jasmine.createSpyObj('AuthService', ['isAuthenticated']);
    authSpy.isAuthenticated.and.returnValue(authenticated);

    routerSpy = jasmine.createSpyObj('Router', ['navigate']);
    orderNotification$ = new Subject();
    productSpy = jasmine.createSpyObj('ProductService', ['getProducts']);
    productSpy.getProducts.and.returnValue(of([]));

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        NotificationService,
        { provide: ApiService, useValue: apiSpy },
        { provide: AuthService, useValue: authSpy },
        { provide: Router, useValue: routerSpy },
        { provide: OrderService, useValue: { newOrderNotification$: orderNotification$.asObservable() } },
        { provide: ProductService, useValue: productSpy },
        { provide: PLATFORM_ID, useValue: platformId }
      ]
    });
    return TestBed.inject(NotificationService);
  }

  afterEach(() => localStorage.clear());

  it('exposes NOTIFICATIONS_API endpoints', () => {
    expect(NOTIFICATIONS_API.BASE).toBe('admin/notifications');
    expect(NOTIFICATIONS_API.LIST()).toBe('admin/notifications?unread_only=false&skip=0&limit=50');
    expect(NOTIFICATIONS_API.LIST(true, 10, 20)).toBe('admin/notifications?unread_only=true&skip=10&limit=20');
    expect(NOTIFICATIONS_API.UNREAD_COUNT).toBe('admin/notifications/unread-count');
    expect(NOTIFICATIONS_API.READ_ALL).toBe('admin/notifications/read-all');
    expect(NOTIFICATIONS_API.MARK_READ('n1')).toBe('admin/notifications/n1/read');
  });

  it('loads local notifications on browser init, handles invalid JSON and setters/getters', () => {
    const stored = JSON.stringify([
      { id: '1', event_type: 'order_placed', created_at: '2025-01-01T00:00:00', is_read: false },
      { payload: { title: 'Stock', message: 'Low', event_type: 'stock' }, read_at: '2025-01-01', time: '2025-01-01T00:00:00Z' },
      { title: 'Plain', detail: 'Det', read: true }
    ]);
    const svc = setup('browser', true, stored);
    expect(svc.notifications.length).toBe(3);
    expect(svc.unreadCount).toBe(1);
    expect(svc.notifications[0].title).toBe('New Order Placed');
    expect(svc.notifications[1].is_read).toBeTrue();
    expect(svc.notifications[2].message).toBe('Det');

    svc.notifications = [];
    expect(svc.notifications).toEqual([]);

    spyOn(console, 'error');
    setup('browser', true, '{bad');
    expect(console.error).toHaveBeenCalled();
  });

  it('handles fetchNotifications for unauthenticated, array/object responses, and error fallback', () => {
    const unauth = setup('browser', false);
    unauth.fetchNotifications().subscribe(v => expect(v).toEqual([]));
    expect(apiSpy.get).not.toHaveBeenCalled();

    const svc = setup('browser', true);
    apiSpy.get.and.returnValue(of([{ id: '10', title: 'T1' }]));
    svc.fetchNotifications().subscribe(v => expect(v.length).toBe(1));

    apiSpy.get.and.returnValue(of({ items: [{ id: '11', title: 'T2' }] }));
    svc.fetchNotifications().subscribe(v => expect(v[0].id).toBe('11'));

    apiSpy.get.and.returnValue(of({ data: [{ id: '12' }] }));
    svc.fetchNotifications().subscribe(v => expect(v[0].id).toBe('12'));

    apiSpy.get.and.returnValue(of({ notifications: [{ id: '13' }] }));
    svc.fetchNotifications().subscribe(v => expect(v[0].id).toBe('13'));

    apiSpy.get.and.returnValue(of({}));
    svc.fetchNotifications().subscribe(v => expect(v).toEqual([]));

    spyOn(console, 'warn');
    apiSpy.get.and.returnValue(throwError(() => new Error('down')));
    svc.fetchNotifications().subscribe(v => expect(v).toEqual([]));
  });

  it('handles fetchUnreadCount for unauthenticated, number/object/fallback, count increase, and error', () => {
    const unauth = setup('browser', false);
    unauth.fetchUnreadCount().subscribe(c => expect(c).toBe(0));

    const svc = setup('browser', true);
    apiSpy.get.and.callFake(((url: string) => {
      if (url === NOTIFICATIONS_API.UNREAD_COUNT) return of(3);
      return of([]);
    }) as any);
    svc.fetchUnreadCount().subscribe(c => expect(c).toBe(3));
    expect(apiSpy.get).toHaveBeenCalledWith(NOTIFICATIONS_API.LIST(false, 0, 50));

    apiSpy.get.and.returnValue(of({ unread: 2 }));
    svc.fetchUnreadCount().subscribe(c => expect(c).toBe(2));

    apiSpy.get.and.returnValue(of({} as any));
    svc.fetchUnreadCount().subscribe(c => expect(c).toBe(0));

    spyOn(console, 'warn');
    apiSpy.get.and.returnValue(throwError(() => new Error('err')));
    svc.fetchUnreadCount().subscribe(c => expect(c).toBe(0));
  });

  it('marks single and all notifications as read, including local/unauth/error paths', () => {
    const svc = setup('browser', true);
    svc.addNotification({ id: 'n1', title: 'A', message: 'M', time: new Date(), type: 'order', is_read: false, read: false });
    svc.addNotification({ id: 'local-1', title: 'B', message: 'M', time: new Date(), type: 'order', is_read: true, read: true });

    // Local notification does not call backend
    svc.markNotificationAsRead(svc.notifications[0]).subscribe();
    expect(apiSpy.post).not.toHaveBeenCalled();

    // Real notification calls backend + fetchUnreadCount
    apiSpy.post.and.returnValue(of(undefined));
    apiSpy.get.and.returnValue(of({ unread: 0 }));
    svc.markNotificationAsRead(svc.notifications[1]).subscribe();
    expect(apiSpy.post).toHaveBeenCalledWith(NOTIFICATIONS_API.MARK_READ('n1'), {});

    // Error on markNotificationAsRead
    spyOn(console, 'warn');
    apiSpy.post.and.returnValue(throwError(() => new Error('fail')));
    svc.markNotificationAsRead({ id: 'n2', title: 'C', message: 'M', time: new Date(), type: 'order', is_read: false, read: false }).subscribe();

    // markAllNotificationsAsRead success and error
    apiSpy.post.and.returnValue(of(undefined));
    svc.markAllNotificationsAsRead().subscribe();
    expect(svc.unreadCount).toBe(0);

    apiSpy.post.and.returnValue(throwError(() => new Error('fail')));
    svc.markAllNotificationsAsRead().subscribe();

    // Unauthenticated markAllNotificationsAsRead
    const unauth = setup('browser', false);
    unauth.markAllNotificationsAsRead().subscribe();
    expect(apiSpy.post).not.toHaveBeenCalled();
  });

  it('handles setUnreadOnlyFilter, handleNotificationClick, addNotification >50 cap, and clearNotifications', () => {
    const svc = setup('browser', true);
    svc.setUnreadOnlyFilter(true);
    expect(svc.filterUnreadOnlySignal()).toBeTrue();

    const clicked: any[] = [];
    svc.notificationClicked$.subscribe(n => clicked.push(n));

    svc.handleNotificationClick({
      id: 'local-9',
      title: 'Order',
      message: 'M',
      time: new Date(),
      type: 'order',
      is_read: false,
      read: false,
      data: { orderId: 'ORD-1' }
    });
    expect(clicked.length).toBe(1);
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin/dashboard/orders'], { queryParams: { highlight: 'ORD-1' } });

    // Already read notification without orderId
    svc.handleNotificationClick({
      id: 'local-10',
      title: 'Read',
      message: 'M',
      time: new Date(),
      type: 'stock',
      is_read: true,
      read: true
    });

    // >50 cap
    for (let i = 0; i < 55; i++) {
      svc.addNotification({ id: '', title: `N${i}`, message: 'M', time: new Date(), type: 'order', is_read: false, read: false });
    }
    expect(svc.notifications.length).toBe(50);

    svc.clearNotifications();
    expect(svc.notifications).toEqual([]);
  });

  it('initializes, polls, listens to orderService and visibilitychange, checks low stock, and stops', fakeAsync(() => {
    const svc = setup('browser', true);
    const msgSpy = jasmine.createSpyObj('MessageService', ['add']);
    productSpy.getProducts.and.returnValue(of([{ id: 1, name: 'Pot', stock: 2 } as any]));

    const origNotif = (window as any).Notification;
    const notifCtor = jasmine.createSpy('Notification');
    (notifCtor as any).permission = 'default';
    (notifCtor as any).requestPermission = jasmine.createSpy('requestPermission');
    (window as any).Notification = notifCtor;

    try {
      svc.init(msgSpy);
      svc.init(msgSpy); // second startListening / startPolling no-op

      // Trigger order event
      orderNotification$.next({ id: 'ORD-77', type: 'new' });
      orderNotification$.next({ id: 'ORD-78', type: 'update' }); // ignored
      expect(msgSpy.add).toHaveBeenCalled();

      // Low stock timeout (500ms)
      (notifCtor as any).permission = 'granted';
      tick(500);
      expect(msgSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Low Stock Alert' }));
      expect(notifCtor).toHaveBeenCalled();

      // Visibilitychange & polling interval
      spyOnProperty(document, 'hidden', 'get').and.returnValue(false);
      document.dispatchEvent(new Event('visibilitychange'));
      tick(30000);

      // Error in fetchUnreadCount during poll (direct error from fetchUnreadCount to hit outer catchError)
      spyOn(svc, 'fetchUnreadCount').and.returnValue(throwError(() => new Error('poll err')));
      tick(30000);

      svc.stop();
      svc.stop(); // idempotent
    } finally {
      (window as any).Notification = origNotif;
    }
  }));

  it('handles saveLocalNotifications storage error and SSR platform', () => {
    const svc = setup('browser', true);
    spyOn(localStorage, 'setItem').and.throwError('QuotaExceededError');
    spyOn(console, 'error');
    svc.addNotification({ id: 'x', title: 'T', message: 'M', time: new Date(), type: 'order', is_read: false, read: false });
    expect(console.error).toHaveBeenCalled();

    const ssr = setup('server', false);
    ssr.init(jasmine.createSpyObj('MessageService', ['add']));
    ssr.clearNotifications();
    ssr.requestNotificationPermission();
    ssr.showBrowserNotification('T', 'B');
    ssr.stop();
    expect(ssr.notifications).toEqual([]);
  });
});
