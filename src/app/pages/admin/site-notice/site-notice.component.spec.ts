import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ConfirmationService, MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { AdminSiteNoticeComponent } from './site-notice.component';
import { SiteNoticeService } from '../../../core/services';

describe('AdminSiteNoticeComponent', () => {
  let component: AdminSiteNoticeComponent;
  let fixture: ComponentFixture<AdminSiteNoticeComponent>;
  let noticeServiceSpy: jasmine.SpyObj<SiteNoticeService>;
  let messageServiceSpy: jasmine.SpyObj<MessageService>;
  let confirmationService: ConfirmationService;

  beforeEach(async () => {
    noticeServiceSpy = jasmine.createSpyObj('SiteNoticeService', ['getAdmin', 'update', 'refresh']);
    messageServiceSpy = jasmine.createSpyObj('MessageService', ['add']);

    noticeServiceSpy.getAdmin.and.returnValue(of({ enabled: false, state: 'off' } as any));
    noticeServiceSpy.update.and.returnValue(of({ enabled: true, state: 'live' } as any));

    await TestBed.configureTestingModule({
      imports: [AdminSiteNoticeComponent],
      providers: [
        provideNoopAnimations(),
        { provide: SiteNoticeService, useValue: noticeServiceSpy },
        { provide: MessageService, useValue: messageServiceSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(AdminSiteNoticeComponent);
    component = fixture.componentInstance;
    confirmationService = fixture.debugElement.injector.get(ConfirmationService);
    fixture.detectChanges();
  });

  it('should load state and compute previewNotice, stateTagLabel, and stateTagClass', () => {
    expect(component.previewNotice.message).toBe('Notice preview message will scroll here...');
    component.message = 'Holiday sale';
    expect(component.previewNotice.message).toBe('Holiday sale');

    component.serverState = null;
    expect(component.stateTagLabel).toBe('Unknown');
    expect(component.stateTagClass).toBe('state-off');

    for (const [state, label, cls] of [
      ['live', 'Live', 'state-live'],
      ['scheduled', 'Scheduled', 'state-scheduled'],
      ['ended', 'Ended', 'state-ended'],
      ['off', 'Off', 'state-off']
    ] as const) {
      component.serverState = { state } as any;
      expect(component.stateTagLabel).toBe(label);
      expect(component.stateTagClass).toBe(cls);
    }
  });

  it('should handle loadState errors with string detail, array detail, and fallback', () => {
    noticeServiceSpy.getAdmin.and.returnValue(throwError(() => ({ error: { detail: 'Load failed' } })));
    component.loadState();
    expect(component.hasLoadError()).toBeTrue();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Load failed' }));

    noticeServiceSpy.getAdmin.and.returnValue(throwError(() => ({ error: { detail: [{ msg: 'Array error' }] } })));
    component.loadState();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Array error' }));

    noticeServiceSpy.getAdmin.and.returnValue(throwError(() => ({ error: { detail: [{}] } })));
    component.loadState();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to load notice configuration.' }));

    noticeServiceSpy.getAdmin.and.returnValue(throwError(() => ({})));
    component.loadState();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to load notice configuration.' }));
  });

  it('should handle toggle confirmation (accept, reject, error)', () => {
    const confirmSpy = spyOn(confirmationService, 'confirm').and.callFake((opts: any) => opts.accept());
    component.onToggleChange({ checked: true });
    expect(noticeServiceSpy.update).toHaveBeenCalledWith({ enabled: true });
    expect(noticeServiceSpy.refresh).toHaveBeenCalled();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Site notice is now ON.' }));

    noticeServiceSpy.update.and.returnValue(of({ enabled: false, state: 'off' } as any));
    component.onToggleChange({ checked: false });
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Site notice is now OFF.' }));

    noticeServiceSpy.update.and.returnValue(throwError(() => new Error('toggle err')));
    component.onToggleChange({ checked: false });
    expect(component.enabled).toBeTrue();

    confirmSpy.and.callFake((opts: any) => opts.reject());
    component.onToggleChange({ checked: false });
    expect(component.enabled).toBeTrue();
  });

  it('should validate and publish notice (live & scheduled), and cancelDraft', () => {
    component.message = '   ';
    component.publish();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'A notice needs a message before it can be switched on' }));

    component.message = 'a'.repeat(501);
    component.publish();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Message exceeds the 500 character limit.' }));

    const now = new Date();
    const earlier = new Date(now.getTime() - 3600000);
    const future = new Date(now.getTime() + 86400000);

    component.message = 'Valid';
    component.startsAt = future;
    component.endsAt = earlier;
    component.publish();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'The end time must be after the start time' }));

    component.startsAt = null;
    component.endsAt = earlier;
    component.publish();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'The end time has already passed' }));

    // Live publish (only startsAt, no endsAt)
    component.startsAt = now;
    component.endsAt = null;
    noticeServiceSpy.update.and.returnValue(of({ enabled: true, state: 'live' } as any));
    component.publish();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Notice published to storefront.' }));

    // Scheduled publish
    component.message = 'Valid';
    component.startsAt = now;
    component.endsAt = future;
    noticeServiceSpy.update.and.returnValue(of({ enabled: true, state: 'scheduled' } as any));
    component.publish();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Notice scheduled successfully.' }));

    component.message = 'Valid';
    noticeServiceSpy.update.and.returnValue(throwError(() => new Error('pub err')));
    component.publish();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'error' }));

    component.cancelDraft();
    expect(component.message).toBe('');
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Cancelled' }));
  });
});
