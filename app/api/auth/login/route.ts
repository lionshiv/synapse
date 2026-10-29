import { prisma } from "@/lib/prisma";
import { apiError } from "@/lib/http";
import {
  buildUserSession,
  getSessionCookieHeader,
  hashPassword,
  verifyPassword,
} from "@/lib/auth";
import { Role } from "@prisma/client";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const { identifier, password } = body;

    if (!identifier || !password) {
      return apiError("Please provide both identifier (email or phone) and password.", 400);
    }

    const trimmedIdentifier = identifier.trim();

    // 1. Admin Login Special Handling
    if (trimmedIdentifier.toLowerCase() === "admin") {
      if (password !== "admin") {
        return apiError("Invalid credentials for administrator.", 401);
      }

      // Find or create the Admin user in PostgreSQL
      let adminUser = await prisma.user.findFirst({
        where: {
          OR: [
            { email: "admin@synapse.demo" },
            { phone: "admin" },
            { role: Role.ADMIN },
          ],
        },
      });

      if (!adminUser) {
        adminUser = await prisma.user.create({
          data: {
            name: "System Administrator",
            email: "admin@synapse.demo",
            phone: "admin",
            password: hashPassword("admin"),
            role: Role.ADMIN,
          },
        });
      }

      const session = await buildUserSession(adminUser.id);
      if (!session) {
        return apiError("Unable to establish admin session.", 500);
      }

      const cookieHeader = getSessionCookieHeader(session);
      return new Response(
        JSON.stringify({
          user: session,
          redirectUrl: "/admin",
        }),
        {
          status: 200,
          headers: {
            "Content-Type": "application/json",
            "Set-Cookie": cookieHeader,
          },
        }
      );
    }

    // 2. Standard User Lookup (by Email or Phone)
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: trimmedIdentifier.toLowerCase() },
          { phone: trimmedIdentifier },
        ],
      },
    });

    if (!user) {
      return apiError("No account found with this email or phone number.", 401);
    }

    // 3. Verify Password
    const isValid = verifyPassword(password, user.password);
    if (!isValid) {
      return apiError("Incorrect password. Please try again.", 401);
    }

    // 4. Build session
    const session = await buildUserSession(user.id);
    if (!session) {
      return apiError("Unable to establish user session.", 500);
    }

    // 5. Determine Redirect URL by Role
    let redirectUrl = "/search";
    switch (session.role) {
      case Role.CUSTOMER:
        redirectUrl = "/search";
        break;
      case Role.RETAILER:
        redirectUrl = "/retailer/orders";
        break;
      case Role.SUPPLIER:
        redirectUrl = "/supplier";
        break;
      case Role.MANUFACTURER:
        redirectUrl = "/manufacturer";
        break;
      case Role.ADMIN:
        redirectUrl = "/admin";
        break;
      default:
        redirectUrl = "/search";
    }

    const cookieHeader = getSessionCookieHeader(session);
    return new Response(
      JSON.stringify({
        user: session,
        redirectUrl,
      }),
      {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Set-Cookie": cookieHeader,
        },
      }
    );
  } catch (error) {
    console.error("Login error:", error);
    return apiError("An unexpected error occurred during login.", 500);
  }
}
