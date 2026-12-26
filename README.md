# Karukolpo Frontend

Karukolpo is a premium E-commerce platform dedicated to showcasing and selling exquisite handcrafted goods. This Angular-based frontend application provides a seamless experience for both customers and administrators, combining modern aesthetics with robust management tools.

## 🌟 Key Features

### 🛍️ Customer Storefront
- **Dynamic Home Page**: Curated hero sections, hot deals, best sellers, and seasonal categories with critical-CSS static shell for fast LCP.
- **Product Catalog & Bundles**: Advanced filtering, search, category browsing, product details, and interactive **Combos / Mix-and-Match Bundle Picker**.
- **Seamless Cart & Checkout**: Real-time cart and combo management, coupon/discount quoting, COD & bKash payment flows, and local storage persistence.
- **Order Tracking & Invoices**: Real-time order status tracking, A4 PDF receipts, and bKash transaction resubmission.
- **Marketing & Notices**: Site-wide announcement banners/modals, targeted offers with countdowns, journey/visit analytics, and idle-loaded GA4/GTM tracking.
- **PWA & Maintenance Mode**: Installable PWA with service worker version checks and automatic maintenance-mode routing.

### 🛡️ Admin Portal
- **Analytics & AI Chatbot**: Interactive Chart.js dashboards (overview, sales, customers, inventory, traffic, funnel) and a voice-enabled **Admin AI Chatbot** for quick business queries.
- **Product, Combo & Category Management**: Full CRUD with Quill rich text, image optimization/resizing, pinned products, and a multi-step **Combo Wizard**.
- **Inventory & Out-Sales POS**: Real-time stock management, barcode generation (`JsBarcode`), and an **Out-Sales** POS flow for offline/social orders.
- **Order Fulfillment & Thermal Printing**: Order lifecycle management, manual payment/refund ledger, CSV export, A4 PDF invoices, and **58mm Thermal Receipt** printing via browser or **Bluetooth / USB / Serial ESC/POS** printers.
- **Storefront Controls**: Hot Deals, Best Sellers, Landing Page config, Site Notices, and Maintenance Mode toggles.

## 🏢 Frontend Architecture

```mermaid
flowchart LR
    subgraph Client["Presentation Layer (Zoneless Angular 20)"]
        direction TB
        Storefront["Storefront Pages (11)\nHome, Catalog, Product Details, Combos,\nCart, Track Order, About, Maintenance, 404"]
        Admin["Admin Portal (16)\nDashboard, Analytics, Chatbot, Orders, Out-Sales,\nInventory, Products, Combos, Categories, Settings"]
        Shared["Shared Components (14)\nHeader, Footer, Cards, BundlePicker, Invoice,\nThermalInvoice, SiteNotice, TargetedOffer"]
        Storefront --> Shared
        Admin --> Shared
    end

    subgraph Core["Core Layer (Guards, Interceptors & Services)"]
        direction TB
        Guards["Route Guards\nmaintenanceGuard, authGuard"]
        Services["Domain & Infra Services (24)\nAuth, Product, Category, Combo, Cart, Order,\nPayment, OutSales, Analytics, BluetoothPrinter,\nSiteNotice, Offers, Tracking/Gtag, Theme, PWA"]
        Interceptors["HTTP Interceptor Chain\nbaseUrl -> loading -> auth -> deviceId -> maintenance"]
        Guards --> Services
        Services --> Interceptors
    end

    subgraph Edge["Proxy, Hosting & External Integrations"]
        direction TB
        Proxy["Caddy (:4200) / Netlify / Docker\nSPA Static + /api/* Reverse Proxy"]
        Backend["Backend REST API\n(:8000 / api.karukolpocrafts.com)"]
        Ext["Browser & 3rd-Party APIs\nPrimeNG v19, AG Grid, Chart.js, jsPDF,\nJsBarcode, Quill, Web Bluetooth/USB, GA4/GTM"]
        Proxy --> Backend
    end

    Client --> Core
    Interceptors --> Proxy
    Core --> Ext
```

| Layer | Location | Responsibility |
| :--- | :--- | :--- |
| **Presentation** | `src/app/pages/`, `src/app/components/` | Standalone zoneless components for Customer Storefront (`maintenanceGuard`) and Admin Portal (`authGuard`), plus 14 reusable UI/printing components. |
| **Core Services** | `src/app/core/services/` | Signal-based state, API clients (`*.api.ts`), cart/combo quoting, JWT refresh with `navigator.locks`, ESC/POS Bluetooth/USB printing, and analytics. |
| **HTTP Pipeline** | `src/app/core/interceptors/` | Functional interceptors: `baseUrlInterceptor` → `loadingInterceptor` → `authInterceptor` → `deviceIdInterceptor` → `maintenanceInterceptor`. |
| **Models & Utils** | `src/app/models/`, `src/app/utils/`, `src/app/core/utils/` | Typed domain models, client-side image downscaling, device ID generation, and HTML sanitization (`SafeHtmlPipe` + DOMPurify). |
| **Edge & Proxy** | `Caddyfile`, `Caddyfile.prod`, `netlify.toml` | Same-origin `/api/*` reverse proxy on `:4200` (local LAN & Docker) and Netlify SPA/CSP headers in production. |

## 🛠️ Technologies Used

