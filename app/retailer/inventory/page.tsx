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
  Modal,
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
import { useState } from "react";

type Product = {
  id: string;
  name: string;
  category: string;
  description: string;
  price: string;
  sku: string;
  isActive: boolean;
};

type DemandSignal = {
  totalSales: number;
  orderSales: number;
  billSales: number;
  level: "HIGH" | "MEDIUM" | "LOW" | "NONE";
  label: string;
  badgeColor: string;
  description: string;
};

type InventoryRecord = {
  id: string;
  retailerId: string;
  productId: string;
  quantity: number;
  updatedAt: string;
  product: Product;
  demand?: DemandSignal;
};

export default function RetailerInventoryPage() {
  const client = useQueryClient();
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");

  // Add Stock Form State matching Reference 2
  const [productName, setProductName] = useState("");
  const [category, setCategory] = useState("");
  const [sku, setSku] = useState("");
  const [price, setPrice] = useState<number | string>("");
  const [quantity, setQuantity] = useState<number | string>(1);
  const [lowStockThreshold, setLowStockThreshold] = useState<number | string>(5);

  // State for Update Stock modal
  const [editingItem, setEditingItem] = useState<InventoryRecord | null>(null);
  const [newQuantity, setNewQuantity] = useState<number | string>(0);

  // State for Delete confirmation modal
  const [deletingItem, setDeletingItem] = useState<InventoryRecord | null>(null);

  // 1. Fetch authenticated session for retailer ID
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

  // 2. Fetch retailer inventory with real-time Demand Signals
  const inventoryQuery = useQuery<InventoryRecord[]>({
    queryKey: ["inventory", retailerId],
    queryFn: async () => {
      const res = await fetch(`/api/inventory?retailerId=${retailerId}`);
      if (!res.ok) throw new Error("Unable to load inventory.");
      return res.json();
    },
    enabled: !!retailerId,
    refetchInterval: 3000,
  });

  // 3. Fetch global catalog for autofill helper
  const catalogQuery = useQuery<Product[]>({
    queryKey: ["products"],
    queryFn: async () => {
      const res = await fetch("/api/products");
      if (!res.ok) throw new Error("Failed to load products catalog.");
      return res.json();
    },
  });

  // 4. Mutation to update existing inventory stock
  const updateStock = useMutation({
    mutationFn: async ({ id, quantity }: { id: string; quantity: number }) => {
      const res = await fetch(`/api/inventory/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ quantity }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to update stock.");
      return data;
    },
    onSuccess: (updated) => {
      client.invalidateQueries({ queryKey: ["inventory"] });
      client.invalidateQueries({ queryKey: ["search"] });
      client.invalidateQueries({ queryKey: ["store"] });
      client.invalidateQueries({ queryKey: ["products"] });

      notifications.show({
        color: "green",
        title: "Stock Updated",
        message: `Inventory updated successfully for "${updated.product.name}" (${updated.quantity} in stock).`,
      });
      setEditingItem(null);
    },
    onError: (error: Error) => {
      notifications.show({
        color: "red",
        title: "Update Failed",
        message: error.message,
      });
    },
  });

  // 5. Mutation to save product & stock (supports both Add Stock form & catalog ID)
  const saveProductMutation = useMutation({
    mutationFn: async (payload: {
      productId?: string;
      name?: string;
      category?: string;
      sku?: string;
      price?: number;
      quantity: number;
      lowStockThreshold?: number;
    }) => {
      if (!retailerId) throw new Error("Retailer ID required.");
      const res = await fetch("/api/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          retailerId,
          ...payload,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to save product.");
      return data;
    },
    onSuccess: (created) => {
      client.invalidateQueries({ queryKey: ["inventory"] });
      client.invalidateQueries({ queryKey: ["search"] });
      client.invalidateQueries({ queryKey: ["store"] });
      client.invalidateQueries({ queryKey: ["products"] });

      notifications.show({
        color: "green",
        title: "Product Saved Successfully",
        message: `"${created.product.name}" (${created.product.sku}) saved with ${created.quantity} units in stock.`,
      });

      // Clear Add Stock form
      setProductName("");
      setCategory("");
      setSku("");
      setPrice("");
      setQuantity(1);
      setLowStockThreshold(5);
    },
    onError: (error: Error) => {
      notifications.show({
        color: "red",
        title: "Save Failed",
        message: error.message,
      });
    },
  });

  // 6. Mutation to remove/delete product from retailer's inventory
  const deleteInventory = useMutation({
    mutationFn: async (id: string) => {
      if (!retailerId) throw new Error("Retailer ID required.");
      const res = await fetch(`/api/inventory/${id}?retailerId=${retailerId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Unable to remove product from inventory.");
      return data;
    },
    onSuccess: (data) => {
      client.invalidateQueries({ queryKey: ["inventory"] });
      client.invalidateQueries({ queryKey: ["search"] });
      client.invalidateQueries({ queryKey: ["store"] });
      client.invalidateQueries({ queryKey: ["products"] });
      client.invalidateQueries({ queryKey: ["demand"] });

      notifications.show({
        color: "green",
        title: "Removed from Inventory",
        message: deletingItem
          ? `"${deletingItem.product.name}" was removed from Sharma Electronics inventory.`
          : data.message || "Product was removed from inventory.",
      });
      setDeletingItem(null);
    },
    onError: (error: Error) => {
      notifications.show({
        color: "red",
        title: "Removal Failed",
        message: error.message,
      });
    },
  });

  const handleSaveStock = () => {
    if (!editingItem) return;
    const qty = typeof newQuantity === "number" ? newQuantity : parseInt(newQuantity, 10);
    if (isNaN(qty) || qty < 0) {
      notifications.show({
        color: "red",
        title: "Invalid Quantity",
        message: "Quantity must be an integer of 0 or greater.",
      });
      return;
    }
    updateStock.mutate({ id: editingItem.id, quantity: qty });
  };

  const handleSaveProduct = () => {
    if (!productName.trim()) {
      notifications.show({ color: "orange", title: "Missing Field", message: "Please enter a product name." });
      return;
    }
    if (!category.trim()) {
      notifications.show({ color: "orange", title: "Missing Field", message: "Please enter a category." });
      return;
    }
    if (!sku.trim()) {
      notifications.show({ color: "orange", title: "Missing Field", message: "Please enter an SKU." });
      return;
    }
    const numPrice = typeof price === "number" ? price : parseFloat(price);
    if (isNaN(numPrice) || numPrice <= 0) {
      notifications.show({ color: "orange", title: "Invalid Price", message: "Price must be greater than zero." });
      return;
    }
    const numQty = typeof quantity === "number" ? quantity : parseInt(quantity, 10);
    if (isNaN(numQty) || numQty < 0) {
      notifications.show({ color: "orange", title: "Invalid Quantity", message: "Quantity must be 0 or greater." });
      return;
    }
    const numThreshold =
      typeof lowStockThreshold === "number" ? lowStockThreshold : parseInt(lowStockThreshold, 10) || 5;

    saveProductMutation.mutate({
      name: productName.trim(),
      category: category.trim(),
      sku: sku.trim().toUpperCase(),
      price: numPrice,
      quantity: numQty,
      lowStockThreshold: numThreshold,
    });
  };

  // Helper: Autofill from existing catalog
  const handleCatalogSelect = (productId: string | null) => {
    if (!productId) return;
    const item = catalogQuery.data?.find((p) => p.id === productId);
    if (item) {
      setProductName(item.name);
      setCategory(item.category);
      setSku(item.sku);
      setPrice(Number(item.price));
      notifications.show({
        color: "blue",
        title: "Catalog Product Loaded",
        message: `Loaded details for "${item.name}". Enter your stock quantity and click Save Product.`,
      });
    }
  };

  if (authQuery.isLoading || (retailerId && inventoryQuery.isLoading)) {
    return (
      <Container size="xl" py="xl">
        <Group justify="center" py="xl">
          <Loader color="violet" />
        </Group>
      </Container>
    );
  }

  if (authQuery.isError || inventoryQuery.isError) {
    return (
      <Container size="xl" py="xl">
        <Alert color="red" title="Error">
          {inventoryQuery.error?.message || "Unable to load inventory."}
        </Alert>
      </Container>
    );
  }

  const rawInventory = inventoryQuery.data ?? [];

  // Filter items based on search and status
  const filtered = rawInventory.filter((item) => {
    const q = searchTerm.toLowerCase().trim();
    const matchesSearch =
      !q ||
      item.product.name.toLowerCase().includes(q) ||
      item.product.sku.toLowerCase().includes(q) ||
      item.product.category.toLowerCase().includes(q);

    if (!matchesSearch) return false;

    if (statusFilter === "OUT") return item.quantity === 0;
    if (statusFilter === "LOW") return item.quantity > 0 && item.quantity <= 5;
    if (statusFilter === "IN") return item.quantity > 5;
    return true;
  });

  // KPI calculations
  const totalProducts = rawInventory.length;
  const inStockCount = rawInventory.filter((i) => i.quantity > 5).length;
  const lowStockCount = rawInventory.filter((i) => i.quantity > 0 && i.quantity <= 5).length;
  const highDemandCount = rawInventory.filter((i) => i.demand?.level === "HIGH").length;

  return (
    <Container size="xl" py="xl">
      <Stack gap="xl">
        {/* Main Page Heading matching Reference 2 */}
        <div>
          <Title order={1} fw={800} size="32px" c="dark.9" style={{ letterSpacing: "-0.5px" }}>
            Inventory
          </Title>
          <Text c="dimmed" size="sm" mt={4}>
            Manage your retail business from one place.
          </Text>
        </div>

        {/* Add Stock Card matching Reference 2 */}
        <Card withBorder radius="md" p={{ base: "lg", sm: "xl" }} bg="white" shadow="xs">
          <Stack gap="lg">
            <Group justify="space-between" align="flex-start" wrap="wrap">
              <div>
                <Title order={2} fw={800} size="28px" c="dark.9" style={{ letterSpacing: "-0.3px" }}>
                  Add Stock
                </Title>
                <Text c="dimmed" size="sm" mt={4}>
                  Create a product entry and keep inventory in sync.
                </Text>
              </div>

              {/* Optional Quick Catalog Autofill */}
              {catalogQuery.data && catalogQuery.data.length > 0 && (
                <Select
                  placeholder="Or pick from existing catalog..."
                  size="xs"
                  searchable
                  clearable
                  w={240}
                  data={catalogQuery.data.map((p) => ({
                    value: p.id,
                    label: `${p.name} (${p.sku})`,
                  }))}
                  onChange={handleCatalogSelect}
                />
              )}
            </Group>

            {/* Clean Two-Column Form Layout matching Reference 2 */}
            <SimpleGrid cols={{ base: 1, md: 2 }} spacing="lg">
              {/* Column 1 */}
              <Stack gap="md">
                <TextInput
                  label="Product name"
                  placeholder=""
                  radius="md"
                  size="md"
                  value={productName}
                  onChange={(e) => setProductName(e.currentTarget.value)}
                  styles={{
                    input: { borderColor: "#E5E7EB" },
                    label: { fontWeight: 500, color: "#374151", marginBottom: 6 },
                  }}
                  required
                />

                <TextInput
                  label="SKU"
                  placeholder=""
                  radius="md"
                  size="md"
                  value={sku}
                  onChange={(e) => setSku(e.currentTarget.value)}
                  styles={{
                    input: { borderColor: "#E5E7EB" },
                    label: { fontWeight: 500, color: "#374151", marginBottom: 6 },
                  }}
                  required
                />

                <NumberInput
                  label="Price"
                  placeholder=""
                  min={0}
                  radius="md"
                  size="md"
                  value={price}
                  onChange={setPrice}
                  styles={{
                    input: { borderColor: "#E5E7EB" },
                    label: { fontWeight: 500, color: "#374151", marginBottom: 6 },
                  }}
                  required
                />
              </Stack>

              {/* Column 2 */}
              <Stack gap="md">
                <TextInput
                  label="Category"
                  placeholder=""
                  radius="md"
                  size="md"
                  value={category}
                  onChange={(e) => setCategory(e.currentTarget.value)}
                  styles={{
                    input: { borderColor: "#E5E7EB" },
                    label: { fontWeight: 500, color: "#374151", marginBottom: 6 },
                  }}
                  required
                />

                <NumberInput
                  label="Quantity"
                  placeholder=""
                  min={0}
                  defaultValue={1}
                  radius="md"
                  size="md"
                  value={quantity}
                  onChange={setQuantity}
                  styles={{
                    input: { borderColor: "#E5E7EB" },
                    label: { fontWeight: 500, color: "#374151", marginBottom: 6 },
                  }}
                  required
                />

                <NumberInput
                  label="Low stock threshold"
                  placeholder=""
                  min={0}
                  defaultValue={5}
                  radius="md"
                  size="md"
                  value={lowStockThreshold}
                  onChange={setLowStockThreshold}
                  styles={{
                    input: { borderColor: "#E5E7EB" },
                    label: { fontWeight: 500, color: "#374151", marginBottom: 6 },
                  }}
                />
              </Stack>
            </SimpleGrid>

            {/* Save Product Button */}
            <div>
              <Button
                color="violet"
                size="md"
                radius="md"
                style={{ backgroundColor: "#6B21A8", minWidth: 140 }}
                loading={saveProductMutation.isPending}
                onClick={handleSaveProduct}
              >
                Save Product
              </Button>
            </div>
          </Stack>
        </Card>

        {/* Existing Inventory Section: KPIs, Search, Filters, and Table */}
        <Stack gap="lg" mt="md">
          {/* KPI Summary Cards */}
          <SimpleGrid cols={{ base: 1, sm: 2, md: 4 }} spacing="md">
            <Card withBorder p="md" radius="md" bg="white">
              <Text size="xs" fw={700} c="dimmed">
                TOTAL PRODUCTS
              </Text>
              <Title order={3} mt={4}>
                {totalProducts}
              </Title>
            </Card>

            <Card withBorder p="md" radius="md" bg="white">
              <Text size="xs" fw={700} c="green">
                IN STOCK (&gt; 5)
              </Text>
              <Title order={3} mt={4} c="green">
                {inStockCount}
              </Title>
            </Card>

            <Card withBorder p="md" radius="md" bg="white">
              <Text size="xs" fw={700} c="orange">
                LOW STOCK (1-5)
              </Text>
              <Title order={3} mt={4} c="orange">
                {lowStockCount}
              </Title>
            </Card>

            <Card withBorder p="md" radius="md" bg="white">
              <Text size="xs" fw={700} c="red">
                HIGH DEMAND ITEMS
              </Text>
              <Title order={3} mt={4} c="red">
                {highDemandCount}
              </Title>
            </Card>
          </SimpleGrid>

          {/* Search & Filter Bar */}
          <Card withBorder shadow="xs" radius="md" p="md" bg="white">
            <Group justify="space-between" wrap="wrap" gap="md">
              <TextInput
                placeholder="Search product name, SKU, or category..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.currentTarget.value)}
                style={{ flex: 1, minWidth: 260 }}
                radius="md"
              />

              <Select
                value={statusFilter}
                onChange={(val) => setStatusFilter(val || "ALL")}
                data={[
                  { value: "ALL", label: "All Stock Levels" },
                  { value: "IN", label: "In Stock (> 5)" },
                  { value: "LOW", label: "Low Stock (1-5)" },
                  { value: "OUT", label: "Out of Stock (0)" },
                ]}
                style={{ width: 180 }}
                radius="md"
              />
            </Group>
          </Card>

          {/* Inventory Table */}
          <Card withBorder shadow="xs" radius="md" p="md" bg="white">
            <Group justify="space-between" mb="sm">
              <Text fw={700} size="sm" c="dark.7">
                Store Inventory Records ({filtered.length})
              </Text>
              <Text size="xs" c="dimmed">
                Live synchronization with Customer Search
              </Text>
            </Group>

            <Table striped highlightOnHover verticalSpacing="sm">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Product</Table.Th>
                  <Table.Th>SKU</Table.Th>
                  <Table.Th>Category</Table.Th>
                  <Table.Th>Price</Table.Th>
                  <Table.Th>Stock Level</Table.Th>
                  <Table.Th>Demand Signal</Table.Th>
                  <Table.Th>Last Updated</Table.Th>
                  <Table.Th style={{ textAlign: "right" }}>Actions</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {filtered.length === 0 ? (
                  <Table.Tr>
                    <Table.Td colSpan={8} style={{ textAlign: "center", color: "#888", padding: "24px" }}>
                      No inventory records match your criteria.
                    </Table.Td>
                  </Table.Tr>
                ) : (
                  filtered.map((item) => {
                    const isOutOfStock = item.quantity === 0;
                    const isLowStock = item.quantity > 0 && item.quantity <= 5;

                    return (
                      <Table.Tr key={item.id}>
                        <Table.Td>
                          <Text fw={600}>{item.product.name}</Text>
                        </Table.Td>
                        <Table.Td>
                          <Text size="xs" c="dimmed">
                            {item.product.sku}
                          </Text>
                        </Table.Td>
                        <Table.Td>
                          <Badge variant="outline" color="gray" size="sm">
                            {item.product.category}
                          </Badge>
                        </Table.Td>
                        <Table.Td>₹{item.product.price}</Table.Td>
                        <Table.Td>
                          <Group gap="xs">
                            <Text fw={700}>{item.quantity}</Text>
                            {isOutOfStock ? (
                              <Badge color="red" size="xs">
                                OUT OF STOCK
                              </Badge>
                            ) : isLowStock ? (
                              <Badge color="orange" size="xs">
                                LOW STOCK
                              </Badge>
                            ) : (
                              <Badge color="green" size="xs">
                                IN STOCK
                              </Badge>
                            )}
                          </Group>
                        </Table.Td>
                        <Table.Td>
                          {item.demand ? (
                            <div>
                              <Badge color={item.demand.badgeColor} size="xs">
                                {item.demand.label}
                              </Badge>
                              {item.demand.totalSales > 0 && (
                                <Text size="10px" c="dimmed" mt={2}>
                                  {item.demand.totalSales} sold (Orders: {item.demand.orderSales}, Bills: {item.demand.billSales})
                                </Text>
                              )}
                            </div>
                          ) : (
                            <Badge color="gray" size="xs">
                              None
                            </Badge>
                          )}
                        </Table.Td>
                        <Table.Td>
                          <Text size="xs" c="dimmed">
                            {new Date(item.updatedAt).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                              second: "2-digit",
                            })}
                          </Text>
                        </Table.Td>
                        <Table.Td style={{ textAlign: "right" }}>
                          <Group gap="xs" justify="flex-end">
                            <Button
                              size="xs"
                              variant="light"
                              color="violet"
                              radius="md"
                              onClick={() => {
                                setEditingItem(item);
                                setNewQuantity(item.quantity);
                              }}
                            >
                              Update Stock
                            </Button>
                            <Button
                              size="xs"
                              variant="subtle"
                              color="red"
                              radius="md"
                              onClick={() => setDeletingItem(item)}
                            >
                              Delete
                            </Button>
                          </Group>
                        </Table.Td>
                      </Table.Tr>
                    );
                  })
                )}
              </Table.Tbody>
            </Table>
          </Card>
        </Stack>

        {/* Modal: Update Stock */}
        <Modal
          opened={!!editingItem}
          onClose={() => setEditingItem(null)}
          title="Update Stock Level"
          centered
          radius="md"
        >
          {editingItem && (
            <Stack gap="md">
              <div>
                <Text fw={700} size="lg">
                  {editingItem.product.name}
                </Text>
                <Text size="xs" c="dimmed">
                  SKU: {editingItem.product.sku} • Price: ₹{editingItem.product.price}
                </Text>
              </div>

              <Card withBorder bg="gray.0" p="sm" radius="md">
                <Group justify="space-between">
                  <Text size="sm">Current Stock:</Text>
                  <Text fw={800} size="lg">
                    {editingItem.quantity}
                  </Text>
                </Group>
              </Card>

              {editingItem.demand && (
                <Card withBorder p="xs" radius="sm">
                  <Group justify="space-between">
                    <Text size="xs" fw={700} c="dimmed">
                      DEMAND SIGNAL:
                    </Text>
                    <Badge color={editingItem.demand.badgeColor} size="xs">
                      {editingItem.demand.label} ({editingItem.demand.totalSales} sold)
                    </Badge>
                  </Group>
                  <Text size="11px" c="dimmed" mt={4}>
                    {editingItem.demand.description}
                  </Text>
                </Card>
              )}

              <NumberInput
                label="New Stock Quantity"
                description="Must be an integer of 0 or greater"
                min={0}
                value={newQuantity}
                onChange={setNewQuantity}
                placeholder="Enter stock quantity"
                radius="md"
                required
              />

              <Group justify="flex-end" gap="sm" mt="md">
                <Button variant="default" radius="md" onClick={() => setEditingItem(null)}>
                  Cancel
                </Button>
                <Button
                  color="violet"
                  radius="md"
                  style={{ backgroundColor: "#6B21A8" }}
                  loading={updateStock.isPending}
                  onClick={handleSaveStock}
                >
                  Update Stock
                </Button>
              </Group>
            </Stack>
          )}
        </Modal>

        {/* Modal: Confirm Delete from Inventory */}
        <Modal
          opened={!!deletingItem}
          onClose={() => setDeletingItem(null)}
          title="Remove Product from Inventory?"
          centered
          radius="md"
        >
          {deletingItem && (
            <Stack gap="md">
              <Text size="sm">
                Are you sure you want to remove{" "}
                <Text span fw={700}>
                  &ldquo;{deletingItem.product.name}&rdquo;
                </Text>{" "}
                from Sharma Electronics inventory?
              </Text>

              <Alert color="gray" variant="light" radius="md">
                <Text size="xs" c="dimmed">
                  This removes the product from this retailer&apos;s inventory. The product itself and historical records will not be deleted.
                </Text>
              </Alert>

              <Group justify="flex-end" gap="sm" mt="sm">
                <Button
                  variant="default"
                  radius="md"
                  onClick={() => setDeletingItem(null)}
                  disabled={deleteInventory.isPending}
                >
                  Cancel
                </Button>
                <Button
                  color="red"
                  radius="md"
                  loading={deleteInventory.isPending}
                  onClick={() => deleteInventory.mutate(deletingItem.id)}
                >
                  Remove from Inventory
                </Button>
              </Group>
            </Stack>
          )}
        </Modal>
      </Stack>
    </Container>
  );
}
