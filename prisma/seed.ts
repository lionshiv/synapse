import { PrismaClient, Role, OrderStatus } from "@prisma/client";
import crypto from "crypto";

const prisma = new PrismaClient();

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto
    .pbkdf2Sync(password, salt, 1000, 64, "sha512")
    .toString("hex");
  return `${salt}:${hash}`;
}

async function main() {
  console.log("Seeding Synapse multi-role database...");

  // 1. Clean up in referential order
  await prisma.billItem.deleteMany();
  await prisma.bill.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.inventory.deleteMany();
  await prisma.supplierProduct.deleteMany();
  await prisma.manufacturerProduct.deleteMany();
  await prisma.supplier.deleteMany();
  await prisma.manufacturer.deleteMany();
  await prisma.retailer.deleteMany();
  await prisma.product.deleteMany();
  await prisma.user.deleteMany();

  // 2. Seed Admin
  const admin = await prisma.user.create({
    data: {
      name: "System Administrator",
      email: "admin@synapse.demo",
      phone: "admin",
      role: Role.ADMIN,
      password: hashPassword("admin"),
    },
  });

  // 3. Seed Demo Customers (Multiple)
  const customerRahul = await prisma.user.create({
    data: {
      name: "Rahul Patil",
      email: "rahul@synapse.demo",
      phone: "9876543200",
      role: Role.CUSTOMER,
      password: hashPassword("customer123"),
    },
  });

  const customerPriya = await prisma.user.create({
    data: {
      name: "Priya Sharma",
      email: "priya@synapse.demo",
      phone: "9876543201",
      role: Role.CUSTOMER,
      password: hashPassword("customer123"),
    },
  });

  const customerAmit = await prisma.user.create({
    data: {
      name: "Amit Deshmukh",
      email: "amit@synapse.demo",
      phone: "9876543202",
      role: Role.CUSTOMER,
      password: hashPassword("customer123"),
    },
  });

  // 4. Seed Retailer Users & Retailer Stores (Preserve All Seeded Stores)
  const retailerDefinitions = [
    {
      userName: "Sharma Electronics",
      email: "sharma@synapse.demo",
      phone: "9876543210",
      storeName: "Sharma Electronics",
      category: "TV & Electronics",
      address: "Main Road, Latur",
      latitude: 18.4088,
      longitude: 76.5604,
      distance: 1.4,
    },
    {
      userName: "Mobile World",
      email: "mobile@synapse.demo",
      phone: "9876543211",
      storeName: "Mobile World",
      category: "Mobile & Accessories",
      address: "Ganj Golai, Latur",
      latitude: 18.4052,
      longitude: 76.5721,
      distance: 0.8,
    },
    {
      userName: "Latur General Store",
      email: "latur@synapse.demo",
      phone: "9876543212",
      storeName: "Latur General Store",
      category: "General Store",
      address: "Ausa Road, Latur",
      latitude: 18.4173,
      longitude: 76.5832,
      distance: 2.1,
    },
    {
      userName: "City Mart",
      email: "citymart@synapse.demo",
      phone: "9876543213",
      storeName: "City Mart",
      category: "Supermarket",
      address: "Barshi Road, Latur",
      latitude: 18.4224,
      longitude: 76.5551,
      distance: 2.8,
    },
    {
      userName: "Sai Computer & Mobile",
      email: "saicomputer@synapse.demo",
      phone: "9876543214",
      storeName: "Sai Computer & Mobile",
      category: "Laptop / Computer",
      address: "MIDC Road, Latur",
      latitude: 18.3984,
      longitude: 76.5658,
      distance: 3.5,
    },
  ];

  const retailers = [];
  for (const rDef of retailerDefinitions) {
    const user = await prisma.user.create({
      data: {
        name: rDef.userName,
        email: rDef.email,
        phone: rDef.phone,
        role: Role.RETAILER,
        password: hashPassword("retailer123"),
      },
    });

    const retailer = await prisma.retailer.create({
      data: {
        userId: user.id,
        name: rDef.storeName,
        category: rDef.category,
        address: rDef.address,
        latitude: rDef.latitude,
        longitude: rDef.longitude,
        distance: rDef.distance,
        phone: rDef.phone,
      },
    });
    retailers.push(retailer);
  }

  // 5. Seed Catalog Products
  const catalog = [
    ["USB-C Cable", "Cables", "Durable fast-charging USB-C cable", "USB-C-001", 299],
    ["HDMI Cable", "Cables", "High-speed HDMI cable", "HDMI-001", 399],
    ["Wireless Mouse", "Computer", "Ergonomic wireless mouse", "MOUSE-001", 699],
    ["Keyboard", "Computer", "Compact wired keyboard", "KEY-001", 799],
    ["Power Bank", "Mobile", "10000mAh power bank", "PB-001", 1199],
    ["Phone Charger", "Mobile", "20W wall charger", "CHG-001", 599],
    ["Earphones", "Audio", "Wired in-ear earphones", "EAR-001", 449],
    ["USB Flash Drive", "Computer", "64GB USB drive", "USB-001", 649],
    ["Laptop Stand", "Computer", "Adjustable aluminium stand", "STAND-001", 999],
    ["Screen Guard", "Mobile", "Tempered glass screen guard", "SG-001", 199],
    ["Bluetooth Speaker", "Audio", "Portable Bluetooth speaker", "SPK-001", 1499],
    ["Webcam", "Computer", "1080p USB webcam", "CAM-001", 1299],
    ["Mouse Pad", "Computer", "Large non-slip mouse pad", "PAD-001", 249],
    ["Ethernet Cable", "Cables", "10m CAT6 Ethernet cable", "ETH-001", 349],
    ["Type-C Adapter", "Mobile", "USB-C multiport adapter", "ADP-001", 899],
    ["Laptop Charger", "Computer", "65W laptop charger", "LCHG-001", 1599],
    ["Phone Cover", "Mobile", "Protective phone cover", "COVER-001", 299],
    ["Smart Watch", "Wearables", "Fitness smart watch", "WATCH-001", 2199],
    ["AAA Batteries", "Accessories", "Pack of four AAA batteries", "BAT-001", 179],
    ["Extension Board", "Accessories", "Four-socket extension board", "EXT-001", 549],
  ] as const;

  const products = await Promise.all(
    catalog.map(([name, category, description, sku, price]) =>
      prisma.product.create({
        data: { name, category, description, sku, price },
      })
    )
  );

  // 6. Seed Suppliers (Multiple)
  // Supplier 1: Apex Electronics Distribution
  const supplierUser1 = await prisma.user.create({
    data: {
      name: "Apex Electronics Distribution",
      email: "supplier@synapse.demo",
      phone: "9876543220",
      role: Role.SUPPLIER,
      password: hashPassword("supplier123"),
    },
  });

  const supplier1 = await prisma.supplier.create({
    data: {
      userId: supplierUser1.id,
      companyName: "Apex Electronics Distribution",
      category: "Electronics",
      address: "MIDC Industrial Phase 2, Latur",
      latitude: 18.411,
      longitude: 76.568,
      distance: 0.9,
    },
  });

  // Link products supplied by Apex (USB-C Cable, HDMI Cable, Wireless Mouse, Ethernet Cable)
  const supplied1Names = ["USB-C Cable", "HDMI Cable", "Wireless Mouse", "Ethernet Cable"];
  for (const pName of supplied1Names) {
    const prod = products.find((p) => p.name === pName);
    if (prod) {
      await prisma.supplierProduct.create({
        data: {
          supplierId: supplier1.id,
          productId: prod.id,
        },
      });
    }
  }

  // Supplier 2: Marathwada Mobile Wholesale
  const supplierUser2 = await prisma.user.create({
    data: {
      name: "Marathwada Mobile Wholesale",
      email: "wholesale@synapse.demo",
      phone: "9876543221",
      role: Role.SUPPLIER,
      password: hashPassword("supplier123"),
    },
  });

  const supplier2 = await prisma.supplier.create({
    data: {
      userId: supplierUser2.id,
      companyName: "Marathwada Mobile Wholesale",
      category: "Mobile Accessories",
      address: "Old Ausa Road Wholesale Market, Latur",
      latitude: 18.415,
      longitude: 76.575,
      distance: 1.3,
    },
  });

  const supplied2Names = ["Phone Charger", "Power Bank", "Screen Guard", "Type-C Adapter", "Earphones"];
  for (const pName of supplied2Names) {
    const prod = products.find((p) => p.name === pName);
    if (prod) {
      await prisma.supplierProduct.create({
        data: {
          supplierId: supplier2.id,
          productId: prod.id,
        },
      });
    }
  }

  // 7. Seed Manufacturers (Multiple)
  // Manufacturer 1: Tata Cables & Hardware Mfg
  const mfgUser1 = await prisma.user.create({
    data: {
      name: "Tata Cables & Hardware Mfg",
      email: "manufacturer@synapse.demo",
      phone: "9876543230",
      role: Role.MANUFACTURER,
      password: hashPassword("manufacturer123"),
    },
  });

  const mfg1 = await prisma.manufacturer.create({
    data: {
      userId: mfgUser1.id,
      companyName: "Tata Cables & Hardware Mfg",
      category: "Electronics",
      address: "Latur Heavy Industrial Zone, MIDC",
      latitude: 18.395,
      longitude: 76.562,
      distance: 1.2,
    },
  });

  const mfg1Names = ["USB-C Cable", "HDMI Cable", "Ethernet Cable"];
  for (const pName of mfg1Names) {
    const prod = products.find((p) => p.name === pName);
    if (prod) {
      await prisma.manufacturerProduct.create({
        data: {
          manufacturerId: mfg1.id,
          productId: prod.id,
        },
      });
    }
  }

  // Manufacturer 2: Precision Power Technologies
  const mfgUser2 = await prisma.user.create({
    data: {
      name: "Precision Power Technologies",
      email: "precision@synapse.demo",
      phone: "9876543231",
      role: Role.MANUFACTURER,
      password: hashPassword("manufacturer123"),
    },
  });

  const mfg2 = await prisma.manufacturer.create({
    data: {
      userId: mfgUser2.id,
      companyName: "Precision Power Technologies",
      category: "Electrical Equipment",
      address: "MIDC Sector 4, Latur",
      latitude: 18.402,
      longitude: 76.569,
      distance: 1.5,
    },
  });

  const mfg2Names = ["Phone Charger", "Power Bank", "Extension Board"];
  for (const pName of mfg2Names) {
    const prod = products.find((p) => p.name === pName);
    if (prod) {
      await prisma.manufacturerProduct.create({
        data: {
          manufacturerId: mfg2.id,
          productId: prod.id,
        },
      });
    }
  }

  // 8. Seed Retailer Inventory
  for (let productIndex = 0; productIndex < products.length; productIndex++) {
    for (let retailerIndex = 0; retailerIndex < retailers.length; retailerIndex++) {
      if ((productIndex + retailerIndex) % 3 !== 0) {
        await prisma.inventory.create({
          data: {
            retailerId: retailers[retailerIndex].id,
            productId: products[productIndex].id,
            quantity: 3 + ((productIndex * 7 + retailerIndex * 5) % 18),
          },
        });
      }
    }
  }

  // 9. Exact Baseline Stock & Retailer-Specific Prices for USB-C Cable (PROTECTED SORTING BASELINE)
  const cable = products[0]; // USB-C Cable
  // Sharma Electronics: stock = 12, price = 299, distance = 1.4
  await prisma.inventory.upsert({
    where: { retailerId_productId: { retailerId: retailers[0].id, productId: cable.id } },
    update: { quantity: 12, price: 299 },
    create: { retailerId: retailers[0].id, productId: cable.id, quantity: 12, price: 299 },
  });
  // Mobile World: stock = 4, price = 279, distance = 0.8
  await prisma.inventory.upsert({
    where: { retailerId_productId: { retailerId: retailers[1].id, productId: cable.id } },
    update: { quantity: 4, price: 279 },
    create: { retailerId: retailers[1].id, productId: cable.id, quantity: 4, price: 279 },
  });
  // Latur General Store: stock = 0, price = 310, distance = 2.1
  await prisma.inventory.upsert({
    where: { retailerId_productId: { retailerId: retailers[2].id, productId: cable.id } },
    update: { quantity: 0, price: 310 },
    create: { retailerId: retailers[2].id, productId: cable.id, quantity: 0, price: 310 },
  });
  // Sai Computer & Mobile: stock = 5, price = 299, distance = 3.5
  await prisma.inventory.upsert({
    where: { retailerId_productId: { retailerId: retailers[4].id, productId: cable.id } },
    update: { quantity: 5, price: 299 },
    create: { retailerId: retailers[4].id, productId: cable.id, quantity: 5, price: 299 },
  });

  // 10. Seed Realistic Customer Orders (Across customers & stores)
  const order1 = await prisma.order.create({
    data: {
      orderNumber: "SYN-ORD-1001",
      customerId: customerRahul.id,
      retailerId: retailers[0].id, // Sharma Electronics
      status: OrderStatus.COMPLETED,
      total: 299,
      items: {
        create: [
          {
            productId: cable.id,
            quantity: 1,
            price: 299,
            subtotal: 299,
          },
        ],
      },
    },
  });

  const hdmi = products[1];
  const order2 = await prisma.order.create({
    data: {
      orderNumber: "SYN-ORD-1002",
      customerId: customerPriya.id,
      retailerId: retailers[1].id, // Mobile World
      status: OrderStatus.READY,
      total: 399,
      items: {
        create: [
          {
            productId: hdmi.id,
            quantity: 1,
            price: 399,
            subtotal: 399,
          },
        ],
      },
    },
  });

  const mouse = products[2];
  const order3 = await prisma.order.create({
    data: {
      orderNumber: "SYN-ORD-1003",
      customerId: customerAmit.id,
      retailerId: retailers[4].id, // Sai Computer
      status: OrderStatus.PENDING,
      total: 699,
      items: {
        create: [
          {
            productId: mouse.id,
            quantity: 1,
            price: 699,
            subtotal: 699,
          },
        ],
      },
    },
  });

  // 11. Seed Retailer POS Bills (Offline transactions)
  const bill1 = await prisma.bill.create({
    data: {
      billNumber: "POS-SHARMA-001",
      retailerId: retailers[0].id,
      total: 798,
      items: {
        create: [
          {
            productId: hdmi.id,
            quantity: 2,
            price: 399,
            subtotal: 798,
          },
        ],
      },
    },
  });

  const earphones = products[6];
  const bill2 = await prisma.bill.create({
    data: {
      billNumber: "POS-SHARMA-002",
      retailerId: retailers[0].id,
      total: 449,
      items: {
        create: [
          {
            productId: earphones.id,
            quantity: 1,
            price: 449,
            subtotal: 449,
          },
        ],
      },
    },
  });

  const screenGuard = products[9];
  const bill3 = await prisma.bill.create({
    data: {
      billNumber: "POS-MOBILE-001",
      retailerId: retailers[1].id,
      total: 199,
      items: {
        create: [
          {
            productId: screenGuard.id,
            quantity: 1,
            price: 199,
            subtotal: 199,
          },
        ],
      },
    },
  });

  console.log("Synapse multi-role demo data seeded successfully with multiple customers, suppliers, and manufacturers.");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
