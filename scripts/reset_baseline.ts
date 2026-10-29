import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function resetBaseline() {
  const cable = await prisma.product.findFirst({ where: { name: "USB-C Cable" } });
  const sharma = await prisma.retailer.findFirst({ where: { name: { contains: "Sharma" } } });
  const mobile = await prisma.retailer.findFirst({ where: { name: { contains: "Mobile World" } } });
  const latur = await prisma.retailer.findFirst({ where: { name: { contains: "Latur General" } } });
  const sai = await prisma.retailer.findFirst({ where: { name: { contains: "Sai Computer" } } });

  if (cable) {
    if (sharma) {
      await prisma.inventory.update({
        where: { retailerId_productId: { retailerId: sharma.id, productId: cable.id } },
        data: { quantity: 12, price: 299 },
      });
    }
    if (mobile) {
      await prisma.inventory.update({
        where: { retailerId_productId: { retailerId: mobile.id, productId: cable.id } },
        data: { quantity: 4, price: 279 },
      });
    }
    if (latur) {
      await prisma.inventory.update({
        where: { retailerId_productId: { retailerId: latur.id, productId: cable.id } },
        data: { quantity: 0, price: 310 },
      });
    }
    if (sai) {
      await prisma.inventory.update({
        where: { retailerId_productId: { retailerId: sai.id, productId: cable.id } },
        data: { quantity: 5, price: 299 },
      });
    }
  }

  console.log("Demo baseline restored: Sharma = 12, Mobile World = 4, Latur General Store = 0, Sai Computer = 5");
}

resetBaseline()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
