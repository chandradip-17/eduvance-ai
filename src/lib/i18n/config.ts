export const LOCALES = ["en", "hi", "bn", "es", "fr"] as const;
export type Locale = (typeof LOCALES)[number];
export const LOCALE_NAMES: Record<Locale, string> = { en: "English", hi: "हिन्दी", bn: "বাংলা", es: "Español", fr: "Français" };
export const LOCALE_ENGLISH: Record<Locale, string> = { en: "English", hi: "Hindi", bn: "Bengali", es: "Spanish", fr: "French" };
export const LOCALE_COOKIE = "eduvance-locale";
export function isLocale(value: unknown): value is Locale {
  return LOCALES.includes(value as Locale);
}
