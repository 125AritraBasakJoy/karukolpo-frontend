import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { ThemeToggleComponent } from './theme-toggle.component';
import { ThemeService } from '../../core/services/theme/theme.service';

describe('ThemeToggleComponent', () => {
  let component: ThemeToggleComponent;
  let fixture: ComponentFixture<ThemeToggleComponent>;
  let mockThemeService: {
    currentTheme: ReturnType<typeof signal<'light' | 'dark'>>;
    toggleTheme: jasmine.Spy;
  };

  beforeEach(async () => {
    mockThemeService = {
      currentTheme: signal<'light' | 'dark'>('dark'),
      toggleTheme: jasmine.createSpy('toggleTheme')
    };

    await TestBed.configureTestingModule({
      imports: [ThemeToggleComponent],
      providers: [{ provide: ThemeService, useValue: mockThemeService }]
    }).compileComponents();

    fixture = TestBed.createComponent(ThemeToggleComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should delegate toggleTheme() to ThemeService', () => {
    component.toggleTheme();
    expect(mockThemeService.toggleTheme).toHaveBeenCalledTimes(1);
  });
});
