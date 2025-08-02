import React, { useState, useEffect } from "react";
import API from "../../api/axios";
import "./MaintenanceManager.css";

const MaintenanceManager = () => {
  const [month, setMonth] = useState("");
  const [amount, setAmount] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [records, setRecords] = useState([]);
  const [showUnpaidOnly, setShowUnpaidOnly] = useState(false);

  const handleCreateSchedule = async () => {
    try {
      await API.post("/maintenance-schedules/generate", {
        month,
        amount,
        dueDate,
      });
      fetchRecords();
      alert("Schedule created successfully.");
    } catch (error) {
      console.error(error);
      alert("Failed to create schedule.");
    }
  };

  const fetchRecords = async () => {
    try {
      const res = await API.get("/maintenance-records");
      setRecords(res.data);
    } catch (error) {
      console.error(error);
    }
  };

  const markAsPaid = async (id) => {
    try {
      await API.put(`/maintenance-records/${id}/mark-paid`);
      fetchRecords();
    } catch (error) {
      console.error(error);
    }
  };

  useEffect(() => {
    fetchRecords();
  }, []);

  const filteredRecords = showUnpaidOnly
    ? records.filter((r) => !r.paid)
    : records;

  return (
    <div className="maintenance-container">
      <h2>Create Maintenance Schedule</h2>
      <div className="input-row">
        <input
          value={month}
          onChange={(e) => setMonth(e.target.value)}
          placeholder="Month (e.g., August 2025)"
        />
        <input
          type="number"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          placeholder="Amount (₹)"
        />
        <input
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
        />
        <button onClick={handleCreateSchedule}>Create</button>
      </div>

      <div className="toggle-filter">
        <label>
          <input
            type="checkbox"
            checked={showUnpaidOnly}
            onChange={() => setShowUnpaidOnly((prev) => !prev)}
          />
          Show Unpaid Only
        </label>
      </div>

      <h3>All Maintenance Records</h3>

      <div className="records-table">
        <table>
          <thead>
            <tr>
              <th>Flat No</th>
              <th>Amount</th>
              <th>Due Date</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {filteredRecords.map((r) => (
              <tr key={r._id} className="fade-in">
                <td>{r.flatNumber}</td>
                <td>₹{r.scheduleId?.amount}</td>
                <td>{new Date(r.scheduleId?.dueDate).toLocaleDateString()}</td>
                <td>{r.paid ? "Paid" : "Unpaid"}</td>
                <td>
                  {!r.paid && (
                    <button onClick={() => markAsPaid(r._id)}>Mark Paid</button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="records-cards">
        {filteredRecords.map((r) => (
          <div className="card fade-in" key={r._id}>
            <p>
              <strong>Flat:</strong> {r.flatNumber}
            </p>
            <p>
              <strong>Amount:</strong> ₹{r.scheduleId?.amount}
            </p>
            <p>
              <strong>Due:</strong>{" "}
              {new Date(r.scheduleId?.dueDate).toLocaleDateString()}
            </p>
            <p>
              <strong>Status:</strong> {r.paid ? "Paid" : "Unpaid"}
            </p>
            {!r.paid && (
              <button onClick={() => markAsPaid(r._id)}>Mark Paid</button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
};

export default MaintenanceManager;
