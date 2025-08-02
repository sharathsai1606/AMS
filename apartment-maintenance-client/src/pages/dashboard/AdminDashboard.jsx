import React from "react";
import AdminProfile from "../../components/admin/AdminProfile";
import QuickStats from "../../components/admin/QuickStats";
import UserManagement from "../../components/admin/UserManagement";
import GlobalPaymentsTracker from "../../components/admin/GlobalPaymentsTracker";
// import ComplaintsAdminPanel from "../../components/admin/ComplaintsAdminPanel";
import PropertiesManagement from "../../components/admin/PropertiesManagement";
import Complaints from "../../components/admin/Complaints";

import "./AdminDashboard.css";

const AdminDashboard = () => {
  return (
    <div className="dashboard-container">
      <h2 className="dashboard-title">⚙️ Admin Dashboard</h2>
      <p className="dashboard-subtitle">
        Monitor system-wide operations, users, payments, and unit assignments.
      </p>

      <div className="dashboard-grid">
        <div className="dashboard-card">
          <h3>🔐 Admin Profile</h3>
          <AdminProfile />
        </div>

        <div className="dashboard-card">
          <h3>🔍 Quick Stats</h3>
          <QuickStats />
        </div>

        <div className="dashboard-card">
          <h3>📈 Global Payments Tracker</h3>
          <GlobalPaymentsTracker />
        </div>

        <div className="dashboard-card full-width">
          {/* <h3>🛠️ Complaints Admin Panel</h3> */}
          <Complaints />
        </div>

        {/* <div className="dashboard-card full-width">
          <h3>🏢 Properties Management</h3>
          <PropertiesManagement />
        </div> */}
      </div>
    </div>
  );
};

export default AdminDashboard;
