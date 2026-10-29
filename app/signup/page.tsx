"use client";

import {
  Alert,
  Anchor,
  Badge,
  Button,
  Card,
  Container,
  Group,
  PasswordInput,
  Radio,
  SegmentedControl,
  Select,
  Stack,
  TagsInput,
  Text,
  TextInput,
  Title,
} from "@mantine/core";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

type RoleType = "CUSTOMER" | "RETAILER" | "SUPPLIER" | "MANUFACTURER";

const RETAILER_CATEGORIES = [
  "Mobile Shop",
  "Laptop / Computer",
  "TV & Electronics",
  "Home Appliances",
  "Mobile & Accessories",
  "Medical / Pharmacy",
  "Grocery / Kirana",
  "General Store",
  "Hardware",
  "Electrical",
  "Book Store",
  "Stationery",
  "Clothing",
  "Footwear",
  "Cosmetics",
  "Furniture",
  "Sports",
  "Bakery",
  "Restaurant / Food",
  "Automobile / Auto Parts",
  "Agriculture / Farm Supplies",
  "Jewellery",
  "Gift Shop",
  "Supermarket",
  "Pet Supplies",
  "Toys",
  "Other",
];

const SUPPLIER_CATEGORIES = [
  "Electronics",
  "Mobile Accessories",
  "Computer Hardware",
  "Electrical",
  "Grocery",
  "Medical",
  "Hardware",
  "Stationery",
  "Furniture",
  "Clothing",
  "Home Appliances",
  "Cosmetics",
  "Automobile",
  "Agriculture",
  "General",
  "Other",
];

const MANUFACTURER_CATEGORIES = [
  "Electronics",
  "Mobile Accessories",
  "Computers",
  "Home Appliances",
  "Electrical Equipment",
  "Furniture",
  "Food Products",
  "Medical Products",
  "Clothing",
  "Footwear",
  "Hardware",
  "Automotive",
  "Agricultural Products",
  "Stationery",
  "Cosmetics",
  "Other",
];

