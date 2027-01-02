import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import App from "../App";
import API from "../api/axios";

// The API is stubbed here only; the end-to-end tests run against the real one.
let responses;
beforeEach(() => {
  responses = { "/auth/session": { user: null }, "/notifications": { items: [], unread: 0 } };
  vi.spyOn(API, "get").mockImplementation(async (url) => {
    if (!(url in responses)) throw { response: { status: 500, data: { message: `No stub for ${url}` } } };
    return { data: responses[url] };
  });
});
afterEach(() => vi.restoreAllMocks());

const open = (path) => render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>);
const person = (role) => ({ id: "u1", name: "Test Person", email: "t@example.com", phone: "1234567", role, flatNumber: "A-101", isVerified: true });

describe("routing and access", () => {
  it("sends signed-out visitors to the sign-in page", async () => {
    open("/admin-dashboard/disputes");
    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
  });

  it("does not show another role's pages", async () => {
    responses["/auth/session"] = { user: person("tenant") };
    responses["/dashboard"] = { stats: { flat: "A-101", monthlyRent: 100, pendingAmount: 0, pendingMonths: 0, activeComplaints: 0, activeRequests: 0 }, months: [], notifications: [] };
    open("/admin-dashboard/user-management");
    expect(await screen.findByRole("heading", { name: /Welcome, Test Person/ })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "User Management" })).not.toBeInTheDocument();
  });

  it("gives each role its own navigation", async () => {
    responses["/auth/session"] = { user: person("staff") };
    responses["/dashboard"] = { stats: {}, queue: [], notifications: [] };
    open("/staff-dashboard");
    const nav = await screen.findByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("link", { name: /Assigned Work/ })).toBeInTheDocument();
    expect(within(nav).queryByRole("link", { name: /User Management|Expenses/ })).not.toBeInTheDocument();
  });

  it("shows a not-found page for unknown addresses inside a dashboard", async () => {
    responses["/auth/session"] = { user: person("admin") };
    open("/admin-dashboard/nope");
    expect(await screen.findByText("Page not found")).toBeInTheDocument();
  });
});

describe("members only", () => {
  it("has no public sign-up unless it is switched on", async () => {
    responses["/auth/session"] = { user: null, features: {} };
    open("/register");
    expect(await screen.findByRole("heading", { name: "Sign in" })).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Create an account" })).not.toBeInTheDocument();
  });

  it("gives residents the accounts and hides rent", async () => {
    responses["/auth/session"] = { user: person("tenant"), features: {} };
    responses["/dashboard"] = { stats: { flat: "A-101", balance: 100, activeComplaints: 0, activeRequests: 0 }, months: [], notifications: [] };
    open("/tenant-dashboard");
    const nav = await screen.findByRole("navigation", { name: "Main" });
    expect(within(nav).getByRole("link", { name: "Accounts" })).toBeInTheDocument();
    expect(within(nav).queryByRole("link", { name: /Rent|Payment/ })).not.toBeInTheDocument();
    expect(await screen.findByText("Balance in hand")).toBeInTheDocument();
  });
});

describe("authentication forms", () => {
  it("shows the server's message when sign-in fails, with a resend option", async () => {
    vi.spyOn(API, "post").mockRejectedValue({ response: { status: 403, data: { message: "Email not verified.", code: "EMAIL_NOT_VERIFIED" } } });
    open("/login");
    await userEvent.type(await screen.findByLabelText("Email address"), "a@example.com");
    await userEvent.type(screen.getByLabelText("Password", { selector: "input" }), "whatever1");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Email not verified.");
    expect(screen.getByRole("button", { name: "Resend verification email" })).toBeInTheDocument();
  });

  it("toggles password visibility", async () => {
    open("/login");
    const input = await screen.findByLabelText("Password", { selector: "input" });
    expect(input).toHaveAttribute("type", "password");
    await userEvent.click(screen.getByRole("button", { name: "Show password" }));
    expect(input).toHaveAttribute("type", "text");
  });

  it("stops registration when the passwords differ", async () => {
    responses["/auth/session"] = { user: null, features: { publicSignup: true } };
    const post = vi.spyOn(API, "post");
    open("/register");
    await userEvent.type(await screen.findByLabelText("Full name"), "New Person");
    await userEvent.type(screen.getByLabelText("Email address"), "n@example.com");
    await userEvent.type(screen.getByLabelText("Phone number"), "9876543210");
    await userEvent.type(screen.getByLabelText("Flat number"), "A-1");
    await userEvent.type(screen.getByLabelText("Password", { selector: "input" }), "Password1");
    await userEvent.type(screen.getByLabelText("Confirm password", { selector: "input" }), "Password2");
    post.mockResolvedValue({ data: {} });
    await userEvent.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Passwords do not match");
    expect(post).not.toHaveBeenCalledWith("/auth/register", expect.anything());
  });

  it("does not offer an administrator role at sign-up", async () => {
    open("/register");
    const options = within(await screen.findByLabelText("I am a")).getAllByRole("option");
    expect(options.map((o) => o.value)).toEqual(["tenant", "owner"]);
  });

  it("verifies an email token only once", async () => {
    responses["/auth/verify-email"] = { message: "ok" };
    open("/verify-email?token=abc");
    await screen.findByText(/Email verified/);
    await waitFor(() => expect(API.get.mock.calls.filter(([url]) => url === "/auth/verify-email")).toHaveLength(1));
  });
});

describe("disputes and empty states", () => {
  const dispute = (against) => ({ _id: "d1", description: "Noise", status: "Open", flatNumber: "A-101", createdAt: "2027-01-01", comments: [], raisedBy: { name: "Ravi", flatNumber: "A-101" }, against });

  const openDisputes = (against) => {
    responses["/auth/session"] = { user: person("admin") };
    responses["/disputes"] = { disputes: [dispute(against)], total: 1, page: 1, pages: 1 };
    open("/admin-dashboard/disputes");
  };

  it("names the person a dispute is against", async () => {
    openDisputes({ name: "Arjun Nair", flatNumber: "A-102" });
    expect(await screen.findByText("Arjun Nair (A-102)")).toBeInTheDocument();
  });

  it("says when that account has been removed", async () => {
    openDisputes({ name: "Arjun Nair", removed: true });
    expect(await screen.findByText("Arjun Nair (account removed)")).toBeInTheDocument();
  });

  it("shows loading, error and empty states", async () => {
    responses["/auth/session"] = { user: person("admin") };
    open("/admin-dashboard/disputes");
    expect(await screen.findByRole("alert")).toHaveTextContent("No stub for /disputes");
    responses["/disputes"] = { disputes: [], total: 0 };
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText("No disputes found")).toBeInTheDocument();
  });
});
