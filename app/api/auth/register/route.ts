import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/http";
import {
  buildUserSession,
  getSessionCookieHeader,
  hashPassword,
} from "@/lib/auth";
import { Role } from "@prisma/client";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const {
      role,
      name,
      email,
      phone,
      password,
      confirmPassword,
      // Retailer fields
      shopName,
      shopCategory,
      shopCustomCategory,
      // Supplier & Manufacturer fields
      companyName,
      businessCategory,
      businessCustomCategory,
      products,
      // Location
      address,
      latitude,
      longitude,
      distance,
    } = body;

    // 1. Basic validation
    if (!role || !name || !email || !phone || !password) {
      return apiError("All account fields are required.", 400);
    }

    if (password !== confirmPassword) {
      return apiError("Password and Confirm Password do not match.", 400);
    }

    if (password.length < 6) {
      return apiError("Password must be at least 6 characters long.", 400);
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email.trim())) {
      return apiError("Please provide a valid email address.", 400);
    }

    const phoneRegex = /^[0-9+()-\s]{7,15}$/;
    if (!phoneRegex.test(phone.trim())) {
      return apiError("Please provide a valid phone number (at least 7 digits).", 400);
    }

    // Prohibit Admin registration
    if (role === Role.ADMIN || role === "ADMIN") {
      return apiError("Administrator accounts cannot be registered publicly.", 403);
    }

    const normalizedEmail = email.trim().toLowerCase();
    const normalizedPhone = phone.trim();

    // 2. Check for unique email and phone
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [{ email: normalizedEmail }, { phone: normalizedPhone }],
      },
    });

    if (existingUser) {
      if (existingUser.email?.toLowerCase() === normalizedEmail) {
        return apiError("An account with this email address already exists.", 409);
      }
      if (existingUser.phone === normalizedPhone) {
        return apiError("An account with this phone number already exists.", 409);
      }
    }

    const hashedPassword = hashPassword(password);

    // 3. Process registration based on Role
    let createdUserId = "";
    let redirectUrl = "/search";

    if (role === Role.CUSTOMER || role === "CUSTOMER") {
      const user = await prisma.user.create({
        data: {
          name: name.trim(),
          email: normalizedEmail,
          phone: normalizedPhone,
          password: hashedPassword,
          role: Role.CUSTOMER,
        },
      });
      createdUserId = user.id;
      redirectUrl = "/search";
    } else if (role === Role.RETAILER || role === "RETAILER") {
      if (!shopName?.trim()) {
        return apiError("Shop Name is required for Retailer registration.", 400);
      }

      const finalCategory = shopCategory === "Other" && shopCustomCategory
        ? shopCustomCategory.trim()
        : shopCategory || "General Store";

      const demoDist = typeof distance === "number" ? distance : 0.8;
      const demoLat = typeof latitude === "number" ? latitude : 18.4088;
      const demoLng = typeof longitude === "number" ? longitude : 76.5604;

      const user = await prisma.user.create({
        data: {
          name: name.trim(),
          email: normalizedEmail,
          phone: normalizedPhone,
          password: hashedPassword,
          role: Role.RETAILER,
          retailer: {
            create: {
              name: shopName.trim(),
              category: finalCategory,
              customCategory: shopCategory === "Other" ? shopCustomCategory?.trim() : null,
              address: address?.trim() || "Main Market, Latur",
              latitude: demoLat,
              longitude: demoLng,
              distance: demoDist,
              phone: normalizedPhone,
            },
          },
        },
      });
      createdUserId = user.id;
      redirectUrl = "/retailer/orders";
    } else if (role === Role.SUPPLIER || role === "SUPPLIER") {
      if (!companyName?.trim()) {
        return apiError("Company Name is required for Supplier registration.", 400);
      }

      const finalCategory = businessCategory === "Other" && businessCustomCategory
        ? businessCustomCategory.trim()
        : businessCategory || "General";

      const demoDist = typeof distance === "number" ? distance : 1.0;
      const demoLat = typeof latitude === "number" ? latitude : 18.411;
      const demoLng = typeof longitude === "number" ? longitude : 76.568;

      // Handle products list with deduplication and normalized Product linking
      const rawProducts: string[] = Array.isArray(products) ? products : [];
      const productIdsToLink: string[] = [];

      for (const prodName of rawProducts) {
        const cleanName = prodName.trim();
        if (!cleanName) continue;

        // Search for existing product case-insensitively
        let prod = await prisma.product.findFirst({
          where: {
            name: { equals: cleanName, mode: "insensitive" },
          },
        });

        // Create new catalog product if not found
        if (!prod) {
          const skuCode = `PROD-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`;
          prod = await prisma.product.create({
            data: {
              name: cleanName,
              category: finalCategory,
              description: `${cleanName} supplied by ${companyName.trim()}`,
              price: 499.0,
              sku: skuCode,
            },
          });
        }

        if (!productIdsToLink.includes(prod.id)) {
          productIdsToLink.push(prod.id);
        }
      }

      const user = await prisma.user.create({
        data: {
          name: name.trim(),
          email: normalizedEmail,
          phone: normalizedPhone,
          password: hashedPassword,
          role: Role.SUPPLIER,
          supplier: {
            create: {
              companyName: companyName.trim(),
              category: finalCategory,
              customCategory: businessCategory === "Other" ? businessCustomCategory?.trim() : null,
              address: address?.trim() || "MIDC Industrial Area, Latur",
              latitude: demoLat,
              longitude: demoLng,
              distance: demoDist,
              products: {
                create: productIdsToLink.map((pId) => ({
                  productId: pId,
                })),
              },
            },
          },
        },
      });
      createdUserId = user.id;
      redirectUrl = "/supplier";
    } else if (role === Role.MANUFACTURER || role === "MANUFACTURER") {
      if (!companyName?.trim()) {
        return apiError("Company / Factory Name is required for Manufacturer registration.", 400);
      }

      const finalCategory = businessCategory === "Other" && businessCustomCategory
        ? businessCustomCategory.trim()
        : businessCategory || "Electronics";

      const demoDist = typeof distance === "number" ? distance : 1.2;
      const demoLat = typeof latitude === "number" ? latitude : 18.395;
      const demoLng = typeof longitude === "number" ? longitude : 76.562;

      // Handle products list with deduplication and normalized Product linking
      const rawProducts: string[] = Array.isArray(products) ? products : [];
      const productIdsToLink: string[] = [];

      for (const prodName of rawProducts) {
        const cleanName = prodName.trim();
        if (!cleanName) continue;

        let prod = await prisma.product.findFirst({
          where: {
            name: { equals: cleanName, mode: "insensitive" },
          },
        });

        if (!prod) {
          const skuCode = `MFG-${Date.now().toString().slice(-6)}-${Math.floor(Math.random() * 900 + 100)}`;
          prod = await prisma.product.create({
            data: {
              name: cleanName,
              category: finalCategory,
              description: `${cleanName} manufactured by ${companyName.trim()}`,
              price: 599.0,
              sku: skuCode,
            },
          });
        }

        if (!productIdsToLink.includes(prod.id)) {
          productIdsToLink.push(prod.id);
        }
      }

      const user = await prisma.user.create({
        data: {
          name: name.trim(),
          email: normalizedEmail,
          phone: normalizedPhone,
          password: hashedPassword,
          role: Role.MANUFACTURER,
          manufacturer: {
            create: {
              companyName: companyName.trim(),
              category: finalCategory,
              customCategory: businessCategory === "Other" ? businessCustomCategory?.trim() : null,
              address: address?.trim() || "Heavy Manufacturing Zone, MIDC, Latur",
              latitude: demoLat,
              longitude: demoLng,
              distance: demoDist,
              products: {
                create: productIdsToLink.map((pId) => ({
                  productId: pId,
                })),
              },
            },
          },
        },
      });
      createdUserId = user.id;
      redirectUrl = "/manufacturer";
    } else {
      return apiError("Invalid account role selected.", 400);
    }

    // 4. Build session and set cookie
    const session = await buildUserSession(createdUserId);
    if (!session) {
      return apiError("Account registered but failed to initialize session.", 500);
    }

    const cookieHeader = getSessionCookieHeader(session);
    return new Response(
      JSON.stringify({
        success: true,
        user: session,
        redirectUrl,
      }),
      {
        status: 201,
        headers: {
          "Content-Type": "application/json",
          "Set-Cookie": cookieHeader,
        },
      }
    );
  } catch (error) {
    console.error("Registration error:", error);
    return apiError("An unexpected error occurred during registration.", 500);
  }
}
