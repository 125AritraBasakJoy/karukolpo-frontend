import {
  MAX_IMAGE_DIMENSION,
  JPEG_UPLOAD_QUALITY,
  MAX_UPLOAD_BYTES,
  validateImageFile,
  downscaleImage
} from './image-resize';

describe('image-resize utils', () => {
  const makeFile = (name: string, type: string, sizeBytes: number): File => {
    const content = new Uint8Array(sizeBytes);
    return new File([content], name, { type, lastModified: 123456789 });
  };

  it('exports expected constants', () => {
    expect(MAX_IMAGE_DIMENSION).toBe(1200);
    expect(JPEG_UPLOAD_QUALITY).toBe(0.85);
    expect(MAX_UPLOAD_BYTES).toBe(15 * 1024 * 1024);
  });

  describe('validateImageFile', () => {
    it('throws when file has empty type', () => {
      const file = makeFile('photo.bin', '', 100);
      expect(() => validateImageFile(file)).toThrowError('"photo.bin" is not an image file (received unknown type).');
    });

    it('throws when file is not an image type', () => {
      const file = makeFile('doc.pdf', 'application/pdf', 100);
      expect(() => validateImageFile(file)).toThrowError('"doc.pdf" is not an image file (received application/pdf).');
    });

    it('throws when file exceeds maxBytes', () => {
      const file = makeFile('huge.jpg', 'image/jpeg', 3 * 1024 * 1024);
      expect(() => validateImageFile(file, 2 * 1024 * 1024)).toThrowError(
        '"huge.jpg" is 3.0 MB. The maximum allowed image size is 2 MB.'
      );
    });

    it('passes for valid image within default maxBytes', () => {
      const file = makeFile('ok.png', 'image/png', 1024);
      expect(() => validateImageFile(file)).not.toThrow();
    });
  });

  describe('downscaleImage', () => {
    const LARGE_SIZE = 250 * 1024; // > 200KB SKIP_THRESHOLD_BYTES

    it('returns non-processable or small files untouched', async () => {
      const gif = makeFile('anim.gif', 'image/gif', LARGE_SIZE);
      expect(await downscaleImage(gif)).toBe(gif);

      const smallJpg = makeFile('small.jpg', 'image/jpeg', 100 * 1024);
      expect(await downscaleImage(smallJpg)).toBe(smallJpg);
    });

    it('returns alpha-safe PNG/WebP untouched if already within maxDim', async () => {
      const png = makeFile('logo.png', 'image/png', LARGE_SIZE);
      const mockBitmap = { width: 800, height: 600, close: jasmine.createSpy('close') };
      spyOn(window, 'createImageBitmap').and.resolveTo(mockBitmap as any);

      const result = await downscaleImage(png, 1200);
      expect(result).toBe(png);
    });

    it('downscales oversized JPEG using OffscreenCanvas and closes ImageBitmap', async () => {
      const jpg = makeFile('photo.jpeg', 'image/jpeg', LARGE_SIZE);
      const mockBitmap = { width: 2400, height: 1200, close: jasmine.createSpy('close') };
      spyOn(window, 'createImageBitmap').and.resolveTo(mockBitmap as any);

      const smallBlob = new Blob([new Uint8Array(50 * 1024)], { type: 'image/jpeg' });
      const drawImageSpy = jasmine.createSpy('drawImage');
      const convertToBlobSpy = jasmine.createSpy('convertToBlob').and.resolveTo(smallBlob);

      const origOffscreen = (window as any).OffscreenCanvas;
      (window as any).OffscreenCanvas = function (w: number, h: number) {
        expect(w).toBe(1200);
        expect(h).toBe(600);
        return {
          getContext: () => ({ drawImage: drawImageSpy }),
          convertToBlob: convertToBlobSpy
        };
      };

      try {
        const result = await downscaleImage(jpg, 1200, 0.85);
        expect(result).not.toBe(jpg);
        expect(result.name).toBe('photo.jpg');
        expect(result.type).toBe('image/jpeg');
        expect(result.size).toBe(smallBlob.size);
        expect(drawImageSpy).toHaveBeenCalled();
        expect(convertToBlobSpy).toHaveBeenCalledWith({ type: 'image/jpeg', quality: 0.85 });
        expect(mockBitmap.close).toHaveBeenCalled();
      } finally {
        (window as any).OffscreenCanvas = origOffscreen;
      }
    });

    it('downscales portrait JPEG when height exceeds maxDim while width does not', async () => {
      const jpg = makeFile('portrait.jpg', 'image/jpeg', LARGE_SIZE);
      const mockBitmap = { width: 800, height: 2400, close: jasmine.createSpy('close') };
      spyOn(window, 'createImageBitmap').and.resolveTo(mockBitmap as any);

      const smallBlob = new Blob([new Uint8Array(40 * 1024)], { type: 'image/jpeg' });
      const origOffscreen = (window as any).OffscreenCanvas;
      (window as any).OffscreenCanvas = function (w: number, h: number) {
        expect(w).toBe(400);
        expect(h).toBe(1200);
        return {
          getContext: () => ({ drawImage: jasmine.createSpy('drawImage') }),
          convertToBlob: () => Promise.resolve(smallBlob)
        };
      };

      try {
        const result = await downscaleImage(jpg, 1200, 0.85);
        expect(result).not.toBe(jpg);
        expect(result.size).toBe(smallBlob.size);
        expect(mockBitmap.close).toHaveBeenCalled();
      } finally {
        (window as any).OffscreenCanvas = origOffscreen;
      }
    });

    it('recompresses JPEG that already fits maxDim and keeps original if blob is not smaller', async () => {
      const jpg = makeFile('fit.jpg', 'image/jpeg', LARGE_SIZE);
      const mockBitmap = { width: 800, height: 600, close: jasmine.createSpy('close') };
      spyOn(window, 'createImageBitmap').and.resolveTo(mockBitmap as any);

      const largerBlob = new Blob([new Uint8Array(LARGE_SIZE + 100)], { type: 'image/jpeg' });
      const origOffscreen = (window as any).OffscreenCanvas;
      (window as any).OffscreenCanvas = function () {
        return {
          getContext: () => ({ drawImage: jasmine.createSpy('drawImage') }),
          convertToBlob: () => Promise.resolve(largerBlob)
        };
      };

      try {
        const result = await downscaleImage(jpg);
        expect(result).toBe(jpg);
        expect(mockBitmap.close).toHaveBeenCalled();
      } finally {
        (window as any).OffscreenCanvas = origOffscreen;
      }
    });

    it('re-encodes oversized PNG with undefined quality and fallback image name', async () => {
      const png = makeFile('.png', 'image/png', LARGE_SIZE);
      const mockBitmap = { width: 2000, height: 1000, close: jasmine.createSpy('close') };
      spyOn(window, 'createImageBitmap').and.resolveTo(mockBitmap as any);

      const smallBlob = new Blob([new Uint8Array(10 * 1024)], { type: 'image/png' });
      const convertToBlobSpy = jasmine.createSpy('convertToBlob').and.resolveTo(smallBlob);

      const origOffscreen = (window as any).OffscreenCanvas;
      (window as any).OffscreenCanvas = function () {
        return {
          getContext: () => ({ drawImage: jasmine.createSpy('drawImage') }),
          convertToBlob: convertToBlobSpy
        };
      };

      try {
        const result = await downscaleImage(png, 1000);
        expect(convertToBlobSpy).toHaveBeenCalledWith({ type: 'image/png', quality: undefined });
        expect(result.name).toBe('image.png');
        expect(result.type).toBe('image/png');
      } finally {
        (window as any).OffscreenCanvas = origOffscreen;
      }
    });

    it('falls back to HTMLImageElement when createImageBitmap throws and to HTMLCanvasElement when OffscreenCanvas has no 2d context', async () => {
      const jpg = makeFile('fallback.jpg', 'image/jpeg', LARGE_SIZE);
      spyOn(window, 'createImageBitmap').and.rejectWith(new Error('unsupported'));
      const createUrlSpy = spyOn(URL, 'createObjectURL').and.returnValue('blob:mock-url');
      const revokeUrlSpy = spyOn(URL, 'revokeObjectURL');

      const origImage = window.Image;
      (window as any).Image = class {
        decoding = '';
        naturalWidth = 2000;
        naturalHeight = 1000;
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        set src(_val: string) {
          queueMicrotask(() => this.onload && this.onload());
        }
      };

      const origOffscreen = (window as any).OffscreenCanvas;
      (window as any).OffscreenCanvas = function () {
        return { getContext: () => null };
      };

      const smallBlob = new Blob([new Uint8Array(10 * 1024)], { type: 'image/jpeg' });
      const mockCanvas = {
        width: 0,
        height: 0,
        getContext: () => ({ drawImage: jasmine.createSpy('drawImage') }),
        toBlob: (cb: (b: Blob | null) => void) => cb(smallBlob)
      };
      spyOn(document, 'createElement').and.returnValue(mockCanvas as any);

      try {
        const result = await downscaleImage(jpg, 1000, 0.85);
        expect(createUrlSpy).toHaveBeenCalledWith(jpg);
        expect(revokeUrlSpy).toHaveBeenCalledWith('blob:mock-url');
        expect(result.size).toBe(smallBlob.size);
        expect(result.name).toBe('fallback.jpg');
      } finally {
        window.Image = origImage;
        (window as any).OffscreenCanvas = origOffscreen;
      }
    });

    it('returns original file when both createImageBitmap and img decode fail', async () => {
      const jpg = makeFile('corrupt.jpg', 'image/jpeg', LARGE_SIZE);
      const origCreateImageBitmap = (window as any).createImageBitmap;
      (window as any).createImageBitmap = undefined;
      spyOn(URL, 'createObjectURL').and.returnValue('blob:bad-url');
      const revokeUrlSpy = spyOn(URL, 'revokeObjectURL');

      const origImage = window.Image;
      (window as any).Image = class {
        decoding = '';
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        set src(_val: string) {
          queueMicrotask(() => this.onerror && this.onerror());
        }
      };

      try {
        const result = await downscaleImage(jpg);
        expect(revokeUrlSpy).toHaveBeenCalledWith('blob:bad-url');
        expect(result).toBe(jpg);
      } finally {
        (window as any).createImageBitmap = origCreateImageBitmap;
        window.Image = origImage;
      }
    });

    it('rejects when HTMLCanvasElement 2D context is unavailable', async () => {
      const jpg = makeFile('noctx.jpg', 'image/jpeg', LARGE_SIZE);
      const mockBitmap = { width: 2000, height: 1000, close: jasmine.createSpy('close') };
      spyOn(window, 'createImageBitmap').and.resolveTo(mockBitmap as any);

      const origOffscreen = (window as any).OffscreenCanvas;
      (window as any).OffscreenCanvas = undefined;

      spyOn(document, 'createElement').and.returnValue({
        width: 0,
        height: 0,
        getContext: () => null
      } as any);

      try {
        await expectAsync(downscaleImage(jpg)).toBeRejectedWithError('Canvas 2D context unavailable');
        expect(mockBitmap.close).toHaveBeenCalled();
      } finally {
        (window as any).OffscreenCanvas = origOffscreen;
      }
    });

    it('rejects when HTMLCanvasElement.toBlob returns null', async () => {
      const jpg = makeFile('nullblob.jpg', 'image/jpeg', LARGE_SIZE);
      const mockBitmap = { width: 2000, height: 1000, close: jasmine.createSpy('close') };
      spyOn(window, 'createImageBitmap').and.resolveTo(mockBitmap as any);

      const origOffscreen = (window as any).OffscreenCanvas;
      (window as any).OffscreenCanvas = undefined;

      spyOn(document, 'createElement').and.returnValue({
        width: 0,
        height: 0,
        getContext: () => ({ drawImage: jasmine.createSpy('drawImage') }),
        toBlob: (cb: (b: Blob | null) => void) => cb(null)
      } as any);

      try {
        await expectAsync(downscaleImage(jpg)).toBeRejectedWithError('Canvas encoding failed');
        expect(mockBitmap.close).toHaveBeenCalled();
      } finally {
        (window as any).OffscreenCanvas = origOffscreen;
      }
    });
  });
});
