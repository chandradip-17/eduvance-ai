import { readFileSync } from "node:fs";
import { expect, type Page } from "@playwright/test";

export type Role = "Super administrator" | "Institution administrator" | "Teacher" | "Student" | "Parent or guardian";
const axe = readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

export async function signIn(page: Page, role: Role) {
  await page.goto("/login");
  await page.getByRole("button", { name: `Open the demo as ${role}` }).click();
  await page.waitForURL("**/dashboard");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
}

/** WCAG 2 A and AA rules. Returns one line per problem. */
export async function a11y(page: Page): Promise<string[]> {
  await page.evaluate(axe);
  return page.evaluate(async () => {
    const run = (window as unknown as { axe: { run: (c: Document, o: object) => Promise<{ violations: { id: string; impact: string; nodes: { target: string[]; failureSummary: string }[] }[] }> } }).axe.run;
    const { violations } = await run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"] });
    return violations.map((v) => `${v.id} (${v.impact}) x${v.nodes.length}: ${v.nodes[0].target.join(" ")} ${v.nodes[0].failureSummary.split("\n")[1]?.trim() ?? ""}`);
  });
}

/** Names the first element wider than the screen. Charts measure themselves after a resize, so it looks again for up to two seconds. */
export async function overflow(page: Page): Promise<string | null> {
  let wide = await widest(page);
  for (let i = 0; wide && i < 20; i++) { await page.waitForTimeout(100); wide = await widest(page); }
  return wide;
}

function widest(page: Page): Promise<string | null> {
  return page.evaluate(() => {
    const width = document.documentElement.clientWidth;
    const wide = [...document.querySelectorAll("main *")].filter((e) => {
      if (e.getBoundingClientRect().right <= width + 1) return false;
      for (let p = e.parentElement; p; p = p.parentElement) if (["auto", "scroll", "hidden", "clip"].includes(getComputedStyle(p).overflowX) && p !== document.body && p !== document.documentElement) return false;
      return !e.closest(".sr-only");
    });
    return wide.length ? `${wide[0].tagName}.${String(wide[0].className).slice(0, 60)}` : null;
  });
}
