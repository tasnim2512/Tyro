import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Tyro iClient Next.js Sandbox",
  description: "Pair Tyro terminals and test purchase/refund flows from a Next.js app.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
