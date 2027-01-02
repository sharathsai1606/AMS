import {
  AlertOctagon, Bell, Building2, ClipboardList, CreditCard, FileText, Home, LayoutDashboard, MessageSquareWarning,
  BookOpen, Receipt, ReceiptIndianRupee, Scale, Settings, UserCircle, UserCog, Users, Wallet, Wrench,
} from "lucide-react";

const item = (path, label, icon, extra) => ({ path, label, icon, ...extra });
const accounts = item("accounts", "Accounts", BookOpen);
const dashboard = item("", "Dashboard", LayoutDashboard);
const notifications = item("notifications", "Notifications", Bell);
const profile = item("profile", "Profile", UserCircle);

export const NAV = {
  admin: [
    dashboard,
    accounts,
    item("user-management", "User Management", UserCog),
    item("properties", "Properties and Flats", Building2),
    item("owners", "Owners", Users),
    item("tenants", "Tenants", Home),
    item("maintenance", "Maintenance Fees", Wallet),
    item("requests", "Maintenance Requests", Wrench),
    item("complaints", "Complaints", MessageSquareWarning),
    item("disputes", "Disputes", Scale),
    item("payments", "Payments", CreditCard),
    item("expenses", "Expenses", ReceiptIndianRupee),
    item("documents", "Documents", FileText),
    notifications,
    profile,
    item("settings", "Settings", Settings),
  ],
  owner: [
    dashboard,
    accounts,
    item("units", "My Units", Building2),
    item("tenants", "Tenants", Users),
    item("rent-payments", "Rent Payments", CreditCard, { withoutRent: "Receipts" }),
    item("maintenance", "Maintenance Fees", Wallet),
    item("requests", "Maintenance Requests", Wrench),
    item("assigned-maintenance", "Assigned Maintenance", ClipboardList),
    item("complaints", "Complaints", MessageSquareWarning),
    item("raise-disputes", "Raise Disputes", Scale),
    item("documents", "Documents", FileText),
    notifications,
    profile,
  ],
  tenant: [
    dashboard,
    accounts,
    item("my-flat", "My Flat", Home),
    item("rent", "Rent Payments", CreditCard, { rent: true }),
    item("payments", "Payment History", Receipt, { rent: true }),
    item("complaint", "Complaints", MessageSquareWarning),
    item("requests", "Maintenance Requests", Wrench),
    item("disputes", "Disputes", AlertOctagon),
    item("documents", "Documents", FileText),
    notifications,
    profile,
  ],
  staff: [
    dashboard,
    item("work", "Assigned Work", ClipboardList),
    item("complaints", "Complaints", MessageSquareWarning),
    notifications,
    profile,
  ],
};

/** The menu for a role, without the parts that are switched off. */
export const navFor = (role, features = {}) =>
  NAV[role]
    .filter((i) => !i.rent || features.rent)
    .map((i) => (i.withoutRent && !features.rent ? { ...i, label: i.withoutRent } : i));

// The places kept under the thumb on a phone; everything else is under "More".
const TABS = {
  admin: ["", "accounts", "maintenance", "expenses"],
  owner: ["", "accounts", "maintenance", "requests"],
  tenant: ["", "accounts", "requests", "complaint"],
  staff: ["", "work", "complaints", "notifications"],
};
const SHORT = { "": "Home", maintenance: "Fees", requests: "Repairs", work: "Work", notifications: "Alerts" };

export const tabsFor = (role, features) => {
  const items = navFor(role, features);
  return TABS[role]
    .map((path) => items.find((i) => i.path === path))
    .filter(Boolean)
    .map((i) => ({ ...i, short: SHORT[i.path] || i.label }));
};

export const baseFor = (role) => `/${role}-dashboard`;

const requestPath = { staff: "work" };
const complaintPath = { tenant: "complaint" };

export const requestsUrl = (role, id) => `${baseFor(role)}/${requestPath[role] || "requests"}${id ? `/${id}` : ""}`;
export const complaintsUrl = (role, id) => `${baseFor(role)}/${complaintPath[role] || "complaints"}${id ? `/${id}` : ""}`;

/** Where a notification should take the reader. */
export const notificationUrl = (role, n) => {
  const base = baseFor(role);
  const to = (map) => (map[role] !== undefined ? `${base}/${map[role]}` : `${base}/notifications`);
  switch (n.relatedEntityType) {
    case "Complaint": return complaintsUrl(role, n.relatedEntityId);
    case "MaintenanceRequest": return requestsUrl(role, n.relatedEntityId);
    case "Dispute": return to({ admin: "disputes", owner: "raise-disputes", tenant: "disputes" });
    case "MaintenanceRecord": return to({ admin: "maintenance", owner: "maintenance" });
    case "Payment": return to({ admin: "payments", owner: "rent-payments", tenant: "rent" });
    case "Property": return to({ admin: "properties", owner: "units", tenant: "my-flat" });
    case "Tenancy": return to({ admin: "tenants", owner: "tenants", tenant: "my-flat" });
    case "Document": return to({ admin: "documents", owner: "documents", tenant: "documents" });
    case "User": return to({ admin: "user-management" });
    default: return `${base}/notifications`;
  }
};
