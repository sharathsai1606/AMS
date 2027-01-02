import { expect, test } from "@playwright/test";
import { PNG, nav, settled, signIn, watch } from "./helpers";

test.describe.configure({ mode: "serial" });

const dialog = (page) => page.getByRole("dialog");

test("register, verify by email link, then sign in", async ({ page, request }) => {
  await page.goto("/register");
  await page.getByLabel("Full name").fill("Nila Das");
  await page.getByLabel("Email address").fill("nila@example.com");
  await page.getByLabel("Phone number").fill("9876543210");
  await page.getByLabel("Flat number").fill("B-102");
  await page.getByLabel("Password", { exact: true }).fill("Passw0rd-new");
  await page.getByLabel("Confirm password", { exact: true }).fill("Passw0rd-new");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your inbox" })).toBeVisible();

  const outbox = await (await request.get("/api/__test/outbox")).json();
  const link = new URL(outbox.findLast((m) => m.to === "nila@example.com").link);
  await page.goto(link.pathname + link.search);
  await expect(page.getByText("Email verified. You can now sign in.")).toBeVisible();

  await page.goto("/login");
  await page.getByLabel("Email address").fill("nila@example.com");
  await page.getByLabel("Password", { exact: true }).fill("Passw0rd-new");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Welcome, Nila Das" })).toBeVisible();

  // The session survives a reload, and no token is readable by scripts.
  await page.reload();
  await expect(page.getByRole("heading", { name: "Welcome, Nila Das" })).toBeVisible();
  expect(await page.evaluate(() => [localStorage.length, document.cookie])).toEqual([0, ""]);
  await page.getByRole("navigation", { name: "Main" }).getByRole("button", { name: "Logout" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("maintenance request: submit, assign, work, confirm", async ({ page }) => {
  const problems = watch(page);
  await signIn(page, "tenant");
  await nav(page, "Maintenance Requests");
  await page.getByRole("button", { name: "New request" }).click();
  await dialog(page).getByLabel("Category").selectOption("Water supply");
  await dialog(page).getByLabel("Title").fill("No water in the bathroom");
  await dialog(page).getByLabel("Description").fill("Since this morning.");
  await dialog(page).getByLabel("Photos (up to 5)").setInputFiles({ name: "tap.png", mimeType: "image/png", buffer: PNG });
  await dialog(page).getByRole("button", { name: "Submit request" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "No water in the bathroom" })).toBeVisible();
  await expect(page.locator("img.thumb")).toBeVisible();
  const url = new URL(page.url()).pathname;
  const id = url.split("/").pop();

  await signIn(page, "admin");
  await page.goto(`/admin-dashboard/requests/${id}`);
  await page.getByLabel("Assign to").selectOption({ label: "Suresh Babu (Plumbing and water)" });
  await page.getByRole("button", { name: "Assign", exact: true }).click();
  await expect(page.getByText("Assigned to Suresh Babu")).toBeVisible();

  await signIn(page, "staff");
  await page.goto(`/staff-dashboard/work/${id}`);
  await page.getByRole("button", { name: "Accept assignment" }).click();
  await page.getByRole("button", { name: "Start work" }).click();
  await page.getByRole("button", { name: "Mark resolved" }).click();
  await dialog(page).getByLabel("Resolution notes").fill("Cleared an airlock in the pipe.");
  await dialog(page).getByRole("button", { name: "Mark resolved" }).click();
  await expect(page.getByRole("heading", { name: "Resolution notes" })).toBeVisible();

  await signIn(page, "tenant");
  await page.getByRole("button", { name: /Notifications/ }).click();
  await page.getByRole("button", { name: /Work completed/ }).click();
  await expect(page).toHaveURL(new RegExp(id));
  await page.getByRole("button", { name: "Confirm fixed and close" }).click();
  await expect(page.locator(".page-header")).toContainText("Closed");
  expect(problems).toEqual([]);
});

test("complaint: raise, edit, forward, assign, confirm", async ({ page }) => {
  const problems = watch(page);
  await signIn(page, "tenant");
  await page.goto("/tenant/raise-complaint");
  await page.getByLabel("Title").fill("Gate left open");
  await page.getByLabel("Description").fill("The rear gate stays open overnight.");
  await page.getByRole("button", { name: "Submit complaint" }).click();
  await expect(page.getByRole("link", { name: "Gate left open" })).toBeVisible();

  await nav(page, "Complaints");
  await page.getByRole("row", { name: /Gate left open/ }).getByRole("button", { name: "Edit" }).click();
  await dialog(page).getByLabel("Title").fill("Rear gate left open");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("link", { name: "Rear gate left open" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Loud music late at night" })).toBeVisible();

  await signIn(page, "owner");
  await nav(page, "Complaints");
  await page.getByRole("link", { name: "Rear gate left open" }).click();
  await page.getByLabel("Note for the administrator (optional)").fill("Please check the gate closer.");
  await page.getByRole("button", { name: "Forward to admin" }).click();
  await expect(page.locator(".page-header")).toContainText("Escalated to Admin");

  await signIn(page, "admin");
  await nav(page, "Complaints");
  await page.getByRole("link", { name: "Rear gate left open" }).click();
  await page.getByLabel("Assign to").selectOption({ label: "Imran Ali (staff)" });
  await page.getByRole("button", { name: "Assign", exact: true }).click();
  await expect(page.locator(".page-header")).toContainText("Assigned");

  await signIn(page, "tenant");
  await nav(page, "Complaints");
  await page.getByRole("row", { name: /Rear gate left open/ }).getByRole("button", { name: "Yes" }).click();
  await expect(page.getByRole("row", { name: /Rear gate left open/ })).toContainText("Resolved");
  await expect(page.getByRole("row", { name: /Rear gate left open/ }).getByRole("button", { name: "Edit" })).toHaveCount(0);
  expect(problems).toEqual([]);
});

test("dispute: the Against name appears for both sides", async ({ page }) => {
  const problems = watch(page);
  await signIn(page, "owner");
  await nav(page, "Raise Disputes");
  await page.getByLabel("Dispute against").selectOption({ label: "Fatima Sheikh (A-201)" });
  await page.getByLabel("Description").fill("Repeatedly parking in my slot.");
  await page.getByRole("button", { name: "Submit dispute" }).click();
  const mine = page.locator("section.card", { hasText: "Repeatedly parking in my slot." });
  await expect(mine).toContainText("Fatima Sheikh (A-201)");

  await signIn(page, "admin");
  await nav(page, "Disputes");
  const card = page.locator("section.card", { hasText: "Repeatedly parking in my slot." });
  await expect(card).toContainText("Fatima Sheikh (A-201)");
  await card.getByLabel("Dispute status").selectOption("In Review");
  await expect(page.getByText("Status updated")).toBeVisible();
  expect(problems).toEqual([]);
});

test("admin records money: fees, mark paid, expense, receipt", async ({ page }) => {
  const problems = watch(page);
  await signIn(page, "admin");
  await nav(page, "Maintenance Fees");
  await page.getByLabel("Month *").fill("2031-05");
  await page.getByLabel("Amount (₹)").fill("2750");
  await page.getByLabel("Due date").fill("2031-05-10");
  await page.getByRole("button", { name: "Generate records" }).click();
  await expect(page.getByText(/6 maintenance record\(s\) created/)).toBeVisible();

  await page.getByLabel("Month", { exact: true }).last().fill("2031-05");
  await settled(page);
  await page.getByRole("button", { name: "Mark paid" }).first().click();
  await dialog(page).getByLabel("Reference number").fill("E2E-REF-1");
  await dialog(page).getByRole("button", { name: "Mark as paid" }).click();
  await expect(page.getByText("E2E-REF-1")).toBeVisible();

  await nav(page, "Payments");
  await page.getByPlaceholder("Receipt, reference or flat").fill("E2E-REF-1");
  await expect(page.locator("tbody tr")).toHaveCount(1);
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: /Download receipt/ }).click();
  expect((await download).suggestedFilename()).toMatch(/^receipt-RCT-\d+\.pdf$/);

  await nav(page, "Expenses");
  await page.getByRole("button", { name: "Record expense" }).click();
  await dialog(page).getByLabel("Title").fill("Terrace waterproofing");
  await dialog(page).getByLabel("Category").selectOption("Repairs");
  await dialog(page).getByLabel("Amount (₹)").fill("18000");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("cell", { name: /Terrace waterproofing/ })).toBeVisible();

  await signIn(page, "owner");
  await nav(page, "Maintenance Fees");
  await expect(page.getByRole("cell", { name: /May 2031/ }).first()).toBeVisible();
  expect(problems).toEqual([]);
});

test("admin adds a flat and assigns the new tenant", async ({ page }) => {
  const problems = watch(page);
  await signIn(page, "admin");
  await nav(page, "Properties and Flats");
  await page.getByRole("button", { name: "Add flat" }).click();
  await dialog(page).getByLabel("Block or building").fill("C");
  await dialog(page).getByLabel("Flat number").fill("301");
  await dialog(page).getByRole("combobox", { name: "Owner", exact: true }).selectOption({ label: "Ravi Kumar (owner@example.com)" });
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("cell", { name: /^C-301/ })).toBeVisible();

  await nav(page, "Tenants");
  await page.getByRole("button", { name: "Add tenant" }).click();
  await dialog(page).getByRole("combobox", { name: "Flat", exact: true }).selectOption({ label: "C-301" });
  await dialog(page).getByRole("combobox", { name: "Tenant", exact: true }).selectOption({ label: "Nila Das (nila@example.com)" });
  await dialog(page).getByLabel("Monthly rent (₹)").fill("21000");
  await dialog(page).getByRole("button", { name: "Assign tenant" }).click();
  await expect(page.getByRole("row", { name: /Nila Das/ })).toContainText("C-301");
  expect(problems).toEqual([]);
});
