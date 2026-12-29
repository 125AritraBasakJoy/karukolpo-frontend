import { Component, OnInit, OnDestroy, signal, ChangeDetectionStrategy, Inject, PLATFORM_ID, computed, ViewChild, ElementRef, HostListener } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Title, Meta } from '@angular/platform-browser';
import { Router, ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Subject, Subscription } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { ProductService, ProductQueryOptions } from '../../core/services/product/product.service';
import { CartService } from '../../core/services/cart/cart.service';
import { CategoryService } from '../../core/services/category/category.service';
import { Product } from '../../models/product.model';
import { ButtonModule } from 'primeng/button';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { TooltipModule } from 'primeng/tooltip';
import { SelectModule } from 'primeng/select';
import { InputTextModule } from 'primeng/inputtext';
import { DividerModule } from 'primeng/divider';
import { DrawerModule } from 'primeng/drawer';
import { PaginatorModule } from 'primeng/paginator';
import { SharedModule } from 'primeng/api';
import { ProductCardComponent } from '../../components/product-card/product-card.component';

@Component({
    selector: 'app-all-products',
    standalone: true,
    imports: [
        CommonModule, 
        ButtonModule, 
        FormsModule,
        TooltipModule,
        TagModule,
        SkeletonModule,
        ToastModule,
        SelectModule,
        InputTextModule,
        DividerModule,
        DrawerModule,
        PaginatorModule,
        SharedModule,
        ProductCardComponent
    ],
    templateUrl: './all-products.component.html',
    styleUrls: ['./all-products.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class AllProductsComponent implements OnInit, OnDestroy {
    products = signal<Product[]>([]);
    allCatalogProducts = signal<Product[]>([]);
    loading = signal<boolean>(true);
    totalCount = signal<number>(0);
    
    // Pagination State
    first = signal<number>(0);
    rows = signal<number>(12);
    
    // Server-side & Client-side Filtering State
    searchQuery = signal<string>('');
    selectedCategoryId = signal<string | null>(null);
    sortOrder = signal<string>('newest');
    filterType = signal<string | null>(null);
    selectedAvailability = signal<'all' | 'in_stock'>('all');
    selectedPriceRange = signal<string>('all');
    
    categories = this.categoryService.categories;

    private searchSubject = new Subject<string>();
    private searchSubscription?: Subscription;
    private lastFetchedKey = '';

    sortOptions = [
        { label: 'Featured / Newest', value: 'newest' },
        { label: 'Price: Low to High', value: 'price_asc' },
        { label: 'Price: High to Low', value: 'price_desc' },
        { label: 'Name: A-Z', value: 'name' }
    ];

    priceRangeOptions = [
        { label: 'All Prices', value: 'all' },
        { label: 'Under ৳ 300', value: 'under-300' },
        { label: '৳ 300 - ৳ 600', value: '300-600' },
        { label: '৳ 600 - ৳ 1,000', value: '600-1000' },
        { label: '৳ 1,000 - ৳ 2,000', value: '1000-2000' },
        { label: 'Above ৳ 2,000', value: '2000-above' }
    ];

    availabilityOptions = [
        { label: 'All Availability', value: 'all' },
        { label: 'In Stock', value: 'in_stock' }
    ];

    hasActiveFilters = computed(() => {
        return !!(
            this.searchQuery() ||
            this.selectedCategoryId() ||
            this.sortOrder() !== 'newest' ||
            this.selectedAvailability() !== 'all' ||
            this.selectedPriceRange() !== 'all'
        );
    });

    // Mobile Bottom Sheet Filter State
    isMobileFilterOpen = signal<boolean>(false);
    draftCategoryId = signal<string | null>(null);
    draftPriceRange = signal<string>('all');
    draftAvailability = signal<'all' | 'in_stock'>('all');
    draftSortOrder = signal<string>('newest');

    activeDrawerFilterCount = computed(() => {
        let count = 0;
        if (this.selectedCategoryId() !== null) count++;
        if (this.selectedPriceRange() !== 'all') count++;
        if (this.selectedAvailability() !== 'all') count++;
        if (this.sortOrder() !== 'newest') count++;
        return count;
    });

    @ViewChild('filterTriggerBtn') filterTriggerBtn?: ElementRef<HTMLButtonElement>;

    @HostListener('window:resize')
    onWindowResize() {
        if (isPlatformBrowser(this.platformId) && window.innerWidth >= 768 && this.isMobileFilterOpen()) {
            this.isMobileFilterOpen.set(false);
        }
    }

    constructor(
        private router: Router,
        private route: ActivatedRoute,
        private productService: ProductService,
        public cartService: CartService,
        public categoryService: CategoryService,
        private titleService: Title,
        private metaService: Meta,
        @Inject(PLATFORM_ID) private platformId: Object
    ) { }

    ngOnInit() {
        if (isPlatformBrowser(this.platformId)) {
            window.scrollTo({ top: 0, behavior: 'instant' });
        }

        // Debounce search input to avoid querying on every keystroke
        this.searchSubscription = this.searchSubject.pipe(
            debounceTime(350),
            distinctUntilChanged()
        ).subscribe(() => {
            this.syncQueryParams();
            this.fetchProducts();
        });

        this.route.queryParams.subscribe(params => {
            const parsedFirst = Number.parseInt(params['first'] || '0', 10);
            this.first.set(Number.isFinite(parsedFirst) && parsedFirst > 0 ? parsedFirst : 0);
            this.filterType.set(params['filter'] || null);
            this.searchQuery.set(params['q'] || '');
            this.selectedCategoryId.set(params['category'] || null);
            this.selectedPriceRange.set(params['price'] || 'all');
            this.selectedAvailability.set(params['availability'] === 'in_stock' ? 'in_stock' : 'all');
            this.sortOrder.set(params['sort'] || 'newest');
            this.updateSeo();
            if (!this.lastFetchedKey || this.getFilterKey() !== this.lastFetchedKey) {
                this.fetchProducts();
            }
        });
    }

    ngOnDestroy() {
        this.searchSubscription?.unsubscribe();
    }

    onSearchInput(text: string) {
        this.first.set(0);
        this.searchQuery.set(text);
        this.searchSubject.next(text);
    }

    onCategoryChange(catId: string | null) {
        this.first.set(0);
        this.selectedCategoryId.set(catId);
        this.syncQueryParams();
        this.fetchProducts();
    }

    onSortChange(sort: string) {
        this.first.set(0);
        this.sortOrder.set(sort);
        this.syncQueryParams();
        this.fetchProducts();
    }

    onPriceRangeChange(range: string) {
        this.first.set(0);
        this.selectedPriceRange.set(range);
        this.syncQueryParams();
        this.fetchProducts();
    }

    isCategorySelected(catId: any): boolean {
        if (!catId && !this.selectedCategoryId()) return true;
        return String(this.selectedCategoryId()) === String(catId);
    }

    setAvailability(avail: any) {
        this.first.set(0);
        this.selectedAvailability.set(avail as 'all' | 'in_stock');
        this.syncQueryParams();
        this.fetchProducts();
    }

    private getPriceBounds(): { min?: number; max?: number } {
        const range = this.selectedPriceRange();
        switch (range) {
            case 'under-300': return { max: 300 };
            case '300-600': return { min: 300, max: 600 };
            case '600-1000': return { min: 600, max: 1000 };
            case '1000-2000': return { min: 1000, max: 2000 };
            case '2000-above': return { min: 2000 };
            default: return {};
        }
    }

    fetchProducts() {
        this.lastFetchedKey = this.getFilterKey();
        this.loading.set(true);

        const filter = this.filterType();
        if (filter === 'hot-deals') {
            this.productService.getHotDeals(false, 'card').subscribe({
                next: (items) => {
                    this.applyClientSideFilters(items);
                    this.loading.set(false);
                },
                error: (err) => {
                    console.error('Error fetching hot deals:', err);
                    this.loading.set(false);
                }
            });
            return;
        }

        if (filter === 'best-selling') {
            this.productService.getBestSellers(false, 'card').subscribe({
                next: (items) => {
                    this.applyClientSideFilters(items);
                    this.loading.set(false);
                },
                error: (err) => {
                    console.error('Error fetching best sellers:', err);
                    this.loading.set(false);
                }
            });
            return;
        }

        const priceBounds = this.getPriceBounds();
        const inStockFilter = this.selectedAvailability() === 'in_stock' ? true : undefined;

        const options: ProductQueryOptions = {
            skip: this.first(),
            limit: this.rows(),
            q: this.searchQuery() || undefined,
            categoryId: this.selectedCategoryId() || undefined,
            minPrice: priceBounds.min,
            maxPrice: priceBounds.max,
            inStock: inStockFilter,
            sort: this.sortOrder(),
            view: 'card'
        };

        this.productService.getProductsWithCount(options, 'card').subscribe({
            next: (res) => {
                this.products.set(res.items);
                this.totalCount.set(res.total);
                this.loading.set(false);
            },
            error: (err) => {
                console.error('Error fetching catalog products:', err);
                this.loading.set(false);
            }
        });
    }

    private applyClientSideFilters(items: Product[]) {
        let filtered = [...items];
        if (this.searchQuery()) {
            const q = this.searchQuery().toLowerCase().trim();
            filtered = filtered.filter(p => p.name.toLowerCase().includes(q));
        }
        if (this.selectedCategoryId()) {
            filtered = filtered.filter(p => String(p.categoryId) === String(this.selectedCategoryId()));
        }
        if (this.selectedAvailability() === 'in_stock') {
            filtered = filtered.filter(p => p.isInStock);
        }

        const priceBounds = this.getPriceBounds();
        if (priceBounds.min !== undefined) {
            filtered = filtered.filter(p => (p.effective_price ?? p.price) >= priceBounds.min!);
        }
        if (priceBounds.max !== undefined) {
            filtered = filtered.filter(p => (p.effective_price ?? p.price) <= priceBounds.max!);
        }

        const sort = this.sortOrder();
        if (sort === 'price_asc') {
            filtered.sort((a, b) => (a.effective_price ?? a.price) - (b.effective_price ?? b.price));
        } else if (sort === 'price_desc') {
            filtered.sort((a, b) => (b.effective_price ?? b.price) - (a.effective_price ?? a.price));
        } else if (sort === 'name') {
            filtered.sort((a, b) => a.name.localeCompare(b.name));
        }

        this.totalCount.set(filtered.length);
        const paged = filtered.slice(this.first(), this.first() + this.rows());
        this.products.set(paged);
    }

    updateSeo() {
        const filter = this.filterType();
        if (filter === 'hot-deals') {
            this.titleService.setTitle('Hot Deals | Karukolpo');
            this.metaService.updateTag({ name: 'description', content: 'Explore our hot deals and special offers on authentic Bangladeshi handcrafted items.' });
        } else if (filter === 'best-selling') {
            this.titleService.setTitle('Best Selling | Karukolpo');
            this.metaService.updateTag({ name: 'description', content: 'Shop our best-selling authentic Bangladeshi handcrafted items.' });
        } else {
            this.titleService.setTitle('All Products | Karukolpo');
            this.metaService.updateTag({ name: 'description', content: 'Explore our complete collection of authentic Bangladeshi handicrafts, terracotta and traditional pieces.' });
        }
    }

    getPageTitle(): string {
        const filter = this.filterType();
        if (filter === 'hot-deals') return 'Hot Deals';
        if (filter === 'best-selling') return 'Best Selling';
        return 'All Products';
    }

    showProductDetails(product: Product) {
        const catId = this.selectedCategoryId();
        let catSlug: string | undefined;
        const cats = this.categories();
        if (catId && catId !== 'uncategorized') {
            const cat = cats.find(c => String(c.id) === String(catId) || String(c.slug).toLowerCase() === String(catId).toLowerCase());
            catSlug = cat ? (cat.slug || String(cat.id)) : String(catId);
        }

        // When navigating from All Collections without a category filter, tag ?from=all-collections
        const queryParams: any = catSlug ? { category: catSlug } : { from: 'all-collections' };

        this.router.navigate(['/products', product.slug || product.id], {
            queryParams
        });
    }

    quickAddToCart(product: Product, event?: Event) {
        if (event) event.stopPropagation();
        if (this.isOutOfStock(product)) return;
        this.cartService.addToCart(product);
    }

    isOutOfStock(product: Product): boolean {
        return !product.isInStock;
    }

    openMobileFilters() {
        this.draftCategoryId.set(this.selectedCategoryId());
        this.draftPriceRange.set(this.selectedPriceRange());
        this.draftAvailability.set(this.selectedAvailability());
        this.draftSortOrder.set(this.sortOrder());
        this.isMobileFilterOpen.set(true);
    }

    resetDraftFilters() {
        this.draftCategoryId.set(null);
        this.draftPriceRange.set('all');
        this.draftAvailability.set('all');
        this.draftSortOrder.set('newest');
    }

    applyMobileFilters() {
        this.first.set(0);
        this.selectedCategoryId.set(this.draftCategoryId());
        this.selectedPriceRange.set(this.draftPriceRange());
        this.selectedAvailability.set(this.draftAvailability());
        this.sortOrder.set(this.draftSortOrder());
        this.isMobileFilterOpen.set(false);
        this.syncQueryParams();
        this.fetchProducts();
        if (isPlatformBrowser(this.platformId)) {
            setTimeout(() => {
                this.filterTriggerBtn?.nativeElement?.focus();
            }, 50);
        }
    }

    onFilterDrawerHide() {
        this.isMobileFilterOpen.set(false);
        if (isPlatformBrowser(this.platformId)) {
            setTimeout(() => {
                this.filterTriggerBtn?.nativeElement?.focus();
            }, 50);
        }
    }

    onPageChange(event: any) {
        this.first.set(event.first);
        this.rows.set(event.rows);
        this.syncQueryParams();
        this.fetchProducts();
        if (isPlatformBrowser(this.platformId)) {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    }

    clearFilters() {
        this.first.set(0);
        this.searchQuery.set('');
        this.selectedCategoryId.set(null);
        this.sortOrder.set('newest');
        this.selectedAvailability.set('all');
        this.selectedPriceRange.set('all');
        this.resetDraftFilters();
        this.syncQueryParams();
        this.fetchProducts();
    }

    private getFilterKey(): string {
        return JSON.stringify([
            this.filterType(),
            this.searchQuery(),
            this.selectedCategoryId(),
            this.selectedPriceRange(),
            this.selectedAvailability(),
            this.sortOrder(),
            this.first()
        ]);
    }

    private syncQueryParams(): void {
        const queryParams: Record<string, string | null> = {
            filter: this.filterType() || null,
            q: this.searchQuery().trim() || null,
            category: this.selectedCategoryId() || null,
            price: this.selectedPriceRange() !== 'all' ? this.selectedPriceRange() : null,
            availability: this.selectedAvailability() !== 'all' ? this.selectedAvailability() : null,
            sort: this.sortOrder() !== 'newest' ? this.sortOrder() : null,
            first: this.first() > 0 ? String(this.first()) : null
        };
        this.router.navigate([], {
            relativeTo: this.route,
            queryParams,
            replaceUrl: true
        });
    }
}
