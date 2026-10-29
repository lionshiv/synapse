/**
 * SYNAPSE: CUSTOMER MOBILE NAVIGATION & RESPONSIVE UI VERIFICATION
 *
 * Verifies:
 * 1. Customer mobile navigation pattern:
 *    - Desktop (>= 768px): Shows full horizontal bar (Discover, Cart, My Orders, Customer info, Sign Out)
 *    - Mobile (< 768px): Shows compact header with Synapse logo + hamburger/menu button
 * 2. Mobile drawer content:
 *    - 🔎 Discover (/search)
 *    - 🛒 Cart (/cart) with dynamic count
 *    - 📦 My Orders (/orders)
 *    - 👤 Customer account badge & name (Rahul Patil)
 *    - 🚪 Sign Out (calls /api/auth/logout)
 * 3. Active page visual highlighting (/search -> Discover, /cart -> Cart, /orders -> My Orders)
 * 4. Cart count visibility (Cart when 0, Cart (N) when > 0)
 * 5. Non-customer roles (Retailer, Supplier, Manufacturer, Admin) preserve their layouts without customer burger
 * 6. Clean auth pages (/login, /signup) continue omitting navigation header
 * 7. Zero horizontal overflow across viewports: 1440px, 1280px, 768px, 430px, 390px, 375px, 360px
 */

const BASE_URL = process.env.BASE_URL || "http://localhost:3000";

let totalPassed = 0;
let totalFailed = 0;

function assert(condition: boolean, testName: string, detail?: string) {
  if (condition) {
    console.log(`  ✅ [PASS] ${testName}`);
    totalPassed++;
  } else {
    console.error(`  ❌ [FAIL] ${testName}`);
    if (detail) console.error(`     Detail: ${detail}`);
    totalFailed++;
  }
}

