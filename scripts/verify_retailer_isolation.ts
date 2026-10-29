import { prisma } from "../lib/prisma";

const BASE_URL = process.env.BASE_URL || "http://localhost:3000";

let passed = 0;
let failed = 0;

function assert(condition: boolean, msg: string) {
  if (condition) {
    console.log(`  ✅ [PASS] ${msg}`);
    passed++;
  } else {
    console.error(`  ❌ [FAIL] ${msg}`);
    failed++;
  }
}

async function loginUser(identifier: string, password: string): Promise<{ cookie: string; user: any }> {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier, password }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(`Login failed for ${identifier}: ${data.error || res.statusText}`);
  }
  const setCookie = res.headers.get("set-cookie") || "";
  const cookie = setCookie.split(";")[0];
  const data = await res.json();
  return { cookie, user: data.user };
}

async function registerTestRetailer(email: string, phone: string, shopName: string): Promise<{ cookie: string; user: any }> {
  // Check if exists
  const existing = await prisma.user.findFirst({
    where: { OR: [{ email }, { phone }] },
    include: { retailer: true },
  });
  if (existing) {
    return loginUser(email, "retailer123");
  }

  const res = await fetch(`${BASE_URL}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      role: "RETAILER",
      name: "Shiv Test Admin",
      email,
      phone,
      password: "retailer123",
      confirmPassword: "retailer123",
      shopName,
      shopCategory: "Mobile Shop",
      address: "Shivaji Nagar, Latur",
      distance: 1.1,
    }),
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(`Registration failed: ${data.error || res.statusText}`);
  }
  const setCookie = res.headers.get("set-cookie") || "";
  const cookie = setCookie.split(";")[0];
  const data = await res.json();
  return { cookie, user: data.user };
}

async function run() {
  console.log("================================================================================");
  console.log("SYNAPSE: COMPREHENSIVE RETAILER DATA ISOLATION & MUTATION SECURITY VERIFICATION");
  console.log("================================================================================\n");

  // Step 1: Set up / authenticate retailers
  console.log("--- 1. Authenticating Retailers ---");
  const sharmaAuth = await loginUser("sharma@synapse.demo", "retailer123");
  console.log(`  Sharma Electronics logged in: ID = ${sharmaAuth.user.retailerId}`);

  const mobileAuth = await loginUser("mobile@synapse.demo", "retailer123");
  console.log(`  Mobile World logged in: ID = ${mobileAuth.user.retailerId}`);

  // Register fresh test retailer
  const shivAuth = await registerTestRetailer("shivtest@synapse.demo", "9999999999", "Shiv Mobiles Test");
  console.log(`  Shiv Mobiles Test registered/authenticated: ID = ${shivAuth.user.retailerId}`);

  const sharmaRetailerId = sharmaAuth.user.retailerId;
  const mobileRetailerId = mobileAuth.user.retailerId;
  const shivRetailerId = shivAuth.user.retailerId;

  // Step 2: Verify fresh retailer has zero data
  console.log("\n--- 2. Verifying Fresh Retailer (Shiv Mobiles) Data State ---");
  
  // A. Retailer Overview
  const shivOverviewRes = await fetch(`${BASE_URL}/api/retailer/overview`, {
    headers: { Cookie: shivAuth.cookie },
  });
  assert(shivOverviewRes.status === 200, "Shiv overview returns HTTP 200");
  const shivOverview = await shivOverviewRes.json();
  assert(shivOverview.kpis.totalInventoryCount === 0, `Shiv catalog items count is 0 (got ${shivOverview.kpis.totalInventoryCount})`);
  assert(shivOverview.kpis.lowStockCount === 0, `Shiv low stock count is 0 (got ${shivOverview.kpis.lowStockCount})`);
  assert(shivOverview.kpis.pendingOrdersCount === 0, `Shiv pending pickup orders count is 0 (got ${shivOverview.kpis.pendingOrdersCount})`);
  assert(shivOverview.kpis.combinedTotal === 0, `Shiv total revenue is 0 (got ₹${shivOverview.kpis.combinedTotal})`);

  // B. Retailer Inventory
  const shivInvRes = await fetch(`${BASE_URL}/api/inventory`, {
    headers: { Cookie: shivAuth.cookie },
  });
  assert(shivInvRes.status === 200, "Shiv GET /api/inventory returns HTTP 200");
  const shivInv = await shivInvRes.json();
  assert(Array.isArray(shivInv) && shivInv.length === 0, `Shiv inventory count is strictly 0 (got ${shivInv.length})`);
  assert(!shivInv.some((i: any) => i.retailerId === sharmaRetailerId), "Shiv inventory does NOT contain Sharma Electronics products");
  assert(!shivInv.some((i: any) => i.retailerId === mobileRetailerId), "Shiv inventory does NOT contain Mobile World products");

  // C. Retailer Orders
  const shivOrdersRes = await fetch(`${BASE_URL}/api/orders`, {
    headers: { Cookie: shivAuth.cookie },
  });
  assert(shivOrdersRes.status === 200, "Shiv GET /api/orders returns HTTP 200");
  const shivOrders = await shivOrdersRes.json();
  assert(Array.isArray(shivOrders) && shivOrders.length === 0, `Shiv orders count is strictly 0 (got ${shivOrders.length})`);
  assert(!shivOrders.some((o: any) => o.retailerId === sharmaRetailerId), "Shiv orders does NOT contain Sharma Electronics orders");

  // D. Retailer Bills
  const shivBillsRes = await fetch(`${BASE_URL}/api/bills`, {
    headers: { Cookie: shivAuth.cookie },
  });
  assert(shivBillsRes.status === 200, "Shiv GET /api/bills returns HTTP 200");
  const shivBills = await shivBillsRes.json();
  assert(Array.isArray(shivBills) && shivBills.length === 0, `Shiv bills count is strictly 0 (got ${shivBills.length})`);

  // Step 3: Cross-Retailer Read Isolation (Server-Side Authorization)
  console.log("\n--- 3. Verifying Cross-Retailer READ Isolation (Server-Side 403 Guards) ---");

  // Shiv tries to access Sharma's inventory via query param
  const shivAccessSharmaInv = await fetch(`${BASE_URL}/api/inventory?retailerId=${sharmaRetailerId}`, {
    headers: { Cookie: shivAuth.cookie },
  });
  assert(shivAccessSharmaInv.status === 403, "Shiv accessing Sharma inventory via query param is blocked with HTTP 403");

  // Shiv tries to access Sharma's orders via query param
  const shivAccessSharmaOrders = await fetch(`${BASE_URL}/api/orders?retailerId=${sharmaRetailerId}`, {
    headers: { Cookie: shivAuth.cookie },
  });
  assert(shivAccessSharmaOrders.status === 403, "Shiv accessing Sharma orders via query param is blocked with HTTP 403");

  // Shiv tries to access Sharma's bills via query param
  const shivAccessSharmaBills = await fetch(`${BASE_URL}/api/bills?retailerId=${sharmaRetailerId}`, {
    headers: { Cookie: shivAuth.cookie },
  });
  assert(shivAccessSharmaBills.status === 403, "Shiv accessing Sharma bills via query param is blocked with HTTP 403");

  // Sharma tries to access Mobile World's inventory via query param
  const sharmaAccessMobileInv = await fetch(`${BASE_URL}/api/inventory?retailerId=${mobileRetailerId}`, {
    headers: { Cookie: sharmaAuth.cookie },
  });
  assert(sharmaAccessMobileInv.status === 403, "Sharma accessing Mobile World inventory is blocked with HTTP 403");

  // Sharma tries to access Mobile World's orders via query param
  const sharmaAccessMobileOrders = await fetch(`${BASE_URL}/api/orders?retailerId=${mobileRetailerId}`, {
    headers: { Cookie: sharmaAuth.cookie },
  });
  assert(sharmaAccessMobileOrders.status === 403, "Sharma accessing Mobile World orders is blocked with HTTP 403");

  // Step 4: Single Item Direct Read Isolation (GET /api/inventory/[id] & GET /api/orders/[id])
  console.log("\n--- 4. Verifying Specific Item/Order Direct READ Isolation ---");

  const sharmaUsbCable = await prisma.inventory.findFirst({
    where: { retailerId: sharmaRetailerId, product: { name: { contains: "USB-C" } } },
  });
  if (!sharmaUsbCable) throw new Error("Sharma USB-C cable record not found");

  const shivReadSharmaItem = await fetch(`${BASE_URL}/api/inventory/${sharmaUsbCable.id}`, {
    headers: { Cookie: shivAuth.cookie },
  });
  assert(shivReadSharmaItem.status === 403, "Shiv direct GET /api/inventory/[sharmaItemId] is blocked with HTTP 403");

  const sharmaOrder = await prisma.order.findFirst({
    where: { retailerId: sharmaRetailerId },
  });
  if (sharmaOrder) {
    const shivReadSharmaOrder = await fetch(`${BASE_URL}/api/orders/${sharmaOrder.id}`, {
      headers: { Cookie: shivAuth.cookie },
    });
    assert(shivReadSharmaOrder.status === 403, "Shiv direct GET /api/orders/[sharmaOrderId] is blocked with HTTP 403");
  }

  // Step 5: Cross-Retailer Mutation Security (PATCH, DELETE, POST)
  console.log("\n--- 5. Verifying Cross-Retailer MUTATION Security ---");

  // A. Shiv attempts to PATCH Sharma's inventory stock
  const originalStock = sharmaUsbCable.quantity;
  const shivPatchSharmaInv = await fetch(`${BASE_URL}/api/inventory/${sharmaUsbCable.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: shivAuth.cookie },
    body: JSON.stringify({ quantity: 999 }),
  });
  assert(shivPatchSharmaInv.status === 403, "Shiv PATCH /api/inventory/[sharmaItemId] is blocked with HTTP 403");
  const sharmaStockAfterAttempt = await prisma.inventory.findUnique({ where: { id: sharmaUsbCable.id } });
  assert(sharmaStockAfterAttempt?.quantity === originalStock, `Sharma stock remained unchanged at ${originalStock} (not 999)`);

  // B. Shiv attempts to DELETE Sharma's inventory item
  const shivDeleteSharmaInv = await fetch(`${BASE_URL}/api/inventory/${sharmaUsbCable.id}`, {
    method: "DELETE",
    headers: { Cookie: shivAuth.cookie },
  });
  assert(shivDeleteSharmaInv.status === 403, "Shiv DELETE /api/inventory/[sharmaItemId] is blocked with HTTP 403");
  const sharmaItemAfterDeleteAttempt = await prisma.inventory.findUnique({ where: { id: sharmaUsbCable.id } });
  assert(sharmaItemAfterDeleteAttempt !== null, "Sharma inventory item was NOT deleted");

  // C. Shiv attempts to PATCH Sharma's order status
  if (sharmaOrder) {
    const shivPatchSharmaOrder = await fetch(`${BASE_URL}/api/orders/${sharmaOrder.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json", Cookie: shivAuth.cookie },
      body: JSON.stringify({ status: "ACCEPTED" }),
    });
    assert(shivPatchSharmaOrder.status === 403, "Shiv PATCH /api/orders/[sharmaOrderId] is blocked with HTTP 403");
  }

  // D. Shiv attempts to create a bill for Sharma
  const catalogProduct = await prisma.product.findFirst({ where: { isActive: true } });
  if (catalogProduct) {
    const shivBillSharma = await fetch(`${BASE_URL}/api/bills`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: shivAuth.cookie },
      body: JSON.stringify({
        retailerId: sharmaRetailerId,
        items: [{ productId: catalogProduct.id, quantity: 1 }],
      }),
    });
    assert(shivBillSharma.status === 403, "Shiv POST /api/bills specifying Sharma retailerId is blocked with HTTP 403");
  }

  // Step 6: Existing Retailers Can Still Manage Their Own Data
  console.log("\n--- 6. Verifying Existing Retailers Functionality Intact ---");

  // Sharma gets own inventory
  const sharmaInvRes = await fetch(`${BASE_URL}/api/inventory`, {
    headers: { Cookie: sharmaAuth.cookie },
  });
  assert(sharmaInvRes.status === 200, "Sharma GET /api/inventory returns HTTP 200");
  const sharmaInv = await sharmaInvRes.json();
  assert(Array.isArray(sharmaInv) && sharmaInv.length >= 13, `Sharma inventory preserved with ${sharmaInv.length} records`);

  // Mobile World gets own inventory
  const mobileInvRes = await fetch(`${BASE_URL}/api/inventory`, {
    headers: { Cookie: mobileAuth.cookie },
  });
  assert(mobileInvRes.status === 200, "Mobile World GET /api/inventory returns HTTP 200");
  const mobileInv = await mobileInvRes.json();
  assert(Array.isArray(mobileInv) && mobileInv.length >= 13, `Mobile World inventory preserved with ${mobileInv.length} records`);

  // Sharma can update its own inventory
  const sharmaUpdateOwnStock = await fetch(`${BASE_URL}/api/inventory/${sharmaUsbCable.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json", Cookie: sharmaAuth.cookie },
    body: JSON.stringify({ quantity: 12 }),
  });
  assert(sharmaUpdateOwnStock.status === 200, "Sharma updating own inventory succeeds with HTTP 200");

  // Step 7: Customer Search Global Visibility
  console.log("\n--- 7. Verifying Customer Search Sees All Retailers' Stock ---");
  const searchRes = await fetch(`${BASE_URL}/api/search?q=USB-C`);
  assert(searchRes.status === 200, "Customer search /api/search?q=USB-C returns HTTP 200");
  const searchResults = await searchRes.json();
  const usbC = searchResults.find((p: any) => p.name.includes("USB-C"));
  assert(!!usbC, "USB-C Cable found in customer search");
  if (usbC) {
    const reportingStores = usbC.inventory.map((inv: any) => inv.retailer.name);
    assert(reportingStores.includes("Sharma Electronics"), "Search includes Sharma Electronics stock");
    assert(reportingStores.includes("Mobile World"), "Search includes Mobile World stock");
    assert(reportingStores.includes("Sai Computer & Mobile"), "Search includes Sai Computer & Mobile stock");
  }

  // Summary
  console.log("\n================================================================================");
  console.log(`VERIFICATION SUMMARY: ${passed} PASSED, ${failed} FAILED`);
  console.log("================================================================================\n");

  if (failed > 0) {
    process.exit(1);
  }
}

run()
  .catch((err) => {
    console.error("Verification failed with uncaught error:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
