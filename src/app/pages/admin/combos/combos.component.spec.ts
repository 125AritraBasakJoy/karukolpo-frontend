import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { provideRouter, Router } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { of, throwError } from 'rxjs';
import { CombosComponent } from './combos.component';
import { ComboService } from '../../../core/services/combo/combo.service';
import { AdminCombo, ComboSuggestion } from '../../../models/combo.model';

describe('CombosComponent (Admin)', () => {
  let component: CombosComponent;
  let fixture: ComponentFixture<CombosComponent>;
  let comboServiceSpy: jasmine.SpyObj<ComboService>;
  let messageService: MessageService;
  let confirmationService: ConfirmationService;
  let router: Router;

  const comboFixed: AdminCombo = {
    id: 'c1',
    name: 'Fixed Set',
    kind: 'fixed',
    is_active: true,
    items: [{ product: { id: 'p1' }, quantity: 1 }]
  } as any;

  const comboMultipack: AdminCombo = {
    id: 'c2',
    name: 'Multipack',
    kind: 'fixed',
    is_active: false,
    items: [{ product: { id: 'p1' }, quantity: 3 }]
  } as any;

  const comboMix: AdminCombo = {
    id: 'c3',
    name: 'Mix',
    kind: 'mix_and_match',
    slot_count: 4,
    items: []
  } as any;

  beforeEach(async () => {
    comboServiceSpy = jasmine.createSpyObj('ComboService', [
      'getAdminCombos',
      'getAdminSuggestions',
      'updateAdminCombo',
      'deleteAdminCombo'
    ]);

    comboServiceSpy.getAdminCombos.and.returnValue(of([comboFixed, comboMultipack, comboMix]));
    comboServiceSpy.getAdminSuggestions.and.returnValue(of([{ products: [{ id: 'p1' }, { id: 'p2' }] } as any]));
    comboServiceSpy.updateAdminCombo.and.returnValue(of(comboFixed));
    comboServiceSpy.deleteAdminCombo.and.returnValue(of({ deleted: true } as any));

    await TestBed.configureTestingModule({
      imports: [CombosComponent],
      providers: [
        provideNoopAnimations(),
        provideRouter([]),
        { provide: ComboService, useValue: comboServiceSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(CombosComponent);
    component = fixture.componentInstance;
    messageService = fixture.debugElement.injector.get(MessageService);
    confirmationService = fixture.debugElement.injector.get(ConfirmationService);
    router = TestBed.inject(Router);
    fixture.detectChanges();
  });

  it('should load combos and suggestions on init and handle null lists', () => {
    expect(component.combos().length).toBe(3);
    expect(component.suggestions().length).toBe(1);
    expect(component.loading()).toBeFalse();
    expect(component.loadingSuggestions()).toBeFalse();

    comboServiceSpy.getAdminCombos.and.returnValue(of(null as any));
    comboServiceSpy.getAdminSuggestions.and.returnValue(of(null as any));
    component.loadCombos();
    component.loadSuggestions();
    expect(component.combos()).toEqual([]);
    expect(component.suggestions()).toEqual([]);
  });

  it('should handle errors in loadCombos and loadSuggestions', () => {
    const addSpy = spyOn(messageService, 'add');
    comboServiceSpy.getAdminCombos.and.returnValue(throwError(() => ({ error: { detail: 'Load err' } })));
    component.loadCombos();
    expect(addSpy).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Load err' }));

    comboServiceSpy.getAdminCombos.and.returnValue(throwError(() => ({})));
    component.loadCombos();
    expect(addSpy).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to load combo offers' }));

    comboServiceSpy.getAdminSuggestions.and.returnValue(throwError(() => new Error('err')));
    component.loadSuggestions();
    expect(component.loadingSuggestions()).toBeFalse();
  });

  it('should switch tabs and toggle active state', () => {
    component.setTab('suggestions');
    expect(component.activeTab()).toBe('suggestions');

    const addSpy = spyOn(messageService, 'add');
    component.toggleActive(comboFixed);
    expect(comboServiceSpy.updateAdminCombo).toHaveBeenCalledWith('c1', { is_active: false });
    expect(addSpy).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Combo is now inactive' }));

    component.toggleActive(comboMultipack);
    expect(addSpy).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Combo is now active' }));

    comboServiceSpy.updateAdminCombo.and.returnValue(throwError(() => ({ error: { detail: 'Toggle fail' } })));
    component.toggleActive(comboMultipack);
    expect(addSpy).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Toggle fail' }));

    comboServiceSpy.updateAdminCombo.and.returnValue(throwError(() => ({})));
    component.toggleActive(comboMultipack);
    expect(addSpy).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to update combo status' }));
  });

  it('should deleteCombo (deleted, deactivated, neither, and error)', () => {
    const addSpy = spyOn(messageService, 'add');
    spyOn(confirmationService, 'confirm').and.callFake((opts: any) => opts.accept());

    component.deleteCombo(comboFixed);
    expect(addSpy).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Deleted' }));

    comboServiceSpy.deleteAdminCombo.and.returnValue(of({ deleted: false, deactivated: true } as any));
    component.deleteCombo(comboFixed);
    expect(addSpy).toHaveBeenCalledWith(jasmine.objectContaining({ summary: 'Deactivated' }));

    comboServiceSpy.deleteAdminCombo.and.returnValue(of({ deleted: false, deactivated: false } as any));
    component.deleteCombo(comboFixed);

    comboServiceSpy.deleteAdminCombo.and.returnValue(throwError(() => ({ error: { detail: 'Del fail' } })));
    component.deleteCombo(comboFixed);
    expect(addSpy).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Del fail' }));

    comboServiceSpy.deleteAdminCombo.and.returnValue(throwError(() => ({})));
    component.deleteCombo(comboFixed);
    expect(addSpy).toHaveBeenCalledWith(jasmine.objectContaining({ detail: 'Failed to delete combo' }));
  });

  it('should navigate from suggestion and format status/kind', () => {
    const navSpy = spyOn(router, 'navigate');
    component.createFromSuggestion({ products: [{ id: 'p1' }, { id: 'p2' }] } as ComboSuggestion);
    expect(navSpy).toHaveBeenCalledWith(['/admin/dashboard/combos/add'], { queryParams: { prefill: 'p1,p2' } });

    expect(component.getStatusSeverity('active')).toBe('success');
    expect(component.getStatusSeverity('scheduled')).toBe('info');
    expect(component.getStatusSeverity('unavailable')).toBe('warn');
    expect(component.getStatusSeverity('expired')).toBe('secondary');
    expect(component.getStatusSeverity('inactive')).toBe('secondary');
    expect(component.getStatusSeverity('other')).toBe('info');

    expect(component.getKindLabel(comboMix)).toBe('Pick any 4');
    expect(component.getKindLabel({ kind: 'mix_and_match', items: [] } as any)).toBe('Pick any ');
    expect(component.getKindLabel(comboMultipack)).toBe('Multipack');
    expect(component.getKindLabel({ kind: 'fixed', items: [{ product: { id: 'p1' } }] } as any)).toBe('Fixed Set');
    expect(component.getKindLabel(comboFixed)).toBe('Fixed Set');
  });
});
