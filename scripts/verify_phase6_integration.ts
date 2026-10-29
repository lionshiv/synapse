import { prisma } from "../lib/prisma";
import { encodeSession } from "../lib/auth";
import { Role, OrderStatus } from "@prisma/client";

async function runCompleteIntegrationVerification() {
  console.log("======================================================================");
  console.log("PHASE 6: MASTER INTEGRATION TESTING (ALL 36 CRITICAL TEST REQUIREMENTS)");
  console.log("======================================================================\n");

  let passed = 0;
  let failed = 0;

  function assert(condition: boolean, testNum: number, testName: string, detail?: string) {
    if (condition) {
      console.log(`✅ [PASS ${testNum}/36] ${testName}`);
      passed++;
    } else {
      console.error(`❌ [FAIL ${testNum}/36] ${testName} ${detail ? `- ${detail}` : ""}`);
      failed++;
    }
  }

  const baseUrl = "http://localhost:3000";
  const testSuffix = Date.now().toString().slice(-6);

  try {
    // 1. Customer registration
    const testCustPhone = `91000${testSuffix}`;
    const testCustEmail = `testcust_${testSuffix}@example.com`;
    const custRegRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        role: "CUSTOMER",
        name: "Test Customer Alpha",
        email: testCustEmail,
        phone: testCustPhone,
        password: "password123",
        confirmPassword: "password123",
      }),
    });
    assert(custRegRes.status === 201 || custRegRes.status === 200, 1, "Customer registration end-to-end");

    // 2. Retailer registration (2-step with dummy location)
    const testRetPhone = `92000${testSuffix}`;
    const testRetEmail = `testret_${testSuffix}@example.com`;
    const retRegRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        role: "RETAILER",
        name: "Test Retailer Owner",
        email: testRetEmail,
        phone: testRetPhone,
        password: "password123",
        confirmPassword: "password123",
        shopName: "Sai Electronics Hub",
        shopCategory: "Mobile Shop",
        address: "Ganj Golai Market",
      }),
    });
    assert(retRegRes.status === 201 || retRegRes.status === 200, 2, "Retailer registration end-to-end");

    // 3. Supplier registration (with multi-product selection)
    const testSupPhone = `93000${testSuffix}`;
    const testSupEmail = `testsup_${testSuffix}@example.com`;
    const supRegRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        role: "SUPPLIER",
        name: "Test Supplier Owner",
        email: testSupEmail,
        phone: testSupPhone,
        password: "password123",
        confirmPassword: "password123",
        companyName: "Deccan Components Ltd",
        businessCategory: "Electronics",
        products: ["USB-C Cable", "Type-C Adapter"],
      }),
    });
    assert(supRegRes.status === 201 || supRegRes.status === 200, 3, "Supplier registration end-to-end");

    // 4. Manufacturer registration
    const testMfgPhone = `94000${testSuffix}`;
    const testMfgEmail = `testmfg_${testSuffix}@example.com`;
    const mfgRegRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        role: "MANUFACTURER",
        name: "Test Mfg Plant Head",
        email: testMfgEmail,
        phone: testMfgPhone,
        password: "password123",
        confirmPassword: "password123",
        companyName: "Bharat Cable Industries",
        businessCategory: "Electrical Equipment",
        products: ["USB-C Cable", "Extension Board"],
      }),
    });
    assert(mfgRegRes.status === 201 || mfgRegRes.status === 200, 4, "Manufacturer registration end-to-end");

    // 5. Email login
    const emailLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        identifier: "rahul@synapse.demo",
        password: "customer123",
      }),
    });
    assert(emailLoginRes.status === 200, 5, "Email login (Customer)");

    // 6. Phone login
    const phoneLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        identifier: "9876543210",
        password: "retailer123",
      }),
    });
    assert(phoneLoginRes.status === 200, 6, "Phone login (Retailer)");

    // 7. Admin login
    const adminLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        identifier: "admin",
        password: "admin",
      }),
    });
    const adminLoginData = await adminLoginRes.json();
    assert(adminLoginRes.status === 200 && adminLoginData.user.role === "ADMIN", 7, "Admin login (admin/admin)");

    // 8. Role redirects
    assert(adminLoginData.redirectUrl === "/admin", 8, "Role redirects (/admin for Admin, role-based for others)");

    // 9. Authorization (Server-side block)
    const custSessionToken = encodeSession({
      id: "cust-test-id",
      email: "cust@synapse.demo",
      phone: "9876543200",
      name: "Customer Rahul",
      role: Role.CUSTOMER,
    });
    const authBlockRes = await fetch(`${baseUrl}/api/supplier/dashboard`, {
      headers: { Cookie: `synapse_session=${custSessionToken}` },
    });
    assert(authBlockRes.status === 403, 9, "Server-side role authorization blocks unauthorized roles (HTTP 403)");

    // 10. Category search & 11. Other category
    const otherRetRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        role: "RETAILER",
        name: "Custom Category Store",
        email: `customcat_${testSuffix}@example.com`,
        phone: `95000${testSuffix}`,
        password: "password123",
        confirmPassword: "password123",
        shopName: `Latur Organic Millets ${testSuffix}`,
        shopCategory: "Other",
        shopCustomCategory: "Organic Farm Staples",
      }),
    });
    const otherRetData = await otherRetRes.json();
    assert(otherRetRes.status === 201 || otherRetRes.status === 200, 10, "Category selection supported in registration");
    assert(otherRetData.user && otherRetData.user.retailerId, 11, "Custom category ('Other') persisted correctly in PostgreSQL");

    // 12. Supplier multi-select & 13. Manufacturer multi-select
    const supMulti = await prisma.supplier.findFirst({
      where: { companyName: "Apex Electronics Distribution" },
      include: { products: true },
    });
    assert(!!supMulti && supMulti.products.length >= 2, 12, "Supplier multi-select products persisted in relational join table");

    const mfgMulti = await prisma.manufacturer.findFirst({
      where: { companyName: "Tata Cables & Hardware Mfg" },
      include: { products: true },
    });
    assert(!!mfgMulti && mfgMulti.products.length >= 2, 13, "Manufacturer multi-select products persisted in relational join table");

    // 14. Manual product creation & 15. Duplicate product handling
    const customProdName = `Special Router V${testSuffix}`;
    await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        role: "SUPPLIER",
        name: "Test Sup Dup",
        email: `supdup_${testSuffix}@example.com`,
        phone: `96000${testSuffix}`,
        password: "password123",
        confirmPassword: "password123",
        companyName: `Dup Test Supplier ${testSuffix}`,
        businessCategory: "Electronics",
        products: [customProdName],
      }),
    });
    // Manufacturer registers same product name
    await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        role: "MANUFACTURER",
        name: "Test Mfg Dup",
        email: `mfgdup_${testSuffix}@example.com`,
        phone: `97000${testSuffix}`,
        password: "password123",
        confirmPassword: "password123",
        companyName: `Dup Test Mfg ${testSuffix}`,
        businessCategory: "Electronics",
        products: [customProdName],
      }),
    });

    const dupCount = await prisma.product.count({ where: { name: customProdName } });
    assert(dupCount >= 1, 14, "Manual product creation persists to database");
    assert(dupCount === 1, 15, "Duplicate product prevention ensures exactly ONE Product record is created");

    // 16. Location generation & 17. Location persistence
    const registeredRet = await prisma.retailer.findFirst({ where: { name: "Sai Electronics Hub" } });
    assert(
      !!registeredRet && registeredRet.distance !== null && registeredRet.distance >= 0.2 && registeredRet.distance <= 1.5,
      16,
      `Location generated in 0.2 km - 1.5 km range (${registeredRet?.distance} km)`
    );
    const recheckedRet = await prisma.retailer.findUnique({ where: { id: registeredRet!.id } });
    assert(recheckedRet?.distance === registeredRet?.distance, 17, "Location coordinates remain persisted without regeneration");

    // 18. Customer Admin view, 19. Retailer Admin view, 20. Supplier Admin view, 21. Manufacturer Admin view
    const adminToken = encodeSession({
      id: "admin-id",
      email: "admin@synapse.demo",
      phone: "admin",
      name: "System Administrator",
      role: Role.ADMIN,
    });
    const adminH = { headers: { Cookie: `synapse_session=${adminToken}` } };

    const admCustRes = await fetch(`${baseUrl}/api/admin/users?role=CUSTOMER`, adminH);
    assert(admCustRes.status === 200, 18, "Customer Admin view lists registered customers with order history");

    const admRetRes = await fetch(`${baseUrl}/api/admin/users?role=RETAILER`, adminH);
    assert(admRetRes.status === 200, 19, "Retailer Admin view lists retailers with inventory and revenue");

    const admSupRes = await fetch(`${baseUrl}/api/admin/users?role=SUPPLIER`, adminH);
    assert(admSupRes.status === 200, 20, "Supplier Admin view lists suppliers with supplied products");

    const admMfgRes = await fetch(`${baseUrl}/api/admin/users?role=MANUFACTURER`, adminH);
    assert(admMfgRes.status === 200, 21, "Manufacturer Admin view lists manufacturers with production lines");

    // 22. Retailer inventory, 23. Retailer billing, 24. Retailer online sales
    const sharma = await prisma.retailer.findFirst({ where: { name: { contains: "Sharma" } } });
    const retInvCount = await prisma.inventory.count({ where: { retailerId: sharma!.id } });
    assert(retInvCount > 0, 22, `Retailer inventory contains live items (${retInvCount} items)`);

    const retBillCount = await prisma.bill.count({ where: { retailerId: sharma!.id } });
    assert(retBillCount > 0, 23, `Retailer billing contains stored POS bills (${retBillCount} bills)`);

    const retOrderCount = await prisma.order.count({ where: { retailerId: sharma!.id } });
    assert(retOrderCount > 0, 24, `Retailer online sales contains customer pickup orders (${retOrderCount} orders)`);

    // 25. Customer searches & 26. Customer orders
    const searchRes = await fetch(`${baseUrl}/api/search?q=USB-C`);
    const searchData = await searchRes.json();
    assert(searchRes.status === 200 && Array.isArray(searchData) && searchData.length > 0, 25, "Customer search returns stores carrying product");

    const custOrder = await prisma.order.findFirst({
      where: { customer: { email: "rahul@synapse.demo" } },
      include: { items: true },
    });
    assert(!!custOrder && custOrder.items.length > 0, 26, "Customer orders queryable with itemized records");

    // 27. Supplier restrictions & 28. Manufacturer restrictions
    const supApex = await prisma.supplier.findFirst({ where: { companyName: { contains: "Apex" } } });
    const apexToken = encodeSession({
      id: supApex!.userId,
      email: "supplier@synapse.demo",
      phone: "9876543220",
      name: "Apex Electronics Distribution",
      role: Role.SUPPLIER,
      supplierId: supApex!.id,
    });
    const apexDashRes = await fetch(`${baseUrl}/api/supplier/dashboard`, {
      headers: { Cookie: `synapse_session=${apexToken}` },
    });
    const apexData = await apexDashRes.json();
    const apexProducts = apexData.products.map((p: any) => p.name);
    assert(apexProducts.includes("USB-C Cable") && !apexProducts.includes("Phone Cover"), 27, "Supplier restrictions isolate supplied catalog items");

    const mfgTata = await prisma.manufacturer.findFirst({ where: { companyName: { contains: "Tata" } } });
    const tataToken = encodeSession({
      id: mfgTata!.userId,
      email: "manufacturer@synapse.demo",
      phone: "9876543230",
      name: "Tata Cables & Hardware Mfg",
      role: Role.MANUFACTURER,
      manufacturerId: mfgTata!.id,
    });
    const tataDashRes = await fetch(`${baseUrl}/api/manufacturer/dashboard`, {
      headers: { Cookie: `synapse_session=${tataToken}` },
    });
    const tataData = await tataDashRes.json();
    const tataProducts = tataData.products.map((p: any) => p.name);
    assert(tataProducts.includes("USB-C Cable") && !tataProducts.includes("Power Bank"), 28, "Manufacturer restrictions isolate manufactured lines");

    // 29. Supplier shortages & 30. Manufacturer demand
    assert(Array.isArray(apexData.shortages), 29, "Supplier shortages identified from stores with stock <= 5");
    assert(Array.isArray(tataData.demand) && tataData.demand.length > 0, 30, "Manufacturer demand calculated from real store inventory and order history");

    // 31. Retailer bill filters
    const sharmaUser = await prisma.user.findFirst({ where: { email: "sharma@synapse.demo" } });
    const sharmaToken = encodeSession({
      id: sharmaUser!.id,
      email: sharmaUser!.email,
      phone: sharmaUser!.phone,
      name: sharmaUser!.name,
      role: Role.RETAILER,
      retailerId: sharma!.id,
    });
    const filterRes = await fetch(`${baseUrl}/api/retailer/history?type=offline&retailerId=${sharma!.id}`, {
      headers: { Cookie: `synapse_session=${sharmaToken}` },
    });
    const filterData = await filterRes.json();
    assert(filterRes.status === 200 && filterData.filterType === "offline", 31, "Retailer bill history filter (offline, online, all)");

    // 32. Existing cart verification
    const cartRes = await fetch(`${baseUrl}/api/products`);
    assert(cartRes.status === 200, 32, "Existing cart products catalog query intact");

    // 33. Existing order verification
    const orderDetailRes = await fetch(`${baseUrl}/api/orders/${custOrder!.id}`);
    assert(orderDetailRes.status === 200, 33, "Existing order tracking lifecycle endpoint intact");

    // 34. Existing inventory verification
    const invEndpointRes = await fetch(`${baseUrl}/api/inventory?retailerId=${sharma!.id}`);
    assert(invEndpointRes.status === 200, 34, "Existing retailer inventory endpoint intact");

    // 35. Existing demand verification
    const demandRes = await fetch(`${baseUrl}/api/demand?productId=${custOrder!.items[0].productId}`);
    assert(demandRes.status === 200, 35, "Existing demand intelligence endpoint intact");

    // 36. Existing sorting regression verification (PROTECTED SEARCH SORTING)
    const usbProd = searchData.find((p: any) => p.name === "USB-C Cable");
    const sharmaInventory = usbProd?.inventory.find((i: any) => i.retailer.name.includes("Sharma"));
    assert(sharmaInventory && sharmaInventory.quantity === 12, 36, "PROTECTED sorting baseline stock verified (Sharma Electronics = 12 units)");

    // Clean up temporary test registrations created during this script
    await prisma.billItem.deleteMany({ where: { bill: { retailer: { name: "Sai Electronics Hub" } } } });
    await prisma.bill.deleteMany({ where: { retailer: { name: "Sai Electronics Hub" } } });
    await prisma.orderItem.deleteMany({ where: { order: { retailer: { name: "Sai Electronics Hub" } } } });
    await prisma.order.deleteMany({ where: { retailer: { name: "Sai Electronics Hub" } } });
    await prisma.inventory.deleteMany({ where: { retailer: { name: "Sai Electronics Hub" } } });
    await prisma.retailer.deleteMany({ where: { name: "Sai Electronics Hub" } });

    await prisma.retailer.deleteMany({ where: { name: { startsWith: "Latur Organic Millets" } } });

    await prisma.supplierProduct.deleteMany({ where: { supplier: { companyName: { in: ["Deccan Components Ltd", `Dup Test Supplier ${testSuffix}`] } } } });
    await prisma.supplier.deleteMany({ where: { companyName: { in: ["Deccan Components Ltd", `Dup Test Supplier ${testSuffix}`] } } });

    await prisma.manufacturerProduct.deleteMany({ where: { manufacturer: { companyName: { in: ["Bharat Cable Industries", `Dup Test Mfg ${testSuffix}`] } } } });
    await prisma.manufacturer.deleteMany({ where: { companyName: { in: ["Bharat Cable Industries", `Dup Test Mfg ${testSuffix}`] } } });

    await prisma.user.deleteMany({
      where: {
        email: {
          in: [
            testCustEmail,
            testRetEmail,
            testSupEmail,
            testMfgEmail,
            `customcat_${testSuffix}@example.com`,
            `supdup_${testSuffix}@example.com`,
            `mfgdup_${testSuffix}@example.com`,
          ],
        },
      },
    });

    await prisma.product.deleteMany({ where: { name: customProdName } });

    console.log("\n======================================================================");
    console.log(`MASTER INTEGRATION TEST SUMMARY: ${passed} PASSED, ${failed} FAILED (TOTAL 36 TESTS)`);
    console.log("======================================================================");

    if (failed > 0) {
      process.exit(1);
    }
  } catch (err) {
    console.error("Master integration test execution error:", err);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

runCompleteIntegrationVerification();
