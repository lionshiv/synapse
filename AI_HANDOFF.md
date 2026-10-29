# SYNAPSE AI HANDOFF

## 1. Project Overview

Synapse is a local commerce discovery network prototype. It connects customers searching for products with local retailers who have them in stock. The core demonstration is a unified PostgreSQL database where customer pickup orders and retailer POS billing share a single, real-time inventory source.

## 2. Product Vision

The long-term vision is a platform where local stores seamlessly manage inventory and customers discover what's available nearby in real-time.
Currently, this is a prototype/hackathon project demonstrating the core inventory mechanics and prototype demand intelligence. Future possibilities include real maps, payment processing, POS hardware integration, and advanced supplier restocking.

## 3. Core Demo Flow

Customer Purchase Flow:
1. **Search**: Search product (e.g., "USB-C Cable") on `/search` → see nearby stores with live stock and subtle Demand Signal badges (e.g. `🔥 High Demand (14 sold)`).
2. **Add to Cart**: Add items directly from search or via `/store/[retailerId]` → Cart badge in header updates live.
3. **Cart**: Open `/cart` → view items, unit prices, subtotals, adjust quantities within stock bounds, or remove items.
4. **Checkout**: Proceed to `/checkout` → review pickup store location, order items, simulated demo payment, and click "Place Pay & Pick-up Order".
5. **Order Creation**: Order created in PostgreSQL in `PENDING` status. Inventory is **not** deducted yet. Cart is cleared.
6. **Live Tracking**: Automatically redirected to `/orders/[id]` where a live status timeline polls every 3 seconds:
   `Order Placed` (`PENDING`) → `Accepted by Store` (`ACCEPTED`) → `Ready for Pick-up` (`READY`) → `Completed` (`COMPLETED`).

Retailer Flow:
1. Switch to `🏪 Retailer Demo` via the global header switcher.
2. On `/retailer/orders`, see incoming pickup orders in real-time (3-second polling).
3. Click "Accept Order & Deduct Stock":
   - Order transitions to `ACCEPTED`.
   - Inventory decrements atomically in PostgreSQL inside a `prisma.$transaction`.
4. Click "Mark Ready for Pickup" → order transitions to `READY`.
5. Click "Complete Pickup" → order transitions to `COMPLETED` and customer tracking polling halts.

Retailer Inventory Management & Demand Signals:
1. Navigate to `/retailer/inventory`.
2. View complete live store inventory with KPI metrics (Total Products, In Stock, Low Stock, High Demand Items).
3. Review the "Demand Signal" column showing real PostgreSQL-calculated sales volume and deterministic demand level.
4. Search and filter items by name, SKU, category, or stock status.
5. Click "Update Stock" to restock or adjust quantities (validates integer >= 0 on the server).
6. Click "+ Add Catalog Item" to add an item from the global catalog into store inventory.
7. Updates immediately synchronize to customer search and store discovery pages via React Query cache invalidation and polling.

Retailer POS Billing Flow:
1. Navigate to `/retailer/billing`.
2. Select catalog items, adjust quantities, and click "Save Bill".
3. Inventory decrements immediately inside a `prisma.$transaction`.

Live Synchronization:
- Customer Search (`/search`), Store (`/store/[retailerId]`), and Order History (`/orders`) automatically reflect the reduced inventory, demand signals, and updated statuses via TanStack React Query polling without manual page refresh.

## 4. Technology Stack

- Next.js: 16.3.6 (App Router with Turbopack)
- TypeScript: ^5
- Prisma: ^6.19.3
- PostgreSQL: PostgreSQL 16 on localhost:5432
- TanStack React Query: ^5.103.2
- Mantine Core: ^9.6.2
- React Hook Form: ^7.88.0

## 5. Architecture

Browser → Next.js React UI / TanStack React Query / CartContext → Next.js API Route Handlers → Prisma Client → PostgreSQL Database.

Server components and client components (`"use client"`) are used. Data is fetched and mutated using TanStack React Query connecting to Next.js API routes, which execute safe, atomic database transactions (`prisma.$transaction`) to protect inventory integrity.

## 6. Folder Structure

- `app/`: Next.js App Router pages and API routes
  - `api/`: Backend endpoints
    - `auth/`: Unified authentication & registration
      - `login/`: Password & credential authentication (`POST`)
      - `logout/`: Session invalidation (`POST`)
      - `me/`: Active session profile (`GET`)
      - `register/`: Multi-role registration for Customer, Retailer, Supplier, Manufacturer (`POST`)
    - `admin/`: Master Administrator console endpoints
      - `overview/`: Categorized role counts and system totals (`GET`)
      - `users/`: Role-filtered user listings (`GET`)
      - `user/[id]/`: Deep relational profile inspection drilldown (`GET`)
    - `supplier/`:
      - `dashboard/`: Role-guarded supplier intelligence and retailer demand (`GET`)
    - `manufacturer/`:
      - `dashboard/`: Role-guarded factory intelligence and production signals (`GET`)
    - `retailer/`:
      - `overview/`: Real-time store operational KPIs (`GET`)
      - `history/`: 3-way filtered transaction history (`GET`)
    - `demand/`: Demand signals calculated from PostgreSQL sales (`GET`)
    - `inventory/`: Retailer inventory endpoints (`GET`, `POST`)
    - `inventory/[id]/`: Individual inventory stock update endpoint (`GET`, `PATCH`, `DELETE`)
    - `bills/`: POS billing endpoints (`GET`, `POST`)
    - `orders/`: Customer order endpoints (`GET`, `POST`)
    - `orders/[id]/`: Individual order detail and status update (`GET`, `PATCH`)
    - `search/`: Product discovery search with demand signals (`GET`)
    - `products/`: Catalog listing for POS & Inventory (`GET`)
    - `retailers/[id]`: Store detail and retailer inventory (`GET`)
    - `demo/`: Mock demo credentials (`GET`)
  - `login/`: Unified authentication portal (`/login`)
  - `signup/`: Multi-role registration portal with 2-step onboarding (`/signup`)
  - `admin/`: Categorized Master Admin Console (`/admin`)
  - `supplier/`: Supplier B2B Hub with 6 working sections (`/supplier`)
  - `manufacturer/`: Factory Facility Hub with 6 working sections (`/manufacturer`)
  - `retailer/`:
    - `page.tsx`: Retailer Store Overview Hub (`/retailer`)
    - `inventory/`: Retailer inventory management page with Demand Signals (`/retailer/inventory`)
    - `billing/`: Retailer POS billing terminal (`/retailer/billing`)
    - `history/`: 3-way filtered transaction history (`/retailer/history`)
    - `orders/`: Retailer incoming pickup orders dashboard (`/retailer/orders`)
  - `search/`: Customer search UI (`/search`)
  - `store/[retailerId]`: Customer store/pickup UI (`/store/[retailerId]`)
  - `cart/`: Customer cart page (`/cart`)
  - `checkout/`: Customer checkout page (`/checkout`)
  - `orders/`: Customer order history UI (`/orders`)
  - `orders/[id]/`: Customer order tracking detail UI (`/orders/[id]`)
- `components/`: React components
  - `NavigationHeader.tsx`: Responsive top navbar with Cart badge, dynamic multi-role navigation, user badge, and Sign In / Out actions
  - `SearchExperience.tsx`: Live product search with store inventory cards, dual-axis sorting, and subtle demand badges
- `lib/`: Utilities
  - `auth.ts`: PBKDF2 password hashing, HMAC-SHA256 session token generation, cookie management, role authorization guards
  - `demand.ts`: Deterministic demand calculation from PostgreSQL `OrderItem` and `BillItem` records
  - `cart-context.tsx`: Lightweight, persistent (localStorage), single-store cart with conflict resolution modal
  - `prisma.ts`: Prisma Client singleton
  - `serializers.ts`: Plain object serialization helper
  - `http.ts`: Standard JSON API error response helper
- `prisma/`: Database schema (`schema.prisma`), migrations, and seed script (`seed.ts`)
- `scripts/`: Verification and maintenance test suites
  - `verify_phase1_auth.ts`: Authentication, hashing, and role isolation tests
  - `verify_phase2_registration.ts`: Four registration flows and deduplication tests
  - `verify_phase3_dashboards.ts`: Role dashboard authorization and product isolation tests
  - `verify_phase4_admin.ts`: Categorized admin console and drilldown tests
  - `verify_phase5_demand_relationships.ts`: Ground-truth demand/shortage sync tests
  - `verify_phase6_integration.ts`: Master integration test suite (all 36 requirements)
  - `verify_sorting.ts`: Dual-axis customer search sorting regression test (all 6 combinations)
  - `verify_order_flow.ts`: Atomic order acceptance transaction test
  - `verify_full_flow.ts`: End-to-end 13-step lifecycle verification
  - `verify_cart_and_checkout.ts`: Cart, multi-item checkout, and order placement test
  - `verify_retailer_inventory.ts`: Retailer inventory management and stock update test
  - `verify_inventory_deletion.ts`: Inventory row deletion safety test
  - `verify_demand_intelligence.ts`: Ground-truth demand intelligence test
  - `reset_baseline.ts`: Restores predictable hackathon demo baseline stock

## 7. Database Architecture

Prisma Schema with PostgreSQL:
- `Role`: Enum (`CUSTOMER`, `RETAILER`, `SUPPLIER`, `MANUFACTURER`, `ADMIN`).
- `User`: Central user identity with `name`, `email`, `phone`, `password` (PBKDF2 hashed), `role`, and relational profile links.
- `Retailer`: Store profile linked to `User`, with `category`, `customCategory`, `latitude`, `longitude`, `distance`, and `phone`.
- `Supplier`: B2B supplier profile linked to `User`, with `companyName`, `category`, `customCategory`, `address`, and persisted `distance`.
- `SupplierProduct`: Normalized join table linking `Supplier` to `Product` with unique constraint `@@unique([supplierId, productId])`.
- `Manufacturer`: Factory profile linked to `User`, with `companyName`, `category`, `customCategory`, `address`, and persisted `distance`.
- `ManufacturerProduct`: Normalized join table linking `Manufacturer` to `Product` with unique constraint `@@unique([manufacturerId, productId])`.
- `Product`: Catalog items (SKU, price, category, active status).
- `Inventory`: Junction table (`retailerId`, `productId`, `quantity`, `price`) with unique constraint `@@unique([retailerId, productId])`.
- `Order` & `OrderItem`: Customer pickup orders with statuses: `PENDING`, `ACCEPTED`, `READY`, `COMPLETED`, `CANCELLED`.
- `Bill` & `BillItem`: Retailer POS in-store bills.

Relationships ensure `Inventory` is the sole source of truth for stock availability, while `SupplierProduct` and `ManufacturerProduct` strictly isolate supply-chain relationships.

