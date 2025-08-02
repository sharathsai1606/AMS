import React, { useEffect, useState } from "react";
import API from "../../api/axios";

const MyComplaints = () => {
  const [complaints, setComplaints] = useState([]);
  const [comments, setComments] = useState({});
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchComplaints = async () => {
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
        setComplaints(res.data.complaints || []);
      } catch (error) {
        console.error("Failed to fetch complaints:", error);
      } finally {
        setLoading(false);
      }
    };

    fetchComplaints();
  }, []);

  const handleForward = async (key, complaintId) => {
    try {
      await API.put(`/complaints/${complaintId}/forward`, {
        forwardComment: comments[key] || "",
      });
      alert("Complaint forwarded to admin!");
    } catch (error) {
      console.error("Failed to forward complaint:", error);
      alert("Error forwarding complaint.");
    }
  };

  if (loading) return <p>Loading complaints...</p>;

  return (
    <div className="complaints-wrapper">
      <style>{`
        .complaints-wrapper {
          width: 100%;
          margin-top: 20px;
        }

        .grid-container {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(260px, auto));
          gap: 38px;
          justify-content: start;
        }

        .complaint-card {
          background-color: #f9f9f9;
          padding: 16px;
          border-radius: 10px;
          box-shadow: 0 1px 4px rgba(0, 0, 0, 0.1);
          width: 100%;
          max-width: 250px;

          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
        }

        .complaint-card textarea {
          width: 90%;
          margin-top: 10px;
          padding: 8px;
          resize: none;
          font-family: inherit;
          border: 1px solid #ccc;
          border-radius: 4px;
        }

        .forward-btn {
          margin-top: 10px;
          padding: 6px 12px;
          background-color: #007bff;
          color: white;
          border: none;
          border-radius: 4px;
          cursor: pointer;
          width: 90%;
          text-align: center;
        }

        .forward-btn:hover {
          background-color: #0056b3;
        }
      `}</style>

      {complaints.length === 0 ? (
        <p>No complaints found</p>
      ) : (
        <div className="grid-container">
          {complaints.map((complaint, index) => {
            const key = `${complaint.flat}-${complaint.title}-${index}`;
            // const key = `${complaint._id}`;
            return (
              <div className="complaint-card" key={key}>
                <p>
                  <strong>Flat</strong> - {complaint.title} ({complaint.status})
                </p>
                <p>{complaint.description}</p>
                <textarea
                  placeholder="Optional comment to admin..."
                  rows={3}
                  value={comments[key] || ""}
                  onChange={(e) =>
                    setComments({
                      ...comments,
                      [key]: e.target.value,
                    })
                  }
                />
                <button
                  className="forward-btn"
                  onClick={() => handleForward(key, complaint.id)}
                >
                  🚀 Forward to Admin
                </button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export default MyComplaints;
