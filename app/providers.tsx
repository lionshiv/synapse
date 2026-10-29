"use client";

import { MantineProvider } from "@mantine/core";
import { Notifications } from "@mantine/notifications";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { CartProvider } from "@/lib/cart-context";

export function Providers({ children }: { children: React.ReactNode }) {
  const [client] = useState(() => new QueryClient());

  return (
    <QueryClientProvider client={client}>
      <MantineProvider defaultColorScheme="light" theme={{ primaryColor: "violet" }}>
        <Notifications position="top-right" />
        <CartProvider>{children}</CartProvider>
      </MantineProvider>
    </QueryClientProvider>
  );
}
