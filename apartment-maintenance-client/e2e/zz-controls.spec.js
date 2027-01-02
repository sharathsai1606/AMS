// Every button, form and filter the other specs do not reach.
// Runs last ("zz") because it changes the shared demo data.
import fs from "fs";
import { expect, test } from "@playwright/test";
import { PNG, nav, settled, signIn, watch } from "./helpers";

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
const pdf = (name) => ({ name, mimeType: "application/pdf", buffer: PDF });
const png = (name) => ({ name, mimeType: "image/png", buffer: PNG });

const dialog = (page) => page.getByRole("dialog");
const rows = (page) => page.locator("tbody tr");
const row = (page, text) => page.getByRole("row", { name: text });
const box = (scope, name) => scope.getByRole("combobox", { name, exact: true });
const number = (text) => Number(text.replace(/[^\d.-]/g, ""));
const stat = (page, label) =>
  page.locator(".stat").filter({ has: page.getByText(label, { exact: true }) }).locator(".stat-value");

const api = async (page, url) => {
  const res = await page.request.get(`/api${url}`);
  expect(res.ok(), `GET ${url}`).toBeTruthy();
  return res.json();
};

const emailedLink = async (page, to) => {
  const outbox = await (await page.request.get("/api/__test/outbox")).json();
  const link = new URL(outbox.findLast((m) => m.to === to).link);
  return link.pathname + link.search;
};

const login = async (page, email, password) => {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
};

const downloaded = async (page, click) => {
  const event = page.waitForEvent("download");
  await click();
  const file = await event;
  return { name: file.suggestedFilename(), body: fs.readFileSync(await file.path()) };
};

/** The browser logs a console line for every refused request; these tests refuse some on purpose. */
const unexpected = (problems, ...allowed) =>
  problems.filter((p) => !/^Failed to load resource/.test(p) && !allowed.some((a) => p.includes(a)));

// ---------- Dashboards: every figure must match the records behind it ----------

const checkStats = async (page, expected) => {
  await settled(page);
  for (const [label, value] of Object.entries(expected)) {
    await expect.soft(stat(page, label), label).toBeVisible();
    expect.soft(number(await stat(page, label).innerText()), label).toBe(value);
  }
};

const checkCardLinks = async (page) => {
  const links = await page.locator("a.stat").evaluateAll((els) => els.map((e) => e.getAttribute("href")));
  for (const href of links) {
    await page.goto(href);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByText("Page not found")).toHaveCount(0);
  }
};

const sum = (list, pick) => list.reduce((total, item) => total + pick(item), 0);
const OPEN = ["Open", "In Review"];

test("admin dashboard figures match the records, and its cards lead somewhere", async ({ page }) => {
  const problems = watch(page);
  await signIn(page, "admin");
  const total = async (url) => (await api(page, url)).total;
  const fees = await api(page, "/maintenance-records/summary");
  const disputes = await api(page, "/disputes?limit=100");
  await checkStats(page, {
    "Total flats": await total("/properties?active=yes"),
    Owners: await total("/users?role=owner&status=active"),
    Tenants: await total("/users?role=tenant&status=active"),
    "Occupied flats": await total("/properties?active=yes&occupancy=occupied"),
    "Vacant flats": await total("/properties?active=yes&occupancy=vacant"),
    "Maintenance collected": fees.paid,
    "Outstanding maintenance": fees.outstanding,
    "Open complaints": await total("/complaints?open=yes"),
    "Pending disputes": disputes.disputes.filter((d) => OPEN.includes(d.status)).length,
    "Active maintenance requests": await total("/maintenance-requests?open=yes"),
    "Overdue requests": await total("/maintenance-requests?overdue=yes"),
  });
  // Each chart can be read as a table.
  const asTable = page.getByRole("button", { name: "Show as table" });
  while (await asTable.count()) await asTable.first().click();
  await expect(page.locator("table.compact")).toHaveCount(6);
  await checkCardLinks(page);
  expect(problems).toEqual([]);
});

test("owner dashboard figures match the records", async ({ page }) => {
  const problems = watch(page);
  await signIn(page, "owner");
  const total = async (url) => (await api(page, url)).total;
  const rent = await api(page, "/payments/owner-summary");
  const mine = await api(page, "/disputes/my");
  const involved = [...mine.disputes, ...mine.againstMe];
  await checkStats(page, {
    "Owned flats": await total("/properties?active=yes"),
    Occupied: await total("/properties?active=yes&occupancy=occupied"),
    Vacant: await total("/properties?active=yes&occupancy=vacant"),
    "Active tenants": (await api(page, "/tenancies?status=active")).items.length,
    "Rent received this month": rent.months.at(-1).received,
    "Pending rent": sum(rent.tenants, (t) => t.pending),
    "Maintenance dues": (await api(page, "/maintenance-records/summary")).outstanding,
    "Active complaints": await total("/complaints?open=yes"),
    "Active disputes": involved.filter((d) => OPEN.includes(d.status)).length,
  });
  await checkCardLinks(page);
  expect(problems).toEqual([]);
});

