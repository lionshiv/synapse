"use client";

import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Card,
  Container,
  Divider,
  Group,
  Loader,
  NumberInput,
  Paper,
  SegmentedControl,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { useCart } from "@/lib/cart-context";

type DemandInfo = {
  totalSales: number;
  level: "HIGH" | "MEDIUM" | "LOW" | "NONE";
  label: string;
  badgeColor: string;
  description: string;
};

type StoreProduct = {
  id: string;
  name: string;
  category: string;
  description: string;
  sku: string;
  price: string;
  basePrice?: string;
};

type StoreInventoryItem = {
  id: string;
  productId: string;
  name: string;
  category: string;
  description: string;
  sku: string;
  quantity: number;
  price: number;
  basePrice: number;
  isRetailerPrice: boolean;
  demand?: DemandInfo | null;
  product: StoreProduct;
};

type Store = {
  id: string;
  name: string;
  category?: string;
  address: string;
  phone: string;
  distance?: number;
  latitude?: number;
  longitude?: number;
  inventory: StoreInventoryItem[];
};

export default function StorePage() {
  const params = useParams();
  const retailerId = params?.retailerId as string;
  const searchParams = useSearchParams();
  const highlightedProductId = searchParams.get("product");
  const router = useRouter();

  const { addItem, items, retailer: cartRetailer } = useCart();

  const [searchTerm, setSearchTerm] = useState("");
  const [availabilityFilter, setAvailabilityFilter] = useState<string>("ALL");
  const [quantities, setQuantities] = useState<Record<string, number>>({});

  // Poll store inventory every 3s to keep live stock on store page
  const storeQuery = useQuery<Store>({
    queryKey: ["store", retailerId],
    queryFn: async () => {
      const response = await fetch(`/api/retailers/${retailerId}`);
      if (!response.ok) throw new Error("Store unavailable or not found.");
      return response.json();
    },
    refetchInterval: 3000,
  });

  const store = storeQuery.data;

  // Track quantities per item
  const getItemQuantity = (productId: string) => quantities[productId] || 1;
  const setItemQuantity = (productId: string, val: number) => {
    setQuantities((prev) => ({ ...prev, [productId]: Math.max(1, val) }));
  };

  // Add to cart handler
  const handleAddToCart = (item: StoreInventoryItem) => {
    if (!store) return;
    const qty = getItemQuantity(item.productId);
    addItem(
      {
        id: store.id,
        name: store.name,
        address: store.address,
        phone: store.phone,
      },
      {
        productId: item.productId,
        name: item.name,
        price: item.price,
        availableStock: item.quantity,
      },
      qty
    );
  };

  // Filter items based on search and availability
  const filteredInventory = useMemo(() => {
    if (!store?.inventory) return [];
    return store.inventory.filter((item) => {
      // Availability filter
      if (availabilityFilter === "IN_STOCK" && item.quantity <= 0) return false;
      if (availabilityFilter === "OUT_OF_STOCK" && item.quantity > 0) return false;

      // Text search
      if (!searchTerm.trim()) return true;
      const q = searchTerm.toLowerCase();
      return (
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.sku.toLowerCase().includes(q)
      );
    });
  }, [store?.inventory, searchTerm, availabilityFilter]);

  const inStockCount = useMemo(
    () => store?.inventory.filter((i) => i.quantity > 0).length || 0,
    [store?.inventory]
  );
  const outOfStockCount = useMemo(
    () => store?.inventory.filter((i) => i.quantity === 0).length || 0,
    [store?.inventory]
  );

  const isCurrentStoreInCart = cartRetailer?.id === retailerId;

  if (storeQuery.isLoading) {
    return (
      <Container size="md" py={80}>
        <Group justify="center">
          <Loader color="violet" size="lg" />
        </Group>
      </Container>
    );
  }

  if (storeQuery.isError || !store) {
    return (
      <Container size="md" py={60}>
        <Stack gap="md">
          <Button
            component={Link}
            href="/search"
            variant="subtle"
            color="violet"
            size="sm"
            w="fit-content"
          >
            ← Back to Search
          </Button>
          <Alert color="red" radius="md" title="Store Not Found">
            The requested retailer store could not be found or is currently unavailable.
          </Alert>
        </Stack>
      </Container>
    );
  }

  return (
    <Container size="lg" py="xl">
      <Stack gap="xl">
        {/* Navigation & Back button */}
        <Group justify="space-between" align="center">
          <Button
            component={Link}
            href="/search"
            variant="subtle"
            color="violet"
            size="sm"
          >
            ← Back to Search
          </Button>

          <Badge color="violet" variant="light" size="md">
            Customer Store View
          </Badge>
        </Group>

        {/* Store Header Banner */}
        <Paper withBorder shadow="sm" radius="md" p="lg" bg="white">
          <Stack gap="xs">
            <Group justify="space-between" align="flex-start" wrap="wrap">
              <div>
                <Group gap="xs" align="center" wrap="wrap">
                  <Title order={1} size="28px" fw={800} c="dark.9">
                    {store.name}
                  </Title>
                  <Badge color="violet" variant="light" size="sm">
                    {store.category || "Retail Store"}
                  </Badge>
                  {typeof store.distance === "number" && (
                    <Badge color="teal" variant="outline" size="sm">
                      📍 {store.distance} km away (Demo)
                    </Badge>
                  )}
                  <Badge color="green" variant="filled" size="sm">
                    🟢 Open for In-Store Pick-up
                  </Badge>
                </Group>

                <Text size="sm" c="dimmed" mt={4}>
                  {store.address} • Tel: {store.phone}
                </Text>
              </div>

              {isCurrentStoreInCart && items.length > 0 && (
                <Button
                  component={Link}
                  href="/cart"
                  color="violet"
                  variant="light"
                  size="xs"
                >
                  View Cart ({items.reduce((s, i) => s + i.quantity, 0)} items from this store) →
                </Button>
              )}
            </Group>
          </Stack>
        </Paper>

        {/* Store Search & Filtering Controls */}
        <Paper withBorder shadow="xs" radius="md" p="md" bg="white">
          <Stack gap="sm">
            <Group justify="space-between" align="center" wrap="wrap">
              <TextInput
                placeholder="Search this store..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.currentTarget.value)}
                style={{ flex: 1, minWidth: 260 }}
                size="sm"
                leftSection={
                  <Text size="xs" c="dimmed">
                    🔍
                  </Text>
                }
              />

              <SegmentedControl
                value={availabilityFilter}
                onChange={setAvailabilityFilter}
                size="sm"
                color="violet"
                data={[
                  { label: `All (${store.inventory.length})`, value: "ALL" },
                  { label: `In Stock (${inStockCount})`, value: "IN_STOCK" },
                  { label: `Out of Stock (${outOfStockCount})`, value: "OUT_OF_STOCK" },
                ]}
              />
            </Group>
          </Stack>
        </Paper>

        {/* Store Inventory Section */}
        <div>
          <Group justify="space-between" align="center" mb="md">
            <div>
              <Title order={2} size="22px" fw={700} c="dark.9">
                Store Inventory
              </Title>
              <Text size="xs" c="dimmed">
                Showing {filteredInventory.length} product{filteredInventory.length === 1 ? "" : "s"} available at {store.name}
              </Text>
            </div>

            {searchTerm && (
              <Button
                variant="subtle"
                color="gray"
                size="xs"
                onClick={() => setSearchTerm("")}
              >
                Clear Search
              </Button>
            )}
          </Group>

          {filteredInventory.length === 0 ? (
            <Alert color="gray" radius="md" title="No Products Found">
              {searchTerm
                ? `No products matching "${searchTerm}" found in this store.`
                : "No products currently available under the selected filter."}
            </Alert>
          ) : (
            <SimpleGrid cols={{ base: 1, sm: 2, md: 3 }} spacing="md">
              {filteredInventory.map((item) => {
                const isHighlighted = highlightedProductId === item.productId;
                const inCartItem = isCurrentStoreInCart
                  ? items.find((i) => i.productId === item.productId)
                  : null;
                const cartQty = inCartItem?.quantity ?? 0;
                const qtyVal = getItemQuantity(item.productId);
                const isOutOfStock = item.quantity <= 0;

                return (
                  <Card
                    key={item.id}
                    withBorder
                    shadow={isHighlighted ? "md" : "xs"}
                    radius="md"
                    p="md"
                    style={{
                      borderColor: isHighlighted ? "#7950F2" : undefined,
                      borderWidth: isHighlighted ? "2px" : undefined,
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "space-between",
                    }}
                  >
                    <Stack gap="xs">
                      {/* Top Badges */}
                      <Group justify="space-between" align="flex-start">
                        <Badge size="xs" color="gray" variant="light">
                          {item.category || "General"}
                        </Badge>

                        {isHighlighted && (
                          <Badge size="xs" color="violet" variant="filled">
                            Searched Item
                          </Badge>
                        )}
                      </Group>

                      {/* Product Title & Description */}
                      <div>
                        <Text fw={700} size="md" c="dark.9" lineClamp={2}>
                          {item.name}
                        </Text>
                        <Text size="xs" c="dimmed" lineClamp={2} mt={2}>
                          {item.description}
                        </Text>
                      </div>

                      {/* Demand Signal & Stock Badges */}
                      <Group gap="xs" wrap="wrap" mt={4}>
                        {isOutOfStock ? (
                          <Badge color="red" variant="light" size="sm">
                            OUT OF STOCK
                          </Badge>
                        ) : (
                          <Badge
                            color={item.quantity <= 5 ? "orange" : "green"}
                            variant="filled"
                            size="sm"
                          >
                            {item.quantity} in stock
                          </Badge>
                        )}

                        {item.demand && item.demand.level !== "NONE" && (
                          <Badge
                            color={item.demand.badgeColor}
                            variant="light"
                            size="xs"
                          >
                            {item.demand.label}
                          </Badge>
                        )}

                        {cartQty > 0 && (
                          <Badge color="violet" variant="outline" size="xs">
                            In Cart: {cartQty}
                          </Badge>
                        )}
                      </Group>
                    </Stack>

                    {/* Price & Action Footer */}
                    <div style={{ marginTop: "16px" }}>
                      <Divider mb="xs" />
                      <Group justify="space-between" align="center" mb="xs">
                        <div>
                          <Text fw={800} size="xl" c="violet">
                            ₹{item.price.toFixed(2)}
                          </Text>
                          {item.isRetailerPrice && (
                            <Text size="10px" c="dimmed">
                              Store Specific Price
                            </Text>
                          )}
                        </div>

                        {!isOutOfStock && (
                          <NumberInput
                            size="xs"
                            w={80}
                            min={1}
                            max={item.quantity}
                            value={qtyVal}
                            onChange={(val) =>
                              setItemQuantity(item.productId, typeof val === "number" ? val : 1)
                            }
                          />
                        )}
                      </Group>

                      {isOutOfStock ? (
                        <Button
                          fullWidth
                          size="sm"
                          variant="default"
                          disabled
                          radius="md"
                        >
                          OUT OF STOCK
                        </Button>
                      ) : (
                        <Button
                          fullWidth
                          size="sm"
                          color="violet"
                          style={{ backgroundColor: "#6B21A8" }}
                          radius="md"
                          onClick={() => handleAddToCart(item)}
                        >
                          Add to Cart
                        </Button>
                      )}
                    </div>
                  </Card>
                );
              })}
            </SimpleGrid>
          )}
        </div>
      </Stack>
    </Container>
  );
}
