import { prisma } from "../lib/prisma";
import { encodeSession } from "../lib/auth";
import { Role } from "@prisma/client";

async function runPhase5Verification() {
  console.log("==================================================");
  console.log("PHASE 5 VERIFICATION: REAL DEMAND & SHORTAGE RELATIONSHIPS");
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

  const baseUrl = "http://localhost:3000";

  try {
    // 1. Get USB-C Cable and HDMI Cable products
    const usbCable = await prisma.product.findFirst({ where: { name: { contains: "USB-C" } } });
    const hdmiCable = await prisma.product.findFirst({ where: { name: { contains: "HDMI" } } });

    assert(!!usbCable, "USB-C Cable exists in catalog");
    assert(!!hdmiCable, "HDMI Cable exists in catalog");

    // 2. Setup Multi-Supplier Isolation Test
    console.log("\n--- Testing Strict Supplier Product Isolation ---");
    // Ensure Supplier A supplies USB-C Cable
    let supplierAUser = await prisma.user.findFirst({
      where: { email: "supplier_a_test@synapse.demo" },
      include: { supplier: true },
    });

    if (!supplierAUser) {
      supplierAUser = await prisma.user.create({
        data: {
          name: "Supplier A Rep",
          email: "supplier_a_test@synapse.demo",
          phone: "9900000001",
          password: "password123",
          role: Role.SUPPLIER,
          supplier: {
            create: {
              companyName: "Supplier Alpha Supplies",
              category: "Electronics",
              address: "Latur Industrial Area",
              distance: 0.9,
              products: {
                create: [{ productId: usbCable!.id }],
              },
            },
          },
        },
        include: { supplier: true },
      });
    }

    // Ensure Supplier B supplies HDMI Cable
    let supplierBUser = await prisma.user.findFirst({
      where: { email: "supplier_b_test@synapse.demo" },
      include: { supplier: true },
    });

    if (!supplierBUser) {
      supplierBUser = await prisma.user.create({
        data: {
          name: "Supplier B Rep",
          email: "supplier_b_test@synapse.demo",
          phone: "9900000002",
          password: "password123",
          role: Role.SUPPLIER,
          supplier: {
            create: {
              companyName: "Supplier Beta Supplies",
              category: "Electronics",
              address: "Latur Industrial Area",
              distance: 1.1,
              products: {
                create: [{ productId: hdmiCable!.id }],
              },
            },
          },
        },
        include: { supplier: true },
      });
    }

    // Test Supplier A Session
    const tokenA = encodeSession({
      id: supplierAUser.id,
      email: supplierAUser.email,
      phone: supplierAUser.phone,
      name: supplierAUser.name,
      role: Role.SUPPLIER,
      supplierId: supplierAUser.supplier!.id,
    });

    const resA = await fetch(`${baseUrl}/api/supplier/dashboard`, {
      headers: { Cookie: `synapse_session=${tokenA}` },
    });
    assert(resA.status === 200, "Supplier A dashboard loads successfully (HTTP 200)");
    const dataA = await resA.json();
    assert(
      dataA.products.some((p: any) => p.id === usbCable!.id),
      "Supplier A sees USB-C Cable in their catalog"
    );
    assert(
      !dataA.products.some((p: any) => p.id === hdmiCable!.id),
      "Supplier A DOES NOT see HDMI Cable (no catalog data leak)"
    );
    assert(
      dataA.retailerDemand.every((d: any) => d.productId === usbCable!.id),
      "Supplier A retailer demand only includes USB-C Cable inventory"
    );

    // Test Supplier B Session
    const tokenB = encodeSession({
      id: supplierBUser.id,
      email: supplierBUser.email,
      phone: supplierBUser.phone,
      name: supplierBUser.name,
      role: Role.SUPPLIER,
      supplierId: supplierBUser.supplier!.id,
    });

    const resB = await fetch(`${baseUrl}/api/supplier/dashboard`, {
      headers: { Cookie: `synapse_session=${tokenB}` },
    });
    assert(resB.status === 200, "Supplier B dashboard loads successfully (HTTP 200)");
    const dataB = await resB.json();
    assert(
      dataB.products.some((p: any) => p.id === hdmiCable!.id),
      "Supplier B sees HDMI Cable in their catalog"
    );
    assert(
      !dataB.products.some((p: any) => p.id === usbCable!.id),
      "Supplier B DOES NOT see USB-C Cable (no catalog data leak)"
    );

    // 3. Setup Multi-Manufacturer Isolation Test
    console.log("\n--- Testing Strict Manufacturer Product Isolation ---");
    let mfgAUser = await prisma.user.findFirst({
      where: { email: "mfg_a_test@synapse.demo" },
      include: { manufacturer: true },
    });

    if (!mfgAUser) {
      mfgAUser = await prisma.user.create({
        data: {
          name: "Mfg A Manager",
          email: "mfg_a_test@synapse.demo",
          phone: "9900000003",
          password: "password123",
          role: Role.MANUFACTURER,
          manufacturer: {
            create: {
              companyName: "Alpha Fabrication Plant",
              category: "Electronics",
              address: "Latur MIDC Zone 1",
              distance: 0.8,
              products: {
                create: [{ productId: usbCable!.id }],
              },
            },
          },
        },
        include: { manufacturer: true },
      });
    }

    let mfgBUser = await prisma.user.findFirst({
      where: { email: "mfg_b_test@synapse.demo" },
      include: { manufacturer: true },
    });

    if (!mfgBUser) {
      mfgBUser = await prisma.user.create({
        data: {
          name: "Mfg B Manager",
          email: "mfg_b_test@synapse.demo",
          phone: "9900000004",
          password: "password123",
          role: Role.MANUFACTURER,
          manufacturer: {
            create: {
              companyName: "Beta Cable Works",
              category: "Electronics",
              address: "Latur MIDC Zone 2",
              distance: 1.2,
              products: {
                create: [{ productId: hdmiCable!.id }],
              },
            },
          },
        },
        include: { manufacturer: true },
      });
    }

    const tokenMfgA = encodeSession({
      id: mfgAUser.id,
      email: mfgAUser.email,
      phone: mfgAUser.phone,
      name: mfgAUser.name,
      role: Role.MANUFACTURER,
      manufacturerId: mfgAUser.manufacturer!.id,
    });

    const resMfgA = await fetch(`${baseUrl}/api/manufacturer/dashboard`, {
      headers: { Cookie: `synapse_session=${tokenMfgA}` },
    });
    assert(resMfgA.status === 200, "Manufacturer A dashboard loads successfully (HTTP 200)");
    const dataMfgA = await resMfgA.json();
    assert(
      dataMfgA.products.some((p: any) => p.id === usbCable!.id),
      "Manufacturer A sees USB-C Cable in their production catalog"
    );
    assert(
      !dataMfgA.products.some((p: any) => p.id === hdmiCable!.id),
      "Manufacturer A DOES NOT see HDMI Cable (no cross-factory leak)"
    );
    assert(
      dataMfgA.demand.every((d: any) => d.productId === usbCable!.id),
      "Manufacturer A demand breakdown strictly isolates USB-C Cable"
    );

    // 4. Testing Real-Time Linkage: POS Bill -> Stock Decrement -> Dashboard Demand Sync
    console.log("\n--- Testing Real-Time Sales Linkage to Supplier & Manufacturer ---");
    const sharma = await prisma.retailer.findFirst({ where: { name: { contains: "Sharma" } } });
    assert(!!sharma, "Sharma Electronics found for live sale test");

    const initialInv = await prisma.inventory.findUnique({
      where: { retailerId_productId: { retailerId: sharma!.id, productId: usbCable!.id } },
    });
    const initialQty = initialInv?.quantity ?? 12;

    // Create a verified test POS bill
    const testBill = await prisma.$transaction(async (tx) => {
      const b = await tx.bill.create({
        data: {
          billNumber: `BILL-TEST-${Date.now()}`,
          retailerId: sharma!.id,
          total: Number(usbCable!.price),
          items: {
            create: [
              {
                productId: usbCable!.id,
                quantity: 1,
                price: usbCable!.price,
                subtotal: usbCable!.price,
              },
            ],
          },
        },
      });

      await tx.inventory.update({
        where: { retailerId_productId: { retailerId: sharma!.id, productId: usbCable!.id } },
        data: { quantity: { decrement: 1 } },
      });

      return b;
    });

    assert(!!testBill, `Created test POS bill ${testBill.billNumber} for 1x USB-C Cable`);

    // Verify updated stock in Supplier Dashboard
    const resAAfter = await fetch(`${baseUrl}/api/supplier/dashboard`, {
      headers: { Cookie: `synapse_session=${tokenA}` },
    });
    const dataAAfter = await resAAfter.json();
    const sharmaDemandItem = dataAAfter.retailerDemand.find(
      (d: any) => d.retailerId === sharma!.id && d.productId === usbCable!.id
    );

    assert(
      sharmaDemandItem && sharmaDemandItem.currentStock === initialQty - 1,
      `Supplier dashboard immediately reflects decremented stock (${initialQty - 1})`
    );

    // Verify updated metrics in Manufacturer Dashboard
    const resMfgAfter = await fetch(`${baseUrl}/api/manufacturer/dashboard`, {
      headers: { Cookie: `synapse_session=${tokenMfgA}` },
    });
    const dataMfgAfter = await resMfgAfter.json();
    const mfgUsbProduct = dataMfgAfter.products.find((p: any) => p.id === usbCable!.id);

    assert(
      mfgUsbProduct && mfgUsbProduct.totalSales > 0,
      `Manufacturer dashboard reflects sales velocity (${mfgUsbProduct?.totalSales} units)`
    );

    // 5. Cleanup Test Records & Restore Baseline
    console.log("\n--- Cleaning up Phase 5 test records ---");
    await prisma.billItem.deleteMany({ where: { billId: testBill.id } });
    await prisma.bill.delete({ where: { id: testBill.id } });

    await prisma.supplierProduct.deleteMany({ where: { supplier: { userId: { in: [supplierAUser.id, supplierBUser.id] } } } });
    await prisma.supplier.deleteMany({ where: { userId: { in: [supplierAUser.id, supplierBUser.id] } } });
    await prisma.user.deleteMany({ where: { id: { in: [supplierAUser.id, supplierBUser.id] } } });

    await prisma.manufacturerProduct.deleteMany({ where: { manufacturer: { userId: { in: [mfgAUser.id, mfgBUser.id] } } } });
    await prisma.manufacturer.deleteMany({ where: { userId: { in: [mfgAUser.id, mfgBUser.id] } } });
    await prisma.user.deleteMany({ where: { id: { in: [mfgAUser.id, mfgBUser.id] } } });

    // Restore Sharma inventory
    await prisma.inventory.update({
      where: { retailerId_productId: { retailerId: sharma!.id, productId: usbCable!.id } },
      data: { quantity: initialQty },
    });

    assert(true, "Phase 5 test entities cleaned up and Sharma inventory restored to baseline");

    console.log("\n==================================================");
    console.log(`PHASE 5 VERIFICATION SUMMARY: ${passed} PASSED, ${failed} FAILED`);
    console.log("==================================================");

    if (failed > 0) {
      process.exit(1);
    }
  } catch (err) {
    console.error("Phase 5 verification execution error:", err);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
}

runPhase5Verification();
