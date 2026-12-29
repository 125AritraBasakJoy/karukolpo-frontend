import { Component, OnInit, OnDestroy, inject, ChangeDetectorRef, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { of, Subject } from 'rxjs';
import { switchMap, catchError, map, tap, debounceTime, distinctUntilChanged, takeUntil } from 'rxjs/operators';
import { FormsModule, ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { CategoryService } from '../../../core/services';;;
import { ProductService } from '../../../core/services';;;
import { Category } from '../../../models/category.model';
import { Product } from '../../../models/product.model';
import { TableModule, TableLazyLoadEvent } from 'primeng/table';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { ToolbarModule } from 'primeng/toolbar';
import { ToastModule } from 'primeng/toast';
import { MessageService, ConfirmationService } from 'primeng/api';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TooltipModule } from 'primeng/tooltip';
import { TagModule } from 'primeng/tag';
import { MultiSelectModule } from 'primeng/multiselect';
import { getSavedPageSize, savePageSize, getSavedPageOffset, savePageOffset } from '../../../core/services/api/helpers';
import { SlugService, SlugSuggestionResponse, slugifyLocal, isValidBackendSlug } from '../../../core/services/slug/slug.service';

@Component({
    selector: 'app-category-manager',
    standalone: true,
    imports: [
        CommonModule,
        FormsModule,
        ReactiveFormsModule,
        TableModule,
        ButtonModule,
        DialogModule,
        InputTextModule,
        ToolbarModule,
        ToastModule,
        ConfirmDialogModule,
        ProgressSpinnerModule,
        SelectModule,
        TooltipModule,
        TooltipModule,
        TagModule,
        MultiSelectModule
    ],
    providers: [ConfirmationService],
    templateUrl: './category-manager.component.html',
    styleUrls: ['./category-manager.component.scss', '../admin-styles.scss']
})
export class CategoryManagerComponent implements OnInit, OnDestroy {
    categoryDialog: boolean = false;
    categories = signal<Category[]>([]); // Changed to signal for consistency
    categoryForm: FormGroup;
    currentCategoryId: string | null = null;

    productsDialog: boolean = false;
    categoryProducts: Product[] = [];
    viewingCategory: Category | null = null;
    loadingProducts: boolean = false;

    // Pagination State
    rows: number = 10;
    first: number = 0;

    // Data Buffering
    categoriesBuffer: Category[] = [];
    totalRecords = signal<number>(0);
    loading = signal<boolean>(false);
    lastLazyLoadEvent: TableLazyLoadEvent | null = null;
    readonly BUFFER_SIZE = 100;

    moveDialog: boolean = false;
    selectedProductForMove: Product | null = null;
    targetCategoryIds: string[] | null = null;
    otherCategories: Category[] = []; // This might need adjustment if we don't have all categories loaded

    imageLoadError: { [key: string]: boolean } = {};

    // URL name (slug) handling
    private slugService = inject(SlugService);
    private destroy$ = new Subject<void>();
    /** True once the admin manually types in the URL name field — prefill stops then. */
    slugTouched = false;
    slugChecking = signal(false);
    slugServerStatus = signal<SlugSuggestionResponse | null>(null);
    /** True when the suggestion/availability API is unreachable — the field still works manually. */
    slugServerUnavailable = signal(false);

    private categoryService = inject(CategoryService);
    private productService = inject(ProductService);
    private messageService = inject(MessageService);
    private confirmationService = inject(ConfirmationService);
    private fb = inject(FormBuilder);
    private cdr = inject(ChangeDetectorRef);

    constructor() {
        this.categoryForm = this.fb.group({
            name: ['', Validators.required],
            slug: ['']
        });
    }

    ngOnInit() {
        window.scrollTo({ top: 0, behavior: 'instant' });
        this.rows = getSavedPageSize('karukolpo_categories_rows', 10);
        this.first = getSavedPageOffset('karukolpo_categories_first', 0);
        this.setupSlugHandling();
    }

    ngOnDestroy() {
        this.destroy$.next();
        this.destroy$.complete();
    }

    /**
     * URL name (slug): debounced suggestion prefill while the name is typed,
     * and debounced availability/validation checks for the typed value.
     */
    private setupSlugHandling(): void {
        const nameControl = this.categoryForm.get('name');
        const slugControl = this.categoryForm.get('slug');

        nameControl?.valueChanges.pipe(
            debounceTime(450),
            distinctUntilChanged(),
            switchMap(name => {
                if (this.slugTouched) {
                    return of(null);
                }
                const trimmed = name?.trim() || '';
                if (!trimmed) {
                    slugControl?.setValue('', { emitEvent: false });
                    this.slugServerStatus.set(null);
                    this.slugChecking.set(false);
                    return of(null);
                }
                this.slugChecking.set(true);
                const reqOptions = this.currentCategoryId
                    ? { name: trimmed, excludeId: this.currentCategoryId }
                    : { name: trimmed };
                return this.slugService.getSuggestion('category', reqOptions).pipe(
                    map(res => ({ kind: 'success' as const, res, name: trimmed })),
                    catchError(() => of({ kind: 'error' as const, name: trimmed }))
                );
            }),
            takeUntil(this.destroy$)
        ).subscribe(result => {
            if (!result || this.slugTouched) return;
            this.slugChecking.set(false);
            if (result.kind === 'success') {
                this.slugServerUnavailable.set(false);
                // emitEvent:false so the prefill does not count as admin input
                slugControl?.setValue(result.res.suggestion || '', { emitEvent: false });
                this.slugServerStatus.set(result.res);
            } else {
                // Suggestion API unreachable (e.g. backend not updated yet):
                // prefill a best-effort local slug for ASCII names.
                this.slugServerUnavailable.set(true);
                const fallback = slugifyLocal(result.name);
                slugControl?.setValue(fallback || '', { emitEvent: false });
            }
        });

        slugControl?.valueChanges.pipe(
            debounceTime(450),
            switchMap(slug => {
                this.slugServerStatus.set(null);
                const trimmed = slug?.trim() || '';
                if (!trimmed) {
                    // Admin cleared the slug: restore auto-sync mode and fetch a fresh suggestion
                    this.slugTouched = false;
                    const currentName = nameControl?.value?.trim();
                    if (!currentName) {
                        this.slugChecking.set(false);
                        return of(null);
                    }
                    this.slugChecking.set(true);
                    const reqOptions = this.currentCategoryId
                        ? { name: currentName, excludeId: this.currentCategoryId }
                        : { name: currentName };
                    return this.slugService.getSuggestion('category', reqOptions).pipe(
                        map(res => ({ kind: 'success' as const, res, applySuggestion: true })),
                        catchError(() => of({ kind: 'error' as const }))
                    );
                }
                this.slugTouched = true;
                // Bangla/mixed input is never flagged — only check availability
                // for values the backend can accept.
                if (!isValidBackendSlug(trimmed)) {
                    this.slugChecking.set(false);
                    return of(null);
                }
                this.slugChecking.set(true);
                const reqOptions = this.currentCategoryId
                    ? { slug: trimmed, excludeId: this.currentCategoryId }
                    : { slug: trimmed };
                return this.slugService.getSuggestion('category', reqOptions).pipe(
                    map(res => ({ kind: 'success' as const, res, applySuggestion: false })),
                    catchError(() => of({ kind: 'error' as const }))
                );
            }),
            takeUntil(this.destroy$)
        ).subscribe(result => {
            if (!result) return;
            this.slugChecking.set(false);
            if (result.kind === 'success') {
                if (result.applySuggestion) {
                    slugControl?.setValue(result.res.suggestion || '', { emitEvent: false });
                }
                this.slugServerStatus.set(result.res);
                this.slugServerUnavailable.set(false);
            } else {
                this.slugServerUnavailable.set(true);
            }
        });
    }

    loadCategories(event?: TableLazyLoadEvent) {
        this.loading.set(true);

        const lazyEvent = event || this.lastLazyLoadEvent || { first: this.first, rows: this.rows };
        this.lastLazyLoadEvent = lazyEvent;

        const first = lazyEvent.first !== undefined ? lazyEvent.first : this.first;
        const rows = lazyEvent.rows || this.rows;

        this.rows = rows;
        this.first = first;
        savePageSize('karukolpo_categories_rows', rows);
        savePageOffset('karukolpo_categories_first', first);

        let dataMissing = false;
        for (let i = first; i < first + rows; i++) {
            if (!this.categoriesBuffer[i]) {
                dataMissing = true;
                break;
            }
        }

        if (!dataMissing) {
            const end = Math.min(first + rows, this.categoriesBuffer.length);
            const pageData = this.categoriesBuffer.slice(first, end);
            this.categories.set(pageData);
            this.loading.set(false);
            return;
        }

        const chunkStart = Math.floor(first / this.BUFFER_SIZE) * this.BUFFER_SIZE;
        const neededCount = (first - chunkStart) + rows;
        const fetchLimit = Math.max(this.BUFFER_SIZE, neededCount);

        this.categoryService.getCategories(chunkStart, fetchLimit).subscribe({
            next: (data) => {
                data.forEach((item, index) => {
                    this.categoriesBuffer[chunkStart + index] = item;
                });

                const currentTotal = chunkStart + data.length;
                if (data.length === fetchLimit) {
                    this.totalRecords.set(currentTotal + 1);
                } else {
                    this.totalRecords.set(currentTotal);
                }

                const end = Math.min(first + rows, this.categoriesBuffer.length);
                const pageData = this.categoriesBuffer.slice(first, end);
                this.categories.set(pageData);
                this.loading.set(false);
            },
            error: (err) => {
                console.error('Failed to load categories', err);
                this.loading.set(false);
            }
        });
    }

    refreshCategories() {
        this.categoriesBuffer = [];
        this.totalRecords.set(0);
        const event: TableLazyLoadEvent = this.lastLazyLoadEvent ? { ...this.lastLazyLoadEvent } : { first: 0, rows: 10 };
        this.loadCategories(event);
    }

    openNew() {
        // emitEvent:false — opening the dialog must not count as admin input
        this.categoryForm.reset({}, { emitEvent: false });
        this.currentCategoryId = null;
        this.resetSlugState();
        this.categoryDialog = true;
    }

    editCategory(category: Category) {
        this.categoryForm.patchValue(category, { emitEvent: false });
        this.currentCategoryId = category.id;
        this.resetSlugState();
        this.slugTouched = Boolean(category.id);
        this.categoryDialog = true;
    }

    private resetSlugState() {
        this.slugTouched = false;
        this.slugChecking.set(false);
        this.slugServerStatus.set(null);
        this.slugServerUnavailable.set(false);
    }

    deleteCategory(category: Category) {
        this.confirmationService.confirm({
            message: 'Are you sure you want to delete ' + category.name + '?',
            header: 'Confirm Delete',
            icon: 'pi pi-exclamation-triangle',
            acceptButtonStyleClass: 'p-button-danger p-button-text',
            rejectButtonStyleClass: 'p-button-text p-button-text',
            acceptIcon: 'none',
            rejectIcon: 'none',
            accept: () => {
                this.categoryService.deleteCategory(category.id).subscribe({
                    next: () => {
                        this.categories.update(vals => vals.filter((val: Category) => val.id !== category.id));
                        this.refreshCategories(); // Refresh to update buffer logic
                        this.messageService.add({ severity: 'success', summary: 'Successful', detail: 'Category Deleted', life: 2000 });
                    },
                    error: (err) => {
                        this.messageService.add({ severity: 'error', summary: 'Error', detail: err.message, life: 2000 });
                    }
                });
            }
        });
    }

    viewProducts(category: Category) {
        this.viewingCategory = category;
        this.productsDialog = true;
        this.imageLoadError = {}; // Reset image errors

        // Instant display if products are already attached to the category object
        if (category.products && category.products.length > 0) {
            this.categoryProducts = [...category.products];
            this.loadingProducts = false;
        } else {
            this.categoryProducts = [];
            this.loadingProducts = true;
        }
        this.cdr.detectChanges();

        this.categoryService.getCategoryProducts(category.id).subscribe({
            next: (products) => {
                if (products) {
                    this.categoryProducts = [...products];
                    category.products = [...products];
                } else if (!this.categoryProducts.length) {
                    this.categoryProducts = [];
                }
                this.loadingProducts = false;
                this.cdr.detectChanges();
            },
            error: (err) => {
                console.error('Category products fetch failed', err);
                this.fetchProductsFallback(category.id);
            }
        });
    }



    viewUncategorizedProducts() {
        this.viewingCategory = { id: 'uncategorized', name: 'Uncategorized Products', slug: 'uncategorized' };
        this.productsDialog = true;
        this.loadingProducts = true;
        this.categoryProducts = [];
        this.imageLoadError = {};
        this.cdr.detectChanges();

        this.categoryService.getCategoryProducts('uncategorized').subscribe({
            next: (products) => {
                this.categoryProducts = products;
                this.loadingProducts = false;
                this.cdr.detectChanges();
            },
            error: (err) => {
                console.error('Failed to load uncategorized products', err);
                this.messageService.add({ severity: 'error', summary: 'Error', detail: 'Failed to load products' });
                this.loadingProducts = false;
                this.cdr.detectChanges();
            }
        });
    }

    fetchProductsFallback(categoryId: string) {
        this.productService.getAllProducts('card', categoryId).subscribe({
            next: (allProducts) => {
                this.categoryProducts = allProducts || [];
                if (this.viewingCategory) {
                    this.viewingCategory.products = [...this.categoryProducts];
                }
                this.loadingProducts = false;
                this.cdr.detectChanges();
            },
            error: (err) => {
                console.error('Fallback product fetch failed', err);
                this.messageService.add({ severity: 'error', summary: 'Error', detail: 'Failed to load products' });
                this.loadingProducts = false;
                this.cdr.detectChanges();
            }
        });
    }

    removeProductFromCategory(product: Product) {
        if (!this.viewingCategory) return;

        this.confirmationService.confirm({
            message: `Are you sure you want to remove ${product.name} from category ${this.viewingCategory.name}?`,
            header: 'Confirm Removal',
            icon: 'pi pi-exclamation-triangle',
            acceptButtonStyleClass: 'p-button-danger p-button-text',
            rejectButtonStyleClass: 'p-button-text p-button-text',
            acceptIcon: 'none',
            rejectIcon: 'none',
            accept: () => {
                const removedCategoryId = this.viewingCategory!.id;

                this.categoryService.removeProductFromCategory(removedCategoryId, product.id).pipe(
                    // After junction table DELETE, fetch the real remaining categories
                    switchMap(() => this.productService.listProductCategories(product.id, true)),
                    // PUT the remaining list back so backend fully settles the state
                    switchMap((remaining: any[]) => {
                        const remainingIds = remaining
                            .map((c: any) => (typeof c === 'object' ? (c.id ?? (c.categoryId || c.id)) : c)?.toString())
                            .filter(Boolean);
                        return this.productService.updateProductCategories(product.id, remainingIds);
                    }),
                    catchError(err => {
                        console.warn('Category sync after removal had an issue:', err);
                        return of(null);
                    })
                ).subscribe({
                    next: () => {
                        this.productService.clearCache();
                        this.categoryService.clearCache();

                        // Remove from current list
                        this.categoryProducts = this.categoryProducts.filter(p => p.id !== product.id);

                        this.messageService.add({ severity: 'success', summary: 'Successful', detail: 'Product removed from category', life: 2000 });

                        // If we are viewing a specific category and it becomes empty, or just to be safe
                        if (this.categoryProducts.length === 0) {
                            this.cdr.detectChanges();
                        }
                    },
                    error: (err) => {
                        this.messageService.add({ severity: 'error', summary: 'Error', detail: err.message || 'Failed to remove product', life: 2000 });
                    }
                });
            }
        });
    }

    moveProduct(product: Product) {
        this.selectedProductForMove = product;
        this.targetCategoryIds = []; // Reset selection
        // Exclude current category from options
        this.otherCategories = this.categories().filter((c: Category) => c.id !== this.viewingCategory?.id);
        this.moveDialog = true;
    }

    confirmMove() {
        if (!this.selectedProductForMove || !this.targetCategoryIds || this.targetCategoryIds.length === 0 || !this.viewingCategory) return;

        // console.log('Moving product:', this.selectedProductForMove.id, 'to categories:', this.targetCategoryIds);

        const productIdToRemove = this.selectedProductForMove.id;
        const targetIds = this.targetCategoryIds;
        const currentCategoryId = this.viewingCategory.id;

        // Map IDs to names for display
        const targetCategoryNames = this.categories()
            .filter((c: Category) => targetIds.includes(c.id))
            .map((c: Category) => c.name)
            .join(', ');

        // Step 1: Atomic synchronization using PUT (replaces all existing categories)
        this.productService.updateProductCategories(productIdToRemove, targetIds).pipe(
            switchMap(() => {
                // Step 2: Update primary category ID on the product itself
                // This ensures it's no longer 'uncategorized' in simple list views
                if (this.selectedProductForMove) {
                    const updatedProduct = {
                        ...this.selectedProductForMove,
                        categoryId: targetIds[0]
                    };
                    return this.productService.updateProduct(updatedProduct);
                }
                return of(null);
            }),
            switchMap(() => {
                // Step 3: Refresh categories list to confirm synchronization
                return this.productService.listProductCategories(productIdToRemove, true).pipe(
                    tap((categories: any[]) => {
                        if (this.selectedProductForMove) {
                            // Populate the categories array on the local product state
                            this.selectedProductForMove.categories = categories || [];

                            // Also update the primary categoryId for backward compatibility
                            if (categories && categories.length > 0) {
                                this.selectedProductForMove.categoryId = categories[0].id?.toString() || targetIds[0];
                            } else {
                                this.selectedProductForMove.categoryId = '0';
                            }
                        }
                    }),
                    catchError(err => {
                        console.warn('Post-assignment categories fetch failed:', err);
                        return of(null); // Continue anyway as PUT succeeded
                    })
                );
            })
        ).subscribe({
            next: () => {
                this.finalizeMove(productIdToRemove, targetCategoryNames, currentCategoryId === 'uncategorized');
            },
            error: (err: any) => {
                console.error('Category Assignment Failed:', err);
                let detail = 'Failed to update product category';
                if (err.status === 401) detail = 'Authentication error. Please login again.';
                else if (err.message) detail = err.message;

                this.messageService.add({
                    severity: 'error',
                    summary: 'Error',
                    detail: detail,
                    life: 2000
                });
            }
        });
    }

    finalizeMove(productId: string, targetNames: string, isAssign: boolean = false) {
        // Clear caches to ensure fresh data on next load
        this.productService.clearCache();
        this.categoryService.clearCache();

        // Local UI update for immediate feedback
        this.categoryProducts = [...this.categoryProducts.filter(p => p.id !== productId)];

        this.messageService.add({
            severity: 'success',
            summary: 'Successful',
            detail: isAssign ? `Product assigned to ${targetNames}` : `Product moved to ${targetNames}`,
            life: 2000
        });
        this.moveDialog = false;
        this.selectedProductForMove = null;
        this.cdr.detectChanges();
    }

    hideDialog() {
        this.categoryDialog = false;
        this.categoryForm.reset({}, { emitEvent: false });
        this.resetSlugState();
    }

    saveCategory() {
        if (this.categoryForm.invalid) {
            this.categoryForm.markAllAsTouched();
            return;
        }

        const categoryData = this.categoryForm.value;
        // A typed URL name is only sent when the backend can accept it (e.g.
        // Bangla input is omitted so the backend derives a proper one); an
        // empty string maps to "not sent" in CategoryService.
        const typedSlug = (categoryData.slug || '').trim();
        categoryData.slug = isValidBackendSlug(typedSlug) ? typedSlug : '';

        if (this.currentCategoryId) {
            const updatedCategory: Category = { ...categoryData, id: this.currentCategoryId };
            this.categoryService.updateCategory(updatedCategory).subscribe({
                next: (updated) => {
                    this.messageService.add({
                        severity: 'success',
                        summary: 'Successful',
                        detail: `Category "${updated.name}" Updated`,
                        life: 2000
                    });
                    this.loadCategories();
                    this.hideDialog();
                },
                error: (err) => {
                    let errorMessage = 'Failed to update category';
                    if (err.status === 401 || err.status === 403) {
                        errorMessage = 'Authentication required.';
                    } else if (err.message) {
                        errorMessage = err.message;
                    }
                    this.messageService.add({
                        life: 2000,
                        severity: 'error',
                        summary: 'Error',
                        detail: errorMessage,
                    });
                }
            });
        } else {
            const newCategory: Category = { ...categoryData, id: '', slug: '' };
            this.categoryService.addCategory(newCategory).subscribe({
                next: (createdCategory) => {
                    this.messageService.add({
                        severity: 'success',
                        summary: 'Successful',
                        detail: `Category "${createdCategory.name}" Created`,
                        life: 2000
                    });
                    this.loadCategories();
                    this.hideDialog();
                },
                error: (err) => {
                    let errorMessage = 'Failed to create category';
                    if (err.status === 401 || err.status === 403) {
                        errorMessage = 'Authentication required.';
                    } else if (err.message) {
                        errorMessage = err.message;
                    }
                    this.messageService.add({
                        life: 2000,
                        severity: 'error',
                        summary: 'Error',
                        detail: errorMessage,
                    });
                }
            });
        }
    }

    handleImageError(productId: string) {
        if (!productId) return;
        this.imageLoadError[productId] = true;
        this.cdr.detectChanges();
    }

    trackByProductId(index: number, product: Product): string {
        return product.id;
    }
}