test("tenant dashboard figures match the records", async ({ page }) => {
  const problems = watch(page);
  await signIn(page, "tenant3");
  const { months, tenancy } = await api(page, "/payments/rent-schedule");
  const unpaid = months.filter((m) => m.status !== "paid");
  await checkStats(page, {
    "Monthly rent": tenancy.rent,
    "Pending payments": sum(unpaid, (m) => m.amount),
    "Active complaints": (await api(page, "/complaints?open=yes")).total,
    "Active maintenance requests": (await api(page, "/maintenance-requests?open=yes")).total,
  });
  await expect(stat(page, "Current flat")).toHaveText(tenancy.flat);
  await checkCardLinks(page);
  expect(problems).toEqual([]);
});

test("staff dashboard figures match the records", async ({ page }) => {
  const problems = watch(page);
  await signIn(page, "staff");
  const open = (await api(page, "/maintenance-requests?open=yes&limit=100")).items;
  await checkStats(page, {
    "Open assignments": open.length,
    "Awaiting acceptance": open.filter((r) => r.status === "Assigned" && !r.acceptedAt).length,
    "In progress": open.filter((r) => r.status === "In Progress").length,
    Overdue: open.filter((r) => r.overdue).length,
    "Open complaints": (await api(page, "/complaints?open=yes")).total,
  });
  await checkCardLinks(page);
  expect(problems).toEqual([]);
});

// ---------- Administrator tools ----------

test("users: invite, set password, edit, deactivate, reactivate, filter", async ({ page }) => {
  const problems = watch(page);
  await signIn(page, "admin");
  await nav(page, "User Management");
  await page.getByRole("button", { name: "Add user" }).click();
  await dialog(page).getByLabel("Full name").fill("Lakshmi Staff");
  await dialog(page).getByLabel("Email").fill("lakshmi@example.com");
  await dialog(page).getByLabel("Phone").fill("9876500000");
  await box(dialog(page), "Role").selectOption("staff");
  await dialog(page).getByLabel("Staff specialisation").fill("Housekeeping");
  await dialog(page).getByRole("button", { name: "Add and send invite" }).click();
  await expect(dialog(page)).toHaveCount(0);

  await page.context().clearCookies();
  await page.goto(await emailedLink(page, "lakshmi@example.com"));
  await page.getByLabel("New password", { exact: true }).fill("Passw0rd-staff");
  await page.getByLabel("Confirm password", { exact: true }).fill("Passw0rd-staff");
  await page.getByRole("button", { name: "Reset password" }).click();
  await expect(page.getByRole("status")).toBeVisible();
  await login(page, "lakshmi@example.com", "Passw0rd-staff");
  await expect(page.getByRole("heading", { name: "Welcome, Lakshmi Staff" })).toBeVisible();

  await signIn(page, "admin");
  await nav(page, "User Management");
  const search = page.getByPlaceholder("Search name, email or phone");
  await search.fill("Lakshmi");
  await expect(rows(page)).toHaveCount(1);
  await page.getByRole("button", { name: "Edit Lakshmi Staff" }).click();
  await dialog(page).getByLabel("Full name").fill("Lakshmi Devi");
  await dialog(page).getByRole("button", { name: "Save changes" }).click();
  await expect(row(page, /Lakshmi Devi/)).toBeVisible();

  await row(page, /Lakshmi Devi/).getByRole("button", { name: "Deactivate" }).click();
  await dialog(page).getByRole("button", { name: "Deactivate" }).click();
  await expect(row(page, /Lakshmi Devi/)).toContainText("Inactive");
  await login(page, "lakshmi@example.com", "Passw0rd-staff");
  await expect(page.getByRole("alert")).toContainText("deactivated");

  await signIn(page, "admin");
  await nav(page, "User Management");
  await search.fill("Lakshmi");
  await row(page, /Lakshmi Devi/).getByRole("button", { name: "Activate" }).click();
  await expect(row(page, /Lakshmi Devi/).getByRole("button", { name: "Deactivate" })).toBeVisible();

  await search.fill("");
  await box(page, "Role").selectOption("owner");
  await settled(page);
  await expect(rows(page)).toHaveCount(3);
  await page.getByLabel("Filter by flat number").fill("A-201");
  await expect(rows(page)).toHaveCount(1);
  await page.getByLabel("Filter by flat number").fill("");
  await box(page, "Account status").selectOption("inactive");
  await expect(page.getByText("No users found")).toBeVisible();

  await search.fill("asha");
  await box(page, "Account status").selectOption("");
  await box(page, "Role").selectOption("");
  await expect(rows(page)).toHaveCount(1);
  // You cannot deactivate your own account.
  await expect(page.getByRole("button", { name: "Deactivate" })).toHaveCount(0);

  await nav(page, "Owners");
  await page.getByRole("button", { name: "Add user" }).click();
  await expect(box(dialog(page), "Role")).toHaveValue("owner");
  await dialog(page).getByLabel("Full name").fill("Olive Owner");
  await dialog(page).getByLabel("Email").fill("olive@example.com");
  await dialog(page).getByLabel("Phone").fill("9876500001");
  await dialog(page).getByRole("button", { name: "Add and send invite" }).click();
  await expect(row(page, /Olive Owner/)).toContainText("Owner");

  await page.getByRole("button", { name: "Add user" }).click();
  await dialog(page).getByLabel("Full name").fill("Copy Cat");
  await dialog(page).getByLabel("Email").fill("owner@example.com");
  await dialog(page).getByLabel("Phone").fill("9876500002");
  await dialog(page).getByRole("button", { name: "Add and send invite" }).click();
  await expect(dialog(page).getByRole("alert")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog(page)).toHaveCount(0);
  expect(unexpected(problems, "/api/auth/login", "409 ")).toEqual([]);
});

