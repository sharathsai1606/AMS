import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import "./Header.css";

const Header = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState(JSON.parse(localStorage.getItem("user")));
  const role = user?.role;

  useEffect(() => {
    const interval = setInterval(() => {
      const storedUser = JSON.parse(localStorage.getItem("user"));
      setUser(storedUser);
    }, 500);

    return () => clearInterval(interval);
  }, []);

  const handleLogout = () => {
    localStorage.removeItem("user");
    localStorage.removeItem("token");
    setUser(null);
    navigate("/login");
  };

  return (
    <header className="app-header">
      <div className="logo">🏢SV Prime Apartment Portal</div>
      <nav>
        {role === "admin" && (
          <>
            <Link to="/admin-dashboard">Dashboard</Link>
            <Link to="/admin-dashboard/complaints">Complaints</Link>
            <Link to="/admin-dashboard/user-management">User Management</Link>
            <Link to="/admin-dashboard/disputes">Disputes</Link>
            <Link to="/admin-dashboard/maintenance">Maintenance</Link>{" "}
            {/* ✅ NEW */}
            <button className="logout-btn" onClick={handleLogout}>
              Logout
            </button>
          </>
        )}

        {role === "owner" && (
          <>
            <Link to="/owner-dashboard">Dashboard</Link>
            <Link to="/owner-dashboard/tenants">Tenants</Link>
            <Link to="/owner-dashboard/raise-disputes">Raise Disputes</Link>
            <Link to="/owner-dashboard/maintenance">Maintenance</Link>{" "}
            {/* ✅ NEW */}
            <button className="logout-btn" onClick={handleLogout}>
              Logout
            </button>
          </>
        )}

        {role === "tenant" && (
          <>
            <Link to="/tenant-dashboard">Dashboard</Link>
            <Link to="/tenant/raise-complaint">Raise Complaint</Link>
            <Link to="/tenant-dashboard/complaint">Complaint</Link>
            <button className="logout-btn" onClick={handleLogout}>
              Logout
            </button>
          </>
        )}

        {!role && (
          <>
            <Link to="/login">Login</Link>
            <Link to="/register">Register</Link>
          </>
        )}
      </nav>
    </header>
  );
};

export default Header;
