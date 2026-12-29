import { PLATFORM_ID } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Meta } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { NotFoundComponent } from './not-found.component';

describe('NotFoundComponent', () => {
  it('should call window.history.back in browser platform and manage noindex meta tag', async () => {
    await TestBed.configureTestingModule({
      imports: [NotFoundComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        { provide: PLATFORM_ID, useValue: 'browser' }
      ]
    }).compileComponents();

    const meta = TestBed.inject(Meta);
    const fixture: ComponentFixture<NotFoundComponent> = TestBed.createComponent(NotFoundComponent);
    const component = fixture.componentInstance;
    fixture.detectChanges();

    expect(meta.getTag('name="robots"')?.content).toBe('noindex');

    const backSpy = spyOn(window.history, 'back');
    component.goBack();
    expect(backSpy).toHaveBeenCalled();

    fixture.destroy();
    expect(meta.getTag('name="robots"')).toBeNull();
  });

  it('should not call window.history.back on server platform', async () => {
    await TestBed.configureTestingModule({
      imports: [NotFoundComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        { provide: PLATFORM_ID, useValue: 'server' }
      ]
    }).compileComponents();

    const fixture = TestBed.createComponent(NotFoundComponent);
    const component = fixture.componentInstance;

    const backSpy = spyOn(window.history, 'back');
    component.goBack();
    expect(backSpy).not.toHaveBeenCalled();
  });
});
