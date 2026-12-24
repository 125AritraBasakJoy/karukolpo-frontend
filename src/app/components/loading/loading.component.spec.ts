import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { LoadingComponent } from './loading.component';
import { LoadingService } from '../../core/services/loading/loading.service';

describe('LoadingComponent', () => {
  let component: LoadingComponent;
  let fixture: ComponentFixture<LoadingComponent>;
  let mockLoadingSignal = signal<boolean>(false);

  beforeEach(async () => {
    mockLoadingSignal = signal<boolean>(false);
    await TestBed.configureTestingModule({
      imports: [LoadingComponent],
      providers: [
        {
          provide: LoadingService,
          useValue: { loading: mockLoadingSignal }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(LoadingComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should not render loading container when loading is false', () => {
    mockLoadingSignal.set(false);
    fixture.detectChanges();
    const container = fixture.nativeElement.querySelector('.loading-container');
    expect(container).toBeNull();
  });

  it('should render loading container and progress bar when loading is true', () => {
    mockLoadingSignal.set(true);
    fixture.detectChanges();
    const container = fixture.nativeElement.querySelector('.loading-container');
    const progressBar = fixture.nativeElement.querySelector('p-progressbar');
    expect(container).toBeTruthy();
    expect(progressBar).toBeTruthy();
  });
});
