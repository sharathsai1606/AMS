import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import Login from "./pages/auth/Login";
import Register from "./pages/auth/Register";
import VerifyEmail from "./pages/auth/VerifyEmail";
import ForgotPassword from "./pages/auth/ForgetPassword";
import ResetPassword from "./pages/auth/ResetPassword";

import AdminDashboard from "./pages/dashboard/AdminDashboard";
import OwnerDashboard from "./pages/dashboard/OwnerDashboard";
import TenantDashboard from "./pages/dashboard/TenantDashboard";

import RaiseComplaint from "./pages/tenant/RaiseComplaint";
import Complaint from "./components/tenant/Complaint";
import Tenants from "./components/tenant/Tenants";

import UserManagement from "./components/admin/UserManagement";
import Complaints from "./components/admin/Complaints";
import MaintenanceManager from "./components/admin/MaintenanceManager";

import RaiseDisputeForm from "./components/owner/RaiseDisputes";
import OwnerMaintenanceView from "./components/owner/OwnerMaintenanceView";

import PrivateRoute from "./components/PrivateRoute";
import Header from "./components/Header";
import AdminDisputePanel from "./components/admin/AdminDisputePanel";

const App = () => {
  const user = JSON.parse(localStorage.getItem("user"));
  const defaultPath = user ? `/${user.role}-dashboard` : "/login";

  return (
    <BrowserRouter>
      <Header />
      <Routes>
        {/* Public Routes */}
        <Route path="/" element={<Navigate to={defaultPath} />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/verify-email" element={<VerifyEmail />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />

        {/* Tenant Protected Routes */}
        <Route
          path="/tenant-dashboard"
          element={
            <PrivateRoute role="tenant">
              <TenantDashboard />
            </PrivateRoute>
          }
        />
        <Route
          path="/tenant/raise-complaint"
          element={
            <PrivateRoute role="tenant">
              <RaiseComplaint />
            </PrivateRoute>
          }
        />
        <Route
          path="/tenant-dashboard/complaint"
          element={
            <PrivateRoute role="tenant">
              <Complaint />
            </PrivateRoute>
          }
        />

        {/* Owner Protected Routes */}
        <Route
          path="/owner-dashboard"
          element={
            <PrivateRoute role="owner">
              <OwnerDashboard />
            </PrivateRoute>
          }
        />
        <Route
          path="/owner-dashboard/tenants"
          element={
            <PrivateRoute role="owner">
              <Tenants />
            </PrivateRoute>
          }
        />
        <Route
          path="/owner-dashboard/raise-disputes"
          element={
            <PrivateRoute role="owner">
              <RaiseDisputeForm />
            </PrivateRoute>
          }
        />
        <Route
          path="/owner-dashboard/maintenance"
          element={
            <PrivateRoute role="owner">
              <OwnerMaintenanceView />
            </PrivateRoute>
          }
        />

        {/* Admin Protected Routes */}
        <Route
          path="/admin-dashboard"
          element={
            <PrivateRoute role="admin">
              <AdminDashboard />
            </PrivateRoute>
          }
        />
        <Route
          path="/admin-dashboard/user-management"
          element={
            <PrivateRoute role="admin">
              <UserManagement />
            </PrivateRoute>
          }
        />
        <Route
          path="/admin-dashboard/complaints"
          element={
            <PrivateRoute role="admin">
              <Complaints />
            </PrivateRoute>
          }
        />
        <Route
          path="/admin-dashboard/maintenance"
          element={
            <PrivateRoute role="admin">
              <MaintenanceManager />
            </PrivateRoute>
          }
        />
        <Route path="/admin-dashboard/disputes" element={<AdminDisputePanel />} />

        {/* Catch-all */}
        <Route path="*" element={<Navigate to="/" />} />
      </Routes>
    </BrowserRouter>
  );
};

export default App;
