import crypto from "crypto";
import { cookies } from "next/headers";
import { Role } from "@prisma/client";
import { prisma } from "./prisma";

const SESSION_COOKIE_NAME = "synapse_session";
const SESSION_SECRET = process.env.SESSION_SECRET || "synapse-prototype-secret-salt-2026";

export interface AuthSession {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  role: Role;
  retailerId?: string;
  supplierId?: string;
  manufacturerId?: string;
  shopName?: string;
}

// --- Password Hashing & Verification using Node.js crypto ---
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto
    .pbkdf2Sync(password, salt, 1000, 64, "sha512")
    .toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash) return false;
  // If stored in plain text during simple demo fallback:
  if (!storedHash.includes(":")) {
    return password === storedHash;
  }
  const [salt, originalHash] = storedHash.split(":");
  const computedHash = crypto
    .pbkdf2Sync(password, salt, 1000, 64, "sha512")
    .toString("hex");
  return computedHash === originalHash;
}

// --- Session Signing & Verification ---
function signPayload(payload: string): string {
  const hmac = crypto.createHmac("sha256", SESSION_SECRET);
  hmac.update(payload);
  return hmac.digest("hex");
}

export function encodeSession(session: AuthSession): string {
  const json = JSON.stringify(session);
  const base64 = Buffer.from(json).toString("base64url");
  const signature = signPayload(base64);
  return `${base64}.${signature}`;
}

export function decodeSession(token: string): AuthSession | null {
  try {
    const [base64, signature] = token.split(".");
    if (!base64 || !signature) return null;
    const expectedSig = signPayload(base64);
    if (!crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expectedSig))) {
      return null;
    }
    const json = Buffer.from(base64, "base64url").toString("utf-8");
    const session = JSON.parse(json) as AuthSession;
    if (session.role === Role.RETAILER && session.name?.endsWith(" Admin")) {
      session.name = session.name.replace(/\s+Admin$/i, "");
    }
    return session;
  } catch {
    return null;
  }
}

// --- Next.js Cookie Helpers ---
export async function getSession(): Promise<AuthSession | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;
  return decodeSession(token);
}

export function getSessionFromRequest(req: Request): AuthSession | null {
  const cookieHeader = req.headers.get("cookie") || "";
  const match = cookieHeader.match(new RegExp(`(?:^|; )${SESSION_COOKIE_NAME}=([^;]*)`));
  if (!match) return null;
  const token = decodeURIComponent(match[1]);
  return decodeSession(token);
}

export function getSessionCookieHeader(session: AuthSession): string {
  const token = encodeSession(session);
  // Set Max-Age to 7 days
  return `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}`;
}

export function getClearSessionCookieHeader(): string {
  return `${SESSION_COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT`;
}

// --- Role-Based Authorization Helpers ---
export function hasRequiredRole(userRole: Role, required: Role | Role[]): boolean {
  if (userRole === Role.ADMIN) return true; // Admin has access
  if (Array.isArray(required)) {
    return required.includes(userRole);
  }
  return userRole === required;
}

// --- User Profile Retrieval for Session ---
export async function buildUserSession(userId: string): Promise<AuthSession | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      retailer: { select: { id: true, name: true } },
      supplier: { select: { id: true } },
      manufacturer: { select: { id: true } },
    },
  });

  if (!user) return null;

  const shopName = user.retailer?.name;
  // For retailers, dynamically map their actual shop name (e.g. "Sharma Electronics")
  // instead of the user account name which may have an "Admin" suffix
  const displayName =
    user.role === Role.RETAILER
      ? (shopName || user.name.replace(/\s+Admin$/i, ""))
      : user.name;

  return {
    id: user.id,
    name: displayName,
    email: user.email,
    phone: user.phone,
    role: user.role,
    retailerId: user.retailer?.id,
    supplierId: user.supplier?.id,
    manufacturerId: user.manufacturer?.id,
    ...(shopName ? { shopName } : {}),
  };
}
