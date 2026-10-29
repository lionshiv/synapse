"use client";

import {
  Alert,
  Anchor,
  Button,
  Card,
  Container,
  Group,
  PasswordInput,
  Stack,
  Text,
  TextInput,
  Title,
  Badge,
  Divider,
} from "@mantine/core";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";

export default function LoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      setError("Please enter your email/phone and password.");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identifier, password }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Login failed.");
      }

      // Successful login -> Immediately update React Query auth cache
      queryClient.setQueryData(["auth_me"], { user: data.user });
      await queryClient.invalidateQueries({ queryKey: ["auth_me"] });

      // Redirect to role dashboard
      router.push(data.redirectUrl || "/search");
      router.refresh();
    } catch (err: any) {
      setError(err.message || "An error occurred during login.");
    } finally {
      setLoading(false);
    }
  };

  const fillDemo = (idVal: string, passVal: string) => {
    setIdentifier(idVal);
    setPassword(passVal);
    setError(null);
  };

  return (
    <Container size="xs" py={60}>
      <Card withBorder shadow="md" radius="lg" p="xl" bg="white">
        <Stack gap="lg">
          {/* Header */}
          <Stack gap={4} align="center">
            <Text
              fw={900}
              size="28px"
              variant="gradient"
              gradient={{ from: "violet", to: "indigo", deg: 45 }}
              style={{ letterSpacing: "-0.5px" }}
            >
              SYNAPSE
            </Text>
            <Title order={2} size="20px" fw={700} c="dark.8">
              Sign In to Your Account
            </Title>
            <Text size="xs" c="dimmed">
              Unified access for Customers, Retailers, Suppliers & Manufacturers
            </Text>
          </Stack>

          {error && (
            <Alert color="red" radius="md" title="Login Error">
              {error}
            </Alert>
          )}

          {/* Form */}
          <form onSubmit={handleLogin}>
            <Stack gap="md">
              <TextInput
                label="Email or Phone Number"
                placeholder="e.g. rahul@synapse.demo or 9876543210"
                value={identifier}
                onChange={(e) => setIdentifier(e.currentTarget.value)}
                required
                radius="md"
                size="md"
              />

              <PasswordInput
                label="Password"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.currentTarget.value)}
                required
                radius="md"
                size="md"
              />

              <Button
                type="submit"
                color="violet"
                size="md"
                radius="md"
                loading={loading}
                fullWidth
                style={{ backgroundColor: "#6B21A8" }}
              >
                LOGIN
              </Button>
            </Stack>
          </form>

          {/* Sign Up Link */}
          <Group justify="center" gap="xs">
            <Text size="sm" c="dimmed">
              Don&apos;t have an account?
            </Text>
            <Anchor component={Link} href="/signup" fw={600} size="sm" c="violet">
              SIGN UP
            </Anchor>
          </Group>

          <Divider label="Quick Demo Credentials" labelPosition="center" my="xs" />

          {/* Demo Credential Quick Fills */}
          <Stack gap="xs">
            <Group justify="space-between" wrap="wrap">
              <Button
                variant="subtle"
                color="gray"
                size="xs"
                onClick={() => fillDemo("admin", "admin")}
              >
                🛡️ Admin
              </Button>
              <Button
                variant="subtle"
                color="gray"
                size="xs"
                onClick={() => fillDemo("rahul@synapse.demo", "customer123")}
              >
                👤 Customer
              </Button>
              <Button
                variant="subtle"
                color="gray"
                size="xs"
                onClick={() => fillDemo("sharma@synapse.demo", "retailer123")}
              >
                🏪 Retailer
              </Button>
              <Button
                variant="subtle"
                color="gray"
                size="xs"
                onClick={() => fillDemo("supplier@synapse.demo", "supplier123")}
              >
                🚚 Supplier
              </Button>
              <Button
                variant="subtle"
                color="gray"
                size="xs"
                onClick={() => fillDemo("manufacturer@synapse.demo", "manufacturer123")}
              >
                🏭 Manufacturer
              </Button>
            </Group>
          </Stack>
        </Stack>
      </Card>
    </Container>
  );
}
