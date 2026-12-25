import { TestBed } from '@angular/core/testing';
import { BluetoothPrinterService } from './bluetooth-printer.service';

describe('BluetoothPrinterService', () => {
  let service: BluetoothPrinterService;

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [BluetoothPrinterService]
    });
    service = TestBed.inject(BluetoothPrinterService);
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('returns error if a print job is already in progress', async () => {
    service.printing.set(true);
    const res = await service.print(new Uint8Array([1, 2]));
    expect(res).toEqual({ success: false, message: 'A print job is already in progress.' });
    service.printing.set(false);
  });

  it('returns unsupported message when no printing APIs are available', async () => {
    const res = await withMockedNavigator({}, () => service.print(new Uint8Array([1])));
    expect(res.success).toBeFalse();
    expect(res.message).toContain('does not support Bluetooth printing');
    expect(service.printing()).toBeFalse();
  });

  it('forgets BLE device safely with and without forget()', async () => {
    await service.forgetDevice();

    const forgetSpy = jasmine.createSpy('forget').and.returnValue(Promise.reject(new Error('fail')));
    (service as any).bleDevice = { forget: forgetSpy };
    await service.forgetDevice();
    expect(forgetSpy).toHaveBeenCalled();
    expect(service.printerConnected()).toBeFalse();
  });

  describe('BLE printing', () => {
    function makeMockDevice(opts: {
      name?: string;
      gatt?: any;
      forget?: jasmine.Spy;
    } = {}) {
      const listeners: Record<string, (() => void)[]> = {};
      return {
        name: opts.name,
        gatt: opts.gatt,
        forget: opts.forget,
        addEventListener: (evt: string, cb: () => void) => {
          listeners[evt] = listeners[evt] || [];
          listeners[evt].push(cb);
        },
        dispatchDisconnect: () => (listeners['gattserverdisconnected'] || []).forEach(cb => cb())
      };
    }

    it('prints via remembered BLE device, chunks >100 bytes, reuses live connection, and handles disconnect', async () => {
      const writeWithoutResp = jasmine.createSpy('writeValueWithoutResponse').and.resolveTo();
      const char = {
        uuid: 'char-1',
        properties: { writeWithoutResponse: true },
        writeValueWithoutResponse: writeWithoutResp
      };
      const primaryService = {
        uuid: '000018f0-0000-1000-8000-00805f9b34fb',
        getCharacteristics: jasmine.createSpy('getCharacteristics').and.resolveTo([char])
      };
      const server = {
        getPrimaryService: jasmine.createSpy('getPrimaryService').and.resolveTo(primaryService),
        disconnect: jasmine.createSpy('disconnect')
      };
      const device = makeMockDevice({
        name: 'POS-80',
        gatt: { connect: jasmine.createSpy('connect').and.resolveTo(server) }
      });

      const ble = {
        getDevices: jasmine.createSpy('getDevices').and.resolveTo([device])
      };

      const bigData = new Uint8Array(150);
      const res1 = await withMockedNavigator({ bluetooth: ble }, () => service.print(bigData));
      expect(res1).toEqual({ success: true });
      expect(writeWithoutResp).toHaveBeenCalledTimes(2);
      expect(service.printerConnected()).toBeTrue();
      expect(service.printerName()).toBe('POS-80');

      // Fast path: live connection reused
      const res2 = await withMockedNavigator({ bluetooth: ble }, () => service.print(new Uint8Array([1, 2])));
      expect(res2).toEqual({ success: true });
      expect(ble.getDevices).toHaveBeenCalledTimes(1);

      // Disconnect event for a different device does not reset current device
      const otherDevice = makeMockDevice({ name: 'Other', gatt: { connect: jasmine.createSpy().and.resolveTo(server) } });
      (service as any).attachDisconnectListener(otherDevice);
      otherDevice.dispatchDisconnect();
      expect(service.printerConnected()).toBeTrue();

      // Calling attachDisconnectListener again on same device is a no-op
      (service as any).attachDisconnectListener(device);

      // Disconnect event resets connection
      device.dispatchDisconnect();
      expect(service.printerConnected()).toBeFalse();
    });

    it('recovers from fast-path write failure and falls back to getDevices', async () => {
      const writeValue = jasmine.createSpy('writeValue').and.resolveTo();
      const badChar = {
        writeValueWithoutResponse: jasmine.createSpy('w').and.rejectWith(new Error('dropped'))
      };
      (service as any).writeCharacteristic = badChar;
      (service as any).bleDevice = {};

      const goodChar = { uuid: 'c2', properties: { write: true }, writeValue };
      const svc = { uuid: 's2', getCharacteristics: jasmine.createSpy().and.resolveTo([goodChar]) };
      const server = {
        getPrimaryService: jasmine.createSpy().and.rejectWith(new Error('no')),
        getPrimaryServices: jasmine.createSpy().and.resolveTo([svc])
      };
      const dev = makeMockDevice({ gatt: { connect: jasmine.createSpy().and.resolveTo(server) } });
      const ble = { getDevices: jasmine.createSpy().and.resolveTo([dev]) };

      const res = await withMockedNavigator({ bluetooth: ble }, () => service.print(new Uint8Array([5])));
      expect(res).toEqual({ success: true });
      expect(writeValue).toHaveBeenCalled();
      expect(service.printerName()).toBe('Thermal Printer');
    });

    it('handles remembered non-printer device and unreachable remembered devices', async () => {
      const forgetSpy = jasmine.createSpy('forget').and.throwError('forget err');
      const server = {
        getPrimaryService: jasmine.createSpy().and.rejectWith(new Error('none')),
        getPrimaryServices: jasmine.createSpy().and.rejectWith(new Error('none')),
        disconnect: jasmine.createSpy().and.throwError('disc err')
      };
      const reachableNonPrinter = makeMockDevice({
        gatt: { connect: jasmine.createSpy().and.resolveTo(server) },
        forget: forgetSpy
      });
      const unreachable = makeMockDevice({ gatt: null });

      const ble = {
        getDevices: jasmine.createSpy().and.resolveTo([reachableNonPrinter, unreachable])
      };

      const res = await withMockedNavigator({ bluetooth: ble }, () => service.print(new Uint8Array([1])));
      expect(res.success).toBeFalse();
      expect(res.message).toContain('Could not reach the paired printer');
      expect(forgetSpy).toHaveBeenCalled();
    });

    it('handles write error on remembered device', async () => {
      const char = {
        uuid: 'c1',
        properties: { write: true },
        writeValue: jasmine.createSpy().and.rejectWith(new Error('write fail'))
      };
      const svc = { uuid: 's1', getCharacteristics: jasmine.createSpy().and.resolveTo([char]) };
      const server = { getPrimaryService: jasmine.createSpy().and.resolveTo(svc) };
      const dev = makeMockDevice({ gatt: { connect: jasmine.createSpy().and.resolveTo(server) } });
      const ble = { getDevices: jasmine.createSpy().and.resolveTo([dev]) };

      const res = await withMockedNavigator({ bluetooth: ble }, () => service.print(new Uint8Array([1])));
      expect(res).toEqual({
        success: false,
        message: 'Lost connection to the printer while printing. Please try again.'
      });
    });

    it('handles first-time requestDevice cancellation, pairing error, non-printer, unreachable, and write error', async () => {
      // Cancelled
      let ble: any = {
        getDevices: jasmine.createSpy().and.rejectWith(new Error('fail')),
        requestDevice: jasmine.createSpy().and.rejectWith({ name: 'NotFoundError' })
      };
      let res = await withMockedNavigator({ bluetooth: ble }, () => service.print(new Uint8Array([1])));
      expect(res).toEqual({ success: false, message: 'Bluetooth device selection was cancelled.' });

      // Other pairing error
      ble = {
        requestDevice: jasmine.createSpy().and.rejectWith(new Error('Radio off'))
      };
      res = await withMockedNavigator({ bluetooth: ble }, () => service.print(new Uint8Array([1])));
      expect(res).toEqual({ success: false, message: 'Radio off' });

      // Pairing error without message
      ble = { requestDevice: jasmine.createSpy().and.rejectWith({}) };
      res = await withMockedNavigator({ bluetooth: ble }, () => service.print(new Uint8Array([1])));
      expect(res).toEqual({ success: false, message: 'Bluetooth pairing failed.' });

      // Selected device is reachable but not a printer
      const nonPrinter = makeMockDevice({
        gatt: {
          connect: jasmine.createSpy().and.resolveTo({
            getPrimaryService: jasmine.createSpy().and.rejectWith(new Error('no')),
            getPrimaryServices: jasmine.createSpy().and.resolveTo([{ getCharacteristics: jasmine.createSpy().and.resolveTo([]) }]),
            disconnect: jasmine.createSpy()
          })
        }
      });
      ble = {
        getDevices: jasmine.createSpy().and.resolveTo([]),
        requestDevice: jasmine.createSpy().and.resolveTo(nonPrinter)
      };
      res = await withMockedNavigator({ bluetooth: ble }, () => service.print(new Uint8Array([1])));
      expect(res.success).toBeFalse();
      expect(res.message).toContain('cannot receive print data');

      // Selected device is unreachable
      const unreachable = makeMockDevice({
        gatt: { connect: jasmine.createSpy().and.rejectWith(new Error('timeout')) }
      });
      ble = {
        getDevices: jasmine.createSpy().and.resolveTo([]),
        requestDevice: jasmine.createSpy().and.resolveTo(unreachable)
      };
      res = await withMockedNavigator({ bluetooth: ble }, () => service.print(new Uint8Array([1])));
      expect(res.success).toBeFalse();
      expect(res.message).toContain('Could not connect to the selected printer');

      // Selected device connects but write fails
      const failChar = {
        uuid: 'c1',
        properties: { write: true },
        writeValue: jasmine.createSpy().and.rejectWith(new Error('lost'))
      };
      const goodDev = makeMockDevice({
        gatt: {
          connect: jasmine.createSpy().and.resolveTo({
            getPrimaryService: jasmine.createSpy().and.resolveTo({
              uuid: 's1',
              getCharacteristics: jasmine.createSpy().and.resolveTo([failChar])
            })
          })
        }
      });
      ble = {
        getDevices: jasmine.createSpy().and.resolveTo([]),
        requestDevice: jasmine.createSpy().and.resolveTo(goodDev)
      };
      res = await withMockedNavigator({ bluetooth: ble }, () => service.print(new Uint8Array([1])));
      expect(res).toEqual({
        success: false,
        message: 'Lost connection to the printer while printing. Please try again.'
      });

      // Selected device connects and writes successfully
      const okChar = {
        uuid: 'c1',
        properties: { write: true },
        writeValue: jasmine.createSpy().and.resolveTo()
      };
      const okDev = makeMockDevice({
        name: 'MyPrinter',
        gatt: {
          connect: jasmine.createSpy().and.resolveTo({
            getPrimaryService: jasmine.createSpy().and.resolveTo({
              uuid: 's1',
              getCharacteristics: jasmine.createSpy().and.resolveTo([okChar])
            })
          })
        }
      });
      ble = {
        getDevices: jasmine.createSpy().and.resolveTo([]),
        requestDevice: jasmine.createSpy().and.resolveTo(okDev)
      };
      res = await withMockedNavigator({ bluetooth: ble }, () => service.print(new Uint8Array([1])));
      expect(res).toEqual({ success: true });
    });

    it('uses stored endpoints when valid and falls through when invalid or throws', async () => {
      localStorage.setItem('karukolpo.thermalPrinterEndpoints', '{bad-json');
      expect((service as any).readStoredEndpoints()).toBeNull();

      localStorage.setItem(
        'karukolpo.thermalPrinterEndpoints',
        JSON.stringify({ serviceUuid: 'stored-svc', characteristicUuid: 'stored-char' })
      );
      const storedChar = { properties: { write: true } };
      const server = {
        getPrimaryService: jasmine.createSpy().and.resolveTo({
          getCharacteristic: jasmine.createSpy().and.resolveTo(storedChar)
        })
      };
      const found = await (service as any).findWriteCharacteristic(server);
      expect(found).toBe(storedChar);

      // firstWritableCharacteristic catches getCharacteristics error
      expect(
        await (service as any).firstWritableCharacteristic({
          getCharacteristics: jasmine.createSpy().and.rejectWith(new Error('err'))
        })
      ).toBeNull();

      // Stored endpoint is non-writable -> falls through to known service discovery,
      // where a known service has no writable char, then getPrimaryServices finds one
      const nonWritableChar = { properties: { write: false, writeWithoutResponse: false } };
      const writableChar = { uuid: 'w1', properties: { write: true } };
      const serverFallthrough = {
        getPrimaryService: jasmine.createSpy().and.callFake(async (uuid: string) => {
          if (uuid === 'stored-svc') {
            return { getCharacteristic: async () => nonWritableChar };
          }
          if (uuid === '000018f0-0000-1000-8000-00805f9b34fb') {
            return { getCharacteristics: async () => [nonWritableChar] };
          }
          throw new Error('not found');
        }),
        getPrimaryServices: jasmine.createSpy().and.resolveTo([
          { uuid: 's-empty', getCharacteristics: async () => [nonWritableChar] },
          { uuid: 's-good', getCharacteristics: async () => [writableChar] }
        ])
      };
      expect(await (service as any).findWriteCharacteristic(serverFallthrough)).toBe(writableChar);

      // readStoredEndpoints returns null when JSON lacks serviceUuid/characteristicUuid
      localStorage.setItem('karukolpo.thermalPrinterEndpoints', JSON.stringify({ serviceUuid: 'only' }));
      expect((service as any).readStoredEndpoints()).toBeNull();
    });

    it('throws when writeChunks is called without connection and handles withTimeout timeout', async () => {
      await expectAsync((service as any).writeChunks(new Uint8Array([1]))).toBeRejectedWithError('No printer connection.');
      await expectAsync(
        (service as any).withTimeout(new Promise(() => {}), 5)
      ).toBeRejectedWithError('Timed out');
    });
  });

  describe('Serial printing', () => {
    it('prints via remembered serial port and reuses serialPort', async () => {
      const writer = {
        write: jasmine.createSpy('write').and.resolveTo(),
        releaseLock: jasmine.createSpy('releaseLock')
      };
      const port = {
        writable: null as any,
        open: jasmine.createSpy('open').and.callFake(async () => {
          port.writable = { getWriter: () => writer };
        }),
        close: jasmine.createSpy('close').and.resolveTo()
      };
      const serial = { getPorts: jasmine.createSpy('getPorts').and.resolveTo([port]) };

      const res1 = await withMockedNavigator({ serial }, () => service.print(new Uint8Array([1, 2])));
      expect(res1).toEqual({ success: true });
      expect(port.open).toHaveBeenCalledWith({ baudRate: 9600 });
      expect(writer.write).toHaveBeenCalled();
      expect(writer.releaseLock).toHaveBeenCalled();

      // Second call reuses this.serialPort and skips open() since writable is already set
      const res2 = await withMockedNavigator({ serial }, () => service.print(new Uint8Array([3])));
      expect(res2).toEqual({ success: true });
      expect(port.open).toHaveBeenCalledTimes(1);

      // Fresh service: getPorts returns [] so requestPort() is used and resolves
      TestBed.resetTestingModule();
      TestBed.configureTestingModule({ providers: [BluetoothPrinterService] });
      const freshSvc = TestBed.inject(BluetoothPrinterService);
      const reqPort = {
        writable: { getWriter: () => writer },
        close: jasmine.createSpy('close').and.resolveTo()
      };
      const serialReq = {
        getPorts: jasmine.createSpy('getPorts').and.resolveTo([]),
        requestPort: jasmine.createSpy('requestPort').and.resolveTo(reqPort)
      };
      const res3 = await withMockedNavigator({ serial: serialReq }, () => freshSvc.print(new Uint8Array([4])));
      expect(res3).toEqual({ success: true });
      expect(serialReq.requestPort).toHaveBeenCalled();
    });

    it('handles serial requestPort cancellation and fallback errors', async () => {
      // Cancelled in requestPort
      let serial: any = {
        getPorts: jasmine.createSpy().and.rejectWith(new Error('no')),
        requestPort: jasmine.createSpy().and.rejectWith({ name: 'AbortError' })
      };
      let res = await withMockedNavigator({ serial }, () => service.print(new Uint8Array([1])));
      expect(res).toEqual({ success: false, message: 'Printer selection was cancelled.' });

      // Other error in requestPort falls through to USB/unsupported
      serial = {
        requestPort: jasmine.createSpy().and.rejectWith(new Error('busy'))
      };
      res = await withMockedNavigator({ serial }, () => service.print(new Uint8Array([1])));
      expect(res.success).toBeFalse();
      expect(res.message).toContain('does not support Bluetooth printing');

      // Write throws AbortError
      (service as any).serialPort = {
        writable: { getWriter: () => ({ write: jasmine.createSpy().and.rejectWith({ name: 'NotFoundError' }) }) }
      };
      res = await withMockedNavigator({ serial }, () => service.print(new Uint8Array([1])));
      expect(res).toEqual({ success: false, message: 'Printer selection was cancelled.' });

      // Write throws generic error -> closes writable port and falls through
      (service as any).serialPort = {
        writable: { getWriter: () => ({ write: jasmine.createSpy().and.rejectWith(new Error('io')) }) },
        close: jasmine.createSpy().and.rejectWith(new Error('close err'))
      };
      res = await withMockedNavigator({ serial }, () => service.print(new Uint8Array([1])));
      expect(res.success).toBeFalse();
    });
  });

  describe('USB printing', () => {
    it('prints via granted USB device with configuration=null and alternate endpoint', async () => {
      const device = {
        configuration: null as any,
        open: jasmine.createSpy('open').and.resolveTo(),
        selectConfiguration: jasmine.createSpy('selectConfiguration').and.callFake(async () => {
          device.configuration = {
            interfaces: [
              {
                interfaceNumber: 0,
                alternates: [{ endpoints: [{ direction: 'in', endpointNumber: 1 }] }]
              },
              {
                interfaceNumber: 1,
                alternate: { endpoints: [{ direction: 'out', endpointNumber: 2 }] }
              }
            ]
          };
        }),
        claimInterface: jasmine.createSpy('claimInterface').and.resolveTo(),
        transferOut: jasmine.createSpy('transferOut').and.resolveTo(),
        close: jasmine.createSpy('close').and.resolveTo()
      };
      const usb = { getDevices: jasmine.createSpy('getDevices').and.resolveTo([device]) };

      const res = await withMockedNavigator({ usb }, () => service.print(new Uint8Array([9])));
      expect(res).toEqual({ success: true });
      expect(device.selectConfiguration).toHaveBeenCalledWith(1);
      expect(device.claimInterface).toHaveBeenCalledWith(1);
      expect(device.transferOut).toHaveBeenCalledWith(2, jasmine.any(Uint8Array));
      expect(device.close).toHaveBeenCalled();
    });

    it('handles USB requestDevice, missing endpoint, cancellation, and transfer errors', async () => {
      // requestDevice cancelled
      let usb: any = {
        getDevices: jasmine.createSpy().and.rejectWith(new Error('no')),
        requestDevice: jasmine.createSpy().and.rejectWith({ name: 'NotFoundError' })
      };
      let res = await withMockedNavigator({ usb }, () => service.print(new Uint8Array([1])));
      expect(res).toEqual({ success: false, message: 'Device selection was cancelled.' });

      // requestDevice generic error (with and without message)
      usb = { requestDevice: jasmine.createSpy().and.rejectWith(new Error('Denied')) };
      res = await withMockedNavigator({ usb }, () => service.print(new Uint8Array([1])));
      expect(res).toEqual({ success: false, message: 'Denied' });

      usb = { requestDevice: jasmine.createSpy().and.rejectWith({}) };
      res = await withMockedNavigator({ usb }, () => service.print(new Uint8Array([1])));
      expect(res).toEqual({ success: false, message: 'Failed to print.' });

      // No suitable endpoint (including interface with no alternate.endpoints)
      const noEpDevice = {
        configuration: {
          interfaces: [
            { interfaceNumber: 0, alternates: [{}] }
          ]
        },
        open: jasmine.createSpy().and.resolveTo(),
        close: jasmine.createSpy().and.resolveTo()
      };
      usb = { getDevices: jasmine.createSpy().and.resolveTo([noEpDevice]) };
      res = await withMockedNavigator({ usb }, () => service.print(new Uint8Array([1])));
      expect(res).toEqual({ success: false, message: 'No suitable print endpoint found on selected device.' });

      // open() throws AbortError
      usb = {
        getDevices: jasmine.createSpy().and.resolveTo([{ open: jasmine.createSpy().and.rejectWith({ name: 'AbortError' }) }])
      };
      res = await withMockedNavigator({ usb }, () => service.print(new Uint8Array([1])));
      expect(res).toEqual({ success: false, message: 'Device selection was cancelled.' });

      // open() throws generic error
      usb = {
        getDevices: jasmine.createSpy().and.resolveTo([{ open: jasmine.createSpy().and.rejectWith(new Error('USB err')) }])
      };
      res = await withMockedNavigator({ usb }, () => service.print(new Uint8Array([1])));
      expect(res).toEqual({ success: false, message: 'USB err' });

      // open() throws error without message -> fallback 'Failed to print.'
      usb = {
        getDevices: jasmine.createSpy().and.resolveTo([{ open: jasmine.createSpy().and.rejectWith({}) }])
      };
      res = await withMockedNavigator({ usb }, () => service.print(new Uint8Array([1])));
      expect(res).toEqual({ success: false, message: 'Failed to print.' });

      // configuration without interfaces property -> fallback || []
      const noIfacesDevice = {
        configuration: {},
        open: jasmine.createSpy().and.resolveTo(),
        close: jasmine.createSpy().and.resolveTo()
      };
      usb = { getDevices: jasmine.createSpy().and.resolveTo([noIfacesDevice]) };
      res = await withMockedNavigator({ usb }, () => service.print(new Uint8Array([1])));
      expect(res).toEqual({ success: false, message: 'No suitable print endpoint found on selected device.' });
    });
  });
});

