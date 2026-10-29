"use client";

import {
  Alert,
  Badge,
  Button,
  Card,
  Container,
  Group,
  Loader,
  Paper,
  SimpleGrid,
  Stack,
  Table,
  Text,
  Title,
} from "@mantine/core";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";

export default function RetailerOverviewPage() {
  // Fetch current session
  const authQuery = useQuery({
    queryKey: ["auth_me"],
    queryFn: async () => {
      const res = await fetch("/api/auth/me");
      if (!res.ok) return { user: null };
      return res.json();
    },
  });

  const currentUser = authQuery.data?.user;

  // Fetch Retailer Overview Data
  const overviewQuery = useQuery({
    queryKey: ["retailer_overview", currentUser?.retailerId],
    queryFn: async () => {
      const res = await fetch("/api/retailer/overview");
      if (res.status === 403) {
        throw new Error("ACCESS_DENIED");
      }
      if (!res.ok) throw new Error("Could not load retailer data.");
      return res.json();
    },
    enabled: !!currentUser,
    refetchInterval: 5000,
  });

  if (authQuery.isLoading) {
    return (
      <Container size="lg" py={80}>
        <Group justify="center">
          <Loader color="blue" size="lg" />
        </Group>
      </Container>
    );
  }

  // Unauthorized access guard
  if (
    overviewQuery.error?.message === "ACCESS_DENIED" ||
    !currentUser ||
    (currentUser.role !== "RETAILER" && currentUser.role !== "ADMIN")
  ) {
    return (
      <Container size="sm" py={80}>
        <Alert color="red" radius="md" title="Access Restricted">
          <Text size="sm">
            This dashboard is reserved for registered Retailers and Administrators. Your current role is <b>{currentUser?.role || "GUEST"}</b>.
          </Text>
          <Group mt="md">
            <Button component={Link} href="/login" color="blue">
              Sign In with Retailer Account
            </Button>
            <Button component={Link} href="/" variant="default">
              Return Home
            </Button>
          </Group>
        </Alert>
      </Container>
    );
  }

  const data = overviewQuery.data;
  const kpis = data?.kpis;
  const retailer = data?.retailer;
  const lowStockItems = data?.lowStockItems || [];
  const recentOrders = data?.recentOrders || [];
  const recentBills = data?.recentBills || [];

  return (
    <Container size="lg" py="xl">
      <Stack gap="lg">
        {/* Header */}
        <Group justify="space-between" align="center" wrap="wrap">
          <div>
            <Group gap="xs" align="center">
              <Badge color="blue" size="md">
                RETAIL STORE DASHBOARD
              </Badge>
              {retailer?.category && (
                <Badge variant="outline" color="gray" size="sm">
                  {retailer.category}
                </Badge>
              )}
            </Group>
            <Title order={1} size="28px" fw={800} c="dark.9" mt={4}>
              {retailer?.name || "Retailer Overview"}
            </Title>
            <Text size="sm" c="dimmed">
              {retailer?.address} • Phone: {retailer?.phone}
            </Text>
          </div>

          <Group gap="xs">
            <Button component={Link} href="/retailer/billing" color="blue" variant="filled">
              + New Bill
            </Button>
            <Button component={Link} href="/retailer/inventory" variant="light" color="blue">
              Manage Inventory
            </Button>
          </Group>
        </Group>

        {overviewQuery.isLoading && (
          <Group justify="center" py="xl">
            <Loader color="blue" />
          </Group>
        )}

        {data && (
          <>
            {/* KPI Cards */}
            <SimpleGrid cols={{ base: 1, sm: 2, md: 4 }} spacing="md">
              <Card withBorder radius="md" p="md" bg="white">
                <Text size="xs" fw={700} c="dimmed">
                  CATALOG ITEMS
                </Text>
                <Title order={2} size="24px" fw={800} c="blue.8">
                  {kpis?.totalInventoryCount ?? 0}
                </Title>
                <Text size="xs" c="dimmed">
                  Active products in store
                </Text>
              </Card>

              <Card withBorder radius="md" p="md" bg="white">
                <Text size="xs" fw={700} c="dimmed">
                  LOW STOCK ALERTS (≤ 5)
                </Text>
                <Title order={2} size="24px" fw={800} c={kpis?.lowStockCount > 0 ? "red.8" : "green.8"}>
                  {kpis?.lowStockCount ?? 0}
                </Title>
                <Text size="xs" c={kpis?.lowStockCount > 0 ? "red.6" : "dimmed"} fw={kpis?.lowStockCount > 0 ? 600 : 400}>
                  {kpis?.lowStockCount > 0 ? "Items needing replenishment" : "Inventory levels healthy"}
                </Text>
              </Card>

              <Card withBorder radius="md" p="md" bg="white">
                <Text size="xs" fw={700} c="dimmed">
                  PENDING PICKUP ORDERS
                </Text>
                <Title order={2} size="24px" fw={800} c="orange.8">
                  {kpis?.pendingOrdersCount ?? 0}
                </Title>
                <Text size="xs" c="dimmed">
                  Awaiting customer collection
                </Text>
              </Card>

              <Card withBorder radius="md" p="md" bg="white">
                <Text size="xs" fw={700} c="dimmed">
                  TOTAL STORE REVENUE
                </Text>
                <Title order={2} size="24px" fw={800} c="green.8">
                  ₹{(kpis?.combinedTotal ?? 0).toFixed(2)}
                </Title>
                <Text size="xs" c="dimmed">
                  {kpis?.totalBillsCount ?? 0} offline bills + {kpis?.totalOrdersCount ?? 0} orders
                </Text>
              </Card>
            </SimpleGrid>

            {/* Quick Access Modules */}
            <Title order={2} size="20px" fw={700} mt="md">
              Store Operations
            </Title>
            <SimpleGrid cols={{ base: 1, sm: 2, md: 4 }} spacing="md">
              <Card
                withBorder
                radius="md"
                p="md"
                bg="white"
                component={Link}
                href="/retailer/inventory"
                style={{ textDecoration: "none", cursor: "pointer", transition: "transform 0.15s ease" }}
              >
                <Group justify="space-between" mb="xs">
                  <Text fw={700} size="md" c="blue.8">
                    📦 Inventory
                  </Text>
                  <Badge size="xs" color="blue">
                    {kpis?.totalInventoryCount ?? 0} items
                  </Badge>
                </Group>
                <Text size="xs" c="dimmed">
                  Update stock levels, add items, set custom prices, and view live demand signals.
                </Text>
              </Card>

              <Card
                withBorder
                radius="md"
                p="md"
                bg="white"
                component={Link}
                href="/retailer/billing"
                style={{ textDecoration: "none", cursor: "pointer", transition: "transform 0.15s ease" }}
              >
                <Group justify="space-between" mb="xs">
                  <Text fw={700} size="md" c="teal.8">
                    📝 Create Bill
                  </Text>
                  <Badge size="xs" color="teal">
                    Instant POS
                  </Badge>
                </Group>
                <Text size="xs" c="dimmed">
                  Process in-store walk-in sales with automatic stock deduction and instant bill generation.
                </Text>
              </Card>

              <Card
                withBorder
                radius="md"
                p="md"
                bg="white"
                component={Link}
                href="/retailer/history"
                style={{ textDecoration: "none", cursor: "pointer", transition: "transform 0.15s ease" }}
              >
                <Group justify="space-between" mb="xs">
                  <Text fw={700} size="md" c="violet.8">
                    📊 Bill History
                  </Text>
                  <Badge size="xs" color="violet">
                    3-Way Filter
                  </Badge>
                </Group>
                <Text size="xs" c="dimmed">
                  Filter offline POS bills, online pickup orders, or combined transaction history.
                </Text>
              </Card>

              <Card
                withBorder
                radius="md"
                p="md"
                bg="white"
                component={Link}
                href="/retailer/orders"
                style={{ textDecoration: "none", cursor: "pointer", transition: "transform 0.15s ease" }}
              >
                <Group justify="space-between" mb="xs">
                  <Text fw={700} size="md" c="orange.8">
                    🛒 Customer Orders
                  </Text>
                  <Badge size="xs" color="orange">
                    {kpis?.pendingOrdersCount ?? 0} pending
                  </Badge>
                </Group>
                <Text size="xs" c="dimmed">
                  Review and fulfill customer click-and-collect orders with live status tracking.
                </Text>
              </Card>
            </SimpleGrid>

            {/* Low Stock Watchlist & Recent Activity */}
            <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md" mt="md">
              <Card withBorder radius="md" p="md" bg="white">
                <Group justify="space-between" mb="sm">
                  <Title order={3} size="16px" fw={700}>
                    ⚠️ Low Stock Watchlist
                  </Title>
                  <Button component={Link} href="/retailer/inventory" variant="subtle" size="xs">
                    View All
                  </Button>
                </Group>

                {lowStockItems.length === 0 ? (
                  <Text size="sm" c="dimmed" py="md" ta="center">
                    All store items have adequate stock (more than 5 units).
                  </Text>
                ) : (
                  <Table verticalSpacing="xs">
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th>Product</Table.Th>
                        <Table.Th>SKU</Table.Th>
                        <Table.Th>Quantity</Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {lowStockItems.map((item: any) => (
                        <Table.Tr key={item.id}>
                          <Table.Td>
                            <Text fw={600} size="sm">
                              {item.productName}
                            </Text>
                          </Table.Td>
                          <Table.Td>
                            <Badge variant="outline" color="gray" size="xs">
                              {item.sku}
                            </Badge>
                          </Table.Td>
                          <Table.Td>
                            <Badge color={item.quantity === 0 ? "red" : "orange"} size="sm">
                              {item.quantity === 0 ? "Out of Stock" : `${item.quantity} left`}
                            </Badge>
                          </Table.Td>
                        </Table.Tr>
                      ))}
                    </Table.Tbody>
                  </Table>
                )}
              </Card>

              <Card withBorder radius="md" p="md" bg="white">
                <Group justify="space-between" mb="sm">
                  <Title order={3} size="16px" fw={700}>
                    🕒 Recent Store Transactions
                  </Title>
                  <Button component={Link} href="/retailer/history" variant="subtle" size="xs">
                    Full History
                  </Button>
                </Group>

                {recentBills.length === 0 && recentOrders.length === 0 ? (
                  <Text size="sm" c="dimmed" py="md" ta="center">
                    No transactions recorded yet.
                  </Text>
                ) : (
                  <Stack gap="xs">
                    {recentBills.slice(0, 3).map((b: any) => (
                      <Group key={b.id} justify="space-between" p="xs" style={{ background: "#F8FAFC", borderRadius: 6 }}>
                        <div>
                          <Group gap="xs">
                            <Badge color="blue" size="xs">
                              POS BILL
                            </Badge>
                            <Text fw={600} size="sm">
                              {b.billNumber}
                            </Text>
                          </Group>
                          <Text size="xs" c="dimmed">
                            {new Date(b.createdAt).toLocaleDateString()} • {b.itemCount} items
                          </Text>
                        </div>
                        <Text fw={700} size="sm" c="green.8">
                          ₹{b.total.toFixed(2)}
                        </Text>
                      </Group>
                    ))}

                    {recentOrders.slice(0, 3).map((o: any) => (
                      <Group key={o.id} justify="space-between" p="xs" style={{ background: "#F8FAFC", borderRadius: 6 }}>
                        <div>
                          <Group gap="xs">
                            <Badge color="orange" size="xs">
                              ORDER
                            </Badge>
                            <Text fw={600} size="sm">
                              {o.orderNumber}
                            </Text>
                          </Group>
                          <Text size="xs" c="dimmed">
                            {o.customerName} • {o.itemCount} items
                          </Text>
                        </div>
                        <Group gap="xs">
                          <Badge size="xs" color={o.status === "COMPLETED" ? "green" : o.status === "PENDING" ? "orange" : "blue"}>
                            {o.status}
                          </Badge>
                          <Text fw={700} size="sm" c="green.8">
                            ₹{o.total.toFixed(2)}
                          </Text>
                        </Group>
                      </Group>
                    ))}
                  </Stack>
                )}
              </Card>
            </SimpleGrid>
          </>
        )}
      </Stack>
    </Container>
  );
}
