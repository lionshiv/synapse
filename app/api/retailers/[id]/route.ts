import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/http";
import { calculateDemandSignals } from "@/lib/demand";

export const dynamic = "force-dynamic";

/**
 * GET /api/retailers/[id]
 * Customer-facing Store Inventory Endpoint:
 * Returns the retailer details and their complete inventory from PostgreSQL,
 * including out-of-stock items (quantity = 0), retailer-specific prices, and live demand signals.
 */
export async function GET(_request: Request, context: RouteContext<"/api/retailers/[id]">) {
  const { id } = await context.params;

  if (!id) {
    return apiError("Retailer ID is required.", 400);
  }

  const retailer = await prisma.retailer.findUnique({
    where: { id },
    include: {
      inventory: {
        where: { product: { isActive: true } },
        include: { product: true },
        orderBy: [{ quantity: "desc" }, { product: { name: "asc" } }],
      },
    },
  });

  if (!retailer) {
    return apiError("Retailer not found.", 404);
  }

  // Calculate live PostgreSQL demand signals for all inventory items
  const productIds = retailer.inventory.map((inv) => inv.productId);
  const demandSignals = await calculateDemandSignals(productIds);

  const formattedInventory = retailer.inventory.map((inv) => {
    const demand = demandSignals.get(inv.productId);
    // Retailer-specific price takes precedence over global product catalog price
    const effectivePrice = inv.price !== null ? Number(inv.price) : Number(inv.product.price);

    return {
      id: inv.id,
      productId: inv.product.id,
      name: inv.product.name,
      category: inv.product.category,
      description: inv.product.description,
      sku: inv.product.sku,
      quantity: inv.quantity,
      price: effectivePrice,
      basePrice: Number(inv.product.price),
      isRetailerPrice: inv.price !== null,
      demand: demand && demand.level !== "NONE" ? demand : null,
      product: {
        id: inv.product.id,
        name: inv.product.name,
        category: inv.product.category,
        description: inv.product.description,
        sku: inv.product.sku,
        price: effectivePrice.toString(),
        basePrice: inv.product.price.toString(),
      },
    };
  });

  return Response.json({
    id: retailer.id,
    name: retailer.name,
    category: retailer.category || "General Store",
    address: retailer.address,
    phone: retailer.phone,
    latitude: retailer.latitude,
    longitude: retailer.longitude,
    distance: retailer.distance ?? 1.4,
    inventory: formattedInventory,
  });
}
