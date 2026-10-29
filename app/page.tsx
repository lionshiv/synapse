import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { Role } from "@prisma/client";

export const dynamic = "force-dynamic";

export default async function Home() {
  const session = await getSession();

  if (!session) {
    redirect("/login");
  }

  switch (session.role) {
    case Role.CUSTOMER:
      redirect("/search");
    case Role.RETAILER:
      redirect("/retailer/orders");
    case Role.SUPPLIER:
      redirect("/supplier");
    case Role.MANUFACTURER:
      redirect("/manufacturer");
    case Role.ADMIN:
      redirect("/admin");
    default:
      redirect("/login");
  }
}

