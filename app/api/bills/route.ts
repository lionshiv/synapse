import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/http";
import { toPlain } from "@/lib/serializers";
import { getSession } from "@/lib/auth";
import { Role } from "@prisma/client";
import { z } from "zod";

const input = z.object({
  retailerId: z.string().min(1, "Retailer ID is required."),
  items: z
    .array(
      z.object({
        productId: z.string().min(1, "Product ID is required."),
        quantity: z.number().int().positive("Quantity must be a positive integer."),
      })
    )
    .min(1, "At least one item is required."),
  customerName: z.string().optional(),
  paymentStatus: z.string().optional(),
});

export async function GET(request: Request) {
  const session = await getSession();
  const { searchParams } = new URL(request.url);
  const retailerIdParam = searchParams.get("retailerId");

  const where: { retailerId?: string } = {};

  if (session) {
    if (session.role === Role.RETAILER) {
      if (!session.retailerId) {
        return apiError("Retailer profile not found.", 403);
      }
      if (retailerIdParam && retailerIdParam !== session.retailerId) {
        return apiError("Unauthorized: You cannot view another retailer's bills.", 403);
      }
      where.retailerId = session.retailerId;
    } else if (session.role === Role.ADMIN) {
      if (retailerIdParam) where.retailerId = retailerIdParam;
    } else {
      return apiError("Unauthorized: Access restricted to retailers and administrators.", 403);
    }
  } else {
    if (retailerIdParam) where.retailerId = retailerIdParam;
  }

  return Response.json(
    toPlain(
      await prisma.bill.findMany({
        where,
        include: { items: { include: { product: true } }, retailer: true },
        orderBy: { createdAt: "desc" },
      })
    )
  );
}

/**
 * Bill creation and stock deduction share a single atomic transaction:
 * a failed item rolls back the bill itself and all inventory modifications.
 * Price is calculated using retailer-specific inventory pricing where set.
 * Enforces authenticated retailer ownership.
 */
export async function POST(request: Request) {
  const session = await getSession();
  const parsed = input.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message || "A retailer and one or more valid bill items are required.";
    return apiError(msg);
  }

  // Enforce retailer session ownership
  if (session) {
    if (session.role === Role.RETAILER) {
      if (!session.retailerId) {
        return apiError("Retailer profile not found.", 403);
      }
      if (parsed.data.retailerId && parsed.data.retailerId !== session.retailerId) {
        return apiError("Unauthorized: You cannot create bills for another retailer.", 403);
      }
      parsed.data.retailerId = session.retailerId;
    } else if (session.role !== Role.ADMIN) {
      return apiError("Unauthorized: Access restricted to retailers and administrators.", 403);
    }
  }

  try {
    const bill = await prisma.$transaction(async (tx) => {
      const products = await tx.product.findMany({
        where: {
          id: { in: parsed.data.items.map((item) => item.productId) },
          isActive: true,
        },
      });

      if (products.length !== parsed.data.items.length) {
        throw new Error("One or more products do not exist.");
      }

      const byId = new Map(products.map((product) => [product.id, product]));
      const stockMap = new Map<string, number>();

      for (const item of parsed.data.items) {
        const stock = await tx.inventory.findUnique({
          where: {
            retailerId_productId: {
              retailerId: parsed.data.retailerId,
              productId: item.productId,
            },
          },
        });

        if (!stock || stock.quantity < item.quantity) {
          throw new Error(
            `${byId.get(item.productId)?.name ?? "Product"} has insufficient stock (available: ${stock?.quantity ?? 0}).`
          );
        }

        const effectivePrice = stock.price !== null ? Number(stock.price) : Number(byId.get(item.productId)!.price);
        stockMap.set(item.productId, effectivePrice);
      }

      const total = parsed.data.items.reduce(
        (sum, item) => sum + stockMap.get(item.productId)! * item.quantity,
        0
      );

      const created = await tx.bill.create({
        data: {
          billNumber: `BILL-${Date.now().toString().slice(-6)}`,
          retailerId: parsed.data.retailerId,
          total,
          items: {
            create: parsed.data.items.map((item) => {
              const unitPrice = stockMap.get(item.productId)!;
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
          items: { include: { product: true } },
        },
      });

      for (const item of parsed.data.items) {
        await tx.inventory.update({
          where: {
            retailerId_productId: {
              retailerId: parsed.data.retailerId,
              productId: item.productId,
            },
          },
          data: {
            quantity: { decrement: item.quantity },
          },
        });
      }

      return created;
    });

    return Response.json(toPlain(bill), { status: 201 });
  } catch (error) {
    return apiError(error instanceof Error ? error.message : "Could not save bill.");
  }
}
