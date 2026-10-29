import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/http";
import { getSession } from "@/lib/auth";
import { calculateDemandSignals } from "@/lib/demand";
import { Role } from "@prisma/client";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const session = await getSession();

    if (!session || session.role !== Role.ADMIN) {
      return apiError("Unauthorized: Access restricted to System Administrators.", 403);
    }

    const { id } = await params;

    // Check if the id matches a User or a specific role model (Retailer/Supplier/Manufacturer)
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { id },
          { retailer: { id } },
          { supplier: { id } },
          { manufacturer: { id } },
        ],
      },
      include: {
        retailer: true,
        supplier: true,
        manufacturer: true,
      },
    });

    if (!user) {
      return apiError("User record not found.", 404);
    }

    // --- 1. CUSTOMER DRILL-DOWN ---
    if (user.role === Role.CUSTOMER) {
      const orders = await prisma.order.findMany({
        where: { customerId: user.id },
        include: {
          retailer: { select: { id: true, name: true, address: true, phone: true } },
          items: { include: { product: true } },
        },
        orderBy: { createdAt: "desc" },
      });

      return Response.json({
        account: {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
          createdAt: user.createdAt,
          demoCredentials: {
            loginIdentifier: user.email || user.phone || "N/A",
            demoPasswordHint: "customer123 (or custom password set during signup)",
          },
        },
        roleData: {
          type: "CUSTOMER",
          ordersCount: orders.length,
          totalSpent: orders.reduce((sum, o) => sum + Number(o.total), 0),
          orders: orders.map((o) => ({
            id: o.id,
            orderNumber: o.orderNumber,
            retailerName: o.retailer.name,
            retailerAddress: o.retailer.address,
            status: o.status,
            total: Number(o.total),
            createdAt: o.createdAt,
            items: o.items.map((i) => ({
              productName: i.product.name,
              sku: i.product.sku,
              quantity: i.quantity,
              price: Number(i.price),
              subtotal: Number(i.subtotal),
            })),
          })),
        },
      });
    }

    // --- 2. RETAILER DRILL-DOWN ---
    if (user.role === Role.RETAILER || user.retailer) {
      const retailer = user.retailer || (await prisma.retailer.findFirst({ where: { userId: user.id } }));
      if (!retailer) {
        return apiError("Retailer shop profile not found.", 404);
      }

      // Live inventory
      const inventory = await prisma.inventory.findMany({
        where: { retailerId: retailer.id },
        include: { product: true },
        orderBy: { quantity: "asc" },
      });

      const productIds = inventory.map((i) => i.productId);
      const demandSignalsMap = await calculateDemandSignals(productIds);

      // Offline bills
      const bills = await prisma.bill.findMany({
        where: { retailerId: retailer.id },
        include: { items: { include: { product: true } } },
        orderBy: { createdAt: "desc" },
      });

      // Online orders
      const orders = await prisma.order.findMany({
        where: { retailerId: retailer.id },
        include: {
          customer: { select: { name: true, phone: true } },
          items: { include: { product: true } },
        },
        orderBy: { createdAt: "desc" },
      });

      return Response.json({
        account: {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
          createdAt: user.createdAt,
          demoCredentials: {
            loginIdentifier: user.email || user.phone || retailer.phone,
            demoPasswordHint: "retailer123 (or custom password set during registration)",
          },
        },
        shop: {
          id: retailer.id,
          name: retailer.name,
          category: retailer.category,
          customCategory: retailer.customCategory,
          address: retailer.address,
          latitude: retailer.latitude,
          longitude: retailer.longitude,
          distance: retailer.distance,
          phone: retailer.phone,
        },
        inventory: inventory.map((inv) => {
          const demand = demandSignalsMap.get(inv.productId);
          return {
            id: inv.id,
            productId: inv.productId,
            productName: inv.product.name,
            sku: inv.product.sku,
            category: inv.product.category,
            quantity: inv.quantity,
            price: Number(inv.price ?? inv.product.price),
            stockStatus: inv.quantity === 0 ? "OUT_OF_STOCK" : inv.quantity <= 5 ? "LOW_STOCK" : "IN_STOCK",
            demandLevel: demand?.level ?? "NONE",
            demandLabel: demand?.label ?? "No demand signal yet",
            demandColor: demand?.badgeColor ?? "gray",
            totalSales: demand?.totalSales ?? 0,
          };
        }),
        bills: bills.map((b) => ({
          id: b.id,
          billNumber: b.billNumber,
          total: Number(b.total),
          createdAt: b.createdAt,
          items: b.items.map((i) => ({
            productName: i.product.name,
            quantity: i.quantity,
            price: Number(i.price),
            subtotal: Number(i.subtotal),
          })),
        })),
        orders: orders.map((o) => ({
          id: o.id,
          orderNumber: o.orderNumber,
          customerName: o.customer.name,
          customerPhone: o.customer.phone,
          status: o.status,
          total: Number(o.total),
          createdAt: o.createdAt,
          items: o.items.map((i) => ({
            productName: i.product.name,
            quantity: i.quantity,
            price: Number(i.price),
            subtotal: Number(i.subtotal),
          })),
        })),
      });
    }

    // --- 3. SUPPLIER DRILL-DOWN ---
    if (user.role === Role.SUPPLIER || user.supplier) {
      const supplier = user.supplier || (await prisma.supplier.findFirst({ where: { userId: user.id } }));
      if (!supplier) {
        return apiError("Supplier profile not found.", 404);
      }

      const supplierProducts = await prisma.supplierProduct.findMany({
        where: { supplierId: supplier.id },
        include: { product: true },
      });

      const productIds = supplierProducts.map((sp) => sp.productId);

      // Only fetch inventory for products supplied by this supplier
      const retailerInventories = await prisma.inventory.findMany({
        where: { productId: { in: productIds } },
        include: {
          retailer: { select: { id: true, name: true, address: true, phone: true } },
          product: { select: { id: true, name: true, sku: true } },
        },
      });

      const demandSignalsMap = await calculateDemandSignals(productIds);

      const retailerDemand = retailerInventories.map((inv) => {
        const d = demandSignalsMap.get(inv.productId);
        return {
          id: inv.id,
          retailerName: inv.retailer.name,
          productName: inv.product.name,
          sku: inv.product.sku,
          quantity: inv.quantity,
          stockStatus: inv.quantity === 0 ? "OUT_OF_STOCK" : inv.quantity <= 5 ? "LOW_STOCK" : "IN_STOCK",
          demandLevel: d?.level ?? "NONE",
          demandLabel: d?.label ?? "No demand signal yet",
        };
      });

      const shortages = retailerDemand.filter((item) => item.quantity <= 5);

      return Response.json({
        account: {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
          createdAt: user.createdAt,
          demoCredentials: {
            loginIdentifier: user.email || user.phone,
            demoPasswordHint: "supplier123 (or custom password set during registration)",
          },
        },
        business: {
          id: supplier.id,
          companyName: supplier.companyName,
          category: supplier.category,
          customCategory: supplier.customCategory,
          address: supplier.address,
          distance: supplier.distance,
        },
        productsSupplied: supplierProducts.map((sp) => {
          const d = demandSignalsMap.get(sp.productId);
          return {
            id: sp.product.id,
            name: sp.product.name,
            sku: sp.product.sku,
            category: sp.product.category,
            price: Number(sp.product.price),
            demandLevel: d?.level ?? "NONE",
            totalSales: d?.totalSales ?? 0,
          };
        }),
        retailerDemand,
        shortages,
      });
    }

    // --- 4. MANUFACTURER DRILL-DOWN ---
    if (user.role === Role.MANUFACTURER || user.manufacturer) {
      const manufacturer = user.manufacturer || (await prisma.manufacturer.findFirst({ where: { userId: user.id } }));
      if (!manufacturer) {
        return apiError("Manufacturer profile not found.", 404);
      }

      const mfgProducts = await prisma.manufacturerProduct.findMany({
        where: { manufacturerId: manufacturer.id },
        include: { product: true },
      });

      const productIds = mfgProducts.map((mp) => mp.productId);

      // Only fetch inventory for products manufactured by this factory
      const retailerInventories = await prisma.inventory.findMany({
        where: { productId: { in: productIds } },
        include: {
          retailer: { select: { id: true, name: true, address: true, phone: true } },
          product: { select: { id: true, name: true, sku: true } },
        },
      });

      const demandSignalsMap = await calculateDemandSignals(productIds);

      const channelStock = mfgProducts.map((mp) => {
        const invs = retailerInventories.filter((i) => i.productId === mp.productId);
        const d = demandSignalsMap.get(mp.productId);
        const totalStock = invs.reduce((sum, i) => sum + i.quantity, 0);
        const outOfStockStores = invs.filter((i) => i.quantity === 0).length;
        const lowStockStores = invs.filter((i) => i.quantity > 0 && i.quantity <= 5).length;
        const hasShortage = outOfStockStores > 0 || (lowStockStores > 0 && (d?.totalSales ?? 0) > 0);

        return {
          id: mp.product.id,
          name: mp.product.name,
          sku: mp.product.sku,
          category: mp.product.category,
          price: Number(mp.product.price),
          totalChannelStock: totalStock,
          retailerCount: invs.length,
          outOfStockStores,
          lowStockStores,
          totalSales: d?.totalSales ?? 0,
          demandLevel: d?.level ?? "NONE",
          demandLabel: d?.label ?? "No demand signal yet",
          shortage: hasShortage ? "YES" : "NO",
        };
      });

      return Response.json({
        account: {
          id: user.id,
          name: user.name,
          email: user.email,
          phone: user.phone,
          role: user.role,
          createdAt: user.createdAt,
          demoCredentials: {
            loginIdentifier: user.email || user.phone,
            demoPasswordHint: "manufacturer123 (or custom password set during registration)",
          },
        },
        business: {
          id: manufacturer.id,
          companyName: manufacturer.companyName,
          category: manufacturer.category,
          customCategory: manufacturer.customCategory,
          address: manufacturer.address,
          distance: manufacturer.distance,
        },
        productsManufactured: channelStock,
        channelInventory: retailerInventories.map((inv) => ({
          retailerName: inv.retailer.name,
          productName: inv.product.name,
          sku: inv.product.sku,
          stock: inv.quantity,
          status: inv.quantity === 0 ? "OUT_OF_STOCK" : inv.quantity <= 5 ? "LOW_STOCK" : "IN_STOCK",
        })),
      });
    }

    return apiError("Unrecognized user role.", 400);
  } catch (error) {
    console.error("Admin user detail API error:", error);
    return apiError("Failed to fetch user detail.", 500);
  }
}
