import type { Metadata } from "next";
import { headers } from "next/headers";
import localFont from "next/font/local";
import "./globals.css";

const geist = localFont({ src: "./fonts/files/Geist-Variable.woff2", weight: "100 900" });
const mono = localFont({
  src: "./fonts/files/GeistMono-Variable.woff2", weight: "100 900", variable: "--geist-mono",
});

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
            ? theme : "light";
        })()`}</script>
      </head>
      <body className={`${geist.className} ${mono.variable}`}>{children}</body>
    </html>
  );
}