export default function SignupPage() {
  const router = useRouter();
  const queryClient = useQueryClient();

  // Selected Role (Admin is explicitly omitted)
  const [role, setRole] = useState<RoleType>("CUSTOMER");
  const [step, setStep] = useState<1 | 2>(1);

  // Step 1 Fields (All Roles)
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Step 2 Fields — Retailer
  const [shopName, setShopName] = useState("");
  const [shopCategory, setShopCategory] = useState<string | null>("General Store");
  const [shopCustomCategory, setShopCustomCategory] = useState("");

  // Step 2 Fields — Supplier & Manufacturer
  const [companyName, setCompanyName] = useState("");
  const [businessCategory, setBusinessCategory] = useState<string | null>("Electronics");
  const [businessCustomCategory, setBusinessCustomCategory] = useState("");
  const [products, setProducts] = useState<string[]>([]);

  // Generated Dummy Location (computed once upon client load)
  const [locationData] = useState(() => {
    // Generate deterministic dummy distance between 0.2 km and 1.5 km
    const dist = Math.round((0.2 + Math.random() * 1.3) * 10) / 10;
    const lat = 18.4088 + (Math.random() - 0.5) * 0.02;
    const lng = 76.5604 + (Math.random() - 0.5) * 0.02;
    return {
      distance: dist,
      latitude: Number(lat.toFixed(4)),
      longitude: Number(lng.toFixed(4)),
      address: "Main Market, Latur",
    };
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Fetch catalog products to populate searchable multi-select
  const productsQuery = useQuery({
    queryKey: ["catalog_products"],
    queryFn: async () => {
      const res = await fetch("/api/products");
      if (!res.ok) return [];
      const list = await res.json();
      return list.map((p: any) => p.name as string);
    },
  });

  const catalogProductNames: string[] = productsQuery.data || [];

  // Reset step to 1 when role changes
  const handleRoleChange = (newRole: string) => {
    setRole(newRole as RoleType);
    setStep(1);
    setError(null);
  };

  // Step 1 Validation
  const validateStep1 = () => {
    setError(null);
    if (!name.trim()) {
      setError("Name is required.");
      return false;
    }
    if (!email.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
      setError("Please provide a valid email address.");
      return false;
    }
    if (!phone.trim() || phone.trim().length < 7) {
      setError("Please provide a valid phone number (at least 7 digits).");
      return false;
    }
    if (!password) {
      setError("Password is required.");
      return false;
    }
    if (password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return false;
    }
    if (password !== confirmPassword) {
      setError("Password and Confirm Password do not match.");
      return false;
    }
    return true;
  };

  const handleNext = () => {
    if (validateStep1()) {
      setStep(2);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateStep1()) return;

    if (role === "RETAILER") {
      if (!shopName.trim()) {
        setError("Shop Name is required.");
        return;
      }
      if (shopCategory === "Other" && !shopCustomCategory.trim()) {
        setError("Please specify your shop category.");
        return;
      }
    }

    if (role === "SUPPLIER" || role === "MANUFACTURER") {
      if (!companyName.trim()) {
        setError(role === "SUPPLIER" ? "Business / Company Name is required." : "Company / Factory Name is required.");
        return;
      }
      if (businessCategory === "Other" && !businessCustomCategory.trim()) {
        setError("Please specify your category.");
        return;
      }
    }

    setLoading(true);
    setError(null);

    try {
      const payload = {
        role,
        name,
        email,
        phone,
        password,
        confirmPassword,
        shopName,
        shopCategory,
        shopCustomCategory,
        companyName,
        businessCategory,
        businessCustomCategory,
        products,
        address: locationData.address,
        latitude: locationData.latitude,
        longitude: locationData.longitude,
        distance: locationData.distance,
      };

      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Registration failed.");
      }

      // Successful registration -> auto logged in -> populate auth query cache & invalidate
      queryClient.setQueryData(["auth_me"], { user: data.user });
      await queryClient.invalidateQueries({ queryKey: ["auth_me"] });

      router.push(data.redirectUrl || "/search");
      router.refresh();
    } catch (err: any) {
      setError(err.message || "An unexpected error occurred.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <Container size="sm" py={40}>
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
              Create an Account
            </Title>
            <Text size="xs" c="dimmed">
              Join the local commerce network in seconds
            </Text>
          </Stack>

          {/* Account Type Selection (Admin is omitted) */}
          <div>
            <Text fw={600} size="sm" mb={6}>
              Choose Account Type:
            </Text>
            <SegmentedControl
              fullWidth
              color="violet"
              size="sm"
              value={role}
              onChange={handleRoleChange}
              data={[
                { label: "👤 Customer", value: "CUSTOMER" },
                { label: "🏪 Retailer", value: "RETAILER" },
                { label: "🚚 Supplier", value: "SUPPLIER" },
                { label: "🏭 Manufacturer", value: "MANUFACTURER" },
              ]}
            />
          </div>

          {error && (
            <Alert color="red" radius="md" title="Registration Error">
              {error}
            </Alert>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit}>
            <Stack gap="md">
              {/* STEP 1: Account Information (For All Roles) */}
              {step === 1 && (
                <>
                  <Group justify="space-between" align="center">
                    <Text fw={700} size="sm" c="violet">
                      {role === "CUSTOMER" ? "Customer Details" : "Step 1: Account Information"}
                    </Text>
                    {role !== "CUSTOMER" && (
                      <Badge color="violet" variant="light" size="xs">
                        Step 1 of 2
                      </Badge>
                    )}
                  </Group>

                  <TextInput
                    label="Name"
                    placeholder="Enter your full name"
                    value={name}
                    onChange={(e) => setName(e.currentTarget.value)}
                    required
                    radius="md"
                  />

                  <TextInput
                    label="Email ID"
                    placeholder="e.g. yourname@example.com"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.currentTarget.value)}
                    required
                    radius="md"
                  />

                  <TextInput
                    label={role === "CUSTOMER" ? "Phone Number" : "Mobile Number"}
                    placeholder="e.g. 9876543210"
                    value={phone}
                    onChange={(e) => setPhone(e.currentTarget.value)}
                    required
                    radius="md"
                  />

                  <PasswordInput
                    label="Password"
                    placeholder="Minimum 6 characters"
                    value={password}
                    onChange={(e) => setPassword(e.currentTarget.value)}
                    required
                    radius="md"
                  />

                  <PasswordInput
                    label="Confirm Password"
                    placeholder="Re-enter your password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.currentTarget.value)}
                    required
                    radius="md"
                  />

                  {role === "CUSTOMER" ? (
                    <Button
                      type="submit"
                      color="violet"
                      size="md"
                      radius="md"
                      loading={loading}
                      fullWidth
                      mt="xs"
                      style={{ backgroundColor: "#6B21A8" }}
                    >
                      Create Account
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      color="violet"
                      size="md"
                      radius="md"
                      fullWidth
                      mt="xs"
                      onClick={handleNext}
                      style={{ backgroundColor: "#6B21A8" }}
                    >
                      NEXT →
                    </Button>
                  )}
                </>
              )}

              {/* STEP 2: Retailer Shop Information */}
              {step === 2 && role === "RETAILER" && (
                <>
                  <Group justify="space-between" align="center">
                    <Text fw={700} size="sm" c="violet">
                      Step 2: Shop Information
                    </Text>
                    <Badge color="violet" variant="light" size="xs">
                      Step 2 of 2
                    </Badge>
                  </Group>

                  <TextInput
                    label="Shop Name"
                    placeholder="e.g. Sharma Electronics"
                    value={shopName}
                    onChange={(e) => setShopName(e.currentTarget.value)}
                    required
                    radius="md"
                  />

                  <Select
                    label="Shop Category"
                    placeholder="Search or select category"
                    data={RETAILER_CATEGORIES}
                    value={shopCategory}
                    onChange={(val) => setShopCategory(val)}
                    searchable
                    required
                    radius="md"
                  />

                  {shopCategory === "Other" && (
                    <TextInput
                      label="Specify Shop Category"
                      placeholder="e.g. Organic Dairy & Farm Products"
                      value={shopCustomCategory}
                      onChange={(e) => setShopCustomCategory(e.currentTarget.value)}
                      required
                      radius="md"
                    />
                  )}

                  {/* Read-Only Location Field */}
                  <TextInput
                    label="Location"
                    value={`${locationData.distance} km away (Demo: ${locationData.latitude}, ${locationData.longitude})`}
                    description="Location services not added. Dummy location will be considered."
                    disabled
                    radius="md"
                  />

                  <Group gap="sm" mt="xs">
                    <Button
                      type="button"
                      variant="default"
                      size="md"
                      radius="md"
                      onClick={() => setStep(1)}
                    >
                      ← BACK
                    </Button>
                    <Button
                      type="submit"
                      color="violet"
                      size="md"
                      radius="md"
                      loading={loading}
                      style={{ flex: 1, backgroundColor: "#6B21A8" }}
                    >
                      Register Retailer
                    </Button>
                  </Group>
                </>
              )}

              {/* STEP 2: Supplier Business Information */}
              {step === 2 && role === "SUPPLIER" && (
                <>
                  <Group justify="space-between" align="center">
                    <Text fw={700} size="sm" c="violet">
                      Step 2: Business Information
                    </Text>
                    <Badge color="violet" variant="light" size="xs">
                      Step 2 of 2
                    </Badge>
                  </Group>

                  <TextInput
                    label="Business / Company Name"
                    placeholder="e.g. Apex Electronics Distribution"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.currentTarget.value)}
                    required
                    radius="md"
                  />

                  <Select
                    label="Supplier Category"
                    placeholder="Search or select category"
                    data={SUPPLIER_CATEGORIES}
                    value={businessCategory}
                    onChange={(val) => setBusinessCategory(val)}
                    searchable
                    required
                    radius="md"
                  />

                  {businessCategory === "Other" && (
                    <TextInput
                      label="Specify Category"
                      placeholder="Enter custom category"
                      value={businessCustomCategory}
                      onChange={(e) => setBusinessCustomCategory(e.currentTarget.value)}
                      required
                      radius="md"
                    />
                  )}

                  {/* Multi-select products supplied with custom item creation */}
                  <TagsInput
                    label="Products Supplied"
                    placeholder="Search or type product... (Press Enter to add)"
                    description="Select existing products or type new ones to supply"
                    data={catalogProductNames}
                    value={products}
                    onChange={setProducts}
                    radius="md"
                  />

                  {/* Read-Only Location Field */}
                  <TextInput
                    label="Location"
                    value={`${locationData.distance} km away (Demo: ${locationData.latitude}, ${locationData.longitude})`}
                    description="Location services not added. Dummy location will be considered."
                    disabled
                    radius="md"
                  />

                  <Group gap="sm" mt="xs">
                    <Button
                      type="button"
                      variant="default"
                      size="md"
                      radius="md"
                      onClick={() => setStep(1)}
                    >
                      ← BACK
                    </Button>
                    <Button
                      type="submit"
                      color="violet"
                      size="md"
                      radius="md"
                      loading={loading}
                      style={{ flex: 1, backgroundColor: "#6B21A8" }}
                    >
                      REGISTER SUPPLIER
                    </Button>
                  </Group>
                </>
              )}

              {/* STEP 2: Manufacturer Business Information */}
              {step === 2 && role === "MANUFACTURER" && (
                <>
                  <Group justify="space-between" align="center">
                    <Text fw={700} size="sm" c="violet">
                      Step 2: Manufacturing Information
                    </Text>
                    <Badge color="violet" variant="light" size="xs">
                      Step 2 of 2
                    </Badge>
                  </Group>

                  <TextInput
                    label="Company / Factory Name"
                    placeholder="e.g. Tata Cables & Hardware Mfg"
                    value={companyName}
                    onChange={(e) => setCompanyName(e.currentTarget.value)}
                    required
                    radius="md"
                  />

                  <Select
                    label="Manufacturing Category"
                    placeholder="Search or select category"
                    data={MANUFACTURER_CATEGORIES}
                    value={businessCategory}
                    onChange={(val) => setBusinessCategory(val)}
                    searchable
                    required
                    radius="md"
                  />

                  {businessCategory === "Other" && (
                    <TextInput
                      label="Specify Category"
                      placeholder="Enter custom category"
                      value={businessCustomCategory}
                      onChange={(e) => setBusinessCustomCategory(e.currentTarget.value)}
                      required
                      radius="md"
                    />
                  )}

                  {/* Multi-select products manufactured with custom item creation */}
                  <TagsInput
                    label="Products Manufactured"
                    placeholder="Search or type product... (Press Enter to add)"
                    description="Select existing products or type new ones to manufacture"
                    data={catalogProductNames}
                    value={products}
                    onChange={setProducts}
                    radius="md"
                  />

                  {/* Read-Only Location Field */}
                  <TextInput
                    label="Location"
                    value={`${locationData.distance} km away (Demo: ${locationData.latitude}, ${locationData.longitude})`}
                    description="Location services not added. Dummy location will be considered."
                    disabled
                    radius="md"
                  />

                  <Group gap="sm" mt="xs">
                    <Button
                      type="button"
                      variant="default"
                      size="md"
                      radius="md"
                      onClick={() => setStep(1)}
                    >
                      ← BACK
                    </Button>
                    <Button
                      type="submit"
                      color="violet"
                      size="md"
                      radius="md"
                      loading={loading}
                      style={{ flex: 1, backgroundColor: "#6B21A8" }}
                    >
                      REGISTER MANUFACTURER
                    </Button>
                  </Group>
                </>
              )}
            </Stack>
          </form>

          {/* Sign In Link */}
          <Group justify="center" gap="xs">
            <Text size="sm" c="dimmed">
              Already have an account?
            </Text>
            <Anchor component={Link} href="/login" fw={600} size="sm" c="violet">
              SIGN IN
            </Anchor>
          </Group>
        </Stack>
      </Card>
    </Container>
  );
}
