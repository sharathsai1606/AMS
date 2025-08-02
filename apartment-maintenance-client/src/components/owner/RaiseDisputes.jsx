import React, { useState, useEffect } from "react";
import axios from "../../api/axios";
import "./RaiseDisputes.css";

const RaiseDisputeForm = () => {
  const [description, setDescription] = useState("");
  const [flatNumber, setFlatNumber] = useState("");
  const [against, setAgainst] = useState("");
  const [users, setUsers] = useState([]);
  const [disputes, setDisputes] = useState([]);
  const [loading, setLoading] = useState(false);

  const [user, setUser] = useState(null);

  // Fetch current user
  useEffect(() => {
    const userData = localStorage.getItem("user");
    if (userData) {
      const parsedUser = JSON.parse(userData);
      setUser(parsedUser);
      if (parsedUser.flatNumber) {
        setFlatNumber(parsedUser.flatNumber);
      }
    }
  }, []);

  // Fetch all users excluding self and admin
  const fetchUsers = async () => {
    try {
      const res = await axios.get("/users/getAll");
      const filtered = res.data?.filter(
        (u) => u._id !== user?._id && u.role !== "admin"
      );
      setUsers(filtered);
      console.log("✅ Fetched users:", filtered);
    } catch (err) {
      console.error("❌ Error fetching users:", err);
      alert("Failed to fetch users");
    }
  };

  // Fetch my disputes
  const fetchDisputes = async () => {
    try {
      const res = await axios.get("/disputes/my");
      setDisputes(res.data?.disputes || []);
      console.log("✅ Fetched disputes:", res.data?.disputes);
    } catch (err) {
      console.error("❌ Error fetching disputes:", err);
      alert("Failed to fetch disputes");
    }
  };

  useEffect(() => {
    if (user) {
      fetchUsers();
      fetchDisputes();
    }
  }, [user]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!description.trim() || !against) {
      alert("Please fill in all fields.");
      return;
    }

    console.log("📤 Submitting dispute with:", {
      description,
      flatNumber,
      against,
    });

    try {
      setLoading(true);
      await axios.post("/disputes", {
        description,
        flatNumber,
        against,
      });

      setDescription("");
      setAgainst("");
      fetchDisputes();
      alert("✅ Dispute submitted successfully!");
    } catch (err) {
      console.error("❌ Error submitting dispute:", err);
      alert("Failed to submit dispute");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="dispute-container">
      <div className="form-card">
        <h2 className="form-title">⚖️ Raise a Dispute</h2>
        <form onSubmit={handleSubmit} className="dispute-form">
          <div className="form-group">
            <label>📝 Description:</label>
            <textarea
              value={description}
              required
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe your dispute in detail"
            />
          </div>

          <div className="form-group">
            <label>🏠 Flat Number:</label>
            <input type="text" value={flatNumber} disabled readOnly />
          </div>

          <div className="form-group">
            <label>👤 Dispute Against:</label>
            <select
              value={against}
              onChange={(e) => setAgainst(e.target.value)}
              required
            >
              <option value="">-- Select User --</option>
              {users.map((u) => (
                <option key={u._id} value={u._id}>
                  {u.name} ({u.flatNumber})
                </option>
              ))}
            </select>
          </div>

          <button type="submit" className="submit-btn" disabled={loading}>
            {loading ? "Submitting..." : "Submit Dispute"}
          </button>
        </form>
      </div>

      <div className="dispute-history">
        <h3>Your Past Disputes</h3>
        {disputes.length === 0 ? (
          <p>No disputes raised yet.</p>
        ) : (
          <ul>
            {disputes.map((d, i) => (
              <li key={d._id || i} className="dispute-entry">
                <span className={`status-dot ${d.status?.toLowerCase()}`} />
                <strong>{d.description}</strong> ({d.status})
                <br />
                <small>
                  Against: {d.against?.name || "N/A"} | Flat: {d.flatNumber}
                </small>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default RaiseDisputeForm;
