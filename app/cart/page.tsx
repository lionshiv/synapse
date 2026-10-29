"use client";

import {
  ActionIcon,
  Alert,
  Badge,
  Button,
  Card,
  Container,
  Group,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import Link from "next/link";
import { useCart } from "@/lib/cart-context";

export default function CartPage() {
  const { retailer, items, totalAmount, updateQuantity, removeItem, clearCart } = useCart();

  if (items.length === 0) {
    return (
      <Container size="sm" py="xl">
        <Stack gap="lg" align="center" py="xl">
          <Text size="3rem">🛒</Text>
          <Title order={2}>Your cart is empty</Title>
          <Text c="dimmed" size="sm" ta="center">
            Discover in-stock products at nearby stores and add them to your cart.
          </Text>
          <Button component={Link} href="/search" color="violet" size="md">
            Continue Shopping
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
              SYNAPSE PICKUP
            </Text>
            <Title order={1}>Shopping Cart</Title>
          </div>
          <Button variant="subtle" color="red" size="xs" onClick={clearCart}>
            Clear Cart
          </Button>
        </Group>

        {/* Selected Retailer Banner */}
        {retailer && (
          <Card withBorder bg="violet.0" radius="md" p="md">
            <Group justify="space-between" align="flex-start">
              <div>
                <Text fw={700} size="sm" c="violet.9">
                  🏪 PICKUP STORE
                </Text>
                <Title order={3} mt={2}>
                  {retailer.name}
                </Title>
                <Text size="xs" c="dimmed">
                  {retailer.address}
                </Text>
              </div>
              <Badge color="violet" variant="filled">
                Single Store Order
              </Badge>
            </Group>
          </Card>
        )}

        {/* Cart Items List */}
        <Stack gap="md">
          {items.map((item) => {
            const isAtMax = item.quantity >= item.availableStock;

            return (
              <Card key={item.productId} withBorder shadow="xs" radius="md" p="md">
                <Stack gap="sm">
                  <Group justify="space-between" align="flex-start">
                    <div style={{ flex: 1 }}>
                      <Text fw={700} size="md">
                        {item.name}
                      </Text>
                      <Text size="sm" c="dimmed">
                        ₹{item.price.toFixed(2)} each
                      </Text>
                    </div>
                    <Text fw={800} size="lg" c="violet">
                      ₹{(item.price * item.quantity).toFixed(2)}
                    </Text>
                  </Group>

                  <Group justify="space-between" align="center" pt="xs">
                    {/* Quantity Selector */}
                    <Group gap="xs" align="center">
                      <ActionIcon
                        variant="default"
                        size="md"
                        onClick={() => updateQuantity(item.productId, item.quantity - 1)}
                        aria-label="Decrease quantity"
                      >
                        -
                      </ActionIcon>

                      <Badge size="lg" variant="light" color="violet">
                        {item.quantity}
                      </Badge>

                      <ActionIcon
                        variant="default"
                        size="md"
                        disabled={isAtMax}
                        onClick={() => updateQuantity(item.productId, item.quantity + 1)}
                        aria-label="Increase quantity"
                      >
                        +
                      </ActionIcon>

                      <Text size="xs" c={isAtMax ? "orange" : "dimmed"} ml={4}>
                        ({item.availableStock} in stock)
                      </Text>
                    </Group>

                    {/* Remove Action */}
                    <Button
                      variant="subtle"
                      color="red"
                      size="xs"
                      onClick={() => removeItem(item.productId)}
                    >
                      Remove
                    </Button>
                  </Group>
                </Stack>
              </Card>
            );
          })}
        </Stack>

        {/* Summary & Checkout Card */}
        <Card withBorder shadow="sm" radius="md" p="lg">
          <Stack gap="md">
            <Group justify="space-between">
              <Text size="md" c="dimmed">
                Subtotal ({items.reduce((s, i) => s + i.quantity, 0)} items)
              </Text>
              <Text fw={700} size="lg">
                ₹{totalAmount.toFixed(2)}
              </Text>
            </Group>

            <Group justify="space-between">
              <Text size="md" c="dimmed">
                Store Pickup
              </Text>
              <Text fw={600} size="sm" c="green">
                FREE
              </Text>
            </Group>

            <Group
              justify="space-between"
              pt="md"
              style={{ borderTop: "1px solid #f1f3f5" }}
            >
              <Text fw={800} size="lg">
                Total
              </Text>
              <Text fw={900} size="xl" c="violet">
                ₹{totalAmount.toFixed(2)}
              </Text>
            </Group>

            <Button
              component={Link}
              href="/checkout"
              color="violet"
              size="lg"
              fullWidth
              mt="xs"
            >
              Proceed to Checkout →
            </Button>

            <Button
              component={Link}
              href="/search"
              variant="subtle"
              color="gray"
              size="sm"
            >
              ← Continue Shopping
            </Button>
          </Stack>
        </Card>
      </Stack>
    </Container>
  );
}
