import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormControl, Validators } from '@angular/forms';
import { ValidationMessageComponent } from './validation-message.component';

describe('ValidationMessageComponent', () => {
  let component: ValidationMessageComponent;
  let fixture: ComponentFixture<ValidationMessageComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ValidationMessageComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(ValidationMessageComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should return null when control is null', () => {
    component.control = null;
    expect(component.errorMessage).toBeNull();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.error-message')).toBeNull();
  });

  it('should return null when control has no errors', () => {
    const ctrl = new FormControl('hello', Validators.required);
    ctrl.markAsTouched();
    component.control = ctrl;
    expect(component.errorMessage).toBeNull();
  });

  it('should return null when control has errors but is untouched and pristine', () => {
    const ctrl = new FormControl('', Validators.required);
    component.control = ctrl;
    expect(component.errorMessage).toBeNull();
  });

  it('should return error message when control has errors and is touched', () => {
    const ctrl = new FormControl('', Validators.required);
    ctrl.markAsTouched();
    component.control = ctrl;
    fixture.detectChanges();

    expect(component.errorMessage).toBe('This field is required');
    const el = fixture.nativeElement.querySelector('.error-message');
    expect(el).toBeTruthy();
    expect(el.textContent).toContain('This field is required');
  });

  it('should return error message when control has errors and is dirty', () => {
    const ctrl = new FormControl('ab', Validators.minLength(5));
    ctrl.markAsDirty();
    component.control = ctrl;
    expect(component.errorMessage).toBe('Minimum length is 5 characters');
  });

  it('should skip inherited properties on errors object and return null if no own error keys exist', () => {
    const inheritedErrors = Object.create({ required: true });
    const fakeControl: any = {
      errors: inheritedErrors,
      touched: true,
      dirty: false
    };
    component.control = fakeControl;
    expect(component.errorMessage).toBeNull();
  });
});
