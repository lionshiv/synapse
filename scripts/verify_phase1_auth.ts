import { Role } from "@prisma/client";
import { hasRequiredRole } from "../lib/auth";

const BASE_URL = "http://localhost:3000";

async function verifyPhase1() {
  console.log("=== SYNAPSE PHASE 1 — AUTHENTICATION & MULTI-ROLE VERIFICATION ===");

  // 1. Test Admin Login with 'admin' / 'admin'
  console.log("\n[1] Testing Admin Login (admin / admin)...");
  const adminRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: "admin", password: "admin" }),
  });
  if (!adminRes.ok) {
    throw new Error(`Admin login failed: ${adminRes.status} ${await adminRes.text()}`);
  }
  const adminData = await adminRes.json();
  const adminCookie = adminRes.headers.get("set-cookie") || "";
  if (adminData.user.role !== Role.ADMIN || adminData.redirectUrl !== "/admin") {
    throw new Error(`Expected role ADMIN and /admin redirect, got: ${JSON.stringify(adminData)}`);
  }
  console.log(`✓ Admin login verified: Role = ${adminData.user.role}, Redirect = ${adminData.redirectUrl}`);

  // 2. Test Invalid Password Rejection
  console.log("\n[2] Testing Invalid Password Rejection...");
  const invalidRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: "admin", password: "wrong_password" }),
  });
  if (invalidRes.status !== 401) {
    throw new Error(`Expected 401 for wrong password, got: ${invalidRes.status}`);
  }
  console.log("✓ Invalid password rejected with HTTP 401.");

  // 3. Test Customer Login via Email
  console.log("\n[3] Testing Customer Login via Email (rahul@synapse.demo)...");
  const custEmailRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: "rahul@synapse.demo", password: "customer123" }),
  });
  if (!custEmailRes.ok) {
    throw new Error(`Customer email login failed: ${custEmailRes.status}`);
  }
  const custEmailData = await custEmailRes.json();
  if (custEmailData.user.role !== Role.CUSTOMER || custEmailData.redirectUrl !== "/search") {
    throw new Error(`Expected role CUSTOMER and /search, got: ${JSON.stringify(custEmailData)}`);
  }
  console.log(`✓ Customer email login verified: Role = ${custEmailData.user.role}, Redirect = ${custEmailData.redirectUrl}`);

  // 4. Test Customer Login via Phone Number
  console.log("\n[4] Testing Customer Login via Phone Number (9876543200)...");
  const custPhoneRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: "9876543200", password: "customer123" }),
  });
  if (!custPhoneRes.ok) {
    throw new Error(`Customer phone login failed: ${custPhoneRes.status}`);
  }
  const custPhoneData = await custPhoneRes.json();
  if (custPhoneData.user.role !== Role.CUSTOMER) {
    throw new Error(`Expected role CUSTOMER, got: ${JSON.stringify(custPhoneData)}`);
  }
  console.log(`✓ Customer phone login verified: User = ${custPhoneData.user.name}`);

  // 5. Test Retailer Login via Email
  console.log("\n[5] Testing Retailer Login via Email (sharma@synapse.demo)...");
  const retRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: "sharma@synapse.demo", password: "retailer123" }),
  });
  if (!retRes.ok) {
    throw new Error(`Retailer login failed: ${retRes.status}`);
  }
  const retData = await retRes.json();
  if (retData.user.role !== Role.RETAILER || retData.redirectUrl !== "/retailer/orders" || !retData.user.retailerId) {
    throw new Error(`Expected role RETAILER with retailerId and /retailer/orders, got: ${JSON.stringify(retData)}`);
  }
  console.log(`✓ Retailer login verified: Store = ${retData.user.name}, RetailerID = ${retData.user.retailerId}`);

  // 6. Test Supplier Login via Phone Number
  console.log("\n[6] Testing Supplier Login via Phone (9876543220)...");
  const supRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: "9876543220", password: "supplier123" }),
  });
  if (!supRes.ok) {
    throw new Error(`Supplier login failed: ${supRes.status}`);
  }
  const supData = await supRes.json();
  if (supData.user.role !== Role.SUPPLIER || supData.redirectUrl !== "/supplier" || !supData.user.supplierId) {
    throw new Error(`Expected role SUPPLIER with supplierId and /supplier, got: ${JSON.stringify(supData)}`);
  }
  console.log(`✓ Supplier login verified: Company = ${supData.user.name}, SupplierID = ${supData.user.supplierId}`);

  // 7. Test Manufacturer Login via Email
  console.log("\n[7] Testing Manufacturer Login via Email (manufacturer@synapse.demo)...");
  const mfgRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: "manufacturer@synapse.demo", password: "manufacturer123" }),
  });
  if (!mfgRes.ok) {
    throw new Error(`Manufacturer login failed: ${mfgRes.status}`);
  }
  const mfgData = await mfgRes.json();
  if (mfgData.user.role !== Role.MANUFACTURER || mfgData.redirectUrl !== "/manufacturer" || !mfgData.user.manufacturerId) {
    throw new Error(`Expected role MANUFACTURER with manufacturerId and /manufacturer, got: ${JSON.stringify(mfgData)}`);
  }
  console.log(`✓ Manufacturer login verified: Factory = ${mfgData.user.name}, ManufacturerID = ${mfgData.user.manufacturerId}`);

  // 8. Test /api/auth/me Session Validation
  console.log("\n[8] Testing Session Verification (/api/auth/me)...");
  const cookieMatch = adminCookie.match(/synapse_session=([^;]+)/);
  if (!cookieMatch) {
    throw new Error("No session cookie captured from admin login.");
  }
  const sessionToken = cookieMatch[0];

  const meRes = await fetch(`${BASE_URL}/api/auth/me`, {
    headers: { Cookie: sessionToken },
  });
  if (!meRes.ok) {
    throw new Error(`GET /api/auth/me failed: ${meRes.status}`);
  }
  const meData = await meRes.json();
  if (meData.user?.role !== Role.ADMIN) {
    throw new Error(`Expected active admin session, got: ${JSON.stringify(meData)}`);
  }
  console.log(`✓ Active session verified via cookie: Role = ${meData.user.role}`);

  // 9. Test /api/auth/logout
  console.log("\n[9] Testing Logout (/api/auth/logout)...");
  const logoutRes = await fetch(`${BASE_URL}/api/auth/logout`, {
    method: "POST",
  });
  if (!logoutRes.ok) {
    throw new Error(`Logout failed: ${logoutRes.status}`);
  }
  const logoutCookie = logoutRes.headers.get("set-cookie") || "";
  if (!logoutCookie.includes("Max-Age=0") && !logoutCookie.includes("synapse_session=;")) {
    throw new Error("Logout cookie did not expire the session cookie.");
  }
  console.log("✓ Logout successfully expired session cookie.");

  // 10. Test Server-side Role Authorization Helper Logic
  console.log("\n[10] Testing Server-side Role Authorization Logic...");
  if (!hasRequiredRole(Role.ADMIN, Role.CUSTOMER)) {
    throw new Error("ADMIN must be authorized for all roles.");
  }
  if (!hasRequiredRole(Role.RETAILER, [Role.RETAILER, Role.ADMIN])) {
    throw new Error("RETAILER must be authorized for RETAILER role.");
  }
  if (hasRequiredRole(Role.CUSTOMER, Role.RETAILER)) {
    throw new Error("CUSTOMER must NOT be authorized for RETAILER role.");
  }
  if (hasRequiredRole(Role.SUPPLIER, Role.MANUFACTURER)) {
    throw new Error("SUPPLIER must NOT be authorized for MANUFACTURER role.");
  }
  console.log("✓ Server-side role authorization matrix passed with strict role isolation.");

  console.log("\n==================================================");
  console.log("ALL 10 PHASE 1 AUTHENTICATION CHECKS PASSED 100%!");
  console.log("==================================================");
}

verifyPhase1().catch((err) => {
  console.error(err);
  process.exit(1);
});
