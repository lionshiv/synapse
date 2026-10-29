import type { Metadata } from "next";
import "./globals.css";
import "@mantine/core/styles.css";
import "@mantine/notifications/styles.css";
import { Providers } from "./providers";
import { NavigationHeader } from "@/components/NavigationHeader";

export const metadata: Metadata = {
  title: "Synapse | Local Commerce Discovery",
  description: "Find in-stock products at nearby local stores.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <Providers>
          <NavigationHeader />
          <main>{children}</main>
        </Providers>
      </body>
    </html>
  );
}
