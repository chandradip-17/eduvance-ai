import { readFileSync } from "node:fs";
import { expect, test, type Browser, type Page } from "@playwright/test";
import { DEMO_PASSWORD } from "../../prisma/seed-password";
import { a11y, overflow, signIn, type Role } from "./helpers";

const as = async (browser: Browser, role: Role): Promise<Page> => { const page = await (await browser.newContext()).newPage(); await signIn(page, role); return page; };

test("password sign-in explains mistakes, then works, and signing out ends the session", async ({ page }) => {
  await page.goto("/login");
  const email = page.getByLabel("Email"), password = page.getByLabel("Password"), submit = page.getByRole("button", { name: "Sign in", exact: true });
  await submit.click();
  await expect(email).toHaveAttribute("aria-invalid", "true");
  await expect(email).toBeFocused();
  await email.fill("teacher@northfield.example");
  await password.fill("not-the-password-1");
  await submit.click();
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  await password.fill(DEMO_PASSWORD);
  await submit.click();
  await page.waitForURL("**/dashboard");
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL((u) => !u.pathname.startsWith("/dashboard"));
  await page.goto("/dashboard");
  await expect(page).toHaveURL(/\/login/);
});

test("a teacher marks the register and the parent sees the result", async ({ browser }) => {
  const teacher = await as(browser, "Teacher");
  await teacher.goto("/attendance");
  await teacher.getByRole("group", { name: /Maya Fernandes/ }).getByText("Absent", { exact: true }).click();
  await teacher.getByRole("button", { name: "Mark the rest present" }).click();
  await teacher.getByRole("button", { name: "Save register" }).click();
  await expect(teacher.getByText("This register is saved.")).toBeVisible();
  const parent = await as(browser, "Parent or guardian");
  await parent.goto("/notifications");
  await expect(parent.getByRole("main").getByText(/absent/i).first()).toBeVisible();
});

test("an assignment goes from teacher to student and back with a grade", async ({ browser }) => {
  const teacher = await as(browser, "Teacher"), student = await as(browser, "Student");
  const title = "Completing the square, check";
  await teacher.goto("/assignments");
  await teacher.getByRole("button", { name: "New assignment" }).click();
  const dialog = teacher.getByRole("dialog");
  await dialog.getByRole("button", { name: "Publish" }).click();
  await expect(dialog.getByLabel("Title")).toHaveAttribute("aria-invalid", "true");
  await dialog.getByLabel("Class and subject").selectOption({ label: "Grade 10-A, Mathematics" });
  await dialog.getByLabel("Title").fill(title);
  await dialog.getByLabel("Topic").fill("Quadratic equations");
  await dialog.getByLabel("Instructions").fill("Solve both equations by completing the square.");
  await dialog.getByRole("button", { name: "Publish" }).click();
  await expect(dialog).toBeHidden();
  await student.goto("/assignments");
  await student.getByRole("link", { name: title }).first().click();
  await student.getByLabel("Your answer").fill("x = 3 and x = -1, because (x - 1) squared equals 4.");
  await student.getByRole("button", { name: "Hand in", exact: true }).click();
  await expect(student.getByText("Handed in", { exact: true })).toBeVisible();
  await teacher.goto(student.url());
  await teacher.getByRole("button", { name: "Grade", exact: true }).click();
  const grade = teacher.getByRole("dialog");
  await grade.getByLabel(/Points out of/).fill("400");
  await grade.getByRole("button", { name: "Save grade" }).click();
  await expect(grade).toBeVisible();
  await grade.getByLabel(/Points out of/).fill("18");
  await grade.getByLabel("Feedback").fill("Clear steps.");
  await grade.getByRole("button", { name: "Save grade" }).click();
  await expect(grade).toBeHidden();
  await student.reload();
  await expect(student.getByText("18 of 20 points")).toBeVisible();
  await expect(student.getByText("Clear steps.")).toBeVisible();
});

test("the assistant answers from the student's record and says no AI model was used", async ({ page }) => {
  await signIn(page, "Student");
  await page.goto("/assistant");
  await page.getByRole("button", { name: "Which topics should I improve first?" }).click();
  const log = page.getByRole("log");
  await expect(log.getByText("Rules engine, no AI model")).toBeVisible();
  await expect(log).toContainText("Mathematics");
  await expect(log).toContainText("Quadratic equations");
  await page.reload();
  await page.locator("a[href*='?chat=']").first().click();
  await expect(page.getByRole("log")).toContainText("Mathematics");
});

