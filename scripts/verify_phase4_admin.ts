import { prisma } from "../lib/prisma";
import { encodeSession } from "../lib/auth";
import { Role } from "@prisma/client";

async function runPhase4Verification() {
  console.log("==================================================");
  console.log("PHASE 4 VERIFICATION: ADMIN CATEGORIZED VIEWS");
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
    const baseUrl = "http://localhost:3000";

    // 1. Fetch Admin User
    const adminUser = await prisma.user.findFirst({ where: { role: Role.ADMIN } });
    assert(!!adminUser, "System Administrator account exists in PostgreSQL");

    const adminToken = encodeSession({
      id: adminUser!.id,
      email: adminUser!.email || null,
      phone: adminUser!.phone || null,
      name: adminUser!.name,
      role: Role.ADMIN,
    });

    const adminHeaders = {
      Cookie: `synapse_session=${adminToken}`,
    };

    // 2. Fetch Non-Admin User (Customer) for negative security test
    const customerUser = await prisma.user.findFirst({ where: { role: Role.CUSTOMER } });
    assert(!!customerUser, "Customer account exists in PostgreSQL");

    const customerToken = encodeSession({
      id: customerUser!.id,
      email: customerUser!.email || null,
      phone: customerUser!.phone || null,
      name: customerUser!.name,
      role: Role.CUSTOMER,
    });

    const customerHeaders = {
      Cookie: `synapse_session=${customerToken}`,
    };

    // 3. Security Tests: Non-admin blocked from Admin APIs (HTTP 403)
    console.log("\n--- Testing Admin Security Guards (Negative Tests) ---");
    const unauthOverviewRes = await fetch(`${baseUrl}/api/admin/overview`);
    assert(unauthOverviewRes.status === 403, "Unauthenticated request to /api/admin/overview returns 403 Forbidden");

    const customerOverviewRes = await fetch(`${baseUrl}/api/admin/overview`, { headers: customerHeaders });
    assert(customerOverviewRes.status === 403, "Customer blocked from /api/admin/overview with 403 Forbidden");

    const customerUsersRes = await fetch(`${baseUrl}/api/admin/users?role=RETAILER`, { headers: customerHeaders });
    assert(customerUsersRes.status === 403, "Customer blocked from /api/admin/users with 403 Forbidden");

    // 4. Admin Overview API: Categorized Role Counts
    console.log("\n--- Testing Admin Overview Categorized Counts ---");
    const overviewRes = await fetch(`${baseUrl}/api/admin/overview`, { headers: adminHeaders });
    assert(overviewRes.status === 200, "Admin can access /api/admin/overview (HTTP 200)");
    const overviewData = await overviewRes.json();
    assert(typeof overviewData.counts === "object", "Overview response contains counts object");
    assert(overviewData.counts.customers >= 1, `Customer count verified (${overviewData.counts.customers})`);
    assert(overviewData.counts.retailers >= 4, `Retailer count verified (${overviewData.counts.retailers} >= 4)`);
    assert(overviewData.counts.suppliers >= 1, `Supplier count verified (${overviewData.counts.suppliers})`);
    assert(overviewData.counts.manufacturers >= 1, `Manufacturer count verified (${overviewData.counts.manufacturers})`);

    // 5. Admin Category: CUSTOMERS
    console.log("\n--- Testing Admin Customers Category ---");
    const customersRes = await fetch(`${baseUrl}/api/admin/users?role=CUSTOMER`, { headers: adminHeaders });
    assert(customersRes.status === 200, "Admin can fetch /api/admin/users?role=CUSTOMER (HTTP 200)");
    const customersData = await customersRes.json();
    assert(Array.isArray(customersData.users), "Returns array of customer users");
    assert(customersData.users.length > 0, "At least one customer returned");

    const testCustomerId = customersData.users[0].id;
    const customerDetailRes = await fetch(`${baseUrl}/api/admin/user/${testCustomerId}`, { headers: adminHeaders });
    assert(customerDetailRes.status === 200, "Admin can inspect individual Customer profile (HTTP 200)");
    const customerDetail = await customerDetailRes.json();
    assert(customerDetail.account.role === Role.CUSTOMER, "Customer profile account role is CUSTOMER");
    assert(!!customerDetail.account.demoCredentials, "Customer profile includes demo credentials helper");
    assert(Array.isArray(customerDetail.roleData.orders), "Customer profile includes real orders array");

    // 6. Admin Category: RETAILERS
    console.log("\n--- Testing Admin Retailers Category ---");
    const retailersRes = await fetch(`${baseUrl}/api/admin/users?role=RETAILER`, { headers: adminHeaders });
    assert(retailersRes.status === 200, "Admin can fetch /api/admin/users?role=RETAILER (HTTP 200)");
    const retailersData = await retailersRes.json();
    assert(Array.isArray(retailersData.users), "Returns array of retailer users");

    // Verify existing seeded retailers appear
    const sharma = retailersData.users.find((r: any) => r.name.includes("Sharma"));
    assert(!!sharma, "Existing seeded retailer 'Sharma Electronics' appears in Admin list");
    const mobileWorld = retailersData.users.find((r: any) => r.name.includes("Mobile World"));
    assert(!!mobileWorld, "Existing seeded retailer 'Mobile World' appears in Admin list");

    const testRetailerId = sharma.retailerId || sharma.id;
    const retailerDetailRes = await fetch(`${baseUrl}/api/admin/user/${testRetailerId}`, { headers: adminHeaders });
    assert(retailerDetailRes.status === 200, "Admin can inspect individual Retailer profile (HTTP 200)");
    const retailerDetail = await retailerDetailRes.json();
    assert(!!retailerDetail.shop, "Retailer detail contains shop profile");
    assert(Array.isArray(retailerDetail.inventory), "Retailer detail contains live inventory");
    assert(retailerDetail.inventory.length > 0, "Retailer has live inventory items");
    assert(Array.isArray(retailerDetail.bills), "Retailer detail contains offline bills");
    assert(Array.isArray(retailerDetail.orders), "Retailer detail contains customer orders");

    // 7. Admin Category: SUPPLIERS
    console.log("\n--- Testing Admin Suppliers Category ---");
    const suppliersRes = await fetch(`${baseUrl}/api/admin/users?role=SUPPLIER`, { headers: adminHeaders });
    assert(suppliersRes.status === 200, "Admin can fetch /api/admin/users?role=SUPPLIER (HTTP 200)");
    const suppliersData = await suppliersRes.json();
    assert(Array.isArray(suppliersData.users), "Returns array of supplier users");
    assert(suppliersData.users.length > 0, "At least one supplier returned");

    const testSupplierId = suppliersData.users[0].id;
    const supplierDetailRes = await fetch(`${baseUrl}/api/admin/user/${testSupplierId}`, { headers: adminHeaders });
    assert(supplierDetailRes.status === 200, "Admin can inspect individual Supplier profile (HTTP 200)");
    const supplierDetail = await supplierDetailRes.json();
    assert(!!supplierDetail.business, "Supplier detail contains business profile");
    assert(Array.isArray(supplierDetail.productsSupplied), "Supplier detail contains productsSupplied");
    assert(supplierDetail.productsSupplied.length > 0, "Supplier has associated products");
    assert(Array.isArray(supplierDetail.retailerDemand), "Supplier detail contains retailerDemand");
    assert(Array.isArray(supplierDetail.shortages), "Supplier detail contains shortages");

    // 8. Admin Category: MANUFACTURERS
    console.log("\n--- Testing Admin Manufacturers Category ---");
    const manufacturersRes = await fetch(`${baseUrl}/api/admin/users?role=MANUFACTURER`, { headers: adminHeaders });
    assert(manufacturersRes.status === 200, "Admin can fetch /api/admin/users?role=MANUFACTURER (HTTP 200)");
    const mfgData = await manufacturersRes.json();
    assert(Array.isArray(mfgData.users), "Returns array of manufacturer users");
    assert(mfgData.users.length > 0, "At least one manufacturer returned");

    const testMfgId = mfgData.users[0].id;
    const mfgDetailRes = await fetch(`${baseUrl}/api/admin/user/${testMfgId}`, { headers: adminHeaders });
    assert(mfgDetailRes.status === 200, "Admin can inspect individual Manufacturer profile (HTTP 200)");
    const mfgDetail = await mfgDetailRes.json();
    assert(!!mfgDetail.business, "Manufacturer detail contains business profile");
    assert(Array.isArray(mfgDetail.productsManufactured), "Manufacturer detail contains productsManufactured");
    assert(mfgDetail.productsManufactured.length > 0, "Manufacturer has associated products");
    assert(Array.isArray(mfgDetail.channelInventory), "Manufacturer detail contains channelInventory");

    console.log("\n==================================================");
    console.log(`PHASE 4 VERIFICATION SUMMARY: ${passed} PASSED, ${failed} FAILED`);
    console.log("==================================================");

    if (failed > 0) {
      process.exit(1);
    }
  } catch (err) {
    console.error("Admin verification execution error:", err);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

runPhase4Verification();
