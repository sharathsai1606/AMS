// The installable phone app. Runs last, because it adds an expense.
import { expect, test } from "@playwright/test";
import { settled, signIn, watch } from "./helpers";

const shots = process.env.SCREENSHOTS;
const tabbar = (page) => page.getByRole("navigation", { name: "Quick" });
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };

test("the browser accepts it as an installable app", async ({ page, context }) => {
  await page.goto("/login");
  const cdp = await context.newCDPSession(page);
  const { url, errors } = await cdp.send("Page.getAppManifest");
  expect(url).toMatch(/manifest\.webmanifest$/);
  expect(errors).toEqual([]);
  const { installabilityErrors } = await cdp.send("Page.getInstallabilityErrors");
  // A test browser is a private window, where nothing can be installed.
  expect(installabilityErrors.map((e) => e.errorId).filter((id) => id !== "in-incognito")).toEqual([]);

  const manifest = await (await page.request.get("/manifest.webmanifest")).json();
  for (const icon of [...manifest.icons.map((i) => i.src), "/icons/apple-touch-icon.png"]) {
    const res = await page.request.get(icon);
    expect(res.headers()["content-type"], icon).toContain("image/png");
  }
});

test("offers to install when the browser allows it", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("button", { name: "Sign in" })).toBeVisible();
  await page.evaluate(() => {
    const event = new Event("beforeinstallprompt", { cancelable: true });
    event.prompt = async () => (window.prompted = true);
    window.dispatchEvent(event);
  });
  await page.getByRole("button", { name: "Install the app on this device" }).click();
  expect(await page.evaluate(() => window.prompted)).toBe(true);
});

test("keeps no money data on the phone, and says when it is offline", async ({ page, context }) => {
  await signIn(page, "admin");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.goto("/admin-dashboard/accounts");
  await settled(page);
  const saved = await page.evaluate(async () => {
    const urls = [];
    for (const name of await caches.keys()) urls.push(...(await (await caches.open(name)).keys()).map((r) => new URL(r.url).pathname));
    return urls;
  });
  expect(saved.length).toBeGreaterThan(3);
  expect(saved.filter((path) => path.startsWith("/api"))).toEqual([]);

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("alert")).toContainText("Cannot reach the server");
  await expect(page.getByRole("status")).toContainText("You are offline");
  await context.setOffline(false);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByRole("heading", { name: "Accounts", level: 1 })).toBeVisible();
});

test("the bottom bar is for phones only", async ({ page }) => {
  await signIn(page, "owner");
  await expect(tabbar(page)).toBeHidden();
});

test.describe("on a phone", () => {
  test.use(phone);

  for (const [who, tabs] of [
    ["admin", ["Home", "Accounts", "Fees", "Expenses"]],
    ["owner", ["Home", "Accounts", "Fees", "Repairs"]],
    ["tenant", ["Home", "Accounts", "Repairs", "Complaints"]],
  ]) {
    test(`${who}: the bottom bar reaches the main screens`, async ({ page }) => {
      const problems = watch(page);
      await signIn(page, who);
      await expect(tabbar(page).getByRole("link")).toHaveText(tabs);
      for (const name of [...tabs].reverse()) {
        await tabbar(page).getByRole("link", { name }).click();
        await settled(page);
        await expect(tabbar(page).locator("a.active")).toHaveText(name);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, name).toBeLessThanOrEqual(0);
        // The end of the page must scroll clear of the bar.
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        const hidden = await page.evaluate(() => {
          const bar = document.querySelector(".tabbar").getBoundingClientRect().top;
          return document.querySelector("main").lastElementChild.getBoundingClientRect().bottom - bar;
        });
        expect(hidden, `${name}: hidden behind the bar`).toBeLessThanOrEqual(0);
        if (shots && who === "admin") {
          await page.evaluate(() => window.scrollTo(0, 0));
          await page.screenshot({ path: `${shots}/phone-${name.toLowerCase()}.png` });
        }
      }
      await tabbar(page).getByRole("button", { name: "More" }).click();
      await expect(page.getByRole("navigation", { name: "Main" })).toBeVisible();
      expect(problems).toEqual([]);
    });
  }

  test("shares the month's summary to another app", async ({ page }) => {
    await page.addInitScript(() => {
      navigator.share = async (data) => (window.shared = data.text);
    });
    await signIn(page, "tenant");
    await tabbar(page).getByRole("link", { name: "Accounts" }).click();
    await page.getByRole("button", { name: "Share" }).click();
    expect(await page.evaluate(() => window.shared)).toMatch(/Apartment accounts[\s\S]+Closing balance/);
  });

  test("a large camera photo of a bill is shrunk and accepted", async ({ page }) => {
    const problems = watch(page);
    await signIn(page, "admin");
    await tabbar(page).getByRole("link", { name: "Expenses" }).click();
    await page.getByRole("button", { name: "Record expense" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Title").fill("Photographed bill");
    await dialog.getByLabel("Category").selectOption("Repairs");
    await dialog.getByLabel("Amount (₹)").fill("10");

    // A noisy picture the size of a phone photo, which does not compress.
    const size = await dialog.locator('input[type="file"]').evaluate(async (input) => {
      const canvas = Object.assign(document.createElement("canvas"), { width: 3000, height: 2250 });
      const context = canvas.getContext("2d");
      const image = context.createImageData(canvas.width, canvas.height);
      for (let i = 0; i < image.data.length; i += 1) image.data[i] = i % 4 === 3 ? 255 : Math.random() * 256;
      context.putImageData(image, 0, 0);
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      const files = new DataTransfer();
      files.items.add(new File([blob], "IMG_2041.png", { type: "image/png" }));
      input.files = files.files;
      input.dispatchEvent(new Event("change", { bubbles: true }));
      return blob.size;
    });
    expect(size).toBeGreaterThan(5 * 1024 * 1024);

    const saved = page.waitForResponse((r) => r.url().endsWith("/api/expenses") && r.request().method() === "POST");
    await dialog.getByRole("button", { name: "Save" }).click();
    expect((await saved).status()).toBe(201);
    await expect(page.getByText("Expense saved")).toBeVisible();

    const list = await (await page.request.get("/api/expenses")).json();
    const receipt = list.items.find((e) => e.title === "Photographed bill").receipt;
    expect(receipt.originalName).toBe("IMG_2041.jpg");
    expect(receipt.size).toBeLessThan(5 * 1024 * 1024);
    expect(problems).toEqual([]);
  });
});
