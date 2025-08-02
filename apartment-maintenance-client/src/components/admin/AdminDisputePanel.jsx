// import React, { useEffect, useState } from "react";
// import axios from "../../api/axios";
// import "./AdminDisputePanel.css";

// const AdminDisputePanel = () => {
//   const [disputes, setDisputes] = useState([]);
//   const [loading, setLoading] = useState(true);

//   const token = localStorage.getItem("token");

//   useEffect(() => {
//     const fetchAllDisputes = async () => {
//       try {
//         const res = await axios.get("/disputes", {
//           headers: { Authorization: `Bearer ${token}` },
//         });
//         setDisputes(res.data.disputes || []);
//       } catch (err) {
//         console.error("Failed to fetch all disputes", err);
//         alert("❌ Error loading disputes");
//       } finally {
//         setLoading(false);
//       }
//     };

//     fetchAllDisputes();
//   }, []);

//   return (
//     <div className="admin-dispute-panel">
//       <h2>📋 All Raised Disputes</h2>
//       {loading ? (
//         <p>Loading disputes...</p>
//       ) : disputes.length === 0 ? (
//         <p>No disputes found.</p>
//       ) : (
//         <ul className="dispute-list">
//           {disputes.map((d) => (
//             <li key={d._id} className="dispute-card">
//               <h4>
//                 <strong>{d.description}</strong> <span>({d.status})</span>
//               </h4>
//               <p>
//                 <strong>From:</strong> {d.raisedBy?.name || "Unknown"} <br />
//                 <strong>Against:</strong> {d.against?.name || "N/A"} <br />
//                 <strong>Flat:</strong> {d.flatNumber} <br />
//                 <strong>Date:</strong> {new Date(d.createdAt).toLocaleString()}
//               </p>
//             </li>
//           ))}
//         </ul>
//       )}
//     </div>
//   );
// };

// export default AdminDisputePanel;
import React, { useEffect, useState } from "react";
import axios from "../../api/axios";
import "./AdminDisputePanel.css";

const AdminDisputePanel = () => {
  const [disputes, setDisputes] = useState([]);
  const [loading, setLoading] = useState(false);
  const [commentMap, setCommentMap] = useState({});
  const [statusMap, setStatusMap] = useState({});

  const token = localStorage.getItem("token");

  const fetchDisputes = async () => {
    try {
      setLoading(true);
      const res = await axios.get("/disputes", {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      setDisputes(res.data.disputes || []);
    } catch (err) {
      alert("Failed to fetch disputes");
    } finally {
      setLoading(false);
    }
  };

  const handleStatusChange = async (id, newStatus) => {
    try {
      await axios.patch(
        `/disputes/${id}/status`,
        { status: newStatus },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      fetchDisputes();
    } catch (err) {
      alert("Failed to update status");
    }
  };

  const handleAddComment = async (id) => {
    const text = commentMap[id]?.trim();
    if (!text) return;

    try {
      await axios.post(
        `/disputes/${id}/comments`,
        { text },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      setCommentMap((prev) => ({ ...prev, [id]: "" }));
      fetchDisputes();
    } catch (err) {
      alert("Failed to add comment");
    }
  };

  useEffect(() => {
    fetchDisputes();
  }, []);

  return (
    <div className="admin-dispute-panel">
      <h2>🛠️ All Disputes (Admin View)</h2>
      {loading ? (
        <p>Loading disputes...</p>
      ) : disputes.length === 0 ? (
        <p>No disputes found.</p>
      ) : (
        disputes.map((d) => (
          <div key={d._id} className="dispute-card">
            <p>
              <strong>Description:</strong> {d.description}
            </p>
            <p>
              <strong>Status:</strong>{" "}
              <select
                value={statusMap[d._id] || d.status}
                onChange={(e) => handleStatusChange(d._id, e.target.value)}
              >
                <option>Open</option>
                <option>In Review</option>
                <option>Resolved</option>
                <option>Rejected</option>
              </select>
            </p>
            <p>
              <strong>Flat:</strong> {d.flatNumber} <br />
              <strong>Raised By:</strong> {d.raisedBy?.name || "N/A"} <br />
              <strong>Against:</strong> {d.against?.name || "N/A"}
            </p>

            <div className="comment-section">
              <h4>💬 Comments</h4>
              <ul>
                {d.comments?.map((c, i) => (
                  <li key={i}>
                    <strong>{c.role}</strong>: {c.text}
                  </li>
                ))}
              </ul>
              <textarea
                value={commentMap[d._id] || ""}
                onChange={(e) =>
                  setCommentMap({ ...commentMap, [d._id]: e.target.value })
                }
                placeholder="Add a comment..."
              />
              <button onClick={() => handleAddComment(d._id)}>
                Add Comment
              </button>
            </div>
          </div>
        ))
      )}
    </div>
  );
};

export default AdminDisputePanel;