test("flats and tenancies: edit, reject duplicates, change terms, end a tenancy", async ({ page }) => {
  const problems = watch(page);
  await signIn(page, "admin");
  await nav(page, "Properties and Flats");
  await page.getByRole("button", { name: "Add flat" }).click();
  await dialog(page).getByLabel("Block or building").fill("a");
  await dialog(page).getByLabel("Flat number").fill("101");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(dialog(page).getByRole("alert")).toContainText(/already/i);
  await dialog(page).getByRole("button", { name: "Cancel" }).click();

  await page.getByRole("button", { name: "Edit flat B-201" }).click();
  await dialog(page).getByLabel("Monthly maintenance (₹)").fill("3100");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(row(page, /^B-201/)).toContainText("₹3,100");
  await page.getByPlaceholder("Search flat or block").fill("201");
  await expect(row(page, /^A-101/)).toHaveCount(0);
  await expect(row(page, /^B-201/)).toBeVisible();
  await page.getByPlaceholder("Search flat or block").fill("");
  await box(page, "Occupancy").selectOption("vacant");
  await expect(row(page, /^A-101/)).toHaveCount(0);
  await expect(row(page, /^B-201/)).toBeVisible();

  await nav(page, "Tenants");
  await row(page, /Kiran Rao/).getByRole("button", { name: "Terms" }).click();
  await dialog(page).getByLabel("Monthly rent (₹)").fill("20500");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(row(page, /Kiran Rao/)).toContainText("₹20,500");
  await row(page, /Kiran Rao/).getByRole("button", { name: "End" }).click();
  await dialog(page).getByRole("button", { name: "End tenancy" }).click();
  await expect(row(page, /Kiran Rao/)).toHaveCount(0);
  await box(page, "Tenancy status").selectOption("ended");
  await expect(row(page, /Kiran Rao/)).toContainText("Ended");
  expect(unexpected(problems, "409 ", "400 ")).toEqual([]);

  await signIn(page, "owner");
  await nav(page, "My Units");
  await page.getByRole("button", { name: "Edit flat A-102" }).click();
  await dialog(page).getByLabel("Monthly rent (₹)").fill("19500");
  await dialog(page).getByLabel("Property details").fill("Repainted in January.");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Flat updated")).toBeVisible();
});

test("fees: filters, export, and generating the same month twice", async ({ page }) => {
  const problems = watch(page);
  await signIn(page, "admin");
  await nav(page, "Maintenance Fees");
  await settled(page);
  await box(page, "Payment status").selectOption("unpaid");
  await settled(page);
  await expect(rows(page).first()).toBeVisible();
  await expect(rows(page).getByText("Paid", { exact: true })).toHaveCount(0);
  await box(page, "Owner").selectOption({ label: "Meera Iyer" });
  await settled(page);
  for (const text of await rows(page).allInnerTexts()) expect(text).toContain("Meera Iyer");
  await page.getByPlaceholder("Flat number").fill("ZZZ");
  await expect(page.getByText("No maintenance records")).toBeVisible();

  await page.getByPlaceholder("Flat number").fill("");
  const csv = await downloaded(page, () => page.getByRole("button", { name: "Export CSV" }).click());
  expect(csv.name).toMatch(/\.csv$/);
  expect(csv.body.toString().split("\n")[0]).toMatch(/Month/i);

  // The first run may bill flats added since; the second must add nothing.
  const generate = async () => {
    await page.getByLabel("Due date").fill("2027-01-20");
    await page.getByLabel("Amount (₹)").fill("2500");
    const done = page.waitForResponse((r) => r.url().includes("/maintenance-schedules/generate"));
    await page.getByRole("button", { name: "Generate records" }).click();
    return (await done).json();
  };
  await generate();
  const before = (await api(page, "/maintenance-records")).length;
  expect((await generate()).created).toBe(0);
  await expect(page.getByText(/already exist/).first()).toBeVisible();
  expect((await api(page, "/maintenance-records")).length).toBe(before);
  expect(unexpected(problems, "409 ")).toEqual([]);
});

