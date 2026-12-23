import type { Metadata, Viewport } from "next";
import "./globals.css";
import { PwaManager } from "@/components/PwaManager";
import { APP_NAME } from "@/lib/branding";

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
  viewportFit: "cover",
  themeColor: "#be123c",
};

export const metadata: Metadata = {
  title: `${APP_NAME} — Dating & Connections`,
  description:
    "Discover people who share your values, connect through mutual interest, and build meaningful relationships.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: APP_NAME,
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
