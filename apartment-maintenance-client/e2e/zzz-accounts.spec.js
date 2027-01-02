// The portal as this apartment runs it: members only, no staff, no rent.
// Runs last, because it switches those parts off for the whole test server.
import { expect, test } from "@playwright/test";
import { nav, settled, signIn, watch } from "./helpers";

test.describe.configure({ mode: "serial" });

const dialog = (page) => page.getByRole("dialog");
const stat = (page, label) => page.locator(".stat", { hasText: label }).locator(".stat-value");
const rupees = async (locator) => Number((await locator.innerText()).replace(/[^\d.-]/g, ""));
const card = (page, title) => page.locator("section.card", { has: page.getByRole("heading", { name: title }) });
const shots = process.env.SCREENSHOTS;

test.beforeAll(async ({ request }) => {
  await request.post("/api/__test/features/off");
});
test.afterAll(async ({ request }) => {
  await request.post("/api/__test/features/on");
});

test("only members can get in: no public sign-up", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByText("Ask the committee to add you")).toBeVisible();
  await expect(page.getByRole("link", { name: "Create an account" })).toHaveCount(0);
  await page.goto("/register");
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("committee: opening balance, other income and the balance", async ({ page }) => {
  const problems = watch(page);
  await signIn(page, "admin");
  await nav(page, "Accounts");
  await settled(page);
  const before = await rupees(stat(page, "Balance in hand"));

  await page.getByRole("button", { name: "Change opening balance" }).click();
  const held = await dialog(page).getByLabel("Cash and bank balance (₹)").inputValue();
  await dialog(page).getByLabel("Cash and bank balance (₹)").fill(String(Number(held) + 1000));
  await dialog(page).getByLabel("Reason for the change").fill("Found cash in the office box");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect.poll(() => rupees(stat(page, "Balance in hand"))).toBe(before + 1000);

  await page.getByRole("button", { name: "Other income" }).click();
  await dialog(page).getByLabel("What it is").fill("Bank interest");
  await dialog(page).getByLabel("Amount (₹)").fill("250.50");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect.poll(() => rupees(stat(page, "Balance in hand"))).toBe(before + 1250.5);
  await expect(card(page, /Money in and out/)).toContainText("Bank interest");
  expect(problems).toEqual([]);
});

test("committee: charge, part payment, adjust, undo, one-off collection", async ({ page }) => {
  const problems = watch(page);
  await signIn(page, "admin");
  await nav(page, "Maintenance Fees");
  await settled(page);

  await page.getByRole("button", { name: "Change monthly amount" }).click();
  await dialog(page).getByLabel("Amount per flat (₹)").fill("2600");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(card(page, "Monthly amount for every flat")).toContainText("₹2,600");

  const generate = card(page, "Generate monthly charges");
  await generate.getByLabel("Month").fill("2032-01");
  await generate.getByLabel("Due date").fill("2032-01-10");
  await expect(generate.getByLabel("Amount (₹)")).toHaveValue("2600");
  await generate.getByRole("button", { name: "Generate records" }).click();
  await expect(page.getByText(/record\(s\) created for January 2032/)).toBeVisible();

  await page.getByRole("textbox", { name: "Month", exact: true }).last().fill("2032-01");
  await settled(page);
  const row = page.getByRole("row", { name: /January 2032/ }).first();
  await row.getByRole("button", { name: "Mark paid" }).click();
  await dialog(page).getByLabel("Amount received (₹)").fill("1000");
  await dialog(page).getByLabel("Reference number").fill("UPI-E2E-1");
  await dialog(page).getByRole("button", { name: "Mark as paid" }).click();
  await expect(row).toContainText("Part paid");

  await row.getByRole("button", { name: /Adjust charge/ }).click();
  await dialog(page).getByLabel("New amount (₹)").fill("2000");
  await dialog(page).getByLabel("Reason").fill("Away all month");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(row).toContainText("Away all month");

  await row.getByRole("button", { name: "History" }).click();
  await dialog(page).getByRole("button", { name: "Undo" }).click();
  await dialog(page).getByLabel("Reason").fill("Entered on the wrong flat");
  await dialog(page).getByRole("button", { name: "Reverse payment" }).click();
  await expect(row).toContainText("Unpaid");

  await page.getByRole("button", { name: "One-off collection" }).click();
  await dialog(page).getByLabel("What it is for").fill("Terrace waterproofing");
  await dialog(page).getByLabel("Amount per flat (₹)").fill("1500");
  await dialog(page).getByLabel("Month").fill("2032-01");
  await dialog(page).getByLabel("Due date").fill("2032-01-20");
  await dialog(page).getByRole("button", { name: "Bill every flat" }).click();
  await expect(page.getByText(/created for Terrace waterproofing/)).toBeVisible();
  await expect(page.getByRole("row", { name: /Terrace waterproofing/ }).first()).toBeVisible();

  await nav(page, "Accounts");
  await page.getByLabel("Statement month").fill("2032-01");
  await expect(card(page, "Flat by flat")).toContainText("Terrace waterproofing");
  await expect(card(page, "Flat by flat")).toContainText("Away all month");
  expect(problems).toEqual([]);
});