## 8. Database Rules & Demand Ground Truth

- **Inventory is the SOURCE OF TRUTH**: Quantities are stored in `Inventory` and checked on the server before mutating.
- **No Negative Inventory**: Server checks `inventory.quantity >= requested` before any decrement.
- **Atomic Transactions**:
  - `POST /api/bills` runs inside `prisma.$transaction`. Decrements inventory and creates bill items.
  - `PATCH /api/orders/[id]` runs inside `prisma.$transaction`. Decrements inventory only on transition from `PENDING` to `ACCEPTED`.
- **Double-Deduction Prevention**:
  - Only `PENDING` orders can transition to `ACCEPTED`. Attempting to accept an already `ACCEPTED` order returns HTTP 400 error.
  - Other allowed transitions: `ACCEPTED` -> `READY`, `READY` -> `COMPLETED`, `PENDING` -> `CANCELLED`. None of these deduct inventory again.
- **Client inputs are never trusted**: Prices and totals are recalculated server-side.
- **Demand Calculation Ground Truth**:
  - This is **deterministic prototype demand intelligence, not machine learning**.
  - Counted as sales:
    1. Customer pickup orders with status in `["ACCEPTED", "READY", "COMPLETED"]` (inventory was deducted; `PENDING` orders are not counted; `CANCELLED` orders are excluded).
    2. Retailer POS bill items (every bill is a completed in-store counter sale).
  - Total Verified Sales = `SUM(orderItems.quantity) + SUM(billItems.quantity)`. No double-counting.

## 9. Demand Signal Classification & Thresholds

Deterministic rules based on real database sales:
- **0 sales**: `NONE` ("No demand signal yet") — badge color: `gray`. (No fake demand generated for unsold products).
- **1–3 sales**: `LOW` ("Low Demand") — badge color: `blue`.
- **4–7 sales**: `MEDIUM` ("⚡ Moderate Demand") — badge color: `orange`.
- **8+ sales**: `HIGH` ("🔥 High Demand") — badge color: `red`.
- Honest explanation text: *"Based on actual completed orders and in-store billing activity."*

## 10. API Documentation

### IMPLEMENTED APIs
- **Authentication**:
  - `POST /api/auth/login`: Unified login for all roles via email+password or phone+password (and admin/admin).
  - `POST /api/auth/logout`: Clears session cookie and invalidates session.
  - `GET /api/auth/me`: Returns current authenticated user and role profile.
  - `POST /api/auth/register`: Public onboarding for Customer, Retailer, Supplier, and Manufacturer.
- **Admin**:
  - `GET /api/admin/overview`: System totals and categorized counts for Customers, Retailers, Suppliers, Manufacturers.
  - `GET /api/admin/users?role=[ROLE]`: Filtered listing of registered entities for that role.
  - `GET /api/admin/user/[id]`: Deep drilldown profile for the selected entity with relational data.
- **Supplier & Manufacturer**:
  - `GET /api/supplier/dashboard`: Role-guarded B2B metrics, supplied catalog, retailer demand, shortages, and opportunities.
  - `GET /api/manufacturer/dashboard`: Role-guarded factory metrics, channel inventory, sales velocity, and production signals.
- **Retailer Operations**:
  - `GET /api/retailer/overview`: High-level store metrics, inventory counts, low stock alerts, and recent transactions.
  - `GET /api/retailer/history?type=[all|offline|online]`: Filtered financial transaction history.
  - `GET /api/inventory?retailerId=...`: Returns store inventory with joined catalog details and demand signals.
  - `POST /api/inventory`: Adds or upserts a product into retailer inventory.
  - `GET /api/inventory/[id]`: Returns single inventory record.
  - `PATCH /api/inventory/[id]`: Updates stock level (validates integer >= 0).
  - `DELETE /api/inventory/[id]`: Safely removes an item from store inventory without deleting global catalog rows.
  - `GET /api/bills`: Returns all bills.
  - `POST /api/bills`: Creates a POS bill, validates stock, reduces inventory in a single atomic transaction.
- **Customer & Orders**:
  - `GET /api/search?q=term`: Searches active products matching the term with live inventory and demand signals.
  - `GET /api/orders`: Returns orders filtered by customer or retailer.
  - `POST /api/orders`: Creates a new customer pickup order with status `PENDING`.
  - `GET /api/orders/[id]`: Returns single order details with tracking timeline.
  - `PATCH /api/orders/[id]`: Transitions status and decrements inventory on acceptance.
  - `GET /api/demand`: Returns demand signals for catalog products.
  - `GET /api/products`: Returns product list for billing UI and inventory restock picker.
  - `GET /api/retailers/[id]`: Returns a single retailer and its current inventory.
  - `GET /api/demo`: Returns mock demo users (customerId, retailerId).

## 11. Customer Application

### IMPLEMENTED
- `/search`: Customer search experience with 3-second live inventory polling, product cards, stock badges, subtle Demand Signal badges (`🔥 High Demand (14 sold)`), instant "+ Cart" buttons, and direct store links.
- `/store/[retailerId]`: Store pickup page with live inventory, quantity selection, "Add to Cart", and "Proceed to Checkout" actions.
- `/cart`: Customer Cart page with single-store enforcement, quantity controls (`+` / `-`), stock maximum bounds, item removal, clear cart, and checkout link.
- `/checkout`: Customer Checkout page displaying pickup store info, line item breakdown, total payable, simulated demo payment indicator, duplicate submission protection, and instant redirect to live order tracking.
- `/orders`: Customer Order History page fetching real PostgreSQL orders via `GET /api/orders?customerId=...`.
- `/orders/[id]`: Live Order Tracking page with real-time 4-step progress timeline (`Order Placed` → `Accepted by Store` → `Ready for Pick-up` → `Completed`), retailer contact info, items summary, and conditional 3-second polling.

## 12. Retailer Application

### IMPLEMENTED
- `/retailer`: Retailer Overview Hub displaying catalog count, low stock alert counter, pending pickup orders, lifetime revenue, quick-access operational cards, and live low-stock watchlist.
- `/retailer/inventory`: Desktop-first inventory table with KPI summary metrics (including High Demand items count), search by name/SKU/category, stock status filter, Demand Signal column showing verified sales volume, "Update Stock" modal with demand insights, and "+ Add Catalog Item" modal.
- `/retailer/billing`: POS interface to add products, adjust quantities, and Save Bill with automatic query invalidations and notifications.
- `/retailer/history`: 3-way transaction history allowing toggle between `offline` POS bills, `online` customer pickup orders, or combined feed with financial KPIs.
- `/retailer/orders`: Incoming pickup orders list with 3-second polling, status color badges, and step-by-step action buttons (`Accept Order & Deduct Stock`, `Mark Ready for Pickup`, `Complete Pickup`).

## 12.1. Supplier B2B Hub (`/supplier`)

- Built at `app/supplier/page.tsx` and powered by `app/api/supplier/dashboard/route.ts`.
- **Role Guard**: Access restricted exclusively to users with `role === SUPPLIER` (for their own company) and `role === ADMIN`.
- **Product Isolation**: Database queries strictly filter `where: { productId: { in: supplierProductIds } }`. Unrelated products never leak to other suppliers.
- **6 Working Sections**:
  1. *Overview*: Operational summary, alert notifications, and quick shortage highlights.
  2. *My Products*: Live supply portfolio showing unit prices, verified network sales, and demand signals.
  3. *Retailer Demand*: Shelf stock counts, demand badges, and contact details across local stores.
  4. *Stock Shortages*: Identifies retailers facing depleted (0) or critically low (<= 5) stock.
  5. *Supply Opportunities*: Algorithmic restock recommendations with priority ratings and order valuations.
  6. *Profile*: Verified business address, distance from Central Hub, and contact details.

## 12.2. Manufacturer Facility Hub (`/manufacturer`)

- Built at `app/manufacturer/page.tsx` and powered by `app/api/manufacturer/dashboard/route.ts`.
- **Role Guard**: Access restricted exclusively to users with `role === MANUFACTURER` and `role === ADMIN`.
- **Factory Isolation**: Database queries strictly isolate products manufactured by that plant.
- **6 Working Sections**:
  1. *Overview*: Factory production queue and channel health overview.
  2. *My Products*: Production catalog with channel stock levels, order volume, and shortage flags.
  3. *Demand*: Granular shelf-level inventory breakdown across partner stores.
  4. *Shortages*: Active retail store shortages requiring factory replenishment.
  5. *Production Signals*: Algorithmic recommendations (`URGENT_SCALE_UP`, `INCREASE_BATCH`, `MAINTAIN_LEVEL`) driven directly by verified consumer order velocity and store deficits.
  6. *Profile*: Industrial MIDC facility information and plant representative contact info.

## 12.3. Master Admin Console (`/admin`)

- Built at `app/admin/page.tsx` and powered by `app/api/admin/overview`, `app/api/admin/users`, and `app/api/admin/user/[id]`.
- **Role Guard**: Strictly restricted to `role === ADMIN`. Non-admin users receive HTTP 403.
- **Categorized Multi-Role View**:
  - `CUSTOMERS [count]`: Lists registered consumers with lifetime spend and order counts. Inspecting reveals account credentials hint and complete chronological pickup order history with itemized subtotals.
  - `RETAILERS [count]`: Lists all seeded and registered stores. Inspecting reveals live inventory (quantities, prices, stock statuses, demand signals), offline POS bills, and online pickup orders.
  - `SUPPLIERS [count]`: Lists registered suppliers. Inspecting reveals supplied catalog, partner store inventory, and active retail shortages.
  - `MANUFACTURERS [count]`: Lists registered manufacturers. Inspecting reveals manufactured lines, sales velocity, channel stock levels, and shortage flags.

## 12.4. Persisted Location System

- To ensure prototype fidelity without relying on third-party map APIs or GPS:
  - Locations and distances are generated once during onboarding in the range of `0.2 km` to `1.5 km` from the Central Hub.
  - Coordinates (`latitude`, `longitude`) and `distance` are persisted in PostgreSQL (`Retailer`, `Supplier`, `Manufacturer` tables).
  - Distances remain completely stable across browser reloads, page navigation, and search queries.

## 12.5. Multi-Role Seeded Accounts Reference

