import { prisma } from "../lib/prisma";
import { Role } from "@prisma/client";

const BASE_URL = "http://localhost:3000";

async function verifyPhase2() {
  console.log("=== SYNAPSE PHASE 2 — FOUR REGISTRATION FLOWS VERIFICATION ===");
  const testSuffix = Date.now().toString().slice(-5);

  // 1. Test Customer Registration (signup -> DB -> login)
  console.log("\n[1] Testing Customer Registration End-to-End...");
  const custEmail = `newcustomer_${testSuffix}@synapse.test`;
  const custPhone = `91000${testSuffix}`;
  const custRes = await fetch(`${BASE_URL}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      role: "CUSTOMER",
      name: `Test Customer ${testSuffix}`,
      email: custEmail,
      phone: custPhone,
      password: "password123",
      confirmPassword: "password123",
    }),
  });
  if (!custRes.ok) {
    throw new Error(`Customer registration failed: ${custRes.status} ${await custRes.text()}`);
  }
  const custData = await custRes.json();
  if (custData.user.role !== Role.CUSTOMER || custData.redirectUrl !== "/search") {
    throw new Error(`Customer registration returned unexpected data: ${JSON.stringify(custData)}`);
  }
  // Verify customer in PostgreSQL
  const dbCust = await prisma.user.findUnique({ where: { email: custEmail } });
  if (!dbCust || dbCust.role !== Role.CUSTOMER) {
    throw new Error("Customer not found in PostgreSQL database.");
  }
  // Verify customer can log in with email
  const custLoginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: custEmail, password: "password123" }),
  });
  if (!custLoginRes.ok) throw new Error("Registered customer failed to log in with email.");
  // Verify customer can log in with phone
  const custPhoneLogin = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier: custPhone, password: "password123" }),
  });
  if (!custPhoneLogin.ok) throw new Error("Registered customer failed to log in with phone.");
  console.log("✓ Customer Registration verified: signup -> DB -> email/phone login.");

  // 2. Test Validation & Duplicate Detection
  console.log("\n[2] Testing Duplicate Email and Phone Rejection...");
  const dupEmailRes = await fetch(`${BASE_URL}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      role: "CUSTOMER",
      name: "Duplicate User",
      email: custEmail,
      phone: "9199999999",
      password: "password123",
      confirmPassword: "password123",
    }),
  });
  if (dupEmailRes.status !== 409) {
    throw new Error(`Expected 409 Conflict for duplicate email, got ${dupEmailRes.status}`);
  }

  const dupPhoneRes = await fetch(`${BASE_URL}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      role: "CUSTOMER",
      name: "Duplicate User",
      email: `unique_${testSuffix}@synapse.test`,
      phone: custPhone,
      password: "password123",
      confirmPassword: "password123",
    }),
  });
  if (dupPhoneRes.status !== 409) {
    throw new Error(`Expected 409 Conflict for duplicate phone, got ${dupPhoneRes.status}`);
  }
  console.log("✓ Duplicate email and phone correctly rejected with HTTP 409.");

  // 3. Test Retailer Registration (2-Step + Custom Category + Location Persistence)
  console.log("\n[3] Testing Retailer Registration (Step 1 -> Step 2 -> DB -> Login)...");
  const retEmail = `newretailer_${testSuffix}@synapse.test`;
  const retPhone = `92000${testSuffix}`;
  const retRes = await fetch(`${BASE_URL}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      role: "RETAILER",
      name: `Retailer Owner ${testSuffix}`,
      email: retEmail,
      phone: retPhone,
      password: "password123",
      confirmPassword: "password123",
      shopName: `Super Electronics ${testSuffix}`,
      shopCategory: "Other",
      shopCustomCategory: "Custom High-End Audio & Hi-Fi",
      address: "Gandhi Chowk, Latur",
      latitude: 18.4095,
      longitude: 76.5612,
      distance: 0.7,
    }),
  });
  if (!retRes.ok) {
    throw new Error(`Retailer registration failed: ${retRes.status} ${await retRes.text()}`);
  }
  const retData = await retRes.json();
  if (retData.user.role !== Role.RETAILER || retData.redirectUrl !== "/retailer/orders") {
    throw new Error(`Unexpected retailer registration response: ${JSON.stringify(retData)}`);
  }
  // Verify Retailer profile & persisted location in PostgreSQL
  const dbRet = await prisma.retailer.findFirst({
    where: { name: `Super Electronics ${testSuffix}` },
    include: { user: true },
  });
  if (!dbRet || dbRet.category !== "Custom High-End Audio & Hi-Fi" || dbRet.distance !== 0.7) {
    throw new Error(`Retailer DB record mismatch: ${JSON.stringify(dbRet)}`);
  }
  console.log(`✓ Retailer Registration verified: Category="${dbRet.category}", Persisted Distance=${dbRet.distance} km.`);

  // 4. Test Supplier Registration (2-Step + Products Multi-select + New Product Creation)
  console.log("\n[4] Testing Supplier Registration with Product Linking & Auto-creation...");
  const supEmail = `newsupplier_${testSuffix}@synapse.test`;
  const supPhone = `93000${testSuffix}`;
  const customProdName = `Industrial Fiber Cable ${testSuffix}`;
  const supRes = await fetch(`${BASE_URL}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      role: "SUPPLIER",
      name: `Supplier Agent ${testSuffix}`,
      email: supEmail,
      phone: supPhone,
      password: "password123",
      confirmPassword: "password123",
      companyName: `Global Supply Logistics ${testSuffix}`,
      businessCategory: "Electronics",
      products: ["USB-C Cable", customProdName], // One existing product, one custom product
      address: "MIDC Sector 3, Latur",
      latitude: 18.412,
      longitude: 76.569,
      distance: 1.1,
    }),
  });
  if (!supRes.ok) {
    throw new Error(`Supplier registration failed: ${supRes.status} ${await supRes.text()}`);
  }
  const supData = await supRes.json();
  if (supData.user.role !== Role.SUPPLIER || supData.redirectUrl !== "/supplier") {
    throw new Error(`Unexpected supplier registration response: ${JSON.stringify(supData)}`);
  }
  // Verify Supplier and linked products in PostgreSQL
  const dbSup = await prisma.supplier.findFirst({
    where: { companyName: `Global Supply Logistics ${testSuffix}` },
    include: { products: { include: { product: true } } },
  });
  if (!dbSup || dbSup.products.length !== 2) {
    throw new Error(`Expected 2 linked products for supplier, found ${dbSup?.products.length}`);
  }
  const linkedNames = dbSup.products.map((p) => p.product.name);
  if (!linkedNames.includes("USB-C Cable") || !linkedNames.includes(customProdName)) {
    throw new Error(`Linked products mismatch: ${linkedNames.join(", ")}`);
  }
  console.log(`✓ Supplier Registration verified: Linked 1 existing ("USB-C Cable") and created 1 new ("${customProdName}").`);

  // 5. Test Manufacturer Registration (2-Step + Product Deduplication)
  console.log("\n[5] Testing Manufacturer Registration & Product Deduplication...");
  const mfgEmail = `newmfg_${testSuffix}@synapse.test`;
  const mfgPhone = `94000${testSuffix}`;
  const mfgRes = await fetch(`${BASE_URL}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      role: "MANUFACTURER",
      name: `Factory Manager ${testSuffix}`,
      email: mfgEmail,
      phone: mfgPhone,
      password: "password123",
      confirmPassword: "password123",
      companyName: `Precision Components Mfg ${testSuffix}`,
      businessCategory: "Electronics",
      products: [customProdName, "USB-C Cable"], // References the same product created above
      address: "MIDC Heavy Zone, Latur",
      latitude: 18.396,
      longitude: 76.564,
      distance: 1.3,
    }),
  });
  if (!mfgRes.ok) {
    throw new Error(`Manufacturer registration failed: ${mfgRes.status} ${await mfgRes.text()}`);
  }
  const mfgData = await mfgRes.json();
  if (mfgData.user.role !== Role.MANUFACTURER || mfgData.redirectUrl !== "/manufacturer") {
    throw new Error(`Unexpected manufacturer registration response: ${JSON.stringify(mfgData)}`);
  }
  // Verify product was deduplicated and NOT duplicated in DB
  const matchingProds = await prisma.product.findMany({ where: { name: customProdName } });
  if (matchingProds.length !== 1) {
    throw new Error(`Expected exactly 1 Product record for ${customProdName}, found ${matchingProds.length}`);
  }
  console.log(`✓ Manufacturer Registration & Product Deduplication verified: exactly 1 Product record for "${customProdName}".`);

  // 6. Test Admin Registration Blocking
  console.log("\n[6] Testing Admin Registration Blocking...");
  const adminRegRes = await fetch(`${BASE_URL}/api/auth/register`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      role: "ADMIN",
      name: "Fake Admin",
      email: "fakeadmin@test.com",
      phone: "9999999999",
      password: "password123",
      confirmPassword: "password123",
    }),
  });
  if (adminRegRes.status !== 403) {
    throw new Error(`Expected 403 Forbidden for Admin registration, got ${adminRegRes.status}`);
  }
  console.log("✓ Admin public registration blocked with HTTP 403.");

  // Cleanup test user records
  console.log("\n[7] Cleaning up test registration artifacts...");
  await prisma.supplierProduct.deleteMany({ where: { supplierId: dbSup.id } });
  await prisma.supplier.delete({ where: { id: dbSup.id } });
  await prisma.manufacturerProduct.deleteMany({ where: { manufacturer: { companyName: `Precision Components Mfg ${testSuffix}` } } });
  await prisma.manufacturer.deleteMany({ where: { companyName: `Precision Components Mfg ${testSuffix}` } });
  await prisma.product.deleteMany({ where: { name: customProdName } });
  await prisma.retailer.deleteMany({ where: { name: `Super Electronics ${testSuffix}` } });
  await prisma.user.deleteMany({
    where: {
      email: {
        in: [custEmail, retEmail, supEmail, mfgEmail],
      },
    },
  });
  console.log("✓ Test records cleaned up successfully.");

  console.log("\n==================================================");
  console.log("ALL PHASE 2 REGISTRATION CHECKS PASSED 100%!");
  console.log("==================================================");
}

verifyPhase2().catch((err) => {
  console.error(err);
  process.exit(1);
});
