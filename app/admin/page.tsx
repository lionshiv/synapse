"use client";

import {
  Alert,
  Badge,
  Button,
  Card,
  Container,
  Divider,
  Group,
  Loader,
  Modal,
  Paper,
  SimpleGrid,
  Stack,
  Table,
  Tabs,
  Text,
  Title,
} from "@mantine/core";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

type RoleCategory = "CUSTOMER" | "RETAILER" | "SUPPLIER" | "MANUFACTURER";

export default function AdminDashboardPage() {
  const [selectedRole, setSelectedRole] = useState<RoleCategory>("RETAILERS" as any === "RETAILERS" ? "RETAILER" : "CUSTOMER");
  const [activeCategory, setActiveCategory] = useState<RoleCategory>("CUSTOMERS" as any === "CUSTOMERS" ? "CUSTOMER" : "CUSTOMER");
  const [inspectedUserId, setInspectedUserId] = useState<string | null>(null);

  // Auth check
  const authQuery = useQuery({
    queryKey: ["auth_me"],
    queryFn: async () => {
      const res = await fetch("/api/auth/me");
      if (!res.ok) return { user: null };
      return res.json();
    },
  });

  const currentUser = authQuery.data?.user;

  // Overview counts
  const overviewQuery = useQuery({
    queryKey: ["admin_overview"],
    queryFn: async () => {
      const res = await fetch("/api/admin/overview");
      if (res.status === 403) throw new Error("ACCESS_DENIED");
      if (!res.ok) throw new Error("Failed to load admin overview.");
      return res.json();
    },
    enabled: currentUser?.role === "ADMIN",
    refetchInterval: 5000,
  });

  // Users list in selected category
  const usersQuery = useQuery({
    queryKey: ["admin_users", activeCategory],
    queryFn: async () => {
      const res = await fetch(`/api/admin/users?role=${activeCategory}`);
      if (res.status === 403) throw new Error("ACCESS_DENIED");
      if (!res.ok) throw new Error("Failed to load users.");
      return res.json();
    },
    enabled: currentUser?.role === "ADMIN",
    refetchInterval: 5000,
  });

  // Inspected user drill-down
  const userDetailQuery = useQuery({
    queryKey: ["admin_user_detail", inspectedUserId],
    queryFn: async () => {
      if (!inspectedUserId) return null;
      const res = await fetch(`/api/admin/user/${inspectedUserId}`);
      if (res.status === 403) throw new Error("ACCESS_DENIED");
      if (!res.ok) throw new Error("Failed to load user details.");
      return res.json();
    },
    enabled: !!inspectedUserId && currentUser?.role === "ADMIN",
  });

  if (authQuery.isLoading) {
    return (
      <Container size="lg" py={80}>
        <Group justify="center">
          <Loader color="red" size="lg" />
        </Group>
      </Container>
    );
  }

  // Access Guard
  if (currentUser?.role !== "ADMIN") {
    return (
      <Container size="sm" py={80}>
        <Alert color="red" radius="md" title="Administrator Access Required">
          <Text size="sm">
            The Synapse Control Console is strictly restricted to authenticated System Administrators. Your current role is <b>{currentUser?.role || "GUEST"}</b>.
          </Text>
          <Group mt="md">
            <Button component={Link} href="/login" color="red">
              Sign In as Admin
            </Button>
            <Button component={Link} href="/" variant="default">
              Return Home
            </Button>
          </Group>
        </Alert>
      </Container>
    );
  }

  const counts = overviewQuery.data?.counts;
  const users = usersQuery.data?.users || [];
  const inspectedData = userDetailQuery.data;

  return (
    <Container size="xl" py="xl">
      <Stack gap="lg">
        {/* Header */}
        <Group justify="space-between" align="center" wrap="wrap">
          <div>
            <Group gap="xs" align="center">
              <Badge color="red" size="md">
                MASTER ADMIN CONSOLE
              </Badge>
              <Badge variant="outline" color="gray" size="sm">
                Categorized Multi-Role Architecture
              </Badge>
            </Group>
            <Title order={1} size="28px" fw={800} c="dark.9" mt={4}>
              Synapse Network Administration
            </Title>
            <Text size="sm" c="dimmed">
              Direct oversight into PostgreSQL tables across Customers, Retailers, Suppliers, and Manufacturers
            </Text>
          </div>

          <Group gap="xs">
            <Badge variant="light" color="red" size="lg">
              Admin: {currentUser?.name}
            </Badge>
          </Group>
        </Group>

        {/* 4 Categorized Role Cards */}
        <SimpleGrid cols={{ base: 1, sm: 2, md: 4 }} spacing="md">
          {/* CUSTOMERS */}
          <Card
            withBorder
            radius="md"
            p="md"
            style={{
              cursor: "pointer",
              borderColor: activeCategory === "CUSTOMER" ? "#E03131" : "#E2E8F0",
              borderWidth: activeCategory === "CUSTOMER" ? 2 : 1,
              backgroundColor: activeCategory === "CUSTOMER" ? "#FFF5F5" : "white",
              transition: "all 0.15s ease",
            }}
            onClick={() => {
              setActiveCategory("CUSTOMER");
              setInspectedUserId(null);
            }}
          >
            <Group justify="space-between" align="start">
              <div>
                <Text size="xs" fw={700} c="dimmed">
                  ROLE CATEGORY
                </Text>
                <Title order={2} size="22px" fw={800} c="red.8" mt={2}>
                  CUSTOMERS
                </Title>
              </div>
              <Badge color="red" size="lg">
                {counts?.customers ?? 0}
              </Badge>
            </Group>
            <Text size="xs" c="dimmed" mt="xs">
              Consumer accounts, pickup orders & shopping carts
            </Text>
          </Card>

          {/* RETAILERS */}
          <Card
            withBorder
            radius="md"
            p="md"
            style={{
              cursor: "pointer",
              borderColor: activeCategory === "RETAILER" ? "#228BE6" : "#E2E8F0",
              borderWidth: activeCategory === "RETAILER" ? 2 : 1,
              backgroundColor: activeCategory === "RETAILER" ? "#F0F7FF" : "white",
              transition: "all 0.15s ease",
            }}
            onClick={() => {
              setActiveCategory("RETAILER");
              setInspectedUserId(null);
            }}
          >
            <Group justify="space-between" align="start">
              <div>
                <Text size="xs" fw={700} c="dimmed">
                  ROLE CATEGORY
                </Text>
                <Title order={2} size="22px" fw={800} c="blue.8" mt={2}>
                  RETAILERS
                </Title>
              </div>
              <Badge color="blue" size="lg">
                {counts?.retailers ?? 0}
              </Badge>
            </Group>
            <Text size="xs" c="dimmed" mt="xs">
              Local shops, live inventory, POS bills & sales
            </Text>
          </Card>

          {/* SUPPLIERS */}
          <Card
            withBorder
            radius="md"
            p="md"
            style={{
              cursor: "pointer",
              borderColor: activeCategory === "SUPPLIER" ? "#7950F2" : "#E2E8F0",
              borderWidth: activeCategory === "SUPPLIER" ? 2 : 1,
              backgroundColor: activeCategory === "SUPPLIER" ? "#F8F5FF" : "white",
              transition: "all 0.15s ease",
            }}
            onClick={() => {
              setActiveCategory("SUPPLIER");
              setInspectedUserId(null);
            }}
          >
            <Group justify="space-between" align="start">
              <div>
                <Text size="xs" fw={700} c="dimmed">
                  ROLE CATEGORY
                </Text>
                <Title order={2} size="22px" fw={800} c="violet.8" mt={2}>
                  SUPPLIERS
                </Title>
              </div>
              <Badge color="violet" size="lg">
                {counts?.suppliers ?? 0}
              </Badge>
            </Group>
            <Text size="xs" c="dimmed" mt="xs">
              Distributors, wholesale catalogs & stock shortages
            </Text>
          </Card>

          {/* MANUFACTURERS */}
          <Card
            withBorder
            radius="md"
            p="md"
            style={{
              cursor: "pointer",
              borderColor: activeCategory === "MANUFACTURER" ? "#12B886" : "#E2E8F0",
              borderWidth: activeCategory === "MANUFACTURER" ? 2 : 1,
              backgroundColor: activeCategory === "MANUFACTURER" ? "#F0FDF4" : "white",
              transition: "all 0.15s ease",
            }}
            onClick={() => {
              setActiveCategory("MANUFACTURER");
              setInspectedUserId(null);
            }}
          >
            <Group justify="space-between" align="start">
              <div>
                <Text size="xs" fw={700} c="dimmed">
                  ROLE CATEGORY
                </Text>
                <Title order={2} size="22px" fw={800} c="teal.8" mt={2}>
                  MANUFACTURERS
                </Title>
              </div>
              <Badge color="teal" size="lg">
                {counts?.manufacturers ?? 0}
              </Badge>
            </Group>
            <Text size="xs" c="dimmed" mt="xs">
              Factories, production signals & channel demand
            </Text>
          </Card>
        </SimpleGrid>

        {/* Selected Category User Table */}
        <Card withBorder radius="md" p="md" bg="white">
          <Group justify="space-between" mb="md" wrap="wrap">
            <div>
              <Title order={3} size="18px" fw={700}>
                Registered {activeCategory} Records ({users.length})
              </Title>
              <Text size="xs" c="dimmed">
                Click "Inspect Profile" on any record below to view verified PostgreSQL tables and relationships.
              </Text>
            </div>
            {usersQuery.isLoading && <Loader size="sm" />}
          </Group>

          <Table striped highlightOnHover verticalSpacing="sm">
            <Table.Thead>
              <Table.Tr>
                <Table.Th>Name / Entity</Table.Th>
                <Table.Th>Contact Info</Table.Th>
                <Table.Th>Category / Details</Table.Th>
                <Table.Th>Key Metrics</Table.Th>
                <Table.Th>Registered</Table.Th>
                <Table.Th>Actions</Table.Th>
              </Table.Tr>
            </Table.Thead>
            <Table.Tbody>
              {users.map((u: any) => (
                <Table.Tr key={u.id}>
                  <Table.Td>
                    <Text fw={600} size="sm">
                      {u.name}
                    </Text>
                    {u.contactName && u.contactName !== u.name && (
                      <Text size="xs" c="dimmed">
                        Contact: {u.contactName}
                      </Text>
                    )}
                  </Table.Td>
                  <Table.Td>
                    <Text size="sm">{u.email || "No email"}</Text>
                    <Text size="xs" c="dimmed">
                      {u.phone}
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    {u.category ? (
                      <Badge variant="outline" color="gray" size="xs">
                        {u.category} {u.customCategory ? `(${u.customCategory})` : ""}
                      </Badge>
                    ) : (
                      <Badge color="gray" size="xs">
                        {u.role}
                      </Badge>
                    )}
                    {u.address && (
                      <Text size="xs" c="dimmed" mt={2}>
                        {u.address} {u.distance ? `(${u.distance} km)` : ""}
                      </Text>
                    )}
                  </Table.Td>
                  <Table.Td>
                    {activeCategory === "CUSTOMER" && (
                      <Text size="xs">
                        <b>{u.ordersCount}</b> orders • Total: <b>₹{(u.totalSpent || 0).toFixed(2)}</b>
                      </Text>
                    )}
                    {activeCategory === "RETAILER" && (
                      <Text size="xs">
                        <b>{u.inventoryCount}</b> items • <b>{u.billsCount}</b> bills • <b>{u.ordersCount}</b> orders
                      </Text>
                    )}
                    {activeCategory === "SUPPLIER" && (
                      <Text size="xs">
                        <b>{u.productsCount}</b> supplied products ({u.productsList?.slice(0, 2).join(", ")}...)
                      </Text>
                    )}
                    {activeCategory === "MANUFACTURER" && (
                      <Text size="xs">
                        <b>{u.productsCount}</b> manufactured items ({u.productsList?.slice(0, 2).join(", ")}...)
                      </Text>
                    )}
                  </Table.Td>
                  <Table.Td>
                    <Text size="xs" c="dimmed">
                      {new Date(u.createdAt).toLocaleDateString()}
                    </Text>
                  </Table.Td>
                  <Table.Td>
                    <Button
                      size="xs"
                      variant="light"
                      color={
                        activeCategory === "CUSTOMER"
                          ? "red"
                          : activeCategory === "RETAILER"
                          ? "blue"
                          : activeCategory === "SUPPLIER"
                          ? "violet"
                          : "teal"
                      }
                      onClick={() => setInspectedUserId(u.id)}
                    >
                      Inspect Profile
                    </Button>
                  </Table.Td>
                </Table.Tr>
              ))}
              {users.length === 0 && !usersQuery.isLoading && (
                <Table.Tr>
                  <Table.Td colSpan={6}>
                    <Text c="dimmed" size="sm" ta="center" py="md">
                      No records found in this category.
                    </Text>
                  </Table.Td>
                </Table.Tr>
              )}
            </Table.Tbody>
          </Table>
        </Card>

        {/* Detailed Modal Inspection */}
        <Modal
          opened={!!inspectedUserId}
          onClose={() => setInspectedUserId(null)}
          size="xl"
          title={
            <Group gap="xs">
              <Badge color="red">VERIFIED POSTGRESQL RECORD</Badge>
              <Text fw={700}>
                {inspectedData?.account?.name || inspectedData?.shop?.name || inspectedData?.business?.companyName}
              </Text>
            </Group>
          }
          centered
        >
          {userDetailQuery.isLoading && (
            <Group justify="center" py="xl">
              <Loader color="red" />
            </Group>
          )}

          {inspectedData && (
            <Stack gap="md">
              {/* Account Credentials Card */}
              <Paper withBorder p="md" radius="md" bg="#F8FAFC">
                <Title order={4} size="14px" fw={700} c="dimmed" mb="xs">
                  ACCOUNT CREDENTIALS & DEMO ACCESS
                </Title>
                <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="xs">
                  <div>
                    <Text size="xs" c="dimmed">
                      User ID:
                    </Text>
                    <Text size="xs" fw={600} style={{ wordBreak: "break-all" }}>
                      {inspectedData.account.id}
                    </Text>
                  </div>
                  <div>
                    <Text size="xs" c="dimmed">
                      Role:
                    </Text>
                    <Badge size="xs" color="gray">
                      {inspectedData.account.role}
                    </Badge>
                  </div>
                  <div>
                    <Text size="xs" c="dimmed">
                      Login Identifier:
                    </Text>
                    <Text size="sm" fw={600}>
                      {inspectedData.account.demoCredentials.loginIdentifier}
                    </Text>
                  </div>
                  <div>
                    <Text size="xs" c="dimmed">
                      Demo Password:
                    </Text>
                    <Badge variant="outline" color="blue" size="xs">
                      {inspectedData.account.demoCredentials.demoPasswordHint}
                    </Badge>
                  </div>
                </SimpleGrid>
              </Paper>

              {/* 1. CUSTOMER DRILLDOWN */}
              {inspectedData.account.role === "CUSTOMER" && (
                <div>
                  <Title order={4} size="16px" fw={700} mb="xs">
                    Customer Pickup Order History ({inspectedData.roleData?.orders?.length || 0})
                  </Title>
                  {inspectedData.roleData?.orders?.length === 0 ? (
                    <Text size="sm" c="dimmed">
                      This customer has not placed any pickup orders yet.
                    </Text>
                  ) : (
                    <Table verticalSpacing="xs">
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th>Order Number</Table.Th>
                          <Table.Th>Retailer</Table.Th>
                          <Table.Th>Items</Table.Th>
                          <Table.Th>Status</Table.Th>
                          <Table.Th>Total</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {inspectedData.roleData.orders.map((o: any) => (
                          <Table.Tr key={o.id}>
                            <Table.Td>
                              <Text fw={600} size="xs">
                                {o.orderNumber}
                              </Text>
                            </Table.Td>
                            <Table.Td>
                              <Text size="xs">{o.retailerName}</Text>
                            </Table.Td>
                            <Table.Td>
                              <Text size="xs">
                                {o.items.map((i: any) => `${i.productName} (${i.quantity})`).join(", ")}
                              </Text>
                            </Table.Td>
                            <Table.Td>
                              <Badge size="xs" color={o.status === "COMPLETED" ? "green" : "orange"}>
                                {o.status}
                              </Badge>
                            </Table.Td>
                            <Table.Td>
                              <Text fw={700} size="xs">
                                ₹{o.total.toFixed(2)}
                              </Text>
                            </Table.Td>
                          </Table.Tr>
                        ))}
                      </Table.Tbody>
                    </Table>
                  )}
                </div>
              )}

              {/* 2. RETAILER DRILLDOWN */}
              {inspectedData.shop && (
                <Tabs defaultValue="inventory" color="blue">
                  <Tabs.List>
                    <Tabs.Tab value="inventory">Live Inventory ({inspectedData.inventory?.length || 0})</Tabs.Tab>
                    <Tabs.Tab value="billing">Offline Bills ({inspectedData.bills?.length || 0})</Tabs.Tab>
                    <Tabs.Tab value="orders">Online Orders ({inspectedData.orders?.length || 0})</Tabs.Tab>
                    <Tabs.Tab value="shop">Store Profile</Tabs.Tab>
                  </Tabs.List>

                  <Tabs.Panel value="inventory" pt="sm">
                    <Table verticalSpacing="xs">
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th>Product</Table.Th>
                          <Table.Th>SKU</Table.Th>
                          <Table.Th>Stock</Table.Th>
                          <Table.Th>Store Price</Table.Th>
                          <Table.Th>Demand Signal</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {inspectedData.inventory.map((inv: any) => (
                          <Table.Tr key={inv.id}>
                            <Table.Td>
                              <Text fw={600} size="xs">
                                {inv.productName}
                              </Text>
                            </Table.Td>
                            <Table.Td>
                              <Badge variant="outline" color="gray" size="xs">
                                {inv.sku}
                              </Badge>
                            </Table.Td>
                            <Table.Td>
                              <Badge color={inv.quantity === 0 ? "red" : inv.quantity <= 5 ? "orange" : "teal"} size="xs">
                                {inv.quantity} ({inv.stockStatus})
                              </Badge>
                            </Table.Td>
                            <Table.Td>
                              <Text size="xs">₹{inv.price.toFixed(2)}</Text>
                            </Table.Td>
                            <Table.Td>
                              <Badge color={inv.demandColor} size="xs">
                                {inv.demandLevel} ({inv.totalSales} sold)
                              </Badge>
                            </Table.Td>
                          </Table.Tr>
                        ))}
                      </Table.Tbody>
                    </Table>
                  </Tabs.Panel>

                  <Tabs.Panel value="billing" pt="sm">
                    <Table verticalSpacing="xs">
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th>Bill Number</Table.Th>
                          <Table.Th>Date</Table.Th>
                          <Table.Th>Items Billed</Table.Th>
                          <Table.Th>Amount</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {inspectedData.bills.map((b: any) => (
                          <Table.Tr key={b.id}>
                            <Table.Td>
                              <Text fw={600} size="xs">
                                {b.billNumber}
                              </Text>
                            </Table.Td>
                            <Table.Td>
                              <Text size="xs">{new Date(b.createdAt).toLocaleDateString()}</Text>
                            </Table.Td>
                            <Table.Td>
                              <Text size="xs">
                                {b.items.map((i: any) => `${i.productName} (${i.quantity})`).join(", ")}
                              </Text>
                            </Table.Td>
                            <Table.Td>
                              <Text fw={700} size="xs" c="green.8">
                                ₹{b.total.toFixed(2)}
                              </Text>
                            </Table.Td>
                          </Table.Tr>
                        ))}
                      </Table.Tbody>
                    </Table>
                  </Tabs.Panel>

                  <Tabs.Panel value="orders" pt="sm">
                    <Table verticalSpacing="xs">
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th>Order Number</Table.Th>
                          <Table.Th>Customer</Table.Th>
                          <Table.Th>Items</Table.Th>
                          <Table.Th>Status</Table.Th>
                          <Table.Th>Amount</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {inspectedData.orders.map((o: any) => (
                          <Table.Tr key={o.id}>
                            <Table.Td>
                              <Text fw={600} size="xs">
                                {o.orderNumber}
                              </Text>
                            </Table.Td>
                            <Table.Td>
                              <Text size="xs">{o.customerName}</Text>
                            </Table.Td>
                            <Table.Td>
                              <Text size="xs">
                                {o.items.map((i: any) => `${i.productName} (${i.quantity})`).join(", ")}
                              </Text>
                            </Table.Td>
                            <Table.Td>
                              <Badge size="xs" color={o.status === "COMPLETED" ? "green" : "orange"}>
                                {o.status}
                              </Badge>
                            </Table.Td>
                            <Table.Td>
                              <Text fw={700} size="xs" c="green.8">
                                ₹{o.total.toFixed(2)}
                              </Text>
                            </Table.Td>
                          </Table.Tr>
                        ))}
                      </Table.Tbody>
                    </Table>
                  </Tabs.Panel>

                  <Tabs.Panel value="shop" pt="sm">
                    <Stack gap="xs">
                      <Group justify="space-between">
                        <Text size="xs" c="dimmed">
                          Store Name:
                        </Text>
                        <Text size="xs" fw={600}>
                          {inspectedData.shop.name}
                        </Text>
                      </Group>
                      <Group justify="space-between">
                        <Text size="xs" c="dimmed">
                          Category:
                        </Text>
                        <Text size="xs" fw={600}>
                          {inspectedData.shop.category}
                        </Text>
                      </Group>
                      <Group justify="space-between">
                        <Text size="xs" c="dimmed">
                          Address:
                        </Text>
                        <Text size="xs" fw={600}>
                          {inspectedData.shop.address}
                        </Text>
                      </Group>
                      <Group justify="space-between">
                        <Text size="xs" c="dimmed">
                          Distance:
                        </Text>
                        <Text size="xs" fw={600}>
                          {inspectedData.shop.distance} km
                        </Text>
                      </Group>
                    </Stack>
                  </Tabs.Panel>
                </Tabs>
              )}

              {/* 3. SUPPLIER DRILLDOWN */}
              {inspectedData.business && inspectedData.account.role === "SUPPLIER" && (
                <Tabs defaultValue="products" color="violet">
                  <Tabs.List>
                    <Tabs.Tab value="products">Supplied Products ({inspectedData.productsSupplied?.length || 0})</Tabs.Tab>
                    <Tabs.Tab value="demand">Retailer Demand ({inspectedData.retailerDemand?.length || 0})</Tabs.Tab>
                    <Tabs.Tab value="shortages">Shortages ({inspectedData.shortages?.length || 0})</Tabs.Tab>
                  </Tabs.List>

                  <Tabs.Panel value="products" pt="sm">
                    <Table verticalSpacing="xs">
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th>Product</Table.Th>
                          <Table.Th>SKU</Table.Th>
                          <Table.Th>Wholesale Base</Table.Th>
                          <Table.Th>Market Sales</Table.Th>
                          <Table.Th>Demand Signal</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {inspectedData.productsSupplied.map((p: any) => (
                          <Table.Tr key={p.id}>
                            <Table.Td>
                              <Text fw={600} size="xs">
                                {p.name}
                              </Text>
                            </Table.Td>
                            <Table.Td>
                              <Badge variant="outline" color="gray" size="xs">
                                {p.sku}
                              </Badge>
                            </Table.Td>
                            <Table.Td>
                              <Text size="xs">₹{p.price.toFixed(2)}</Text>
                            </Table.Td>
                            <Table.Td>
                              <Text size="xs">{p.totalSales} units</Text>
                            </Table.Td>
                            <Table.Td>
                              <Badge size="xs" color="violet">
                                {p.demandLevel}
                              </Badge>
                            </Table.Td>
                          </Table.Tr>
                        ))}
                      </Table.Tbody>
                    </Table>
                  </Tabs.Panel>

                  <Tabs.Panel value="demand" pt="sm">
                    <Table verticalSpacing="xs">
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th>Retailer</Table.Th>
                          <Table.Th>Product</Table.Th>
                          <Table.Th>Current Shelf Stock</Table.Th>
                          <Table.Th>Demand Signal</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {inspectedData.retailerDemand.map((d: any) => (
                          <Table.Tr key={d.id}>
                            <Table.Td>
                              <Text fw={600} size="xs">
                                {d.retailerName}
                              </Text>
                            </Table.Td>
                            <Table.Td>
                              <Text size="xs">{d.productName}</Text>
                            </Table.Td>
                            <Table.Td>
                              <Badge color={d.quantity === 0 ? "red" : d.quantity <= 5 ? "orange" : "teal"} size="xs">
                                {d.quantity} ({d.stockStatus})
                              </Badge>
                            </Table.Td>
                            <Table.Td>
                              <Badge size="xs" color="violet">
                                {d.demandLevel}
                              </Badge>
                            </Table.Td>
                          </Table.Tr>
                        ))}
                      </Table.Tbody>
                    </Table>
                  </Tabs.Panel>

                  <Tabs.Panel value="shortages" pt="sm">
                    <Table verticalSpacing="xs">
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th>Retailer Facing Shortage</Table.Th>
                          <Table.Th>Product</Table.Th>
                          <Table.Th>Remaining Stock</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {inspectedData.shortages.map((s: any) => (
                          <Table.Tr key={s.id}>
                            <Table.Td>
                              <Text fw={600} size="xs">
                                {s.retailerName}
                              </Text>
                            </Table.Td>
                            <Table.Td>
                              <Text size="xs">{s.productName}</Text>
                            </Table.Td>
                            <Table.Td>
                              <Badge color="red" size="xs">
                                {s.quantity === 0 ? "OUT OF STOCK" : `${s.quantity} remaining`}
                              </Badge>
                            </Table.Td>
                          </Table.Tr>
                        ))}
                      </Table.Tbody>
                    </Table>
                  </Tabs.Panel>
                </Tabs>
              )}

              {/* 4. MANUFACTURER DRILLDOWN */}
              {inspectedData.business && inspectedData.account.role === "MANUFACTURER" && (
                <Tabs defaultValue="products" color="teal">
                  <Tabs.List>
                    <Tabs.Tab value="products">Manufactured Lines ({inspectedData.productsManufactured?.length || 0})</Tabs.Tab>
                    <Tabs.Tab value="inventory">Channel Shelves ({inspectedData.channelInventory?.length || 0})</Tabs.Tab>
                  </Tabs.List>

                  <Tabs.Panel value="products" pt="sm">
                    <Table verticalSpacing="xs">
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th>Product</Table.Th>
                          <Table.Th>SKU</Table.Th>
                          <Table.Th>Total Channel Stock</Table.Th>
                          <Table.Th>Sales Velocity</Table.Th>
                          <Table.Th>Demand Signal</Table.Th>
                          <Table.Th>Shortage Alert</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {inspectedData.productsManufactured.map((p: any) => (
                          <Table.Tr key={p.id}>
                            <Table.Td>
                              <Text fw={600} size="xs">
                                {p.name}
                              </Text>
                            </Table.Td>
                            <Table.Td>
                              <Badge variant="outline" color="gray" size="xs">
                                {p.sku}
                              </Badge>
                            </Table.Td>
                            <Table.Td>
                              <Badge color={p.totalChannelStock === 0 ? "red" : p.totalChannelStock <= 10 ? "orange" : "teal"} size="xs">
                                {p.totalChannelStock} units
                              </Badge>
                            </Table.Td>
                            <Table.Td>
                              <Text size="xs">{p.totalSales} sold</Text>
                            </Table.Td>
                            <Table.Td>
                              <Badge size="xs" color="teal">
                                {p.demandLevel}
                              </Badge>
                            </Table.Td>
                            <Table.Td>
                              <Badge color={p.shortage === "YES" ? "red" : "gray"} size="xs">
                                {p.shortage}
                              </Badge>
                            </Table.Td>
                          </Table.Tr>
                        ))}
                      </Table.Tbody>
                    </Table>
                  </Tabs.Panel>

                  <Tabs.Panel value="inventory" pt="sm">
                    <Table verticalSpacing="xs">
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th>Retail Partner Store</Table.Th>
                          <Table.Th>Product</Table.Th>
                          <Table.Th>Stock on Shelf</Table.Th>
                          <Table.Th>Status</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {inspectedData.channelInventory.map((item: any, idx: number) => (
                          <Table.Tr key={idx}>
                            <Table.Td>
                              <Text fw={600} size="xs">
                                {item.retailerName}
                              </Text>
                            </Table.Td>
                            <Table.Td>
                              <Text size="xs">{item.productName}</Text>
                            </Table.Td>
                            <Table.Td>
                              <Text size="xs">{item.stock} units</Text>
                            </Table.Td>
                            <Table.Td>
                              <Badge color={item.status === "OUT_OF_STOCK" ? "red" : item.status === "LOW_STOCK" ? "orange" : "teal"} size="xs">
                                {item.status}
                              </Badge>
                            </Table.Td>
                          </Table.Tr>
                        ))}
                      </Table.Tbody>
                    </Table>
                  </Tabs.Panel>
                </Tabs>
              )}
            </Stack>
          )}
        </Modal>
      </Stack>
    </Container>
  );
}
