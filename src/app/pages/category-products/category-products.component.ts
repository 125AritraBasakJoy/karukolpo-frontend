import { Component, OnInit, signal, computed, ChangeDetectionStrategy, DestroyRef, Inject, PLATFORM_ID, inject } from '@angular/core';
import { CommonModule, isPlatformBrowser } from '@angular/common';
import { Title, Meta } from '@angular/platform-browser';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Subject, takeUntil } from 'rxjs';
import { CategoryService } from '../../core/services/category/category.service';
import { ProductService } from '../../core/services/product/product.service';
import { CartService } from '../../core/services/cart/cart.service';
import { Product } from '../../models/product.model';
import { Category } from '../../models/category.model';
import { ButtonModule } from 'primeng/button';
import { SkeletonModule } from 'primeng/skeleton';
import { ToastModule } from 'primeng/toast';
import { SelectModule } from 'primeng/select';
import { DrawerModule } from 'primeng/drawer';
import { PaginatorModule } from 'primeng/paginator';
import { ProductCardComponent } from '../../components/product-card/product-card.component';
import { NotFoundComponent } from '../not-found/not-found.component';

/** The list of categories starts with examples whose ids are not real. */
const REAL_ID = /^[0-9a-f]{8}-/i;

@Component({
    selector: 'app-category-products',
    standalone: true,
    imports: [
        CommonModule,
        FormsModule,
        ButtonModule,
        SkeletonModule,
        ToastModule,
        SelectModule,
        DrawerModule,
        PaginatorModule,
        RouterLink,
        ProductCardComponent,
        NotFoundComponent
    ],
    templateUrl: './category-products.component.html',
    styleUrls: ['./category-products.component.scss'],
    changeDetection: ChangeDetectionStrategy.OnPush
})
export class CategoryProductsComponent implements OnInit {
    category = signal<Category | null>(null);
    rawProducts = signal<Product[]>([]);
    loading = signal<boolean>(true);
    notFound = signal<boolean>(false);
    loadError = signal<boolean>(false);
    private lastCategoryId = '';
    /** Fires when another category is opened or the page is left: an answer that is late must not be shown. */
    private readonly left$ = new Subject<void>();
    private readonly destroyRef = inject(DestroyRef);

    // Search & Filter signals
    searchQuery = signal<string>('');
    selectedPriceRange = signal<string>('all');
    selectedAvailability = signal<'all' | 'in_stock'>('all');
    sortOrder = signal<string>('featured');

    // Pagination signals
    first = signal<number>(0);
    rows = signal<number>(12);

    // Categories
    categories = this.categoryService.categories;

    // Mobile right-drawer state
    isMobileFilterOpen = signal<boolean>(false);
    draftCategoryId = signal<string | null>(null);
    draftPriceRange = signal<string>('all');
    draftAvailability = signal<'all' | 'in_stock'>('all');
    draftSortOrder = signal<string>('featured');

    activeDrawerFilterCount = computed(() => {
        let count = 0;
        if (this.selectedPriceRange() !== 'all') count++;
        if (this.selectedAvailability() !== 'all') count++;
        if (this.sortOrder() !== 'featured') count++;
        return count;
    });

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

    sortOptions = [
        { label: 'Featured / Recommended', value: 'featured' },
        { label: 'Price: Low to High', value: 'price_asc' },
        { label: 'Price: High to Low', value: 'price_desc' },
        { label: 'Newest Arrivals', value: 'newest' }
    ];

    hasActiveFilters = computed(() => {
        return !!(
            this.searchQuery() ||
            this.selectedPriceRange() !== 'all' ||
            this.selectedAvailability() !== 'all' ||
            this.sortOrder() !== 'featured'
        );
    });

    // Filtered and sorted products
    filteredProducts = computed(() => {
        let items = [...this.rawProducts()];
        const q = this.searchQuery().toLowerCase().trim();

        if (q) {
            items = items.filter(p =>
                p.name.toLowerCase().includes(q) ||
                (p.description && p.description.toLowerCase().includes(q))
            );
        }

        const priceRange = this.selectedPriceRange();
        if (priceRange !== 'all') {
            items = items.filter(p => {
                const price = p.effective_price || p.price;
                if (priceRange === 'under-300') return price < 300;
                if (priceRange === '300-600') return price >= 300 && price <= 600;
                if (priceRange === '600-1000') return price >= 600 && price <= 1000;
                if (priceRange === '1000-2000') return price >= 1000 && price <= 2000;
                if (priceRange === '2000-above') return price > 2000;
                return true;
            });
        }

        if (this.selectedAvailability() === 'in_stock') {
            items = items.filter(p => p.isInStock);
        }

        const sort = this.sortOrder();
        if (sort === 'price_asc') {
            items.sort((a, b) => (a.effective_price || a.price) - (b.effective_price || b.price));
        } else if (sort === 'price_desc') {
            items.sort((a, b) => (b.effective_price || b.price) - (a.effective_price || a.price));
        } else if (sort === 'newest') {
            items.sort((a, b) => ((b as any).created_at ? new Date((b as any).created_at).getTime() - new Date((a as any).created_at).getTime() : 0));
        }

        return items;
    });

