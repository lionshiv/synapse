# SYNAPSE — Local Commerce Discovery Network

> **A real-time local commerce network connecting nearby shoppers with in-stock retail inventory.**  
> Built with Next.js (App Router), TypeScript, PostgreSQL, Prisma, Mantine UI, and TanStack React Query.

---

## 1. What is Synapse?

**Synapse** is a prototype local commerce discovery network. It bridges the gap between digital shoppers and local brick-and-mortar stores. Instead of waiting days for e-commerce deliveries or driving store-to-store hoping an item is on the shelf, customers can search for a product and discover exactly which neighborhood retailers currently have it in stock.

---

## 2. The Problem Synapse Solves

1. **Inventory Blindness for Shoppers**: Customers needing a product immediately (e.g. a phone charger, HDMI cable, or wireless mouse) have no way of knowing whether a nearby shop has it in stock without physically visiting or calling multiple stores.
2. **Local Retailer Disadvantage**: Small and medium retailers lose business to giant e-commerce platforms simply because their live inventory is invisible to local online shoppers.
3. **Disconnected Systems**: Traditional POS billing systems in stores are siloed; sales made at the cash register do not reflect on customer discovery channels, leading to out-of-stock disappointments.

---

## 3. What the Current Prototype Does

Synapse connects customer product discovery and in-store retailer operations to a **single source of truth in PostgreSQL**:
- **Customer Side**: Search products, view real-time store stock, add items to a single-store cart, simulate checkout, place a pickup order, and track live order progress (`PENDING` → `ACCEPTED` → `READY` → `COMPLETED`).
- **Retailer Operations**: Incoming pickup order dashboard with 1-click status transitions, POS billing terminal for walk-in counter sales, and full inventory management with stock adjustments.
- **Unified Live Inventory**: Both customer pickup orders and in-store POS bills decrement the **same database stock**. Updates sync across phone and laptop screens in real time.
- **Prototype Demand Intelligence**: Deterministic sales volume calculation based on completed orders and POS bills, generating clear demand signals (`🔥 High Demand`, `⚡ Moderate Demand`, `Low Demand`, or `No signal yet`).

---

## 4. Landing Page Routing & Authentication Layout

- **Root Landing (`/`)**: Navigating to `http://localhost:3000/` automatically redirects unauthenticated visitors to `/login`. Authenticated users landing on `/` are routed to their role destination (`/search` for Customer, `/retailer/orders` for Retailer, `/supplier` for Supplier, `/manufacturer` for Manufacturer, `/admin` for Admin).
- **Clean Authentication Pages**: Both `/login` and `/signup` render pure authentication forms, cleanly omitting the main application navigation bar.
- **Single-Row Authenticated Header**: The shared `NavigationHeader` renders on a single horizontal row on desktop for all 5 roles (`CUSTOMER`, `RETAILER`, `SUPPLIER`, `MANUFACTURER`, `ADMIN`) using a non-wrapping flex layout with `<Container size="xl">`.

---

## 5. Core Workflows

### A. Customer Discovery, Store Browsing & Purchase Workflow
```
Search Product (e.g. "USB-C Cable") on /search
       │
       ├───> Click Store Name (e.g. "Sharma Electronics")
       │         ↓
       │     Dedicated Store Inventory Page (/store/[retailerId])
       │     - Live store details (name, category, distance, status, address, phone)
       │     - "Search this store..." filter to search inventory within that retailer
       │     - Retailer-specific pricing (Inventory.price taking precedence)
       │     - Stock status: In Stock (with bounds) vs. OUT OF STOCK (disabled)
       │     - Add to Cart directly into existing single-store Cart
       │     - [ ← Back to Search ] navigation button
       │
       └───> Direct Add to Cart from Search Results
                 ↓
Review Cart (/cart) & Proceed to Checkout (/checkout)
       ↓
Place Pay & Pick-up Order (POST /api/orders)
       ↓
Order Created as PENDING (Inventory NOT yet deducted)
       ↓
Auto-Redirected to Live Tracking (/orders/[id])
       ↓
Real-Time Progress Timeline:
[Order Placed] → [Accepted by Store] → [Ready for Pick-up] → [Completed]
```

### B. Retailer Order Fulfillment Workflow
```
Retailer views incoming pickup orders on /retailer/orders
       ↓
Click "Accept Order & Deduct Stock"
       ↓
Server verifies PENDING status & checks stock sufficiency
       ↓
Atomic Prisma Transaction: Decrements Inventory & updates status to ACCEPTED
       ↓
Click "Mark Ready for Pickup" (status: READY)
       ↓
Customer arrives at store counter → Click "Complete Pickup" (status: COMPLETED)
```

