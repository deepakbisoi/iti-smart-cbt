import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "ITI SMART CBT | Turner",
  description: "ITI trade-wise computer based examination platform"
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
