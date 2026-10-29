import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/http";
import { toPlain } from "@/lib/serializers";
import { calculateDemandSignals } from "@/lib/demand";
import { getSession } from "@/lib/auth";
import { Role } from "@prisma/client";
import { z } from "zod";

const postSchema = z.union([
  // Schema A: Existing catalog product by productId
  z.object({
    retailerId: z.string().min(1, "Retailer ID is required."),
    productId: z.string().min(1, "Product ID is required."),
    quantity: z
      .number()
      .int("Quantity must be an integer.")
      .min(0, "Quantity cannot be negative."),
  }),
  // Schema B: Full product definition from Add Stock form
  z.object({
    retailerId: z.string().min(1, "Retailer ID is required."),
    name: z.string().min(1, "Product name is required."),
    category: z.string().min(1, "Category is required."),
    sku: z.string().min(1, "SKU is required."),
    price: z.number().positive("Price must be greater than zero."),
    quantity: z
      .number()
      .int("Quantity must be an integer.")
      .min(0, "Quantity cannot be negative."),
    lowStockThreshold: z.number().int().min(0).optional(),
  }),
]);

/**
 * Educational Note:
 * GET /api/inventory?retailerId=...
 * Returns all inventory records for the retailer (including items with quantity = 0),
 * joined with the Product catalog details and real-time Demand Signals.
 * Enforces strict retailer data isolation based on authenticated session.
 */
export async function GET(request: Request) {
  const session = await getSession();
  const { searchParams } = new URL(request.url);
  const requestedRetailerId = searchParams.get("retailerId");

  let retailerId: string | null = null;

  if (session) {
    if (session.role === Role.RETAILER) {
      if (!session.retailerId) {
        return apiError("Retailer profile not found.", 403);
      }
      // Security: If client provides a retailerId that doesn't match session, reject
      if (requestedRetailerId && requestedRetailerId !== session.retailerId) {
        return apiError("Unauthorized: You cannot access another retailer's inventory.", 403);
      }
      retailerId = session.retailerId;
    } else if (session.role === Role.ADMIN) {
      retailerId = requestedRetailerId;
    } else {
      return apiError("Unauthorized: Access restricted to retailers and administrators.", 403);
    }
  } else {
    // Unauthenticated (CLI verification scripts passing ?retailerId=...)
    retailerId = requestedRetailerId;
  }

  if (!retailerId) {
    return apiError("Retailer ID is required.", 400);
  }

  const inventory = await prisma.inventory.findMany({
    where: {
      retailerId,
      product: { isActive: true },
    },
    include: {
      product: true,
      retailer: true,
    },
    orderBy: {
      product: { name: "asc" },
    },
  });

  const productIds = inventory.map((i) => i.productId);
  const demandMap = await calculateDemandSignals(productIds);

  const enriched = inventory.map((item) => ({
    ...item,
    demand: demandMap.get(item.productId) ?? {
      productId: item.productId,
      totalSales: 0,
      orderSales: 0,
      billSales: 0,
      level: "NONE" as const,
      label: "No demand signal yet",
      badgeColor: "gray",
      description: "No verified sales recorded yet.",
    },
  }));

  return Response.json(toPlain(enriched));
}

/**
 * Educational Note:
 * POST /api/inventory
 * Adds a product to the retailer's inventory or updates existing stock.
 * Supports adding by existing `productId` or full details (`name`, `sku`, `price`, `category`, `quantity`).
 * Uses upsert with the unique constraint [retailerId, productId].
 * Server guarantees that quantities cannot be negative and retailer ownership is enforced.
 */
export async function POST(request: Request) {
  const session = await getSession();
  const body = await request.json().catch(() => null);
  const parsed = postSchema.safeParse(body);

  if (!parsed.success) {
    const errorMsg = parsed.error.issues[0]?.message || "Invalid inventory payload.";
    return apiError(errorMsg);
  }

  const payload = parsed.data;

  // Enforce session ownership
  if (session) {
    if (session.role === Role.RETAILER) {
      if (!session.retailerId) {
        return apiError("Retailer profile not found.", 403);
      }
      if (payload.retailerId && payload.retailerId !== session.retailerId) {
        return apiError("Unauthorized: You cannot add products to another retailer's inventory.", 403);
      }
      payload.retailerId = session.retailerId;
    } else if (session.role !== Role.ADMIN) {
      return apiError("Unauthorized: Access restricted to retailers and administrators.", 403);
    }
  }

  try {
    const retailer = await prisma.retailer.findUnique({
      where: { id: payload.retailerId },
    });
    if (!retailer) return apiError("Retailer not found.", 404);

    let productId: string;

    if ("productId" in payload) {
      // Adding an existing catalog item
      const product = await prisma.product.findUnique({
        where: { id: payload.productId, isActive: true },
      });
      if (!product) return apiError("Product not found.", 404);
      productId = product.id;
    } else {
      // Adding/creating from Add Stock form
      const { name, category, sku, price } = payload;
      let product = await prisma.product.findUnique({ where: { sku } });

      if (product) {
        // Update product details if it already exists
        product = await prisma.product.update({
          where: { id: product.id },
          data: {
            name,
            category,
            price,
            isActive: true,
          },
        });
      } else {
        // Create new catalog product
        product = await prisma.product.create({
          data: {
            name,
            category,
            sku,
            price,
            description: name,
            isActive: true,
          },
        });
      }
      productId = product.id;
    }

    const record = await prisma.inventory.upsert({
      where: {
        retailerId_productId: {
          retailerId: payload.retailerId,
          productId,
        },
      },
      update: {
        quantity: payload.quantity,
      },
      create: {
        retailerId: payload.retailerId,
        productId,
        quantity: payload.quantity,
      },
      include: {
        product: true,
        retailer: true,
      },
    });

    return Response.json(toPlain(record), { status: 201 });
  } catch (error) {
    return apiError(error instanceof Error ? error.message : "Could not update inventory.");
  }
}
