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
  Tabs,
  Text,
  Title,
} from "@mantine/core";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useRouter } from "next/navigation";

export default function ManufacturerDashboardPage() {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<string | null>("overview");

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

  // Fetch Manufacturer Dashboard data
  const dashboardQuery = useQuery({
    queryKey: ["manufacturer_dashboard", currentUser?.manufacturerId],
    queryFn: async () => {
      const res = await fetch("/api/manufacturer/dashboard");
      if (res.status === 403) {
        throw new Error("ACCESS_DENIED");
      }
      if (!res.ok) throw new Error("Could not load manufacturer data.");
      return res.json();
    },
    enabled: !!currentUser,
    refetchInterval: 5000,
  });

  if (authQuery.isLoading) {
    return (
      <Container size="lg" py={80}>
        <Group justify="center">
          <Loader color="teal" size="lg" />
        </Group>
      </Container>
    );
  }

  // Unauthorized access guard
  if (
    dashboardQuery.error?.message === "ACCESS_DENIED" ||
    !currentUser ||
    (currentUser.role !== "MANUFACTURER" && currentUser.role !== "ADMIN")
  ) {
    return (
      <Container size="sm" py={80}>
        <Alert color="red" radius="md" title="Access Restricted">
          <Text size="sm">
            This dashboard is reserved for registered Manufacturers and Administrators. Your current role is <b>{currentUser?.role || "GUEST"}</b>.
          </Text>
          <Group mt="md">
            <Button component={Link} href="/login" color="teal">
              Sign In with Manufacturer Account
            </Button>
            <Button component={Link} href="/" variant="default">
              Return Home
            </Button>
          </Group>
        </Alert>
      </Container>
    );
  }

  const data = dashboardQuery.data;
  const kpis = data?.kpis;
  const manufacturer = data?.manufacturer;
  const products = data?.products || [];
  const demand = data?.demand || [];
  const shortages = data?.shortages || [];
  const productionSignals = data?.productionSignals || [];

  return (
    <Container size="lg" py="xl">
      <Stack gap="lg">
        {/* Header */}
        <Group justify="space-between" align="center" wrap="wrap">
          <div>
            <Group gap="xs" align="center">
              <Badge color="teal" size="md">
                MANUFACTURING FACILITY
              </Badge>
              {manufacturer?.category && (
                <Badge variant="outline" color="gray" size="sm">
                  {manufacturer.category}
                </Badge>
              )}
            </Group>
            <Title order={1} size="28px" fw={800} c="dark.9" mt={4}>
              {manufacturer?.companyName || "Manufacturer Dashboard"}
            </Title>
            <Text size="sm" c="dimmed">
              Direct-from-factory production intelligence, retail channel shortages & demand-aligned manufacturing signals
            </Text>
          </div>

          <Group gap="xs">
            <Badge variant="light" color="teal" size="lg">
              {manufacturer?.distance ? `${manufacturer.distance} km from Central Hub` : "MIDC Industrial Area"}
            </Badge>
          </Group>
        </Group>

        {dashboardQuery.isLoading && (
          <Group justify="center" py="xl">
            <Loader color="teal" />
          </Group>
        )}

        {dashboardQuery.isError && dashboardQuery.error.message !== "ACCESS_DENIED" && (
          <Alert color="red" radius="md">
            Unable to load manufacturer dashboard data. Please try again.
          </Alert>
        )}

        {data && (
          <>
            {/* KPI Overview Grid */}
            <SimpleGrid cols={{ base: 1, sm: 2, md: 4 }} spacing="md">
              <Card withBorder radius="md" p="md" bg="white">
                <Text size="xs" fw={700} c="dimmed">
                  PRODUCTS MANUFACTURED
                </Text>
                <Title order={2} size="24px" fw={800} c="teal.8">
                  {kpis?.totalManufacturedProducts ?? 0}
                </Title>
                <Text size="xs" c="dimmed">
                  Items in production catalog
                </Text>
              </Card>

              <Card withBorder radius="md" p="md" bg="white">
                <Text size="xs" fw={700} c="dimmed">
                  RETAIL CHANNEL STOCK
                </Text>
                <Title order={2} size="24px" fw={800} c="blue.8">
                  {kpis?.totalMarketStock ?? 0} units
                </Title>
                <Text size="xs" c="dimmed">
                  Total inventory in active stores
                </Text>
              </Card>

              <Card withBorder radius="md" p="md" bg="white">
                <Text size="xs" fw={700} c="dimmed">
                  RETAIL SHORTAGES
                </Text>
                <Title order={2} size="24px" fw={800} c={kpis?.shortageCount > 0 ? "red.8" : "green.8"}>
                  {kpis?.shortageCount ?? 0}
                </Title>
                <Text size="xs" c={kpis?.shortageCount > 0 ? "red.6" : "dimmed"} fw={kpis?.shortageCount > 0 ? 600 : 400}>
                  {kpis?.shortageCount > 0 ? "Products facing depleted stores" : "Healthy channel inventory"}
                </Text>
              </Card>

              <Card withBorder radius="md" p="md" bg="white">
                <Text size="xs" fw={700} c="dimmed">
                  HIGH DEMAND SIGNALS
                </Text>
                <Title order={2} size="24px" fw={800} c="violet.8">
                  {kpis?.highDemandProductsCount ?? 0}
                </Title>
                <Text size="xs" c="dimmed">
                  Lines requiring expanded batches
                </Text>
              </Card>
            </SimpleGrid>

            {/* Navigation Tabs for All 6 Sections */}
            <Tabs value={activeTab} onChange={setActiveTab} color="teal">
              <Tabs.List>
                <Tabs.Tab value="overview">Overview</Tabs.Tab>
                <Tabs.Tab value="products">My Products ({products.length})</Tabs.Tab>
                <Tabs.Tab value="demand">Demand ({demand.length})</Tabs.Tab>
                <Tabs.Tab value="shortages">
                  Shortages
                  {shortages.length > 0 && (
                    <Badge color="red" size="xs" ml={6} circle>
                      {shortages.length}
                    </Badge>
                  )}
                </Tabs.Tab>
                <Tabs.Tab value="signals">Production Signals ({productionSignals.length})</Tabs.Tab>
                <Tabs.Tab value="profile">Profile</Tabs.Tab>
              </Tabs.List>

              {/* TAB 1: OVERVIEW */}
              <Tabs.Panel value="overview" pt="md">
                <Stack gap="md">
                  <Alert color="teal" radius="md" title="Production & Channel Intelligence Connected">
                    This manufacturing hub monitors real-world stock levels and order velocity across local retail channels.
                    Only products manufactured by <b>{manufacturer?.companyName}</b> are shown.
                  </Alert>

                  <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
                    <Card withBorder radius="md" p="md" bg="white">
                      <Title order={3} size="16px" fw={700} mb="sm">
                        ⚙️ Active Production Recommendations
                      </Title>
                      {productionSignals.length === 0 ? (
                        <Text size="sm" c="dimmed">
                          All product lines are operating within optimal inventory parameters.
                        </Text>
                      ) : (
                        <Stack gap="xs">
                          {productionSignals.slice(0, 3).map((sig: any, idx: number) => (
                            <Group key={idx} justify="space-between" p="xs" style={{ background: "#F0FDF4", borderRadius: 6 }}>
                              <div>
                                <Text fw={600} size="sm">
                                  {sig.productName}
                                </Text>
                                <Text size="xs" c="dimmed">
                                  Recommended batch: {sig.recommendedBatch} units • Current stock: {sig.marketStock}
                                </Text>
                              </div>
                              <Badge color={sig.signal === "URGENT_SCALE_UP" ? "red" : "teal"} size="sm">
                                {sig.signal === "URGENT_SCALE_UP" ? "URGENT RAMP-UP" : "EXPAND RUN"}
                              </Badge>
                            </Group>
                          ))}
                        </Stack>
                      )}
                    </Card>

                    <Card withBorder radius="md" p="md" bg="white">
                      <Title order={3} size="16px" fw={700} mb="sm">
                        🚨 Critical Channel Shortages
                      </Title>
                      {shortages.length === 0 ? (
                        <Text size="sm" c="dimmed">
                          No store-level inventory shortages detected across your catalog.
                        </Text>
                      ) : (
                        <Stack gap="xs">
                          {shortages.slice(0, 3).map((s: any) => (
                            <Group key={s.id} justify="space-between" p="xs" style={{ background: "#FEF2F2", borderRadius: 6 }}>
                              <div>
                                <Text fw={600} size="sm">
                                  {s.name} ({s.sku})
                                </Text>
                                <Text size="xs" c="red.7">
                                  {s.outOfStockRetailers} stores out of stock • {s.lowStockRetailers} stores low
                                </Text>
                              </div>
                              <Badge color="red" size="sm">
                                Shortage Detected
                              </Badge>
                            </Group>
                          ))}
                        </Stack>
                      )}
                    </Card>
                  </SimpleGrid>
                </Stack>
              </Tabs.Panel>

              {/* TAB 2: MY PRODUCTS */}
              <Tabs.Panel value="products" pt="md">
                <Card withBorder radius="md" p={0} bg="white" style={{ overflowX: "auto" }}>
                  <Table striped highlightOnHover verticalSpacing="sm" horizontalSpacing="md">
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th>Product</Table.Th>
                        <Table.Th>SKU</Table.Th>
                        <Table.Th>Retailer Stock</Table.Th>
                        <Table.Th>Recent Sales</Table.Th>
                        <Table.Th>Orders</Table.Th>
                        <Table.Th>Demand Signal</Table.Th>
                        <Table.Th>Shortage</Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {products.map((p: any) => (
                        <Table.Tr key={p.id}>
                          <Table.Td>
                            <Text fw={600} size="sm">
                              {p.name}
                            </Text>
                            <Text size="xs" c="dimmed">
                              {p.category}
                            </Text>
                          </Table.Td>
                          <Table.Td>
                            <Badge variant="outline" color="gray" size="xs">
                              {p.sku}
                            </Badge>
                          </Table.Td>
                          <Table.Td>
                            <Badge
                              color={p.totalMarketStock === 0 ? "red" : p.totalMarketStock <= 10 ? "orange" : "teal"}
                              variant="light"
                              size="sm"
                            >
                              {p.stockStatus} ({p.totalMarketStock} units)
                            </Badge>
                          </Table.Td>
                          <Table.Td>
                            <Text size="sm" fw={600}>
                              {p.totalSales}
                            </Text>
                          </Table.Td>
                          <Table.Td>
                            <Text size="sm" fw={600}>
                              {p.recentOrders}
                            </Text>
                          </Table.Td>
                          <Table.Td>
                            <Badge color={p.demandColor} size="sm">
                              {p.demandLevel}
                            </Badge>
                          </Table.Td>
                          <Table.Td>
                            <Badge color={p.shortage === "YES" ? "red" : "gray"} size="sm">
                              {p.shortage}
                            </Badge>
                          </Table.Td>
                        </Table.Tr>
                      ))}
                      {products.length === 0 && (
                        <Table.Tr>
                          <Table.Td colSpan={7}>
                            <Text c="dimmed" size="sm" ta="center" py="md">
                              No products currently registered for this manufacturer.
                            </Text>
                          </Table.Td>
                        </Table.Tr>
                      )}
                    </Table.Tbody>
                  </Table>
                </Card>
              </Tabs.Panel>

              {/* TAB 3: DEMAND */}
              <Tabs.Panel value="demand" pt="md">
                <Card withBorder radius="md" p={0} bg="white" style={{ overflowX: "auto" }}>
                  <Table striped highlightOnHover verticalSpacing="sm" horizontalSpacing="md">
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th>Product</Table.Th>
                        <Table.Th>Retailer / Channel</Table.Th>
                        <Table.Th>Store Contact</Table.Th>
                        <Table.Th>Current Shelf Stock</Table.Th>
                        <Table.Th>Channel Sales</Table.Th>
                        <Table.Th>Demand Signal</Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {demand.map((item: any) => (
                        <Table.Tr key={item.id}>
                          <Table.Td>
                            <Text fw={600} size="sm">
                              {item.productName}
                            </Text>
                            <Text size="xs" c="dimmed">
                              {item.sku}
                            </Text>
                          </Table.Td>
                          <Table.Td>
                            <Text fw={600} size="sm">
                              {item.retailerName}
                            </Text>
                            <Text size="xs" c="dimmed">
                              {item.retailerCategory}
                            </Text>
                          </Table.Td>
                          <Table.Td>
                            <Text size="xs" c="dimmed">
                              {item.retailerPhone}
                            </Text>
                          </Table.Td>
                          <Table.Td>
                            <Badge
                              color={item.currentStock === 0 ? "red" : item.currentStock <= 5 ? "orange" : "teal"}
                              size="sm"
                            >
                              {item.currentStock} units ({item.stockStatus})
                            </Badge>
                          </Table.Td>
                          <Table.Td>
                            <Text size="sm" fw={600}>
                              {item.totalSales} units
                            </Text>
                          </Table.Td>
                          <Table.Td>
                            <Badge color={item.demandLevel === "HIGH" ? "violet" : item.demandLevel === "MEDIUM" ? "blue" : "gray"} size="sm">
                              {item.demandLabel}
                            </Badge>
                          </Table.Td>
                        </Table.Tr>
                      ))}
                      {demand.length === 0 && (
                        <Table.Tr>
                          <Table.Td colSpan={6}>
                            <Text c="dimmed" size="sm" ta="center" py="md">
                              No retailer stocking data found for manufactured products.
                            </Text>
                          </Table.Td>
                        </Table.Tr>
                      )}
                    </Table.Tbody>
                  </Table>
                </Card>
              </Tabs.Panel>

              {/* TAB 4: SHORTAGES */}
              <Tabs.Panel value="shortages" pt="md">
                <Stack gap="md">
                  <Text size="sm" c="dimmed">
                    The following product lines are experiencing active shortages or critical depletion across retail partner shelves.
                  </Text>
                  {shortages.length === 0 ? (
                    <Paper withBorder p="xl" radius="md" bg="white" ta="center">
                      <Text fw={600} c="green.8">
                        No active stock shortages.
                      </Text>
                      <Text size="sm" c="dimmed" mt={4}>
                        All retail partners have verified shelf quantities of your manufactured goods.
                      </Text>
                    </Paper>
                  ) : (
                    <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
                      {shortages.map((s: any) => (
                        <Card key={s.id} withBorder radius="md" p="md" bg="white">
                          <Group justify="space-between" align="start">
                            <div>
                              <Text fw={700} size="md">
                                {s.name}
                              </Text>
                              <Text size="xs" c="dimmed">
                                SKU: {s.sku} • Category: {s.category}
                              </Text>
                            </div>
                            <Badge color="red" size="sm">
                              SHORTAGE DETECTED
                            </Badge>
                          </Group>

                          <Group mt="md" gap="xl">
                            <div>
                              <Text size="xs" c="dimmed">
                                Market Stock
                              </Text>
                              <Text fw={700} size="lg" c="red.7">
                                {s.totalMarketStock} units
                              </Text>
                            </div>
                            <div>
                              <Text size="xs" c="dimmed">
                                Out-of-Stock Stores
                              </Text>
                              <Text fw={700} size="lg" c="red.7">
                                {s.outOfStockRetailers}
                              </Text>
                            </div>
                            <div>
                              <Text size="xs" c="dimmed">
                                Low Stock Stores
                              </Text>
                              <Text fw={700} size="lg" c="orange.7">
                                {s.lowStockRetailers}
                              </Text>
                            </div>
                          </Group>

                          <Alert color="orange" radius="sm" mt="md" p="xs">
                            <Text size="xs">
                              <b>Production Guidance:</b> {s.signalLabel}
                            </Text>
                          </Alert>
                        </Card>
                      ))}
                    </SimpleGrid>
                  )}
                </Stack>
              </Tabs.Panel>

              {/* TAB 5: PRODUCTION SIGNALS */}
              <Tabs.Panel value="signals" pt="md">
                <Stack gap="md">
                  <Text size="sm" c="dimmed">
                    Algorithmic production advice generated directly from live consumer sales, customer pickup orders, and store replenishment rates.
                  </Text>
                  {productionSignals.length === 0 ? (
                    <Paper withBorder p="xl" radius="md" bg="white" ta="center">
                      <Text fw={600} c="dimmed">
                        No immediate production batch adjustments required.
                      </Text>
                    </Paper>
                  ) : (
                    <Stack gap="md">
                      {productionSignals.map((sig: any, idx: number) => (
                        <Card key={idx} withBorder radius="md" p="md" bg="white">
                          <Group justify="space-between" wrap="wrap">
                            <div>
                              <Group gap="xs">
                                <Text fw={700} size="md">
                                  {sig.productName}
                                </Text>
                                <Badge
                                  color={sig.signal === "URGENT_SCALE_UP" ? "red" : sig.signal === "INCREASE_BATCH" ? "teal" : "blue"}
                                  size="sm"
                                >
                                  {sig.signal.replace(/_/g, " ")}
                                </Badge>
                              </Group>
                              <Text size="xs" c="dimmed" mt={2}>
                                SKU: {sig.sku} • Total Sales Velocity: {sig.totalSales} units • Current Channel Stock: {sig.marketStock}
                              </Text>
                              <Text size="sm" fw={600} c="dark.8" mt="xs">
                                {sig.signalLabel}
                              </Text>
                            </div>

                            <Stack gap={2} align="flex-end">
                              <Badge color="violet" size="lg">
                                Suggested Batch: {sig.recommendedBatch} units
                              </Badge>
                              <Text size="xs" c="dimmed">
                                Est. Material Cost: ₹{sig.estimatedProductionCost.toFixed(2)}
                              </Text>
                            </Stack>
                          </Group>
                        </Card>
                      ))}
                    </Stack>
                  )}
                </Stack>
              </Tabs.Panel>

              {/* TAB 6: PROFILE */}
              <Tabs.Panel value="profile" pt="md">
                <Card withBorder radius="md" p="lg" bg="white" maw={640}>
                  <Title order={3} size="18px" fw={700} mb="md">
                    Manufacturing Facility Information
                  </Title>
                  <Stack gap="sm">
                    <Group justify="space-between">
                      <Text size="sm" c="dimmed">
                        Facility / Company Name
                      </Text>
                      <Text size="sm" fw={600}>
                        {manufacturer?.companyName}
                      </Text>
                    </Group>
                    <Group justify="space-between">
                      <Text size="sm" c="dimmed">
                        Industry Category
                      </Text>
                      <Text size="sm" fw={600}>
                        {manufacturer?.category} {manufacturer?.customCategory ? `(${manufacturer.customCategory})` : ""}
                      </Text>
                    </Group>
                    <Group justify="space-between">
                      <Text size="sm" c="dimmed">
                        Plant Address
                      </Text>
                      <Text size="sm" fw={600}>
                        {manufacturer?.address || "Latur MIDC Manufacturing Zone"}
                      </Text>
                    </Group>
                    <Group justify="space-between">
                      <Text size="sm" c="dimmed">
                        Distance from Central Hub
                      </Text>
                      <Text size="sm" fw={600}>
                        {manufacturer?.distance ? `${manufacturer.distance} km` : "0.8 km"}
                      </Text>
                    </Group>
                    <Group justify="space-between">
                      <Text size="sm" c="dimmed">
                        Primary Representative
                      </Text>
                      <Text size="sm" fw={600}>
                        {manufacturer?.contactName}
                      </Text>
                    </Group>
                    <Group justify="space-between">
                      <Text size="sm" c="dimmed">
                        Email Address
                      </Text>
                      <Text size="sm" fw={600}>
                        {manufacturer?.email}
                      </Text>
                    </Group>
                    <Group justify="space-between">
                      <Text size="sm" c="dimmed">
                        Direct Phone
                      </Text>
                      <Text size="sm" fw={600}>
                        {manufacturer?.phone}
                      </Text>
                    </Group>
                  </Stack>
                </Card>
              </Tabs.Panel>
            </Tabs>
          </>
        )}
      </Stack>
    </Container>
  );
}