- **Framework**: [Angular 20](https://angular.dev/) (Standalone Components, Signals, Zoneless Change Detection, PWA Service Worker)
- **UI & Styling**: [PrimeNG v19](https://primeng.org/) (`@primeuix/themes/lara`), [PrimeFlex](https://primeflex.org/), [PrimeIcons](https://primeng.org/icons)
- **Data Grids & Charts**: [AG Grid](https://www.ag-grid.com/) & [Chart.js](https://www.chartjs.org/)
- **Rich Text & Sanitization**: [Quill](https://quilljs.com/) & DOMPurify
- **Invoices, PDF & Printing**: [jsPDF](https://github.com/parallax/jsPDF), [jsPDF-AutoTable](https://github.com/simonbengtsson/jspdf-autotable), [html2canvas](https://html2canvas.hertzen.com/), [JsBarcode](https://lindell.me/JsBarcode/), Web Bluetooth / WebUSB / Web Serial (ESC/POS)
- **State & Async**: [RxJS](https://rxjs.dev/) & Angular Signals
- **Analytics**: Google Analytics 4 (`GtagService`) & Google Tag Manager (`GTM-KRCVFWG2`)
- **Tooling, Proxy & QA**: Caddy, Docker, Karma + Jasmine (100% per-file coverage), Playwright E2E, ESLint (`angular-eslint`), Husky

## 🚀 Getting Started

### Option A: Local Development (No Docker Required)

#### Prerequisites
- **Node.js 20.x**: [Download and install Node.js](https://nodejs.org/)
- **Caddy** (for local-IP reverse proxy & `/api` routing on port `4200`):
  - **Ubuntu/Debian:** `sudo apt install -y caddy`
  - **macOS:** `brew install caddy`
  - **Windows:** `winget install CaddyServer.Caddy`
- **Google Chrome / Chromium** (only needed to run Karma unit tests locally)

#### Installation
1. Clone the repository:
   ```bash
   git clone https://github.com/125AritraBasakJoy/karukolpo-frontend.git
   cd karukolpo-frontend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
   > **Note**: `.npmrc` includes `legacy-peer-deps=true` for Angular 20 + PrimeNG peer dependencies. For a clean lockfile install, run `npm ci --legacy-peer-deps`.

#### Running the Dev Server
```bash
npm start
```
This runs `scripts/dev-caddy.mjs`, which starts `ng serve` internally on `127.0.0.1:4201`, launches **Caddy** on `:4200` (`0.0.0.0:4200`), and prints both URLs:
- **Local:** `http://localhost:4200`
- **Network (LAN):** `http://<your-local-ip>:4200`

All `/api/*` requests are proxied same-origin to `localhost:8000` (no CORS issues on LAN). To point to a backend on another host/port:
```bash
export BACKEND_URL=192.168.0.203:8000
npm start
```
*(Fallback without Caddy: `npm run start:ng`)*

Access the [**🚀 Admin Portal**](http://localhost:4200/admin) for management tasks.

---

### Option B: Docker (No Node or Caddy Required)
If you want to preview or self-host the optimized build:
```bash
# First time (or after code changes): builds with BuildKit cache and starts on :4200
npm run docker:build

# Subsequent runs (starts in <1s without rebuilding):
npm run docker:up
# OR directly:
docker compose up
```
- Uses the `docker` Angular configuration (`baseUrl: '/api'`), so Caddy (`Caddyfile.prod`) proxies `/api/*` to `BACKEND_URL` (defaults to `host.docker.internal:8000`).
- Prints both `http://localhost:4200` and `http://<your-local-ip>:4200` (and binds `0.0.0.0:4200`).
- To build a Docker image pointing directly to the live production API (`https://api.karukolpocrafts.com`):
  ```bash
  docker build --build-arg BUILD_CONFIG=production -t karukolpo-frontend:live .
  ```
> **Tip:** If you previously opened a `production` build on `localhost:4200`, press `Ctrl+Shift+R` (or unregister the old Service Worker in DevTools) once so the browser loads the `/api` build.

---

## 📦 Build & Deployment

To build for production:
```bash
npm run build -- --configuration production
```
Artifacts will be in `dist/karukolpo-frontend/browser` (deployed on Netlify via `netlify.toml` or self-hosted with `Caddyfile.prod`).

## 🧪 Testing & Quality Gates

- **TypeScript typecheck:**
  ```bash
  npm run typecheck
  ```
- **ESLint:**
  ```bash
  npm run lint
  ```
- **Unit tests (watch mode):**
  ```bash
  npm test
  ```
- **CI test suite & 100% coverage gate:**
  ```bash
  npm run test:ci
  ```
  > **Strict 100% Coverage**: `karma.conf.js` and `scripts/check-coverage.mjs` enforce **100% Statements, Branches, Functions, and Lines** globally and **per file** (any file below `100%` fails the build).

A Husky pre-push hook (`.husky/pre-push`) automatically runs `npm run typecheck && npm run lint` before pushing.

## 🔄 CI/CD Pipeline

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs four jobs on pushes and pull requests:
1. **`quality`**: TypeScript typecheck (`npm run typecheck`), strict ESLint (`npm run lint:strict`, 0 warnings), and `npm audit --audit-level=high --omit=dev`.
2. **`test-and-coverage`**: Karma `ChromeHeadlessCI` + 100% per-file coverage gate, HTML coverage artifact, `$GITHUB_STEP_SUMMARY` dashboard, and sticky PR coverage comment.
3. **`build`**: Production bundle build, bundle size summary, and `dist` artifact upload.
4. **`e2e`**: Playwright Chromium smoke tests (`npm run test:e2e`) against the built `dist/` bundle.

## 📄 License
This project is proprietary and for internal use only.