test("expenses: receipt, edit, filter, export, void", async ({ page }) => {
  const problems = watch(page);
  await signIn(page, "admin");
  await nav(page, "Expenses");
  await page.getByRole("button", { name: "Record expense" }).click();
  await dialog(page).getByLabel("Title").fill("Pump overhaul");
  await dialog(page).getByLabel("Category").selectOption("Water");
  await dialog(page).getByLabel("Amount (₹)").fill("4200");
  await dialog(page).getByLabel("Vendor").fill("AquaFix");
  await dialog(page).getByLabel("Invoice or receipt").setInputFiles(pdf("pump.pdf"));
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(row(page, /Pump overhaul/)).toContainText("₹4,200");
  const receipt = await downloaded(page, () => page.getByRole("button", { name: "Download receipt for Pump overhaul" }).click());
  expect(receipt.body.equals(PDF)).toBeTruthy();

  await row(page, /Pump overhaul/).getByRole("button", { name: "Edit" }).click();
  await dialog(page).getByLabel("Amount (₹)").fill("4600");
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(row(page, /Pump overhaul/)).toContainText("₹4,600");
  await expect(page.getByRole("button", { name: "Download receipt for Pump overhaul" })).toBeVisible();

  await page.getByPlaceholder("Title, vendor or reference").fill("AquaFix");
  await expect(rows(page)).toHaveCount(1);
  await page.getByPlaceholder("Title, vendor or reference").fill("");
  await box(page, "Category").selectOption("Security");
  await settled(page);
  await expect(row(page, /Pump overhaul/)).toHaveCount(0);
  await box(page, "Category").selectOption("");
  await page.getByLabel("From date").fill("2040-01-01");
  await expect(page.getByText("No expenses recorded")).toBeVisible();
  await page.getByLabel("From date").fill("");
  const csv = await downloaded(page, () => page.getByRole("button", { name: "Export CSV" }).click());
  expect(csv.body.toString()).toContain("Pump overhaul");

  await row(page, /Pump overhaul/).getByRole("button", { name: "Void" }).click();
  await dialog(page).getByLabel("Reason").fill("Entered twice");
  await dialog(page).getByRole("button", { name: "Void expense" }).click();
  await expect(row(page, /Pump overhaul/)).toHaveCount(0);
  expect(problems).toEqual([]);
});

test("payments, settings and disputes", async ({ page }) => {
  const problems = watch(page);
  await signIn(page, "admin");
  await nav(page, "Payments");
  await box(page, "Type").selectOption("maintenance");
  await settled(page);
  await expect(rows(page).first()).toContainText("Maintenance");
  await expect(rows(page).getByText("Rent", { exact: true })).toHaveCount(0);
  await box(page, "Status").selectOption("failed");
  await expect(page.getByText("No payments found")).toBeVisible();
  await box(page, "Status").selectOption("");
  const csv = await downloaded(page, () => page.getByRole("button", { name: "Export CSV" }).click());
  expect(csv.body.toString()).toMatch(/maintenance/i);

  await nav(page, "Settings");
  await page.getByLabel("Apartment name").fill("SV Prime Residency");
  await page.getByLabel("Urgent priority (hours)").fill("12");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Settings saved")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Apartment name")).toHaveValue("SV Prime Residency");
  await expect(page.getByLabel("Urgent priority (hours)")).toHaveValue("12");
  await expect(page.getByRole("cell", { name: "Application settings changed" }).first()).toBeVisible();

  await nav(page, "Disputes");
  const card = page.locator("section.card", { hasText: "Balcony wall was altered" });
  await card.getByText("Add a comment").click();
  await card.getByLabel("Comment").fill("Please send photos of the wall.");
  await card.getByRole("button", { name: "Add comment" }).click();
  await expect(card).toContainText("Please send photos of the wall.");
  await card.getByLabel("Dispute status").selectOption("Resolved");
  await expect(card.getByLabel("Dispute status")).toHaveValue("Resolved");
  await box(page, "Status").selectOption("Resolved");
  await expect(page.locator("section.card")).toHaveCount(1);
  await box(page, "Status").selectOption("");
  await page.getByPlaceholder("Search description or flat").fill("water tank");
  await expect(page.locator("section.card")).toHaveCount(1);

  await signIn(page, "owner");
  await nav(page, "Raise Disputes");
  const mine = page.locator("section.card", { hasText: "Balcony wall was altered" });
  await expect(mine).toContainText("Please send photos of the wall.");
  await expect(mine).toContainText("Resolved");
  await page.getByRole("tab", { name: "Raised against you" }).click();
  await expect(mine).toHaveCount(0);
  expect(problems).toEqual([]);
});

