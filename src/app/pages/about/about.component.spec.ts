import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { AboutComponent } from './about.component';
import { ThemeService } from '../../core/services/theme/theme.service';
import { signal } from '@angular/core';

describe('AboutComponent', () => {
  let component: AboutComponent;
  let fixture: ComponentFixture<AboutComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AboutComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        {
          provide: ThemeService,
          useValue: {
            isDarkMode: signal(false),
            toggleTheme: jasmine.createSpy('toggleTheme')
          }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(AboutComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create with craftDisciplines and values', () => {
    expect(component).toBeTruthy();
    expect(component.craftDisciplines.length).toBe(3);
    expect(component.values.length).toBe(3);
  });

  it('should scroll to story element when it exists', () => {
    const scrollIntoView = jasmine.createSpy('scrollIntoView');
    const mockEl = { scrollIntoView } as unknown as HTMLElement;
    spyOn(document, 'getElementById').and.returnValue(mockEl);

    component.scrollToStory();

    expect(document.getElementById).toHaveBeenCalledWith('story');
    expect(scrollIntoView).toHaveBeenCalledWith({ behavior: 'smooth' });
  });

  it('should do nothing when story element does not exist', () => {
    spyOn(document, 'getElementById').and.returnValue(null);

    expect(() => component.scrollToStory()).not.toThrow();
    expect(document.getElementById).toHaveBeenCalledWith('story');
  });
});
