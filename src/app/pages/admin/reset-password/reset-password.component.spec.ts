import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { ActivatedRoute, Router } from '@angular/router';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { ResetPasswordComponent } from './reset-password.component';
import { AuthService } from '../../../core/services';

describe('ResetPasswordComponent', () => {
  let component: ResetPasswordComponent;
  let fixture: ComponentFixture<ResetPasswordComponent>;
  let authServiceSpy: jasmine.SpyObj<AuthService>;
  let messageServiceSpy: jasmine.SpyObj<MessageService>;
  let routerSpy: jasmine.SpyObj<Router>;

  beforeEach(async () => {
    authServiceSpy = jasmine.createSpyObj('AuthService', ['resetPassword']);
    messageServiceSpy = jasmine.createSpyObj('MessageService', ['add']);
    routerSpy = jasmine.createSpyObj('Router', ['navigate']);

    await TestBed.configureTestingModule({
      imports: [ResetPasswordComponent],
      providers: [
        provideNoopAnimations(),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParamMap: { get: () => 'reset-token-123' } } }
        },
        { provide: Router, useValue: routerSpy },
        { provide: AuthService, useValue: authServiceSpy },
        { provide: MessageService, useValue: messageServiceSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(ResetPasswordComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should read token on init', () => {
    expect(component.token).toBe('reset-token-123');
  });

  it('should validate empty fields, weak password, mismatched password, success, and error', () => {
    component.resetPassword();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Both fields are required' }));

    component.newPassword = 'weak';
    component.confirmPassword = 'weak';
    component.resetPassword();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Please satisfy all password requirements' }));

    component.newPassword = 'Strong1@Password';
    component.confirmPassword = 'Different1@Password';
    component.resetPassword();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Passwords do not match' }));

    authServiceSpy.resetPassword.and.returnValue(of({}));
    component.confirmPassword = 'Strong1@Password';
    component.resetPassword();
    expect(authServiceSpy.resetPassword).toHaveBeenCalledWith('reset-token-123', 'Strong1@Password');
    expect(component.resetSuccess()).toBeTrue();

    authServiceSpy.resetPassword.and.returnValue(throwError(() => ({ error: { detail: 'Expired token' } })));
    component.resetPassword();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Expired token' }));

    authServiceSpy.resetPassword.and.returnValue(throwError(() => ({})));
    component.resetPassword();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({
      detail: 'The reset link may be expired or invalid. Please request a new one.'
    }));
  });

  it('should navigate to login on goToLogin', () => {
    component.goToLogin();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin/login']);
  });
});