async function withMockedNavigator<T>(
  apis: { bluetooth?: any; serial?: any; usb?: any },
  fn: () => Promise<T>
): Promise<T> {
  const keys = ['bluetooth', 'serial', 'usb'] as const;
  const proto = Object.getPrototypeOf(navigator);
  const savedOwn: Record<string, PropertyDescriptor | undefined> = {};
  const savedProto: Record<string, PropertyDescriptor | undefined> = {};

  for (const k of keys) {
    savedOwn[k] = Object.getOwnPropertyDescriptor(navigator, k);
    savedProto[k] = Object.getOwnPropertyDescriptor(proto, k);
    if (apis[k] !== undefined) {
      Object.defineProperty(navigator, k, { value: apis[k], configurable: true });
    } else {
      try { delete (navigator as any)[k]; } catch { /* ignore */ }
      if (savedProto[k]?.configurable) {
        try { delete proto[k]; } catch { /* ignore */ }
      }
    }
  }

  try {
    return await fn();
  } finally {
    for (const k of keys) {
      if (savedProto[k]) {
        try { Object.defineProperty(proto, k, savedProto[k]!); } catch { /* ignore */ }
      }
      if (savedOwn[k]) {
        try { Object.defineProperty(navigator, k, savedOwn[k]!); } catch { /* ignore */ }
      } else {
        try { delete (navigator as any)[k]; } catch { /* ignore */ }
      }
    }
  }
}