// ---------- Documents, notifications, account ----------

test("documents: upload, share, download, refuse bad files, remove", async ({ page }) => {
  const problems = watch(page);
  await signIn(page, "owner");
  await nav(page, "Documents");
  await page.getByRole("button", { name: "Upload" }).click();
  await dialog(page).getByLabel("Title").fill("A-101 lease");
  await box(dialog(page), "Share with tenancy").selectOption({ label: "A-101 · Priya Sharma" });
  await dialog(page).getByLabel("File").setInputFiles(pdf("lease.pdf"));
  await dialog(page).getByRole("button", { name: "Upload" }).click();
  await expect(row(page, /A-101 lease/)).toBeVisible();

  await signIn(page, "tenant");
  await nav(page, "Documents");
  const lease = await downloaded(page, () => row(page, /A-101 lease/).getByRole("button", { name: "Download" }).click());
  expect(lease.body.equals(PDF)).toBeTruthy();
  await expect(page.getByRole("button", { name: "Remove A-101 lease" })).toHaveCount(0);

  await page.getByRole("button", { name: "Upload" }).click();
  await box(dialog(page), "Type").selectOption("tenant_document");
  await dialog(page).getByLabel("Title").fill("Identity proof");
  await dialog(page).getByLabel("File").setInputFiles({ name: "fake.pdf", mimeType: "application/pdf", buffer: Buffer.from("this is not a pdf at all") });
  await dialog(page).getByRole("button", { name: "Upload" }).click();
  await expect(dialog(page).getByRole("alert")).toContainText("Only JPG");
  await dialog(page).getByLabel("File").setInputFiles(png("id.png"));
  await dialog(page).getByRole("button", { name: "Upload" }).click();
  await expect(row(page, /Identity proof/)).toBeVisible();
  await box(page, "Type").selectOption("rental_agreement");
  await expect(row(page, /Identity proof/)).toHaveCount(0);
  await box(page, "Type").selectOption("");
  await page.getByRole("button", { name: "Remove Identity proof" }).click();
  await dialog(page).getByRole("button", { name: "Remove" }).click();
  await expect(row(page, /Identity proof/)).toHaveCount(0);

  // Another tenant sees none of it.
  await signIn(page, "tenant2");
  await nav(page, "Documents");
  await expect(page.getByText("No documents yet")).toBeVisible();
  expect(unexpected(problems, "400 ")).toEqual([]);
});

test("notifications: unread filter, mark one, mark all, bell menu", async ({ page }) => {
  const problems = watch(page);
  await signIn(page, "owner");
  await nav(page, "Notifications");
  await box(page, "Show").selectOption("yes");
  await settled(page);
  const unread = page.locator("main li.unread");
  const count = await unread.count();
  expect(count).toBeGreaterThan(1);
  await unread.first().getByRole("button", { name: "Mark as read" }).click();
  const { unread: left } = await api(page, "/notifications");
  await expect(page.getByText(`${left} unread`)).toBeVisible();
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(page.getByText("0 unread")).toBeVisible();
  await expect(page.locator(".bell-count")).toHaveCount(0);
  await page.getByRole("button", { name: /^Notifications, 0 unread/ }).click();
  await page.getByRole("link", { name: "View all notifications" }).click();
  await expect(page).toHaveURL(/owner-dashboard\/notifications/);
  expect(problems).toEqual([]);
});

