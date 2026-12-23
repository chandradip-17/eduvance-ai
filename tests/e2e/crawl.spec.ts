import { expect, test, type Page } from "@playwright/test";
import { a11y, overflow, signIn, type Role } from "./helpers";

/** /students/abc?class=1 and /students/xyz?class=2 are the same kind of page, so two of each kind are visited. */
const kind = (href: string) => {
  const u = new URL(href, "http://x");
  return u.pathname.replace(/\/c[a-z0-9]{20,}/g, "/:id") + "?" + [...u.searchParams].map(([k, v]) => (["view", "status", "tab"].includes(k) ? `${k}=${v}` : k)).sort().join("&");
};

// Recording a trace of every page visited would take longer than the visits.
test.use({ trace: "off" });

const ROLES: Role[] = ["Institution administrator", "Teacher", "Parent or guardian", "Student", "Super administrator"];
for (const role of ROLES) {
  test(`every link works for: ${role}`, async ({ page, context }) => {
    test.setTimeout(240_000);
    const problems: string[] = [];
    await signIn(page, role);
    const queue = ["/dashboard"];
    const seen = new Map<string, number>();
    let visited = 0;
    const visit = async (page: Page, href: string) => {
      const k = kind(href);
      const times = (seen.get(k) ?? 0) + 1;
      if (times > 2) return;
      seen.set(k, times);
      if (href.startsWith("/api/")) {
        const r = await page.request.get(href);
        if (r.status() !== 200) problems.push(`${href}: ${r.status()}`);
        return;
      }
      const response = await page.goto(href);
      visited++;
      if (!response?.ok()) problems.push(`${href}: ${response?.status()}`);
      const text = await page.locator("main").innerText();
      if (/Something went wrong|This page did not load/i.test(text)) problems.push(`${href}: error boundary`);
      if (/undefined|NaN|\[object|Invalid Date/.test(text)) problems.push(`${href}: broken text: ${text.match(/.{0,40}(undefined|NaN|\[object|Invalid Date).{0,20}/)?.[0]}`);
      if ((await page.locator("h1").count()) !== 1) problems.push(`${href}: ${await page.locator("h1").count()} h1 headings`);
      if (times === 1) {
        for (const v of await a11y(page)) problems.push(`${href}: ${v}`);
        await page.setViewportSize({ width: 375, height: 800 });
        const wide = await overflow(page);
        if (wide) problems.push(`${href}: overflows at 375px: ${wide}`);
        await page.setViewportSize({ width: 1280, height: 800 });
      }
      const links = await page.locator("a[href^='/']").evaluateAll((all) => all.map((a) => a.getAttribute("href") as string));
      queue.push(...links.map((l) => l.split("#")[0]).filter((l) => l && l !== "/"));
    };
    // Tabs share one queue. The administrator reaches the most pages and gets two. A tab waits while others may still add links.
    let busy = 0;
    const tab = async (page: Page) => {
      page.on("pageerror", (e) => problems.push(`${page.url()}: script error: ${e.message.slice(0, 200)}`));
      page.on("console", (m) => { if (m.type() === "error" && !m.text().includes("404 (Not Found)")) problems.push(`${page.url()}: console: ${m.text().slice(0, 200)}`); });
      while (queue.length || busy) {
        const href = queue.shift();
        if (!href) { await page.waitForTimeout(50); continue; }
        busy++;
        try { await visit(page, href); } finally { busy--; }
      }
    };
    await Promise.all((role === "Institution administrator" ? [page, await context.newPage()] : [page]).map(tab));
    console.log(`${role}: ${visited} pages, ${seen.size} kinds`);
    expect([...new Set(problems)]).toEqual([]);
  });
}

test("public pages are accessible and fit a phone", async ({ page }) => {
  const problems: string[] = [];
  page.on("console", (m) => { if (m.type() === "error") problems.push(m.text()); });
  for (const path of ["/", "/login", "/register"]) {
    expect((await page.goto(path))?.status()).toBe(200);
    for (const v of await a11y(page)) problems.push(`${path}: ${v}`);
    await page.setViewportSize({ width: 375, height: 800 });
    const wide = await overflow(page);
    if (wide) problems.push(`${path}: overflows ${wide}`);
    await page.setViewportSize({ width: 1280, height: 800 });
  }
  expect(problems).toEqual([]);
  expect((await page.goto("/nothing-here"))?.status()).toBe(404);
});

test("private pages send signed-out visitors to sign in", async ({ page }) => {
  for (const path of ["/dashboard", "/students", "/fees", "/audit"]) { await page.goto(path); await expect(page).toHaveURL(/\/login/); }
});
