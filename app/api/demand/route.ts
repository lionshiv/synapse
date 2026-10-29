import { prisma } from "@/lib/prisma";
import { calculateDemandSignals } from "@/lib/demand";
import { toPlain } from "@/lib/serializers";

/**
 * Educational Note:
 * GET /api/demand
 * Returns real sales-based demand signals for products in the local commerce network.
 * Can be filtered by optional query parameter ?productId=...
 *
 * This represents Prototype Demand Intelligence — calculated deterministically from
 * actual PostgreSQL orders and POS bills, not machine learning.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const productId = searchParams.get("productId");

  const products = await prisma.product.findMany({
    where: {
      isActive: true,
      ...(productId ? { id: productId } : {}),
    },
    select: {
      id: true,
      name: true,
      sku: true,
      category: true,
      price: true,
    },
    orderBy: {
      name: "asc",
    },
  });

  const productIds = products.map((p) => p.id);
  const demandMap = await calculateDemandSignals(productIds);

  const results = products.map((product) => {
    const demand = demandMap.get(product.id) ?? {
      productId: product.id,
      totalSales: 0,
      orderSales: 0,
      billSales: 0,
      level: "NONE" as const,
      label: "No demand signal yet",
      badgeColor: "gray",
      description: "No verified sales recorded yet.",
    };

    return {
      product: {
        id: product.id,
        name: product.name,
        sku: product.sku,
        category: product.category,
        price: product.price,
      },
      demand,
    };
  });

  return Response.json(toPlain(results));
}
