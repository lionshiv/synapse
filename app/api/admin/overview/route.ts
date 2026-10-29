import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/http";
import { getSession } from "@/lib/auth";
import { Role } from "@prisma/client";

export async function GET(req: Request) {
  try {
    const session = await getSession();

    // Strict Admin Authorization
    if (!session || session.role !== Role.ADMIN) {
      return apiError("Unauthorized: Access restricted to System Administrators.", 403);
    }

    const [
      customersCount,
      retailersCount,
      suppliersCount,
      manufacturersCount,
      totalProductsCount,
      totalOrdersCount,
      totalBillsCount,
    ] = await Promise.all([
      prisma.user.count({ where: { role: Role.CUSTOMER } }),
      prisma.retailer.count(),
      prisma.supplier.count(),
      prisma.manufacturer.count(),
      prisma.product.count(),
      prisma.order.count(),
      prisma.bill.count(),
    ]);

    return Response.json({
      counts: {
        customers: customersCount,
        retailers: retailersCount,
        suppliers: suppliersCount,
        manufacturers: manufacturersCount,
        products: totalProductsCount,
        orders: totalOrdersCount,
        bills: totalBillsCount,
      },
    });
  } catch (error) {
    console.error("Admin overview API error:", error);
    return apiError("Failed to fetch admin overview counts.", 500);
  }
}
