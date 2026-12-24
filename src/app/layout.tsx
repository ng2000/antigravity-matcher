import type { Metadata, Viewport } from "next";
import { Anek_Latin, Rozha_One } from "next/font/google";
import "./globals.css";
import { PwaProvider } from "@/components/PwaManager";
import { APP_NAME, APP_URL } from "@/lib/branding";
import { THEME_COLOR } from "@/lib/theme-color";

const sans = Anek_Latin({ subsets: ["latin"], variable: "--font-sans", display: "swap" });
const display = Rozha_One({ subsets: ["latin"], weight: "400", variable: "--font-display", display: "swap" });

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: THEME_COLOR.light },
    { media: "(prefers-color-scheme: dark)", color: THEME_COLOR.dark },
  ],
};

const description =
  "Free matrimony for people who are serious about marriage. Your contact details stay private until you both say yes.";

export const metadata: Metadata = {
  metadataBase: new URL(APP_URL),
  title: { default: `${APP_NAME}: matrimony, at your own pace`, template: `%s | ${APP_NAME}` },
  description,
  openGraph: { title: `${APP_NAME}: matrimony, at your own pace`, description, siteName: APP_NAME, type: "website", locale: "en_IN" },
  twitter: { card: "summary_large_image" },
  appleWebApp: { capable: true, statusBarStyle: "default", title: APP_NAME },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  formatDetection: { telephone: false },
};

// Runs before first paint so the saved theme never flashes.
const themeScript = `try{var t=localStorage.getItem("sutra-theme");document.documentElement.dataset.theme=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches)?"dark":"light"}catch(e){}`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en-IN" className={`${sans.variable} ${display.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <PwaProvider>{children}</PwaProvider>
      </body>
    </html>
  );
}
