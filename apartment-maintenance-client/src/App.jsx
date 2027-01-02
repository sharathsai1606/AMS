import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, homeFor, useAuth } from "./context/AuthContext";
import { ToastProvider } from "./context/ToastContext";
import { ConfirmProvider, Skeleton } from "./components/ui";
import PrivateRoute from "./components/PrivateRoute";
import AppLayout from "./components/layout/AppLayout";
import Login from "./pages/auth/Login";
import Register from "./pages/auth/Register";
import VerifyEmail from "./pages/auth/VerifyEmail";
import ForgotPassword from "./pages/auth/ForgetPassword";
import ResetPassword from "./pages/auth/ResetPassword";
import NotFound from "./pages/NotFound";
import Complaints from "./components/shared/Complaints";
import ComplaintDetail from "./components/shared/ComplaintDetail";
import MaintenanceRequests from "./components/shared/MaintenanceRequests";
import RequestDetail from "./components/shared/RequestDetail";
import Notifications from "./components/shared/Notifications";
import Profile from "./components/shared/Profile";
import Documents from "./components/shared/Documents";
import Properties from "./components/shared/Properties";
import UserManagement from "./components/admin/UserManagement";
import MaintenanceManager from "./components/admin/MaintenanceManager";
import AdminDisputePanel from "./components/admin/AdminDisputePanel";
import Settings from "./components/admin/Settings";
import Tenants from "./components/owner/Tenants";
import OwnerMaintenanceView from "./components/owner/OwnerMaintenanceView";
import RaiseDisputes from "./components/owner/RaiseDisputes";
import RaiseComplaint from "./components/tenant/RaiseComplaint";
import MyFlat from "./components/tenant/MyFlat";

// Chart and payment libraries load only on the pages that use them.
const AdminDashboard = lazy(() => import("./pages/dashboard/AdminDashboard"));
const OwnerDashboard = lazy(() => import("./pages/dashboard/OwnerDashboard"));
const TenantDashboard = lazy(() => import("./pages/dashboard/TenantDashboard"));
const StaffDashboard = lazy(() => import("./pages/dashboard/StaffDashboard"));
const Payments = lazy(() => import("./components/shared/Payments"));
const Expenses = lazy(() => import("./components/admin/Expenses"));
const RentPayment = lazy(() => import("./components/tenant/RentPayment"));
const Accounts = lazy(() => import("./components/shared/Accounts"));

const complaintRoutes = (path) => ({ [path]: <Complaints />, [`${path}/:id`]: <ComplaintDetail /> });
const requestRoutes = (path) => ({ [path]: <MaintenanceRequests />, [`${path}/:id`]: <RequestDetail /> });
const common = { notifications: <Notifications />, profile: <Profile /> };
// Pages that exist only when online rent is switched on.
const RENT_PAGES = { tenant: ["rent", "payments"] };

const ROUTES = {
  admin: {
    "": <AdminDashboard />,
    accounts: <Accounts />,
    "user-management": <UserManagement />,
    properties: <Properties />,
    owners: <UserManagement key="owners" role="owner" title="Owners" />,
    tenants: <Tenants />,
    maintenance: <MaintenanceManager />,
    ...requestRoutes("requests"),
    ...complaintRoutes("complaints"),
    disputes: <AdminDisputePanel />,
    payments: <Payments />,
    expenses: <Expenses />,
    documents: <Documents />,
    settings: <Settings />,
    ...common,
  },
  owner: {
    "": <OwnerDashboard />,
    accounts: <Accounts />,
    units: <Properties />,
    tenants: <Tenants />,
    "rent-payments": <Payments />,
    maintenance: <OwnerMaintenanceView />,
    ...requestRoutes("requests"),
    "assigned-maintenance": <MaintenanceRequests assignedToMe />,
    ...complaintRoutes("complaints"),
    "raise-disputes": <RaiseDisputes />,
    documents: <Documents />,
    ...common,
  },
  tenant: {
    "": <TenantDashboard />,
    accounts: <Accounts />,
    "my-flat": <MyFlat />,
    rent: <RentPayment />,
    payments: <Payments />,
    ...complaintRoutes("complaint"),
    ...requestRoutes("requests"),
    disputes: <RaiseDisputes />,
    documents: <Documents />,
    ...common,
  },
  staff: {
    "": <StaffDashboard />,
    ...requestRoutes("work"),
    ...complaintRoutes("complaints"),
    ...common,
  },
};

const lazyPage = (element) => <Suspense fallback={<Skeleton rows={6} />}>{element}</Suspense>;

const guarded = (role) => (
  <PrivateRoute role={role}>
    <AppLayout />
  </PrivateRoute>
);

function Home() {
  const { user, ready } = useAuth();
  if (!ready) return <div className="boot" role="status">Loading…</div>;
  return <Navigate to={homeFor(user)} replace />;
}

export function AppRoutes() {
  const { features } = useAuth();
  const shown = (role, path) => features.rent || !RENT_PAGES[role]?.includes(path);
  return (
    <Routes>
      <Route path="/" element={<Home />} />
      <Route path="/login" element={<Login />} />
      <Route path="/register" element={<Register />} />
      <Route path="/verify-email" element={<VerifyEmail />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password" element={<ResetPassword />} />

      {Object.entries(ROUTES).map(([role, pages]) => (
        <Route key={role} path={`/${role}-dashboard`} element={guarded(role)}>
          {Object.entries(pages).filter(([path]) => shown(role, path)).map(([path, element]) =>
            path ? (
              <Route key={path} path={path} element={lazyPage(element)} />
            ) : (
              <Route key="index" index element={lazyPage(element)} />
            )
          )}
          <Route path="*" element={<NotFound home={`/${role}-dashboard`} />} />
        </Route>
      ))}
      <Route path="/tenant" element={guarded("tenant")}>
        <Route path="raise-complaint" element={<RaiseComplaint />} />
      </Route>
      <Route path="*" element={<Home />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <ConfirmProvider>
          <AppRoutes />
        </ConfirmProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
