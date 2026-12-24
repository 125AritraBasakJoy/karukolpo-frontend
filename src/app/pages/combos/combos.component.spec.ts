import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { Meta, Title } from '@angular/platform-browser';
import { of, throwError } from 'rxjs';
import { CombosListingComponent } from './combos.component';
import { ComboService } from '../../core/services/combo/combo.service';
import { CartService } from '../../core/services/cart/cart.service';
import { ComboView } from '../../models/combo.model';

describe('CombosListingComponent', () => {
  let component: CombosListingComponent;
  let fixture: ComponentFixture<CombosListingComponent>;
  let comboServiceSpy: jasmine.SpyObj<ComboService>;
  let cartServiceSpy: jasmine.SpyObj<CartService>;
  let titleSpy: jasmine.SpyObj<Title>;
  let metaSpy: jasmine.SpyObj<Meta>;

  const sampleCombo: ComboView = {
    id: 'c1',
    name: 'Festive Bundle',
    slug: 'festive-bundle',
    price: 500,
    items: []
  } as unknown as ComboView;

  beforeEach(async () => {
    comboServiceSpy = jasmine.createSpyObj('ComboService', ['getCombos']);
    cartServiceSpy = jasmine.createSpyObj('CartService', ['addComboToCart']);
    titleSpy = jasmine.createSpyObj('Title', ['setTitle']);
    metaSpy = jasmine.createSpyObj('Meta', ['updateTag']);

    comboServiceSpy.getCombos.and.returnValue(of([sampleCombo]));

    await TestBed.configureTestingModule({
      imports: [CombosListingComponent],
      providers: [
        provideRouter([]),
        provideNoopAnimations(),
        { provide: ComboService, useValue: comboServiceSpy },
        { provide: CartService, useValue: cartServiceSpy },
        { provide: Title, useValue: titleSpy },
        { provide: Meta, useValue: metaSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(CombosListingComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should set SEO tags and load combos on init', () => {
    expect(titleSpy.setTitle).toHaveBeenCalledWith('Combo Offers & Bundles | Karukolpo');
    expect(metaSpy.updateTag).toHaveBeenCalled();
    expect(comboServiceSpy.getCombos).toHaveBeenCalledWith(20);
    expect(component.combos()).toEqual([sampleCombo]);
    expect(component.loading()).toBeFalse();
  });

  it('should fallback to empty array when getCombos returns nullish', () => {
    comboServiceSpy.getCombos.and.returnValue(of(null as unknown as ComboView[]));
    component.loadCombos();
    expect(component.combos()).toEqual([]);
    expect(component.loading()).toBeFalse();
  });

  it('should set loading to false on getCombos error', () => {
    comboServiceSpy.getCombos.and.returnValue(throwError(() => new Error('fail')));
    component.loadCombos();
    expect(component.loading()).toBeFalse();
  });

  it('should add combo on onAddCombo', () => {
    component.onAddCombo({ combo: sampleCombo, picks: ['p1'] });
    expect(cartServiceSpy.addComboToCart).toHaveBeenCalledWith(sampleCombo, 1, ['p1']);
  });

  it('should open mix picker on onConfigureCombo', () => {
    component.onConfigureCombo(sampleCombo);
    expect(component.selectedMixCombo()).toEqual(sampleCombo);
    expect(component.mixPickerVisible()).toBeTrue();
  });

  it('should add combo on onPicksConfirmed', () => {
    component.onPicksConfirmed({ combo: sampleCombo, picks: ['p1', 'p2'] });
    expect(cartServiceSpy.addComboToCart).toHaveBeenCalledWith(sampleCombo, 1, ['p1', 'p2']);
  });
});