test("profile, password change, sign out and forgotten password", async ({ page }) => {
  const problems = watch(page);
  await signIn(page, "staff2");
  await nav(page, "Profile");
  await page.getByLabel("Full name").fill("Imran A. Ali");
  await page.getByLabel("Phone number").fill("9000011111");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("button", { name: "Account menu" })).toContainText("Imran A. Ali");

  const fill = async (current, next, confirm) => {
    await page.getByLabel("Current password").fill(current);
    await page.locator("input[name=newPassword]").fill(next);
    await page.getByLabel("Confirm new password").fill(confirm);
    await page.getByRole("button", { name: "Change password" }).click();
  };
  await fill("wrong-password-1", "Passw0rd-next", "Passw0rd-next");
  await expect(page.getByRole("alert")).toContainText("current password");
  await fill(process.env.E2E_PASSWORD, "Passw0rd-next", "Passw0rd-other");
  await expect(page.getByRole("alert")).toContainText("do not match");
  await fill(process.env.E2E_PASSWORD, "Passw0rd-next", "Passw0rd-next");
  await expect(page.getByText("Password changed", { exact: true }).first()).toBeVisible();

  await page.getByRole("button", { name: "Account menu" }).click();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await login(page, "staff2@example.com", "Passw0rd-next");
  await expect(page.getByRole("heading", { name: "Welcome, Imran A. Ali" })).toBeVisible();

  await page.context().clearCookies();
  await page.goto("/login");
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await page.getByLabel("Email address").fill("owner3@example.com");
  await page.getByRole("button", { name: "Send reset link" }).click();
  await expect(page.getByRole("status")).toContainText("reset link");
  const link = await emailedLink(page, "owner3@example.com");
  for (const expected of ["has been reset", "invalid or has expired"]) {
    await page.goto(link);
    await page.getByLabel("New password", { exact: true }).fill("Passw0rd-reset");
    await page.getByLabel("Confirm password", { exact: true }).fill("Passw0rd-reset");
    await page.getByRole("button", { name: "Reset password" }).click();
    await expect(page.getByText(expected)).toBeVisible();
  }
  await login(page, "owner3@example.com", "Passw0rd-reset");
  await expect(page.getByRole("heading", { name: "Welcome, Daniel Joseph" })).toBeVisible();
  expect(unexpected(problems, "400 ")).toEqual([]);
});

// ---------- Maintenance requests and complaints, remaining paths ----------