| Role | Entity / Name | Login ID | Password | Target Dashboard |
| :--- | :--- | :--- | :--- | :--- |
| **Admin** | System Administrator | `admin` | `admin` | `/admin` |
| **Customer** | Rahul Patil | `rahul@synapse.demo` / `9876543200` | `customer123` | `/search` |
| **Customer** | Priya Sharma | `priya@synapse.demo` / `9876543201` | `customer123` | `/search` |
| **Customer** | Amit Deshmukh | `amit@synapse.demo` / `9876543202` | `customer123` | `/search` |
| **Retailer** | Sharma Electronics | `sharma@synapse.demo` / `9876543210` | `retailer123` | `/retailer` |
| **Retailer** | Mobile World | `mobile@synapse.demo` / `9876543211` | `retailer123` | `/retailer` |
| **Retailer** | Latur General Store | `latur@synapse.demo` / `9876543212` | `retailer123` | `/retailer` |
| **Retailer** | City Mart | `citymart@synapse.demo` / `9876543213` | `retailer123` | `/retailer` |
| **Retailer** | Sai Computer & Mobile | `saicomputer@synapse.demo` / `9876543214` | `retailer123` | `/retailer` |
| **Supplier** | Apex Electronics Distribution | `supplier@synapse.demo` / `9876543220` | `supplier123` | `/supplier` |
| **Supplier** | Marathwada Mobile Wholesale | `wholesale@synapse.demo` / `9876543221` | `supplier123` | `/supplier` |
| **Manufacturer** | Tata Cables & Hardware Mfg | `manufacturer@synapse.demo` / `9876543230` | `manufacturer123` | `/manufacturer` |
| **Manufacturer** | Precision Power Technologies | `precision@synapse.demo` / `9876543231` | `manufacturer123` | `/manufacturer` |

## 13. Cart Architecture & Multi-Retailer Enforcement

- Built into `lib/cart-context.tsx` and wrapped globally via `CartProvider` in `app/providers.tsx`.
- Cart state persists across navigation and page refreshes via `localStorage` (`synapse_cart`).
- **Rule: ONE CART = ONE RETAILER**:
  - When a customer attempts to add an item from Store B while their cart contains items from Store A, a Mantine Modal prompts:
    "Your cart already contains items from [Store A]. Would you like to clear your current cart and start shopping from [Store B]?"
  - Customer can choose "Keep Current Cart" or "Start New Cart".
- Quantities are strictly bounded by `availableStock` on the client, with server-side validation during order placement and order acceptance.

## 14. Customer Order Flow

Fully verified end-to-end:
1. Customer searches product on `/search`.
2. Adds item(s) to Cart or views store at `/store/[retailerId]`.
3. Opens `/cart` → adjusts quantity → clicks "Proceed to Checkout".
4. On `/checkout`, reviews pickup store, items, and total.
5. Clicks "Place Pay & Pick-up Order":
   - Calls `POST /api/orders`.
   - Server validates stock and recalculates total.
   - Order created with status `PENDING`.
   - Cart is cleared.
   - Inventory in PostgreSQL remains unchanged.
6. Customer is redirected to `/orders/[id]`, seeing the `Order Placed` step.
7. Retailer switches to Retailer Demo via navigation header and opens `/retailer/orders`.
8. Retailer clicks `Accept Order & Deduct Stock`:
   - `PATCH /api/orders/[id]` executes atomic transaction.
   - Decrements inventory.
   - Status updates to `ACCEPTED`.
9. Customer's order tracking page polls and updates to `Accepted by Store`.
10. Retailer clicks `Mark Ready for Pickup` → Customer sees `Ready for Pick-up`.
11. Retailer clicks `Complete Pickup` → Customer sees `Completed`, and polling stops.

## 15. Inventory Synchronization

React Query is used for all state synchronization:
- `components/SearchExperience.tsx` polls with `refetchInterval: 3000`.
- `app/store/[retailerId]/page.tsx` polls with `refetchInterval: 3000`.
- `app/orders/page.tsx` polls with `refetchInterval: 3000`.
- `app/orders/[id]/page.tsx` polls with conditional `refetchInterval: 3000` (stops on COMPLETED/CANCELLED).
- `app/retailer/orders/page.tsx` polls with `refetchInterval: 3000`.
- `app/retailer/inventory/page.tsx` polls with `refetchInterval: 3000`.
- Actions trigger `client.invalidateQueries` across `["orders"]`, `["search"]`, `["store"]`, `["inventory"]`, `["products"]`, `["demand"]`.

## 16. Authentication / Demo Mode

Demo mode is implemented via `GET /api/demo` which returns hardcoded demo `customerId` and `retailerId` from the seed data. The global `NavigationHeader` provides a quick toggle between `👤 Customer` and `🏪 Retailer` demo modes.

## 17. Seed Data & Predictable Demo Baseline

- 5 Retailers (Sharma Electronics, Mobile World, Latur General Store, City Mart, Sai Computer & Mobile).
- 20 Products (USB-C Cable, HDMI Cable, Wireless Mouse, etc.).
- Predictable demo baseline for "USB-C Cable":
  - Sharma Electronics: 12 in stock
  - Mobile World: 4 in stock
  - Latur General Store: 0 in stock
- Baseline can be restored at any time by running: `npm run reset:baseline`.

## 18. UI/UX

Uses Mantine UI components (`Card`, `Badge`, `Button`, `Notifications`, `NumberInput`, `TextInput`, `Timeline`, `SegmentedControl`, `Paper`, `Modal`, `ActionIcon`, `Table`, `Select`, `SimpleGrid`).
- Sticky global `NavigationHeader` with responsive role switching and live Cart badge.
- Mobile-first Customer discovery, cart, checkout, orders, and tracking pages.
- Desktop-first Retailer orders, inventory management, and billing terminal.

## 19. PWA

NOT IMPLEMENTED.

## 20. Local Network Demo

To run on a laptop and access via phone:
```bash
npm run dev -- -H 0.0.0.0
```
Then access via `http://<LAPTOP_IP>:3000`

## 21. Commands

- `npm install`: Install dependencies
- `npm run dev`: Starts Next.js dev server on http://localhost:3000
- `npm run prisma:generate`: Generate Prisma Client
- `npm run prisma:seed`: Reset and seed demo database
- `npm run verify:flow`: Run automated order acceptance & transaction test
- `npm run verify:full`: Run full 13-step lifecycle verification test (search → order → accept → ready → complete → billing → search)
- `npm run verify:cart`: Run automated cart & checkout flow test
- `npm run verify:inventory`: Run automated retailer inventory management & stock update test (21 steps)
- `npm run verify:demand`: Run automated demand intelligence verification test (7 steps)
- `npm run reset:baseline`: Restore Sharma = 12, Mobile World = 4, Latur = 0 demo stock baseline
- `npx tsc --noEmit`: Type check TypeScript

## 22. Known Issues

- None in the core discovery, cart, checkout, order acceptance, inventory management, POS billing, or demand intelligence flows.

## 23. Completed Work

- [x] PostgreSQL setup & verification
- [x] Prisma schema & migration verification
- [x] Seed data verification
- [x] Next.js dev server running on port 3000
- [x] Product search API & UI with live polling
- [x] Retailer billing API & POS UI
- [x] Retailer orders UI with live polling and action buttons
- [x] `PATCH /api/orders/[id]` atomic transaction and stock validation
- [x] Double-deduction prevention verified
- [x] Insufficient stock rejection & rollback verified
- [x] Global Navigation Header with Customer/Retailer role switcher & Cart badge (`components/NavigationHeader.tsx`)
- [x] Customer Order History page at `/orders` (`app/orders/page.tsx`)
- [x] Customer Order Detail and live progress timeline at `/orders/[id]` (`app/orders/[id]/page.tsx`)
- [x] Customer Cart with single-retailer enforcement and persistent state (`lib/cart-context.tsx`, `app/cart/page.tsx`)
- [x] Customer Checkout page with simulated demo payment and duplicate protection (`app/checkout/page.tsx`)
- [x] Retailer Inventory Management UI at `/retailer/inventory` (`app/retailer/inventory/page.tsx`)
- [x] Inventory APIs (`GET /api/inventory`, `POST /api/inventory`, `PATCH /api/inventory/[id]`)
- [x] Restock modal with server validation (non-negative integer)
- [x] Add Catalog Item to store inventory modal
- [x] Prototype Demand Intelligence calculation module (`lib/demand.ts`)
- [x] Demand API endpoint (`GET /api/demand`)
- [x] Demand Signals integrated into Customer Search UI and Retailer Inventory UI
- [x] Reset baseline utility (`scripts/reset_baseline.ts`)
- [x] Automated test suites (`verify:flow`, `verify:full`, `verify:cart`, `verify:inventory`, `verify:demand`)
- [x] Master Project Documentation (`README.md`) covering architecture, setup, workflows, network phone demo, and checklist
- [x] Educational Code Guide (`docs/CODE_GUIDE.md`) covering B.Sc. student-level Next.js architecture, transactions, polling, the 5 data flows, and 5-10 min demo script

## 24. Partially Completed Work

- None in the core prototype flows.

## 25. Missing Features

OPTIONAL/FUTURE:
- PWA Support (Manifest, Service Worker, Install Prompt)
- Automated supplier restocking orders

## 26. CURRENT AI AGENT STATE

### Last Completed Task
Implemented Retailer Inventory Deletion Feature ("Remove from THIS Retailer's Inventory"):
- **Database Safety Decision**: Inspected all Prisma relations. `Inventory` junction records are safely hard-deleted (`prisma.inventory.delete`) because no foreign keys reference `Inventory`. Historical `Order`, `OrderItem`, `Bill`, and `BillItem` records reference `Product` directly and are 100% protected. Global `Product` records and other retailers' inventories remain intact.
- **Backend API (`DELETE /api/inventory/[id]`)**: Added route handler in `app/api/inventory/[id]/route.ts`. Validates record existence (404), validates retailer context (403), deletes ONLY the retailer's inventory record, and returns a structured success response.
- **Frontend UI (`app/retailer/inventory/page.tsx`)**: Added subtle red "Delete" button in the inventory table actions column, confirmation modal with plain string title `title="Remove Product from Inventory?"` (avoiding invalid HTML nesting), informative explanation, and optimistic React Query cache invalidation (`inventory`, `search`, `store`, `products`, `demand`).
- **Automated Verification**: Created `scripts/verify_inventory_deletion.ts` (`npm run verify:delete`) testing all 10 minimum requirements. Verified `npx tsc --noEmit` (0 errors), `verify:delete` (100%), `verify:inventory` (21/21), `verify:cart` (100%), `verify:full` (13/13), `verify:demand` (7/7), and restored baseline stock (Sharma = 12, Mobile World = 4, Latur = 0).

### Current Task
Retailer Inventory Deletion feature complete and verified. Standing by for next instruction.

### Current Progress
Complete local commerce discovery network prototype — encompassing Customer Discovery with Demand Signals, Store Selection, Single-Store Cart, Checkout, Order Acceptance with Atomic Inventory Deductions, Order Tracking Timeline, Retailer POS Billing, Retailer Add Stock/Inventory Management with safe per-store deletion, comprehensive student-level code guide, and complete setup/demo documentation — is 100% operational, verified, and free of React render warnings and hydration errors.

