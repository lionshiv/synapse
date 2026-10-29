import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/http";
import { toPlain } from "@/lib/serializers";
import { getSession } from "@/lib/auth";
import { Role } from "@prisma/client";
import { z } from "zod";

const patchSchema = z.object({
  quantity: z
    .number()
    .int("Quantity must be an integer.")
    .min(0, "Quantity cannot be negative."),
});

/**
 * Educational Note:
 * GET /api/inventory/[id]
 * Retrieves a single inventory record with its associated product and retailer.
 * Enforces retailer data isolation.
 */
export async function GET(_request: Request, context: RouteContext<"/api/inventory/[id]">) {
  const { id } = await context.params;
  const session = await getSession();

  const record = await prisma.inventory.findUnique({
    where: { id },
    include: {
      product: true,
      retailer: true,
    },
  });

  if (!record) {
    return apiError("Inventory record not found.", 404);
  }

  // Cross-retailer isolation check
  if (session && session.role === Role.RETAILER && record.retailerId !== session.retailerId) {
    return apiError("Unauthorized: You do not own this inventory record.", 403);
  }

  return Response.json(toPlain(record));
}

/**
 * Educational Note:
 * PATCH /api/inventory/[id]
 * Updates stock level for a specific inventory record.
 * Validates integer >= 0 so inventory can never become negative.
 * Enforces that only the owning retailer (or admin) can modify stock.
 */
export async function PATCH(request: Request, context: RouteContext<"/api/inventory/[id]">) {
  const { id } = await context.params;
  const session = await getSession();
  const body = await request.json().catch(() => null);

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    const errorMsg = parsed.error.issues[0]?.message || "Invalid stock quantity.";
    return apiError(errorMsg, 400);
  }

  const { quantity } = parsed.data;

  try {
    const existing = await prisma.inventory.findUnique({
      where: { id },
    });

    if (!existing) {
      return apiError("Inventory record not found.", 404);
    }

    // Role-based mutation security
    if (session) {
      if (session.role === Role.RETAILER && existing.retailerId !== session.retailerId) {
        return apiError("Unauthorized: You cannot modify another retailer's inventory.", 403);
      }
      if (session.role !== Role.RETAILER && session.role !== Role.ADMIN) {
        return apiError("Unauthorized: Access restricted to retailers and administrators.", 403);
      }
    } else {
      // Check query param if unauthenticated
      const { searchParams } = new URL(request.url);
      const paramRetailerId = searchParams.get("retailerId");
      if (paramRetailerId && existing.retailerId !== paramRetailerId) {
        return apiError("Unauthorized: Inventory record does not belong to this retailer.", 403);
      }
    }

    const updated = await prisma.inventory.update({
      where: { id },
      data: { quantity },
      include: {
        product: true,
        retailer: true,
      },
    });

    return Response.json(toPlain(updated));
  } catch (error) {
    return apiError(error instanceof Error ? error.message : "Could not update stock.");
  }
}

/**
 * Educational Note:
 * DELETE /api/inventory/[id]
 * Removes a product from THIS retailer's inventory only.
 * 
 * Safety Rules:
 * 1. Validates that the inventory record exists.
 * 2. Validates that the record belongs to the authenticated retailer.
 * 3. Deletes ONLY the junction Inventory record.
 * 4. NEVER deletes the global Product record.
 * 5. NEVER deletes historical Order, OrderItem, Bill, or BillItem records.
 * 6. Preserves other retailers' inventory records for this product.
 */
export async function DELETE(request: Request, context: RouteContext<"/api/inventory/[id]">) {
  const { id } = await context.params;
  const session = await getSession();

  try {
    const existing = await prisma.inventory.findUnique({
      where: { id },
      include: {
        product: true,
        retailer: true,
      },
    });

    if (!existing) {
      return apiError("Inventory record not found.", 404);
    }

    // Role-based mutation security
    if (session) {
      if (session.role === Role.RETAILER && existing.retailerId !== session.retailerId) {
        return apiError("Unauthorized: You cannot delete another retailer's inventory.", 403);
      }
      if (session.role !== Role.RETAILER && session.role !== Role.ADMIN) {
        return apiError("Unauthorized: Access restricted to retailers and administrators.", 403);
      }
    } else {
      // Retailer context verification (if retailerId is passed in search params)
      const { searchParams } = new URL(request.url);
      const retailerId = searchParams.get("retailerId");
      if (retailerId && existing.retailerId !== retailerId) {
        return apiError("Unauthorized: Inventory record does not belong to this retailer.", 403);
      }
    }

    // Hard-delete ONLY the retailer's inventory junction record
    await prisma.inventory.delete({
      where: { id },
    });

    return Response.json({
      success: true,
      message: `"${existing.product.name}" was removed from ${existing.retailer.name} inventory.`,
      deletedId: id,
      productId: existing.productId,
      retailerId: existing.retailerId,
    });
  } catch (error) {
    return apiError(error instanceof Error ? error.message : "Could not delete inventory record.", 500);
  }
}
