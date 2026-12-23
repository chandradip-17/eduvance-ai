// Retakes the product pictures on the landing page from the running demo: node scripts/screenshots.mjs [url]
import { mkdirSync } from "node:fs";
import { chromium } from "@playwright/test";

const url = process.argv[2] ?? "http://localhost:3000";
const out = "public/product";
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: process.platform === "win32" ? "msedge" : "chrome" });
const open = async (role) => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1.5, reducedMotion: "reduce" });
  await page.goto(`${url}/login`);
  await page.getByRole("button", { name: `Open the demo as ${role}` }).click();
  await page.waitForURL("**/dashboard");
  await page.waitForLoadState("networkidle");
  await page.mouse.move(0, 0);
  await page.waitForTimeout(400);
  return page;
};
await Promise.all([["teacher", "Teacher"], ["student", "Student"], ["parent", "Parent or guardian"], ["admin", "Institution administrator"]].map(async ([file, role]) => {
  const page = await open(role);
  await page.screenshot({ path: `${out}/${file}.png` });
  if (file !== "teacher") return;
  // Ingrid has a finished support record, so the picture shows a score before and after.
  await page.goto(`${url}/success?q=Ingrid`);
  await page.goto(url + (await page.locator("main a[href^='/success/']", { hasText: "Ingrid" }).first().getAttribute("href")));
  await page.locator("#support").scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/success.png` });
}));
await browser.close();