### Files Currently Being Modified
- `app/api/inventory/[id]/route.ts`
- `app/retailer/inventory/page.tsx`
- `scripts/verify_inventory_deletion.ts`
- `package.json`
- `AI_HANDOFF.md`

### Last Successful Verification
- Executed `npx tsc --noEmit` (0 TypeScript errors).
- Executed `npm run verify:delete` (10/10 safety checks passed 100%).
- Executed `npm run verify:inventory` (21/21 passed).
- Executed `npm run verify:cart` (100% passed).
- Executed `npm run verify:full` (13/13 passed).
- Executed `npm run verify:demand` (7/7 passed).
- Executed `npm run reset:baseline` (Sharma = 12, Mobile World = 4, Latur = 0).
- Dev server running on `http://localhost:3000` (HTTP 200).

### Current Error
None.

### NEXT TASK
Implement PWA functionality (Web App Manifest, Service Worker, Install Prompt, Offline Indicators) when requested.

## 27. LAST KNOWN WORKING STATE

- **Dev Server**: Running on `http://localhost:3000` (Next.js 16.3.6 Turbopack)
- **Database**: PostgreSQL on `localhost:5432` connected, schema up to date with `Inventory.price`.
- **Current Demo Stock & Prices (USB-C Cable)**:
  - Mobile World: ₹279, 4 in stock, 0.8 km
  - Sharma Electronics: ₹299, 12 in stock, 1.4 km
  - Latur General Store: ₹310, 0 in stock (Out of stock), 2.1 km
- **TypeScript**: `npx tsc --noEmit` exits with code 0.
- **Verification Commands**:
  - `npm run verify:flow` exits with code 0.
  - `npm run verify:full` exits with code 0.
  - `npm run verify:cart` exits with code 0.
  - `npm run verify:inventory` exits with code 0.
  - `npm run verify:demand` exits with code 0.
  - `npm run verify:delete` exits with code 0.
  - `npm run verify:sorting` exits with code 0.
  - `npm run reset:baseline` exits with code 0.

## 28. DEVELOPMENT HISTORY

### 2026-09-25
- Handed off from Codex to Antigravity.
- Repository inspected and initial `AI_HANDOFF.md` created.
- Verified PostgreSQL connection, Prisma migrations, and seeded data.
- Audited `PATCH /api/orders/[id]`: atomic stock deduction, double-deduction prevention, insufficient stock rollback.
- Added live React Query polling (`refetchInterval: 3000`) to search, store, and retailer orders.
- Built responsive `components/NavigationHeader.tsx` with Customer/Retailer role switcher.
- Implemented Customer Order History (`/orders`) and Order Detail live tracking (`/orders/[id]`).
- Implemented `lib/cart-context.tsx` with single-store enforcement and localStorage persistence.
- Implemented Customer Cart page (`/cart`) and Checkout page (`/checkout`).
- Implemented Retailer Inventory Management at `/retailer/inventory` with restock modal and catalog addition.
- Implemented Prototype Demand Intelligence (`lib/demand.ts`, `app/api/demand/route.ts`).
- Enriched customer search and retailer inventory with deterministic demand signals based on real PostgreSQL sales.
- Created complete automated test verification suite (`verify:flow`, `verify:full`, `verify:cart`, `verify:inventory`, `verify:demand`).
- Maintained predictable demo baseline stock across all test runs.
- Milestone: DOCUMENTATION + DEMO READINESS AUDIT.
  - Transformed `README.md` into comprehensive beginner-friendly master documentation covering all 21 prompt requirements, local phone Wi-Fi demo steps, and final demo checklist.
  - Created `docs/CODE_GUIDE.md` teaching B.Sc. students Next.js App Router, Prisma atomic transactions, React Query polling, the 5 core data flows, and a 5–10 minute hackathon demonstration script.
  - Completed read-only audit of routes, APIs, transactions, and state management.
  - Executed all automated test suites and confirmed demo baseline restoration.
- Bug Fix (Hydration / HTML Nesting Warning):
  - Fixed HTML nesting warning (`In HTML, <h4> cannot be a child of <h2>`) on `/retailer/inventory` by replacing nested `<Title order={4}>` components with clean string titles `title="Add Product to Store Inventory"` and `title="Update Stock Level"` in `app/retailer/inventory/page.tsx`.
  - Verified with `npx tsc --noEmit` (0 errors), Next.js dev server running at `http://localhost:3000`, and `npm run verify:inventory` (21/21 passing). Demo baseline restored.
- Bug Fix (React Render-Phase State Update Warning):
  - Resolved `Cannot update a component (@mantine/notifications/Notifications) while rendering a different component (CartProvider)` by moving `notifications.show(...)` calls out of `setItems((currentItems) => ...)` pure state updater callbacks into user action/event handler flow in `lib/cart-context.tsx`.
  - Verified with `npx tsc --noEmit` (0 errors), `npm run verify:cart` (100%), `npm run verify:full` (13/13), and `npm run reset:baseline`. Demo baseline restored.
- Retailer UI Redesign (Reference Screenshots Alignment):
  - Redesigned `/retailer/billing` to match Reference Design 1 ("Create a Bill"): Customer name, Search product with instant filter, Product selector, Quantity input, Payment status, purple Save Bill button, and multi-item staging table.
  - Redesigned `/retailer/inventory` to match Reference Design 2 ("Add Stock"): Clean two-column desktop card with Product name, Category, SKU, Quantity, Price, Low stock threshold, purple Save Product button, quick catalog autofill helper, integrated alongside existing inventory table, KPIs, search/filters, and Update Stock modal.
  - Enhanced `POST /api/inventory` to support full product creation & catalog upsert.
  - Enhanced `POST /api/bills` to accept customer name and payment status.
  - Verified with `npx tsc --noEmit`, all 4 verification suites (`verify:inventory`, `verify:cart`, `verify:full`, `verify:demand`), manual flow tests, and restored baseline stock.
- Retailer Inventory Deletion Feature:
  - Added `DELETE /api/inventory/[id]` to remove products from a specific retailer's inventory.
  - Inspected and verified Prisma schema safety: `OrderItem` and `BillItem` reference `Product`, not `Inventory`. Deletion of `Inventory` record does not touch `Product`, other retailers, or historical orders/bills.
  - Added Delete button and confirmation modal (`title="Remove Product from Inventory?"`) to `/retailer/inventory`.
  - Added `scripts/verify_inventory_deletion.ts` (`npm run verify:delete`) testing all 10 safety and functionality rules. Restored baseline demo stock.
- Customer Retailer-List Sorting Feature:
  - Added `price Decimal? @db.Decimal(10, 2)` to `Inventory` model in Prisma and PostgreSQL to store retailer-specific pricing.
  - Seeded and baseline-configured USB-C Cable prices:
    - Mobile World: ₹279, 4 stock, 0.8 km
    - Sharma Electronics: ₹299, 12 stock, 1.4 km
    - Latur General Store: ₹310, 0 stock, 2.1 km
  - Updated `GET /api/search` to include stores with `quantity >= 0` (so out-of-stock stores like Latur General Store are visible with Out of stock status), attaching actual retailer price (`inv.price ?? product.price`) and deterministic prototype distance (`getDemoDistance`).
  - Updated `POST /api/orders` and `POST /api/bills` to respect retailer-specific inventory price where set.
  - Redesigned customer search retailer display (`components/SearchExperience.tsx`):
    - Replaced comparison table with clean vertical card layout for each retailer.
    - Each retailer card displays: Store name, Price (e.g. ₹279.00), Stock status ("4 in stock" or "Out of stock"), Distance ("0.8 km away (Demo)"), Lowest Price badge (when store matches min price), Demand Signal badge (when applicable), and Add to Cart button (active when stock > 0, disabled when 0).
- Dual-Axis Sorting UI Refinement:
  - Converted `Distance: Nearest` into an independent Mantine `<Switch>` toggle next to the `Sort by` control.
  - Updated `Sort by` `<Select>` to contain exactly 3 mutually exclusive options with `allowDeselect={false}`:
    1. `Recommended`
    2. `Price: Low to High`
    3. `Price: High to Low`
  - Removed `distance_asc` from the `Sort by` dropdown and `SortOption` type.
  - Implemented dual-axis combination sorting logic:
    - OFF: Distance sorting not applied; ordering determined by primary sort.
    - ON: Results sorted by nearest distance first; tied distances fall back to the selected primary sort.
    - Toggling Distance: Nearest ON actively changes result ordering in all combinations.
  - Verified all 6 combinations in `scripts/verify_sorting.ts` (`npm run verify:sorting`):
    - Comb A: Recommended + Distance OFF -> Sharma (12 stock) first
    - Comb B: Recommended + Distance ON -> Mobile World (0.8 km) first (order changed)
    - Comb C: Price Low -> High + Distance OFF -> Mobile World (₹279) first, Latur (₹310) last
    - Comb D: Price Low -> High + Distance ON -> Nearest distance first; Latur (2.1 km) before Sai (3.5 km) (order changed)
    - Comb E: Price High -> Low + Distance OFF -> Latur (₹310) first, Mobile World (₹279) last
    - Comb F: Price High -> Low + Distance ON -> Mobile World (0.8 km) first (order changed)
  - Verified with `npx tsc --noEmit` (0 errors), `verify:inventory` (21/21 passed), `verify:cart` (100% passed), `verify:full` (13/13 passed), `verify:demand` (100% passed), `verify:delete` (100% passed), `verify:sorting` (6/6 combinations passed), and `reset:baseline`.
- Next.js LAN Access (`allowedDevOrigins`):
  - Updated `next.config.ts` to include laptop LAN IP `"192.168.103.105"` and `"192.168.103.105:3000"` in `allowedDevOrigins` while preserving existing configuration.
  - Resolved Next.js cross-origin warning: `Blocked cross-origin request to Next.js dev resource /_next/hmr from 192.168.103.105`.
  - Restarted Next.js dev server on `0.0.0.0:3000`.
  - Verified LAN access: `http://192.168.103.105:3000` responds with HTTP 200 and loads pages/APIs cleanly without HMR origin block errors.
