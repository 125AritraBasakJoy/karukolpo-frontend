import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MessageService } from 'primeng/api';
import { LandingPageManagerComponent } from './landing-page-manager.component';

describe('LandingPageManagerComponent', () => {
  let component: LandingPageManagerComponent;
  let fixture: ComponentFixture<LandingPageManagerComponent>;
  let messageServiceSpy: jasmine.SpyObj<MessageService>;

  beforeEach(async () => {
    localStorage.removeItem('landingConfig');
    messageServiceSpy = jasmine.createSpyObj('MessageService', ['add']);

    await TestBed.configureTestingModule({
      imports: [LandingPageManagerComponent],
      providers: [
        provideNoopAnimations(),
        { provide: MessageService, useValue: messageServiceSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(LandingPageManagerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    localStorage.removeItem('landingConfig');
  });

  it('should load default config when localStorage is empty, and stored config when present', () => {
    expect(component.tagline).toBe('Authentic Bangladeshi Handcrafts');
    expect(component.imageUrl).toBe('assets/hero-banner.webp');

    localStorage.setItem('landingConfig', JSON.stringify({ tagline: 'Custom', image: 'img.jpg' }));
    component.loadConfig();
    expect(component.tagline).toBe('Custom');
    expect(component.imageUrl).toBe('img.jpg');

    localStorage.setItem('landingConfig', JSON.stringify({}));
    component.loadConfig();
    expect(component.tagline).toBe('');
    expect(component.imageUrl).toBe('');
  });

  it('should handle file selection success and error', async () => {
    const file = new File(['abc'], 'banner.png', { type: 'image/png' });
    spyOn(component, 'compressImage').and.returnValue(Promise.resolve('data:image/jpeg;base64,xyz'));

    component.onFileSelected({ target: { files: [file] } });
    await Promise.resolve();
    expect(component.imageUrl).toBe('data:image/jpeg;base64,xyz');
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Image Processed' }));

    (component.compressImage as jasmine.Spy).and.returnValue(Promise.reject(new Error('bad img')));
    component.onFileSelected({ target: { files: [file] } });
    await Promise.resolve();
    await Promise.resolve();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to process image.' }));

    component.onFileSelected({ target: { files: [] } });
  });

  it('should compressImage using FileReader, Image, and Canvas (resize, no resize, null ctx, and errors)', async () => {
    const mockCtx = { drawImage: jasmine.createSpy('drawImage') };
    const mockCanvas = {
      width: 0,
      height: 0,
      getContext: jasmine.createSpy('getContext').and.returnValue(mockCtx),
      toDataURL: () => 'data:image/jpeg;base64,compressed'
    } as any;
    spyOn(document, 'createElement').and.returnValue(mockCanvas);

    const mockReader: any = { readAsDataURL: jasmine.createSpy('readAsDataURL'), onload: null, onerror: null };
    spyOn(window as any, 'FileReader').and.returnValue(mockReader);

    const mockImg: any = { width: 1600, height: 800, onload: null, onerror: null, src: '' };
    spyOn(window as any, 'Image').and.returnValue(mockImg);

    // Resize branch
    const p1 = component.compressImage(new File(['a'], 'a.png'), 800, 0.7);
    mockReader.onload({ target: { result: 'data:image/png;base64,raw' } });
    mockImg.onload();
    expect(await p1).toBe('data:image/jpeg;base64,compressed');
    expect(mockCanvas.width).toBe(800);
    expect(mockCanvas.height).toBe(400);

    // No resize + null ctx branch
    mockImg.width = 400;
    mockImg.height = 200;
    mockCanvas.getContext.and.returnValue(null);
    const p2 = component.compressImage(new File(['a'], 'a.png'), 800, 0.7);
    mockReader.onload({ target: { result: 'data:image/png;base64,raw' } });
    mockImg.onload();
    expect(await p2).toBe('data:image/jpeg;base64,compressed');

    // Image error branch
    const p3 = component.compressImage(new File(['a'], 'a.png'), 800, 0.7);
    mockReader.onload({ target: { result: 'data:image/png;base64,raw' } });
    mockImg.onerror(new Error('img err'));
    await expectAsync(p3).toBeRejected();

    // Reader error branch
    const p4 = component.compressImage(new File(['a'], 'a.png'), 800, 0.7);
    mockReader.onerror(new Error('read err'));
    await expectAsync(p4).toBeRejected();
  });

  it('should saveConfig and handle localStorage error', () => {
    component.tagline = 'New Tagline';
    component.imageUrl = 'new.jpg';
    const dispatchSpy = spyOn(window, 'dispatchEvent');

    component.saveConfig();
    expect(JSON.parse(localStorage.getItem('landingConfig')!).tagline).toBe('New Tagline');
    expect(dispatchSpy).toHaveBeenCalled();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ severity: 'success' }));

    spyOn(Storage.prototype, 'setItem').and.throwError('Quota exceeded');
    component.saveConfig();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to save configuration' }));
  });
});
