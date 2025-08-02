import React from "react";
import ComplaintCard from "../../components/tenant/ComplaintCard";
import TenantProfile from "../../components/tenant/TenantProfile";
import RentPayment from "../../components/tenant/RentPayment";
import TenantDocuments from "../../components/tenant/TenantDocuments";
import RentPaymentCalendar from "../../components/tenant/RentPaymentCalendar";
import PayPalWrapper from "../../components/tenant/PaypalWrapper"; // ✅ Add this line

import "./TenantDashboard.css"

const TenantDashboard = () => {
  return (
    <div className="dashboard-container">
     

      <div className="dashboard-grid">
        

        <div className="dashboard-card">
          <h3>Your Profile</h3>
          <TenantProfile />
        </div>

        <div className="dashboard-card">
          <h3>Pay Rent</h3>
          <PayPalWrapper>
            <RentPayment />
          </PayPalWrapper>
        </div>

        <div className="dashboard-card">
          <h3>Recent Complaints</h3>
          <ComplaintCard />
        </div>

        <div className="dashboard-card">
          <h3>Your Documents</h3>
          <TenantDocuments />
        </div>

        <div className="dashboard-card full-width">
          <RentPaymentCalendar />
        </div>

      </div>
    </div>
  );
};

export default TenantDashboard;
