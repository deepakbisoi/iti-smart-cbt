import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ServiceWorker } from "@/components/pwa";

export const metadata: Metadata = {
  title: "ITI Topper | CBT Mock Test",
  description: "ITI trade-wise computer based examination platform",
  icons: { icon: "/icon-192.png", apple: "/icon-192.png" },
};
export const viewport: Viewport = { themeColor: "#092b66", width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  const sb = process.env.NEXT_PUBLIC_SUPABASE_URL;
  return <html lang="en"><head>{sb && <link rel="preconnect" href={sb} crossOrigin="anonymous" />}</head><body>{children}<ServiceWorker /></body></html>;
}
