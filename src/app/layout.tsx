import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Hanken_Grotesk } from "next/font/google";
import type { ReactNode } from "react";
import { Toaster } from "sonner";
import { getDisplay, getLocale } from "@/server/locale";
import "./globals.css";

const body = Hanken_Grotesk({ subsets: ["latin", "latin-ext"], variable: "--font-body", display: "swap" });
const heading = Bricolage_Grotesque({ subsets: ["latin", "latin-ext"], variable: "--font-heading", display: "swap" });

const summary = "A school platform that shows teachers which students could use a check-in, and exactly why.";

export const metadata: Metadata = {
  // Link previews need absolute addresses. The picture is opengraph-image.png in this folder.
  metadataBase: new URL(process.env.APP_URL || "http://localhost:3000"),
  title: { default: "EDUVANCE AI", template: "%s | EDUVANCE AI" },
  description: summary,
  openGraph: { type: "website", siteName: "EDUVANCE AI", title: "EDUVANCE AI", description: summary },
  twitter: { card: "summary_large_image" },
};
export const viewport: Viewport = { themeColor: "#101828" };

export default async function RootLayout({ children }: { children: ReactNode }) {
  const [locale, display] = await Promise.all([getLocale(), getDisplay()]);
  return (
    <html lang={locale} data-theme={display.theme} data-text={display.text} className={`${body.variable} ${heading.variable}`} data-scroll-behavior="smooth">
      <body>
        {children}
        <Toaster position="bottom-right" richColors closeButton theme={display.theme === "dark" ? "dark" : "light"} toastOptions={{ duration: 5000 }} />
      </body>
    </html>
  );
}
