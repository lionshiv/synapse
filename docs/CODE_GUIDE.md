# SYNAPSE — Developer & Student Code Guide

> **An Educational Guide to the Architecture, Data Flow, and Implementation of Synapse.**  
> Written for B.Sc. Computer Applications students and developers learning modern fullstack web engineering.

---

## Table of Contents
1. [High-Level Architecture](#1-high-level-architecture)
2. [Next.js App Router & Component Patterns](#2-nextjs-app-router--component-patterns)
3. [The Single Source of Truth: PostgreSQL & Prisma](#3-the-single-source-of-truth-postgresql--prisma)
4. [Atomic Database Transactions (`prisma.$transaction`)](#4-atomic-database-transactions-prismatransaction)
5. [Client State & Persistence (`CartContext`)](#5-client-state--persistence-cartcontext)
6. [Server-State Caching, Polling & Invalidation (TanStack React Query)](#6-server-state-caching-polling--invalidation-tanstack-react-query)
7. [The Core Architecture Flows](#7-the-core-architecture-flows)
   - [Flow 1: Customer Product Discovery](#flow-1-customer-product-discovery)
   - [Flow 1B: Customer Retailer Store Browsing & Direct Cart Integration](#flow-1b-customer-retailer-store-browsing--direct-cart-integration)
   - [Flow 2: Customer Order Placement & Retailer Acceptance](#flow-2-customer-order-placement--retailer-acceptance)
   - [Flow 3: Retailer In-Store POS Billing](#flow-3-retailer-in-store-pos-billing)
   - [Flow 4: Retailer Inventory Management](#flow-4-retailer-inventory-management)
   - [Flow 5: Prototype Demand Intelligence Calculation](#flow-5-prototype-demand-intelligence-calculation)
8. [Step-by-Step 5–10 Minute Hackathon Demonstration Script](#8-step-by-step-510-minute-hackathon-demonstration-script)

---

## 1. High-Level Architecture

In modern fullstack applications, understanding how data travels between the user's screen and the persistent database is essential. Synapse follows a **layered client-server architecture**:

```
+-------------------------------------------------------------------------+
|                              WEB BROWSER                                |
|                                                                         |
|  [React UI / Mantine Components]                                        |
|         ▲                     │                                         |
|         │ (re-render)         │ (user action: click, search, checkout)  |
|         │                     ▼                                         |
|  [TanStack React Query Cache]  <───>  [CartContext (localStorage)]       |
|         ▲                                                               |
+---------┼───────────────────────────────────────────────────────────────+
          │ (HTTP fetch / JSON)
          ▼
+-------------------------------------------------------------------------+
|                           NEXT.JS SERVER (Node.js)                      |
|                                                                         |
|  [API Route Handlers: app/api/*]                                        |
|  - Input Validation with Zod                                            |
|  - Server-side calculation of totals (never trust client prices)        |
|  - Business rule checks (stock sufficiency, status progression)         |
|         ▲                                                               |
|         │                                                               |
|         ▼                                                               |
|  [Prisma Client ORM: lib/prisma.ts]                                     |
|  - Generates type-safe SQL queries                                      |
|  - Orchestrates atomic transactions via prisma.$transaction             |
+---------┼───────────────────────────────────────────────────────────────+
          │ (TCP connection / SQL queries)
          ▼
+-------------------------------------------------------------------------+
|                        POSTGRESQL DATABASE (Port 5432)                   |
|                                                                         |
|  Tables:                                                                |
|  - User, Retailer, Product                                              |
|  - Inventory (The Single Source of Truth for availability)              |
|  - Order, OrderItem                                                     |
|  - Bill, BillItem                                                       |
+-------------------------------------------------------------------------+
```

### Why this architecture matters:
- **Security & Integrity**: The client browser can be inspected or modified by anyone. Therefore, prices, totals, and inventory subtractions are **always calculated on the server**.
- **Live Reactivity without WebSockets**: Using TanStack React Query with short polling intervals (3 seconds), the client stays synchronized with the database with minimal complexity and zero socket connection overhead.

---

## 2. Next.js App Router & Component Patterns

Synapse is built on the **Next.js App Router** (`app/` directory).

### Server Components vs. Client Components
In Next.js:
1. **Server Components (Default)**: Render on the server into HTML. They cannot use browser APIs, hooks like `useState`, or event listeners like `onClick`.
   - *Example in Synapse*: `app/layout.tsx` is a Server Component that renders the HTML document wrapper and page metadata.
2. **Client Components (`"use client"`)**: Render interactively in the browser. They can hold state, respond to user events, use React Query, and access `localStorage`.
   - *Example in Synapse*: `app/cart/page.tsx`, `components/SearchExperience.tsx`, and `app/retailer/orders/page.tsx` begin with `"use client"`.

### Route Handlers (`app/api/*/route.ts`)
Instead of needing a separate Express.js server, Next.js provides backend API routes directly inside `app/api/`:
- `export async function GET(request: Request)`: Handles HTTP `GET` requests.
- `export async function POST(request: Request)`: Handles HTTP `POST` requests.
- `export async function PATCH(request: Request)`: Handles HTTP `PATCH` requests.

---

## 3. The Single Source of Truth: PostgreSQL & Prisma

In e-commerce, **inventory must never become negative**, and two customers must never buy the last unit at the same time.

In Synapse, the `Inventory` table is the **sole source of truth**:
```prisma
model Inventory {
  id         String   @id @default(cuid())
  retailerId String
  productId  String
  quantity   Int      @default(0)
  updatedAt  DateTime @updatedAt
  retailer   Retailer @relation(fields: [retailerId], references: [id], onDelete: Cascade)
  product    Product  @relation(fields: [productId], references: [id])

  @@unique([retailerId, productId])
}
```

### Key Database Design Decisions:
- `@@unique([retailerId, productId])`: Guarantees that a store cannot have duplicate inventory rows for the same product.
- `quantity Int @default(0)`: Integer representation of physical units currently sitting on store shelves.
- `onDelete: Cascade`: If a retailer is deleted, their associated inventory rows are automatically cleaned up.

---

## 4. Atomic Database Transactions (`prisma.$transaction`)

An **atomic transaction** adheres to the "all-or-nothing" rule of database transactions (the **A** in ACID):
> *Either all operations in the transaction succeed, or the entire transaction is rolled back and the database remains untouched.*

### Real Synapse Code Example: Accepting an Order
In [`app/api/orders/[id]/route.ts`](file:///d:/synapse-prototype/synapse/app/api/orders/[id]/route.ts):

```typescript
const updated = await prisma.$transaction(async (tx) => {
  // Step 1: Fetch the order inside the transaction
  const order = await tx.order.findUnique({
    where: { id },
    include: { items: { include: { product: true } } },
  });

  if (!order) throw new Error("Order not found.");

  // Step 2: Prevent double deductions — only PENDING orders can be accepted
  if (order.status !== OrderStatus.PENDING) {
    throw new Error("Only pending orders can be accepted.");
  }

  // Step 3: Validate stock for ALL items before deducting any stock
  for (const item of order.items) {
    const inventory = await tx.inventory.findUnique({
      where: {
        retailerId_productId: {
          retailerId: order.retailerId,
          productId: item.productId,
        },
      },
    });

    if (!inventory || inventory.quantity < item.quantity) {
      // If ANY item has insufficient stock, THROW an error.
      // This aborts the transaction immediately and rolls back everything!
      throw new Error(
        `Insufficient stock for "${item.product.name}". Requested: ${item.quantity}, Available: ${inventory?.quantity ?? 0}.`
      );
    }

    // Step 4: Decrement inventory atomically
    await tx.inventory.update({
      where: { id: inventory.id },
      data: { quantity: { decrement: item.quantity } },
    });
  }

  // Step 5: Update order status to ACCEPTED
  return tx.order.update({
    where: { id },
    data: { status: OrderStatus.ACCEPTED },
  });
});
```

### Why this is critical for students to understand:
If a customer orders 2 USB-C Cables and 1 Wireless Mouse, and the cables are in stock but the mouse is out of stock, throwing an error inside `$transaction` ensures that **no cables are deducted**. Without a transaction, the store's inventory would be corrupted with a partial deduction!

---

## 5. Client State & Persistence (`CartContext`)

In [`lib/cart-context.tsx`](file:///d:/synapse-prototype/synapse/lib/cart-context.tsx), React Context is used to provide global shopping cart state without requiring heavy external libraries like Redux.

### Core Features of Synapse's Cart:
1. **Local Storage Synchronization**:
   - On component mount, the cart is read from `localStorage.getItem("synapse_cart")`.
   - Whenever items change, `localStorage.setItem("synapse_cart", JSON.stringify({ retailer, items }))` is called.
   - This ensures the cart survives page refreshes and navigation.
2. **Single-Store Policy**:
   - Because a customer physically travels to pick up an order, an order cannot be split across multiple stores.
   - If a customer has items from *Sharma Electronics* and tries to add an item from *Mobile World*, a Mantine `Modal` opens asking:
     > *"Your cart already contains items from Sharma Electronics. Start a new cart to shop from Mobile World?"*
3. **Client-Side Stock Bounding**:
   - When the user clicks `+` in the cart, the quantity is capped at `item.availableStock`.

---

## 6. Server-State Caching, Polling & Invalidation (TanStack React Query)

Instead of manually writing `fetch` inside `useEffect`, Synapse uses **TanStack React Query**:

```typescript
const result = useQuery({
  queryKey: ["search", searchTerm],
  queryFn: () => fetchProducts(searchTerm),
  refetchInterval: 3000, // Polls every 3 seconds
});
```

### Key Concepts:
1. **Query Keys (`queryKey`)**: Caches results uniquely by identifier (e.g. `["order-detail", id]`).
2. **Short Polling (`refetchInterval: 3000`)**: Queries the backend every 3 seconds while the screen is open. When the store owner accepts an order on their laptop, the customer's phone status changes from `PENDING` to `ACCEPTED` within 3 seconds automatically!
3. **Conditional Polling**:
   In [`app/orders/[id]/page.tsx`](file:///d:/synapse-prototype/synapse/app/orders/[id]/page.tsx):
   ```typescript
   refetchInterval: (query) => {
     const status = query.state.data?.status;
     // Stop polling once the order reaches a terminal state!
     if (status === "COMPLETED" || status === "CANCELLED") return false;
     return 3000;
   }
   ```
4. **Cache Invalidation (`client.invalidateQueries`)**:
   When an action occurs (such as saving a bill or placing an order), we immediately tell React Query that existing caches are stale:
   ```typescript
   client.invalidateQueries({ queryKey: ["inventory"] });
   client.invalidateQueries({ queryKey: ["search"] });
   ```
   This triggers an immediate background refetch so screens display fresh data instantly.

---

## 7. The 5 Core Architecture Flows

### Flow 1: Customer Product Discovery
```
Customer types "USB-C Cable" on /search
       │
       ▼
GET /api/search?q=USB-C
       │
       ├─► Prisma queries Product where name contains "USB-C"
       ├─► Includes Inventory where quantity > 0 & joins Retailer
       ├─► Calls calculateDemandSignals() in lib/demand.ts
       │
       ▼
JSON Response contains products, nearby stock, and Demand Signal ("🔥 High Demand")
       │
       ▼
React Query renders store cards with live stock badges & "+ Cart" buttons
```

### Flow 1B: Customer Retailer Store Browsing & Direct Cart Integration
```
Customer clicks retailer store name (e.g. "Sharma Electronics") from search results
       │
       ▼
GET /api/retailers/[id]
       ├─► Validates retailer ID on the server (returns 404 if invalid)
       ├─► Queries Inventory where retailerId matches selected store
       ├─► Includes both in-stock (quantity > 0) and out-of-stock (quantity = 0) items
       ├─► Calculates demand signals using calculateDemandSignals(productIds) in lib/demand.ts
       ├─► Sets effective price: prefers Inventory.price (retailer override) over Product.price
       ▼
Store Inventory Page (/store/[retailerId]) renders:
       ├─► Store header: name, category, demo distance, operational status, address, phone
       ├─► [ ← Back to Search ] link to return smoothly to search
       ├─► "Search this store..." dynamic client-side inventory search
       ├─► Inventory cards with product details, demand badges, retailer prices, and stock badges
       │
       ├─► If quantity === 0:
       │     - Displays red "OUT OF STOCK" badge
       │     - "OUT OF STOCK" button is disabled (preventing cart addition)
       │
       └─► If quantity > 0:
             - Displays green "X IN STOCK" badge
             - Quantity selector bounded between 1 and available stock
             - Clicking [Add to Cart] invokes existing useCart().addItem()
             - Enforces single-retailer cart rule (triggers switch-store confirmation modal if cart has items from another store)
```

### Flow 2: Customer Order Placement & Retailer Acceptance
```
Customer clicks "Place Pay & Pick-up Order" on /checkout
       │
       ▼
POST /api/orders
       ├─► Validates customer and products
       ├─► Recalculates totals server-side (total = sum(price * qty))
       ├─► Creates Order record with status PENDING
       │   (INVENTORY IS NOT DEDUCTED YET)
       ▼
Cart cleared → Customer redirected to /orders/[id] (Status: Order Placed)
       │
       ▼
Retailer sees order on /retailer/orders → clicks "Accept Order & Deduct Stock"
       │
       ▼
PATCH /api/orders/[id] with { status: "ACCEPTED" }
       ├─► prisma.$transaction starts
       ├─► Verifies order is currently PENDING (prevents double acceptance)
       ├─► Verifies live stock >= requested quantity
       ├─► Decrements Inventory: quantity = quantity - requested
       ├─► Sets order.status = ACCEPTED
       ├─► Transaction commits
       ▼
Customer's /orders/[id] screen polls and automatically updates timeline to:
"Accepted by Store"
```

### Flow 3: Retailer In-Store POS Billing
```
Retailer opens /retailer/billing → adds 1 USB-C Cable → clicks "Save Bill"
       │
       ▼
POST /api/bills
       ├─► prisma.$transaction starts
       ├─► Verifies store stock > 0
       ├─► Creates Bill & BillItem records
       ├─► Decrements Inventory: quantity = quantity - billQuantity
       ├─► Transaction commits
       ▼
Bill saved → Query cache invalidated
       │
       ▼
Customer searching for USB-C Cable immediately sees stock decrease
```

### Flow 4: Retailer Inventory Management
```
Retailer opens /retailer/inventory
       │
       ▼
GET /api/inventory?retailerId=...
       ├─► Fetches all products in store's inventory
       ├─► Attaches Demand Signal based on actual sales
       ▼
Displays KPI cards & table with status:
- quantity === 0  --> OUT OF STOCK (Red)
- quantity <= 5   --> LOW STOCK (Orange)
- quantity > 5    --> IN STOCK (Green)
       │
       ▼
Retailer clicks "Update Stock" → Enters new integer quantity (e.g. 20)
       │
       ▼
PATCH /api/inventory/[id] with { quantity: 20 }
       ├─► Validates integer >= 0 (rejects negative numbers)
       ├─► Updates PostgreSQL Inventory record
       ▼
Customer search and store pages instantly reflect 20 units available!
```

### Flow 5: Prototype Demand Intelligence Calculation
```
GET /api/demand
       │
       ▼
lib/demand.ts executes two database aggregations:
1. prisma.orderItem.groupBy({
     where: { order: { status: in [ACCEPTED, READY, COMPLETED] } },
     _sum: { quantity: true }
   })
2. prisma.billItem.groupBy({
     _sum: { quantity: true }
   })
       │
       ▼
Total Sales = Order Sales + Bill Sales
       │
       ▼
Classifies product deterministically:
- 0 sales: NONE ("No demand signal yet")
- 1–3 sales: LOW ("Low Demand")
- 4–7 sales: MEDIUM ("⚡ Moderate Demand")
- 8+ sales: HIGH ("🔥 High Demand")
       │
       ▼
Displayed on /search product cards & /retailer/inventory table
```

---

## 8. Step-by-Step 5–10 Minute Hackathon Demonstration Script

This scripted scenario is designed to showcase the synchronized architecture to evaluators.

### Preparation Before the Demo (1 minute)
1. Ensure the dev server is running with network access:
   ```bash
   npm run dev -- -H 0.0.0.0
   ```
   *(Next.js binds to `0.0.0.0` and automatically detects and prints your usable LAN IPv4 address under `- Network: http://<LAN_IP>:3000`)*.
2. Reset the database to the clean demo baseline:
   ```bash
   npm run reset:baseline
   ```
3. Open on your **Laptop**: `http://localhost:3000` (`localhost` connects to the local computer).
4. Open on your **Smartphone** (connected to the same Wi-Fi network): `http://<DETECTED_LAN_IP>:3000` *(use the exact LAN IP shown in the terminal output)*.

---

### Act 1: The Shopper's Problem (Smartphone)
1. **Shopper Search**: On the phone, type `USB-C Cable` into the search box.
2. **Live Store Discovery**: Show the evaluators that *Sharma Electronics* has **12 in stock**, *Mobile World* has **4 in stock**, and *Latur General Store* has **0 in stock** (Out of stock).
3. **Demand Signal**: Point out the badge: `🔥 High Demand (14 sold)`. Explain that this is calculated deterministically from real sales.
4. **Add to Cart**: Click `+ Cart` on *Sharma Electronics*.
5. **Review Cart**: Open `/cart` on the phone. Show the store name, unit price (₹299), and quantity.
6. **Checkout**: Click *Proceed to Checkout*, review the pickup location, and click **Place Pay & Pick-up Order**.
7. **Live Tracking**: Show that the phone automatically redirects to `/orders/[id]`. The timeline highlights:
   $$\mathbf{[Order \; Placed \; (PENDING)]} \longrightarrow [\text{Accepted}] \longrightarrow [\text{Ready}] \longrightarrow [\text{Completed}]$$

---

### Act 2: The Retailer's Response (Laptop)
8. **Switch Role**: On the laptop navigation bar, toggle the switcher to **🏪 Retailer**.
9. **Incoming Pickup Orders**: Click **📋 Pickup Orders** (`/retailer/orders`).
10. **Live Order Arrival**: The order just placed on the phone appears at the top of the list with status `PENDING`.
11. **Accept the Order**: Click **Accept Order & Deduct Stock**.
12. **Live Verification on Phone**: Without touching or refreshing the smartphone, watch the phone screen update within 3 seconds to:
    $$\mathbf{[\text{Accepted by Store (ACCEPTED)}]}$$
13. **Mark Ready**: On the laptop, click **Mark Ready for Pickup**. The phone updates to:
    $$\mathbf{[\text{Ready for Pick-up (READY)}]}$$
14. **Customer Picks Up**: The customer collects their cable at the counter. The laptop clicks **Complete Pickup**. The phone updates to:
    $$\mathbf{[\text{Completed (COMPLETED)}]}$$
    *(Polling halts automatically on the phone).*

---

### Act 3: Walk-in POS Billing & Shared Inventory (Laptop & Phone)
15. **POS Billing**: On the laptop, navigate to **🧾 Billing / POS** (`/retailer/billing`).
16. **Counter Sale**: A walk-in customer buys a USB-C Cable. Click `Add` next to *USB-C Cable* and click **SAVE BILL**.
17. **Shared Database Proof**: On the smartphone, navigate back to `/search` and search `USB-C Cable`.
18. **Deduction Reflected**:
    - Initial stock was **12**.
    - Customer pickup order decremented it from **12 → 11**.
    - In-store POS bill decremented it from **11 → 10**.
    - The phone displays **10 in stock**.
19. **Conclusion for Evaluators**:
    > *"This proves that both customer online orders and walk-in counter billing operate against the exact same live PostgreSQL database in real time."*

---

### Act 4: Retailer Inventory Management & Demand Signals (Laptop)
20. **Inventory Dashboard**: On the laptop, navigate to **📦 Inventory** (`/retailer/inventory`).
21. **KPIs & Demand**: Show the summary cards: *Total Products*, *In Stock*, *Low Stock*, and *High Demand Items*.
22. **Update Stock**: Click **Update Stock** on *USB-C Cable*. Change stock from `10` to `20` and click *Update Stock*.
23. **Instant Search Sync**: On the phone, refresh or observe `/search`—stock now shows **20 in stock**!
24. **Reset**: After the demo, run `npm run reset:baseline` to return stock to 12.

---

## 9. Unified Authentication & Multi-Role Authorization

Synapse provides a centralized, secure authentication and role-based authorization system supporting 5 distinct roles:
1. `CUSTOMER`: Product search, distance discovery, cart, checkout, order tracking.
2. `RETAILER`: Store management, live inventory updates, POS billing, pickup order fulfillment.
3. `SUPPLIER`: B2B supply hub, retailer demand visibility, stock shortages.
4. `MANUFACTURER`: Production tracking, factory product management, supply-chain signals.
5. `ADMIN`: Master oversight console categorized by role.

### Technical Implementation

- **Password Security (`lib/auth.ts`)**: Implements PBKDF2 cryptographic hashing using Node.js built-in `crypto` (`crypto.pbkdf2Sync` with 1000 iterations and 512-bit salt).
- **Session Management (`lib/auth.ts`)**: Cryptographically signed HMAC-SHA256 session tokens persisted in HTTP-only, SameSite=Lax cookies (`synapse_session`).
- **Server-Side Authorization (`hasRequiredRole`)**: Evaluated on API requests to guarantee role isolation and prevent unauthorized access.
- **Login Flow (`/login` & `/api/auth/login`)**: Single login page supporting email, phone, or `admin` credentials, with automatic redirection to the appropriate role dashboard.
- **Header Auth State Synchronization (`NavigationHeader.tsx`)**:
  - The shared `NavigationHeader` observes the active session via TanStack React Query (`queryKey: ["auth_me"]`) with `staleTime: 0`, `refetchOnMount: true`, and `refetchOnWindowFocus: true`.
  - When a user logs in (`app/login/page.tsx`) or completes registration (`app/signup/page.tsx`), the client immediately calls `queryClient.setQueryData(["auth_me"], { user: data.user })` and `queryClient.invalidateQueries({ queryKey: ["auth_me"] })`. This eliminates client-side routing race conditions and ensures immediate header transition to the authenticated state without waiting for polling or unmounts.
  - Displays authenticated user badge, name, and role (`CUSTOMER`, `RETAILER`, `SUPPLIER`, `MANUFACTURER`, `ADMIN`) alongside role-specific navigation controls and a real "Sign Out" button.
- **Real Logout Mechanics (`app/api/auth/logout` & `NavigationHeader`)**:
  - Clicking "Sign Out" executes a `POST /api/auth/logout` network call to return a `Set-Cookie: synapse_session=; Max-Age=0` header that invalidates the session cookie in the browser.
  - Proactively sets `queryClient.setQueryData(["auth_me"], { user: null })` and calls `queryClient.invalidateQueries({ queryKey: ["auth_me"] })`.
  - Instantly resets the header to unauthenticated controls ("Sign In" & "Sign Up") and redirects the user to `/login`.
  - Protected role dashboards (`/retailer`, `/supplier`, `/manufacturer`, `/admin`) check `!currentUser` and immediately display the "Access Restricted" alert to logged-out users.
- **Root Landing Page Routing (`app/page.tsx`)**:
  - The root URL `/` dynamically inspects the session cookie on the server.
  - Unauthenticated visitors are cleanly redirected to `/login` via HTTP 307.
  - Authenticated visitors are directed to their corresponding role dashboards (`/search` for Customer, `/retailer/orders` for Retailer, `/supplier` for Supplier, `/manufacturer` for Manufacturer, `/admin` for Admin).
- **Clean Authentication Page Architecture**:
  - Route-aware conditional rendering in `NavigationHeader.tsx` suppresses the header component when `pathname === "/login" || pathname === "/signup"`.
  - Both `/login` and `/signup` render pure authentication and onboarding interfaces without distracting application navigation items.
- **Single-Row Authenticated Header Layout**:
  - Uses `<Container size="xl" px="md">` with `wrap="nowrap"` flex layout across all authenticated roles.
  - Logo (`flexShrink: 0`), navigation links (`flexShrink: 1, minWidth: 0, overflowX: "auto"`), and user controls (`flexShrink: 0`) ensure the Retailer identity badge, store name, and Sign Out button remain perfectly on a single horizontal row on desktop.
- **Customer Responsive Mobile Navigation & Touch Drawer (`hiddenFrom="sm"` / `visibleFrom="sm"`)**:
  - On desktop/tablet viewports (`>= 768px` / `visibleFrom="sm"`): Displays the full horizontal bar (`Discover`, `Cart`, `My Orders`, `[CUSTOMER] Name`, `Sign Out`).
  - On mobile viewports (`< 768px` / `hiddenFrom="sm"`): Renders a compact header with the Synapse logo and a Mantine `<Burger>` button.
  - Tapping the Burger opens a touch-friendly Mantine `<Drawer position="right" size="xs">`:
    - 🔎 **Discover**: links to `/search` (highlighted on `/` and `/search`).
    - 🛒 **Cart**: links to `/cart` (displays item count badge when items are in cart; highlighted on `/cart`).
    - 📦 **My Orders**: links to `/orders` (highlighted on `/orders`).
    - 👤 **Customer Profile**: role badge and user name.
    - 🚪 **Sign Out**: prominent logout button clearing session.
  - Auto-close functionality closes the drawer whenever a link is tapped, the overlay is clicked, or the route changes.
  - Preserves desktop layouts for Retailer, Supplier, Manufacturer, and Admin without cross-role pollution.

---

## 10. Multi-Role Registration & Normalized Catalog Deduplication

Synapse supports public self-registration for Customers, Retailers, Suppliers, and Manufacturers via `/signup` and `/api/auth/register`:
- **Role Isolation**: Admin registration is permanently blocked (HTTP 403) from public registration endpoints.
- **Two-Step Onboarding**: Retailer, Supplier, and Manufacturer registrations validate account credentials in Step 1 before proceeding to business configuration in Step 2.
- **Catalog Linking & Deduplication**: Suppliers and Manufacturers can select existing catalog items or define custom products. The backend verifies whether a product exists case-insensitively before creating a new `Product` row, preventing accidental duplicate catalog entries.
- **Persisted Dummy Locations**: For prototype fidelity without external map dependencies, coordinates and distances (0.2 km – 1.5 km) are generated upon initial registration and persisted in PostgreSQL, ensuring distances never fluctuate on page reloads.

---

## 11. Role Dashboards & Permission Architecture

Synapse enforces strict role-based dashboard experiences powered by dedicated, role-guarded APIs:

### 1. Retailer Dashboard Hub (`/retailer` & `/retailer/history`)
- **Overview Hub (`/retailer`)**: Consolidates store-wide metrics including total catalog items, low-stock watchlist (<= 5 units), pending customer pickup orders, and lifetime combined revenue.
- **3-Way Transaction History (`/retailer/history`)**: Allows retailers to filter between:
  1. `offline`: Walk-in POS transactions from PostgreSQL `Bill` and `BillItem` tables.
  2. `online`: Customer pickup orders from PostgreSQL `Order` and `OrderItem` tables.
  3. `all`: Combined chronological financial feed.

### 2. Supplier B2B Hub (`/supplier`)
- **API Guard (`/api/supplier/dashboard`)**: Strictly verified against the authenticated user's session (`session.role === SUPPLIER` and `session.supplierId`). Access from unauthorized roles returns HTTP 403.
- **Product Isolation**: Queries only return inventory, orders, and shortages for products explicitly linked to the supplier in the `SupplierProduct` table. Non-supplied catalog items are strictly excluded.
- **6 Working Sections**:
  1. *Overview*: B2B operational summary and high-priority restock alerts.
  2. *My Products*: Live supply catalog with verified network sales velocity.
  3. *Retailer Demand*: Real-time stocking levels across partner stores with demand badges.
  4. *Stock Shortages*: Stores with 0 stock or low stock (<= 5 units).
  5. *Supply Opportunities*: Algorithmic restock recommendations with priority ratings and order valuations.
  6. *Profile*: Verified business and contact details.

### 3. Manufacturer Facility Hub (`/manufacturer`)
- **API Guard (`/api/manufacturer/dashboard`)**: Verified against `session.role === MANUFACTURER` and `session.manufacturerId`. Cross-role access from other roles or suppliers returns HTTP 403.
- **Direct-from-Factory Isolation**: Queries strictly isolate products mapped in the `ManufacturerProduct` table.
- **6 Working Sections**:
  1. *Overview*: Factory production queue and retail channel health.
  2. *My Products*: Factory catalog with retail channel stock statuses, recent orders, and shortage flags.
  3. *Demand*: Granular shelf-level stock and sales breakdown across retail partners.
  4. *Shortages*: Active product shortages facing retail partner shelves.
  5. *Production Signals*: Algorithmic recommendations (e.g. `URGENT_SCALE_UP`, `INCREASE_BATCH`, `MAINTAIN_LEVEL`) driven directly by verified sales velocity and channel deficits.
  6. *Profile*: Industrial MIDC facility details and representative contact info.

---

## 12. Master Admin Console & Categorized Architecture

The Synapse Master Admin Console (`/admin`) is organized strictly into role-based categories rather than a flat unorganized user feed:

### Structure:
1. **Interactive Category Summary Cards**:
   - `CUSTOMERS [count]`
   - `RETAILERS [count]`
   - `SUPPLIERS [count]`
   - `MANUFACTURERS [count]`
2. **Category Users Table**:
   - Displays all registered accounts in the selected role category.
   - Shows key contact info, category badges, location coordinates/distances, and aggregated business metrics.
3. **Deep Relational Profile Inspection**:
   - Clicking **Inspect Profile** opens an in-depth modal populated from real PostgreSQL relational queries:
     - **Customer**: Credentials hint, total lifetime spend, full chronological pickup order history with itemized subtotals.
     - **Retailer**: Store profile, coordinates, live inventory with demand signals and prices, offline POS bills, and online pickup orders.
     - **Supplier**: Company profile, supplied product catalog, partner store stock levels, and active retail shortages.
     - **Manufacturer**: Factory profile, manufactured product lines, sales velocity, channel stock levels, and shortage flags.
4. **Strict Server-Side Enforcement**:
   - All admin endpoints (`/api/admin/overview`, `/api/admin/users`, `/api/admin/user/[id]`) verify `session.role === Role.ADMIN` and return HTTP 403 to any unauthenticated or non-admin user.

---

## 13. Ground-Truth Demand, Shortage & Supply Chain Engine

Synapse connects the Supplier and Manufacturer tiers directly to operational retail data without placeholder statistics:

### 1. Unified Transaction Source of Truth
- **Customer Pickup Orders (`Order` & `OrderItem`)**: When an order transitions to `ACCEPTED` or `COMPLETED`, sold quantities increment sales velocity and decrement inventory.
- **Retailer POS Walk-in Billing (`Bill` & `BillItem`)**: Counter sales immediately decrement inventory and increment product sales velocity.
- **Demand Engine (`lib/demand.ts`)**: The deterministic `calculateDemandSignals(productIds)` aggregates lifetime and recent units sold across both order items and billing items, categorizing products into `HIGH` (>= 10 units), `MEDIUM` (>= 4 units), `LOW` (>= 1 unit), or `NONE`.

### 2. Retail Channel Shortages
- **Stock Depletion Threshold**: When partner retailer shelf quantity hits `0` (`OUT_OF_STOCK`) or `<= 5` (`LOW_STOCK`), a shortage alert is flagged for suppliers and manufacturers linked to that product.
- **Supply Opportunities**: Correlates depleted store stock with active consumer demand to recommend high-priority restock orders (e.g. 25 units for urgent stockout, 15 units for low stock).

### 3. Algorithmic Production Signals for Manufacturers
- Rather than vague forecasts, factory production signals are deterministically derived:
  - `URGENT_SCALE_UP`: Store stockout + High consumer demand signal.
  - `INCREASE_BATCH`: Store stock thinning (<= 5 units) or moderate sales volume.
  - `MAINTAIN_LEVEL`: Ample channel inventory (> 100 units across retailers).
  - `OBSERVE`: Stable baseline production queue.

---

## 14. Developer & AI Extension Guidelines

When continuing or adding features to Synapse:

1. **Authentication & Session Usage**:
   - Always call `getSession()` from `@/lib/auth`.
   - Never trust client-provided IDs or roles. Verify `session.role` and `session.retailerId` / `session.supplierId` / `session.manufacturerId`.
2. **Database Isolation**:
   - Suppliers must strictly query `SupplierProduct` to isolate their supply catalog.
   - Manufacturers must strictly query `ManufacturerProduct` to isolate their production lines.
   - Retailers must query `Inventory` by their `retailerId`.
3. **Protected Customer Search Sorting**:
   - Do NOT modify the customer search sorting logic in `app/components/SearchExperience.tsx`.
   - The dual-axis system (3 mutually exclusive primary options + independent Distance toggle) must always pass `npm run verify:sorting`.
4. **Automated Verification Suites**:
   - Before committing any changes, run:
     ```bash
     npm run verify:retailer-isolation
     npm run verify:integration
     npm run verify:sorting
     npx tsc --noEmit
     ```
   - If stock numbers change during testing, restore demo baseline stock immediately using:
     ```bash
     npm run reset:baseline
     ```

---

## 15. Retailer Data Isolation, Multi-Tenant Scoping & Mutation Security

In multi-tenant retail platforms, strict data isolation between retailers is critical. A retailer must only ever see and mutate their own inventory, pickup orders, bills, and metrics.

### 1. The Core Authorization Rule: Authenticated Session as Source of Truth
- The server-side authenticated session (`getSession()` from `lib/auth.ts`) is the **sole source of truth** for retailer identity.
- Retailer endpoints must **NEVER** identify the retailer from:
  - Hardcoded demo IDs (e.g. Sharma Electronics)
  - Retailer name substrings (e.g. `where: { name: { contains: "Sharma" } }`)
  - URL / query parameters provided by the client (e.g. `?retailerId=...`)
  - `localStorage` or client-side context
  - The first record returned from the database
  - `/api/demo` endpoint

### 2. Read Scoping Implementation
- **Inventory (`GET /api/inventory`)**:
  ```typescript
  if (session && session.role === Role.RETAILER && session.retailerId) {
    if (queryRetailerId && queryRetailerId !== session.retailerId) {
      return NextResponse.json({ error: "Forbidden: Cross-retailer access prohibited." }, { status: 403 });
    }
    retailerId = session.retailerId;
  }
  ```
- **Orders (`GET /api/orders`)**:
  ```typescript
  if (session && session.role === Role.RETAILER && session.retailerId) {
    if (queryRetailerId && queryRetailerId !== session.retailerId) {
      return NextResponse.json({ error: "Forbidden: Cross-retailer order access prohibited." }, { status: 403 });
    }
    where.retailerId = session.retailerId;
  }
  ```
- **Bills (`GET /api/bills`)**:
  ```typescript
  if (session && session.role === Role.RETAILER && session.retailerId) {
    where.retailerId = session.retailerId;
  }
  ```

### 3. Mutation Security Implementation (PATCH / DELETE / POST)
- **Direct Inventory Item Mutation (`PATCH /api/inventory/[id]`) & Deletion (`DELETE /api/inventory/[id]`)**:
  The handler inspects `existing.retailerId`. If `existing.retailerId !== session.retailerId`, it returns **HTTP 403 Forbidden** and aborts without modifying the database:
  ```typescript
  if (session && session.role === Role.RETAILER && session.retailerId) {
    if (existing.retailerId !== session.retailerId) {
      return NextResponse.json({ error: "Forbidden: You cannot modify another retailer's inventory." }, { status: 403 });
    }
  }
  ```
- **Order State Progression (`PATCH /api/orders/[id]`)**:
  Checks `order.retailerId !== session.retailerId` and returns **HTTP 403 Forbidden**.
- **POS Bill Creation (`POST /api/bills`)**:
  Forces `data.retailerId = session.retailerId`. If the client submits a mismatched `retailerId`, the server rejects with **HTTP 403 Forbidden**.

### 4. Client-Side Page Architecture
- Frontend pages (`/retailer/inventory`, `/retailer/orders`, `/retailer/billing`, `/retailer/history`) fetch session information from `GET /api/auth/me` via React Query:
  ```typescript
  const authQuery = useQuery({
    queryKey: ["auth_me"],
    queryFn: async () => {
      const res = await fetch("/api/auth/me");
      if (!res.ok) return null;
      return res.json();
    },
  });
  ```
- React Query cache keys are strictly tenant-scoped (e.g. `["inventory", retailerId]` and `["retailer_orders", retailerId]`), preventing cross-account state leakage in the client cache.

### 5. Automated Verification
The test suite in `scripts/verify_retailer_isolation.ts` (`npm run verify:retailer-isolation`) executes 37 automated assertions proving:
- A newly registered retailer has strictly 0 catalog items, 0 low-stock items, 0 orders, and 0 bills.
- Cross-retailer read and query spoofing returns 403 Forbidden.
- Cross-retailer PATCH/DELETE mutations return 403 Forbidden and make 0 database modifications.
- Existing retailer catalogs, orders, and bills remain completely intact.
- Customer multi-store search and price comparison continue to function seamlessly.






