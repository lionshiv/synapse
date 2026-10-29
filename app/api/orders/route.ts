import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/http";
import { toPlain } from "@/lib/serializers";
import { getSession } from "@/lib/auth";
import { Role } from "@prisma/client";
import { z } from "zod";

const orderInput = z.object({
  customerId: z.string().min(1),
  retailerId: z.string().min(1),
  items: z
    .array(
      z.object({
        productId: z.string(),
        quantity: z.number().int().positive(),
      })
    )
    .min(1),
});

/**
 * Educational Note:
 * GET /api/orders
 * Returns orders scoped by the authenticated role:
 * - Retailers see ONLY their own store's orders (where retailerId = session.retailerId).
 * - Customers see ONLY their own orders (where customerId = session.id).
 * - Admins can view all orders or filter by customerId / retailerId.
 */
export async function GET(request: Request) {
  const session = await getSession();
  const { searchParams } = new URL(request.url);
  const customerIdParam = searchParams.get("customerId");
  const retailerIdParam = searchParams.get("retailerId");

  const where: { customerId?: string; retailerId?: string } = {};

  if (session) {
    if (session.role === Role.RETAILER) {
      if (!session.retailerId) {
        return apiError("Retailer profile not found.", 403);
      }
      if (retailerIdParam && retailerIdParam !== session.retailerId) {
        return apiError("Unauthorized: You cannot view another retailer's orders.", 403);
      }
      where.retailerId = session.retailerId;
    } else if (session.role === Role.CUSTOMER) {
      if (customerIdParam && customerIdParam !== session.id) {
        return apiError("Unauthorized: You cannot view another customer's orders.", 403);
      }
      where.customerId = session.id;
    } else if (session.role === Role.ADMIN) {
      if (customerIdParam) where.customerId = customerIdParam;
      if (retailerIdParam) where.retailerId = retailerIdParam;
    } else {
      return apiError("Unauthorized: Access restricted.", 403);
    }
  } else {
    // Unauthenticated (CLI verification scripts passing ?customerId=... or ?retailerId=...)
    if (customerIdParam) where.customerId = customerIdParam;
    if (retailerIdParam) where.retailerId = retailerIdParam;
  }

  const orders = await prisma.order.findMany({
    where,
    include: {
      customer: true,
      retailer: true,
      items: {
        include: { product: true },
      },
    },
    orderBy: { createdAt: "desc" },
  });

  return Response.json(toPlain(orders));
}

/**
 * Educational Note:
 * POST /api/orders
 * Creates an order initially in PENDING status.
 * Server validates products and recalculates totals using retailer-specific inventory prices.
 * Inventory is NOT yet deducted at this stage; it is deducted when the retailer accepts.
 */
export async function POST(request: Request) {
  const session = await getSession();
  const parsed = orderInput.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return apiError("Please provide a customer, store, and valid items.");
  }

  if (session && session.role === Role.CUSTOMER) {
    if (parsed.data.customerId !== session.id) {
      return apiError("Unauthorized: You cannot create orders for another customer.", 403);
    }
  }

  try {
    const order = await prisma.$transaction(async (tx) => {
      const { customerId, retailerId, items } = parsed.data;

      const products = await tx.product.findMany({
        where: {
          id: { in: items.map((item) => item.productId) },
          isActive: true,
        },
      });

      if (products.length !== items.length) {
        throw new Error("One or more products are unavailable.");
      }

      const byId = new Map(products.map((product) => [product.id, product]));

      // Lookup retailer-specific inventory prices
      const inventoryRecords = await tx.inventory.findMany({
        where: {
          retailerId,
          productId: { in: items.map((i) => i.productId) },
        },
      });
      const inventoryMap = new Map(inventoryRecords.map((inv) => [inv.productId, inv]));

      const getEffectivePrice = (productId: string) => {
        const inv = inventoryMap.get(productId);
        if (inv && inv.price !== null) return Number(inv.price);
        return Number(byId.get(productId)!.price);
      };

      const total = items.reduce(
        (sum, item) => sum + getEffectivePrice(item.productId) * item.quantity,
        0
      );

      return tx.order.create({
        data: {
          orderNumber: `SYN-${Date.now().toString().slice(-6)}`,
          customerId,
          retailerId,
          total,
          items: {
            create: items.map((item) => {
              const unitPrice = getEffectivePrice(item.productId);
              return {
                productId: item.productId,
                quantity: item.quantity,
                price: unitPrice,
                subtotal: unitPrice * item.quantity,
              };
            }),
          },
        },
        include: {
          retailer: true,
          items: {
            include: { product: true },
          },
        },
      });
    });

    return Response.json(toPlain(order), { status: 201 });
  } catch (error) {
    return apiError(error instanceof Error ? error.message : "Could not place order.");
  }
}
