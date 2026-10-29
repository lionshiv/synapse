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
import { notifications } from "@mantine/notifications";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useCart } from "@/lib/cart-context";

export default function CheckoutPage() {
  const router = useRouter();
  const client = useQueryClient();
  const { retailer, items, totalAmount, clearCart } = useCart();
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const placeOrder = useMutation({
    mutationFn: async () => {
      setErrorMessage(null);
      if (!retailer || items.length === 0) {
        throw new Error("Your cart is empty.");
      }

      // 1. Get demo customer ID
      const demoRes = await fetch("/api/demo");
      if (!demoRes.ok) throw new Error("Failed to load demo customer session.");
      const demo = await demoRes.json();

      // 2. Submit order to server
      const response = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerId: demo.customerId,
          retailerId: retailer.id,
          items: items.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
          })),
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || "Could not place order.");
      }
      return data;
    },
    onSuccess: (order) => {
      // Clear cart only after successful order creation
      clearCart();

      // Invalidate relevant React Query caches
      client.invalidateQueries({ queryKey: ["orders"] });
      client.invalidateQueries({ queryKey: ["customer-orders"] });
      client.invalidateQueries({ queryKey: ["search"] });

      notifications.show({
        color: "green",
        title: "Order Placed Successfully",
        message: `Order ${order.orderNumber} placed for pickup! Awaiting store acceptance.`,
      });

      // Redirect to live order tracking
      router.push(`/orders/${order.id}`);
    },
    onError: (error: Error) => {
      setErrorMessage(error.message);
      notifications.show({
        color: "red",
        title: "Order Failed",
        message: error.message,
      });
    },
  });

  if (items.length === 0) {
    return (
      <Container size="sm" py="xl">
        <Stack gap="md" align="center" py="xl">
          <Title order={2}>Your cart is empty</Title>
          <Text c="dimmed" size="sm">
            Please add items from a local store before proceeding to checkout.
          </Text>
          <Button component={Link} href="/search" color="violet">
            Browse Products
          </Button>
        </Stack>
      </Container>
    );
  }

  return (
    <Container size="sm" py="xl">
      <Stack gap="lg">
        {/* Header */}
        <Group justify="space-between" align="center">
          <div>
            <Text c="violet" fw={800} size="sm">
              SYNAPSE SECURE CHECKOUT
            </Text>
            <Title order={1}>Pay & Pick-up</Title>
          </div>
          <Button component={Link} href="/cart" variant="subtle" size="xs">
            ← Edit Cart
          </Button>
        </Group>

        {errorMessage && (
          <Alert color="red" title="Checkout Error">
            {errorMessage}
          </Alert>
        )}

        {/* 1. Pickup Store Information */}
        <Card withBorder shadow="xs" radius="md" p="md">
          <Stack gap="xs">
            <Group justify="space-between">
              <Text fw={700} size="sm" c="dimmed">
                PICKUP LOCATION
              </Text>
              <Badge color="violet" variant="light">
                Ready in-store
              </Badge>
            </Group>
            <Title order={3}>{retailer?.name}</Title>
            <Text size="sm">{retailer?.address}</Text>
            {retailer?.phone && (
              <Text size="xs" c="dimmed">
                Store Phone: {retailer.phone}
              </Text>
            )}
          </Stack>
        </Card>

        {/* 2. Order Summary */}
        <Card withBorder shadow="xs" radius="md" p="md">
          <Stack gap="sm">
            <Text fw={700} size="sm" c="dimmed">
              ORDER ITEMS ({items.reduce((s, i) => s + i.quantity, 0)})
            </Text>

            {items.map((item) => (
              <Group key={item.productId} justify="space-between" align="center">
                <div>
                  <Text fw={600} size="sm">
                    {item.name}
                  </Text>
                  <Text size="xs" c="dimmed">
                    {item.quantity} × ₹{item.price.toFixed(2)}
                  </Text>
                </div>
                <Text fw={700} size="sm">
                  ₹{(item.price * item.quantity).toFixed(2)}
                </Text>
              </Group>
            ))}

            <Group
              justify="space-between"
              pt="md"
              style={{ borderTop: "1px solid #f1f3f5" }}
            >
              <div>
                <Text fw={800} size="md">
                  Total Payable
                </Text>
                <Text size="xs" c="dimmed">
                  Inclusive of all local taxes
                </Text>
              </div>
              <Text fw={900} size="xl" c="violet">
                ₹{totalAmount.toFixed(2)}
              </Text>
            </Group>
          </Stack>
        </Card>

        {/* 3. Simulated Payment & Order Button */}
        <Card withBorder shadow="sm" radius="md" p="lg" bg="gray.0">
          <Stack gap="md">
            <Group justify="space-between" align="center">
              <div>
                <Text fw={700} size="sm">
                  Payment Method
                </Text>
                <Text size="xs" c="dimmed">
                  Prototype Demo Payment (Simulated)
                </Text>
              </div>
              <Badge color="green" variant="light">
                Demo Mode Active
              </Badge>
            </Group>

            <Text size="xs" c="dimmed">
              By clicking below, your pickup order will be placed with the store in PENDING status.
              The retailer will accept your order and live stock will be deducted atomically.
            </Text>

            <Button
              color="violet"
              size="lg"
              fullWidth
              loading={placeOrder.isPending}
              disabled={placeOrder.isPending}
              onClick={() => placeOrder.mutate()}
            >
              Place Pay & Pick-up Order (₹{totalAmount.toFixed(2)})
            </Button>
          </Stack>
        </Card>
      </Stack>
    </Container>
  );
}
