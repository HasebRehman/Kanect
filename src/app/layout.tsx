import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Kanect - Your apps, one connection",
  icons: { icon: "/brand/kanect-logo.png", apple: "/brand/kanect-logo.png" },
  description: "Connect your apps and access them through your AI assistant.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen font-sans antialiased">{children}</body>
    </html>
  );
}
