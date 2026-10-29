import { prisma } from "@/lib/prisma";
import { toPlain } from "@/lib/serializers";
import { calculateDemandSignals } from "@/lib/demand";

/**
 * Educational Note:
 * Deterministic prototype/demo distance assigned to each retailer.
 * Clearly treated as prototype/demo data without requiring real GPS or maps.
 */
function getDemoDistance(retailerName: string): number {
  if (retailerName.includes("Mobile World")) return 0.8;
  if (retailerName.includes("Sharma")) return 1.4;
  if (retailerName.includes("Latur General")) return 2.1;
  if (retailerName.includes("City Mart")) return 2.8;
  if (retailerName.includes("Sai")) return 3.5;
  return 2.5;
}

/**
 * Educational Note:
 * Customer search reads live inventory across nearby retailers.
 * Includes actual retailer-specific pricing from PostgreSQL and prototype distances.
 * Also attaches the real-time "Demand Signal" derived deterministically
 * from verified pickup orders and POS bills in PostgreSQL.
 */
export async function GET(request: Request) {
  const term = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (!term) return Response.json([]);

  const products = await prisma.product.findMany({
    where: {
      isActive: true,
      name: { contains: term, mode: "insensitive" },
    },
    include: {
      inventory: {
        where: { quantity: { gte: 0 } },
        include: { retailer: true },
        orderBy: { quantity: "desc" },
      },
    },
    orderBy: { name: "asc" },
  });

  const productIds = products.map((p) => p.id);
  const demandMap = await calculateDemandSignals(productIds);

  const enriched = products.map((product) => {
    // Map inventory items with actual PostgreSQL retailer-specific price and demo distance
    const mappedInventory = product.inventory.map((inv) => ({
      ...inv,
      price: inv.price !== null ? Number(inv.price) : Number(product.price),
      distance: getDemoDistance(inv.retailer.name),
    }));

    return {
      ...product,
      inventory: mappedInventory,
      demand: demandMap.get(product.id) ?? {
        productId: product.id,
        totalSales: 0,
        orderSales: 0,
        billSales: 0,
        level: "NONE" as const,
        label: "No demand signal yet",
        badgeColor: "gray",
        description: "No verified sales recorded yet.",
      },
    };
  });

  return Response.json(toPlain(enriched));
}
