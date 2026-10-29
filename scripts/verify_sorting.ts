type SortOption = "recommended" | "price_asc" | "price_desc";

type InventoryItem = {
  id: string;
  quantity: number;
  price: number;
  distance: number;
  retailer: {
    id: string;
    name: string;
    address: string;
  };
};

function sortRetailers(
  inventory: InventoryItem[],
  sortBy: SortOption,
  nearestDistance: boolean
): InventoryItem[] {
  const applyPrimarySort = (a: InventoryItem, b: InventoryItem) => {
    if (sortBy === "price_asc") {
      return a.price - b.price;
    }
    if (sortBy === "price_desc") {
      return b.price - a.price;
    }
    // "recommended": Default Synapse search ordering (in-stock first, then quantity descending)
    if (a.quantity > 0 && b.quantity === 0) return -1;
    if (a.quantity === 0 && b.quantity > 0) return 1;
    return b.quantity - a.quantity;
  };

  return [...inventory].sort((a, b) => {
    if (nearestDistance) {
      const distA = a.distance ?? 999;
      const distB = b.distance ?? 999;
      if (distA !== distB) {
        return distA - distB;
      }
      return applyPrimarySort(a, b);
    }
    return applyPrimarySort(a, b);
  });
}

async function verifySorting() {
  console.log("=== VERIFYING DUAL-AXIS CUSTOMER SEARCH SORTING (6 COMBINATIONS) ===");
  const res = await fetch("http://localhost:3000/api/search?q=USB-C");
  if (!res.ok) {
    throw new Error(`Failed to fetch search: ${res.statusText}`);
  }
  const products = await res.json();
  const usbC = products.find((p: any) => p.name.includes("USB-C"));
  if (!usbC) {
    throw new Error("USB-C Cable not found in search results");
  }

  console.log(`\nProduct: ${usbC.name}`);
  console.log("Retailers reporting inventory:", usbC.inventory.length);

  // --- Combination A: Recommended + Distance OFF ---
  console.log("\n[Combination A] Recommended + Distance OFF:");
  const combA = sortRetailers(usbC.inventory, "recommended", false);
  combA.forEach((inv, idx) => {
    console.log(`  ${idx + 1}. ${inv.retailer.name} - ₹${inv.price} - ${inv.quantity} in stock - ${inv.distance} km away`);
  });
  if (combA[0].retailer.name !== "Sharma Electronics" || combA[0].quantity !== 12) {
    throw new Error(`Comb A failure: expected Sharma Electronics first, got ${combA[0].retailer.name}`);
  }
  console.log("✓ Combination A verified: Sharma Electronics (12 stock) is first.");

  // --- Combination B: Recommended + Distance ON ---
  console.log("\n[Combination B] Recommended + Distance ON:");
  const combB = sortRetailers(usbC.inventory, "recommended", true);
  combB.forEach((inv, idx) => {
    console.log(`  ${idx + 1}. ${inv.retailer.name} - ₹${inv.price} - ${inv.quantity} in stock - ${inv.distance} km away`);
  });
  if (combB[0].retailer.name !== "Mobile World" || combB[0].distance !== 0.8) {
    throw new Error(`Comb B failure: expected Mobile World (0.8 km) first, got ${combB[0].retailer.name}`);
  }
  if (combB[1].retailer.name !== "Sharma Electronics" || combB[1].distance !== 1.4) {
    throw new Error(`Comb B failure: expected Sharma Electronics (1.4 km) second, got ${combB[1].retailer.name}`);
  }
  console.log("✓ Combination B verified: Mobile World (0.8 km) is first. Result order changed from Comb A.");

  // --- Combination C: Price Low → High + Distance OFF ---
  console.log("\n[Combination C] Price Low → High + Distance OFF:");
  const combC = sortRetailers(usbC.inventory, "price_asc", false);
  combC.forEach((inv, idx) => {
    console.log(`  ${idx + 1}. ${inv.retailer.name} - ₹${inv.price} - ${inv.quantity} in stock - ${inv.distance} km away`);
  });
  if (combC[0].retailer.name !== "Mobile World" || combC[0].price !== 279) {
    throw new Error(`Comb C failure: expected Mobile World at ₹279 first, got ${combC[0].retailer.name}`);
  }
  const lastC = combC[combC.length - 1];
  if (lastC.retailer.name !== "Latur General Store" || lastC.price !== 310) {
    throw new Error(`Comb C failure: expected Latur General Store at ₹310 last, got ${lastC.retailer.name}`);
  }
  console.log("✓ Combination C verified: lowest price ₹279 first, highest price ₹310 last.");

  // --- Combination D: Price Low → High + Distance ON ---
  console.log("\n[Combination D] Price Low → High + Distance ON:");
  const combD = sortRetailers(usbC.inventory, "price_asc", true);
  combD.forEach((inv, idx) => {
    console.log(`  ${idx + 1}. ${inv.retailer.name} - ₹${inv.price} - ${inv.quantity} in stock - ${inv.distance} km away`);
  });
  if (combD[0].retailer.name !== "Mobile World" || combD[0].distance !== 0.8) {
    throw new Error(`Comb D failure: expected Mobile World (0.8 km) first, got ${combD[0].retailer.name}`);
  }
  // In Comb C, Sai (3.5 km) was before Latur (2.1 km). In Comb D, Latur (2.1 km) is before Sai (3.5 km)
  if (combD[2].retailer.name !== "Latur General Store" || combD[3].retailer.name !== "Sai Computer & Mobile") {
    throw new Error(`Comb D failure: expected Latur (2.1 km) before Sai (3.5 km)`);
  }
  console.log("✓ Combination D verified: nearest distance sorted first. Result order changed from Comb C.");

  // --- Combination E: Price High → Low + Distance OFF ---
  console.log("\n[Combination E] Price High → Low + Distance OFF:");
  const combE = sortRetailers(usbC.inventory, "price_desc", false);
  combE.forEach((inv, idx) => {
    console.log(`  ${idx + 1}. ${inv.retailer.name} - ₹${inv.price} - ${inv.quantity} in stock - ${inv.distance} km away`);
  });
  if (combE[0].retailer.name !== "Latur General Store" || combE[0].price !== 310) {
    throw new Error(`Comb E failure: expected Latur General Store at ₹310 first, got ${combE[0].retailer.name}`);
  }
  const lastE = combE[combE.length - 1];
  if (lastE.retailer.name !== "Mobile World" || lastE.price !== 279) {
    throw new Error(`Comb E failure: expected Mobile World at ₹279 last, got ${lastE.retailer.name}`);
  }
  console.log("✓ Combination E verified: highest price ₹310 first, lowest price ₹279 last.");

  // --- Combination F: Price High → Low + Distance ON ---
  console.log("\n[Combination F] Price High → Low + Distance ON:");
  const combF = sortRetailers(usbC.inventory, "price_desc", true);
  combF.forEach((inv, idx) => {
    console.log(`  ${idx + 1}. ${inv.retailer.name} - ₹${inv.price} - ${inv.quantity} in stock - ${inv.distance} km away`);
  });
  if (combF[0].retailer.name !== "Mobile World" || combF[0].distance !== 0.8) {
    throw new Error(`Comb F failure: expected Mobile World (0.8 km) first, got ${combF[0].retailer.name}`);
  }
  console.log("✓ Combination F verified: Mobile World (0.8 km) is first. Result order changed from Comb E.");

  console.log("\n==================================================");
  console.log("ALL 6 DUAL-AXIS SORTING COMBINATIONS (A-F) PASSED!");
  console.log("==================================================");
}

verifySorting().catch((err) => {
  console.error(err);
  process.exit(1);
});
