import { getClearSessionCookieHeader } from "@/lib/auth";

export async function POST() {
  const cookieHeader = getClearSessionCookieHeader();
  return new Response(
    JSON.stringify({
      success: true,
      redirectUrl: "/login",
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
