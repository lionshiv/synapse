import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/http";
export async function GET() { const customer = await prisma.user.findUnique({ where: { email: "rahul@synapse.demo" } }); const retailer = await prisma.retailer.findFirst({ where: { name: "Sharma Electronics" } }); return customer && retailer ? Response.json({ customerId: customer.id, retailerId: retailer.id }) : apiError("Demo records not found. Run the seed command first.", 404); }
