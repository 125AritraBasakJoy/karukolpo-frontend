import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router } from '@angular/router';
import { MaintenanceComponent } from './maintenance.component';
import { MaintenanceService } from '../../core/services/maintenance/maintenance.service';

describe('MaintenanceComponent', () => {
  let component: MaintenanceComponent;
  let fixture: ComponentFixture<MaintenanceComponent>;
  let statusSignal: ReturnType<typeof signal<{ enabled: boolean; message: string | null; ends_at: string | null }>>;
  let routerSpy: jasmine.SpyObj<Router>;

  beforeEach(async () => {
    statusSignal = signal({ enabled: true, message: 'Under maintenance', ends_at: null });
    routerSpy = jasmine.createSpyObj('Router', ['navigate'], { url: '/maintenance' });

    await TestBed.configureTestingModule({
      imports: [MaintenanceComponent],
      providers: [
        provideNoopAnimations(),
        {
          provide: MaintenanceService,
          useValue: { status: statusSignal }
        },
        {
          provide: Router,
          useValue: routerSpy
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(MaintenanceComponent);
    component = fixture.componentInstance;
  });

  it('should expose maintenance status getter', () => {
    expect(component.status).toEqual({ enabled: true, message: 'Under maintenance', ends_at: null });
  });

  it('should navigate to / when maintenance is disabled and url is /maintenance', () => {
    statusSignal.set({ enabled: false, message: '', ends_at: null });
    TestBed.runInInjectionContext(() => component.ngOnInit());
    TestBed.flushEffects();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/']);
  });

  it('should reactively navigate to / when status transitions from enabled to disabled', () => {
    TestBed.runInInjectionContext(() => component.ngOnInit());
    TestBed.flushEffects();
    expect(routerSpy.navigate).not.toHaveBeenCalled();

    statusSignal.set({ enabled: false, message: '', ends_at: null });
    TestBed.flushEffects();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/']);
  });

  it('should not navigate when url is not /maintenance', () => {
    Object.defineProperty(routerSpy, 'url', { get: () => '/other' });
    statusSignal.set({ enabled: false, message: '', ends_at: null });
    TestBed.runInInjectionContext(() => component.ngOnInit());
    TestBed.flushEffects();

    expect(routerSpy.navigate).not.toHaveBeenCalled();
  });

  it('should unsubscribe on destroy and handle destroy when subscription is null', () => {
    expect(() => component.ngOnDestroy()).not.toThrow();

    TestBed.runInInjectionContext(() => component.ngOnInit());
    expect(() => component.ngOnDestroy()).not.toThrow();
  });
});