test("owners and tenants: see the same books, change nothing", async ({ page, context }) => {
  const problems = watch(page);
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  await signIn(page, "admin");
  await nav(page, "Accounts");
  await settled(page);
  const balance = await rupees(stat(page, "Balance in hand"));

  for (const who of ["owner", "tenant"]) {
    await signIn(page, who);
    await nav(page, "Accounts");
    await settled(page);
    expect(await rupees(stat(page, "Balance in hand"))).toBe(balance);
    await expect(page.getByRole("button", { name: /opening balance|Other income|Remove/ })).toHaveCount(0);
  }

  await page.getByRole("button", { name: "Copy summary" }).click();
  await expect(page.getByText("Summary copied")).toBeVisible();
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toMatch(/Apartment accounts, .+\r?\nOpening balance: ₹/);
  expect(text).toMatch(/Closing balance: -?₹/);

  const file = page.waitForEvent("download");
  await page.getByRole("button", { name: "PDF" }).click();
  expect((await file).suggestedFilename()).toMatch(/^statement-\d{4}-\d{2}\.pdf$/);
  expect(problems).toEqual([]);
});

for (const who of ["admin", "owner", "tenant"]) {
  test(`${who}: every page renders cleanly without staff or rent`, async ({ page }) => {
    const problems = watch(page);
    await signIn(page, who);
    const links = (await page.getByRole("navigation", { name: "Main" }).getByRole("link").allInnerTexts()).map((t) => t.trim());
    expect(links).toContain("Accounts");
    if (who === "tenant") expect(links.join()).not.toMatch(/Rent|Payment/);
    if (who === "owner") expect(links).toContain("Receipts");

    for (const width of [1366, 390]) {
      await page.setViewportSize({ width, height: 860 });
      for (const name of links) {
        if (width === 390) await page.getByRole("button", { name: "Open menu" }).click();
        await nav(page, name);
        await settled(page);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, `${name} at ${width}px`).toBeLessThanOrEqual(0);
        const main = await page.locator("main").innerText();
        expect(main, name).not.toMatch(/\bN\/A\b|undefined|NaN|\[object Object\]|Invalid Date/);
        if (shots && who === "admin" && ["Accounts", "Maintenance Fees", "Dashboard"].includes(name)) {
          await page.setViewportSize({ width, height: 1700 });
          await page.waitForTimeout(800);
          await page.screenshot({ path: `${shots}/${name.toLowerCase().replaceAll(" ", "-")}-${width}.png` });
          await page.setViewportSize({ width, height: 860 });
        }
      }
    }
    expect(problems).toEqual([]);
  });
}
