import "server-only";
import { cookies, headers } from "next/headers";
import { cache } from "react";
import { isLocale, LOCALE_COOKIE, type Locale } from "@/lib/i18n/config";
import { MESSAGES } from "@/lib/i18n/messages";

/** The chosen language, else the browser's first supported one, else English. */
export const getLocale = cache(async (): Promise<Locale> => {
  const saved = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(saved)) return saved;
  const accepted = (await headers()).get("accept-language") ?? "";
  return accepted.split(",").map((part) => part.trim().slice(0, 2).toLowerCase()).find(isLocale) ?? "en";
});

export async function getMessages() {
  return MESSAGES[await getLocale()];
}

export const DISPLAY_COOKIE = "eduvance-display";
const THEMES = ["light", "dark", "contrast"] as const;
const SIZES = ["standard", "large", "larger", "largest"] as const;
export type Theme = (typeof THEMES)[number];
export type TextSize = (typeof SIZES)[number];

/** Stored in a cookie so the first byte of HTML already has the right theme and text size. */
export async function getDisplay(): Promise<{ theme: Theme; text: TextSize }> {
  const [theme, text] = ((await cookies()).get(DISPLAY_COOKIE)?.value ?? "").split(".");
  return {
    theme: THEMES.find((t) => t === theme) ?? "light",
    text: SIZES.find((s) => s === text) ?? "standard",
  };
}
