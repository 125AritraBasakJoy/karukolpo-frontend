import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { InventoryModalComponent } from './inventory-modal.component';
import { ProductService } from '../../../../core/services';

describe('InventoryModalComponent', () => {
  let component: InventoryModalComponent;
  let fixture: ComponentFixture<InventoryModalComponent>;
  let productServiceSpy: jasmine.SpyObj<ProductService>;
  let messageServiceSpy: jasmine.SpyObj<MessageService>;

  beforeEach(async () => {
    productServiceSpy = jasmine.createSpyObj('ProductService', ['updateInventory']);
    messageServiceSpy = jasmine.createSpyObj('MessageService', ['add']);

    await TestBed.configureTestingModule({
      imports: [InventoryModalComponent],
      providers: [
        provideNoopAnimations(),
        { provide: ProductService, useValue: productServiceSpy },
        { provide: MessageService, useValue: messageServiceSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(InventoryModalComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should emit closed on close', () => {
    spyOn(component.closed, 'emit');
    component.visible = true;
    component.close();
    expect(component.visible).toBeFalse();
    expect(component.closed.emit).toHaveBeenCalled();
  });

  it('should validate productId, save successfully, and handle error', () => {
    spyOn(component.saved, 'emit');

    component.productId = '';
    component.save();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Invalid Product ID' }));

    productServiceSpy.updateInventory.and.returnValue(of({}));
    component.productId = 'p1';
    component.quantity = 15;
    component.save();
    expect(productServiceSpy.updateInventory).toHaveBeenCalledWith('p1', 15);
    expect(component.saved.emit).toHaveBeenCalled();
    expect(component.loading()).toBeFalse();

    productServiceSpy.updateInventory.and.returnValue(throwError(() => new Error('fail')));
    component.save();
    expect(messageServiceSpy.add).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to update inventory' }));
    expect(component.loading()).toBeFalse();
  });
});
