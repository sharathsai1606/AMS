// Every navigation entry for every role, on desktop and phone widths.
import { expect, test } from "@playwright/test";
import { nav, settled, signIn, watch } from "./helpers";

const ROLES = { admin: "admin", owner: "owner", tenant: "tenant", staff: "staff" };
const shots = process.env.SCREENSHOTS;

const checkPage = async (page, label) => {
  await settled(page);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `horizontal overflow on ${label}`).toBeLessThanOrEqual(0);
  const text = await page.locator("main").innerText();
  expect(text, `unexplained value on ${label}`).not.toMatch(/\bN\/A\b|undefined|NaN|\[object Object\]|Invalid Date/);
};

for (const [role, account] of Object.entries(ROLES)) {
  test(`${role}: every page renders cleanly`, async ({ page }) => {
    const problems = watch(page);
    await signIn(page, account);
    const links = await page.getByRole("navigation", { name: "Main" }).getByRole("link").allInnerTexts();
    expect(links.length).toBeGreaterThan(3);

    for (const raw of links) {
      const name = raw.trim();
      await nav(page, name);
      await checkPage(page, `${role} ${name}`);
      if (shots) {
        // Dashboards are taller than the window; grow it so every chart is captured once drawn.
        const size = page.viewportSize();
        if (name === "Dashboard") {
          await page.setViewportSize({ width: size.width, height: 1750 });
          await page.waitForTimeout(1500);
        }
        await page.screenshot({ path: `${shots}/${role}-${name.toLowerCase().replaceAll(" ", "-")}.png` });
        await page.setViewportSize(size);
      }
    }

    await page.setViewportSize({ width: 390, height: 780 });
    for (const raw of links) {
      await page.getByRole("button", { name: "Open menu" }).click();
      await nav(page, raw.trim());
      await checkPage(page, `${role} ${raw} (phone)`);
      if (shots && raw.trim() === "Dashboard") await page.screenshot({ path: `${shots}/${role}-phone.png` });
    }
    expect(problems).toEqual([]);
  });
}

test("sign-in and registration pages", async ({ page }) => {
  const problems = watch(page);
  for (const path of ["/login", "/register", "/forgot-password", "/reset-password?token=x", "/verify-email"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    for (const width of [1366, 390]) {
      await page.setViewportSize({ width, height: 860 });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, `${path} at ${width}px`).toBeLessThanOrEqual(0);
    }
    await page.setViewportSize({ width: 1366, height: 860 });
  }
  if (shots) {
    await page.goto("/login");
    await page.screenshot({ path: `${shots}/login.png` });
  }
  expect(problems).toEqual([]);
});