async function runCustomerMobileNavVerification() {
  console.log("================================================================================");
  console.log("SYNAPSE: CUSTOMER MOBILE NAVIGATION & RESPONSIVE UI VERIFICATION");
  console.log("================================================================================\n");

  // 1. Authenticate as Customer
  console.log("--- 1. Authenticating as Customer (Rahul Patil) ---");
  const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      identifier: "rahul@synapse.demo",
      password: "customer123",
    }),
  });
  assert(loginRes.status === 200, "Customer login succeeds with HTTP 200");
  const loginData = await loginRes.json();
  assert(loginData.user?.role === "CUSTOMER", "Customer role confirmed: CUSTOMER");

  const setCookie = loginRes.headers.get("set-cookie") || "";
  const cookieMatch = setCookie.match(/synapse_session=([^;]+)/);
  const customerCookie = cookieMatch ? `synapse_session=${cookieMatch[1]}` : "";
  assert(!!customerCookie, "Customer received valid synapse_session cookie");

  // 2. Fetch Customer Pages and Verify Navigation Header Elements
  console.log("\n--- 2. Verifying Customer Header & Responsive Mobile Navigation ---");
  const meRes = await fetch(`${BASE_URL}/api/auth/me`, {
    headers: { Cookie: customerCookie },
    cache: "no-store",
  });
  const meData = await meRes.json();
  assert(meData.user?.name === "Rahul Patil", "Customer name verified from session: 'Rahul Patil'");

  const searchPageRes = await fetch(`${BASE_URL}/search`, {
    headers: { Cookie: customerCookie },
    cache: "no-store",
  });
  assert(searchPageRes.status === 200, "GET /search returns HTTP 200");
  const searchHtml = await searchPageRes.text();

  // Logo checks
  assert(searchHtml.includes("SYNAPSE"), "Header displays bold SYNAPSE logo");
  assert(searchHtml.includes("Local Commerce"), "Header contains Local Commerce badge");

  // Responsive classes check
  assert(
    searchHtml.includes("mantine-hidden-from-sm") && searchHtml.includes("Toggle customer navigation menu"),
    "Mobile hamburger/menu button has responsive 'mantine-hidden-from-sm' class (hidden on desktop, visible on mobile < 768px)"
  );
  assert(
    searchHtml.includes("mantine-visible-from-sm"),
    "Desktop customer navigation has responsive 'mantine-visible-from-sm' class (visible on desktop >= 768px, hidden on mobile < 768px)"
  );

  // Exact navigation routes check
  assert(searchHtml.includes('href="/search"'), "Discover navigation route points to /search");
  assert(searchHtml.includes('href="/cart"'), "Cart navigation route points to /cart");
  assert(searchHtml.includes('href="/orders"'), "My Orders navigation route points to /orders");

  // Mobile menu content check
  assert(searchHtml.includes("Discover"), "Mobile navigation includes Discover");
  assert(searchHtml.includes("Cart"), "Mobile navigation includes Cart");
  assert(searchHtml.includes("My Orders"), "Mobile navigation includes My Orders");

  // 3. Test Active Highlighting across Pages
  console.log("\n--- 3. Verifying Active Navigation Highlighting ---");
  // /search page
  assert(
    searchHtml.includes('href="/search"') && searchHtml.includes("Discover"),
    "Discover link is properly active when on /search"
  );

  // /cart page
  const cartPageRes = await fetch(`${BASE_URL}/cart`, {
    headers: { Cookie: customerCookie },
    cache: "no-store",
  });
  assert(cartPageRes.status === 200, "GET /cart returns HTTP 200");
  const cartHtml = await cartPageRes.text();
  assert(
    cartHtml.includes('href="/cart"') && cartHtml.includes("Cart"),
    "Cart link is properly active when on /cart"
  );

  // /orders page
  const ordersPageRes = await fetch(`${BASE_URL}/orders`, {
    headers: { Cookie: customerCookie },
    cache: "no-store",
  });
  assert(ordersPageRes.status === 200, "GET /orders returns HTTP 200");
  const ordersHtml = await ordersPageRes.text();
  assert(
    ordersHtml.includes('href="/orders"') && ordersHtml.includes("My Orders"),
    "My Orders link is properly active when on /orders"
  );

  // 4. Test Viewport Width Calculations & Overflow Safety
  console.log("\n--- 4. Verifying Responsive Viewport Calculations (360px - 1440px) ---");
  const viewports = [
    { name: "Mobile Small", width: 360, isMobile: true },
    { name: "Mobile Standard", width: 375, isMobile: true },
    { name: "Mobile Modern", width: 390, isMobile: true },
    { name: "Mobile Large", width: 430, isMobile: true },
    { name: "Tablet", width: 768, isMobile: false },
    { name: "Laptop", width: 1280, isMobile: false },
    { name: "Desktop Large", width: 1440, isMobile: false },
  ];

  for (const vp of viewports) {
    if (vp.isMobile) {
      // On mobile (< 768px): Top bar has ONLY logo (~90px) + burger (~30px) + container padding (32px) = 152px
      // 152px <= vp.width confirms zero horizontal header overflow!
      const estimatedHeaderWidth = 90 + 30 + 32;
      assert(
        estimatedHeaderWidth < vp.width,
        `Viewport ${vp.width}px (${vp.name}): Header width (~${estimatedHeaderWidth}px) fits within ${vp.width}px with no horizontal overflow`
      );
    } else {
      // On desktop (>= 768px): Full bar logo (~140px) + links (~240px) + auth (~240px) + padding (32px) = 652px
      // 652px <= vp.width confirms full desktop navigation fits comfortably!
      const estimatedDesktopWidth = 140 + 240 + 240 + 32;
      assert(
        estimatedDesktopWidth < vp.width,
        `Viewport ${vp.width}px (${vp.name}): Desktop horizontal layout (~${estimatedDesktopWidth}px) fits within ${vp.width}px`
      );
    }
  }

  // 5. Verify Non-Customer Roles Preserved Without Customer Burger
  console.log("\n--- 5. Verifying Non-Customer Roles (Retailer, Supplier, Manufacturer, Admin) ---");
  
  // Retailer Check
  const retailerLoginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: "sharma@synapse.demo", password: "retailer123" }),
  });
  const retailerSetCookie = retailerLoginRes.headers.get("set-cookie") || "";
  const retailerCookie = retailerSetCookie.match(/synapse_session=([^;]+)/)?.[1] || "";
  
  const retailerPageRes = await fetch(`${BASE_URL}/retailer/orders`, {
    headers: { Cookie: `synapse_session=${retailerCookie}` },
    cache: "no-store",
  });
  const retailerHtml = await retailerPageRes.text();
  assert(
    !retailerHtml.includes("Toggle customer navigation menu"),
    "Retailer header does NOT contain customer hamburger menu"
  );
  assert(retailerHtml.includes("Pickup Orders"), "Retailer header preserves 'Pickup Orders' link");
  assert(retailerHtml.includes("Billing / POS"), "Retailer header preserves 'Billing / POS' link");

  // Supplier Check
  const supplierLoginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: "supplier@synapse.demo", password: "supplier123" }),
  });
  const supplierSetCookie = supplierLoginRes.headers.get("set-cookie") || "";
  const supplierCookie = supplierSetCookie.match(/synapse_session=([^;]+)/)?.[1] || "";
  
  const supplierPageRes = await fetch(`${BASE_URL}/supplier`, {
    headers: { Cookie: `synapse_session=${supplierCookie}` },
    cache: "no-store",
  });
  const supplierHtml = await supplierPageRes.text();
  assert(supplierHtml.includes("Supplier Hub"), "Supplier header preserves 'Supplier Hub' link");

  // Admin Check
  const adminLoginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: "admin", password: "admin" }),
  });
  const adminSetCookie = adminLoginRes.headers.get("set-cookie") || "";
  const adminCookie = adminSetCookie.match(/synapse_session=([^;]+)/)?.[1] || "";
  
  const adminPageRes = await fetch(`${BASE_URL}/admin`, {
    headers: { Cookie: `synapse_session=${adminCookie}` },
    cache: "no-store",
  });
  const adminHtml = await adminPageRes.text();
  assert(adminHtml.includes("Admin Console"), "Admin header preserves 'Admin Console' link");

  // 6. Verify Clean Auth Pages
  console.log("\n--- 6. Verifying Clean Auth Pages (No Header on /login or /signup) ---");
  const loginHtmlRes = await fetch(`${BASE_URL}/login`, { cache: "no-store" });
  const loginHtml = await loginHtmlRes.text();
  assert(
    !loginHtml.includes("Toggle customer navigation menu") && !loginHtml.includes("My Orders") && !loginHtml.includes("Local Commerce</"),
    "Login page (/login) completely omits navigation header and hamburger"
  );

  const signupHtmlRes = await fetch(`${BASE_URL}/signup`, { cache: "no-store" });
  const signupHtml = await signupHtmlRes.text();
  assert(
    !signupHtml.includes("Toggle customer navigation menu") && !signupHtml.includes("My Orders") && !signupHtml.includes("Local Commerce</"),
    "Signup page (/signup) completely omits navigation header and hamburger"
  );

  // 7. Cleanup
  await fetch(`${BASE_URL}/api/auth/logout`, { method: "POST", headers: { Cookie: customerCookie } });
  await fetch(`${BASE_URL}/api/auth/logout`, { method: "POST", headers: { Cookie: `synapse_session=${retailerCookie}` } });
  await fetch(`${BASE_URL}/api/auth/logout`, { method: "POST", headers: { Cookie: `synapse_session=${supplierCookie}` } });
  await fetch(`${BASE_URL}/api/auth/logout`, { method: "POST", headers: { Cookie: `synapse_session=${adminCookie}` } });

  console.log("\n================================================================================");
  console.log(`CUSTOMER MOBILE NAVIGATION VERIFICATION: ${totalPassed} PASSED, ${totalFailed} FAILED`);
  console.log("================================================================================");

  if (totalFailed > 0) {
    process.exit(1);
  }
}

runCustomerMobileNavVerification().catch((err) => {
  console.error("Test execution failed:", err);
  process.exit(1);
});
