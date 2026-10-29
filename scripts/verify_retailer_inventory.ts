import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const BASE_URL = "http://localhost:3000";

async function verifyRetailerInventory() {
  console.log("=== SYNAPSE RETAILER INVENTORY MANAGEMENT VERIFICATION ===");

  // 1. Fetch demo credentials
  console.log("\n[1] Fetching demo retailer credentials...");
  const demoRes = await fetch(`${BASE_URL}/api/demo`);
  if (!demoRes.ok) throw new Error("Demo API failed");
  const demo = await demoRes.json();
  console.log(`✓ Demo retailer ID: ${demo.retailerId}`);

  // 2. GET /api/inventory?retailerId=...
  console.log("\n[2] Fetching retailer inventory from API...");
  const invRes = await fetch(`${BASE_URL}/api/inventory?retailerId=${demo.retailerId}`);
  if (!invRes.ok) throw new Error("GET /api/inventory failed");
  const inventory = await invRes.json();
  console.log(`✓ Retrieved ${inventory.length} inventory records for retailer.`);

  const usbCableRecord = inventory.find((i: any) => i.product.name === "USB-C Cable");
  if (!usbCableRecord) throw new Error("USB-C Cable not found in retailer inventory");
  console.log(`✓ Found USB-C Cable (Record ID: ${usbCableRecord.id}), Current Stock: ${usbCableRecord.quantity}`);

  // Ensure starting at baseline of 12
  if (usbCableRecord.quantity !== 12) {
    await prisma.inventory.update({
      where: { id: usbCableRecord.id },
      data: { quantity: 12 },
    });
    console.log("✓ Reset starting stock to 12 for clean test.");
  }

  // 3. Search and filter test
  console.log("\n[3] Testing inventory search/filtering logic...");
  const filteredByName = inventory.filter((i: any) =>
    i.product.name.toLowerCase().includes("usb-c")
  );
  if (filteredByName.length === 0) throw new Error("Search by name failed");
  console.log(`✓ Search by name 'usb-c': found ${filteredByName.length} items`);

  const filteredBySku = inventory.filter((i: any) =>
    i.product.sku.toLowerCase().includes("usb-c-001")
  );
  if (filteredBySku.length === 0) throw new Error("Search by SKU failed");
  console.log(`✓ Search by SKU 'USB-C-001': found ${filteredBySku.length} items`);

  const filteredByCategory = inventory.filter((i: any) =>
    i.product.category.toLowerCase().includes("cables")
  );
  if (filteredByCategory.length === 0) throw new Error("Search by category failed");
  console.log(`✓ Search by category 'Cables': found ${filteredByCategory.length} items`);

  // 4. Update stock 12 -> 20
  console.log("\n[4] Updating stock from 12 -> 20 (PATCH /api/inventory/[id])...");
  const updateRes1 = await fetch(`${BASE_URL}/api/inventory/${usbCableRecord.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ quantity: 20 }),
  });
  if (!updateRes1.ok) throw new Error("Stock update 12 -> 20 failed");
  const updated1 = await updateRes1.json();
  console.log(`✓ API returned updated quantity: ${updated1.quantity}`);

  const dbCheck1 = await prisma.inventory.findUnique({ where: { id: usbCableRecord.id } });
  console.log(`✓ PostgreSQL database verified: quantity = ${dbCheck1?.quantity}`);
  if (dbCheck1?.quantity !== 20) throw new Error("PostgreSQL does not reflect 20 units");

  // 5. Customer search sync test
  console.log("\n[5] Verifying customer search reflects updated stock (20)...");
  const searchRes1 = await fetch(`${BASE_URL}/api/search?q=USB-C`);
  const searchResults1 = await searchRes1.json();
  const sharmaSearchStock1 = searchResults1[0]?.inventory.find(
    (i: any) => i.retailer.id === demo.retailerId
  )?.quantity;
  console.log(`✓ Customer search sees Sharma Electronics stock = ${sharmaSearchStock1}`);
  if (sharmaSearchStock1 !== 20) throw new Error("Customer search did not reflect 20 units");

  // 6. Update stock back 20 -> 12
  console.log("\n[6] Updating stock back from 20 -> 12...");
  const updateRes2 = await fetch(`${BASE_URL}/api/inventory/${usbCableRecord.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ quantity: 12 }),
  });
  if (!updateRes2.ok) throw new Error("Stock update 20 -> 12 failed");
  const dbCheck2 = await prisma.inventory.findUnique({ where: { id: usbCableRecord.id } });
  console.log(`✓ PostgreSQL database verified: quantity = ${dbCheck2?.quantity}`);
  if (dbCheck2?.quantity !== 12) throw new Error("PostgreSQL does not reflect 12 units");

  const searchRes2 = await fetch(`${BASE_URL}/api/search?q=USB-C`);
  const searchResults2 = await searchRes2.json();
  const sharmaSearchStock2 = searchResults2[0]?.inventory.find(
    (i: any) => i.retailer.id === demo.retailerId
  )?.quantity;
  console.log(`✓ Customer search sees Sharma Electronics stock = ${sharmaSearchStock2}`);
  if (sharmaSearchStock2 !== 12) throw new Error("Customer search did not reflect 12 units");

  // 7. Test setting stock to 0 (OUT OF STOCK)
  console.log("\n[7] Testing OUT OF STOCK state (quantity = 0)...");
  const updateRes0 = await fetch(`${BASE_URL}/api/inventory/${usbCableRecord.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ quantity: 0 }),
  });
  if (!updateRes0.ok) throw new Error("Setting stock to 0 failed");
  const dbCheck0 = await prisma.inventory.findUnique({ where: { id: usbCableRecord.id } });
  console.log(`✓ PostgreSQL quantity = ${dbCheck0?.quantity} (OUT OF STOCK)`);

  // 8. Test setting stock to 5 (LOW STOCK)
  console.log("\n[8] Testing LOW STOCK state (quantity = 5)...");
  const updateRes5 = await fetch(`${BASE_URL}/api/inventory/${usbCableRecord.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ quantity: 5 }),
  });
  if (!updateRes5.ok) throw new Error("Setting stock to 5 failed");
  const dbCheck5 = await prisma.inventory.findUnique({ where: { id: usbCableRecord.id } });
  console.log(`✓ PostgreSQL quantity = ${dbCheck5?.quantity} (LOW STOCK)`);

  // 9. Test negative quantity rejection
  console.log("\n[9] Testing rejection of negative quantity (-5)...");
  const negRes = await fetch(`${BASE_URL}/api/inventory/${usbCableRecord.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ quantity: -5 }),
  });
  const negErr = await negRes.json();
  console.log(`✓ Negative quantity response status: ${negRes.status}`);
  console.log(`✓ Rejection message: ${negErr.error}`);
  if (negRes.status !== 400) throw new Error("Negative quantity must return HTTP 400");

  // 10. Test invalid / non-integer quantity rejection
  console.log("\n[10] Testing rejection of non-integer quantity (4.5)...");
  const floatRes = await fetch(`${BASE_URL}/api/inventory/${usbCableRecord.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ quantity: 4.5 }),
  });
  const floatErr = await floatRes.json();
  console.log(`✓ Float quantity response status: ${floatRes.status}`);
  console.log(`✓ Rejection message: ${floatErr.error}`);
  if (floatRes.status !== 400) throw new Error("Non-integer quantity must return HTTP 400");

  // 11. Test Add Product to Inventory (POST /api/inventory)
  console.log("\n[11] Testing Add/Upsert Product to Inventory (POST /api/inventory)...");
  const postInvRes = await fetch(`${BASE_URL}/api/inventory`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      retailerId: demo.retailerId,
      productId: usbCableRecord.productId,
      quantity: 12,
    }),
  });
  if (!postInvRes.ok) throw new Error("POST /api/inventory failed");
  const postInvData = await postInvRes.json();
  console.log(`✓ Successfully upserted inventory: ${postInvData.product.name}, Quantity: ${postInvData.quantity}`);

  // 12. Verify customer ordering & retailer acceptance still works
  console.log("\n[12] Verifying customer order & retailer acceptance flow...");
  const orderRes = await fetch(`${BASE_URL}/api/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      customerId: demo.customerId,
      retailerId: demo.retailerId,
      items: [{ productId: usbCableRecord.productId, quantity: 1 }],
    }),
  });
  const testOrder = await orderRes.json();
  console.log(`✓ Placed order: ${testOrder.orderNumber}, Status: ${testOrder.status}`);

  const acceptOrderRes = await fetch(`${BASE_URL}/api/orders/${testOrder.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: "ACCEPTED" }),
  });
  if (!acceptOrderRes.ok) throw new Error("Order acceptance failed");
  const acceptedData = await acceptOrderRes.json();
  console.log(`✓ Order accepted: ${acceptedData.status}`);

  const stockAfterAccept = await prisma.inventory.findUnique({ where: { id: usbCableRecord.id } });
  console.log(`✓ Stock decremented on acceptance: 12 -> ${stockAfterAccept?.quantity}`);
  if (stockAfterAccept?.quantity !== 11) throw new Error("Stock should be 11 after accepting 1 unit");

  // 13. Verify POS billing still works
  console.log("\n[13] Verifying POS Billing flow...");
  const billRes = await fetch(`${BASE_URL}/api/bills`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      retailerId: demo.retailerId,
      items: [{ productId: usbCableRecord.productId, quantity: 1 }],
    }),
  });
  if (!billRes.ok) throw new Error("POST /api/bills failed");
  const billData = await billRes.json();
  console.log(`✓ POS Bill saved: ${billData.billNumber}, Total: ₹${billData.total}`);

  const stockAfterBill = await prisma.inventory.findUnique({ where: { id: usbCableRecord.id } });
  console.log(`✓ Stock decremented on billing: 11 -> ${stockAfterBill?.quantity}`);
  if (stockAfterBill?.quantity !== 10) throw new Error("Stock should be 10 after billing 1 unit");

  // 14. Restore demo baseline
  console.log("\n[14] Restoring predictable demo baseline...");
  await prisma.inventory.update({
    where: { id: usbCableRecord.id },
    data: { quantity: 12 },
  });
  const finalCheck = await prisma.inventory.findUnique({ where: { id: usbCableRecord.id } });
  console.log(`✓ Sharma Electronics USB-C Cable stock restored to: ${finalCheck?.quantity}`);

  console.log("\n==================================================");
  console.log("ALL 21 INVENTORY MANAGEMENT VERIFICATIONS PASSED!");
  console.log("==================================================");
}

verifyRetailerInventory()
  .catch((err) => {
    console.error("VERIFICATION FAILED:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
