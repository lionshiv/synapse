import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/http";
import { getSession } from "@/lib/auth";
import { Role } from "@prisma/client";

export async function GET(req: Request) {
  try {
    const session = await getSession();

    if (!session || session.role !== Role.ADMIN) {
      return apiError("Unauthorized: Access restricted to System Administrators.", 403);
    }

    const url = new URL(req.url);
    const roleParam = url.searchParams.get("role")?.toUpperCase();

    if (!roleParam || !Object.values(Role).includes(roleParam as Role)) {
      return apiError("Invalid or missing role parameter.", 400);
    }

    const role = roleParam as Role;

    if (role === Role.CUSTOMER) {
      const customers = await prisma.user.findMany({
        where: { role: Role.CUSTOMER },
        include: {
          orders: {
            select: { id: true, total: true, status: true, createdAt: true },
          },
        },
        orderBy: { createdAt: "desc" },
      });

      return Response.json({
        role,
        users: customers.map((c) => ({
          id: c.id,
          name: c.name,
          email: c.email,
          phone: c.phone,
          role: c.role,
          createdAt: c.createdAt,
          ordersCount: c.orders.length,
          totalSpent: c.orders.reduce((sum, o) => sum + Number(o.total), 0),
        })),
      });
    }

    if (role === Role.RETAILER) {
      const retailers = await prisma.retailer.findMany({
        include: {
          user: { select: { id: true, name: true, email: true, phone: true, createdAt: true } },
          inventory: { select: { id: true } },
          bills: { select: { id: true, total: true } },
          orders: { select: { id: true, total: true } },
        },
        orderBy: { createdAt: "desc" },
      });

      return Response.json({
        role,
        users: retailers.map((r) => ({
          id: r.user?.id || r.id,
          retailerId: r.id,
          name: r.name,
          ownerName: r.user?.name || r.name,
          email: r.user?.email || "retailer@synapse.demo",
          phone: r.phone || r.user?.phone || "N/A",
          role: Role.RETAILER,
          category: r.category,
          customCategory: r.customCategory,
          address: r.address,
          distance: r.distance,
          createdAt: r.createdAt,
          inventoryCount: r.inventory.length,
          billsCount: r.bills.length,
          ordersCount: r.orders.length,
          totalRevenue:
            r.bills.reduce((sum, b) => sum + Number(b.total), 0) +
            r.orders.reduce((sum, o) => sum + Number(o.total), 0),
        })),
      });
    }

    if (role === Role.SUPPLIER) {
      const suppliers = await prisma.supplier.findMany({
        include: {
          user: { select: { id: true, name: true, email: true, phone: true, createdAt: true } },
          products: { include: { product: true } },
        },
        orderBy: { createdAt: "desc" },
      });

      return Response.json({
        role,
        users: suppliers.map((s) => ({
          id: s.user.id,
          supplierId: s.id,
          name: s.companyName,
          contactName: s.user.name,
          email: s.user.email,
          phone: s.user.phone,
          role: Role.SUPPLIER,
          category: s.category,
          customCategory: s.customCategory,
          address: s.address,
          distance: s.distance,
          createdAt: s.createdAt,
          productsCount: s.products.length,
          productsList: s.products.map((p) => p.product.name),
        })),
      });
    }

    if (role === Role.MANUFACTURER) {
      const manufacturers = await prisma.manufacturer.findMany({
        include: {
          user: { select: { id: true, name: true, email: true, phone: true, createdAt: true } },
          products: { include: { product: true } },
        },
        orderBy: { createdAt: "desc" },
      });

      return Response.json({
        role,
        users: manufacturers.map((m) => ({
          id: m.user.id,
          manufacturerId: m.id,
          name: m.companyName,
          contactName: m.user.name,
          email: m.user.email,
          phone: m.user.phone,
          role: Role.MANUFACTURER,
          category: m.category,
          customCategory: m.customCategory,
          address: m.address,
          distance: m.distance,
          createdAt: m.createdAt,
          productsCount: m.products.length,
          productsList: m.products.map((p) => p.product.name),
        })),
      });
    }

    return Response.json({ role, users: [] });
  } catch (error) {
    console.error("Admin users API error:", error);
    return apiError("Failed to fetch users list.", 500);
  }
}
