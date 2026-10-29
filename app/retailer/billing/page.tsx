"use client";

import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Card,
  Container,
  Group,
  Loader,
  NumberInput,
  Select,
  SimpleGrid,
  Stack,
  Table,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";

type Product = {
  id: string;
  name: string;
  price: string;
  sku: string;
  category?: string;
};

type StagedItem = {
  productId: string;
  name: string;
  sku: string;
  price: number;
  quantity: number;
};

export default function BillingPage() {
  const client = useQueryClient();

  // Form State matching Reference Screenshot
  const [customerName, setCustomerName] = useState("");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState<number>(1);
  const [paymentStatus, setPaymentStatus] = useState<string>("Paid");

  // Multi-item staging list (preserves multi-item billing capability)
  const [stagedItems, setStagedItems] = useState<StagedItem[]>([]);

  // Fetch Authenticated Session
  const authQuery = useQuery({
    queryKey: ["auth_me"],
    queryFn: async () => {
      const res = await fetch("/api/auth/me");
      if (!res.ok) return { user: null };
      return res.json();
    },
  });

  const currentUser = authQuery.data?.user;
  const retailerId = currentUser?.retailerId;

  // Fetch Products Catalog
  const productsQuery = useQuery<Product[]>({
    queryKey: ["products"],
    queryFn: async () => {
      const res = await fetch("/api/products");
      if (!res.ok) throw new Error("Failed to load products");
      return res.json();
    },
  });

  const products = productsQuery.data ?? [];

  // Filter products based on search input
  const filteredProducts = useMemo(() => {
    if (!searchQuery.trim()) return products;
    const q = searchQuery.toLowerCase().trim();
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        (p.category && p.category.toLowerCase().includes(q))
    );
  }, [products, searchQuery]);

  // Options for Product Select
  const productSelectOptions = useMemo(() => {
    return filteredProducts.map((p) => ({
      value: p.id,
      label: `${p.name} - ₹${p.price}`,
    }));
  }, [filteredProducts]);

  // Selected product object
  const currentSelectedProduct = useMemo(() => {
    return products.find((p) => p.id === selectedProductId) ?? null;
  }, [products, selectedProductId]);

  // Save Bill Mutation
  const saveMutation = useMutation({
    mutationFn: async (itemsToSave: { productId: string; quantity: number }[]) => {
      if (!retailerId) throw new Error("Retailer session not found.");

      const response = await fetch("/api/bills", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          retailerId,
          items: itemsToSave,
          customerName: customerName.trim() || undefined,
          paymentStatus,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Failed to save bill.");
      }
      return data;
    },
    onSuccess: (bill) => {
      // Invalidate relevant React Query caches
      client.invalidateQueries({ queryKey: ["search"] });
      client.invalidateQueries({ queryKey: ["inventory"] });
      client.invalidateQueries({ queryKey: ["demand"] });
      client.invalidateQueries({ queryKey: ["bills"] });

      notifications.show({
        color: "green",
        title: "Bill Saved Successfully",
        message: `Bill ${bill.billNumber} saved (${paymentStatus}). Stock deducted in PostgreSQL.`,
      });

      // Reset form
      setStagedItems([]);
      setSelectedProductId(null);
      setQuantity(1);
      setSearchQuery("");
      setCustomerName("");
      setPaymentStatus("Paid");
    },
    onError: (error: Error) => {
      notifications.show({
        color: "red",
        title: "Billing Error",
        message: error.message,
      });
    },
  });

  // Add current product to staged items list
  const handleStageItem = () => {
    if (!currentSelectedProduct) {
      notifications.show({
        color: "orange",
        title: "Select a Product",
        message: "Please choose a product before adding to the bill.",
      });
      return;
    }

    const qty = typeof quantity === "number" && quantity > 0 ? quantity : 1;

    setStagedItems((prev) => {
      const existing = prev.find((item) => item.productId === currentSelectedProduct.id);
      if (existing) {
        return prev.map((item) =>
          item.productId === currentSelectedProduct.id
            ? { ...item, quantity: item.quantity + qty }
            : item
        );
      }
      return [
        ...prev,
        {
          productId: currentSelectedProduct.id,
          name: currentSelectedProduct.name,
          sku: currentSelectedProduct.sku,
          price: Number(currentSelectedProduct.price),
          quantity: qty,
        },
      ];
    });

    notifications.show({
      color: "blue",
      title: "Item Added to Bill",
      message: `Added "${currentSelectedProduct.name}" (×${qty}) to current bill items.`,
    });

    // Reset selection for next item
    setSelectedProductId(null);
    setQuantity(1);
    setSearchQuery("");
  };

  const removeStagedItem = (productId: string) => {
    setStagedItems((prev) => prev.filter((i) => i.productId !== productId));
  };

  // Primary action: Save Bill
  const handleSaveBill = () => {
    let itemsToBill: { productId: string; quantity: number }[] = [];

    if (stagedItems.length > 0) {
      itemsToBill = stagedItems.map((item) => ({
        productId: item.productId,
        quantity: item.quantity,
      }));
    } else if (currentSelectedProduct) {
      // 1-Click single item save directly from the form
      const qty = typeof quantity === "number" && quantity > 0 ? quantity : 1;
      itemsToBill = [
        {
          productId: currentSelectedProduct.id,
          quantity: qty,
        },
      ];
    } else {
      notifications.show({
        color: "orange",
        title: "No Product Selected",
        message: "Please select a product or add items to the bill.",
      });
      return;
    }

    saveMutation.mutate(itemsToBill);
  };

  // Total calculation
  const totalAmount = useMemo(() => {
    if (stagedItems.length > 0) {
      return stagedItems.reduce((sum, item) => sum + item.price * item.quantity, 0);
    }
    if (currentSelectedProduct) {
      return Number(currentSelectedProduct.price) * (quantity || 1);
    }
    return 0;
  }, [stagedItems, currentSelectedProduct, quantity]);

  if (authQuery.isLoading || productsQuery.isLoading) {
    return (
      <Container size="md" py="xl">
        <Group justify="center" py="xl">
          <Loader color="violet" />
        </Group>
      </Container>
    );
  }

  if (productsQuery.isError) {
    return (
      <Container size="md" py="xl">
        <Alert color="red" title="Error">
          {productsQuery.error?.message || "Failed to load products."}
        </Alert>
      </Container>
    );
  }

  return (
    <Container size="md" py="xl">
      <Card withBorder radius="md" p={{ base: "lg", sm: "xl" }} bg="white" shadow="xs">
        <Stack gap="lg">
          {/* Header */}
          <div>
            <Title order={1} fw={800} size="32px" c="dark.9" style={{ letterSpacing: "-0.5px" }}>
              Create a Bill
            </Title>
            <Text c="dimmed" size="sm" mt={4}>
              Save a sale, reduce stock, and keep your accounts updated.
            </Text>
          </div>

          {/* Customer Name */}
          <TextInput
            label="Customer name"
            placeholder=""
            radius="md"
            size="md"
            value={customerName}
            onChange={(e) => setCustomerName(e.currentTarget.value)}
            styles={{
              input: { borderColor: "#E5E7EB" },
              label: { fontWeight: 500, color: "#374151", marginBottom: 6 },
            }}
          />

          {/* Search Product */}
          <TextInput
            label="Search product"
            placeholder="Search by product name, SKU, or category"
            radius="md"
            size="md"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.currentTarget.value);
              // Auto select if exactly 1 match
              const q = e.currentTarget.value.toLowerCase().trim();
              if (q) {
                const matches = products.filter(
                  (p) =>
                    p.name.toLowerCase().includes(q) ||
                    p.sku.toLowerCase().includes(q) ||
                    (p.category && p.category.toLowerCase().includes(q))
                );
                if (matches.length === 1) {
                  setSelectedProductId(matches[0].id);
                }
              }
            }}
            styles={{
              input: { borderColor: "#E5E7EB" },
              label: { fontWeight: 500, color: "#374151", marginBottom: 6 },
            }}
          />

          {/* Product and Quantity Row */}
          <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
            <Select
              label="Product"
              placeholder="Select product"
              radius="md"
              size="md"
              searchable
              value={selectedProductId}
              onChange={setSelectedProductId}
              data={productSelectOptions}
              styles={{
                input: { borderColor: "#E5E7EB" },
                label: { fontWeight: 500, color: "#374151", marginBottom: 6 },
              }}
            />

            <NumberInput
              label="Quantity"
              min={1}
              value={quantity}
              onChange={(val) => setQuantity(typeof val === "number" ? val : 1)}
              radius="md"
              size="md"
              styles={{
                input: { borderColor: "#E5E7EB" },
                label: { fontWeight: 500, color: "#374151", marginBottom: 6 },
              }}
            />
          </SimpleGrid>

          {/* Payment Status */}
          <Select
            label="Payment status"
            data={["Paid", "Pending", "UPI", "Cash", "Card"]}
            value={paymentStatus}
            onChange={(val) => setPaymentStatus(val || "Paid")}
            radius="md"
            size="md"
            styles={{
              input: { borderColor: "#E5E7EB" },
              label: { fontWeight: 500, color: "#374151", marginBottom: 6 },
            }}
          />

          {/* Total & Action Buttons */}
          <Group justify="space-between" align="center" mt="md" wrap="wrap">
            <Group gap="sm">
              <Button
                size="md"
                radius="md"
                color="violet"
                style={{ backgroundColor: "#6B21A8", minWidth: 120 }}
                loading={saveMutation.isPending}
                onClick={handleSaveBill}
              >
                Save Bill
              </Button>

              <Button
                variant="default"
                size="md"
                radius="md"
                onClick={handleStageItem}
                disabled={!selectedProductId}
              >
                + Add Item to Bill
              </Button>
            </Group>

            {totalAmount > 0 && (
              <Group gap="xs">
                <Text size="sm" c="dimmed">
                  Bill Total:
                </Text>
                <Text fw={800} size="xl" c="violet">
                  ₹{totalAmount.toFixed(2)}
                </Text>
              </Group>
            )}
          </Group>

          {/* Staged Multiple Items List (Preserves multi-product billing) */}
          {stagedItems.length > 0 && (
            <Card withBorder radius="md" p="md" mt="md" bg="gray.0">
              <Group justify="space-between" mb="xs">
                <Text fw={700} size="sm" c="dark.7">
                  Current Bill Items ({stagedItems.length})
                </Text>
                <Badge color="violet" variant="light">
                  Total: ₹{totalAmount.toFixed(2)}
                </Badge>
              </Group>

              <Table striped highlightOnHover>
                <Table.Thead>
                  <Table.Tr>
                    <Table.Th>Product</Table.Th>
                    <Table.Th>SKU</Table.Th>
                    <Table.Th>Price</Table.Th>
                    <Table.Th>Qty</Table.Th>
                    <Table.Th>Subtotal</Table.Th>
                    <Table.Th style={{ textAlign: "right" }}>Action</Table.Th>
                  </Table.Tr>
                </Table.Thead>
                <Table.Tbody>
                  {stagedItems.map((item) => (
                    <Table.Tr key={item.productId}>
                      <Table.Td fw={600}>{item.name}</Table.Td>
                      <Table.Td>{item.sku}</Table.Td>
                      <Table.Td>₹{item.price}</Table.Td>
                      <Table.Td>{item.quantity}</Table.Td>
                      <Table.Td fw={700}>₹{(item.price * item.quantity).toFixed(2)}</Table.Td>
                      <Table.Td style={{ textAlign: "right" }}>
                        <ActionIcon
                          color="red"
                          variant="subtle"
                          onClick={() => removeStagedItem(item.productId)}
                        >
                          ✕
                        </ActionIcon>
                      </Table.Td>
                    </Table.Tr>
                  ))}
                </Table.Tbody>
              </Table>
            </Card>
          )}
        </Stack>
      </Card>
    </Container>
  );
}