### C. Retailer In-Store POS Billing Workflow
```
Retailer opens /retailer/billing
       ↓
Selects products from catalog, sets quantities, reviews total
       ↓
Clicks "Save Bill" (POST /api/bills)
       ↓
Atomic Prisma Transaction: Validates stock, creates Bill & BillItems, decrements Inventory
       ↓
Customer search screen automatically updates to show reduced stock
```

### D. Retailer Inventory Management Workflow
```
Retailer opens /retailer/inventory
       ↓
Reviews KPI summary: Total Products, In Stock, Low Stock, High Demand
       ↓
Searches by product name, SKU, category, or stock status
       ↓
Clicks "Update Stock" → Enters new integer quantity (>= 0)
       ↓
Prisma updates PostgreSQL → React Query invalidates caches
       ↓
Customer search immediately reflects the new stock level
```

### E. Prototype Demand Intelligence
- **Ground Truth**: Sales counts are calculated directly from verified database records:
  $$\text{Total Sales} = \sum (\text{ACCEPTED/READY/COMPLETED Order Items}) + \sum (\text{Bill Items})$$
- **Deterministic Thresholds**:
  - `0 sales`: No demand signal yet
  - `1–3 sales`: Low Demand (Blue badge)
  - `4–7 sales`: ⚡ Moderate Demand (Orange badge)
  - `8+ sales`: 🔥 High Demand (Red badge)
- **Honest Labeling**: Strictly labeled as a deterministic sales counter—**not** machine learning or AI forecasting.

### F. Unified Authentication & Multi-Role System
- **Central Login (`/login`)**: Single login page supporting email, phone, or `admin` credentials with PBKDF2 password verification.
- **Supported Roles**:
  - `CUSTOMER`: Discovery, Cart, Checkout, Order tracking.
  - `RETAILER`: Store Inventory, POS Billing, Order acceptance.
  - `SUPPLIER`: B2B Hub, supplied product linkage, retailer shortage intelligence.
  - `MANUFACTURER`: Factory Hub, manufactured product tracking, production signals.
  - `ADMIN`: Categorized management console across all roles.
- **Session Cookies**: Signed HMAC-SHA256 session tokens in HTTP-only cookies (`synapse_session`).
- **Server Authorization**: Enforced on API routes via `hasRequiredRole` to prevent cross-role data leaks.

### G. Retailer Data Isolation & Mutation Security
- **Authenticated Session as Source of Truth**: All retailer endpoints (`/api/inventory`, `/api/orders`, `/api/bills`) derive retailer identity strictly from the verified server-side session token (`session.retailerId`).
- **Zero Fallback**: Eliminates client-provided query spoofing, hardcoded demo IDs, and `/api/demo` fallbacks for retailer operations. Mismatched query parameters return HTTP 403 Forbidden.
- **Cross-Retailer Mutation Prevention**: Retailers are strictly prohibited from reading, updating, or deleting inventory, pickup orders, or bills belonging to other retailers (enforced with HTTP 403 server-side).
- **Clean State for Fresh Registrations**: Brand-new retailers register with 0 inventory records, 0 customer orders, 0 bills, and ₹0 revenue while preserving all existing retailer catalogs.

---

## 5. Technology Stack

| Layer | Technology | Purpose |
|---|---|---|
| **Framework** | Next.js 16.3.6 (Turbopack) | React App Router framework for fullstack web application |
| **Language** | TypeScript 5 | End-to-end type safety |
| **Database** | PostgreSQL 16 | Relational database engine |
| **ORM** | Prisma 6.19.3 | Type-safe database queries and atomic transactions |
| **State & Polling** | TanStack React Query 5.103 | Server-state caching, automatic 3-second polling, query invalidation |
| **UI Components** | Mantine Core 9.6.2 | Responsive UI system (Cards, Badges, Modals, Tables, Timelines) |
| **Notifications** | Mantine Notifications 9.6.2 | Toast feedback for cart, billing, and order updates |
| **Client State** | React Context + localStorage | Persistent single-store cart state |

---

## 6. Project Structure

