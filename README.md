# Karukolpo Frontend

Karukolpo is a premium E-commerce platform dedicated to showcasing and selling exquisite handcrafted goods. This Angular-based frontend application provides a seamless experience for both customers and administrators, combining modern aesthetics with robust management tools.

## 🌟 Key Features

### 🛍️ Customer Storefront
- **Dynamic Home Page**: Featuring curated hero sections, featured products, and seasonal categories.
- **Product Catalog**: Advanced filtering and search capabilities to explore handcrafted items.
- **Seamless Cart Experience**: Real-time cart management with local storage persistence.
- **Order Tracking**: Real-time status updates for placed orders.
- **Responsive Design**: Optimized for mobile, tablet, and desktop viewing.

### 🛡️ Admin Portal
- **Management Dashboard**: Visualized sales data and order statistics using Chart.js.
- **Product & Category Management**: Full CRUD operations for products and categories.
- **Inventory Tracking**: Real-time stock management with barcode generation (JsBarcode).
- **Order Fulfillment**: Complete order lifecycle management from pending to delivered.
- **Reporting Tools**: Export sales and inventory data to Excel (XLSX) or download invoices as PDF (jsPDF).
- **Maintenance Control**: Toggle site-wide maintenance mode for scheduled updates.

## 🏢 Frontend Architecture

<img width="1024" height="559" alt="image" src="https://github.com/user-attachments/assets/bb81bfac-80df-461b-928b-78bfaf5618c6" />

## 🛠️ Technologies Used

- **Framework**: [Angular 20+](https://angular.io/)
- **UI Components**: [PrimeNG](https://primeng.org/) & [PrimeFlex](https://primeflex.org/)
- **Data Grids**: [AG Grid](https://www.ag-grid.com/) for high-performance data handling.
- **Visualization**: [Chart.js](https://www.chartjs.org/) for business insights.
- **Reporting**:
  - [XLSX](https://github.com/SheetJS/sheetjs) for spreadsheet exports.
  - [jsPDF](https://github.com/parallax/jsPDF) and [jsPDF-AutoTable](https://github.com/simonbengtsson/jspdf-autotable) for PDF generation.
- **Utilities**: [RxJS](https://rxjs.dev/) for reactive state management.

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
- > **Tip:** If you previously opened a `production` build on `localhost:4200`, press `Ctrl+Shift+R` (or unregister the old Service Worker in DevTools) once so the browser loads the `/api` build.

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

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) runs three jobs on pushes and pull requests:
1. **`quality`**: TypeScript typecheck, ESLint, and `npm audit` security summary.
2. **`test-and-coverage`**: Karma `ChromeHeadlessCI` + 100% per-file coverage gate, HTML coverage artifact, `$GITHUB_STEP_SUMMARY` dashboard, and sticky PR coverage comment.
3. **`build`**: Production bundle build, bundle size summary, and `dist` artifact upload.

## 📄 License
This project is proprietary and for internal use only.