    pagedProducts = computed(() => {
        const items = this.filteredProducts();
        const start = this.first();
        return items.slice(start, start + this.rows());
    });

    constructor(
        private route: ActivatedRoute,
        private router: Router,
        private categoryService: CategoryService,
        private productService: ProductService,
        public cartService: CartService,
        private titleService: Title,
        private metaService: Meta,
        @Inject(PLATFORM_ID) private platformId: Object
    ) { }

    ngOnInit() {
        this.destroyRef.onDestroy(() => this.left$.next());

        this.route.queryParams.subscribe(params => {
            const parsedFirst = Number.parseInt(params['first'] || '0', 10);
            this.first.set(Number.isFinite(parsedFirst) && parsedFirst > 0 ? parsedFirst : 0);
            this.searchQuery.set(params['q'] || '');
            this.selectedPriceRange.set(params['price'] || 'all');
            this.selectedAvailability.set(params['availability'] === 'in_stock' ? 'in_stock' : 'all');
            this.sortOrder.set(params['sort'] || 'featured');
        });

        this.route.params.subscribe(params => {
            const id = params['id'];
            if (id) {
                if (this.lastCategoryId && this.lastCategoryId !== id) {
                    this.first.set(0);
                }
                if (isPlatformBrowser(this.platformId)) {
                    window.scrollTo({ top: 0, behavior: 'instant' });
                }
                this.loadCategoryAndProducts(id);
            }
        });
    }

    loadCategoryAndProducts(id: string) {
        this.loading.set(true);
        this.notFound.set(false);
        this.loadError.set(false);
        this.lastCategoryId = id;
        this.left$.next();

        // The products need the id of the category, which the list of categories knows already. Its answer
        // below still decides whether the category exists and what its address is.
        const known = this.categoryService.categories().find(c => REAL_ID.test(c.id) && (c.slug === id || c.id === id));
        if (known) {
            this.category.set(known);
            this.fetchProductsSeparately(known.id);
        }

        this.categoryService.getCategoryById(id).pipe(takeUntil(this.left$)).subscribe({
            next: (cat) => {
                if (cat) {
                    this.category.set(cat);
                    this.updateSeo(cat);

                    if (cat.slug && id !== cat.slug) {
                        this.router.navigate(['/category', cat.slug], {
                            replaceUrl: true,
                            queryParamsHandling: 'preserve'
                        });
                    }

                    if (cat.products && cat.products.length > 0) {
                        this.rawProducts.set(cat.products);
                        this.loading.set(false);
                    } else if (cat.id && cat.id === known?.id) {
                        return; // asked for already
                    } else if (cat.id) {
                        this.fetchProductsSeparately(cat.id);
                    } else {
                        this.rawProducts.set([]);
                        this.loading.set(false);
                    }
                } else {
                    this.notFound.set(true);
                    this.loading.set(false);
                }
            },
            error: (err) => {
                if (err?.status === 404) {
                    this.loading.set(false);
                    this.notFound.set(true);
                } else if (!known) {
                    this.loading.set(false);
                    this.loadError.set(true);
                }
            }
        });
    }

    retryLoad(): void {
        if (this.lastCategoryId) {
            this.loadCategoryAndProducts(this.lastCategoryId);
        }
    }

    private fetchProductsSeparately(id: string) {
        this.categoryService.getProductsByCategory(id).pipe(takeUntil(this.left$)).subscribe({
            next: (products) => {
                this.rawProducts.set(products || []);
                this.loading.set(false);
            },
            error: (err) => {
                console.error('Error fetching category products', err);
                this.loading.set(false);
            }
        });
    }

    updateSeo(category: Category) {
        const title = `${category.name} | Karukolpo Handicrafts`;
        this.titleService.setTitle(title);
        this.metaService.updateTag({ name: 'description', content: `Browse authentic handcrafted ${category.name} from Bangladesh.` });
    }

