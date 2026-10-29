"use client";

import {
  Alert,
  Badge,
  Button,
  Card,
  Container,
  Group,
  Loader,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";

type OrderItem = {
  id: string;
  quantity: number;
  price: string;
  subtotal: string;
  product: {
    id: string;
    name: string;
  };
};

type Order = {
  id: string;
  orderNumber: string;
  status: "PENDING" | "ACCEPTED" | "READY" | "COMPLETED" | "CANCELLED";
  total: string;
  createdAt: string;
  retailer: {
    id: string;
    name: string;
    address: string;
    phone: string;
  };
  items: OrderItem[];
};

export default function CustomerOrdersPage() {
  // 1. Fetch demo customer id
  const demoQuery = useQuery({
    queryKey: ["demo"],
    queryFn: async () => {
      const res = await fetch("/api/demo");
      if (!res.ok) throw new Error("Unable to identify demo customer.");
      return res.json() as Promise<{ customerId: string; retailerId: string }>;
    },
  });

  const customerId = demoQuery.data?.customerId;

  // 2. Fetch customer's orders from PostgreSQL
  const ordersQuery = useQuery<Order[]>({
    queryKey: ["customer-orders", customerId],
    queryFn: async () => {
      const res = await fetch(`/api/orders?customerId=${customerId}`);
      if (!res.ok) throw new Error("Unable to load your orders.");
      return res.json();
    },
    enabled: !!customerId,
    // Poll every 3 seconds to keep order status live as retailer updates it
    refetchInterval: 3000,
  });

  const statusColors: Record<string, string> = {
    PENDING: "orange",
    ACCEPTED: "blue",
    READY: "cyan",
    COMPLETED: "green",
    CANCELLED: "red",
  };

  const statusLabels: Record<string, string> = {
    PENDING: "Pending Acceptance",
    ACCEPTED: "Accepted by Store",
    READY: "Ready for Pickup",
    COMPLETED: "Completed",
    CANCELLED: "Cancelled",
  };

  if (demoQuery.isLoading || ordersQuery.isLoading) {
    return (
      <Container size="sm" py="xl">
        <Group justify="center" py="xl">
          <Loader color="violet" />
        </Group>
      </Container>
    );
  }

  if (demoQuery.isError || ordersQuery.isError) {
    return (
      <Container size="sm" py="xl">
        <Alert color="red" title="Error">
          {ordersQuery.error?.message || demoQuery.error?.message || "Unable to load your orders."}
        </Alert>
      </Container>
    );
  }

  const orders = ordersQuery.data ?? [];

  return (
    <Container size="sm" py="xl">
      <Stack gap="lg">
        <Group justify="space-between" align="center">
          <div>
            <Text c="violet" fw={800} size="sm">
              SYNAPSE PICKUP
            </Text>
            <Title order={1}>My Orders</Title>
          </div>
          <Badge color="violet" variant="light">
            Live (3s sync)
          </Badge>
        </Group>

        <Text c="dimmed" size="sm">
          Track real-time status of your store pickup orders.
        </Text>

        {orders.length === 0 ? (
          <Card withBorder p="xl" radius="md">
            <Stack align="center" gap="sm">
              <Text fw={600} size="lg">
                No orders yet.
              </Text>
              <Text c="dimmed" size="sm" ta="center">
                Search local stores and place an order to see your pickup orders here.
              </Text>
              <Button component={Link} href="/search" color="violet">
                Browse Products
              </Button>
            </Stack>
          </Card>
        ) : (
          <Stack gap="md">
            {orders.map((order) => (
              <Card key={order.id} withBorder shadow="xs" radius="md" p="md">
                <Stack gap="sm">
                  <Group justify="space-between" align="flex-start">
                    <div>
                      <Group gap="xs">
                        <Text fw={800} size="md">
                          {order.orderNumber}
                        </Text>
                        <Badge color={statusColors[order.status] ?? "gray"}>
                          {statusLabels[order.status] ?? order.status}
                        </Badge>
                      </Group>
                      <Text size="sm" fw={600} c="dark" mt={4}>
                        Store: {order.retailer.name}
                      </Text>
                      <Text size="xs" c="dimmed">
                        {order.retailer.address}
                      </Text>
                    </div>

                    <Button
                      component={Link}
                      href={`/orders/${order.id}`}
                      variant="light"
                      color="violet"
                      size="xs"
                    >
                      Track Details →
                    </Button>
                  </Group>

                  <Stack gap={4} py={4}>
                    {order.items.map((item) => (
                      <Group key={item.id} justify="space-between">
                        <Text size="sm">
                          {item.product.name} × {item.quantity}
                        </Text>
                        <Text size="sm" fw={600}>
                          ₹{Number(item.subtotal).toFixed(2)}
                        </Text>
                      </Group>
                    ))}
                  </Stack>

                  <Group justify="space-between" pt="xs" style={{ borderTop: "1px solid #f1f3f5" }}>
                    <Text size="xs" c="dimmed">
                      Placed on {new Date(order.createdAt).toLocaleString()}
                    </Text>
                    <Text fw={800} size="md" c="violet">
                      Total: ₹{Number(order.total).toFixed(2)}
                    </Text>
                  </Group>
                </Stack>
              </Card>
            ))}
          </Stack>
        )}
      </Stack>
    </Container>
  );
}