- Phase 1 — Authentication & Database Roles Completed:
  - Extended Prisma schema:
    - `enum Role`: `CUSTOMER`, `RETAILER`, `SUPPLIER`, `MANUFACTURER`, `ADMIN`.
    - `model User`: Added `phone String? @unique`, `password String`, `role Role`.
    - `model Retailer`: Added `userId String? @unique`, `category String?`, `customCategory String?`, `distance Float?`, linked to `User`.
    - `model Supplier`: Added `userId String @unique`, `companyName`, `category`, `customCategory`, `distance`, linked to `User`.
    - `model SupplierProduct`: Normalized join model linking `Supplier` to `Product` with `@@unique([supplierId, productId])`.
    - `model Manufacturer`: Added `userId String @unique`, `companyName`, `category`, `customCategory`, `distance`, linked to `User`.
    - `model ManufacturerProduct`: Normalized join model linking `Manufacturer` to `Product` with `@@unique([manufacturerId, productId])`.
  - Migrated PostgreSQL database using `prisma db push --accept-data-loss` and generated updated Prisma client.
  - Created `lib/auth.ts`:
    - PBKDF2 password hashing & verification using native Node.js `crypto`.
    - Signed session token encoding/decoding with HMAC SHA-256.
    - Next.js HTTP-only cookie session handling (`synapse_session`).
    - Server-side role authorization helper (`hasRequiredRole`).
  - Implemented authentication API endpoints:
    - `POST /api/auth/login`: Supports email+password, phone+password, and admin/admin with role-based redirect URL.
    - `POST /api/auth/logout`: Clears session cookie and redirects.
    - `GET /api/auth/me`: Returns active authenticated user session and role profile.
  - Built unified login page at `/login` (`app/login/page.tsx`):
    - Email or Phone input, Password input, Sign in button, Sign up link.
    - Quick demo credential buttons for Admin, Customer, Retailer, Supplier, Manufacturer.
  - Enhanced `components/NavigationHeader.tsx`:
    - Shows real user role badge, user name, and Sign Out button when authenticated.
    - Shows Sign In and Sign Up buttons when unauthenticated.
    - Dynamically renders role-specific navigation links.
  - Updated `prisma/seed.ts` to seed real accounts for all 5 roles:
    - Admin: `admin` / `admin`
    - Customer: `rahul@synapse.demo` or `9876543200` / `customer123`
    - Retailer: `sharma@synapse.demo` or `9876543210` / `retailer123`
    - Supplier: `supplier@synapse.demo` or `9876543220` / `supplier123`
    - Manufacturer: `manufacturer@synapse.demo` or `9876543230` / `manufacturer123`
  - Automated tests:
    - `npx tsc --noEmit` passed (0 errors).
    - `npm run verify:auth` passed (10/10 tests).
    - `npm run verify:sorting` passed (6/6 combinations).
    - `npm run verify:inventory` passed (21/21 tests).
    - `npm run verify:cart` passed (100%).
    - `npm run verify:full` passed (13/13 tests).
    - `npm run verify:demand` passed (100%).
    - `npm run verify:delete` passed (10/10 safety rules).
    - `npm run reset:baseline` verified.
- Phase 2 — Four Registration Flows Completed:
  - Built unified registration endpoint `POST /api/auth/register`:
    - Handles Customer, Retailer, Supplier, Manufacturer. Explicitly rejects Admin registration.
    - Validates email format, phone format, password match (min 6 chars), required fields.
    - Rejects duplicate email (409) and duplicate phone (409).
    - For Retailer: saves `shopName`, `category` (including custom category if "Other" is chosen), and persisted dummy location coordinates (0.2km - 1.5km).
    - For Supplier: saves `companyName`, `category` (including custom category), multi-select products supplied with automatic catalog linking and custom product creation without duplication, and persisted dummy location.
    - For Manufacturer: saves `companyName`, `category` (including custom category), multi-select products manufactured with automatic catalog linking and product deduplication, and persisted dummy location.
    - On successful registration, automatically establishes user session via HTTP-only cookie and returns role-specific dashboard redirect URL.
  - Built registration UI at `/signup` (`app/signup/page.tsx`):
    - Account type selector: `👤 Customer`, `🏪 Retailer`, `🚚 Supplier`, `🏭 Manufacturer` (Admin omitted).
    - Customer: Single-step registration (Name, Email ID, Phone Number, Password, Confirm Password).
    - Retailer: Two-step flow. Step 1: Account info (Next validates before Step 2). Step 2: Shop Name, searchable Shop Category (26+ categories), Custom Category input if "Other", read-only Location display with dummy disclaimer.
    - Supplier: Two-step flow. Step 1: Account info. Step 2: Business/Company Name, searchable Supplier Category, searchable Multi-Select Products Supplied with custom item creation, read-only Location display.
    - Manufacturer: Two-step flow. Step 1: Account info. Step 2: Company/Factory Name, searchable Manufacturing Category, searchable Multi-Select Products Manufactured with custom item creation, read-only Location display.
  - Automated tests:
    - `npx tsc --noEmit` passed (0 errors).
    - `npm run verify:register` passed (all 4 registration flows + duplicate checks + deduplication + admin blocking + DB persistence).
    - `npm run verify:auth` passed (10/10 tests).
    - `npm run verify:sorting` passed (6/6 combinations).
    - `npm run reset:baseline` verified.
- Phase 3 — Role Dashboards & Permissions Completed:
  - Retailer Dashboard Expansion:
    - Built `app/api/retailer/overview/route.ts`: Aggregates real PostgreSQL metrics for the retailer (total catalog count, low stock count <= 5, pending pickup orders, combined offline + online revenue, recent 4 orders and bills).
    - Built `app/retailer/page.tsx`: Central Retailer Hub featuring 4 operational cards (Inventory, POS Billing, Bill History, Pickup Orders), low-stock watchlist, recent transactions, and role guard (`RETAILER` / `ADMIN`).
    - Built `app/api/retailer/history/route.ts`: Transaction history endpoint supporting query parameter `filter=offline`, `filter=online`, or `filter=all` querying actual PostgreSQL `Bill` and `Order` tables.
    - Built `app/retailer/history/page.tsx`: Live 3-way filtered transaction history table with revenue KPI summaries.
    - Updated `components/NavigationHeader.tsx` to include "🏪 Overview" and "📊 Bill History" navigation items.
  - Supplier B2B Hub:
    - Built `app/api/supplier/dashboard/route.ts`: Strictly restricts queries to `session.supplierId` or `ADMIN`. Isolates data exclusively to products supplied by that supplier. Calculates real retailer inventory, stock shortages (stock <= 5 or 0), demand signals via `calculateDemandSignals`, and restock opportunities.
    - Built `app/supplier/page.tsx`: Complete dashboard containing all 6 working sections: Overview, My Products, Retailer Demand, Stock Shortages, Supply Opportunities, Profile. Protected by server-side and client-side role guards.
  - Manufacturer Facility Hub:
    - Built `app/api/manufacturer/dashboard/route.ts`: Strictly restricts queries to `session.manufacturerId` or `ADMIN`. Isolates data exclusively to products manufactured by that factory. Computes retail channel stock, recent sales velocity, store shortages, and production signals (URGENT_SCALE_UP, INCREASE_BATCH, MAINTAIN_LEVEL, OBSERVE).
    - Built `app/manufacturer/page.tsx`: Complete dashboard containing all 6 working sections: Overview, My Products, Demand, Shortages, Production Signals, Profile. Protected by role authorization guards.
- Phase 4 — Admin Categorized Views Completed:
  - Architecture:
    - Designed and implemented a role-categorized Master Admin Console. Completely avoided generic unstructured activity feeds or flat unorganized user tables.
    - Categorized overview displays live database counts for all four public roles:
      - `CUSTOMERS [count]`
      - `RETAILERS [count]`
      - `SUPPLIERS [count]`
      - `MANUFACTURERS [count]`
    - Selecting any category renders the verified list of accounts with key operational indicators.
    - Selecting an individual account opens a comprehensive inspection modal powered by real PostgreSQL queries:
      - Customer: Account details, login identifier, demo password hint, lifetime spend, order history with items and store details.
      - Retailer: Account details, shop name, category, persisted coordinates/distance, live inventory (quantities, store prices, stock statuses, demand levels), offline bills list, and customer orders.
      - Supplier: Account details, company profile, supplied products catalog with demand signals, retailer stocking levels, and real shortages.
      - Manufacturer: Account details, factory profile, manufactured products list with sales velocity and shortage flags, and shelf-level inventory across retail partners.
  - Endpoints:
    - `GET /api/admin/overview`: Strict admin authorization (`Role.ADMIN`). Returns live database counts of customers, retailers, suppliers, manufacturers, products, orders, and bills.
    - `GET /api/admin/users?role=[ROLE]`: Strict admin authorization. Queries and transforms role-specific database models with relational aggregations.
    - `GET /api/admin/user/[id]`: Strict admin authorization. Deep drill-down retrieving real normalized relational data for the selected entity.
  - User Interface:
    - Built `app/admin/page.tsx`: Premium Mantine-based categorized dashboard with interactive role cards, responsive users table, inspect profile modals with tabbed drilldowns, and strict admin role access alert.
  - Verification & Testing:
    - `scripts/verify_phase4_admin.ts` (`npm run verify:admin`) passed 45/45 tests:
      - Verified System Administrator account in PostgreSQL.
      - Verified unauthenticated access to `/api/admin/overview` returns HTTP 403 Forbidden.
      - Verified non-admin authenticated users (Customer) cannot access `/api/admin/overview` or `/api/admin/users` (HTTP 403 Forbidden).
      - Verified categorized role counts in `/api/admin/overview` match database state.
      - Verified `/api/admin/users?role=CUSTOMER` and inspected individual customer profile with real orders.
      - Verified `/api/admin/users?role=RETAILER` contains seeded stores (e.g. Sharma Electronics, Mobile World) and deep inspection exposes live inventory, bills, and orders.
      - Verified `/api/admin/users?role=SUPPLIER` returns suppliers and inspection shows supplied products, retailer demand, and shortages without leaking non-supplied products.
      - Verified `/api/admin/users?role=MANUFACTURER` returns manufacturers and inspection shows manufactured lines and channel inventory.
    - TypeScript: `npx tsc --noEmit` passed with 0 errors.
    - Regression: `npm run verify:sorting` passed all 6 dual-axis sorting combinations.
    - Regression: `npm run verify:auth` passed 10/10 tests.
    - Regression: `npm run verify:register` passed 100%.
    - Regression: `npm run verify:dashboards` passed 30/30 tests.
