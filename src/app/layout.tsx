import type { Metadata, Viewport } from "next";
import "./globals.css";
import { PwaManager } from "@/components/PwaManager";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: "#be123c",
};

export const metadata: Metadata = {
  title: "Sutra — Unified Matchmaking & Marriage Bureau Platform",
  description:
    "Connect individuals, families, verified marriage bureaus, and platform administrators on one modern matrimonial platform.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Sutra",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  formatDetection: {
    telephone: false,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#faf7f5] text-stone-900 antialiased">
        {children}
        <PwaManager />
      </body>
    </html>
  );
}
