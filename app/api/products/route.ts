import { prisma } from "@/lib/prisma";
import { toPlain } from "@/lib/serializers";
// Retailer billing needs a catalog, while the customer search endpoint stays
// focused on only in-stock nearby availability.
export async function GET() { return Response.json(toPlain(await prisma.product.findMany({ where: { isActive: true }, orderBy: { name: "asc" } }))); }