- Phase 5 — Real Supplier & Manufacturer Demand Relationships Completed:
  - Ground-Truth Architecture:
    - Connected Supplier and Manufacturer dashboards directly to PostgreSQL `Inventory`, `Bill`, `BillItem`, `Order`, and `OrderItem` tables.
    - Zero disconnected fake numbers or ungrounded statistics. Every metric is computed dynamically from real transactional history.
    - Deterministic demand signals computed via `calculateDemandSignals` using real pickup order items and POS billing items.
  - Strict Product Isolation & No Cross-Company Leakage:
    - If Supplier A supplies `USB-C Cable` and Supplier B supplies `HDMI Cable`, Supplier A receives data exclusively for `USB-C Cable` and zero rows for `HDMI Cable`.
    - If Manufacturer A produces `USB-C Cable` and Manufacturer B produces `HDMI Cable`, Manufacturer A receives production signals and store inventory exclusively for `USB-C Cable`.
    - Cross-company leakage is prevented at the database query layer (`where: { productId: { in: productIds } }`).
  - Real-Time Responsiveness:
    - Walk-in counter POS bills (`/retailer/billing`) and customer pickup orders (`/checkout`) decrement store inventory atomically and immediately reflect in:
      - Retailer inventory (`/retailer/inventory`)
      - Supplier dashboard stock tracking and shortage alerts (`/supplier`)
      - Manufacturer channel stock statuses and production signals (`/manufacturer`)
  - Verification & Testing:
    - `scripts/verify_phase5_demand_relationships.ts` (`npm run verify:relationships`) passed 18/18 tests:
      - Validated distinct supplier product isolation (Supplier A sees USB-C Cable, cannot see HDMI Cable; Supplier B sees HDMI Cable, cannot see USB-C Cable).
      - Validated distinct manufacturer product isolation (Manufacturer A sees USB-C Cable, cannot see HDMI Cable; Manufacturer B sees HDMI Cable, cannot see USB-C Cable).
      - Verified real-time transaction linkage: created a test POS bill at Sharma Electronics, confirmed immediate stock decrement in Supplier A dashboard (12 -> 11) and updated sales velocity in Manufacturer A dashboard.
      - Successfully cleaned up test records and restored Sharma Electronics stock to exact baseline.
    - TypeScript: `npx tsc --noEmit` passed with 0 errors.
    - Regression: `npm run verify:sorting` passed all 6 dual-axis sorting combinations.
    - Regression: `npm run verify:auth` passed 10/10 tests.
    - Regression: `npm run verify:register` passed 100%.
    - Regression: `npm run verify:dashboards` passed 30/30 tests.
    - Regression: `npm run verify:admin` passed 45/45 tests.
- Phase 6 — Demo Data & Complete Integration Testing Completed:
  - Multi-Role Demo Data Generation:
    - Updated `prisma/seed.ts` with comprehensive, internally consistent demo data across all four public roles and administrator:
      - Customers: Multiple accounts (Rahul Patil, Priya Sharma, Amit Deshmukh) with active pickup orders (`SYN-ORD-1001`, `SYN-ORD-1002`, `SYN-ORD-1003`) across stores.
      - Retailers: All 5 seeded retailers preserved with working user accounts, credentials (`retailer123`), inventory, offline POS bills (`POS-SHARMA-001`, `POS-SHARMA-002`, `POS-MOBILE-001`), and pickup orders.
      - Suppliers: Multiple accounts:
        - Apex Electronics Distribution (`supplier@synapse.demo` / `supplier123`), supplying `USB-C Cable`, `HDMI Cable`, `Wireless Mouse`, `Ethernet Cable`.
        - Marathwada Mobile Wholesale (`wholesale@synapse.demo` / `supplier123`), supplying `Phone Charger`, `Power Bank`, `Screen Guard`, `Type-C Adapter`, `Earphones`.
      - Manufacturers: Multiple accounts:
        - Tata Cables & Hardware Mfg (`manufacturer@synapse.demo` / `manufacturer123`), manufacturing `USB-C Cable`, `HDMI Cable`, `Ethernet Cable`.
        - Precision Power Technologies (`precision@synapse.demo` / `manufacturer123`), manufacturing `Phone Charger`, `Power Bank`, `Extension Board`.
    - Protected Sorting Baseline Preserved:
      - Sharma Electronics: USB-C Cable = 12 units (₹299)
      - Mobile World: USB-C Cable = 4 units (₹279)
      - Latur General Store: USB-C Cable = 0 units (₹310)
      - Sai Computer & Mobile: USB-C Cable = 5 units (₹299)
  - Master Integration Test Suite:
    - Built and executed `scripts/verify_phase6_integration.ts` (`npm run verify:integration`):
      - 36/36 tests passed covering all user requirements:
        1. Customer registration end-to-end
        2. Retailer registration end-to-end
        3. Supplier registration end-to-end
        4. Manufacturer registration end-to-end
        5. Email login
        6. Phone login
        7. Admin login (admin/admin)
        8. Role redirects
        9. Server-side authorization guards (HTTP 403)
        10. Category search in registration
        11. Other custom category persistence
        12. Supplier multi-select product persistence
        13. Manufacturer multi-select product persistence
        14. Manual product creation
        15. Duplicate product prevention (exact single Product row)
        16. Location generation (0.2 km - 1.5 km range)
        17. Location persistence across reloads
        18. Customer Admin view
        19. Retailer Admin view
        20. Supplier Admin view
        21. Manufacturer Admin view
        22. Retailer inventory
        23. Retailer billing
        24. Retailer online sales
        25. Customer searches
        26. Customer orders
        27. Supplier restrictions
        28. Manufacturer restrictions
        29. Supplier shortages
        30. Manufacturer demand
        31. Retailer bill filters (offline, online, all)
        32. Existing cart verification
        33. Existing order tracking lifecycle
        34. Existing inventory verification
        35. Existing demand intelligence
        36. Protected sorting regression verification (Sharma recommended first)
  - Regression Results Across All Suites:
    - `npm run verify:integration` passed (36/36 tests).
    - `npm run verify:sorting` passed (6/6 combinations).
    - `npm run verify:auth` passed (10/10 tests).
    - `npm run verify:register` passed (100%).
    - `npm run verify:dashboards` passed (30/30 tests).
    - `npm run verify:admin` passed (45/45 tests).
    - `npm run verify:relationships` passed (18/18 tests).
    - `npx tsc --noEmit` passed (0 errors).
- Phase 7 — Final Documentation & Full Regression Verification Completed:
  - Full codebase inspection confirmed zero TypeScript errors (`npx tsc --noEmit` clean).
  - Browser and terminal verified: zero React render-phase warnings, zero hydration warnings.
  - Dual-axis sorting fully preserved (3 primary sort options + independent distance toggle).
  - All 5 roles verified with real PostgreSQL relationships and zero fake UI controls or static placeholders.
  - All verification suites executed and passing 100%.
- Phase 8 — Authenticated NavigationHeader & Real Logout Resolution Completed:
  - **Issue Reported**:
    When logged in as Supplier, the header recognized the session and displayed `[Supplier] Apex Electronics Distribution | Sign Out`.
    When logged in as Retailer, the user entered the retailer dashboard with live data, but the header incorrectly showed `Sign In` / `Sign Up`.
  - **Root Cause Identified**:
    1. In `components/NavigationHeader.tsx`, `useQuery` for `["auth_me"]` had `staleTime: 60000`. When visiting `/login`, the unauthenticated state `{ user: null }` was fetched and cached for 60 seconds.
    2. In `app/login/page.tsx` and `app/signup/page.tsx`, upon successful authentication, `router.push()` was called without populating or invalidating the TanStack React Query cache for `["auth_me"]`.
    3. Route Destination Disparity: When Supplier logged in, they were redirected to `/supplier`, which mounted a component querying `["auth_me"]` with default `staleTime: 0`, inadvertently triggering an immediate cache refresh. In contrast, Retailer was redirected to `/retailer/orders`, which only queried `["orders"]` and never called `["auth_me"]`. Thus, `NavigationHeader` remained stuck rendering the stale cached `{ user: null }` for 60 seconds.
    4. Logout handling in `NavigationHeader.tsx` did not immediately clear query state synchronously before navigation.
  - **Exact Fix Implemented**:
    1. `components/NavigationHeader.tsx`:
       - Changed `staleTime: 0`, added `refetchOnMount: true` and `refetchOnWindowFocus: true`, and added `cache: "no-store"` to `/api/auth/me`.
       - Updated `handleLogout` to immediately set query data to `{ user: null }` and invalidate queries before pushing to `/login`.
    2. `app/login/page.tsx`:
       - Injected `useQueryClient` and immediately updated `["auth_me"]` cache via `queryClient.setQueryData(["auth_me"], { user: data.user })` and `queryClient.invalidateQueries({ queryKey: ["auth_me"] })`.
    3. `app/signup/page.tsx`:
       - Updated registration completion handler to likewise update `queryClient` with `data.user`.
    4. `app/api/auth/me/route.ts`:
       - Exported `dynamic = "force-dynamic"` and added `Cache-Control: "no-store, no-cache, must-revalidate"` headers.
    5. Role Dashboards (`app/retailer/page.tsx`, `app/supplier/page.tsx`, `app/manufacturer/page.tsx`):
       - Updated unauthorized access guards to check `!currentUser`, ensuring unauthenticated users and logged-out visitors are cleanly blocked with an "Access Restricted" alert.
  - **Files Changed**:
    - `components/NavigationHeader.tsx`
    - `app/login/page.tsx`
    - `app/signup/page.tsx`
    - `app/api/auth/me/route.ts`
    - `app/retailer/page.tsx`
    - `app/supplier/page.tsx`
    - `app/manufacturer/page.tsx`
    - `package.json`
    - `scripts/verify_authenticated_header.ts`
  - **Authentication & Session Behavior**:
    - All 5 roles (`CUSTOMER`, `RETAILER`, `SUPPLIER`, `MANUFACTURER`, `ADMIN`) are detected instantly upon login.
    - Header shows role badge (`CUSTOMER`, `RETAILER`, `SUPPLIER`, `MANUFACTURER`, `ADMIN`), user name, and "Sign Out".
  - **Logout Behavior**:
    - Clicking "Sign Out" calls real `POST /api/auth/logout`, sets `Max-Age=0` to destroy cookie, synchronously clears React Query auth state, resets header to "Sign In" / "Sign Up", and redirects to `/login`.
  - **Verification & Tests Run**:
    - `npx tsx scripts/verify_authenticated_header.ts` (or `npm run verify:header`): 65/65 passed across all 5 roles, logout, cookie invalidation, access restriction, and re-login.
    - `npm run verify:auth`: 10/10 passed.
    - `npm run verify:dashboards`: 30/30 passed.
    - `npm run verify:admin`: 45/45 passed.
    - `npm run verify:integration`: 36/36 passed.
    - `npm run verify:sorting`: 6/6 combinations passed.
    - `npx tsc --noEmit`: 0 errors.