```
synapse/
├── app/
│   ├── api/                     # Backend Next.js Route Handlers
│   │   ├── bills/               # POS in-store billing endpoints
│   │   ├── demand/              # Sales-based demand signals endpoint
│   │   ├── demo/                # Demo session credentials provider
│   │   ├── inventory/           # Retailer inventory management endpoints
│   │   │   └── [id]/            # Individual stock update (PATCH)
│   │   ├── orders/              # Customer order placement & listing
│   │   │   └── [id]/            # Order detail & status transitions (PATCH)
│   │   ├── products/            # Global catalog endpoint
│   │   ├── retailers/[id]/      # Retailer details & live stock endpoint
│   │   └── search/              # Customer discovery search with demand signals
│   ├── cart/                    # Customer shopping cart page (/cart)
│   ├── checkout/                # Customer checkout page (/checkout)
│   ├── orders/                  # Customer order history (/orders)
│   │   └── [id]/                # Customer live order tracking (/orders/[id])
│   ├── retailer/
│   │   ├── billing/             # Retailer POS billing terminal (/retailer/billing)
│   │   ├── inventory/           # Retailer stock management (/retailer/inventory)
│   │   └── orders/              # Retailer pickup order dashboard (/retailer/orders)
│   ├── search/                  # Customer product discovery (/search)
│   ├── store/[retailerId]/      # Store pickup page (/store/[retailerId])
│   ├── layout.tsx               # Root layout with NavigationHeader and Providers
│   └── providers.tsx            # MantineProvider, QueryClientProvider, CartProvider
├── components/
│   ├── NavigationHeader.tsx     # Global navbar with role switcher and Cart badge
│   └── SearchExperience.tsx     # Customer discovery search UI
├── docs/
│   └── CODE_GUIDE.md            # Comprehensive student learning guide
├── lib/
│   ├── cart-context.tsx         # Single-store cart context & localStorage sync
│   ├── demand.ts                # Ground-truth demand intelligence calculator
│   ├── http.ts                  # Standardized API error response helper
│   ├── prisma.ts                # PrismaClient singleton
│   └── serializers.ts           # Plain object serializer helper
├── prisma/
│   ├── migrations/              # Database migration SQL files
│   ├── schema.prisma            # Database schema definitions
│   └── seed.ts                  # Repeatable demo baseline seed script
├── scripts/
│   ├── verify_order_flow.ts     # Test: Atomic order acceptance & stock deduction
│   ├── verify_full_flow.ts      # Test: Complete 13-step lifecycle verification
│   ├── verify_cart_and_checkout.ts # Test: Cart, checkout, and stock limits
│   ├── verify_retailer_inventory.ts # Test: Stock updates and inventory management
│   ├── verify_demand_intelligence.ts # Test: Demand signals and calculation
│   └── reset_baseline.ts        # Utility: Restores demo baseline stock
├── AI_HANDOFF.md                # Persistent agent context and system specifications
└── README.md                    # Project documentation (this file)
```

---

## 7. Getting Started from Scratch

### Prerequisites
- **Node.js**: v20 or higher
- **npm**: v10 or higher
- **PostgreSQL**: Local instance running on port `5432`

### Step 1: Clone and Install
```bash
git clone <repository_url>
cd synapse
npm install
```

### Step 2: Configure Environment Variables
Create a `.env` file in the root of the project:
```env
DATABASE_URL="postgresql://postgres:password@localhost:5432/synapse"
```
*(Replace `postgres:password` with your local PostgreSQL credentials).*

### Step 3: Run Database Migrations
Apply the initial migration to create the tables in PostgreSQL:
```bash
npx prisma migrate dev
```
*(Or `npx prisma db push` to synchronize the schema without generating new migrations).*

### Step 4: Seed the Database
Populate the database with the 5 demo stores, 20 products, and baseline inventory:
```bash
npm run prisma:seed
```

