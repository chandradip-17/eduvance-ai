import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const DAY = 86_400_000;

/** School dates are calendar days, stored as UTC midnight. */
export function dayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}
export function todayUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()));
}
export function addDays(date: Date, days: number): Date {
  return new Date(date.getTime() + days * DAY);
}
export function daysBetween(from: Date, to: Date): number {
  return Math.round((to.getTime() - from.getTime()) / DAY);
}

export function formatDate(date: Date | string, locale = "en", options?: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat(locale, options ?? { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(date));
}
export function formatDateTime(date: Date | string, locale = "en"): string {
  return new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }).format(new Date(date));
}
export function formatMoney(amount: number, currency = "USD", locale = "en"): string {
  return new Intl.NumberFormat(locale, { style: "currency", currency, maximumFractionDigits: amount % 1 === 0 ? 0 : 2 }).format(amount);
}
export function formatPercent(value: number | null | undefined): string {
  return value === null || value === undefined ? "No data" : `${Math.round(value)}%`;
}
export function titleCase(value: string): string {
  const text = value.replaceAll("_", " ").toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}
export function initials(name: string): string {
  return name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("");
}
export function average(values: number[]): number | null {
  return values.length === 0 ? null : values.reduce((sum, v) => sum + v, 0) / values.length;
}
/** "exam.paper_added" becomes "Exam paper added". */
export function auditLabel(action: string): string {
  if (action === "auth.login") return "Signed in";
  return titleCase(action.replaceAll(/[._]/g, " "));
}

/** Keeps names such as "Grade 10-A" on one line by using a hyphen that does not break. */
export function keepWords(value: string): string {
  return value.replace(/(\w)-(?=\w)/g, "$1\u2011");
}
