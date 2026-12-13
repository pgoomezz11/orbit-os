import type { Metadata } from "next";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { AppShell } from "@/components/shell";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "ORBIT OS", template: "%s · ORBIT OS" },
  description: "Every customer. Every connection. One universe. — CRM single source of truth for ORBIT (synthetic demo).",
  icons: { icon: "/icon.svg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`}>
      <body><AppShell>{children}</AppShell></body>
    </html>
  );
}