    getCategorySubtitle(): string {
        const cat = this.category();
        if (!cat) return 'Discover authentic handmade treasures rooted in Bangladeshi heritage.';
        const name = cat.name.toLowerCase();
        if (name.includes('protima') || name.includes('প্রতিমা') || name.includes('idol')) {
            return 'Sacred forms, handcrafted with devotion. Discover idols of Durga, Ganesh, and deities shaped from clay, bronze, and stone.';
        }
        if (name.includes('clay') || name.includes('মাটি') || name.includes('terracotta')) {
            return 'Timeless terracotta and earthenware, fired with heritage techniques passed down through generations.';
        }
        if (name.includes('decor') || name.includes('home')) {
            return 'Adorn your living spaces with the warmth of rustic artisanal craftsmanship and tradition.';
        }
        return `Discover our handpicked collection of authentic ${cat.name}, crafted with soul and precision.`;
    }

    onSearchInput(val: string) {
        this.first.set(0);
        this.searchQuery.set(val);
        this.syncQueryParams();
    }

    onPriceRangeChange(val: string) {
        this.first.set(0);
        this.selectedPriceRange.set(val);
        this.syncQueryParams();
    }

    onSortChange(val: string) {
        this.first.set(0);
        this.sortOrder.set(val);
        this.syncQueryParams();
    }

    setAvailability(avail: any) {
        this.first.set(0);
        this.selectedAvailability.set(avail as 'all' | 'in_stock');
        this.syncQueryParams();
    }

    isCategorySelected(catId: any): boolean {
        const currentCat = this.category();
        if (!currentCat) return false;
        return String(currentCat.id) === String(catId);
    }

    clearFilters() {
        this.first.set(0);
        this.searchQuery.set('');
        this.selectedPriceRange.set('all');
        this.selectedAvailability.set('all');
        this.sortOrder.set('featured');
        this.draftPriceRange.set('all');
        this.draftAvailability.set('all');
        this.draftSortOrder.set('featured');
        this.syncQueryParams();
    }

    openMobileFilters() {
        const curCat = this.category();
        this.draftCategoryId.set(curCat ? (curCat.id as string) : null);
        this.draftPriceRange.set(this.selectedPriceRange());
        this.draftAvailability.set(this.selectedAvailability());
        this.draftSortOrder.set(this.sortOrder());
        this.isMobileFilterOpen.set(true);
    }

    applyMobileFilters() {
        const targetCatId = this.draftCategoryId();
        const curCat = this.category();

        this.first.set(0);
        this.selectedPriceRange.set(this.draftPriceRange());
        this.selectedAvailability.set(this.draftAvailability());
        this.sortOrder.set(this.draftSortOrder());
        this.isMobileFilterOpen.set(false);

        // If category changed from the dropdown, navigate to that category or all-products
        if (!targetCatId) {
            this.router.navigate(['/all-products']);
        } else if (!curCat || String(curCat.id) !== String(targetCatId)) {
            const targetCat = this.categories().find(c => String(c.id) === String(targetCatId));
            const slug = targetCat ? (targetCat.slug || targetCat.id) : targetCatId;
            this.router.navigate(['/category', slug]);
        } else {
            this.syncQueryParams();
        }
    }

    resetDraftFilters() {
        const curCat = this.category();
        this.draftCategoryId.set(curCat ? (curCat.id as string) : null);
        this.draftPriceRange.set('all');
        this.draftAvailability.set('all');
        this.draftSortOrder.set('featured');
    }

    onFilterDrawerHide() {
        this.isMobileFilterOpen.set(false);
    }

    onPageChange(event: any) {
        this.first.set(event.first);
        this.rows.set(event.rows);
        this.syncQueryParams();
        if (isPlatformBrowser(this.platformId)) {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }
    }

    private syncQueryParams(): void {
        const queryParams: Record<string, string | null> = {
            q: this.searchQuery().trim() || null,
            price: this.selectedPriceRange() !== 'all' ? this.selectedPriceRange() : null,
            availability: this.selectedAvailability() !== 'all' ? this.selectedAvailability() : null,
            sort: this.sortOrder() !== 'featured' ? this.sortOrder() : null,
            first: this.first() > 0 ? String(this.first()) : null
        };
        this.router.navigate([], {
            relativeTo: this.route,
            queryParams,
            replaceUrl: true
        });
    }

    showProductDetails(product: Product) {
        const cat = this.category();
        this.router.navigate(['/products', product.slug || product.id], {
            queryParams: cat ? { category: cat.slug || cat.id } : undefined
        });
    }

    quickAddToCart(event: Event, product: Product) {
        event.stopPropagation();
        if (this.isOutOfStock(product)) return;
        this.cartService.addToCart(product);
    }

    onCardAddToCart(product: Product) {
        if (this.isOutOfStock(product)) return;
        this.cartService.addToCart(product);
    }

    isOutOfStock(product: Product): boolean {
        return !product.isInStock;
    }
}
