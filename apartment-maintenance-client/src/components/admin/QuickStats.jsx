import React, { useEffect, useState } from "react";
import API from "../../api/axios";

const QuickStats = () => {
  const [stats, setStats] = useState({
    totalUsers: 0,
    totalTenants: 0,
    totalOwners: 0,
  });

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await API.get("/users/count");
        setStats({
          totalUsers: res.data.totalUsers - 1, 
          totalTenants: res.data.totalTenants,
          totalOwners: res.data.totalOwners,
        });
      } catch (error) {
        console.error("Failed to fetch user stats:", error);
      }
    };

    fetchStats();
  }, []);

  return (
    <div>
      <p><strong>Total Users:</strong> {stats.totalUsers}</p>
      <p><strong>Total Tenants:</strong> {stats.totalTenants}</p>
      <p><strong>Total Owners:</strong> {stats.totalOwners}</p>
    </div>
  );
};

export default QuickStats;
