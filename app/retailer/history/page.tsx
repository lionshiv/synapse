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
  Text,
  Title,
} from "@mantine/core";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";

export default function RetailerHistoryPage() {
  const [filterType, setFilterType] = useState<"all" | "offline" | "online">("all");

  const authQuery = useQuery({
    queryKey: ["auth_me"],
    queryFn: async () => {
      const res = await fetch("/api/auth/me");
      if (!res.ok) return { user: null };
      return res.json();
    },
  });

  const retailerId = authQuery.data?.user?.retailerId;

  const historyQuery = useQuery({
    queryKey: ["retailer_history", retailerId, filterType],
    queryFn: async () => {
      if (!retailerId) return null;
      const res = await fetch(`/api/retailer/history?retailerId=${retailerId}&type=${filterType}`);
      if (!res.ok) throw new Error("Could not load bill history.");
      return res.json();
    },
    enabled: !!retailerId,
    refetchInterval: 5000,
  });

  const records = historyQuery.data?.records || [];

  const totalOfflineRevenue = records
    .filter((r: any) => r.recordType === "OFFLINE_BILL")
    .reduce((sum: number, r: any) => sum + r.total, 0);

  const totalOnlineRevenue = records
    .filter((r: any) => r.recordType === "ONLINE_ORDER")
    .reduce((sum: number, r: any) => sum + r.total, 0);

  return (
    <Container size="lg" py="xl">
      <Stack gap="lg">
        {/* Header */}
        <Group justify="space-between" align="center" wrap="wrap">
          <div>
            <Title order={1} size="28px" fw={800} c="dark.9">
              Retailer Sales & Bill History
            </Title>
            <Text size="sm" c="dimmed">
              Unified ledger of in-store POS walk-in bills and customer online pickup orders
            </Text>
          </div>
          <Group gap="xs">
            <Button component={Link} href="/retailer/billing" variant="default" size="sm">
              🧾 Create Bill
            </Button>
            <Button component={Link} href="/retailer/orders" variant="default" size="sm">
              📋 Pickup Orders
            </Button>
            <Button component={Link} href="/retailer/inventory" color="violet" size="sm">
              📦 Inventory
            </Button>
          </Group>
        </Group>

        {/* KPI Summary Cards */}
        <SimpleGrid cols={{ base: 1, sm: 3 }} spacing="md">
          <Card withBorder radius="md" p="md" bg="white">
            <Text size="xs" fw={700} c="dimmed">
              ALL / COMBINED SALES
            </Text>
            <Title order={2} size="24px" fw={800} c="violet.9">
              ₹{(totalOfflineRevenue + totalOnlineRevenue).toFixed(2)}
            </Title>
            <Text size="xs" c="dimmed">
              {records.length} total transactions recorded
            </Text>
          </Card>

          <Card withBorder radius="md" p="md" bg="white">
            <Text size="xs" fw={700} c="dimmed">
              OFFLINE POS BILLS
            </Text>
            <Title order={2} size="24px" fw={800} c="indigo.8">
              ₹{totalOfflineRevenue.toFixed(2)}
            </Title>
            <Text size="xs" c="dimmed">
              Counter sales directly decremented from inventory
            </Text>
          </Card>

          <Card withBorder radius="md" p="md" bg="white">
            <Text size="xs" fw={700} c="dimmed">
              ONLINE PICKUP ORDERS
            </Text>
            <Title order={2} size="24px" fw={800} c="teal.8">
              ₹{totalOnlineRevenue.toFixed(2)}
            </Title>
            <Text size="xs" c="dimmed">
              Customer web orders accepted at store counter
            </Text>
          </Card>
        </SimpleGrid>

        {/* Filter Tabs */}
        <Card withBorder radius="md" p="md" bg="white">
          <Group justify="space-between" align="center" wrap="wrap" gap="sm">
            <Group gap="xs" align="center">
              <Text size="sm" fw={700} c="dark.8">
                Filter Ledger:
              </Text>
              <SegmentedControl
                color="violet"
                size="xs"
                value={filterType}
                onChange={(val) => setFilterType(val as any)}
                data={[
                  { label: `All / Combined (${historyQuery.data?.totalRecords ?? 0})`, value: "all" },
                  { label: `Offline Bills (${historyQuery.data?.offlineCount ?? 0})`, value: "offline" },
                  { label: `Online Orders (${historyQuery.data?.onlineCount ?? 0})`, value: "online" },
                ]}
              />
            </Group>

            <Badge variant="light" color="violet">
              Live Synchronized (5s)
            </Badge>
          </Group>
        </Card>

        {/* Loading / Error States */}
        {historyQuery.isLoading && (
          <Group justify="center" py="xl">
            <Loader color="violet" />
          </Group>
        )}

        {historyQuery.isError && (
          <Alert color="red" radius="md">
            Unable to fetch history. Please confirm the retailer credentials.
          </Alert>
        )}

        {/* Records Table */}
        {!historyQuery.isLoading && records.length === 0 && (
          <Alert color="gray" radius="md">
            No transactions found matching the selected filter.
          </Alert>
        )}

        {!historyQuery.isLoading && records.length > 0 && (
          <Card withBorder radius="md" p={0} bg="white" style={{ overflowX: "auto" }}>
            <Table striped highlightOnHover verticalSpacing="sm" horizontalSpacing="md">
              <Table.Thead>
                <Table.Tr>
                  <Table.Th>Type</Table.Th>
                  <Table.Th>Reference Number</Table.Th>
                  <Table.Th>Customer</Table.Th>
                  <Table.Th>Items Breakdown</Table.Th>
                  <Table.Th>Total</Table.Th>
                  <Table.Th>Status</Table.Th>
                  <Table.Th>Date & Time</Table.Th>
                </Table.Tr>
              </Table.Thead>
              <Table.Tbody>
                {records.map((r: any) => (
                  <Table.Tr key={r.id}>
                    <Table.Td>
                      {r.recordType === "OFFLINE_BILL" ? (
                        <Badge color="violet" variant="light" size="sm">
                          Offline Bill
                        </Badge>
                      ) : (
                        <Badge color="teal" variant="light" size="sm">
                          Online Order
                        </Badge>
                      )}
                    </Table.Td>
                    <Table.Td>
                      <Text fw={700} size="sm">
                        {r.referenceNumber}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Text size="sm">{r.customerName}</Text>
                      {r.customerPhone !== "-" && (
                        <Text size="xs" c="dimmed">
                          {r.customerPhone}
                        </Text>
                      )}
                    </Table.Td>
                    <Table.Td>
                      <Stack gap={2}>
                        {r.items.map((item: any) => (
                          <Text size="xs" key={item.id}>
                            • {item.productName} × {item.quantity} (₹{item.price})
                          </Text>
                        ))}
                      </Stack>
                    </Table.Td>
                    <Table.Td>
                      <Text fw={700} size="sm" c="violet.9">
                        ₹{r.total.toFixed(2)}
                      </Text>
                    </Table.Td>
                    <Table.Td>
                      <Badge
                        color={
                          r.status === "COMPLETED"
                            ? "green"
                            : r.status === "READY"
                            ? "blue"
                            : r.status === "ACCEPTED"
                            ? "cyan"
                            : r.status === "PENDING"
                            ? "yellow"
                            : "gray"
                        }
                        size="xs"
                      >
                        {r.status}
                      </Badge>
                    </Table.Td>
                    <Table.Td>
                      <Text size="xs" c="dimmed">
                        {new Date(r.createdAt).toLocaleString("en-IN", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </Text>
                    </Table.Td>
                  </Table.Tr>
                ))}
              </Table.Tbody>
            </Table>
          </Card>
        )}
      </Stack>
    </Container>
  );
}
