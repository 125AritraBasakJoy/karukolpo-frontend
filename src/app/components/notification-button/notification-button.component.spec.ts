import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { of } from 'rxjs';
import { NotificationButtonComponent } from './notification-button.component';
import { NotificationService } from '../../core/services/notification/notification.service';
import { NotificationRead } from '../../models/notification.model';

describe('NotificationButtonComponent', () => {
  let component: NotificationButtonComponent;
  let fixture: ComponentFixture<NotificationButtonComponent>;
  let mockNotificationService: {
    notificationsSignal: ReturnType<typeof signal<NotificationRead[]>>;
    unreadCountSignal: ReturnType<typeof signal<number>>;
    loadingSignal: ReturnType<typeof signal<boolean>>;
    filterUnreadOnlySignal: ReturnType<typeof signal<boolean>>;
    fetchNotifications: jasmine.Spy;
    refreshAll: jasmine.Spy;
    setUnreadOnlyFilter: jasmine.Spy;
    markAllNotificationsAsRead: jasmine.Spy;
    handleNotificationClick: jasmine.Spy;
  };

  const sampleNotifications: NotificationRead[] = [
    { id: '1', title: 'New Order', message: 'Order #123', is_read: false, type: 'order', created_at: new Date().toISOString() } as any,
    { id: '2', title: 'Low Stock', content: 'Item X', read: true, type: 'stock', created_at: new Date().toISOString() } as any
  ];

  beforeEach(async () => {
    mockNotificationService = {
      notificationsSignal: signal<NotificationRead[]>(sampleNotifications),
      unreadCountSignal: signal<number>(1),
      loadingSignal: signal<boolean>(false),
      filterUnreadOnlySignal: signal<boolean>(false),
      fetchNotifications: jasmine.createSpy('fetchNotifications').and.returnValue(of([])),
      refreshAll: jasmine.createSpy('refreshAll'),
      setUnreadOnlyFilter: jasmine.createSpy('setUnreadOnlyFilter'),
      markAllNotificationsAsRead: jasmine.createSpy('markAllNotificationsAsRead').and.returnValue(of(void 0)),
      handleNotificationClick: jasmine.createSpy('handleNotificationClick')
    };

    await TestBed.configureTestingModule({
      imports: [NotificationButtonComponent],
      providers: [
        provideNoopAnimations(),
        { provide: NotificationService, useValue: mockNotificationService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(NotificationButtonComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create and expose signal getters', () => {
    expect(component).toBeTruthy();
    expect(component.notifications.length).toBe(2);
    expect(component.unreadCount).toBe(1);
    expect(component.loading).toBeFalse();
    expect(component.unreadOnly).toBeFalse();
  });

  it('should filter notifications when unreadOnly is true or false', () => {
    mockNotificationService.filterUnreadOnlySignal.set(false);
    expect(component.filteredNotifications.length).toBe(2);

    mockNotificationService.filterUnreadOnlySignal.set(true);
    expect(component.filteredNotifications.length).toBe(1);
    expect(component.filteredNotifications[0].id).toBe('1');
  });

  it('should togglePanel and fetch notifications only when overlay is not visible', () => {
    const ev = new MouseEvent('click');
    const overlay = { overlayVisible: false, toggle: jasmine.createSpy('toggle') };

    component.togglePanel(ev, overlay);
    expect(mockNotificationService.fetchNotifications).toHaveBeenCalledTimes(1);
    expect(overlay.toggle).toHaveBeenCalledWith(ev);

    overlay.overlayVisible = true;
    component.togglePanel(ev, overlay);
    expect(mockNotificationService.fetchNotifications).toHaveBeenCalledTimes(1);
    expect(overlay.toggle).toHaveBeenCalledTimes(2);
  });

  it('should delegate refreshData, setFilter, markAllRead, and onNotificationClick', () => {
    component.refreshData();
    expect(mockNotificationService.refreshAll).toHaveBeenCalled();

    component.setFilter(true);
    expect(mockNotificationService.setUnreadOnlyFilter).toHaveBeenCalledWith(true);

    component.markAllRead();
    expect(mockNotificationService.markAllNotificationsAsRead).toHaveBeenCalled();

    const overlay = { hide: jasmine.createSpy('hide') };
    component.onNotificationClick(sampleNotifications[0], overlay);
    expect(mockNotificationService.handleNotificationClick).toHaveBeenCalledWith(sampleNotifications[0]);
    expect(overlay.hide).toHaveBeenCalled();

    component.onNotificationClick(sampleNotifications[1], null);
    expect(mockNotificationService.handleNotificationClick).toHaveBeenCalledWith(sampleNotifications[1]);
  });

  it('should return correct icon and background class for each notification type', () => {
    expect(component.getNotificationIcon('ORDER')).toBe('pi pi-shopping-cart');
    expect(component.getNotificationIcon('stock')).toBe('pi pi-exclamation-triangle');
    expect(component.getNotificationIcon('system')).toBe('pi pi-cog');
    expect(component.getNotificationIcon(undefined)).toBe('pi pi-bell');

    expect(component.getNotificationIconBg('order')).toContain('blue');
    expect(component.getNotificationIconBg('STOCK')).toContain('amber');
    expect(component.getNotificationIconBg('system')).toContain('purple');
    expect(component.getNotificationIconBg('other')).toContain('primary');
  });

  it('should format timestamps across all ranges', () => {
    expect(component.formatTime(undefined)).toBe('');
    expect(component.formatTime('not-a-date')).toBe('');

    const now = Date.now();
    expect(component.formatTime(new Date(now - 10_000))).toBe('Just now');
    expect(component.formatTime(new Date(now - 5 * 60_000).toISOString())).toBe('5m ago');
    expect(component.formatTime(new Date(now - 3 * 3600_000))).toBe('3h ago');

    const oldDate = new Date(now - 48 * 3600_000);
    expect(component.formatTime(oldDate)).toBe(
      oldDate.toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })
    );
  });
});
