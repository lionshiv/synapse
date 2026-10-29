"use client";

import { Badge, Button, Card, Container, Group, Loader, Stack, Text, Title, Alert } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

type OrderItem = {
  id: string;
  quantity: number;
  price: string;
  product: {
    name: string;
  };
};

type Order = {
  id: string;
  orderNumber: string;
  status: "PENDING" | "ACCEPTED" | "READY" | "COMPLETED" | "CANCELLED";
  total: string;
  customer: {
    name: string;
  };
  retailer: {
    id: string;
    name: string;
  };
  items: OrderItem[];
  createdAt: string;
};

export default function RetailerOrders() {
  const client = useQueryClient();

  // 1. Fetch authenticated session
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

  // Poll orders every 3 seconds to keep retailer pickup list live
  const orders = useQuery<Order[]>({
    queryKey: ["retailer_orders", retailerId],
    queryFn: async () => {
      const response = await fetch("/api/orders");
      if (!response.ok) throw new Error("Failed to fetch orders.");
      return response.json();
    },
    enabled: !!retailerId,
    refetchInterval: 3000,
  });

  // Status transition mutation with automatic query invalidations
  const update = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const response = await fetch(`/api/orders/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Failed to update order status.");
      }
      return data;
    },
    onSuccess: (order) => {
      // Invalidate both retailer orders and customer search/store inventory queries
      client.invalidateQueries({ queryKey: ["retailer_orders"] });
      client.invalidateQueries({ queryKey: ["orders"] });
      client.invalidateQueries({ queryKey: ["search"] });
      client.invalidateQueries({ queryKey: ["store"] });
      client.invalidateQueries({ queryKey: ["inventory"] });

      notifications.show({
        color: "green",
        title: "Order Updated",
        message: `${order.orderNumber} is now ${order.status}. Live inventory synchronized.`,
      });
    },
    onError: (error: Error) => {
      notifications.show({
        color: "red",
        title: "Update Failed",
        message: error.message,
      });
    },
  });

  if (authQuery.isLoading || (retailerId && orders.isLoading)) {
    return (
      <Container py="xl">
        <Loader />
      </Container>
    );
  }

  return (
    <Container size="md" py="xl">
      <Stack gap="lg">
        <Group justify="space-between">
          <div>
            <Text c="violet" fw={800} size="sm">
              SYNAPSE RETAILER PORTAL
            </Text>
            <Title order={2}>Customer Pickup Orders</Title>
          </div>
          <Badge color="violet" variant="light">
            Live (3s sync)
          </Badge>
        </Group>

        {orders.isError && (
          <Alert color="red">Unable to load orders. Check your network or database connection.</Alert>
        )}

        {orders.data && orders.data.length === 0 && (
          <Alert color="gray">No orders placed yet.</Alert>
        )}

        {orders.data?.map((order) => {
          const statusColors: Record<string, string> = {
            PENDING: "orange",
            ACCEPTED: "blue",
            READY: "cyan",
            COMPLETED: "green",
            CANCELLED: "red",
          };

          return (
            <Card key={order.id} withBorder shadow="xs" radius="md" p="md">
              <Group justify="space-between" align="start">
                <Stack gap="xs">
                  <Group gap="xs">
                    <Text fw={800} size="lg">
                      {order.orderNumber}
                    </Text>
                    <Badge color={statusColors[order.status] ?? "gray"}>
                      {order.status}
                    </Badge>
                  </Group>

                  <Text size="sm" c="dimmed">
                    Store: <Text span fw={600} c="dark">{order.retailer.name}</Text> • Customer: <Text span fw={600} c="dark">{order.customer.name}</Text>
                  </Text>

                  <Stack gap={4} mt="xs">
                    <Text size="xs" fw={700} c="dimmed">ITEMS ORDERED:</Text>
                    {order.items.map((item) => (
                      <Text key={item.id} size="sm">
                        • {item.product.name} × {item.quantity} (₹{item.price} each)
                      </Text>
                    ))}
                  </Stack>

                  <Text fw={700} size="md" mt="xs">
                    Total: ₹{Number(order.total).toFixed(2)}
                  </Text>
                </Stack>

                <Stack align="flex-end" gap="xs">
                  {order.status === "PENDING" && (
                    <Button
                      color="violet"
                      loading={update.isPending}
                      onClick={() => update.mutate({ id: order.id, status: "ACCEPTED" })}
                    >
                      Accept Order & Deduct Stock
                    </Button>
                  )}

                  {order.status === "ACCEPTED" && (
                    <Button
                      color="cyan"
                      loading={update.isPending}
                      onClick={() => update.mutate({ id: order.id, status: "READY" })}
                    >
                      Mark Ready for Pickup
                    </Button>
                  )}

                  {order.status === "READY" && (
                    <Button
                      color="green"
                      loading={update.isPending}
                      onClick={() => update.mutate({ id: order.id, status: "COMPLETED" })}
                    >
                      Complete Pickup
                    </Button>
                  )}

                  {order.status === "COMPLETED" && (
                    <Text size="xs" c="green" fw={600}>
                      ✓ Completed
                    </Text>
                  )}
                </Stack>
              </Group>
            </Card>
          );
        })}
      </Stack>
    </Container>
  );
}
