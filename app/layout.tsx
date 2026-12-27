import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ULTRON",
  description: "Personal voice AI assistant — voice, brain, YouTube, Calendar, memory",
};

export const viewport: Viewport = {
  themeColor: "#08040a",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
