import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ConfirmationService, MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { MaintenanceControlComponent } from './maintenance-control.component';
import { MaintenanceService, SiteConfigService } from '../../../core/services';

describe('MaintenanceControlComponent', () => {
  let component: MaintenanceControlComponent;
  let fixture: ComponentFixture<MaintenanceControlComponent>;
  let maintenanceServiceSpy: jasmine.SpyObj<MaintenanceService>;
  let siteConfigSpy: jasmine.SpyObj<SiteConfigService>;
  let messageServiceSpy: jasmine.SpyObj<MessageService>;
  let confirmationService: ConfirmationService;

  beforeEach(async () => {
    maintenanceServiceSpy = jasmine.createSpyObj(
      'MaintenanceService',
      ['getAdminState', 'updateAdminState', 'refreshStatus'],
      { status: signal({ enabled: false, message: '' }) }
    );
    siteConfigSpy = jasmine.createSpyObj('SiteConfigService', ['updateConfig']);
    messageServiceSpy = jasmine.createSpyObj('MessageService', ['add']);

    maintenanceServiceSpy.getAdminState.and.returnValue(of({
      enabled: false,
      message: 'Scheduled update',
      ends_at: '2026-12-25T10:00:00Z',
      updated_at: '2026-12-24T10:00:00Z',
      updated_by: 'admin'
    } as any));
    maintenanceServiceSpy.updateAdminState.and.returnValue(of({
      enabled: true,
      message: 'Down',
      ends_at: null
    } as any));
    maintenanceServiceSpy.refreshStatus.and.returnValue(of({ enabled: true, message: 'Down', ends_at: null }));

    await TestBed.configureTestingModule({
      imports: [MaintenanceControlComponent],
      providers: [
        provideNoopAnimations(),
        { provide: MaintenanceService, useValue: maintenanceServiceSpy },
        { provide: SiteConfigService, useValue: siteConfigSpy },
        { provide: MessageService, useValue: messageServiceSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(MaintenanceControlComponent);
    component = fixture.componentInstance;
    confirmationService = fixture.debugElement.injector.get(ConfirmationService);
    fixture.detectChanges();
  });

  it('should load maintenance state on init and expose currentDate', () => {
    expect(component.enabled).toBeFalse();
    expect(component.message).toBe('Scheduled update');
    expect(component.endsAt instanceof Date).toBeTrue();
    expect(component.currentDate instanceof Date).toBeTrue();
  });

  it('should handle loadState error', () => {
    maintenanceServiceSpy.getAdminState.and.returnValue(throwError(() => new Error('load err')));
    component.ngOnInit();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'error' }));
  });

  it('should confirm toggle change (accept & reject)', () => {
    const confirmSpy = spyOn(confirmationService, 'confirm').and.callFake((opts: any) => opts.accept());
    component.onToggleChange({ checked: true });
    expect(confirmSpy).toHaveBeenCalled();
    expect(maintenanceServiceSpy.updateAdminState).toHaveBeenCalled();
    expect(siteConfigSpy.updateConfig).toHaveBeenCalledWith({ isMaintenanceMode: true });

    confirmSpy.and.callFake((opts: any) => opts.reject());
    component.onToggleChange({ checked: false });
    expect(component.enabled).toBeTrue();
  });

  it('should handle save with empty message/endsAt, refreshStatus error, and updateAdminState error', () => {
    component.enabled = false;
    component.message = '   ';
    component.endsAt = null;
    maintenanceServiceSpy.updateAdminState.and.returnValue(of({ enabled: false, message: null, ends_at: null } as any));
    maintenanceServiceSpy.refreshStatus.and.returnValue(throwError(() => new Error('refresh err')));

    component.save();
    expect(maintenanceServiceSpy.updateAdminState).toHaveBeenCalledWith({
      enabled: false,
      message: null,
      ends_at: null
    });
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Maintenance Mode is now OFF' }));

    maintenanceServiceSpy.updateAdminState.and.returnValue(throwError(() => new Error('save err')));
    component.save();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to update maintenance state.' }));
  });
});
