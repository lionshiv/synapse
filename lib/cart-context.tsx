"use client";

import { Button, Group, Modal, Stack, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import React, { createContext, useContext, useEffect, useState } from "react";

export type CartRetailer = {
  id: string;
  name: string;
  address: string;
  phone?: string;
};

export type CartItem = {
  productId: string;
  name: string;
  price: number;
  quantity: number;
  availableStock: number;
};

type ConflictState = {
  newRetailer: CartRetailer;
  newItem: CartItem;
} | null;

type CartContextType = {
  retailer: CartRetailer | null;
  items: CartItem[];
  itemCount: number;
  totalAmount: number;
  addItem: (retailer: CartRetailer, item: Omit<CartItem, "quantity">, quantity?: number) => void;
  updateQuantity: (productId: string, quantity: number) => void;
  removeItem: (productId: string) => void;
  clearCart: () => void;
};

const CartContext = createContext<CartContextType | undefined>(undefined);

const STORAGE_KEY = "synapse_cart";

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [retailer, setRetailer] = useState<CartRetailer | null>(null);
  const [items, setItems] = useState<CartItem[]>([]);
  const [conflict, setConflict] = useState<ConflictState>(null);
  const [hydrated, setHydrated] = useState(false);

  // Restore cart from localStorage on client mount
  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (parsed && Array.isArray(parsed.items) && parsed.items.length > 0) {
          setRetailer(parsed.retailer ?? null);
          setItems(parsed.items);
        }
      }
    } catch (e) {
      console.error("Failed to load cart from storage", e);
    } finally {
      setHydrated(true);
    }
  }, []);

  // Save cart to localStorage when changed
  useEffect(() => {
    if (!hydrated) return;
    try {
      if (items.length === 0) {
        localStorage.removeItem(STORAGE_KEY);
      } else {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ retailer, items }));
      }
    } catch (e) {
      console.error("Failed to save cart to storage", e);
    }
  }, [retailer, items, hydrated]);

  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
  const totalAmount = items.reduce((sum, item) => sum + item.price * item.quantity, 0);

  const addItem = (
    newRetailer: CartRetailer,
    itemData: Omit<CartItem, "quantity">,
    qtyToAdd = 1
  ) => {
    // Check if adding from a different retailer while cart already has items
    if (retailer && retailer.id !== newRetailer.id && items.length > 0) {
      setConflict({
        newRetailer,
        newItem: { ...itemData, quantity: qtyToAdd },
      });
      return;
    }

    setRetailer(newRetailer);

    const existing = items.find((i) => i.productId === itemData.productId);
    if (existing) {
      const newQty = Math.min(existing.quantity + qtyToAdd, itemData.availableStock);
      if (newQty === existing.quantity && existing.quantity >= itemData.availableStock) {
        notifications.show({
          color: "orange",
          title: "Stock Limit",
          message: `Cannot add more. Only ${itemData.availableStock} in stock at ${newRetailer.name}.`,
        });
        return;
      }

      setItems((currentItems) =>
        currentItems.map((i) =>
          i.productId === itemData.productId
            ? { ...i, quantity: newQty, availableStock: itemData.availableStock }
            : i
        )
      );

      notifications.show({
        color: "green",
        title: "Cart Updated",
        message: `Updated "${itemData.name}" quantity to ${newQty}.`,
      });
      return;
    }

    // Add new item
    const initialQty = Math.min(qtyToAdd, itemData.availableStock);
    setItems((currentItems) => [...currentItems, { ...itemData, quantity: initialQty }]);

    notifications.show({
      color: "green",
      title: "Added to Cart",
      message: `Added "${itemData.name}" (${initialQty}) from ${newRetailer.name}.`,
    });
  };

  const updateQuantity = (productId: string, quantity: number) => {
    if (quantity <= 0) {
      removeItem(productId);
      return;
    }

    const item = items.find((i) => i.productId === productId);
    if (item && quantity > item.availableStock) {
      notifications.show({
        color: "orange",
        title: "Stock Limit Reached",
        message: `Only ${item.availableStock} units available in stock.`,
      });
    }

    setItems((currentItems) =>
      currentItems.map((i) => {
        if (i.productId === productId) {
          const validQty = Math.min(quantity, i.availableStock);
          return { ...i, quantity: validQty };
        }
        return i;
      })
    );
  };

  const removeItem = (productId: string) => {
    const remaining = items.filter((i) => i.productId !== productId);
    if (remaining.length === 0) {
      setRetailer(null);
    }
    setItems(remaining);

    notifications.show({
      color: "gray",
      message: "Item removed from cart.",
    });
  };

  const clearCart = () => {
    setItems([]);
    setRetailer(null);
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
  };

  const resolveConflict = (replace: boolean) => {
    if (replace && conflict) {
      setRetailer(conflict.newRetailer);
      setItems([conflict.newItem]);
      notifications.show({
        color: "green",
        title: "New Cart Created",
        message: `Started a new cart with "${conflict.newItem.name}" from ${conflict.newRetailer.name}.`,
      });
    }
    setConflict(null);
  };

  return (
    <CartContext.Provider
      value={{
        retailer,
        items,
        itemCount,
        totalAmount,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
      }}
    >
      {children}

      {/* Multi-retailer cart conflict modal */}
      <Modal
        opened={!!conflict}
        onClose={() => resolveConflict(false)}
        title="Replace Cart Items?"
        centered
      >
        <Stack gap="md">
          <Text size="sm">
            Your cart already contains items from{" "}
            <Text span fw={700} c="violet">
              {retailer?.name}
            </Text>
            . In Synapse, an order must be picked up from a single store.
          </Text>

          <Text size="sm" c="dimmed">
            Would you like to clear your current cart and start shopping from{" "}
            <Text span fw={700} c="dark">
              {conflict?.newRetailer.name}
            </Text>
            ?
          </Text>

          <Group justify="flex-end" gap="sm" mt="md">
            <Button variant="default" onClick={() => resolveConflict(false)}>
              Keep Current Cart
            </Button>
            <Button color="violet" onClick={() => resolveConflict(true)}>
              Start New Cart
            </Button>
          </Group>
        </Stack>
      </Modal>
    </CartContext.Provider>
  );
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) {
    throw new Error("useCart must be used within a CartProvider");
  }
  return context;
}
