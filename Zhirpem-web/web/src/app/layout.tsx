import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = { title: "Жирпем", description: "Жирпем — социальная сеть", manifest: "/manifest.json", icons: { icon: "/icon.png", apple: "/apple-icon.png" }, appleWebApp: { capable: true, title: "Жирпем" } };
export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover", themeColor: "#121413" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru" data-theme="dark">
      <body>{children}</body>
    </html>
  );
}
