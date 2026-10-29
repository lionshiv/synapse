import { OrderStatus, Role } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/http";
import { toPlain } from "@/lib/serializers";
import { getSession } from "@/lib/auth";

export async function GET(_request: Request, context: RouteContext<"/api/orders/[id]">) {
  const { id } = await context.params;
  const session = await getSession();

  const order = await prisma.order.findUnique({
    where: { id },
    include: {
      retailer: true,
      customer: true,
      items: { include: { product: true } },
    },
  });

  if (!order) {
    return apiError("Order not found.", 404);
  }

  // Cross-role / cross-retailer isolation check
  if (session) {
    if (session.role === Role.RETAILER && order.retailerId !== session.retailerId) {
      return apiError("Unauthorized: You cannot access another retailer's order.", 403);
    }
    if (session.role === Role.CUSTOMER && order.customerId !== session.id) {
      return apiError("Unauthorized: You cannot access another customer's order.", 403);
    }
  }

  return Response.json(toPlain(order));
}

/**
 * Educational Note for Synapse Order Acceptance:
 *
 * In Synapse, live inventory is the single source of truth shared by customers and retailers.
 * When a customer places an order, it starts as PENDING and inventory is NOT yet deducted.
 *
 * When the retailer clicks "Accept order" (PATCH status -> ACCEPTED):
 * 1. We must verify the order exists, is currently PENDING, and belongs to the authenticated retailer.
 * 2. If it is already ACCEPTED, we reject the request to prevent double deductions.
 * 3. Inside an atomic database transaction ($transaction):
 *    - For each item in the order, we check the retailer's live inventory record.
 *    - If stock < requested quantity, we throw an error with detailed item info.
 *      Prisma automatically aborts and rolls back the transaction (no partial inventory loss).
 *    - If stock is sufficient, we decrement the retailer's inventory by the requested quantity.
 *    - Finally, we update the order status to ACCEPTED.
 *
 * Other allowed status progressions:
 * - ACCEPTED -> READY (inventory was already deducted)
 * - READY -> COMPLETED (customer picked up order)
 * - PENDING -> CANCELLED (order rejected/cancelled before acceptance, no inventory change)
 */
export async function PATCH(request: Request, context: RouteContext<"/api/orders/[id]">) {
  const { id } = await context.params;
  const session = await getSession();
  const body = await request.json().catch(() => null);
  const status = body?.status as OrderStatus;

  if (!status || !Object.values(OrderStatus).includes(status)) {
    return apiError("Invalid order status.");
  }

  try {
    const updated = await prisma.$transaction(async (tx) => {
      // 1. Fetch order with items and product metadata
      const order = await tx.order.findUnique({
        where: { id },
        include: {
          items: {
            include: { product: true },
          },
        },
      });

      if (!order) {
        throw new Error("Order not found.");
      }

      // Enforce retailer mutation ownership
      if (session) {
        if (session.role === Role.RETAILER && order.retailerId !== session.retailerId) {
          throw new Error("UNAUTHORIZED_RETAILER");
        }
        if (session.role === Role.CUSTOMER && (order.customerId !== session.id || status !== OrderStatus.CANCELLED)) {
          throw new Error("UNAUTHORIZED_CUSTOMER");
        }
      }

      // 2. Handle transition to ACCEPTED
      if (status === OrderStatus.ACCEPTED) {
        if (order.status !== OrderStatus.PENDING) {
          throw new Error("Only pending orders can be accepted.");
        }

        // Validate stock for all items before decrementing
        for (const item of order.items) {
          const inventory = await tx.inventory.findUnique({
            where: {
              retailerId_productId: {
                retailerId: order.retailerId,
                productId: item.productId,
              },
            },
          });

          if (!inventory || inventory.quantity < item.quantity) {
            const productName = item.product?.name ?? "Product";
            const available = inventory?.quantity ?? 0;
            throw new Error(
              `Insufficient stock for "${productName}". Requested: ${item.quantity}, Available: ${available}.`
            );
          }

          // Atomically decrement stock
          await tx.inventory.update({
            where: { id: inventory.id },
            data: {
              quantity: {
                decrement: item.quantity,
              },
            },
          });
        }
      } else {
        // Enforce valid lifecycle transitions for other statuses
        const isValidTransition =
          (order.status === OrderStatus.ACCEPTED && status === OrderStatus.READY) ||
          (order.status === OrderStatus.READY && status === OrderStatus.COMPLETED) ||
          (order.status === OrderStatus.PENDING && status === OrderStatus.CANCELLED);

        if (!isValidTransition) {
          throw new Error(
            `Cannot transition order status from ${order.status} to ${status}.`
          );
        }
      }

      // 3. Update order status and return updated order
      return tx.order.update({
        where: { id },
        data: { status },
        include: {
          retailer: true,
          items: { include: { product: true } },
        },
      });
    });

    return Response.json(toPlain(updated));
  } catch (error) {
    if (error instanceof Error && (error.message === "UNAUTHORIZED_RETAILER" || error.message === "UNAUTHORIZED_CUSTOMER")) {
      return apiError("Unauthorized: You do not have permission to modify this order.", 403);
    }
    return apiError(error instanceof Error ? error.message : "Could not update order.");
  }
}
