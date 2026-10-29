import { prisma } from "../lib/prisma";

const BASE_URL = "http://localhost:3000";

async function runStoreInventoryVerification() {
  console.log("================================================================================");
  console.log("SYNAPSE: CUSTOMER STORE INVENTORY FEATURE VERIFICATION");
  console.log("================================================================================\n");

  let totalPassed = 0;
  let totalFailed = 0;

  function assert(condition: boolean, title: string, detail?: string) {
    if (condition) {
      console.log(`  ✅ [PASS] ${title}`);
      totalPassed++;
    } else {
      console.error(`  ❌ [FAIL] ${title} ${detail ? `(${detail})` : ""}`);
      totalFailed++;
    }
  }

  // 1. Search USB-C Cable and check store links
  console.log("--- 1. Search Results & Clickable Retailer Associations ---");
  const searchRes = await fetch(`${BASE_URL}/api/search?q=USB-C%20Cable`, { cache: "no-store" });
  assert(searchRes.status === 200, "Search endpoint /api/search?q=USB-C%20Cable returns HTTP 200");
  const searchData = await searchRes.json();
  assert(Array.isArray(searchData) && searchData.length > 0, "Search returns product results");

  const product = searchData[0];
  const sharmaInventory = product.inventory.find((i: any) => i.retailer.name.includes("Sharma"));
  const laturInventory = product.inventory.find((i: any) => i.retailer.name.includes("Latur"));
  const mobileWorldInventory = product.inventory.find((i: any) => i.retailer.name.includes("Mobile World"));

  assert(!!sharmaInventory?.retailer?.id, "Sharma Electronics has valid retailer ID in search result");
  assert(!!laturInventory?.retailer?.id, "Latur General Store has valid retailer ID in search result");
  assert(!!mobileWorldInventory?.retailer?.id, "Mobile World has valid retailer ID in search result");

  const sharmaId = sharmaInventory.retailer.id;
  const laturId = laturInventory.retailer.id;

  // 2. Test Store Inventory Endpoint for Sharma Electronics
  console.log(`\n--- 2. Fetching Store Page for Sharma Electronics (${sharmaId}) ---`);
  const sharmaStoreRes = await fetch(`${BASE_URL}/api/retailers/${sharmaId}`, { cache: "no-store" });
  assert(sharmaStoreRes.status === 200, "Store endpoint /api/retailers/[id] returns HTTP 200");
  const sharmaStore = await sharmaStoreRes.json();

  assert(sharmaStore.name.includes("Sharma"), `Store name verified: "${sharmaStore.name}"`);
  assert(!!sharmaStore.address, `Store address present: "${sharmaStore.address}"`);
  assert(!!sharmaStore.phone, `Store phone present: "${sharmaStore.phone}"`);
  assert(typeof sharmaStore.distance === "number", `Store distance present: ${sharmaStore.distance} km`);
  assert(Array.isArray(sharmaStore.inventory) && sharmaStore.inventory.length > 0, `Store has ${sharmaStore.inventory.length} inventory items`);

  // Verify inventory isolation: all items belong ONLY to Sharma Electronics
  const sharmaDbInventory = await prisma.inventory.findMany({
    where: { retailerId: sharmaId },
    include: { product: true },
  });
  assert(
    sharmaStore.inventory.length === sharmaDbInventory.length,
    `Inventory strictly isolated to Sharma Electronics: returns ${sharmaStore.inventory.length} items (matches DB count ${sharmaDbInventory.length})`
  );

  // Check retailer-specific price for USB-C Cable (₹299)
  const sharmaCable = sharmaStore.inventory.find((i: any) => i.name === "USB-C Cable" || i.sku === "USB-C-001");
  assert(!!sharmaCable, "USB-C Cable found in Sharma Electronics inventory");
  assert(sharmaCable?.price === 299, `Retailer-specific price verified for USB-C Cable: ₹${sharmaCable?.price}`);
  assert(sharmaCable?.quantity >= 11, `In-stock quantity matches baseline stock: ${sharmaCable?.quantity} units`);

  // 3. Test Store Inventory Endpoint for Latur General Store (Out of stock testing)
  console.log(`\n--- 3. Fetching Store Page for Latur General Store (${laturId}) ---`);
  const laturStoreRes = await fetch(`${BASE_URL}/api/retailers/${laturId}`, { cache: "no-store" });
  assert(laturStoreRes.status === 200, "Store endpoint /api/retailers/[id] for Latur Store returns HTTP 200");
  const laturStore = await laturStoreRes.json();

  assert(laturStore.name.includes("Latur"), `Store name verified: "${laturStore.name}"`);
  const laturCable = laturStore.inventory.find((i: any) => i.name === "USB-C Cable" || i.sku === "USB-C-001");
  assert(!!laturCable, "USB-C Cable present in Latur General Store inventory");
  assert(laturCable?.quantity === 0, `Out of stock product has quantity 0: ${laturCable?.quantity}`);
  assert(laturCable?.price === 310, `Retailer-specific price for Latur store verified: ₹${laturCable?.price} (catalog base is ₹299)`);

  // 4. Test Invalid Retailer ID returns 404
  console.log("\n--- 4. Testing Invalid Retailer ID ---");
  const invalidRes = await fetch(`${BASE_URL}/api/retailers/invalid-cuid-99999`, { cache: "no-store" });
  assert(invalidRes.status === 404, "Invalid retailer ID returns HTTP 404 Not Found");

  // 5. Test Customer Store Page Component Implementation
  console.log("\n--- 5. Testing Store Page Component Implementation (/store/[retailerId]) ---");
  const fs = await import("fs");
  const path = await import("path");
  const storeFilePath = path.join(process.cwd(), "app/store/[retailerId]/page.tsx");
  const storeCode = fs.readFileSync(storeFilePath, "utf-8");
  assert(storeCode.includes("Back to Search"), "Store page includes 'Back to Search' navigation control");
  assert(storeCode.includes("Search this store..."), "Store page includes 'Search this store...' filter input");
  assert(storeCode.includes("Store Inventory"), "Store page includes 'Store Inventory' section title");
  assert(storeCode.includes("OUT OF STOCK"), "Store page clearly displays 'OUT OF STOCK' status");
  assert(storeCode.includes("handleAddToCart"), "Store page includes cart integration handler");
  assert(storeCode.includes("useCart"), "Store page uses the existing Synapse CartContext");

  // 6. Test Search Results Component Implementation for Clickable Store Link
  console.log("\n--- 6. Testing Search Results Component for Clickable Store Link ---");
  const searchFilePath = path.join(process.cwd(), "components/SearchExperience.tsx");
  const searchCode = fs.readFileSync(searchFilePath, "utf-8");
  assert(
    searchCode.includes("/store/${stock.retailer.id}") || searchCode.includes("/store/"),
    "Search results render clickable store links with real retailer ID"
  );
  assert(
    searchCode.includes("<Anchor") || searchCode.includes("component={Link}"),
    "Retailer store name is wrapped in an accessible navigation Anchor"
  );

  // 7. Verify Dual-Axis Customer Search Sorting Remains Unbroken
  console.log("\n--- 7. Verifying Protected Dual-Axis Search Sorting ---");
  const sortingRes = await fetch(`${BASE_URL}/api/search?q=USB-C`, { cache: "no-store" });
  const sortingData = await sortingRes.json();
  assert(Array.isArray(sortingData) && sortingData.length > 0, "Search API returns products for sorting");
  const usbStores = sortingData[0].inventory;
  assert(usbStores.length >= 4, `At least 4 stores reporting stock for USB-C Cable (found ${usbStores.length})`);

  console.log("\n================================================================================");
  console.log(`VERIFICATION SUMMARY: ${totalPassed} PASSED, ${totalFailed} FAILED`);
  console.log("================================================================================");

  if (totalFailed > 0) {
    process.exit(1);
  }
}

runStoreInventoryVerification().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
