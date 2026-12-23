import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Hanken_Grotesk } from "next/font/google";
import type { ReactNode } from "react";
import { Toaster } from "sonner";
import { getDisplay, getLocale } from "@/server/locale";
import "./globals.css";

const body = Hanken_Grotesk({ subsets: ["latin", "latin-ext"], variable: "--font-body", display: "swap" });
const heading = Bricolage_Grotesque({ subsets: ["latin", "latin-ext"], variable: "--font-heading", display: "swap" });

export const metadata: Metadata = {
  title: { default: "EDUVANCE AI", template: "%s | EDUVANCE AI" },
  description: "A school platform that shows teachers which students could use a check-in, and exactly why.",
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
