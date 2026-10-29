"use client";

import {
  Alert,
  Anchor,
  Badge,
  Button,
  Card,
  Container,
  Group,
  Loader,
  Select,
  Stack,
  Switch,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useMemo, useState } from "react";
import { useCart } from "@/lib/cart-context";

type RetailerInfo = {
  id: string;
  name: string;
  address: string;
};

type InventoryItem = {
  id: string;
  quantity: number;
  price: number;
  distance: number;
  retailer: RetailerInfo;
};

type DemandInfo = {
  totalSales: number;
  level: "HIGH" | "MEDIUM" | "LOW" | "NONE";
  label: string;
  badgeColor: string;
  description: string;
};

type Product = {
  id: string;
  name: string;
  description: string;
  price: string;
  inventory: InventoryItem[];
  demand?: DemandInfo;
};

type SortOption = "recommended" | "price_asc" | "price_desc";

async function getSearch(query: string): Promise<Product[]> {
  const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
  if (!response.ok) throw new Error("Could not load products.");
  return response.json();
}

export function SearchExperience() {
  const [term, setTerm] = useState("USB-C Cable");
  const [submitted, setSubmitted] = useState("USB-C Cable");
  const [sortBy, setSortBy] = useState<SortOption>("recommended");
  const [nearestDistance, setNearestDistance] = useState<boolean>(false);
  const { addItem } = useCart();

  // Keep customer inventory live via 3-second React Query polling
  const result = useQuery({
    queryKey: ["search", submitted],
    queryFn: () => getSearch(submitted),
    enabled: submitted.length > 0,
    refetchInterval: 3000,
  });

  return (
    <Container size="md" py="xl">
      <Stack gap="lg">
        {/* Header */}
        <Group justify="space-between" align="flex-start" wrap="wrap">
          <div>
            <Text c="violet" fw={800} size="sm">
              SYNAPSE DISCOVERY
            </Text>
            <Title order={1} fw={800} size="32px" c="dark.9" style={{ letterSpacing: "-0.5px" }}>
              Local products.
              <br />
              Nearby stores.
            </Title>
          </div>
          <Badge color="violet" variant="light">
            Customer Demo • Live Stock
          </Badge>
        </Group>

        <Text c="dimmed" size="sm">
          Search products across local retailers. Live inventory and retailer-specific prices update automatically.
        </Text>

        {/* Search Bar */}
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setSubmitted(term.trim());
          }}
        >
          <Group align="end" gap="sm">
            <TextInput
              value={term}
              onChange={(event) => setTerm(event.currentTarget.value)}
              label="What are you looking for?"
              placeholder="e.g. USB-C Cable, Mouse, Keyboard"
              style={{ flex: 1 }}
              radius="md"
              size="md"
            />
            <Button
              type="submit"
              color="violet"
              size="md"
              radius="md"
              style={{ backgroundColor: "#6B21A8" }}
            >
              Search
            </Button>
          </Group>
        </form>

        {result.isLoading && (
          <Group justify="center" py="md">
            <Loader color="violet" />
          </Group>
        )}

        {result.isError && (
          <Alert color="red" radius="md">
            Unable to search. Please verify the database connection.
          </Alert>
        )}

        {result.isSuccess && result.data?.length === 0 && (
          <Alert color="gray" radius="md">
            No nearby stores currently have this product in stock.
          </Alert>
        )}

        {/* Product Results */}
        {result.data?.map((product) => {
          // Calculate lowest price among available retailer stocks
          const validPrices = product.inventory
            .map((item) => item.price)
            .filter((p) => typeof p === "number" && !isNaN(p));
          const minPrice = validPrices.length > 0 ? Math.min(...validPrices) : null;

          // Primary sort logic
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

          // Apply Primary Sort + Independent Distance: Nearest Toggle
          const sortedInventory = [...product.inventory].sort((a, b) => {
            if (nearestDistance) {
              // When Distance: Nearest is ON, sort resulting retailers by nearest distance first
              const distA = a.distance ?? 999;
              const distB = b.distance ?? 999;
              if (distA !== distB) {
                return distA - distB;
              }
              // Secondary ordering for tied distances: apply the selected primary sort
              return applyPrimarySort(a, b);
            }

            // When Distance: Nearest is OFF, distance sorting is not applied
            return applyPrimarySort(a, b);
          });

          return (
            <Card key={product.id} withBorder shadow="xs" radius="md" p="lg" bg="white">
              <Stack gap="md">
                {/* Product Summary Header */}
                <Group justify="space-between" align="baseline" wrap="wrap">
                  <Group gap="xs" align="center" wrap="wrap">
                    <Title order={2} size="22px" fw={700}>
                      {product.name}
                    </Title>
                    {product.demand && product.demand.level !== "NONE" && (
                      <Badge color={product.demand.badgeColor} variant="light" size="sm">
                        {product.demand.label} ({product.demand.totalSales} sold)
                      </Badge>
                    )}
                  </Group>

                  <Text size="xs" c="dimmed">
                    Base catalog: ₹{Number(product.price).toFixed(2)}
                  </Text>
                </Group>

                <Text size="sm" c="dimmed">
                  {product.description}
                </Text>

                {product.demand && product.demand.level !== "NONE" && (
                  <Text size="11px" c="dimmed" fs="italic">
                    Demand Signal: {product.demand.description}
                  </Text>
                )}

                {/* Sort Control Row */}
                <Group justify="space-between" align="center" mt="xs" wrap="wrap" gap="sm">
                  <Text fw={700} size="xs" c="dimmed">
                    AVAILABLE AT NEARBY STORES ({sortedInventory.length}):
                  </Text>

                  <Group gap="md" align="center" wrap="wrap">
                    <Select
                      size="xs"
                      radius="md"
                      value={sortBy}
                      allowDeselect={false}
                      onChange={(val) => setSortBy((val as SortOption) || "recommended")}
                      data={[
                        { value: "recommended", label: "Recommended" },
                        { value: "price_asc", label: "Price: Low to High" },
                        { value: "price_desc", label: "Price: High to Low" },
                      ]}
                      w={180}
                      aria-label="Sort by"
                    />

                    <Switch
                      size="sm"
                      color="violet"
                      checked={nearestDistance}
                      onChange={(event) => setNearestDistance(event.currentTarget.checked)}
                      label={<Text size="xs" fw={600}>Distance: Nearest</Text>}
                    />
                  </Group>
                </Group>

                {/* Vertical Retailer Cards List */}
                <Stack gap="sm">
                  {sortedInventory.map((stock) => {
                    const isLowestPrice =
                      minPrice !== null &&
                      stock.price === minPrice &&
                      product.inventory.length > 1;

                    return (
                      <Card
                        key={stock.retailer.id}
                        withBorder
                        radius="md"
                        p="md"
                        bg="gray.0"
                        style={{ borderColor: isLowestPrice ? "#38D9A9" : undefined }}
                      >
                        <Group justify="space-between" align="center" wrap="wrap">
                          {/* Store Info */}
                          <div>
                            <Group gap="xs" align="center">
                              <Anchor
                                component={Link}
                                href={`/store/${stock.retailer.id}?product=${product.id}`}
                                fw={700}
                                size="md"
                                c="dark.9"
                                underline="hover"
                                style={{
                                  textDecoration: "none",
                                  cursor: "pointer",
                                }}
                              >
                                {stock.retailer.name}
                              </Anchor>
                              {isLowestPrice && (
                                <Badge color="teal" variant="filled" size="xs">
                                  Lowest Price
                                </Badge>
                              )}
                            </Group>

                            <Text size="xs" c="dimmed" mt={2}>
                              {stock.retailer.address} • {stock.distance} km away (Demo)
                            </Text>

                            <Group gap="xs" mt={6}>
                              {stock.quantity > 0 ? (
                                <Badge
                                  color={stock.quantity <= 5 ? "orange" : "green"}
                                  variant="filled"
                                  size="sm"
                                >
                                  {stock.quantity} in stock
                                </Badge>
                              ) : (
                                <Badge color="red" variant="light" size="sm">
                                  Out of stock
                                </Badge>
                              )}

                              {product.demand && product.demand.level !== "NONE" && (
                                <Badge color={product.demand.badgeColor} variant="light" size="xs">
                                  {product.demand.label}
                                </Badge>
                              )}
                            </Group>
                          </div>

                          {/* Price & Action */}
                          <Stack align="flex-end" gap="xs">
                            <Text fw={800} size="xl" c="violet">
                              ₹{stock.price.toFixed(2)}
                            </Text>

                            <Group gap="xs">
                              {stock.quantity > 0 ? (
                                <Button
                                  size="xs"
                                  color="violet"
                                  style={{ backgroundColor: "#6B21A8" }}
                                  radius="md"
                                  onClick={() => {
                                    addItem(
                                      {
                                        id: stock.retailer.id,
                                        name: stock.retailer.name,
                                        address: stock.retailer.address,
                                      },
                                      {
                                        productId: product.id,
                                        name: product.name,
                                        price: stock.price,
                                        availableStock: stock.quantity,
                                      },
                                      1
                                    );
                                  }}
                                >
                                  Add to Cart
                                </Button>
                              ) : (
                                <Button size="xs" variant="default" disabled radius="md">
                                  Out of Stock
                                </Button>
                              )}

                              <Button
                                component={Link}
                                href={`/store/${stock.retailer.id}?product=${product.id}`}
                                size="xs"
                                variant="light"
                                color="violet"
                                radius="md"
                              >
                                Store
                              </Button>
                            </Group>
                          </Stack>
                        </Group>
                      </Card>
                    );
                  })}
                </Stack>
              </Stack>
            </Card>
          );
        })}
      </Stack>
    </Container>
  );
}
