import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/http";
import { getSession } from "@/lib/auth";
import { Role } from "@prisma/client";

export async function GET(req: Request) {
  try {
    const session = await getSession();
    const url = new URL(req.url);

    // If session exists and role is RETAILER, use session.retailerId
    // If ADMIN, allow retailerId query param or default to first retailer
    let retailerId: string | null = null;

    if (session) {
      if (session.role === Role.RETAILER) {
        retailerId = session.retailerId || null;
      } else if (session.role === Role.ADMIN) {
        retailerId = url.searchParams.get("retailerId") || null;
      } else {
        return apiError("Unauthorized: Access restricted to registered Retailers and Administrators.", 403);
      }
    }

    // Fallback if no session yet (e.g. initial demo mode) or param provided
    if (!retailerId) {
      const paramId = url.searchParams.get("retailerId");
      if (paramId) {
        retailerId = paramId;
      } else {
        // Fallback to first seeded retailer
        const defaultRetailer = await prisma.retailer.findFirst({
          where: { name: { contains: "Sharma" } },
        });
        retailerId = defaultRetailer?.id || null;
      }
    }

    if (!retailerId) {
      return apiError("Retailer not found.", 404);
    }

    const retailer = await prisma.retailer.findUnique({
      where: { id: retailerId },
      include: {
        user: { select: { id: true, name: true, email: true, phone: true } },
      },
    });

    if (!retailer) {
      return apiError("Retailer not found in database.", 404);
    }

    // 1. Total inventory items count
    const totalInventoryCount = await prisma.inventory.count({
      where: { retailerId },
    });

    // 2. Low stock items (quantity <= 5)
    const lowStockItems = await prisma.inventory.findMany({
      where: { retailerId, quantity: { lte: 5 } },
      include: { product: true },
      orderBy: { quantity: "asc" },
      take: 5,
    });

    const lowStockCount = await prisma.inventory.count({
      where: { retailerId, quantity: { lte: 5 } },
    });

    // 3. Pending customer pickup orders
    const pendingOrdersCount = await prisma.order.count({
      where: { retailerId, status: "PENDING" },
    });

    // 4. Lifetime sales calculations
    const bills = await prisma.bill.findMany({
      where: { retailerId },
      select: { total: true },
    });
    const offlineTotal = bills.reduce((sum, b) => sum + Number(b.total), 0);

    const orders = await prisma.order.findMany({
      where: { retailerId, status: { not: "CANCELLED" } },
      select: { total: true },
    });
    const onlineTotal = orders.reduce((sum, o) => sum + Number(o.total), 0);

    // 5. Recent 5 orders
    const recentOrders = await prisma.order.findMany({
      where: { retailerId },
      include: {
        customer: { select: { name: true, phone: true } },
        items: { include: { product: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 4,
    });

    // 6. Recent 5 bills
    const recentBills = await prisma.bill.findMany({
      where: { retailerId },
      include: {
        items: { include: { product: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 4,
    });

    return Response.json({
      retailer: {
        id: retailer.id,
        name: retailer.name,
        category: retailer.category,
        customCategory: retailer.customCategory,
        address: retailer.address,
        distance: retailer.distance,
        phone: retailer.phone,
        ownerName: retailer.user?.name || retailer.name,
        email: retailer.user?.email || null,
      },
      kpis: {
        totalInventoryCount,
        lowStockCount,
        pendingOrdersCount,
        offlineTotal,
        onlineTotal,
        combinedTotal: offlineTotal + onlineTotal,
        totalBillsCount: bills.length,
        totalOrdersCount: orders.length,
      },
      lowStockItems: lowStockItems.map((item) => ({
        id: item.id,
        productName: item.product.name,
        sku: item.product.sku,
        quantity: item.quantity,
        price: Number(item.price ?? item.product.price),
      })),
      recentOrders: recentOrders.map((o) => ({
        id: o.id,
        orderNumber: o.orderNumber,
        customerName: o.customer.name,
        customerPhone: o.customer.phone,
        total: Number(o.total),
        status: o.status,
        createdAt: o.createdAt,
        itemCount: o.items.length,
      })),
      recentBills: recentBills.map((b) => ({
        id: b.id,
        billNumber: b.billNumber,
        total: Number(b.total),
        createdAt: b.createdAt,
        itemCount: b.items.length,
      })),
    });
  } catch (error) {
    console.error("Retailer overview API error:", error);
    return apiError("Failed to fetch retailer overview data.", 500);
  }
}
