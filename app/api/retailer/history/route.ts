import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/http";
import { getSession } from "@/lib/auth";
import { Role } from "@prisma/client";

export async function GET(req: Request) {
  try {
    const session = await getSession();
    const url = new URL(req.url);
    const requestedRetailerId = url.searchParams.get("retailerId") || session?.retailerId;
    const filterType = url.searchParams.get("type") || "all"; // "offline" | "online" | "all"

    if (!requestedRetailerId) {
      return apiError("Retailer ID is required.", 400);
    }

    // Role-based authorization: Retailers can only view their own history; Admins can view any
    if (session && session.role === Role.RETAILER && session.retailerId !== requestedRetailerId) {
      return apiError("Unauthorized: You cannot access history for another retailer.", 403);
    }

    const retailer = await prisma.retailer.findUnique({
      where: { id: requestedRetailerId },
      select: { id: true, name: true },
    });

    if (!retailer) {
      return apiError("Retailer not found.", 404);
    }

    let offlineBills: any[] = [];
    let onlineOrders: any[] = [];

    if (filterType === "all" || filterType === "offline") {
      const bills = await prisma.bill.findMany({
        where: { retailerId: requestedRetailerId },
        include: {
          items: {
            include: {
              product: { select: { id: true, name: true, sku: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      });

      offlineBills = bills.map((b) => ({
        id: b.id,
        recordType: "OFFLINE_BILL",
        referenceNumber: b.billNumber,
        customerName: "Walk-in Counter Customer",
        customerPhone: "-",
        total: Number(b.total),
        status: "COMPLETED",
        createdAt: b.createdAt,
        itemsCount: b.items.length,
        items: b.items.map((item) => ({
          id: item.id,
          productName: item.product.name,
          sku: item.product.sku,
          quantity: item.quantity,
          price: Number(item.price),
          subtotal: Number(item.subtotal),
        })),
      }));
    }

    if (filterType === "all" || filterType === "online") {
      const orders = await prisma.order.findMany({
        where: { retailerId: requestedRetailerId },
        include: {
          customer: { select: { id: true, name: true, phone: true, email: true } },
          items: {
            include: {
              product: { select: { id: true, name: true, sku: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      });

      onlineOrders = orders.map((o) => ({
        id: o.id,
        recordType: "ONLINE_ORDER",
        referenceNumber: o.orderNumber,
        customerName: o.customer.name,
        customerPhone: o.customer.phone || "-",
        total: Number(o.total),
        status: o.status,
        createdAt: o.createdAt,
        itemsCount: o.items.length,
        items: o.items.map((item) => ({
          id: item.id,
          productName: item.product.name,
          sku: item.product.sku,
          quantity: item.quantity,
          price: Number(item.price),
          subtotal: Number(item.subtotal),
        })),
      }));
    }

    // Merge and sort chronologically
    let combined = [...offlineBills, ...onlineOrders].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    return Response.json({
      retailer,
      filterType,
      totalRecords: combined.length,
      offlineCount: offlineBills.length,
      onlineCount: onlineOrders.length,
      records: combined,
    });
  } catch (error) {
    console.error("Retailer history error:", error);
    return apiError("Failed to fetch retailer bill history.", 500);
  }
}