- Phase 9 — Clean Auth Layout, Retailer Header Alignment & Root Landing Redirect:
  - **Issues Addressed**:
    1. `/login` and `/signup` showed the full application NavigationHeader (`Discover`, `Cart`, `My Orders`, etc.) above the authentication form.
    2. Retailer header wrapped `[RETAILER] Sharma Electronics Admin [Sign Out]` onto a second line because Mantine's `<Container size="lg">` was too narrow (1200px) and `<Group wrap="wrap">` forced wrapping.
    3. Root URL `http://localhost:3000/` opened customer search (`<SearchExperience />`) directly instead of landing unauthenticated visitors on `/login`.
  - **Exact Fixes Implemented**:
    1. `components/NavigationHeader.tsx`:
       - Added route-aware check: `if (pathname === "/login" || pathname === "/signup") return null;`. Clean authentication UI is now preserved on `/login` and `/signup` without duplicating the header.
       - Upgraded outer container to `<Container size="xl" px="md">` (1440px max width).
       - Changed header layout group to `wrap="nowrap"`.
       - Added `wrap="nowrap"` and `flexShrink: 0` to logo, navigation items, and user auth info with `overflowX: "auto"` on nav links.
       - All 5 retailer buttons (`Overview`, `Inventory`, `Pickup Orders`, `Billing / POS`, `Bill History`) and the authenticated identity (`[RETAILER] Sharma Electronics Admin [Sign Out]`) now render on a clean, single horizontal line on desktop.
    2. `app/page.tsx`:
       - Transformed into a dynamic server component that inspects `getSession()`.
       - Unauthenticated visitors landing on `/` are cleanly redirected to `/login` (HTTP 307).
       - Authenticated visitors landing on `/` are routed to their respective role homes (`/search`, `/retailer/orders`, `/supplier`, `/manufacturer`, `/admin`).
       - Direct access to legitimate application pages is completely preserved.
  - **Files Changed**:
    - `components/NavigationHeader.tsx`
    - `app/page.tsx`
    - `scripts/verify_authenticated_header.ts`
  - **Verification Results**:
    - `npm run verify:header`: 69/69 passed (100%).
    - `GET /` redirects to `/login` with HTTP 307 (verified).
    - `GET /login` and `GET /signup` omit NavigationHeader (verified).
    - Retailer header single-row layout verified across desktop viewports.
    - Full regression suites (`verify:auth`, `verify:dashboards`, `verify:admin`, `verify:integration`, `verify:sorting`, `npx tsc --noEmit`) pass 100%.
- Phase 10 — Customer Store Inventory & Direct Cart Feature:
  - **Feature Overview**:
    - Customers can click any retailer/store name (e.g., Sharma Electronics, Mobile World, Latur General Store, Sai Computer & Mobile) from the search results to navigate to that retailer's dedicated store inventory page (`/store/[retailerId]`).
    - The store inventory page displays store metadata (name, category, demo distance, operational status, address, phone) and that retailer's complete inventory from PostgreSQL.
  - **API Architecture (`GET /api/retailers/[id]`)**:
    - Validates retailer ID on the server and returns 404 for invalid IDs.
    - Strictly isolates inventory queries to `where: { retailerId: id }`.
    - Returns all catalog items associated with that store (including zero-quantity items).
    - Computes real-time demand signals using `calculateDemandSignals(productIds)` from `lib/demand.ts`.
    - Determines `effectivePrice`: respects retailer-specific price (`Inventory.price`) when set, falling back to base `Product.price`.
  - **Stock & Cart Business Rules**:
    - **Out-of-Stock Items (`quantity === 0`)**: Clearly rendered with red `OUT OF STOCK` badges and disabled "OUT OF STOCK" buttons.
    - **In-Stock Items (`quantity > 0`)**: Display stock badge (e.g. `12 IN STOCK`), demand badge, and quantity selector bounded by `1` and `quantity`.
    - **Cart Integration**: Directly integrates with existing `useCart().addItem()` in `lib/cart-context.tsx`.
    - **Single-Retailer Restriction**: Preserves existing single-store cart rule; adding an item from a different store automatically triggers the existing confirmation modal.
  - **In-Store Search & Filtering**:
    - Real-time "Search this store..." filter narrows products by name or category without querying other retailers.
    - Status segmented filter (`All`, `In Stock`, `Out of Stock`).
    - Prominent `[ ← Back to Search ]` button to return to `/search`.
  - **Search Sorting Integrity**:
    - Customer search dual-axis sorting (Recommended / Price Low→High / Price High→Low + independent Distance toggle) is strictly protected and remains 100% intact.
  - **Files Changed**:
    - `app/api/retailers/[id]/route.ts`: Enhanced inventory response with zero-stock support, retailer pricing, and demand signals.
    - `components/SearchExperience.tsx`: Wrapped store names in clickable Mantine `Anchor` linking to `/store/${stock.retailer.id}`.
    - `app/store/[retailerId]/page.tsx`: Full responsive Mantine store inventory page with in-store search, live stock, and cart actions.
    - `scripts/verify_customer_store_inventory.ts`: Comprehensive verification suite covering all 13 critical verification points.
    - `package.json`: Added `verify:store` script.
  - **Verification Results**:
    - `npm run verify:store`: 31/31 passed (100%).
    - `npm run verify:sorting`: 6/6 combinations passed (100%).
    - `npx tsc --noEmit`: 0 errors.
- Phase 11 — LAN Network Address Resolution in Dev Server:
  - **Issue**: Running `npm run dev -- -H 0.0.0.0` previously output `- Network: http://0.0.0.0:3000`. `0.0.0.0` is a bind address and cannot be opened directly from a mobile device or other computer on the LAN.
  - **Solution Implemented**:
    - Automatic, zero-hardcoding active LAN IPv4 detection using Node.js built-ins (`os.networkInterfaces()` with adapter scoring and Windows `route print 0.0.0.0` gateway matching).
    - Filters out virtual/container adapters (VirtualBox, VMware, WSL, Docker, Hyper-V, loopback, 169.254.x.x link-local).
    - Prioritizes active physical adapters (Wi-Fi, Ethernet).
    - Clear fallback message (`- Network: Unable to detect LAN address`) if no LAN interface is reachable, keeping server bound to `0.0.0.0`.
    - Automated via `scripts/patch-next-network.js` run as `predev` in `package.json`, ensuring clean Next.js Turbopack startup without modifying application code.
    - Verified: `npm run dev -- -H 0.0.0.0` outputs `- Network: http://<LAN_IP>:3000` matching `ipconfig`.
  - **Files Changed**:
    - `scripts/detect-lan.js`: Standalone utility to detect and print LAN IP.
    - `scripts/patch-next-network.js`: Idempotent Next.js dev server network URL resolution patch.
    - `package.json`: Added `predev` and `detect:lan` scripts while keeping `"dev": "next dev"` intact.
  - **Verification Results**:
    - Output verified: `- Network: http://192.168.103.105:3000` (matching `ipconfig`).
    - HTTP 200 response verified on `http://192.168.103.105:3000/login`.
- Phase 12 — Retailer Data Isolation & Mutation Security:
  - **Problem Statement & Root Cause**:
    - Newly registered retailers (e.g. `shiv mobiles`) saw other retailers' data:
      1. `/retailer/inventory` showed 14 products belonging to demo retailer Sharma Electronics.
      2. `/retailer/orders` showed pickup orders belonging to Sharma Electronics and Sai Computer & Mobile.
      3. `/retailer/billing` had fallback to demo retailer (Sharma Electronics) when creating bills.
    - **Root Cause**:
      - `app/retailer/inventory/page.tsx`, `app/retailer/billing/page.tsx`, and `app/retailer/history/page.tsx` queried `/api/demo` which returned Sharma Electronics' ID instead of reading the active session from `/api/auth/me`.
      - `app/retailer/orders/page.tsx` called `/api/orders` without any retailer filtering or authentication context.
      - `app/api/inventory/route.ts` defaulted to `where: { name: { contains: "Sharma" } }` if `retailerId` was not provided, and accepted arbitrary client-provided `retailerId` without verifying session ownership.
      - `app/api/orders/route.ts` returned all system orders when `retailerId` was omitted, and did not check `session`.
      - `app/api/bills/route.ts` returned all bills globally on `GET` and did not verify session ownership on `POST`.
      - `app/api/inventory/[id]/route.ts` and `app/api/orders/[id]/route.ts` lacked session-based ownership checks for `GET`, `PATCH`, and `DELETE`.
  - **Resolution & Authorization Architecture**:
    - **Server Session as Single Source of Truth**:
      - In `app/api/inventory/route.ts`: When `session.role === Role.RETAILER`, the query is strictly scoped to `session.retailerId`. If a client passes a mismatched query param `?retailerId=...`, the server immediately rejects the request with HTTP 403 Forbidden.
      - In `POST /api/inventory`: Forces `payload.retailerId = session.retailerId`.
      - In `app/api/inventory/[id]/route.ts`: In `GET`, `PATCH`, and `DELETE`, verifies that the item belongs to `session.retailerId` (returns HTTP 403 if it belongs to another retailer).
      - In `app/api/orders/route.ts`: When `session.role === Role.RETAILER`, scopes query to `where.retailerId = session.retailerId` (and for customers, `where.customerId = session.id`). Returns HTTP 403 on mismatched client query params.
      - In `app/api/orders/[id]/route.ts`: Retailers can only `GET` or `PATCH` orders matching their own `session.retailerId`.
      - In `app/api/bills/route.ts`: When `session.role === Role.RETAILER`, `GET` scopes to `where.retailerId = session.retailerId`. In `POST`, forces `parsed.data.retailerId = session.retailerId` and returns 403 on mismatch.
    - **Client-Side Pages Fixed**:
      - `app/retailer/inventory/page.tsx`: Uses `useQuery({ queryKey: ["auth_me"], queryFn: ... })` from `/api/auth/me`, scopes inventory React Query cache key to `["inventory", retailerId]`, and removed `/api/demo` dependency.
      - `app/retailer/orders/page.tsx`: Uses `/api/auth/me`, passes `?retailerId=${retailerId}` to `/api/orders`, and scopes query key to `["retailer_orders", retailerId]`.
      - `app/retailer/billing/page.tsx`: Uses `/api/auth/me` to get `currentUser.retailerId`, with no fallback to demo.
      - `app/retailer/history/page.tsx`: Removed demo retailer fallback.
  - **Automated Regression Suite (`scripts/verify_retailer_isolation.ts`)**:
    - Registered fresh retailer (`Shiv Mobiles Test`) through registration API.
    - Verified 0 inventory items, 0 pickup orders, 0 bills, and ₹0 revenue.
    - Tested cross-retailer read isolation (Sharma, Mobile World, Shiv Mobiles return 403 on unauthorized access).
    - Tested cross-retailer mutation security (Shiv Mobiles attempting PATCH/DELETE on Sharma inventory returns 403 and leaves Sharma stock untouched).
    - Tested cross-retailer order mutation security (Shiv Mobiles attempting PATCH on Sharma order returns 403).
    - Verified existing retailer data preservation (Sharma and Mobile World retain their 14 inventory records).
    - Verified customer search continues to index all retailers correctly.
  - **Verification Results**:
    - `npm run verify:retailer-isolation`: 37 / 37 passed (100%).
    - `npm run verify:store`: 31 / 31 passed (100%).
    - `npm run verify:sorting`: 6 / 6 combinations passed (100%).
    - `npm run verify:dashboards`: 30 / 30 passed (100%).
    - `npm run verify:admin`: 45 / 45 passed (100%).
    - `npm run verify:flow`: 100% passed.
    - `npm run verify:cart`: 100% passed.
    - `npm run verify:delete`: 10 / 10 passed (100%).
    - `npx tsc --noEmit`: 0 errors.