test("requests: review, reschedule, escalate, notes, photos, reopen, close", async ({ page }) => {
  const problems = watch(page);
  await signIn(page, "tenant");
  await nav(page, "Maintenance Requests");
  await page.getByRole("button", { name: "New request" }).click();
  await dialog(page).getByLabel("Category").selectOption("Civil repairs");
  await dialog(page).getByLabel("Title").fill("Broken window latch");
  await dialog(page).getByLabel("Description").fill("The latch no longer closes.");
  await dialog(page).getByLabel("Preferred visit time").fill("Saturday morning");
  await dialog(page).getByRole("button", { name: "Submit request" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Broken window latch" })).toBeVisible();
  const id = new URL(page.url()).pathname.split("/").pop();
  const header = page.locator(".page-header");

  await signIn(page, "admin");
  await page.goto(`/admin-dashboard/requests/${id}`);
  await page.getByRole("button", { name: "Mark under review" }).click();
  await expect(header).toContainText("Under Review");
  await box(page, "Priority").selectOption("Urgent");
  await page.getByRole("button", { name: "Update schedule" }).click();
  await expect(header).toContainText("Urgent");
  await page.getByRole("button", { name: "Escalate" }).click();
  await dialog(page).getByLabel("Reason").fill("Security risk");
  await dialog(page).getByRole("button", { name: "Escalate" }).click();
  await expect(page.getByText(/Security risk/)).toBeVisible();
  await page.getByLabel("Comment").fill("A carpenter will call first.");
  await page.getByRole("button", { name: "Add comment" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "A carpenter will call first." })).toBeVisible();
  await box(page, "Assign to").selectOption({ label: "Suresh Babu (Plumbing and water)" });
  await page.getByRole("button", { name: "Assign", exact: true }).click();
  await expect(header).toContainText("Assigned");

  const work = async () => {
    await page.getByRole("button", { name: "Start work" }).click();
    await page.getByRole("button", { name: "Mark resolved" }).click();
    await dialog(page).getByLabel("Resolution notes").fill("Replaced the latch.");
    await dialog(page).getByRole("button", { name: "Mark resolved" }).click();
    await expect(header).toContainText("Resolved");
  };

  await signIn(page, "staff");
  await page.goto(`/staff-dashboard/work/${id}`);
  await page.getByRole("button", { name: "Accept assignment" }).click();
  await page.getByLabel("What was done").fill("Measured the frame.");
  await page.getByRole("button", { name: "Add work note" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Measured the frame." })).toBeVisible();
  await page.getByLabel("Photos").setInputFiles([png("done.png")]);
  await page.getByRole("button", { name: "Upload" }).click();
  await expect(page.getByRole("heading", { name: "Completion photos" }).first()).toBeVisible();
  await expect(page.locator("img.thumb").first()).toBeVisible();
  await work();

  await signIn(page, "tenant");
  await page.goto(`/tenant-dashboard/requests/${id}`);
  await page.getByRole("button", { name: "Not fixed — reopen" }).click();
  await dialog(page).getByLabel("Reason").fill("Still loose");
  await dialog(page).getByRole("button", { name: "Reopen" }).click();
  await expect(header).toContainText("Assigned");

  await signIn(page, "staff");
  await page.goto(`/staff-dashboard/work/${id}`);
  await work();
  await signIn(page, "tenant");
  await page.goto(`/tenant-dashboard/requests/${id}`);
  await page.getByRole("button", { name: "Confirm fixed and close" }).click();
  await expect(header).toContainText("Closed");

  await signIn(page, "admin");
  await nav(page, "Maintenance Requests");
  const search = page.getByPlaceholder("Search title, number or flat");
  await search.fill("window latch");
  await expect(rows(page)).toHaveCount(1);
  await search.fill("");
  await box(page, "Category").selectOption("Lift");
  await expect(rows(page)).toHaveCount(1);
  await box(page, "Category").selectOption("");
  await box(page, "Status").selectOption("Closed");
  await expect(row(page, /Broken window latch/)).toBeVisible();
  await box(page, "Status").selectOption("");
  await box(page, "SLA").selectOption("yes");
  await expect(row(page, /Intercom not ringing/)).toHaveCount(0);
  await expect(rows(page).first()).toContainText("Overdue");
  expect(problems).toEqual([]);
});

test("owner: request for a chosen flat, and work assigned to the owner", async ({ page }) => {
  const problems = watch(page);
  await signIn(page, "owner");
  await nav(page, "Maintenance Requests");
  await page.getByRole("button", { name: "New request" }).click();
  await box(dialog(page), "Flat").selectOption({ label: "A-102" });
  await dialog(page).getByLabel("Category").selectOption("Electrical");
  await dialog(page).getByLabel("Title").fill("Meter box cover loose");
  await dialog(page).getByLabel("Description").fill("Outside A-102.");
  await dialog(page).getByRole("button", { name: "Submit request" }).click();
  await expect(page.locator(".page-header")).toContainText("Flat A-102");
  const id = new URL(page.url()).pathname.split("/").pop();

  await signIn(page, "admin");
  await page.goto(`/admin-dashboard/requests/${id}`);
  await box(page, "Assign to").selectOption({ label: "Ravi Kumar (owner)" });
  await page.getByRole("button", { name: "Assign", exact: true }).click();
  await expect(page.locator(".page-header")).toContainText("Assigned");

  await signIn(page, "owner");
  await nav(page, "Assigned Maintenance");
  await page.getByRole("link", { name: "Meter box cover loose" }).click();
  await page.getByRole("button", { name: "Accept assignment" }).click();
  await page.getByRole("button", { name: "Start work" }).click();
  await expect(page.locator(".page-header")).toContainText("In Progress");
  expect(problems).toEqual([]);
});

test("complaints: photo, comments, staff work, not resolved, filters", async ({ page }) => {
  const problems = watch(page);
  await signIn(page, "tenant");
  await page.goto("/tenant/raise-complaint");
  await page.getByLabel("Title").fill("Broken bench in garden");
  await page.getByLabel("Description").fill("The bench near the gate is cracked.");
  await box(page, "Category").selectOption("Other");
  await box(page, "Priority").selectOption("High");
  await page.getByLabel("Photo (optional)").setInputFiles(png("bench.png"));
  await page.getByRole("button", { name: "Submit complaint" }).click();
  await page.getByRole("link", { name: "Broken bench in garden" }).click();
  await expect(page.locator("img.thumb")).toBeVisible();
  const id = new URL(page.url()).pathname.split("/").pop();
  await page.getByLabel("Comment").fill("It is getting worse.");
  await page.getByRole("button", { name: "Add comment" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "It is getting worse." })).toBeVisible();

  await signIn(page, "admin");
  await page.goto(`/admin-dashboard/complaints/${id}`);
  await box(page, "Assign to").selectOption({ label: "Suresh Babu (staff)" });
  await page.getByRole("button", { name: "Assign", exact: true }).click();
  await expect(page.locator(".page-header")).toContainText("Assigned");

  await signIn(page, "staff");
  await page.goto(`/staff-dashboard/complaints/${id}`);
  await page.getByRole("button", { name: "Start work" }).click();
  await expect(page.locator(".page-header")).toContainText("In Progress");

  await signIn(page, "tenant");
  await page.goto(`/tenant-dashboard/complaint/${id}`);
  await page.getByRole("button", { name: "No", exact: true }).click();
  await expect(page.getByText("Not resolved", { exact: true })).toBeVisible();

  await signIn(page, "admin");
  await page.goto(`/admin-dashboard/complaints/${id}`);
  await box(page, "Status").selectOption("Closed");
  await expect(page.locator(".page-header")).toContainText("Closed");
  await nav(page, "Complaints");
  const search = page.getByPlaceholder("Search title or number");
  await search.fill("bench");
  await expect(rows(page)).toHaveCount(1);
  await search.fill("");
  await box(page, "Priority").selectOption("High");
  await box(page, "Status").selectOption("Closed");
  await expect(rows(page)).toHaveCount(1);
  await box(page, "Status").selectOption("");
  await box(page, "Priority").selectOption("");
  await box(page, "Source").selectOption("yes");
  await expect(row(page, /Visitor parking blocked/)).toBeVisible();
  await expect(row(page, /Broken bench/)).toHaveCount(0);
  expect(problems).toEqual([]);
});

// ---------- Rent payment screen, with a stand-in for the PayPal button ----------

const STUB_SDK = `window.paypal = { Buttons: (options) => ({
  isEligible: () => true,
  close: () => Promise.resolve(),
  updateProps: () => Promise.resolve(),
  render: (target) => {
    const node = typeof target === "string" ? document.querySelector(target) : target;
    const add = (label, run) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = label;
      button.onclick = () => run().catch(() => {});
      node.appendChild(button);
    };
    add("Stub pay", async () => options.onApprove({ orderID: await options.createOrder() }));
    add("Stub cancel", async () => options.onCancel({ orderID: await options.createOrder() }));
    return Promise.resolve();
  },
}) };`;

test("rent: cancel, decline, then pay each month and get receipts", async ({ page }) => {
  await page.route("https://www.paypal.com/sdk/js*", (route) => route.fulfill({ contentType: "text/javascript", body: STUB_SDK }));
  const problems = watch(page);
  await signIn(page, "tenant3");
  await nav(page, "Rent Payments");
  await expect(stat(page, "Pending amount")).toBeVisible();
  await expect(page.getByText("2 month(s)")).toBeVisible();
  const pay = page.getByRole("button", { name: "Stub pay" });

  await page.getByRole("button", { name: "Stub cancel" }).click();
  await expect(page.getByText("Payment cancelled")).toBeVisible();
  await expect(page.getByText("2 month(s)")).toBeVisible();

  await page.request.post("/api/__test/paypal/DECLINE");
  await pay.click();
  await expect(page.locator(".toast").filter({ hasText: "payment provider rejected" }).first()).toBeVisible();
  await expect(page.getByText("2 month(s)")).toBeVisible();
  await page.request.post("/api/__test/paypal/COMPLETED");

  await pay.click();
  await expect(page.getByText("Payment received. Thank you.").first()).toBeVisible();
  await expect(page.getByText("1 month(s)")).toBeVisible();
  await pay.click();
  await expect(page.getByText("Your rent is paid up. Thank you.")).toBeVisible();

  await nav(page, "Payment History");
  await box(page, "Status").selectOption("completed");
  await settled(page);
  const receipt = await downloaded(page, () => page.getByRole("button", { name: /Download receipt/ }).first().click());
  expect(receipt.body.subarray(0, 5).toString()).toBe("%PDF-");
  await box(page, "Status").selectOption("failed");
  await expect(rows(page).first()).toContainText(/declined/i);
  expect(unexpected(problems, "502 ")).toEqual([]);
});

// ---------- Access and small screens ----------

test("wrong role, signed out, and unknown pages are handled", async ({ page }) => {
  await signIn(page, "tenant");
  await page.goto("/admin-dashboard/user-management");
  await expect(page).toHaveURL(/tenant-dashboard$/);
  await page.goto("/tenant-dashboard/nothing-here");
  await expect(page.getByText("Page not found")).toBeVisible();
  await page.context().clearCookies();
  await page.goto("/owner-dashboard/tenants");
  await expect(page).toHaveURL(/\/login/);
});

test("dialogs fit a phone screen", async ({ page }) => {
  await signIn(page, "admin");
  await page.setViewportSize({ width: 390, height: 700 });
  for (const [menu, button] of [["User Management", "Add user"], ["Properties and Flats", "Add flat"], ["Expenses", "Record expense"], ["Documents", "Upload"]]) {
    await page.getByRole("button", { name: "Open menu" }).click();
    await nav(page, menu);
    await page.getByRole("button", { name: button }).click();
    const modal = dialog(page);
    await expect(modal).toBeVisible();
    const size = await modal.boundingBox();
    expect(size.x).toBeGreaterThanOrEqual(0);
    expect(size.x + size.width).toBeLessThanOrEqual(390);
    expect(size.height).toBeLessThanOrEqual(700);
    await modal.getByRole("button", { name: "Cancel" }).scrollIntoViewIfNeeded();
    await modal.getByRole("button", { name: "Cancel" }).click();
    await expect(modal).toHaveCount(0);
  }
});
