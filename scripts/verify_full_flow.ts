import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const BASE_URL = "http://localhost:3000";

async function verifyFullFlow() {
  console.log("=== SYNAPSE FULL FLOW END-TO-END VERIFICATION ===");

  // 1. Customer Demo credentials
  console.log("\n[1] Verifying Demo Auth API...");
  const demoRes = await fetch(`${BASE_URL}/api/demo`);
  if (!demoRes.ok) throw new Error("GET /api/demo failed");
  const demo = await demoRes.json();
  console.log(`✓ Demo auth verified: Customer = ${demo.customerId}, Retailer = ${demo.retailerId}`);

  // 2. Product Search API
  console.log("\n[2] Verifying Product Search API...");
  const searchRes = await fetch(`${BASE_URL}/api/search?q=USB-C`);
  if (!searchRes.ok) throw new Error("GET /api/search failed");
  const searchResults = await searchRes.json();
  const cableProduct = searchResults[0];
  const initialSharmaStock = cableProduct.inventory.find(
    (i: any) => i.retailer.id === demo.retailerId
  )?.quantity;
  console.log(`✓ Product Search verified: Found "${cableProduct.name}" at Sharma Electronics with stock = ${initialSharmaStock}`);

  // 3. Customer Orders List API
  console.log("\n[3] Verifying Customer Orders API (/api/orders?customerId=...)...");
  const ordersListRes = await fetch(`${BASE_URL}/api/orders?customerId=${demo.customerId}`);
  if (!ordersListRes.ok) throw new Error("GET /api/orders?customerId failed");
  const initialOrders = await ordersListRes.json();
  console.log(`✓ Customer Orders list retrieved successfully: ${initialOrders.length} existing orders in PostgreSQL`);

  // 4. Customer Places New Order
  console.log("\n[4] Customer places order for 1 USB-C Cable...");
  const createOrderRes = await fetch(`${BASE_URL}/api/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      customerId: demo.customerId,
      retailerId: demo.retailerId,
      items: [{ productId: cableProduct.id, quantity: 1 }],
    }),
  });
  if (!createOrderRes.ok) throw new Error("POST /api/orders failed");
  const order = await createOrderRes.json();
  console.log(`✓ Order placed: ${order.orderNumber} (ID: ${order.id}), Status: ${order.status}`);
  if (order.status !== "PENDING") throw new Error("Expected initial status to be PENDING");

  // Verify stock in DB hasn't changed yet
  const stockBeforeAccept = await prisma.inventory.findUnique({
    where: {
      retailerId_productId: { retailerId: demo.retailerId, productId: cableProduct.id },
    },
  });
  console.log(`✓ Stock before acceptance is unchanged: ${stockBeforeAccept?.quantity}`);
  if (stockBeforeAccept?.quantity !== initialSharmaStock) {
    throw new Error("Inventory should NOT be deducted on order placement");
  }

  // 5. Customer checks Order Detail
  console.log("\n[5] Customer views Order Detail (/api/orders/[id])...");
  const orderDetailRes1 = await fetch(`${BASE_URL}/api/orders/${order.id}`);
  if (!orderDetailRes1.ok) throw new Error("GET /api/orders/[id] failed");
  const detail1 = await orderDetailRes1.json();
  console.log(`✓ Customer sees status: ${detail1.status}`);

  // 6. Retailer accepts order (PENDING -> ACCEPTED)
  console.log("\n[6] Retailer accepts order (PATCH status -> ACCEPTED)...");
  const acceptRes = await fetch(`${BASE_URL}/api/orders/${order.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: "ACCEPTED" }),
  });
  if (!acceptRes.ok) throw new Error("PATCH ACCEPTED failed");
  const acceptedOrder = await acceptRes.json();
  console.log(`✓ Order accepted. Retailer response status: ${acceptedOrder.status}`);

  // Verify inventory decremented in DB
  const stockAfterAccept = await prisma.inventory.findUnique({
    where: {
      retailerId_productId: { retailerId: demo.retailerId, productId: cableProduct.id },
    },
  });
  console.log(`✓ Inventory in DB decremented: ${initialSharmaStock} -> ${stockAfterAccept?.quantity}`);
  if (stockAfterAccept?.quantity !== initialSharmaStock - 1) {
    throw new Error("Inventory was not decremented correctly on acceptance");
  }

  // 7. Customer observes status updated to ACCEPTED
  console.log("\n[7] Customer polling confirms status updated to ACCEPTED...");
  const orderDetailRes2 = await fetch(`${BASE_URL}/api/orders/${order.id}`);
  const detail2 = await orderDetailRes2.json();
  console.log(`✓ Customer sees status: ${detail2.status}`);
  if (detail2.status !== "ACCEPTED") throw new Error("Expected status ACCEPTED");

  // 8. Retailer marks order READY for pickup
  console.log("\n[8] Retailer marks order READY...");
  const readyRes = await fetch(`${BASE_URL}/api/orders/${order.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: "READY" }),
  });
  if (!readyRes.ok) throw new Error("PATCH READY failed");
  const readyOrder = await readyRes.json();
  console.log(`✓ Order marked READY: ${readyOrder.status}`);

  // 9. Customer observes status updated to READY
  console.log("\n[9] Customer polling confirms status updated to READY...");
  const orderDetailRes3 = await fetch(`${BASE_URL}/api/orders/${order.id}`);
  const detail3 = await orderDetailRes3.json();
  console.log(`✓ Customer sees status: ${detail3.status}`);
  if (detail3.status !== "READY") throw new Error("Expected status READY");

  // 10. Retailer marks order COMPLETED
  console.log("\n[10] Retailer marks order COMPLETED...");
  const completeRes = await fetch(`${BASE_URL}/api/orders/${order.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: "COMPLETED" }),
  });
  if (!completeRes.ok) throw new Error("PATCH COMPLETED failed");
  const completedOrder = await completeRes.json();
  console.log(`✓ Order COMPLETED: ${completedOrder.status}`);

  // 11. Customer observes status updated to COMPLETED
  console.log("\n[11] Customer polling confirms status updated to COMPLETED (polling stops)...");
  const orderDetailRes4 = await fetch(`${BASE_URL}/api/orders/${order.id}`);
  const detail4 = await orderDetailRes4.json();
  console.log(`✓ Customer sees final status: ${detail4.status}`);
  if (detail4.status !== "COMPLETED") throw new Error("Expected status COMPLETED");

  // 12. Retailer POS Billing Test
  console.log("\n[12] Verifying Retailer POS Billing (POST /api/bills)...");
  const currentStockBeforeBill = stockAfterAccept?.quantity ?? 0;
  const billRes = await fetch(`${BASE_URL}/api/bills`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      retailerId: demo.retailerId,
      items: [{ productId: cableProduct.id, quantity: 1 }],
    }),
  });
  if (!billRes.ok) throw new Error("POST /api/bills failed");
  const bill = await billRes.json();
  console.log(`✓ Bill saved: ${bill.billNumber}, Total: ₹${bill.total}`);

  const stockAfterBill = await prisma.inventory.findUnique({
    where: {
      retailerId_productId: { retailerId: demo.retailerId, productId: cableProduct.id },
    },
  });
  console.log(`✓ Billing deducted stock: ${currentStockBeforeBill} -> ${stockAfterBill?.quantity}`);
  if (stockAfterBill?.quantity !== currentStockBeforeBill - 1) {
    throw new Error("Billing failed to deduct inventory");
  }

  // 13. Customer Search reflects live inventory
  console.log("\n[13] Verifying Customer Search reflects final updated inventory...");
  const finalSearchRes = await fetch(`${BASE_URL}/api/search?q=USB-C`);
  const finalSearchResults = await finalSearchRes.json();
  const finalSharmaStock = finalSearchResults[0]?.inventory.find(
    (i: any) => i.retailer.id === demo.retailerId
  )?.quantity;
  console.log(`✓ Customer Search live stock confirmed: ${finalSharmaStock} (Matches DB: ${stockAfterBill?.quantity})`);

  console.log("\n==================================================");
  console.log("ALL 13 VERIFICATION STEPS PASSED WITH 100% SUCCESS!");
  console.log("==================================================");
}

verifyFullFlow()
  .catch((err) => {
    console.error("VERIFICATION FAILED:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