- Phase 13 — Dynamic Next.js 16 LAN Dev Origin Authorization (`allowedDevOrigins`):
  - **Issue**:
    - When accessing the application across LAN via dynamic IP (e.g. `http://192.163.7.105:3000`), Next.js 16.3.6's development security guard (`blockCrossSiteDEV`) blocked dev resources and logged:
      `Blocked cross-origin request to Next.js dev resource /_next/hmr from "192.163.7.105"`
      `Blocked cross-origin request to Next.js dev resource /__nextjs_font/geist-latin.woff2 from "192.163.7.105"`
    - The previous configuration in `next.config.ts` had a static list of previously used IPs (`192.168.103.105`), which broke whenever the machine's DHCP lease or network changed.
  - **Solution Implemented**:
    - Extended `scripts/detect-lan.js` with `getAllLanIps()`, which dynamically inspects active physical network adapters and routing tables to retrieve all active physical LAN IPv4 addresses without hardcoding.
    - Updated `next.config.ts` to dynamically calculate `allowedDevOrigins` from `process.env.SYNAPSE_LAN_IP || getAllLanIps() || [getActiveLanIp()]`.
    - Generated both hostname (e.g. `192.163.7.105`) and origin with port (e.g. `192.163.7.105:3000`) dynamically for all active network interfaces.
    - Scoped `allowedDevOrigins` strictly to development (`process.env.NODE_ENV !== "production"`), keeping production builds clean and unmodified.
    - Preserved Turbopack, `"dev": "next dev"`, `predev` LAN network patching, and the automatic terminal output (`Network: http://<actual-LAN-IP>:3000`).
  - **Verification Results**:
    - Dev server starts cleanly with `npm run dev`:
      ```
      ▲ Next.js 16.3.6 (Turbopack)
      - Local:   http://localhost:3000
      - Network: http://192.163.7.105:3000
      ```
    - Accessing `http://192.163.7.105:3000/login` produces HTTP 200 with zero `allowedDevOrigins` warnings in server logs.
    - `/_next/hmr` and `/__nextjs_font/*` requests pass cleanly without 403 blocks.
    - `npx tsc --noEmit`: 0 errors.
- Phase 14 — Customer Mobile Navigation & Responsive Drawer (`NavigationHeader.tsx`):
  - **Issue**:
    - On desktop/laptop viewports (>= 768px), the customer header displayed Discover, Cart, My Orders, Customer name, and Sign Out horizontally.
    - On phone/mobile viewports (< 768px, including 360px, 375px, 390px, 430px), the horizontal navigation elements were cramped and pushed outside or hidden by the logo and user auth controls.
  - **Solution Implemented**:
    - Preserved desktop horizontal bar (`visibleFrom="sm"` / >= 768px): `Synapse | Discover | Cart | My Orders | [CUSTOMER] Rahul Patil | Sign Out`.
    - Added responsive customer mobile navigation pattern (`hiddenFrom="sm"` / < 768px):
      - Top bar: Synapse logo on left, Mantine `<Burger>` menu button on right (with `aria-label="Toggle customer navigation menu"`).
      - Clicking the Burger opens a sleek Mantine `<Drawer position="right" size="xs">` with touch-friendly navigation links:
        - 🔎 **Discover**: links to `/search` (and highlighted on `/` or `/search`).
        - 🛒 **Cart**: links to `/cart` (shows `Cart (N)` with count badge when `itemCount > 0`, `Cart` when 0; highlighted on `/cart`).
        - 📦 **My Orders**: links to `/orders` (highlighted on `/orders`).
        - Divider.
        - 👤 **Customer Account**: user role badge and customer name (`Rahul Patil`).
        - 🚪 **Sign Out**: prominent button calling `handleLogout()` and clearing session.
        - (Or Sign In / Sign Up when unauthenticated).
    - Auto-close behavior: drawer closes upon selecting any navigation link, clicking overlay outside, pressing Escape, or clicking the built-in close button.
    - Preserved non-customer navigation: Retailer, Supplier, Manufacturer, and Admin headers remain untouched.
    - Overflow safety: top bar content on mobile takes ~152px, comfortably fitting within all mobile screens down to 360px without horizontal overflow.
  - **Files Changed**:
    - `components/NavigationHeader.tsx`: Integrated Mantine `Burger`, `Drawer`, `NavLink`, `useDisclosure`, responsive `visibleFrom="sm"` / `hiddenFrom="sm"`, and auto-close on pathname change.
    - `scripts/verify_customer_mobile_nav.ts`: Comprehensive verification suite testing responsive classes, drawer navigation items, active highlighting, cart count, clean auth pages, and overflow safety across 360px, 375px, 390px, 430px, 768px, 1280px, and 1440px.
    - `package.json`: Added `verify:mobile-nav` script.
  - **Verification Results**:
    - `npm run verify:mobile-nav`: **34 / 34 passed (100%)**.
    - `npm run verify:header`: **69 / 69 passed (100%)**.
    - `npm run verify:retailer-isolation`: **37 / 37 passed (100%)**.
    - `npm run verify:sorting`: **6 / 6 combinations passed (100%)**.
    - `npm run verify:store`: **31 / 31 passed (100%)**.
    - `npx tsc --noEmit`: **0 errors**.
- Phase 15 — Retailer Navigation Header Display Name Fix (Removal of "Admin" Suffix):
  - **Issue**:
    - The global navigation header rendered `RETAILER | Sharma Electronics Admin | Sign Out` when authenticated as a retailer instead of `RETAILER | Sharma Electronics | Sign Out`.
    - Traced root cause:
      1. In database seeding (`prisma/seed.ts`), retailer users were created with `userName: "Sharma Electronics Admin"` and `storeName: "Sharma Electronics"`.
      2. The auth session builder `buildUserSession(userId)` in `lib/auth.ts` only selected `{ retailer: { select: { id: true } } }` and set `name: user.name` (the user account name containing `"Admin"`) rather than mapping the retailer's actual shop name from `user.retailer.name`.
      3. Global header `components/NavigationHeader.tsx` directly rendered `currentUser.name` next to the `RETAILER` badge.
  - **Solution Implemented**:
    1. **Session & Auth Display Name Mapping (`lib/auth.ts`)**:
       - Updated `AuthSession` interface to include optional `shopName?: string`.
       - Updated `buildUserSession(userId)` to include `retailer: { select: { id: true, name: true } }`.
       - Dynamically mapped `name: user.role === Role.RETAILER ? (user.retailer?.name || user.name.replace(/\s+Admin$/i, "")) : user.name` and attached `shopName: user.retailer?.name`.
       - Added safety in `decodeSession(token)` to strip trailing `" Admin"` from retailer tokens for pre-existing session cookies without requiring users to re-login.
    2. **Global Navigation Header (`components/NavigationHeader.tsx`)**:
       - Updated retailer header identity text to dynamically render `currentUser.role === Role.RETAILER ? (currentUser.shopName || currentUser.name?.replace(/\s+Admin$/i, "") || currentUser.name) : currentUser.name`.
       - Preserved `RETAILER` badge and `Sign Out` button unchanged.
       - Preserved customer, supplier, and manufacturer header behavior and all role permissions/guards.
    3. **Seed & Database Non-Destructive Alignment (`prisma/seed.ts`)**:
       - Updated `prisma/seed.ts` `retailerDefinitions` so `userName` matches `storeName` (e.g. `"Sharma Electronics"`, `"Mobile World"`, etc.) without the `"Admin"` suffix for future seed runs.
       - Non-destructively updated existing `User.name` records in the database for seeded retailers to align with their store names, preserving all IDs, relations, orders, bills, and inventory intact without resetting the database.
    4. **Verification Test Suite (`scripts/verify_authenticated_header.ts`)**:
       - Added explicit assertions ensuring Retailer display name does NOT contain `"Admin"` and strictly matches `"Sharma Electronics"`.
       - Added Section 7 testing dynamic shop name mapping across multiple distinct retailers (`Mobile World`, `Latur General Store`).
  - **Files Changed**:
    - `lib/auth.ts`: Added `shopName` to `AuthSession`, updated `buildUserSession` to map `user.retailer.name`, and updated `decodeSession`.
    - `components/NavigationHeader.tsx`: Dynamic shop name resolution in the header.
    - `prisma/seed.ts`: Cleaned up `userName` in `retailerDefinitions` to remove `"Admin"`.
    - `scripts/verify_authenticated_header.ts`: Extended verification with strict `"Admin"` absence checks and dynamic multi-retailer tests.
  - **Verification Results**:
    - `npx tsx scripts/verify_authenticated_header.ts`: **77 / 77 passed (100%)**.
    - `npx tsx scripts/verify_phase1_auth.ts`: **10 / 10 passed (100%)**.
    - `npx tsx scripts/verify_customer_mobile_nav.ts`: **34 / 34 passed (100%)**.
    - `npx tsx scripts/verify_retailer_isolation.ts`: **37 / 37 passed (100%)**.
    - `npx tsx scripts/verify_cart_and_checkout.ts`: **100% passed**.
    - `npx tsc --noEmit`: **0 errors**.

## 20. Known Limitations

1. **Simulated Location**: Coordinates and distances (0.2 km – 1.5 km) are generated deterministically upon registration and persisted in PostgreSQL. Real GPS / Google Maps geocoding is deliberately not implemented for this prototype.
2. **Payment Processing**: Checkout simulates an instant authorized payment without real payment gateway credentials (Razorpay/Stripe).
3. **SMS Verification**: Mobile number authentication uses password-based login for prototype speed without requiring an external SMS OTP gateway.
4. **PWA Offline Service Worker**: Offline caching and service worker lifecycle will be added in a future milestone.

## 21. Future Work & Roadmap

1. **Google Maps API Integration**: Replace persisted dummy coordinates with live Google Maps Places Autocomplete and Distance Matrix API.
2. **Payment Gateway**: Integrate Razorpay or Stripe Webhooks for real UPI and card settlement.
3. **SMS / WhatsApp Order Notifications**: Notify customers when orders transition from `ACCEPTED` to `READY`.
4. **Supplier Automated Purchase Orders**: Allow retailers to click "Reorder" directly from their low-stock watchlist to dispatch a B2B order to their linked supplier.
5. **PWA Mobile App Packaging**: Enable full home screen installability with offline catalog caching.




