import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Decidra | Technical decision briefs",
  description: "Source-backed technical decision briefs for developers.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
