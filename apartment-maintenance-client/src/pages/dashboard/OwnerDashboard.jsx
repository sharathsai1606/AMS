import React from "react";
import API from "../../api/axios";

import OwnerProfile from "../../components/owner/OwnerProfile";
import MonthlySummary from "../../components/owner/MonthlySummary";
import MyUnits from "../../components/owner/MyUnits";
import OwnerRentPayments from "../../components/owner/OwnerRentPayments";
import ComplaintsOverview from "../../components/owner/ComplaintsOverview";

import "./OwnerDashboard.css";

const OwnerDashboard = () => {

  return (
    <div className="dashboard-container">
      <h2 className="dashboard-title">🏢 Flat Owner Dashboard</h2>
      <p className="dashboard-subtitle">
        Welcome, Owner. You can view unit-wise rent status, forward tenant
        complaints, and monitor payments.
      </p>

      <div className="dashboard-grid">
        <div className="dashboard-card">
          <h3>👤 Owner Profile</h3>
          <OwnerProfile />
        </div>

        <div className="dashboard-card">
          <h3>📊 Monthly Summary</h3>
          <MonthlySummary />
        </div>

        <div className="dashboard-card">
          <h3>🏠 My Units</h3>
          <MyUnits />
        </div>

        <div className="dashboard-card">
          <h3>🧾 Rent Payments</h3>
          <OwnerRentPayments />
        </div>

        <div className="dashboard-card full-width">
          <h3>🛠️ Complaints Overview</h3>
          <ComplaintsOverview />
        </div>
      </div>
    </div>
  );
};

export default OwnerDashboard;
