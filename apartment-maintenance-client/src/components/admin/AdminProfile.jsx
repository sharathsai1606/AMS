// components/TenantProfile.jsx
import React, { useEffect, useState } from "react";

const AdminProfile = () => {
  const [user, setUser] = useState(null);

  useEffect(() => {
    
    const userData = localStorage.getItem("user");
    if (userData) {
      setUser(JSON.parse(userData));
    }
  }, []);

  if (!user) return <p>Loading profile...</p>;

  return (
    <>
      <p>
        <strong>Name:</strong> {user.name}
      </p>
      <p>
        <strong>Email:</strong> {user.email}
      </p>
      <p>
        <strong>Phone:</strong> {user.phone}
      </p>
      <p>
        <strong>Flat:</strong> {user.flatNumber}
      </p>
    </>
  );
};

export default AdminProfile;
