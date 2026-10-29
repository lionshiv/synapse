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
  SegmentedControl,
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

export default function SupplierDashboardPage() {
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

  // Fetch Supplier Dashboard data
  const dashboardQuery = useQuery({
    queryKey: ["supplier_dashboard", currentUser?.supplierId],
    queryFn: async () => {
      const res = await fetch("/api/supplier/dashboard");
      if (res.status === 403) {
        throw new Error("ACCESS_DENIED");
      }
      if (!res.ok) throw new Error("Could not load supplier data.");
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
  if (dashboardQuery.error?.message === "ACCESS_DENIED" || !currentUser || (currentUser.role !== "SUPPLIER" && currentUser.role !== "ADMIN")) {
    return (
      <Container size="sm" py={80}>
        <Alert color="red" radius="md" title="Access Restricted">
          <Text size="sm">
            This dashboard is reserved for registered Suppliers and Administrators. Your current role is <b>{currentUser?.role || "GUEST"}</b>.
          </Text>
          <Group mt="md">
            <Button component={Link} href="/login" color="violet">
              Sign In with Supplier Account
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
  const supplier = data?.supplier;
  const products = data?.products || [];
  const retailerDemand = data?.retailerDemand || [];
  const shortages = data?.shortages || [];
  const opportunities = data?.opportunities || [];

  return (
    <Container size="lg" py="xl">
      <Stack gap="lg">
        {/* Header */}
        <Group justify="space-between" align="center" wrap="wrap">
          <div>
            <Group gap="xs" align="center">
              <Badge color="blue" size="md">
                SUPPLIER B2B HUB
              </Badge>
              {supplier?.category && (
                <Badge variant="outline" color="gray" size="sm">
                  {supplier.category}
                </Badge>
              )}
            </Group>
            <Title order={1} size="28px" fw={800} c="dark.9" mt={4}>
              {supplier?.companyName || "Supplier Dashboard"}
            </Title>
            <Text size="sm" c="dimmed">
              Real-time retailer inventory visibility, demand signals & stock shortage intelligence
            </Text>
          </div>

          <Group gap="xs">
            <Badge variant="light" color="blue" size="lg">
              {supplier?.distance ? `${supplier.distance} km from Hub` : "Local Area"}
            </Badge>
          </Group>
        </Group>

        {dashboardQuery.isLoading && (
          <Group justify="center" py="xl">
            <Loader color="blue" />
          </Group>
        )}

        {dashboardQuery.isError && dashboardQuery.error.message !== "ACCESS_DENIED" && (
          <Alert color="red" radius="md">
            Unable to load supplier dashboard data. Please try again.
          </Alert>
        )}

        {data && (
          <>
            {/* KPI Overview Grid */}
            <SimpleGrid cols={{ base: 1, sm: 2, md: 4 }} spacing="md">
              <Card withBorder radius="md" p="md" bg="white">
                <Text size="xs" fw={700} c="dimmed">
                  PRODUCTS SUPPLIED
                </Text>
                <Title order={2} size="24px" fw={800} c="blue.8">
                  {kpis?.totalSuppliedProducts ?? 0}
                </Title>
                <Text size="xs" c="dimmed">
                  Items in your B2B supply portfolio
                </Text>
              </Card>

              <Card withBorder radius="md" p="md" bg="white">
                <Text size="xs" fw={700} c="dimmed">
                  RETAILERS OUT OF STOCK
                </Text>
                <Title order={2} size="24px" fw={800} c="red.8">
                  {kpis?.outOfStockRetailers ?? 0}
                </Title>
                <Text size="xs" c="red.6" fw={600}>
                  Immediate restock needed
                </Text>
              </Card>

              <Card withBorder radius="md" p="md" bg="white">
                <Text size="xs" fw={700} c="dimmed">
                  LOW STOCK ALERTS (≤ 5)
                </Text>
                <Title order={2} size="24px" fw={800} c="orange.8">
                  {kpis?.lowStockRetailers ?? 0}
                </Title>
                <Text size="xs" c="dimmed">
                  Stores approaching depletion
                </Text>
              </Card>

              <Card withBorder radius="md" p="md" bg="white">
                <Text size="xs" fw={700} c="dimmed">
                  VERIFIED MARKET SALES
                </Text>
                <Title order={2} size="24px" fw={800} c="green.8">
                  {kpis?.totalMarketSales ?? 0} units
                </Title>
                <Text size="xs" c="dimmed">
                  Total pickup + POS sales in network
                </Text>
              </Card>
            </SimpleGrid>

            {/* Navigation Tabs for All 6 Sections */}
            <Tabs value={activeTab} onChange={setActiveTab} color="blue">
              <Tabs.List>
                <Tabs.Tab value="overview">Overview</Tabs.Tab>
                <Tabs.Tab value="products">My Products ({products.length})</Tabs.Tab>
                <Tabs.Tab value="demand">Retailer Demand ({retailerDemand.length})</Tabs.Tab>
                <Tabs.Tab value="shortages">
                  Stock Shortages
                  {shortages.length > 0 && (
                    <Badge color="red" size="xs" ml={6} circle>
                      {shortages.length}
                    </Badge>
                  )}
                </Tabs.Tab>
                <Tabs.Tab value="opportunities">Supply Opportunities ({opportunities.length})</Tabs.Tab>
                <Tabs.Tab value="profile">Profile</Tabs.Tab>
              </Tabs.List>

              {/* TAB 1: OVERVIEW */}
              <Tabs.Panel value="overview" pt="md">
                <Stack gap="md">
                  <Alert color="blue" radius="md" title="Live B2B Supply Network Active">
                    You are connected to local retailers in Latur. This dashboard isolates <b>only the products you supply</b>, allowing you to monitor stock depletion and fulfill wholesale restock orders before stores run out.
                  </Alert>

                  {/* Highlights Grid */}
                  <SimpleGrid cols={{ base: 1, md: 2 }} spacing="md">
                    <Card withBorder radius="md" p="md" bg="white">
                      <Title order={3} size="16px" fw={700} mb="sm">
                        🚨 Urgent Restock Shortages
                      </Title>
                      {shortages.length === 0 ? (
                        <Text size="sm" c="dimmed">
                          All local retailers currently have adequate inventory for your products.
                        </Text>
                      ) : (
                        <Stack gap="xs">
                          {shortages.slice(0, 4).map((s: any) => (
                            <Group key={s.id} justify="space-between" p="xs" style={{ background: "#F8FAFC", borderRadius: 6 }}>
                              <div>
                                <Text fw={600} size="sm">
                                  {s.retailerName}
                                </Text>
                                <Text size="xs" c="dimmed">
                                  {s.productName} ({s.sku})
                                </Text>
                              </div>
                              <Badge color={s.currentStock === 0 ? "red" : "orange"} size="sm">
                                {s.currentStock === 0 ? "Out of Stock" : `${s.currentStock} left`}
                              </Badge>
                            </Group>
                          ))}
                        </Stack>
                      )}
                    </Card>

                    <Card withBorder radius="md" p="md" bg="white">
                      <Title order={3} size="16px" fw={700} mb="sm">
                        💡 High-Demand Restock Opportunities
                      </Title>
                      {opportunities.length === 0 ? (
                        <Text size="sm" c="dimmed">
                          No pending opportunities at this time.
                        </Text>
                      ) : (
                        <Stack gap="xs">
                          {opportunities.slice(0, 4).map((opp: any, idx: number) => (
                            <Group key={idx} justify="space-between" p="xs" style={{ background: "#F8FAFC", borderRadius: 6 }}>
                              <div>
                                <Text fw={600} size="sm">
                                  {opp.retailerName}
                                </Text>
                                <Text size="xs" c="dimmed">
                                  {opp.productName} • Suggested: {opp.suggestedRestockQty} units
                                </Text>
                              </div>
                              <Badge color="violet" size="sm">
                                ₹{opp.estimatedOrderValue.toFixed(2)}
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
                        <Table.Th>Product Name</Table.Th>
                        <Table.Th>SKU</Table.Th>
                        <Table.Th>Category</Table.Th>
                        <Table.Th>Base Price</Table.Th>
                        <Table.Th>Verified Network Sales</Table.Th>
                        <Table.Th>Demand Signal</Table.Th>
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
                              {p.description}
                            </Text>
                          </Table.Td>
                          <Table.Td>
                            <Badge variant="outline" color="gray" size="xs">
                              {p.sku}
                            </Badge>
                          </Table.Td>
                          <Table.Td>
                            <Text size="sm">{p.category}</Text>
                          </Table.Td>
                          <Table.Td>
                            <Text fw={600} size="sm">
                              ₹{p.price.toFixed(2)}
                            </Text>
                          </Table.Td>
                          <Table.Td>
                            <Text size="sm" fw={600}>
                              {p.totalSales} sold
                            </Text>
                          </Table.Td>
                          <Table.Td>
                            <Badge
                              color={
                                p.demandLevel === "HIGH"
                                  ? "red"
                                  : p.demandLevel === "MEDIUM"
                                  ? "orange"
                                  : p.demandLevel === "LOW"
                                  ? "blue"
                                  : "gray"
                              }
                              size="sm"
                            >
                              {p.demandLabel}
                            </Badge>
                          </Table.Td>
                        </Table.Tr>
                      ))}
                    </Table.Tbody>
                  </Table>
                </Card>
              </Tabs.Panel>

              {/* TAB 3: RETAILER DEMAND */}
              <Tabs.Panel value="demand" pt="md">
                <Card withBorder radius="md" p={0} bg="white" style={{ overflowX: "auto" }}>
                  <Table striped highlightOnHover verticalSpacing="sm" horizontalSpacing="md">
                    <Table.Thead>
                      <Table.Tr>
                        <Table.Th>Retailer Store</Table.Th>
                        <Table.Th>Supplied Product</Table.Th>
                        <Table.Th>Live Stock</Table.Th>
                        <Table.Th>Store Price</Table.Th>
                        <Table.Th>Stock Status</Table.Th>
                        <Table.Th>Demand Signal</Table.Th>
                      </Table.Tr>
                    </Table.Thead>
                    <Table.Tbody>
                      {retailerDemand.map((item: any) => (
                        <Table.Tr key={item.id}>
                          <Table.Td>
                            <Text fw={600} size="sm">
                              {item.retailerName}
                            </Text>
                            <Text size="xs" c="dimmed">
                              {item.retailerCategory}
                            </Text>
                          </Table.Td>
                          <Table.Td>
                            <Text size="sm">{item.productName}</Text>
                            <Text size="xs" c="dimmed">
                              {item.sku}
                            </Text>
                          </Table.Td>
                          <Table.Td>
                            <Text fw={700} size="sm">
                              {item.currentStock} units
                            </Text>
                          </Table.Td>
                          <Table.Td>
                            <Text size="sm">₹{item.retailerPrice.toFixed(2)}</Text>
                          </Table.Td>
                          <Table.Td>
                            <Badge
                              color={
                                item.stockStatus === "OUT_OF_STOCK"
                                  ? "red"
                                  : item.stockStatus === "LOW_STOCK"
                                  ? "orange"
                                  : "green"
                              }
                              size="sm"
                            >
                              {item.stockStatus.replace(/_/g, " ")}
                            </Badge>
                          </Table.Td>
                          <Table.Td>
                            <Badge color={item.demandColor} size="sm" variant="light">
                              {item.demandLabel} ({item.totalSales} sold)
                            </Badge>
                          </Table.Td>
                        </Table.Tr>
                      ))}
                    </Table.Tbody>
                  </Table>
                </Card>
              </Tabs.Panel>

              {/* TAB 4: STOCK SHORTAGES */}
              <Tabs.Panel value="shortages" pt="md">
                <Card withBorder radius="md" p={0} bg="white" style={{ overflowX: "auto" }}>
                  {shortages.length === 0 ? (
                    <Alert color="green" radius="md" m="md">
                      Zero shortages reported. All retailers currently have stock levels greater than 5 units.
                    </Alert>
                  ) : (
                    <Table striped highlightOnHover verticalSpacing="sm" horizontalSpacing="md">
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th>Retailer</Table.Th>
                          <Table.Th>Product</Table.Th>
                          <Table.Th>Remaining Stock</Table.Th>
                          <Table.Th>Severity</Table.Th>
                          <Table.Th>Demand Context</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {shortages.map((s: any) => (
                          <Table.Tr key={s.id}>
                            <Table.Td>
                              <Text fw={700} size="sm">
                                {s.retailerName}
                              </Text>
                            </Table.Td>
                            <Table.Td>
                              <Text size="sm">{s.productName}</Text>
                              <Text size="xs" c="dimmed">
                                {s.sku}
                              </Text>
                            </Table.Td>
                            <Table.Td>
                              <Text fw={700} c={s.currentStock === 0 ? "red" : "orange"} size="sm">
                                {s.currentStock} units
                              </Text>
                            </Table.Td>
                            <Table.Td>
                              <Badge color={s.currentStock === 0 ? "red" : "orange"} size="sm">
                                {s.currentStock === 0 ? "CRITICAL OUT OF STOCK" : "LOW STOCK WARNING"}
                              </Badge>
                            </Table.Td>
                            <Table.Td>
                              <Text size="xs" c="dimmed">
                                {s.demandLabel} ({s.totalSales} verified customer sales)
                              </Text>
                            </Table.Td>
                          </Table.Tr>
                        ))}
                      </Table.Tbody>
                    </Table>
                  )}
                </Card>
              </Tabs.Panel>

              {/* TAB 5: SUPPLY OPPORTUNITIES */}
              <Tabs.Panel value="opportunities" pt="md">
                <Card withBorder radius="md" p={0} bg="white" style={{ overflowX: "auto" }}>
                  {opportunities.length === 0 ? (
                    <Alert color="gray" radius="md" m="md">
                      No active restock opportunities found.
                    </Alert>
                  ) : (
                    <Table striped highlightOnHover verticalSpacing="sm" horizontalSpacing="md">
                      <Table.Thead>
                        <Table.Tr>
                          <Table.Th>Target Retailer</Table.Th>
                          <Table.Th>Product</Table.Th>
                          <Table.Th>Current Stock</Table.Th>
                          <Table.Th>Priority</Table.Th>
                          <Table.Th>Recommended Restock</Table.Th>
                          <Table.Th>Estimated Wholesale Value</Table.Th>
                        </Table.Tr>
                      </Table.Thead>
                      <Table.Tbody>
                        {opportunities.map((opp: any, idx: number) => (
                          <Table.Tr key={idx}>
                            <Table.Td>
                              <Text fw={700} size="sm">
                                {opp.retailerName}
                              </Text>
                            </Table.Td>
                            <Table.Td>
                              <Text size="sm">{opp.productName}</Text>
                              <Text size="xs" c="dimmed">
                                {opp.sku}
                              </Text>
                            </Table.Td>
                            <Table.Td>
                              <Text size="sm" c={opp.currentStock === 0 ? "red" : "orange"} fw={700}>
                                {opp.currentStock} units
                              </Text>
                            </Table.Td>
                            <Table.Td>
                              <Badge color={opp.priority === "URGENT" ? "red" : "blue"} size="sm">
                                {opp.priority}
                              </Badge>
                            </Table.Td>
                            <Table.Td>
                              <Text size="sm" fw={600}>
                                +{opp.suggestedRestockQty} units
                              </Text>
                            </Table.Td>
                            <Table.Td>
                              <Text fw={700} size="sm" c="blue.8">
                                ₹{opp.estimatedOrderValue.toFixed(2)}
                              </Text>
                            </Table.Td>
                          </Table.Tr>
                        ))}
                      </Table.Tbody>
                    </Table>
                  )}
                </Card>
              </Tabs.Panel>

              {/* TAB 6: PROFILE */}
              <Tabs.Panel value="profile" pt="md">
                <Card withBorder radius="md" p="lg" bg="white">
                  <Stack gap="md">
                    <Title order={3} size="18px" fw={700}>
                      Supplier Company Profile
                    </Title>
                    <SimpleGrid cols={{ base: 1, sm: 2 }} spacing="md">
                      <div>
                        <Text size="xs" fw={700} c="dimmed">
                          COMPANY NAME
                        </Text>
                        <Text size="sm" fw={600}>
                          {supplier?.companyName}
                        </Text>
                      </div>

                      <div>
                        <Text size="xs" fw={700} c="dimmed">
                          SUPPLY CATEGORY
                        </Text>
                        <Text size="sm">{supplier?.category}</Text>
                      </div>

                      <div>
                        <Text size="xs" fw={700} c="dimmed">
                          CONTACT PERSON
                        </Text>
                        <Text size="sm">{supplier?.contactName}</Text>
                      </div>

                      <div>
                        <Text size="xs" fw={700} c="dimmed">
                          EMAIL ID
                        </Text>
                        <Text size="sm">{supplier?.email}</Text>
                      </div>

                      <div>
                        <Text size="xs" fw={700} c="dimmed">
                          PHONE / MOBILE
                        </Text>
                        <Text size="sm">{supplier?.phone}</Text>
                      </div>

                      <div>
                        <Text size="xs" fw={700} c="dimmed">
                          PERSISTED PROTOTYPE LOCATION
                        </Text>
                        <Text size="sm">
                          {supplier?.distance} km from reference customer ({supplier?.address})
                        </Text>
                      </div>
                    </SimpleGrid>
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
