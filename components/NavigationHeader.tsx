"use client";

import { useEffect } from "react";
import {
  Badge,
  Burger,
  Button,
  Container,
  Divider,
  Drawer,
  Group,
  NavLink,
  Paper,
  Stack,
  Text,
} from "@mantine/core";
import { useDisclosure } from "@mantine/hooks";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCart } from "@/lib/cart-context";
import { Role } from "@prisma/client";

export function NavigationHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { itemCount } = useCart();
  const [drawerOpened, { toggle: toggleDrawer, close: closeDrawer }] = useDisclosure(false);

  // Automatically close mobile menu when navigating between pages
  useEffect(() => {
    closeDrawer();
  }, [pathname]);

  const { data: authData } = useQuery({
    queryKey: ["auth_me"],
    queryFn: async () => {
      const res = await fetch("/api/auth/me", { cache: "no-store" });
      if (!res.ok) return { user: null };
      return res.json();
    },
    staleTime: 0,
    refetchOnMount: true,
    refetchOnWindowFocus: true,
  });

  const currentUser = authData?.user;

  const handleLogout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } catch (err) {
      console.error("Logout request failed:", err);
    } finally {
      queryClient.setQueryData(["auth_me"], { user: null });
      await queryClient.invalidateQueries({ queryKey: ["auth_me"] });
      router.push("/login");
      router.refresh();
    }
  };

  const isRetailerMode = currentUser ? currentUser.role === Role.RETAILER : pathname.startsWith("/retailer");
  const isSupplierMode = currentUser?.role === Role.SUPPLIER || pathname.startsWith("/supplier");
  const isManufacturerMode = currentUser?.role === Role.MANUFACTURER || pathname.startsWith("/manufacturer");
  const isAdminMode = currentUser?.role === Role.ADMIN || pathname.startsWith("/admin");
  const isCustomerMode = !isRetailerMode && !isSupplierMode && !isManufacturerMode && !isAdminMode;

  // Clean authentication page layout: do NOT show main application navigation on /login or /signup
  if (pathname === "/login" || pathname === "/signup") {
    return null;
  }

  return (
    <>
      <Paper
        component="header"
        shadow="xs"
        withBorder
        style={{
          position: "sticky",
          top: 0,
          zIndex: 100,
          backgroundColor: "rgba(255, 255, 255, 0.95)",
          backdropFilter: "blur(8px)",
        }}
        py="xs"
      >
        <Container size="xl" px="md">
          <Group justify="space-between" align="center" wrap="nowrap" gap="sm">
            {/* Logo & Network Tag */}
            <Group gap="xs" align="center" wrap="nowrap" style={{ flexShrink: 0 }}>
              <Link href="/" style={{ textDecoration: "none", color: "inherit" }}>
                <Group gap={6} align="center">
                  <Text
                    fw={900}
                    size="xl"
                    variant="gradient"
                    gradient={{ from: "violet", to: "indigo", deg: 45 }}
                    style={{ letterSpacing: "-0.5px" }}
                  >
                    SYNAPSE
                  </Text>
                </Group>
              </Link>
              <Badge size="xs" variant="outline" color="violet" visibleFrom="xs">
                Local Commerce
              </Badge>
            </Group>

            {/* Non-Customer Roles (Admin, Supplier, Manufacturer, Retailer): Preserved layout */}
            {!isCustomerMode && (
              <>
                <Group gap={6} align="center" wrap="nowrap" style={{ flexShrink: 1, minWidth: 0, overflowX: "auto" }}>
                  {isAdminMode ? (
                    <>
                      <Button
                        component={Link}
                        href="/admin"
                        variant={pathname === "/admin" ? "light" : "subtle"}
                        color="red"
                        size="sm"
                        px="xs"
                        style={{ flexShrink: 0 }}
                      >
                        🛡️ Admin Console
                      </Button>
                      <Button
                        component={Link}
                        href="/search"
                        variant={pathname === "/search" ? "light" : "subtle"}
                        color="violet"
                        size="sm"
                        px="xs"
                        style={{ flexShrink: 0 }}
                      >
                        🔍 View Customer Experience
                      </Button>
                    </>
                  ) : isSupplierMode ? (
                    <Button
                      component={Link}
                      href="/supplier"
                      variant={pathname === "/supplier" ? "light" : "subtle"}
                      color="blue"
                      size="sm"
                      px="xs"
                      style={{ flexShrink: 0 }}
                    >
                      🚚 Supplier Hub
                    </Button>
                  ) : isManufacturerMode ? (
                    <Button
                      component={Link}
                      href="/manufacturer"
                      variant={pathname === "/manufacturer" ? "light" : "subtle"}
                      color="teal"
                      size="sm"
                      px="xs"
                      style={{ flexShrink: 0 }}
                    >
                      🏭 Manufacturer Hub
                    </Button>
                  ) : isRetailerMode ? (
                    <>
                      <Button
                        component={Link}
                        href="/retailer"
                        variant={pathname === "/retailer" ? "light" : "subtle"}
                        color="violet"
                        size="sm"
                        px="xs"
                        style={{ flexShrink: 0 }}
                      >
                        🏪 Overview
                      </Button>
                      <Button
                        component={Link}
                        href="/retailer/inventory"
                        variant={pathname === "/retailer/inventory" ? "light" : "subtle"}
                        color="violet"
                        size="sm"
                        px="xs"
                        style={{ flexShrink: 0 }}
                      >
                        📦 Inventory
                      </Button>
                      <Button
                        component={Link}
                        href="/retailer/orders"
                        variant={pathname === "/retailer/orders" ? "light" : "subtle"}
                        color="violet"
                        size="sm"
                        px="xs"
                        style={{ flexShrink: 0 }}
                      >
                        📋 Pickup Orders
                      </Button>
                      <Button
                        component={Link}
                        href="/retailer/billing"
                        variant={pathname === "/retailer/billing" ? "light" : "subtle"}
                        color="violet"
                        size="sm"
                        px="xs"
                        style={{ flexShrink: 0 }}
                      >
                        🧾 Billing / POS
                      </Button>
                      <Button
                        component={Link}
                        href="/retailer/history"
                        variant={pathname === "/retailer/history" ? "light" : "subtle"}
                        color="violet"
                        size="sm"
                        px="xs"
                        style={{ flexShrink: 0 }}
                      >
                        📊 Bill History
                      </Button>
                    </>
                  ) : null}
                </Group>

                <Group gap="xs" align="center" wrap="nowrap" style={{ flexShrink: 0 }}>
                  {currentUser ? (
                    <Group gap="xs" align="center" wrap="nowrap">
                      <Badge
                        color={
                          currentUser.role === Role.ADMIN
                            ? "red"
                            : currentUser.role === Role.SUPPLIER
                            ? "blue"
                            : currentUser.role === Role.MANUFACTURER
                            ? "teal"
                            : currentUser.role === Role.RETAILER
                            ? "violet"
                            : "gray"
                        }
                        variant="light"
                        size="sm"
                        style={{ flexShrink: 0 }}
                      >
                        {currentUser.role}
                      </Badge>
                      <Text size="xs" fw={600} c="dark.7" truncate maw={{ base: 140, sm: 180, md: 240 }} style={{ flexShrink: 0 }}>
                        {currentUser.role === Role.RETAILER
                          ? (currentUser.shopName || currentUser.name?.replace(/\s+Admin$/i, "") || currentUser.name)
                          : currentUser.name}
                      </Text>
                      <Button
                        variant="default"
                        size="xs"
                        color="gray"
                        onClick={handleLogout}
                        style={{ flexShrink: 0 }}
                      >
                        Sign Out
                      </Button>
                    </Group>
                  ) : (
                    <Group gap="xs" align="center" wrap="nowrap">
                      <Button component={Link} href="/login" variant="subtle" color="violet" size="xs">
                        Sign In
                      </Button>
                      <Button
                        component={Link}
                        href="/signup"
                        variant="filled"
                        color="violet"
                        size="xs"
                        style={{ backgroundColor: "#6B21A8" }}
                      >
                        Sign Up
                      </Button>
                    </Group>
                  )}
                </Group>
              </>
            )}

            {/* Customer Role: Desktop layout (visible on >= sm / >= 768px) */}
            {isCustomerMode && (
              <>
                <Group visibleFrom="sm" gap={6} align="center" wrap="nowrap" style={{ flexShrink: 1, minWidth: 0 }}>
                  <Button
                    component={Link}
                    href="/search"
                    variant={pathname === "/" || pathname === "/search" ? "light" : "subtle"}
                    color="violet"
                    size="sm"
                    px="xs"
                    style={{ flexShrink: 0 }}
                  >
                    🔍 Discover
                  </Button>
                  <Button
                    component={Link}
                    href="/cart"
                    variant={pathname.startsWith("/cart") ? "light" : "subtle"}
                    color="violet"
                    size="sm"
                    px="xs"
                    style={{ flexShrink: 0 }}
                  >
                    🛒 Cart
                    {itemCount > 0 && (
                      <Badge size="xs" color="violet" ml={6} circle>
                        {itemCount}
                      </Badge>
                    )}
                  </Button>
                  <Button
                    component={Link}
                    href="/orders"
                    variant={pathname.startsWith("/orders") ? "light" : "subtle"}
                    color="violet"
                    size="sm"
                    px="xs"
                    style={{ flexShrink: 0 }}
                  >
                    📦 My Orders
                  </Button>
                </Group>

                <Group visibleFrom="sm" gap="xs" align="center" wrap="nowrap" style={{ flexShrink: 0 }}>
                  {currentUser ? (
                    <Group gap="xs" align="center" wrap="nowrap">
                      <Badge color="gray" variant="light" size="sm" style={{ flexShrink: 0 }}>
                        {currentUser.role}
                      </Badge>
                      <Text size="xs" fw={600} c="dark.7" truncate maw={{ base: 140, sm: 180, md: 240 }} style={{ flexShrink: 0 }}>
                        {currentUser.name}
                      </Text>
                      <Button
                        variant="default"
                        size="xs"
                        color="gray"
                        onClick={handleLogout}
                        style={{ flexShrink: 0 }}
                      >
                        Sign Out
                      </Button>
                    </Group>
                  ) : (
                    <Group gap="xs" align="center" wrap="nowrap">
                      <Button component={Link} href="/login" variant="subtle" color="violet" size="xs">
                        Sign In
                      </Button>
                      <Button
                        component={Link}
                        href="/signup"
                        variant="filled"
                        color="violet"
                        size="xs"
                        style={{ backgroundColor: "#6B21A8" }}
                      >
                        Sign Up
                      </Button>
                    </Group>
                  )}
                </Group>

                {/* Customer Role: Mobile Hamburger Button (visible on < sm / < 768px) */}
                <Burger
                  opened={drawerOpened}
                  onClick={toggleDrawer}
                  hiddenFrom="sm"
                  size="sm"
                  color="#6B21A8"
                  aria-label="Toggle customer navigation menu"
                />
              </>
            )}
          </Group>
        </Container>
      </Paper>

      {/* Mobile Customer Drawer Navigation */}
      {isCustomerMode && (
        <Drawer
          opened={drawerOpened}
          onClose={closeDrawer}
          position="right"
          size="xs"
          title={
            <Group gap={6} align="center">
              <Text
                fw={900}
                size="lg"
                variant="gradient"
                gradient={{ from: "violet", to: "indigo", deg: 45 }}
              >
                SYNAPSE
              </Text>
              <Badge size="xs" variant="light" color="violet">
                Customer Menu
              </Badge>
            </Group>
          }
          padding="md"
          zIndex={1000}
        >
          <Stack gap="xs" pt="xs">
            <NavLink
              component={Link}
              href="/search"
              label="Discover"
              leftSection={<Text size="md">🔎</Text>}
              active={pathname === "/" || pathname === "/search"}
              color="violet"
              variant="light"
              onClick={closeDrawer}
              styles={{
                root: { borderRadius: 8, padding: "12px 14px" },
                label: { fontWeight: 600, fontSize: "1rem" },
              }}
            />
            <NavLink
              component={Link}
              href="/cart"
              label={itemCount > 0 ? `Cart (${itemCount})` : "Cart"}
              leftSection={<Text size="md">🛒</Text>}
              rightSection={
                itemCount > 0 ? (
                  <Badge size="sm" color="violet" circle>
                    {itemCount}
                  </Badge>
                ) : null
              }
              active={pathname.startsWith("/cart")}
              color="violet"
              variant="light"
              onClick={closeDrawer}
              styles={{
                root: { borderRadius: 8, padding: "12px 14px" },
                label: { fontWeight: 600, fontSize: "1rem" },
              }}
            />
            <NavLink
              component={Link}
              href="/orders"
              label="My Orders"
              leftSection={<Text size="md">📦</Text>}
              active={pathname.startsWith("/orders")}
              color="violet"
              variant="light"
              onClick={closeDrawer}
              styles={{
                root: { borderRadius: 8, padding: "12px 14px" },
                label: { fontWeight: 600, fontSize: "1rem" },
              }}
            />

            <Divider my="md" />

            {currentUser ? (
              <Stack gap="sm">
                <Paper p="sm" withBorder radius="md" bg="gray.0">
                  <Group gap="xs" align="center" wrap="nowrap">
                    <Badge color="gray" variant="light" size="sm">
                      {currentUser.role}
                    </Badge>
                    <Text size="sm" fw={600} c="dark.7" truncate>
                      👤 {currentUser.name}
                    </Text>
                  </Group>
                </Paper>
                <Button
                  variant="light"
                  color="red"
                  fullWidth
                  size="md"
                  leftSection={<Text size="md">🚪</Text>}
                  onClick={async () => {
                    closeDrawer();
                    await handleLogout();
                  }}
                >
                  Sign Out
                </Button>
              </Stack>
            ) : (
              <Stack gap="xs">
                <Button
                  component={Link}
                  href="/login"
                  variant="default"
                  fullWidth
                  size="md"
                  onClick={closeDrawer}
                >
                  Sign In
                </Button>
                <Button
                  component={Link}
                  href="/signup"
                  variant="filled"
                  color="violet"
                  style={{ backgroundColor: "#6B21A8" }}
                  fullWidth
                  size="md"
                  onClick={closeDrawer}
                >
                  Sign Up
                </Button>
              </Stack>
            )}
          </Stack>
        </Drawer>
      )}
    </>
  );
}

