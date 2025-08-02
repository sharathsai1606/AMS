import React, { useEffect, useState } from "react";
import API from "../../api/axios.js";
import "./Tenants.css";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";


const Tenants = () => {
  const [tenants, setTenants] = useState([]);
  const [newTenant, setNewTenant] = useState({
    name: "",
    flat: "",
    rent: "",
    dueDate: "",
  });
  const [availableFlats, setAvailableFlats] = useState([]);
  const [availableTenants, setAvailableTenants] = useState([]);

  useEffect(() => {
    fetchTenants();
    fetchDropdownData();
  }, []);

  const fetchTenants = async () => {
    try {
      const res = await API.get("/tenants");
      setTenants(res.data);
    } catch (error) {
      console.error("Error fetching tenants:", error);
    }
  };

  const fetchDropdownData = async () => {
    try {
      const res = await API.get("/owner/tenants-and-flats");
      setAvailableFlats(res.data.flats || []);
      setAvailableTenants(res.data.tenants || []);
    } catch (error) {
      console.error("Failed to fetch flats/tenants:", error);
    }
  };

  const handleInputChange = (e) => {
    setNewTenant({ ...newTenant, [e.target.name]: e.target.value });
  };

  const handleTenantSelect = async (e) => {
    const selectedName = e.target.value;
    setNewTenant((prev) => ({ ...prev, name: selectedName }));

    try {
      const res = await API.get(`/owner/payment-details/${selectedName}`);
      const { flat, rent, dueDate } = res.data;

      const normalizedFlat = availableFlats.includes(flat) ? flat : "";

      setNewTenant({
        name: selectedName,
        flat: normalizedFlat,
        rent,
        dueDate: dueDate?.substring(0, 10),
      });
    } catch (err) {
      console.log("No payment data found for tenant. Defaulting...");
      setNewTenant({
        name: selectedName,
        flat: "",
        rent: "",
        dueDate: "",
      });
    }
  };

  const handleFlatSelect = async (e) => {
    const selectedFlat = e.target.value;
    setNewTenant((prev) => ({ ...prev, flat: selectedFlat }));

    try {
      const res = await API.get(`/owner/payment-details/by-flat/${selectedFlat}`);
      const { name, rent, dueDate } = res.data;

      const normalizedName = availableTenants.find(t => t.name === name)?.name || "";

      setNewTenant({
        name: normalizedName,
        flat: selectedFlat,
        rent,
        dueDate: dueDate?.substring(0, 10),
      });
    } catch (err) {
      console.log("No payment data found for flat. Defaulting...");
      setNewTenant({
        name: "",
        flat: selectedFlat,
        rent: "",
        dueDate: "",
      });
    }
  };

  const handleAddTenant = async () => {
    try {
      await API.post("/tenants", newTenant);
      setNewTenant({ name: "", flat: "", rent: "", dueDate: "" });
      fetchTenants();
    } catch (error) {
      console.error("Error adding tenant:", error);
    }
  };

  const handleUpdate = async (flat) => {
    const updated = tenants.find((t) => t.flat === flat);
    try {
      await API.put(`/tenants/${flat}`, {
        rent: updated.rent,
        dueDate: updated.dueDate,
      });
      fetchTenants();
    } catch (error) {
      console.error("Error updating tenant:", error);
    }
  };

  const handleDelete = async (flat) => {
    try {
      await API.delete(`/tenants/${flat}`);
      fetchTenants();
    } catch (error) {
      console.error("Error deleting tenant:", error);
    }
  };

  const handleTenantChange = (index, field, value) => {
    const updatedTenants = [...tenants];
    updatedTenants[index][field] = value;
    setTenants(updatedTenants);
  };

  return (
    <div className="tenant-page-container">
      <h2>🧾 Tenant Rent Management</h2>
     <div className="payment-grid">
      {tenants.map((tenant, index) => (
        <div key={index} className="payment-info-card">
          <p><strong>📍 Flat:</strong> {tenant.flat}</p>
          <p><strong>👤 Name:</strong> {tenant.name}</p>
          <p>
            <strong>💰 Rent:</strong>{" "}
            <input
              type="number"
              value={tenant.rent}
              onChange={(e) =>
                handleTenantChange(index, "rent", e.target.value)
              }
            />
          </p>
          <p>
            <strong>📅 Due Date:</strong>{" "}
            <input
              type="date"
              value={tenant.dueDate?.substring(0, 10)}
              onChange={(e) =>
                handleTenantChange(index, "dueDate", e.target.value)
              }
            />
          </p>
          <button onClick={() => handleUpdate(tenant.flat)}>💾 Update</button>
          <button onClick={() => handleDelete(tenant.flat)}>🗑️ Remove</button>
        </div>
      ))}
     </div>

      {/* Add Tenant Section */}
      <div className="tenant-box add-section">
        <div className="form-row">
          <div className="form-group">
            <select name="name" value={newTenant.name} onChange={handleTenantSelect}>
              <option value="">-- Select Tenant --</option>
              {availableTenants.map((tenant) => (
                <option key={tenant.name} value={tenant.name}>{tenant.name}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <select name="flat" value={newTenant.flat} onChange={handleFlatSelect}>
              <option value="">-- Select Flat --</option>
              {availableFlats.map((flat) => (
                <option key={flat} value={flat}>{flat}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <input
              type="number"
              name="rent"
              placeholder="Enter rent"
              value={newTenant.rent}
              onChange={handleInputChange}
            />
          </div>

          <div className="form-group">
            <DatePicker
                selected={newTenant.dueDate ? new Date(newTenant.dueDate) : null}
                onChange={(date) => setNewTenant({ ...newTenant, dueDate: date.toISOString().split("T")[0] })}
                dateFormat="MM/dd/yyyy"
                placeholderText="Due Date (MM/DD/YYYY)"
            />
          </div>
        </div>

        <button onClick={handleAddTenant}>➕ Add Tenant</button>
      </div>
    </div>
  );
};

export default Tenants;
