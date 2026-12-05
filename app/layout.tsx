import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Backyard Barista — Good coffee. Good company.",
  description: "Thoughtfully sourced coffee and a little AI barista to help you find your next favorite cup.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body>{children}</body></html>;
}
