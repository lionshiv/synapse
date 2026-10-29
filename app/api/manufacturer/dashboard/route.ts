import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/http";
import { getSession } from "@/lib/auth";
import { calculateDemandSignals } from "@/lib/demand";
import { Role } from "@prisma/client";

export async function GET(req: Request) {
  try {
    const session = await getSession();
    const url = new URL(req.url);
    const requestedManufacturerId = url.searchParams.get("manufacturerId") || session?.manufacturerId;

    // Role check: Only MANUFACTURER (for own account) or ADMIN can access
    if (!session || (session.role !== Role.MANUFACTURER && session.role !== Role.ADMIN)) {
      return apiError("Unauthorized: Access restricted to registered Manufacturers and Administrators.", 403);
    }

    if (session.role === Role.MANUFACTURER && requestedManufacturerId && session.manufacturerId !== requestedManufacturerId) {
      return apiError("Unauthorized: You cannot view data for another manufacturer.", 403);
    }

    const manufacturerId = requestedManufacturerId || session.manufacturerId;
    if (!manufacturerId) {
      return apiError("Manufacturer profile not found.", 404);
    }

    const manufacturer = await prisma.manufacturer.findUnique({
      where: { id: manufacturerId },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } },
        products: {
          include: {
            product: true,
          },
        },
      },
    });

    if (!manufacturer) {
      return apiError("Manufacturer not found in database.", 404);
    }

    // Isolate ONLY products manufactured by this manufacturer
    const manufacturedProducts = manufacturer.products.map((mp) => mp.product);
    const productIds = manufacturedProducts.map((p) => p.id);

    // If manufacturer has no registered products
    if (productIds.length === 0) {
      return Response.json({
        manufacturer: {
          id: manufacturer.id,
          companyName: manufacturer.companyName,
          category: manufacturer.category,
          customCategory: manufacturer.customCategory,
          address: manufacturer.address,
          distance: manufacturer.distance,
          contactName: manufacturer.user.name,
          email: manufacturer.user.email,
          phone: manufacturer.user.phone,
        },
        kpis: {
          totalManufacturedProducts: 0,
          totalMarketStock: 0,
          totalRecentOrders: 0,
          highDemandProductsCount: 0,
          shortageCount: 0,
        },
        products: [],
        demand: [],
        shortages: [],
        productionSignals: [],
      });
    }

    // 1. Fetch real retailer inventory for these manufactured products
    const retailerInventories = await prisma.inventory.findMany({
      where: { productId: { in: productIds } },
      include: {
        retailer: {
          select: { id: true, name: true, address: true, phone: true, category: true },
        },
        product: {
          select: { id: true, name: true, sku: true, price: true, category: true },
        },
      },
      orderBy: [{ quantity: "asc" }],
    });

    // 2. Fetch order items for these products to determine recent order count & volume
    const orderItems = await prisma.orderItem.findMany({
      where: { productId: { in: productIds } },
      include: {
        order: { select: { id: true, status: true, createdAt: true } },
      },
    });

    // 3. Fetch bill items (offline store sales)
    const billItems = await prisma.billItem.findMany({
      where: { productId: { in: productIds } },
    });

    // 4. Calculate real demand signals using Synapse deterministic demand engine
    const demandSignalsMap = await calculateDemandSignals(productIds);

    // 5. Aggregate per-product statistics
    const productStats = manufacturedProducts.map((product) => {
      const invs = retailerInventories.filter((i) => i.productId === product.id);
      const orders = orderItems.filter((oi) => oi.productId === product.id);
      const bills = billItems.filter((bi) => bi.productId === product.id);
      const demand = demandSignalsMap.get(product.id);

      const totalMarketStock = invs.reduce((sum, i) => sum + i.quantity, 0);
      const totalOrdersCount = orders.length;
      const totalUnitsOrdered = orders.reduce((sum, oi) => sum + oi.quantity, 0);
      const totalUnitsBilled = bills.reduce((sum, bi) => sum + bi.quantity, 0);
      const totalSales = totalUnitsOrdered + totalUnitsBilled;

      const outOfStockRetailers = invs.filter((i) => i.quantity === 0).length;
      const lowStockRetailers = invs.filter((i) => i.quantity > 0 && i.quantity <= 5).length;
      const hasShortage = outOfStockRetailers > 0 || (lowStockRetailers > 0 && totalSales > 0);

      // Stock status label
      let stockStatus = "ADEQUATE";
      if (totalMarketStock === 0) stockStatus = "OUT_OF_STOCK";
      else if (totalMarketStock <= 10) stockStatus = "LOW";

      // Production Signal determination
      let signal: "URGENT_SCALE_UP" | "INCREASE_BATCH" | "MAINTAIN_LEVEL" | "OBSERVE" = "OBSERVE";
      let signalLabel = "Stable production queue";
      let recommendedBatch = 50;

      if (hasShortage && (demand?.level === "HIGH" || totalSales >= 5)) {
        signal = "URGENT_SCALE_UP";
        signalLabel = "High Demand & Critical Retail Deficit: Immediate production scale-up required";
        recommendedBatch = 200;
      } else if (hasShortage || demand?.level === "MEDIUM") {
        signal = "INCREASE_BATCH";
        signalLabel = "Moderate Demand: Increase next assembly run to replenish channel inventory";
        recommendedBatch = 100;
      } else if (totalMarketStock > 100 && totalSales === 0) {
        signal = "MAINTAIN_LEVEL";
        signalLabel = "Sufficient channel inventory: Maintain steady output";
        recommendedBatch = 25;
      }

      return {
        id: product.id,
        name: product.name,
        category: product.category,
        sku: product.sku,
        price: Number(product.price),
        description: product.description,
        totalMarketStock,
        stockStatus,
        retailerCount: invs.length,
        outOfStockRetailers,
        lowStockRetailers,
        recentOrders: totalOrdersCount,
        unitsOrdered: totalUnitsOrdered,
        unitsBilled: totalUnitsBilled,
        totalSales,
        demandLevel: demand?.level ?? "NONE",
        demandLabel: demand?.label ?? "No demand signal yet",
        demandColor: demand?.badgeColor ?? "gray",
        shortage: hasShortage ? "YES" : "NO",
        signal,
        signalLabel,
        recommendedBatch,
      };
    });

    // 6. Detailed demand by retailer breakdown
    const demandBreakdown = retailerInventories.map((inv) => {
      const demand = demandSignalsMap.get(inv.productId);
      return {
        id: inv.id,
        retailerId: inv.retailerId,
        retailerName: inv.retailer.name,
        retailerCategory: inv.retailer.category,
        retailerPhone: inv.retailer.phone,
        productId: inv.productId,
        productName: inv.product.name,
        sku: inv.product.sku,
        currentStock: inv.quantity,
        stockStatus: inv.quantity === 0 ? "OUT_OF_STOCK" : inv.quantity <= 5 ? "LOW_STOCK" : "IN_STOCK",
        totalSales: demand?.totalSales ?? 0,
        demandLevel: demand?.level ?? "NONE",
        demandLabel: demand?.label ?? "No demand signal yet",
      };
    });

    // 7. Shortage items list
    const shortagesList = productStats.filter((p) => p.shortage === "YES");

    // 8. Production signals list
    const productionSignals = productStats
      .filter((p) => p.signal === "URGENT_SCALE_UP" || p.signal === "INCREASE_BATCH" || p.signal === "MAINTAIN_LEVEL")
      .map((p) => ({
        productId: p.id,
        productName: p.name,
        sku: p.sku,
        signal: p.signal,
        signalLabel: p.signalLabel,
        marketStock: p.totalMarketStock,
        totalSales: p.totalSales,
        demandLevel: p.demandLevel,
        recommendedBatch: p.recommendedBatch,
        estimatedProductionCost: p.recommendedBatch * (p.price * 0.4), // deterministic cost estimate
      }));

    // 9. Overall KPIs
    const totalMarketStock = productStats.reduce((sum, p) => sum + p.totalMarketStock, 0);
    const totalRecentOrders = productStats.reduce((sum, p) => sum + p.recentOrders, 0);
    const highDemandCount = productStats.filter((p) => p.demandLevel === "HIGH").length;
    const shortageCount = shortagesList.length;

    return Response.json({
      manufacturer: {
        id: manufacturer.id,
        companyName: manufacturer.companyName,
        category: manufacturer.category,
        customCategory: manufacturer.customCategory,
        address: manufacturer.address,
        distance: manufacturer.distance,
        contactName: manufacturer.user.name,
        email: manufacturer.user.email,
        phone: manufacturer.user.phone,
      },
      kpis: {
        totalManufacturedProducts: manufacturedProducts.length,
        totalMarketStock,
        totalRecentOrders,
        highDemandProductsCount: highDemandCount,
        shortageCount,
      },
      products: productStats,
      demand: demandBreakdown,
      shortages: shortagesList,
      productionSignals,
    });
  } catch (error) {
    console.error("Manufacturer dashboard API error:", error);
    return apiError("Failed to fetch manufacturer dashboard data.", 500);
  }
}
