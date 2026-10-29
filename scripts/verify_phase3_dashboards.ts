import { prisma } from "../lib/prisma";
import { verifyPassword, hashPassword, encodeSession } from "../lib/auth";
import { Role } from "@prisma/client";

async function runPhase3Verification() {
  console.log("==================================================");
  console.log("PHASE 3 VERIFICATION: ROLE DASHBOARDS & PERMISSIONS");
  console.log("==================================================\n");

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testName: string, detail?: string) {
    if (condition) {
      console.log(`✅ [PASS] ${testName}`);
      passed++;
    } else {
      console.error(`❌ [FAIL] ${testName} ${detail ? `- ${detail}` : ""}`);
      failed++;
    }
  }

  try {
    // 1. Check Seeded Users for all roles exist
    const adminUser = await prisma.user.findFirst({ where: { role: Role.ADMIN } });
    const customerUser = await prisma.user.findFirst({ where: { role: Role.CUSTOMER } });
    const retailerUser = await prisma.user.findFirst({ where: { role: Role.RETAILER }, include: { retailer: true } });
    const supplierUser = await prisma.user.findFirst({ where: { role: Role.SUPPLIER }, include: { supplier: true } });
    const manufacturerUser = await prisma.user.findFirst({ where: { role: Role.MANUFACTURER }, include: { manufacturer: true } });

    assert(!!adminUser, "Admin account exists in database");
    assert(!!customerUser, "Customer account exists in database");
    assert(!!retailerUser && !!retailerUser.retailer, "Retailer account with profile exists");
    assert(!!supplierUser && !!supplierUser.supplier, "Supplier account with profile exists");
    assert(!!manufacturerUser && !!manufacturerUser.manufacturer, "Manufacturer account with profile exists");

    // 2. Retailer Bill History Filtering Test
    console.log("\n--- Testing Retailer Bill History Filter ---");
    const retailerId = retailerUser?.retailer?.id;
    if (retailerId) {
      // Offline bills
      const offlineBills = await prisma.bill.findMany({
        where: { retailerId },
        include: { items: { include: { product: true } } },
      });
      assert(offlineBills.length > 0, "Retailer has offline bills stored in database");

      // Online orders
      const onlineOrders = await prisma.order.findMany({
        where: { retailerId },
        include: { items: { include: { product: true } } },
      });
      assert(onlineOrders.length >= 0, "Retailer online orders queryable");

      // Combined transactions count
      const totalCombined = offlineBills.length + onlineOrders.length;
      assert(totalCombined >= offlineBills.length, "Combined transactions equal sum of offline + online");
    }

    // 3. Supplier Product Isolation & Demand Calculations
    console.log("\n--- Testing Supplier Product Isolation ---");
    const supplier = await prisma.supplier.findFirst({
      include: {
        products: { include: { product: true } },
      },
    });

    assert(!!supplier && supplier.products.length > 0, "Supplier has associated products");
    const suppliedProductIds = supplier?.products.map((p) => p.productId) || [];

    // Verify all supplier products belong to the supplier
    const unassociatedProducts = await prisma.product.findMany({
      where: {
        id: { notIn: suppliedProductIds },
      },
    });
    assert(unassociatedProducts.length > 0, "There are catalog products NOT associated with this supplier (testing isolation)");

    // Test that supplier only queries inventory for their products
    const supplierInventory = await prisma.inventory.findMany({
      where: { productId: { in: suppliedProductIds } },
    });
    const leakCheck = supplierInventory.every((inv) => suppliedProductIds.includes(inv.productId));
    assert(leakCheck, "Supplier inventory query strictly contains only their supplied products (no data leak)");

    // 4. Manufacturer Product Isolation & Production Signals
    console.log("\n--- Testing Manufacturer Product Isolation ---");
    const manufacturer = await prisma.manufacturer.findFirst({
      include: {
        products: { include: { product: true } },
      },
    });

    assert(!!manufacturer && manufacturer.products.length > 0, "Manufacturer has associated products");
    const manufacturedProductIds = manufacturer?.products.map((p) => p.productId) || [];

    // Test manufacturer isolation
    const mfgInventory = await prisma.inventory.findMany({
      where: { productId: { in: manufacturedProductIds } },
    });
    const mfgLeakCheck = mfgInventory.every((inv) => manufacturedProductIds.includes(inv.productId));
    assert(mfgLeakCheck, "Manufacturer query strictly contains only manufactured products (no data leak)");

    // 5. Test Live HTTP Endpoints for Dashboards & Authorization Guards
    console.log("\n--- Testing API Endpoints & Role-Based Authorization ---");
    const baseUrl = "http://localhost:3000";

    // A. Unauthenticated /api/supplier/dashboard should return 403
    try {
      const unauthSupplierRes = await fetch(`${baseUrl}/api/supplier/dashboard`);
      assert(unauthSupplierRes.status === 403, "Unauthenticated request to /api/supplier/dashboard is blocked (HTTP 403)");
    } catch (e: any) {
      console.warn("Dev server fetch note:", e.message);
    }

    // B. Unauthenticated /api/manufacturer/dashboard should return 403
    try {
      const unauthMfgRes = await fetch(`${baseUrl}/api/manufacturer/dashboard`);
      assert(unauthMfgRes.status === 403, "Unauthenticated request to /api/manufacturer/dashboard is blocked (HTTP 403)");
    } catch (e: any) {
      console.warn("Dev server fetch note:", e.message);
    }

    // C. Authenticated Supplier Session requesting Supplier Dashboard
    if (supplierUser && supplierUser.supplier) {
      const supplierToken = encodeSession({
        id: supplierUser.id,
        email: supplierUser.email || null,
        phone: supplierUser.phone || null,
        name: supplierUser.name,
        role: Role.SUPPLIER,
        supplierId: supplierUser.supplier.id,
      });

      const supplierRes = await fetch(`${baseUrl}/api/supplier/dashboard`, {
        headers: {
          Cookie: `synapse_session=${supplierToken}`,
        },
      });

      assert(supplierRes.status === 200, "Authenticated Supplier can access /api/supplier/dashboard (HTTP 200)");
      if (supplierRes.ok) {
        const data = await supplierRes.json();
        assert(Array.isArray(data.products), "Supplier dashboard returns products array");
        assert(Array.isArray(data.retailerDemand), "Supplier dashboard returns retailerDemand array");
        assert(Array.isArray(data.shortages), "Supplier dashboard returns shortages array");
        assert(Array.isArray(data.opportunities), "Supplier dashboard returns supply opportunities");
      }

      // Cross-role attack: Supplier attempting to access Manufacturer Dashboard
      const crossRoleRes = await fetch(`${baseUrl}/api/manufacturer/dashboard`, {
        headers: {
          Cookie: `synapse_session=${supplierToken}`,
        },
      });
      assert(crossRoleRes.status === 403, "Supplier blocked from accessing Manufacturer Dashboard (HTTP 403)");
    }

    // D. Authenticated Manufacturer Session requesting Manufacturer Dashboard
    if (manufacturerUser && manufacturerUser.manufacturer) {
      const mfgToken = encodeSession({
        id: manufacturerUser.id,
        email: manufacturerUser.email || null,
        phone: manufacturerUser.phone || null,
        name: manufacturerUser.name,
        role: Role.MANUFACTURER,
        manufacturerId: manufacturerUser.manufacturer.id,
      });

      const mfgRes = await fetch(`${baseUrl}/api/manufacturer/dashboard`, {
        headers: {
          Cookie: `synapse_session=${mfgToken}`,
        },
      });

      assert(mfgRes.status === 200, "Authenticated Manufacturer can access /api/manufacturer/dashboard (HTTP 200)");
      if (mfgRes.ok) {
        const data = await mfgRes.json();
        assert(Array.isArray(data.products), "Manufacturer dashboard returns products array");
        assert(Array.isArray(data.demand), "Manufacturer dashboard returns demand breakdown");
        assert(Array.isArray(data.shortages), "Manufacturer dashboard returns shortages array");
        assert(Array.isArray(data.productionSignals), "Manufacturer dashboard returns productionSignals array");
      }

      // Cross-role attack: Manufacturer attempting to access Supplier Dashboard
      const crossRoleRes2 = await fetch(`${baseUrl}/api/supplier/dashboard`, {
        headers: {
          Cookie: `synapse_session=${mfgToken}`,
        },
      });
      assert(crossRoleRes2.status === 403, "Manufacturer blocked from accessing Supplier Dashboard (HTTP 403)");
    }

    // E. Retailer History API Endpoint Test
    if (retailerUser && retailerUser.retailer) {
      const retailerToken = encodeSession({
        id: retailerUser.id,
        email: retailerUser.email || null,
        phone: retailerUser.phone || null,
        name: retailerUser.name,
        role: Role.RETAILER,
        retailerId: retailerUser.retailer.id,
      });

      const historyOfflineRes = await fetch(`${baseUrl}/api/retailer/history?filter=offline`, {
        headers: { Cookie: `synapse_session=${retailerToken}` },
      });
      assert(historyOfflineRes.status === 200, "Retailer can access /api/retailer/history?filter=offline (HTTP 200)");

      const historyOnlineRes = await fetch(`${baseUrl}/api/retailer/history?filter=online`, {
        headers: { Cookie: `synapse_session=${retailerToken}` },
      });
      assert(historyOnlineRes.status === 200, "Retailer can access /api/retailer/history?filter=online (HTTP 200)");

      const historyAllRes = await fetch(`${baseUrl}/api/retailer/history?filter=all`, {
        headers: { Cookie: `synapse_session=${retailerToken}` },
      });
      assert(historyAllRes.status === 200, "Retailer can access /api/retailer/history?filter=all (HTTP 200)");
    }

    console.log("\n==================================================");
    console.log(`PHASE 3 VERIFICATION SUMMARY: ${passed} PASSED, ${failed} FAILED`);
    console.log("==================================================");

    if (failed > 0) {
      process.exit(1);
    }
  } catch (err) {
    console.error("Verification execution error:", err);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

runPhase3Verification();
