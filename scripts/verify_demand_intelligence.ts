import { PrismaClient, OrderStatus } from "@prisma/client";

const prisma = new PrismaClient();
const BASE_URL = "http://localhost:3000";

async function verifyDemandIntelligence() {
  console.log("=== SYNAPSE PROTOTYPE DEMAND INTELLIGENCE VERIFICATION ===");

  // 1. Fetch Demand API
  console.log("\n[1] Testing GET /api/demand...");
  const demandRes = await fetch(`${BASE_URL}/api/demand`);
  if (!demandRes.ok) throw new Error("GET /api/demand failed");
  const demandData = await demandRes.json();
  console.log(`✓ Demand API returned ${demandData.length} active products.`);

  // 2. Verify Database Ground Truth for USB-C Cable
  console.log("\n[2] Verifying database ground truth for USB-C Cable sales...");
  const cable = await prisma.product.findFirst({ where: { name: "USB-C Cable" } });
  if (!cable) throw new Error("USB-C Cable not found");

  const orderSales = await prisma.orderItem.aggregate({
    where: {
      productId: cable.id,
      order: {
        status: {
          in: [OrderStatus.ACCEPTED, OrderStatus.READY, OrderStatus.COMPLETED],
        },
      },
    },
    _sum: { quantity: true },
  });

  const billSales = await prisma.billItem.aggregate({
    where: { productId: cable.id },
    _sum: { quantity: true },
  });

  const expectedOrderSales = orderSales._sum.quantity ?? 0;
  const expectedBillSales = billSales._sum.quantity ?? 0;
  const expectedTotalSales = expectedOrderSales + expectedBillSales;

  console.log(`✓ Database Ground Truth for USB-C Cable:`);
  console.log(`   - Verified Order Sales (ACCEPTED/READY/COMPLETED): ${expectedOrderSales}`);
  console.log(`   - POS Bill Sales: ${expectedBillSales}`);
  console.log(`   - Total Sales: ${expectedTotalSales}`);

  const cableDemandFromApi = demandData.find((d: any) => d.product.id === cable.id)?.demand;
  console.log(`✓ Demand API reported:`, cableDemandFromApi);

  if (cableDemandFromApi.totalSales !== expectedTotalSales) {
    throw new Error(
      `Sales mismatch! API reported ${cableDemandFromApi.totalSales}, DB has ${expectedTotalSales}`
    );
  }

  // 3. Verify Deterministic Threshold Classification
  console.log("\n[3] Testing classification threshold logic...");
  let expectedLevel = "NONE";
  if (expectedTotalSales >= 8) expectedLevel = "HIGH";
  else if (expectedTotalSales >= 4) expectedLevel = "MEDIUM";
  else if (expectedTotalSales >= 1) expectedLevel = "LOW";

  console.log(`✓ Expected Level: ${expectedLevel}, API Level: ${cableDemandFromApi.level}`);
  if (cableDemandFromApi.level !== expectedLevel) {
    throw new Error(`Demand classification mismatch! Expected ${expectedLevel}, got ${cableDemandFromApi.level}`);
  }

  // 4. Verify products with 0 sales receive NONE (no fake data)
  console.log("\n[4] Verifying products with 0 sales do not receive fake demand...");
  const zeroSalesProduct = demandData.find((d: any) => d.demand.totalSales === 0);
  if (zeroSalesProduct) {
    console.log(`✓ Product with 0 sales: "${zeroSalesProduct.product.name}" -> Level: ${zeroSalesProduct.demand.level}, Label: "${zeroSalesProduct.demand.label}"`);
    if (zeroSalesProduct.demand.level !== "NONE") {
      throw new Error("Zero sales product received non-NONE demand level!");
    }
  }

  // 5. Verify Customer Search API attaches Demand Signal
  console.log("\n[5] Verifying GET /api/search?q=USB-C attaches Demand Signal...");
  const searchRes = await fetch(`${BASE_URL}/api/search?q=USB-C`);
  const searchData = await searchRes.json();
  const searchCable = searchData[0];
  console.log(`✓ Search API demand payload:`, searchCable.demand);
  if (!searchCable.demand || searchCable.demand.totalSales !== expectedTotalSales) {
    throw new Error("Search API demand signal missing or inaccurate");
  }

  // 6. Verify Retailer Inventory API attaches Demand Signal
  console.log("\n[6] Verifying GET /api/inventory attaches Demand Signal...");
  const demoRes = await fetch(`${BASE_URL}/api/demo`);
  const demo = await demoRes.json();
  const invRes = await fetch(`${BASE_URL}/api/inventory?retailerId=${demo.retailerId}`);
  const invData = await invRes.json();
  const invCable = invData.find((i: any) => i.productId === cable.id);
  console.log(`✓ Inventory API demand payload:`, invCable.demand);
  if (!invCable.demand || invCable.demand.totalSales !== expectedTotalSales) {
    throw new Error("Inventory API demand signal missing or inaccurate");
  }

  // 7. Restore demo baseline stock
  console.log("\n[7] Restoring baseline stock...");
  const sharma = await prisma.retailer.findFirst({ where: { name: { contains: "Sharma" } } });
  const mobile = await prisma.retailer.findFirst({ where: { name: { contains: "Mobile World" } } });
  const latur = await prisma.retailer.findFirst({ where: { name: { contains: "Latur General" } } });

  if (sharma && cable) {
    await prisma.inventory.update({
      where: { retailerId_productId: { retailerId: sharma.id, productId: cable.id } },
      data: { quantity: 12 },
    });
  }
  if (mobile && cable) {
    await prisma.inventory.update({
      where: { retailerId_productId: { retailerId: mobile.id, productId: cable.id } },
      data: { quantity: 4 },
    });
  }
  if (latur && cable) {
    await prisma.inventory.update({
      where: { retailerId_productId: { retailerId: latur.id, productId: cable.id } },
      data: { quantity: 0 },
    });
  }
  console.log("✓ Restored demo stock baseline: Sharma = 12, Mobile World = 4, Latur General Store = 0");

  console.log("\n==================================================");
  console.log("ALL DEMAND INTELLIGENCE VERIFICATIONS PASSED 100%!");
  console.log("==================================================");
}

verifyDemandIntelligence()
  .catch((err) => {
    console.error("VERIFICATION FAILED:", err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
