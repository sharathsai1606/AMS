import React, { useEffect, useState } from "react";
import API from "../../api/axios"; // Adjust path if needed

const Complaints = () => {
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);
  const user = JSON.parse(localStorage.getItem("user")); 

  useEffect(() => {
    const fetchComplaints = async () => {
      try {
        const res = await API.get("/complaints/admin/forwarded");
        setComplaints(res.data.complaints || []);
      } catch (error) {
        console.error("Error fetching forwarded complaints:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchComplaints();
  }, []);

  const handleStatusChange = async (complaintId, newStatus) => {
    try {
      await API.put(`/complaints/${complaintId}/status`, { status: newStatus });
      setComplaints((prev) =>
        prev.map((comp) =>
          comp._id === complaintId ? { ...comp, status: newStatus } : comp
        )
      );
    } catch (error) {
      console.error("Failed to update status:", error);
      alert("Error updating complaint status.");
    }
  };


  return (
    <div className="complaints-container">
      <style>{`
        .complaints-container {
          max-width: 1100px;
          margin: 40px auto;
          background-color: #fff;
          padding: 30px;
          border-radius: 10px;
          box-shadow: 0 2px 10px rgba(0, 0, 0, 0.1);
        }

        h2 {
          font-size: 1.6rem;
          margin-bottom: 20px;
        }

        table {
          width: 100%;
          border-collapse: collapse;
          margin-top: 10px;
        }

        th, td {
          padding: 14px 16px;
          border-bottom: 1px solid #eee;
          text-align: left;
        }

        th {
          background-color: #f5f5f5;
          font-weight: 600;
        }

        tr:hover {
          background-color: #f9f9f9;
        }

        .badge {
          padding: 4px 8px;
          border-radius: 4px;
          font-size: 0.85rem;
          font-weight: 500;
        }

        .pending {
          background-color: #ffeeba;
          color: #856404;
        }

        .assigned {
          background-color: #cce5ff;
          color: #004085;
        }

        .resolved {
          background-color: #d4edda;
          color: #155724;
        }

        .escalated-to-admin {
          background-color: #f8d7da;
          color: #721c24;
        }

        .action-btn {
          padding: 6px 12px;
          border: none;
          border-radius: 4px;
          background-color: #007bff;
          color: white;
          cursor: pointer;
          transition: background-color 0.2s ease;
        }

        .action-btn:hover {
          background-color: #0056b3;
        }

        .no-data {
          padding: 20px 0;
          font-size: 1rem;
          color: #777;
        }
      `}</style>

      <h2>🛠️ Complaints Forwarded from Owners</h2>

      {loading ? (
        <p className="no-data">Loading complaints...</p>
      ) : complaints.length === 0 ? (
        <p className="no-data">No forwarded complaints found.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Flat No.</th>
              <th>Title</th>
              <th>Description</th>
              <th>Priority</th>
              <th>Status</th>
              <th>Comment</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {complaints.map((complaint, index) => (
              <tr key={index}>
                <td>{complaint.flatNumber}</td>
                <td>{complaint.title}</td>
                <td>{complaint.description}</td>
                <td>{complaint.priority || "—"}</td>
                <td>
                  {user?.role === "admin" ? (
                    <select
                      value={complaint.status}
                      onChange={(e) => handleStatusChange(complaint._id, e.target.value)}
                      className="status-dropdown"
                    >
                      <option value="Pending">Pending</option>
                      <option value="Escalated to Admin">Escalated to Admin</option>
                      <option value="In Progress">In Progress</option>
                      <option value="Assigned">Assigned</option>
                      <option value="Resolved">Resolved</option>
                    </select>
                  ) : (
                    <span className={`badge ${complaint.status.toLowerCase().replace(" ", "-")}`}>
                      {complaint.status}
                    </span>
                  )}
                </td>
                <td>
                  {(complaint.comments && complaint.comments.length > 0)
                    ? complaint.comments[complaint.comments.length - 1].text
                    : "—"}
                </td>
                <td>
                  <button className="action-btn">👀 View</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
};

export default Complaints;
