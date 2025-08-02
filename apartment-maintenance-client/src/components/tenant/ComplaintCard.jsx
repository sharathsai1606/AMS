import React, { useEffect, useState } from "react";
import axios from "../../api/axios";
import { format } from 'date-fns';

const ComplaintCard = () => {
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(true);

  const token = localStorage.getItem("token");

  useEffect(() => {
    const fetchComplaints = async () => {
      try {
        const res = await axios.get("/complaints", {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        });

        const data = res.data;
        if (Array.isArray(data)) {
          setComplaints(data);
        } else if (Array.isArray(data.complaints)) {
          setComplaints(data.complaints);
        } else {
          setComplaints([]);
        }
      } catch (err) {
        console.error("Error fetching complaints:", err);
      } finally {
        setLoading(false);
      }
    };

    fetchComplaints();
  }, []);

  if (loading) return <p>Loading complaints...</p>;

  return (
    <ul style={{ listStyleType: "none", paddingLeft: 0 }}>
      {complaints.length === 0 ? (
        <li>No complaints yet</li>
      ) : (
        complaints.slice(0, 3).map((c, index) => (
          <li key={c._id || index}>
            <strong>{c.title}</strong> ({c.status || "Pending"})
            <br />
            <small>
              Raised on: {c.createdAt ? format(new Date(c.createdAt), 'PPP') : 'N/A'}
            </small>
          </li>
        ))
      )}
    </ul>
  );
};

export default ComplaintCard;