### Step 5: Start the Development Server
```bash
npm run dev
```
Open **[http://localhost:3000](http://localhost:3000)** in your browser.

---

## 8. Multi-Role Demo Accounts & Logins

Synapse supports a unified authentication portal at `/login` supporting all five roles:

| Role | Entity / Name | Login ID (Email or Phone) | Password | Target Dashboard |
| :--- | :--- | :--- | :--- | :--- |
| **🛡️ Admin** | System Administrator | `admin` | `admin` | `/admin` |
| **👤 Customer** | Rahul Patil | `rahul@synapse.demo` or `9876543200` | `customer123` | `/search` |
| **👤 Customer** | Priya Sharma | `priya@synapse.demo` or `9876543201` | `customer123` | `/search` |
| **🏪 Retailer** | Sharma Electronics | `sharma@synapse.demo` or `9876543210` | `retailer123` | `/retailer` |
| **🏪 Retailer** | Mobile World | `mobile@synapse.demo` or `9876543211` | `retailer123` | `/retailer` |
| **🚚 Supplier** | Apex Electronics Distribution | `supplier@synapse.demo` or `9876543220` | `supplier123` | `/supplier` |
| **🚚 Supplier** | Marathwada Mobile Wholesale | `wholesale@synapse.demo` or `9876543221` | `supplier123` | `/supplier` |
| **🏭 Manufacturer** | Tata Cables & Hardware Mfg | `manufacturer@synapse.demo` or `9876543230` | `manufacturer123` | `/manufacturer` |
| **🏭 Manufacturer** | Precision Power Technologies | `precision@synapse.demo` or `9876543231` | `manufacturer123` | `/manufacturer` |

*(Quick demo buttons on the `/login` page allow 1-click credential filling).*

---

## 9. Running on a Mobile Phone (Same Wi-Fi Demo)

To demonstrate live customer shopping on a smartphone while managing the store on a laptop:

1. **Start the dev server with LAN network access**:
   ```bash
   npm run dev -- -H 0.0.0.0
   ```
   - **`localhost`**: Used for browsing on the same computer (`http://localhost:3000`).
   - **`0.0.0.0`**: The wildcard server bind address telling Next.js to accept incoming connections from any local network interface.
   - **Detected LAN IP**: The dev server automatically detects your active LAN IPv4 address (e.g. `http://192.168.103.105:3000`) and displays it in the terminal under `- Network:`.

2. **Open on your phone**:
   Connect your smartphone to the **same Wi-Fi network** as your laptop, open mobile Chrome or Safari, and navigate to the displayed Network URL:
   ```
   http://<DETECTED_LAN_IP>:3000
   ```
   *(e.g. `http://192.168.103.105:3000`)*.

---

## 10. Automated Verification Suites

Synapse comes with built-in integration test suites:

```bash
# Verify Phase 1 unified authentication, password hashing, and role isolation:
npm run verify:auth

# Verify NavigationHeader session synchronization, role badge, and logout across all 5 roles:
npm run verify:header

# Verify Phase 2 four registration flows, category selection, and product deduplication:
npm run verify:register

# Verify Phase 3 role dashboards, permissions, and supplier/manufacturer product isolation:
npm run verify:dashboards

# Verify Phase 4 Admin categorized views, security guards, and deep profile inspection:
npm run verify:admin

# Verify Phase 5 real demand/shortage relationships, isolation, and transaction sync:
npm run verify:relationships

# Verify Phase 6 master integration testing (all 36 test requirements):
npm run verify:integration

# Verify dual-axis customer search sorting (3 primary sort options + independent distance toggle):
npm run verify:sorting

# Verify Customer Store Inventory feature, real PostgreSQL stock, pricing, and cart:
npm run verify:store

# Verify atomic order acceptance and double-deduction prevention:
npm run verify:flow

# Verify complete 13-step lifecycle (search → order → accept → ready → complete → billing → search):
npm run verify:full

# Verify shopping cart, stock limits, and checkout:
npm run verify:cart

# Verify retailer inventory management, stock adjustments, and deletion safety:
npm run verify:inventory
npm run verify:delete

# Verify multi-tenant retailer data isolation and mutation security (read/write/delete 403 guards):
npm run verify:retailer-isolation

# Verify customer mobile navigation, responsive drawer, active highlighting, and overflow safety:
npm run verify:mobile-nav

# Verify prototype demand intelligence calculations:
npm run verify:demand

# Check TypeScript types across the entire codebase:
npx tsc --noEmit
```

---

## 11. Restoring Demo Baseline Stock

Whenever testing is complete, restore the exact baseline stock for demonstrations:
```bash
npm run reset:baseline
```

**Predictable Baseline Values**:
- **Sharma Electronics**: USB-C Cable = **12 in stock**
- **Mobile World**: USB-C Cable = **4 in stock**
- **Latur General Store**: USB-C Cable = **0 in stock**

---

## 12. Final Hackathon Demo Checklist

Before presenting Synapse to evaluators, verify every item on this checklist:

- [ ] **PostgreSQL running** locally on port 5432
- [ ] **`.env` configured** with valid `DATABASE_URL`
- [ ] **Prisma schema applied** (`npx prisma migrate dev` or `npx prisma generate`)
- [ ] **Baseline restored** (`npm run reset:baseline` sets Sharma = 12)
- [ ] **Dev server running** (`npm run dev`)
- [ ] **Laptop IP verified** for mobile access
- [ ] **Smartphone connected** to the same Wi-Fi
- [ ] **Customer mode verified** (`/search`, `/cart`, `/orders`)
- [ ] **Retailer mode verified** (`/retailer/inventory`, `/retailer/orders`, `/retailer/billing`)
- [ ] **Live order tracking verified** (Status timeline updates within 3 seconds)
- [ ] **POS billing deduction verified** (Saving a bill decrements inventory immediately)
- [ ] **Demand signals visible** (`🔥 High Demand` badge on USB-C Cable)

---

## 13. Known Prototype Limitations

- **Simulated Payment**: Checkout represents simulated demo payment; real payment gateways (Stripe/Razorpay) are not integrated.
- **Mock Authentication**: Uses seeded demo records for Rahul Patil and Sharma Electronics instead of passwords or OAuth.
- **Maps & GPS**: Store listings display physical street addresses; real interactive GPS mapping is planned for future releases.
- **Demand Intelligence**: Operates deterministically on actual completed order and bill volume; does not use predictive machine learning.
- **PWA**: Configured as a responsive web app; standalone PWA service workers and manifests are reserved for future milestones.
