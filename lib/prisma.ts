import { PrismaClient } from "@prisma/client";

// Next.js reloads modules during development. Keeping one client prevents too
// many PostgreSQL connections while the developer edits files.
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };
export const prisma = globalForPrisma.prisma ?? new PrismaClient();
if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;
