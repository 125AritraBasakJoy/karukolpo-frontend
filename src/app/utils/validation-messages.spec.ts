import { VALIDATION_MESSAGES, getValidatorErrorMessage } from './validation-messages';

describe('validation-messages', () => {
  it('defines expected static and function messages', () => {
    expect(VALIDATION_MESSAGES.required).toBe('This field is required');
    expect(VALIDATION_MESSAGES.email).toBe('Please enter a valid email address');
    expect(VALIDATION_MESSAGES.minlength(4)).toBe('Minimum length is 4 characters');
    expect(VALIDATION_MESSAGES.maxlength(20)).toBe('Maximum length is 20 characters');
    expect(VALIDATION_MESSAGES.pattern).toBe('Invalid format');
    expect(VALIDATION_MESSAGES.match).toBe('Passwords do not match');
  });

  it('returns static message for known non-function validator', () => {
    expect(getValidatorErrorMessage('required')).toBe('This field is required');
    expect(getValidatorErrorMessage('email')).toBe('Please enter a valid email address');
    expect(getValidatorErrorMessage('pattern')).toBe('Invalid format');
    expect(getValidatorErrorMessage('match')).toBe('Passwords do not match');
  });

  it('returns formatted message for function validator with requiredLength object', () => {
    expect(getValidatorErrorMessage('minlength', { requiredLength: 6 })).toBe('Minimum length is 6 characters');
    expect(getValidatorErrorMessage('maxlength', { requiredLength: 50 })).toBe('Maximum length is 50 characters');
  });

  it('returns formatted message for function validator with primitive validatorValue', () => {
    expect(getValidatorErrorMessage('minlength', 8)).toBe('Minimum length is 8 characters');
    expect(getValidatorErrorMessage('maxlength', 100)).toBe('Maximum length is 100 characters');
  });

  it('returns default message for unknown validator', () => {
    expect(getValidatorErrorMessage('customUnknown')).toBe('Invalid field');
  });
});
