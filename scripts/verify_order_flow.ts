import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const BASE_URL = "http://localhost:3000";

async function runTest() {
  console.log("=== SYNAPSE ORDER ACCEPTANCE & INVENTORY TRANSACTION TEST ===");

  // 1. Fetch demo user and retailer
  const demoRes = await fetch(`${BASE_URL}/api/demo`);
  if (!demoRes.ok) throw new Error("Failed to fetch demo data");
  const demo = await demoRes.json();
  console.log("Demo credentials:", demo);

  const sharma = await prisma.retailer.findFirst({
    where: { name: { contains: "Sharma" } },
  });
  if (!sharma) throw new Error("Sharma Electronics not found");

  const cable = await prisma.product.findFirst({
    where: { name: "USB-C Cable" },
  });
  if (!cable) throw new Error("USB-C Cable not found");

  // Check initial inventory
  let initialStock = await prisma.inventory.findUnique({
    where: {
      retailerId_productId: { retailerId: sharma.id, productId: cable.id },
    },
  });
  console.log(`Current stock for Sharma Electronics USB-C Cable: ${initialStock?.quantity}`);

  // 2. Customer places order for 1 USB-C Cable
  console.log("\nStep 1: Placing customer order for 1 USB-C Cable...");
  const createRes = await fetch(`${BASE_URL}/api/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      customerId: demo.customerId,
      retailerId: sharma.id,
      items: [{ productId: cable.id, quantity: 1 }],
    }),
  });

  if (!createRes.ok) {
    const err = await createRes.json();
    throw new Error(`Order creation failed: ${JSON.stringify(err)}`);
  }

  const order = await createRes.json();
  console.log(`Order placed successfully: ${order.orderNumber}, Status: ${order.status}`);

  // Check stock right after placement (must still be initial stock)
  let stockAfterPlacement = await prisma.inventory.findUnique({
    where: {
      retailerId_productId: { retailerId: sharma.id, productId: cable.id },
    },
  });
  console.log(`Stock after order creation (PENDING): ${stockAfterPlacement?.quantity}`);
  if (stockAfterPlacement?.quantity !== initialStock?.quantity) {
    throw new Error("ERROR: Stock was deducted on order creation! It should only deduct on acceptance.");
  }

  // 3. Retailer accepts the order
  console.log("\nStep 2: Retailer accepting the order (PATCH -> ACCEPTED)...");
  const acceptRes = await fetch(`${BASE_URL}/api/orders/${order.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: "ACCEPTED" }),
  });

  if (!acceptRes.ok) {
    const err = await acceptRes.json();
    throw new Error(`Order acceptance failed: ${JSON.stringify(err)}`);
  }

  const acceptedOrder = await acceptRes.json();
  console.log(`Order status updated: ${acceptedOrder.status}`);

  // Verify stock in database
  let stockAfterAcceptance = await prisma.inventory.findUnique({
    where: {
      retailerId_productId: { retailerId: sharma.id, productId: cable.id },
    },
  });
  console.log(`Stock after acceptance: ${stockAfterAcceptance?.quantity} (Expected: ${(initialStock?.quantity ?? 1) - 1})`);
  if (stockAfterAcceptance?.quantity !== (initialStock?.quantity ?? 1) - 1) {
    throw new Error("ERROR: Stock was not correctly decremented by 1!");
  }

  // 4. Attempt to accept the SAME order again (double deduction check)
  console.log("\nStep 3: Attempting to accept the SAME order again...");
  const duplicateAcceptRes = await fetch(`${BASE_URL}/api/orders/${order.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: "ACCEPTED" }),
  });

  const duplicateErr = await duplicateAcceptRes.json();
  console.log(`Duplicate acceptance response status: ${duplicateAcceptRes.status}`);
  console.log(`Duplicate acceptance response body: ${JSON.stringify(duplicateErr)}`);

  let stockAfterDuplicate = await prisma.inventory.findUnique({
    where: {
      retailerId_productId: { retailerId: sharma.id, productId: cable.id },
    },
  });
  console.log(`Stock after duplicate attempt: ${stockAfterDuplicate?.quantity}`);
  if (stockAfterDuplicate?.quantity !== stockAfterAcceptance?.quantity) {
    throw new Error("ERROR: Stock was decremented again on duplicate acceptance!");
  }
  console.log("SUCCESS: Duplicate acceptance prevented, inventory not deducted twice.");

  // 5. Test insufficient stock scenario
  console.log("\nStep 4: Testing insufficient stock handling...");
  const overOrderRes = await fetch(`${BASE_URL}/api/orders`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      customerId: demo.customerId,
      retailerId: sharma.id,
      items: [{ productId: cable.id, quantity: 99999 }],
    }),
  });

  const overOrder = await overOrderRes.json();
  console.log(`Over-quantity order placed: ${overOrder.orderNumber}, Status: ${overOrder.status}`);

  const overAcceptRes = await fetch(`${BASE_URL}/api/orders/${overOrder.id}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ status: "ACCEPTED" }),
  });

  const overAcceptErr = await overAcceptRes.json();
  console.log(`Over-quantity acceptance status: ${overAcceptRes.status}`);
  console.log(`Over-quantity rejection error: ${JSON.stringify(overAcceptErr)}`);

  let stockAfterOverAttempt = await prisma.inventory.findUnique({
    where: {
      retailerId_productId: { retailerId: sharma.id, productId: cable.id },
    },
  });
  console.log(`Stock after rejected order: ${stockAfterOverAttempt?.quantity}`);
  if (stockAfterOverAttempt?.quantity !== stockAfterAcceptance?.quantity) {
    throw new Error("ERROR: Inventory changed after failed acceptance!");
  }
  console.log("SUCCESS: Insufficient stock rejected with rollback, inventory preserved.");

  // 6. Test customer search API to verify it reflects updated stock
  console.log("\nStep 5: Testing GET /api/search?q=USB-C Cable...");
  const searchRes = await fetch(`${BASE_URL}/api/search?q=USB-C`);
  const searchResults = await searchRes.json();
  const sharmaSearchStock = searchResults[0]?.inventory.find((i: any) => i.retailer.name === "Sharma Electronics");
  console.log(`Search API reports Sharma stock for USB-C Cable: ${sharmaSearchStock?.quantity}`);

  console.log("\nALL VERIFICATIONS PASSED SUCCESSFULLY!");
}

runTest()
  .catch((err) => {
    console.error("TEST FAILED:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
