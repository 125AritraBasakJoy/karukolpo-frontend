import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { LoginComponent } from './login.component';
import { AuthService, PwaInstallService } from '../../../core/services';

describe('LoginComponent', () => {
  let component: LoginComponent;
  let fixture: ComponentFixture<LoginComponent>;
  let authServiceSpy: jasmine.SpyObj<AuthService>;
  let pwaInstallSpy: jasmine.SpyObj<PwaInstallService>;
  let messageServiceSpy: jasmine.SpyObj<MessageService>;
  let routerSpy: jasmine.SpyObj<Router>;

  beforeEach(async () => {
    authServiceSpy = jasmine.createSpyObj('AuthService', ['login', 'forgotPassword']);
    pwaInstallSpy = jasmine.createSpyObj('PwaInstallService', ['shouldShow', 'isIOS', 'promptInstall', 'markDismissed']);
    messageServiceSpy = jasmine.createSpyObj('MessageService', ['add']);
    routerSpy = jasmine.createSpyObj('Router', ['navigate']);

    pwaInstallSpy.shouldShow.and.returnValue(false);
    pwaInstallSpy.isIOS.and.returnValue(false);
    pwaInstallSpy.promptInstall.and.returnValue(Promise.resolve(true));

    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideNoopAnimations(),
        { provide: AuthService, useValue: authServiceSpy },
        { provide: PwaInstallService, useValue: pwaInstallSpy },
        { provide: MessageService, useValue: messageServiceSpy },
        { provide: Router, useValue: routerSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    component.ngOnDestroy();
  });

  it('should show standard PWA install dialog when shouldShow is true and not iOS', fakeAsync(() => {
    pwaInstallSpy.shouldShow.and.returnValues(false, true);
    pwaInstallSpy.isIOS.and.returnValue(false);

    fixture.detectChanges();
    tick(1200);
    expect(component.displayInstallDialog()).toBeFalse();

    tick(1200);
    expect(component.displayInstallDialog()).toBeTrue();
    expect(component.installPromptShown).toBeTrue();

    // Calling maybeShowInstallPrompt again returns early
    (component as any).maybeShowInstallPrompt();
  }));

  it('should show iOS install dialog when shouldShow and isIOS are true', fakeAsync(() => {
    pwaInstallSpy.shouldShow.and.returnValue(true);
    pwaInstallSpy.isIOS.and.returnValue(true);

    fixture.detectChanges();
    tick(1200);
    expect(component.displayIosInstallDialog()).toBeTrue();
  }));

  it('should confirmInstall (accepted & rejected) and dismissInstall', async () => {
    pwaInstallSpy.promptInstall.and.returnValue(Promise.resolve(true));
    await component.confirmInstall();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'App Installed' }));
    expect(component.displayInstallDialog()).toBeFalse();

    messageServiceSpy.add.calls.reset();
    pwaInstallSpy.promptInstall.and.returnValue(Promise.resolve(false));
    await component.confirmInstall();
    expect(messageServiceSpy.add).not.toHaveBeenCalled();

    component.dismissInstall();
    expect(pwaInstallSpy.markDismissed).toHaveBeenCalled();
    expect(component.displayInstallDialog()).toBeFalse();
    expect(component.displayIosInstallDialog()).toBeFalse();
  });

  it('should validate and perform login (success & error)', () => {
    component.email = '';
    component.password = '';
    component.login();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'warn' }));

    authServiceSpy.login.and.returnValue(of({ token: 'abc' } as any));
    component.email = ' admin@test.com ';
    component.password = 'secret';
    component.login();
    expect(authServiceSpy.login).toHaveBeenCalledWith('admin@test.com', 'secret');
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin/dashboard']);
    expect(component.loading()).toBeFalse();

    authServiceSpy.login.and.returnValue(throwError(() => ({ error: { detail: 'Bad creds' } })));
    component.login();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Bad creds' }));

    authServiceSpy.login.and.returnValue(throwError(() => ({})));
    component.login();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Invalid credentials' }));

    authServiceSpy.login.and.returnValue(throwError(() => ({ status: 0 })));
    component.login();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Cannot reach server. Please check your connection.' }));
  });

  it('should handle forgot password modal, validation, success, and error', () => {
    component.showForgotPassword();
    expect(component.displayForgotPasswordModal).toBeTrue();

    component.forgotEmail = '  ';
    component.sendForgotPassword();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'warn' }));

    authServiceSpy.forgotPassword.and.returnValue(of({}));
    component.forgotEmail = ' user@test.com ';
    component.sendForgotPassword();
    expect(authServiceSpy.forgotPassword).toHaveBeenCalledWith('user@test.com');
    expect(component.displayForgotPasswordModal).toBeFalse();

    authServiceSpy.forgotPassword.and.returnValue(throwError(() => ({ error: { detail: 'Rate limit' } })));
    component.sendForgotPassword();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Rate limit' }));

    authServiceSpy.forgotPassword.and.returnValue(throwError(() => ({})));
    component.sendForgotPassword();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Something went wrong. Please try again.' }));
  });
});
