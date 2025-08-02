import React, { useEffect, useState } from "react";
import API from "../../api/axios";

const MyUnits = () => {
  const [units, setUnits] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        const storedUser = localStorage.getItem("user");

        if (!storedUser) {
          console.error("User not found in localStorage");
          return;
        }

        const user = JSON.parse(storedUser);
        if (user.role !== "owner") {
          console.warn("Current user is not an owner");
          return;
        }

        const res = await API.get("/owner/dashboard");

        setUnits(res.data.units || []);
        setComplaints(res.data.complaints || []);
      } catch (error) {
        console.error("Failed to fetch owner dashboard:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchDashboardData();
  }, []);

  if (loading) return <p>Loading your units and complaints...</p>;

  return (
    <div>
      {units.length === 0 ? (
        <p>No units found</p>
      ) : (
        <ul style={{ listStyleType: "none", paddingLeft: 0 }}>
          {units.map((unit, index) => (
            <li key={index}>
              Flat {unit.flat} - {unit.tenant}
            </li>
          ))}
        </ul>
      )}

    </div>
  );
};

export default MyUnits;
