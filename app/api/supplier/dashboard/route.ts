import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/http";
import { getSession } from "@/lib/auth";
import { calculateDemandSignals } from "@/lib/demand";
import { Role } from "@prisma/client";

export async function GET(req: Request) {
  try {
    const session = await getSession();
    const url = new URL(req.url);
    const requestedSupplierId = url.searchParams.get("supplierId") || session?.supplierId;

    // Role check: Only SUPPLIER (for own account) or ADMIN can access
    if (!session || (session.role !== Role.SUPPLIER && session.role !== Role.ADMIN)) {
      return apiError("Unauthorized: Access restricted to registered Suppliers and Administrators.", 403);
    }

    if (session.role === Role.SUPPLIER && requestedSupplierId && session.supplierId !== requestedSupplierId) {
      return apiError("Unauthorized: You cannot view data for another supplier.", 403);
    }

    const supplierId = requestedSupplierId || session.supplierId;
    if (!supplierId) {
      return apiError("Supplier profile not found.", 404);
    }

    const supplier = await prisma.supplier.findUnique({
      where: { id: supplierId },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } },
        products: {
          include: {
            product: true,
          },
        },
      },
    });

    if (!supplier) {
      return apiError("Supplier not found in database.", 404);
    }

    // Isolate ONLY products supplied by this supplier
    const suppliedProducts = supplier.products.map((sp) => sp.product);
    const productIds = suppliedProducts.map((p) => p.id);

    // If supplier supplies no products yet
    if (productIds.length === 0) {
      return Response.json({
        supplier: {
          id: supplier.id,
          companyName: supplier.companyName,
          category: supplier.category,
          address: supplier.address,
          distance: supplier.distance,
          contactName: supplier.user.name,
          email: supplier.user.email,
          phone: supplier.user.phone,
        },
        kpis: {
          totalSuppliedProducts: 0,
          lowStockRetailers: 0,
          outOfStockRetailers: 0,
          totalMarketSales: 0,
        },
        products: [],
        retailerDemand: [],
        shortages: [],
        opportunities: [],
      });
    }

    // 1. Fetch real retailer inventory for supplied products
    const retailerInventories = await prisma.inventory.findMany({
      where: { productId: { in: productIds } },
      include: {
        retailer: {
          select: { id: true, name: true, address: true, phone: true, category: true },
        },
        product: {
          select: { id: true, name: true, sku: true, price: true },
        },
      },
      orderBy: [{ quantity: "asc" }],
    });

    // 2. Fetch real demand signals for supplied products
    const demandSignalsMap = await calculateDemandSignals(productIds);

    // 3. Build Retailer Demand rows
    const retailerDemand = retailerInventories.map((inv) => {
      const demand = demandSignalsMap.get(inv.productId);
      return {
        id: inv.id,
        retailerId: inv.retailerId,
        retailerName: inv.retailer.name,
        retailerCategory: inv.retailer.category,
        productId: inv.productId,
        productName: inv.product.name,
        sku: inv.product.sku,
        currentStock: inv.quantity,
        retailerPrice: Number(inv.price ?? inv.product.price),
        stockStatus: inv.quantity === 0 ? "OUT_OF_STOCK" : inv.quantity <= 5 ? "LOW_STOCK" : "IN_STOCK",
        totalSales: demand?.totalSales ?? 0,
        demandLevel: demand?.level ?? "NONE",
        demandLabel: demand?.label ?? "No demand signal yet",
        demandColor: demand?.badgeColor ?? "gray",
      };
    });

    // 4. Identify Real Stock Shortages (Stock <= 5 or == 0)
    const shortages = retailerDemand.filter((item) => item.currentStock <= 5);
    const outOfStockCount = retailerDemand.filter((item) => item.currentStock === 0).length;
    const lowStockCount = retailerDemand.filter((item) => item.currentStock > 0 && item.currentStock <= 5).length;

    // 5. Compute Restock Supply Opportunities
    // Retailers with high/medium demand but low or out of stock
    const opportunities = retailerDemand
      .filter((item) => item.currentStock <= 5 && (item.demandLevel === "HIGH" || item.demandLevel === "MEDIUM" || item.totalSales > 0))
      .map((item) => ({
        retailerName: item.retailerName,
        productName: item.productName,
        sku: item.sku,
        currentStock: item.currentStock,
        demandLabel: item.demandLabel,
        priority: item.currentStock === 0 ? "URGENT" : "RECOMMENDED",
        suggestedRestockQty: item.currentStock === 0 ? 25 : 15,
        estimatedOrderValue: (item.currentStock === 0 ? 25 : 15) * item.retailerPrice,
      }));

    // 6. Total market sales across supplied products
    let totalMarketSales = 0;
    for (const d of demandSignalsMap.values()) {
      totalMarketSales += d.totalSales;
    }

    return Response.json({
      supplier: {
        id: supplier.id,
        companyName: supplier.companyName,
        category: supplier.category,
        customCategory: supplier.customCategory,
        address: supplier.address,
        distance: supplier.distance,
        contactName: supplier.user.name,
        email: supplier.user.email,
        phone: supplier.user.phone,
      },
      kpis: {
        totalSuppliedProducts: suppliedProducts.length,
        lowStockRetailers: lowStockCount,
        outOfStockRetailers: outOfStockCount,
        totalMarketSales,
      },
      products: suppliedProducts.map((p) => {
        const d = demandSignalsMap.get(p.id);
        return {
          id: p.id,
          name: p.name,
          category: p.category,
          sku: p.sku,
          price: Number(p.price),
          description: p.description,
          totalSales: d?.totalSales ?? 0,
          demandLevel: d?.level ?? "NONE",
          demandLabel: d?.label ?? "No demand signal yet",
        };
      }),
      retailerDemand,
      shortages,
      opportunities,
    });
  } catch (error) {
    console.error("Supplier dashboard API error:", error);
    return apiError("Failed to fetch supplier dashboard data.", 500);
  }
}
