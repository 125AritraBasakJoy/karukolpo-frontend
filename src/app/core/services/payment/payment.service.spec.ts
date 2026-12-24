import { TestBed } from '@angular/core/testing';
import { PLATFORM_ID } from '@angular/core';
import { of } from 'rxjs';
import { PaymentService } from './payment.service';
import { PAYMENTS_API } from './payment.api';
import { ApiService } from '../api/api.service';

describe('PAYMENTS_API & PaymentService', () => {
  let apiSpy: jasmine.SpyObj<ApiService>;

  function setup(platformId = 'browser') {
    apiSpy = jasmine.createSpyObj('ApiService', ['post', 'patch', 'delete']);
    apiSpy.post.and.returnValue(of({} as any));
    apiSpy.patch.and.returnValue(of({} as any));
    apiSpy.delete.and.returnValue(of({} as any));

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        PaymentService,
        { provide: ApiService, useValue: apiSpy },
        { provide: PLATFORM_ID, useValue: platformId }
      ]
    });
    return TestBed.inject(PaymentService);
  }

  afterEach(() => localStorage.clear());

  it('exposes PAYMENTS_API endpoints', () => {
    expect(PAYMENTS_API.CREATE(1)).toBe('orders/1/payments');
    expect(PAYMENTS_API.CONFIRM(1, 2)).toBe('orders/1/payments/2/confirm');
    expect(PAYMENTS_API.SUBMIT_TRX(1)).toBe('orders/1/payment/submit');
    expect(PAYMENTS_API.VERIFY(1)).toBe('orders/1/payment/verify');
    expect(PAYMENTS_API.REJECT(1)).toBe('orders/1/payment/reject');
    expect(PAYMENTS_API.RECORD_MANUAL(1)).toBe('admin/orders/1/payments');
    expect(PAYMENTS_API.VOID_ENTRY(1, 3)).toBe('admin/orders/1/payments/3');
    expect(PAYMENTS_API.WEBHOOK(1)).toBe('orders/1/payments/payments/webhook');
  });

  it('loads, saves, and reloads QR code in browser and skips localStorage on server', () => {
    localStorage.setItem('bkash_qr_code', 'data:init');
    const svc = setup('browser');
    expect(svc.getQrCode()).toBe('data:init');

    svc.saveQrCode('data:new');
    expect(svc.getQrCode()).toBe('data:new');
    expect(localStorage.getItem('bkash_qr_code')).toBe('data:new');

    localStorage.setItem('bkash_qr_code', 'data:reloaded');
    svc.reloadQrCode();
    expect(svc.getQrCode()).toBe('data:reloaded');

    const ssr = setup('server');
    expect(ssr.getQrCode()).toBeNull();
    ssr.saveQrCode('data:ssr');
    expect(ssr.getQrCode()).toBe('data:ssr');
  });

  it('calls payment API methods', () => {
    const svc = setup('browser');

    svc.createPayment('10', 'bkash').subscribe();
    expect(apiSpy.post).toHaveBeenCalledWith('orders/10/payments', { payment_method: 'bkash' });

    svc.confirmPayment('10', '20', ' TRX-1 ').subscribe();
    expect(apiSpy.patch).toHaveBeenCalledWith('orders/10/payments/20/confirm', { transaction_id: 'TRX-1' });

    svc.verifyPayment('10').subscribe();
    expect(apiSpy.patch).toHaveBeenCalledWith('orders/10/payment/verify', {});

    svc.rejectPayment('10').subscribe();
    expect(apiSpy.patch).toHaveBeenCalledWith('orders/10/payment/reject', {});

    svc.recordManualPayment('10', { amount: 100, method: 'cash' } as any).subscribe();
    expect(apiSpy.post).toHaveBeenCalledWith('admin/orders/10/payments', { amount: 100, method: 'cash' });

    svc.voidPaymentEntry('10', 'e1', 'mistake').subscribe();
    expect(apiSpy.delete).toHaveBeenCalledWith('admin/orders/10/payments/e1', { body: { reason: 'mistake' } });

    svc.voidPaymentEntry('10', 'e2').subscribe();
    expect(apiSpy.delete).toHaveBeenCalledWith('admin/orders/10/payments/e2', { body: {} });
  });
});
