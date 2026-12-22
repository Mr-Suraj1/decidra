import type { Metadata } from "next";
import { headers } from "next/headers";
import "./globals.css";

export const metadata: Metadata = {
  title: "Decidra | Technical decision briefs",
  description: "Source-backed technical decision briefs for developers.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const policy = (await headers()).get("content-security-policy");
  const nonce = policy?.match(/'nonce-([^']+)'/)?.[1];
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script nonce={nonce}>{`(() => {
          let theme;
          try { theme = localStorage.getItem("decidra-theme") } catch {}
          document.documentElement.dataset.theme = ["dark", "light"].includes(theme)
            ? theme : matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
        })()`}</script>
      </head>
      <body>{children}</body>
    </html>
  );
}