test("a guardian pays part of a fee in the sandbox and downloads the receipt", async ({ page }) => {
  await signIn(page, "Parent or guardian");
  await page.goto("/fees");
  await page.getByRole("button", { name: "Pay (demo)" }).first().click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("No real money moves");
  await dialog.getByLabel(/Amount/).fill("25");
  await dialog.getByRole("button", { name: "Record demo payment" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByText("$25", { exact: false }).first()).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent("download"), page.locator("a[href^='/api/receipts/']").first().click()]);
  expect(readFileSync(await file.path()).subarray(0, 5).toString()).toBe("%PDF-");
});

test("a parent's message reaches the teacher", async ({ browser }) => {
  const parent = await as(browser, "Parent or guardian"), teacher = await as(browser, "Teacher");
  const text = "Thursday at 16:30 works for us. Thank you.";
  await parent.goto("/messages");
  await parent.getByRole("link", { name: /Maya and mathematics/ }).first().click();
  await parent.getByLabel("Reply").fill(text);
  await parent.getByRole("button", { name: "Send" }).click();
  await expect(parent.getByLabel("Messages").getByText(text)).toBeVisible();
  await teacher.goto(parent.url());
  await expect(teacher.getByLabel("Messages").getByText(text)).toBeVisible();
});

test("a registration waits for the school before the account can sign in", async ({ page, browser }) => {
  const email = "new.guardian@northfield.example";
  await page.goto("/register");
  await page.getByLabel("Full name").fill("Imani Okoro");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(DEMO_PASSWORD);
  await page.getByLabel("I am a").selectOption("GUARDIAN");
  await page.getByLabel("School code").fill("northfield");
  await page.getByRole("button", { name: "Send request" }).click();
  await page.waitForURL("**/login?requested*");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(DEMO_PASSWORD);
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("main").getByRole("alert")).toBeVisible();
  const admin = await as(browser, "Institution administrator");
  await admin.goto("/people?q=Imani");
  await expect(admin.getByText("Imani Okoro").first()).toBeVisible();
});

test("the language switch changes navigation and the page language", async ({ page }) => {
  await signIn(page, "Student");
  for (const locale of ["hi", "bn", "es", "fr"]) {
    await page.locator("select[name=locale]").first().selectOption(locale);
    await expect(page.locator("html")).toHaveAttribute("lang", locale);
    await expect(page.getByRole("navigation").first()).not.toContainText("Learning roadmap");
  }
});

test("the keyboard alone reaches content, opens a dialog and closes it", async ({ page }) => {
  await signIn(page, "Teacher");
  await page.goto("/assignments");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: /skip/i })).toBeFocused();
  await page.getByRole("button", { name: "New assignment" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByRole("button", { name: "New assignment" })).toBeFocused();
});

const PAGES: [Role, string[]][] = [
  ["Teacher", ["/dashboard", "/success", "/attendance", "/assignments", "/analytics", "/settings"]],
  ["Student", ["/dashboard", "/roadmap", "/assistant", "/portfolio", "/scholarships", "/timetable"]],
  ["Institution administrator", ["/insights", "/students", "/people", "/fees?view=report", "/exams", "/messages"]],
];
for (const [role, paths] of PAGES) {
  test(`dark, high contrast and largest text hold up for: ${role}`, async ({ page, context, baseURL }) => {
    const problems: string[] = [];
    await signIn(page, role);
    for (const display of ["dark.standard", "contrast.standard", "light.largest"]) {
      await context.addCookies([{ name: "eduvance-display", value: display, url: baseURL as string }]);
      for (const path of paths) {
        await page.goto(path);
        for (const v of await a11y(page)) problems.push(`${display} ${path}: ${v}`);
        if (display === "light.largest") {
          await page.setViewportSize({ width: 375, height: 800 });
          const wide = await overflow(page);
          if (wide) problems.push(`${display} ${path}: overflows at 375px: ${wide}`);
          await page.setViewportSize({ width: 1280, height: 800 });
        }
      }
    }
    expect(problems).toEqual([]);
  });
}
