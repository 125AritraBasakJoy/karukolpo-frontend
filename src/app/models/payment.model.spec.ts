import { formatPaymentStatus } from './payment.model';

describe('formatPaymentStatus', () => {
  it('handles unpaid status for COD with positive amountDue, COD with 0, and non-COD', () => {
    expect(formatPaymentStatus('unpaid', 350, 'cod')).toEqual({
      label: 'To collect ৳350',
      severity: 'warn',
      rawStatus: 'unpaid'
    });
    expect(formatPaymentStatus('unpaid', 0, 'cod')).toEqual({
      label: 'Unpaid',
      severity: 'warn',
      rawStatus: 'unpaid'
    });
    expect(formatPaymentStatus('unpaid', 350, 'bkash')).toEqual({
      label: 'Unpaid',
      severity: 'warn',
      rawStatus: 'unpaid'
    });
    expect(formatPaymentStatus('UNPAID', 350, null)).toEqual({
      label: 'Unpaid',
      severity: 'warn',
      rawStatus: 'unpaid'
    });
  });

  it('handles awaiting_verification, paid, refunded, and void statuses', () => {
    expect(formatPaymentStatus('awaiting_verification')).toEqual({
      label: 'Verify payment',
      severity: 'info',
      rawStatus: 'awaiting_verification'
    });
    expect(formatPaymentStatus('  paid  ')).toEqual({
      label: 'Paid',
      severity: 'success',
      rawStatus: 'paid'
    });
    expect(formatPaymentStatus('refunded')).toEqual({
      label: 'Refunded',
      severity: 'secondary',
      rawStatus: 'refunded'
    });
    expect(formatPaymentStatus('void')).toEqual({
      label: 'Cancelled',
      severity: 'secondary',
      rawStatus: 'void'
    });
  });

  it('handles partially_paid with positive and zero amountDue', () => {
    expect(formatPaymentStatus('partially_paid', 120)).toEqual({
      label: 'Partially paid · ৳120 due',
      severity: 'warn',
      rawStatus: 'partially_paid'
    });
    expect(formatPaymentStatus('partially_paid', 0)).toEqual({
      label: 'Partially paid',
      severity: 'warn',
      rawStatus: 'partially_paid'
    });
  });

  it('handles refund_due with non-zero and zero amountDue', () => {
    expect(formatPaymentStatus('refund_due', -200)).toEqual({
      label: 'Refund ৳200',
      severity: 'danger',
      rawStatus: 'refund_due'
    });
    expect(formatPaymentStatus('refund_due', 0)).toEqual({
      label: 'Refund due',
      severity: 'danger',
      rawStatus: 'refund_due'
    });
  });

  it('handles null, undefined, empty, and unknown statuses in default branch', () => {
    expect(formatPaymentStatus(null)).toEqual({
      label: 'Unpaid',
      severity: 'warn',
      rawStatus: 'unpaid'
    });
    expect(formatPaymentStatus(undefined)).toEqual({
      label: 'Unpaid',
      severity: 'warn',
      rawStatus: 'unpaid'
    });
    expect(formatPaymentStatus('')).toEqual({
      label: 'Unpaid',
      severity: 'warn',
      rawStatus: 'unpaid'
    });
    expect(formatPaymentStatus('custom_pending')).toEqual({
      label: 'custom_pending',
      severity: 'warn',
      rawStatus: 'unpaid'
    });
  });
});
