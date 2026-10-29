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
  Timeline,
  Title,
} from "@mantine/core";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";

type OrderItem = {
  id: string;
  quantity: number;
  price: string;
  subtotal: string;
  product: {
    id: string;
    name: string;
    description: string;
  };
};

type OrderDetail = {
  id: string;
  orderNumber: string;
  status: "PENDING" | "ACCEPTED" | "READY" | "COMPLETED" | "CANCELLED";
  total: string;
  createdAt: string;
  updatedAt: string;
  customer: {
    name: string;
    email: string;
  };
  retailer: {
    id: string;
    name: string;
    address: string;
    phone: string;
  };
  items: OrderItem[];
};

export default function OrderDetailPage() {
  const params = useParams();
  const id = params?.id as string;

  // React Query with conditional polling:
  // Polls active orders (PENDING, ACCEPTED, READY) every 3 seconds.
  // Stops polling once order reaches COMPLETED or CANCELLED.
  const orderQuery = useQuery<OrderDetail>({
    queryKey: ["order-detail", id],
    queryFn: async () => {
      const res = await fetch(`/api/orders/${id}`);
      if (res.status === 404) throw new Error("Order not found.");
      if (!res.ok) throw new Error("Unable to load order details.");
      return res.json();
    },
    refetchInterval: (query) => {
      const status = query.state.data?.status;
      if (status === "COMPLETED" || status === "CANCELLED") {
        return false;
      }
      return 3000;
    },
  });

  if (orderQuery.isLoading) {
    return (
      <Container size="sm" py="xl">
        <Group justify="center" py="xl">
          <Loader color="violet" />
        </Group>
      </Container>
    );
  }

  if (orderQuery.isError) {
    return (
      <Container size="sm" py="xl">
        <Stack gap="md">
          <Alert color="red" title="Error">
            {orderQuery.error.message}
          </Alert>
          <Button component={Link} href="/orders" variant="subtle">
            ← Back to Orders
          </Button>
        </Stack>
      </Container>
    );
  }

  const order = orderQuery.data;
  if (!order) {
    return (
      <Container size="sm" py="xl">
        <Alert color="orange">Order not found.</Alert>
      </Container>
    );
  }

  // Calculate timeline active step index
  // 0: Placed (PENDING)
  // 1: Accepted (ACCEPTED)
  // 2: Ready for Pickup (READY)
  // 3: Completed (COMPLETED)
  const stepMap: Record<string, number> = {
    PENDING: 0,
    ACCEPTED: 1,
    READY: 2,
    COMPLETED: 3,
  };

  const currentStep = stepMap[order.status] ?? 0;
  const isCancelled = order.status === "CANCELLED";
  const isTerminal = order.status === "COMPLETED" || order.status === "CANCELLED";

  const statusColors: Record<string, string> = {
    PENDING: "orange",
    ACCEPTED: "blue",
    READY: "cyan",
    COMPLETED: "green",
    CANCELLED: "red",
  };

  return (
    <Container size="sm" py="xl">
      <Stack gap="lg">
        {/* Navigation & Header */}
        <Group justify="space-between" align="center">
          <Button component={Link} href="/orders" variant="subtle" size="xs">
            ← All Orders
          </Button>
          {!isTerminal && (
            <Badge color="violet" variant="light">
              Live (3s sync)
            </Badge>
          )}
        </Group>

        <Group justify="space-between" align="baseline">
          <div>
            <Text c="violet" fw={800} size="sm">
              SYNAPSE PICKUP STATUS
            </Text>
            <Title order={2}>{order.orderNumber}</Title>
          </div>
          <Badge color={statusColors[order.status] ?? "gray"} size="lg">
            {order.status}
          </Badge>
        </Group>

        {/* Status Timeline */}
        <Card withBorder shadow="xs" radius="md" p="lg">
          <Title order={4} mb="md">
            Order Progress
          </Title>

          {isCancelled ? (
            <Alert color="red" title="Order Cancelled">
              This order was cancelled and cannot be fulfilled. No inventory was deducted.
            </Alert>
          ) : (
            <Timeline active={currentStep} bulletSize={24} lineWidth={3} color="violet">
              <Timeline.Item
                title="Order Placed"
                bullet={currentStep >= 0 ? "✓" : "1"}
              >
                <Text c="dimmed" size="xs">
                  Order received. Awaiting store confirmation.
                </Text>
              </Timeline.Item>

              <Timeline.Item
                title="Accepted by Store"
                bullet={currentStep >= 1 ? "✓" : "2"}
              >
                <Text c="dimmed" size="xs">
                  {currentStep >= 1
                    ? "Store confirmed stock and accepted the order."
                    : "Store will verify inventory and accept."}
                </Text>
              </Timeline.Item>

              <Timeline.Item
                title="Ready for Pick-up"
                bullet={currentStep >= 2 ? "✓" : "3"}
              >
                <Text c="dimmed" size="xs">
                  {currentStep >= 2
                    ? "Your order is packed and ready at the store counter!"
                    : "Store is preparing your package."}
                </Text>
              </Timeline.Item>

              <Timeline.Item
                title="Completed"
                bullet={currentStep >= 3 ? "✓" : "4"}
              >
                <Text c="dimmed" size="xs">
                  {currentStep >= 3
                    ? "Picked up successfully. Thank you for shopping local!"
                    : "Confirm pickup at the store."}
                </Text>
              </Timeline.Item>
            </Timeline>
          )}
        </Card>

        {/* Store Pickup Details */}
        <Card withBorder shadow="xs" radius="md" p="md">
          <Stack gap="xs">
            <Text fw={700} size="sm" c="dimmed">
              PICKUP LOCATION
            </Text>
            <Title order={3}>{order.retailer.name}</Title>
            <Text size="sm">{order.retailer.address}</Text>
            <Text size="sm" c="dimmed">
              Phone: {order.retailer.phone}
            </Text>
          </Stack>
        </Card>

        {/* Items Summary */}
        <Card withBorder shadow="xs" radius="md" p="md">
          <Stack gap="sm">
            <Text fw={700} size="sm" c="dimmed">
              ITEMS ORDERED
            </Text>
            {order.items.map((item) => (
              <Group key={item.id} justify="space-between" align="center">
                <div>
                  <Text fw={600} size="sm">
                    {item.product.name}
                  </Text>
                  <Text size="xs" c="dimmed">
                    Quantity: {item.quantity} × ₹{Number(item.price).toFixed(2)}
                  </Text>
                </div>
                <Text fw={700} size="sm">
                  ₹{Number(item.subtotal).toFixed(2)}
                </Text>
              </Group>
            ))}

            <Group
              justify="space-between"
              pt="md"
              style={{ borderTop: "1px solid #f1f3f5" }}
            >
              <Text fw={800} size="md">
                Total Amount
              </Text>
              <Text fw={800} size="xl" c="violet">
                ₹{Number(order.total).toFixed(2)}
              </Text>
            </Group>
          </Stack>
        </Card>

        <Group justify="center" pt="xs">
          <Button component={Link} href="/search" variant="subtle" size="sm">
            Browse More Products
          </Button>
        </Group>
      </Stack>
    </Container>
  );
}
