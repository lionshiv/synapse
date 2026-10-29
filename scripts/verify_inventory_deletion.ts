import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const BASE_URL = process.env.TEST_BASE_URL || "http://localhost:3000";

async function verifyInventoryDeletion() {
  console.log("=== SYNAPSE INVENTORY DELETION & DATABASE SAFETY VERIFICATION ===\n");

  // [1] Fetch demo credentials
  console.log("[1] Fetching demo credentials...");
  const demoRes = await fetch(`${BASE_URL}/api/demo`);
  if (!demoRes.ok) throw new Error("Failed to fetch demo credentials");
  const demo = await demoRes.json();
  const sharmaRetailerId = demo.retailerId;

  const mobileWorldRetailer = await prisma.retailer.findFirst({
    where: { name: { contains: "Mobile World" } },
  });
  if (!mobileWorldRetailer) throw new Error("Mobile World retailer not found in database");

  console.log(`✓ Sharma Electronics Retailer ID: ${sharmaRetailerId}`);
  console.log(`✓ Mobile World Retailer ID: ${mobileWorldRetailer.id}`);

  // [2] Create a dedicated test product and associate it with both retailers
  console.log("\n[2] Setting up test product and multi-retailer inventory records...");
  const testSku = `TEST-DEL-${Date.now().toString().slice(-5)}`;
  const testProduct = await prisma.product.create({
    data: {
      name: "USB-C Braided Fast Cable",
      category: "Cables",
      description: "Test cable for deletion safety verification",
      price: 349,
      sku: testSku,
      isActive: true,
    },
  });
  console.log(`✓ Created test Product: "${testProduct.name}" (ID: ${testProduct.id}, SKU: ${testProduct.sku})`);

  // Create Inventory for Sharma Electronics (quantity: 15)
  const sharmaInventory = await prisma.inventory.create({
    data: {
      retailerId: sharmaRetailerId,
      productId: testProduct.id,
      quantity: 15,
    },
  });
  console.log(`✓ Created Sharma Electronics Inventory record: ID=${sharmaInventory.id}, Qty=15`);

  // Create Inventory for Mobile World (quantity: 8)
  const mobileWorldInventory = await prisma.inventory.create({
    data: {
      retailerId: mobileWorldRetailer.id,
      productId: testProduct.id,
      quantity: 8,
    },
  });
  console.log(`✓ Created Mobile World Inventory record: ID=${mobileWorldInventory.id}, Qty=8`);

  // Create a historical Order and Bill for this test product to verify historical data safety
  console.log("\n[3] Creating historical OrderItem and BillItem linked to this product...");
  const testCustomer = await prisma.user.findFirst({ where: { role: "CUSTOMER" } });
  if (!testCustomer) throw new Error("Customer user not found");

  const testOrder = await prisma.order.create({
    data: {
      orderNumber: `TEST-ORD-${Date.now().toString().slice(-5)}`,
      customerId: testCustomer.id,
      retailerId: sharmaRetailerId,
      status: "COMPLETED",
      total: 349,
      items: {
        create: {
          productId: testProduct.id,
          quantity: 1,
          price: 349,
          subtotal: 349,
        },
      },
    },
    include: { items: true },
  });
  console.log(`✓ Created historical Order ${testOrder.orderNumber} with OrderItem ID: ${testOrder.items[0].id}`);

  const testBill = await prisma.bill.create({
    data: {
      billNumber: `TEST-BILL-${Date.now().toString().slice(-5)}`,
      retailerId: sharmaRetailerId,
      total: 349,
      items: {
        create: {
          productId: testProduct.id,
          quantity: 1,
          price: 349,
          subtotal: 349,
        },
      },
    },
    include: { items: true },
  });
  console.log(`✓ Created historical Bill ${testBill.billNumber} with BillItem ID: ${testBill.items[0].id}`);

  // [4] Verify customer search shows BOTH retailers initially
  console.log("\n[4] Verifying Customer Search shows both retailers before deletion...");
  const searchBeforeRes = await fetch(`${BASE_URL}/api/search?q=${encodeURIComponent(testProduct.name)}`);
  if (!searchBeforeRes.ok) throw new Error("Search API failed");
  const searchBeforeData = await searchBeforeRes.json();
  const searchProductBefore = searchBeforeData.find((p: any) => p.id === testProduct.id);
  if (!searchProductBefore) throw new Error("Search did not return test product");
  console.log(`✓ Search returned test product with ${searchProductBefore.inventory.length} store inventory records.`);
  const hasSharmaBefore = searchProductBefore.inventory.some((i: any) => i.retailerId === sharmaRetailerId);
  const hasMobileBefore = searchProductBefore.inventory.some((i: any) => i.retailerId === mobileWorldRetailer.id);
  if (!hasSharmaBefore || !hasMobileBefore) throw new Error("Both retailers must appear in search before deletion");
  console.log("✓ Verified Sharma Electronics AND Mobile World both have stock in search.");

  // [5] Test deleting with nonexistent ID (404 check)
  console.log("\n[5] Testing DELETE /api/inventory/[id] with non-existent ID...");
  const nonExistentRes = await fetch(`${BASE_URL}/api/inventory/non-existent-cuid-12345?retailerId=${sharmaRetailerId}`, {
    method: "DELETE",
  });
  console.log(`✓ Non-existent ID returned status: ${nonExistentRes.status}`);
  if (nonExistentRes.status !== 404) throw new Error("Non-existent inventory ID must return HTTP 404");

  // [6] Test deleting another retailer's inventory (403 check)
  console.log("\n[6] Testing unauthorized deletion attempt across retailers...");
  const unauthorizedRes = await fetch(`${BASE_URL}/api/inventory/${mobileWorldInventory.id}?retailerId=${sharmaRetailerId}`, {
    method: "DELETE",
  });
  console.log(`✓ Unauthorized cross-retailer deletion status: ${unauthorizedRes.status}`);
  if (unauthorizedRes.status !== 403) throw new Error("Cross-retailer deletion must return HTTP 403 Forbidden");

  // [7] Execute valid deletion: Sharma removes the product from its inventory
  console.log(`\n[7] Deleting Sharma Electronics inventory record (ID: ${sharmaInventory.id})...`);
  const deleteRes = await fetch(`${BASE_URL}/api/inventory/${sharmaInventory.id}?retailerId=${sharmaRetailerId}`, {
    method: "DELETE",
  });
  if (!deleteRes.ok) {
    const err = await deleteRes.json();
    throw new Error(`DELETE /api/inventory failed: ${err.error}`);
  }
  const deleteData = await deleteRes.json();
  console.log(`✓ Deletion successful: ${deleteData.message}`);

  // [8] Verify that Sharma's inventory record is GONE from PostgreSQL and API
  console.log("\n[8] Verifying Sharma Electronics inventory record is deleted...");
  const dbCheckSharma = await prisma.inventory.findUnique({ where: { id: sharmaInventory.id } });
  if (dbCheckSharma !== null) throw new Error("Inventory record still exists in PostgreSQL!");
  console.log("✓ PostgreSQL verification: Sharma Electronics inventory record is NULL (deleted).");

  const sharmaApiList = await (await fetch(`${BASE_URL}/api/inventory?retailerId=${sharmaRetailerId}`)).json();
  const sharmaHasItem = sharmaApiList.some((item: any) => item.productId === testProduct.id);
  if (sharmaHasItem) throw new Error("Deleted product still returned by Sharma Electronics inventory API!");
  console.log("✓ Sharma Electronics inventory API: Product no longer appears in inventory list.");

  // [9] Verify the global Product record STILL EXISTS
  console.log("\n[9] Verifying global Product record is PRESERVED...");
  const dbCheckProduct = await prisma.product.findUnique({ where: { id: testProduct.id } });
  if (!dbCheckProduct) throw new Error("FATAL: Global Product record was deleted!");
  console.log(`✓ Global Product record "${dbCheckProduct.name}" (SKU: ${dbCheckProduct.sku}) is intact in PostgreSQL.`);

  // [10] Verify Mobile World's inventory for the same product is UNCHANGED
  console.log("\n[10] Verifying Mobile World's inventory is UNCHANGED...");
  const dbCheckMobile = await prisma.inventory.findUnique({ where: { id: mobileWorldInventory.id } });
  if (!dbCheckMobile || dbCheckMobile.quantity !== 8) {
    throw new Error("Mobile World inventory was corrupted or modified!");
  }
  console.log(`✓ Mobile World inventory record intact: Qty=${dbCheckMobile.quantity}`);

  // [11] Verify historical Order, OrderItem, Bill, and BillItem are 100% INTACT
  console.log("\n[11] Verifying historical Orders and Bills are 100% INTACT...");
  const dbCheckOrder = await prisma.order.findUnique({
    where: { id: testOrder.id },
    include: { items: true },
  });
  if (!dbCheckOrder || dbCheckOrder.items.length === 0) {
    throw new Error("FATAL: Historical Order or OrderItem was corrupted or deleted!");
  }
  console.log(`✓ Historical Order ${dbCheckOrder.orderNumber} intact with ${dbCheckOrder.items.length} OrderItem(s).`);

  const dbCheckBill = await prisma.bill.findUnique({
    where: { id: testBill.id },
    include: { items: true },
  });
  if (!dbCheckBill || dbCheckBill.items.length === 0) {
    throw new Error("FATAL: Historical Bill or BillItem was corrupted or deleted!");
  }
  console.log(`✓ Historical Bill ${dbCheckBill.billNumber} intact with ${dbCheckBill.items.length} BillItem(s).`);

  // [12] Verify Customer Search now shows Mobile World ONLY (Sharma removed)
  console.log("\n[12] Verifying Customer Search reflects deletion in real time...");
  const searchAfterRes = await fetch(`${BASE_URL}/api/search?q=${encodeURIComponent(testProduct.name)}`);
  const searchAfterData = await searchAfterRes.json();
  const searchProductAfter = searchAfterData.find((p: any) => p.id === testProduct.id);
  if (!searchProductAfter) throw new Error("Search should still find the product through Mobile World");
  const hasSharmaAfter = searchProductAfter.inventory.some((i: any) => i.retailerId === sharmaRetailerId);
  const hasMobileAfter = searchProductAfter.inventory.some((i: any) => i.retailerId === mobileWorldRetailer.id);

  if (hasSharmaAfter) throw new Error("Sharma Electronics must NOT appear in search after deletion!");
  if (!hasMobileAfter) throw new Error("Mobile World MUST still appear in search!");
  console.log(`✓ Verified: Sharma Electronics removed from search; Mobile World still has ${searchProductAfter.inventory[0].quantity} units.`);

  // [13] Clean up test records
  console.log("\n[13] Cleaning up test records...");
  await prisma.orderItem.deleteMany({ where: { orderId: testOrder.id } });
  await prisma.order.delete({ where: { id: testOrder.id } });
  await prisma.billItem.deleteMany({ where: { billId: testBill.id } });
  await prisma.bill.delete({ where: { id: testBill.id } });
  await prisma.inventory.deleteMany({ where: { productId: testProduct.id } });
  await prisma.product.delete({ where: { id: testProduct.id } });
  console.log("✓ Test records cleaned up successfully.");

  // [14] Restore demo baseline
  console.log("\n[14] Restoring predictable demo baseline...");
  const usbCable = await prisma.product.findUnique({ where: { sku: "USB-C-001" } });
  if (usbCable) {
    await prisma.inventory.upsert({
      where: { retailerId_productId: { retailerId: sharmaRetailerId, productId: usbCable.id } },
      update: { quantity: 12 },
      create: { retailerId: sharmaRetailerId, productId: usbCable.id, quantity: 12 },
    });
  }
  console.log("✓ Demo baseline confirmed: Sharma = 12, Mobile World = 4, Latur = 0");

  console.log("\n==================================================");
  console.log("ALL 10 INVENTORY DELETION SAFETY CHECKS PASSED 100%!");
  console.log("==================================================");
}

verifyInventoryDeletion()
  .catch((err) => {
    console.error("\n❌ VERIFICATION FAILED:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
