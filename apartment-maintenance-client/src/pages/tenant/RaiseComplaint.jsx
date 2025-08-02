import React, { useState, useEffect } from "react";
import axios from "../../api/axios";
import "./RaiseComplaint.css"; // Optional styling

const RaiseComplaintForm = () => {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [image, setImage] = useState(null);
  const [flatNumber, setFlatNumber] = useState("");
  const [issueDate, setIssueDate] = useState("");
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(false);
  const [priority, setPriority] = useState("Low");

  const token = localStorage.getItem("token");
  const [user, setUser] = useState(null);

  useEffect(() => {
    // Fetch user from localStorage
    const userData = localStorage.getItem("user");

    if (userData) {
      const parsedUser = JSON.parse(userData);
      setUser(parsedUser);
      if (parsedUser.flatNumber) {
        setFlatNumber(parsedUser.flatNumber);
      }
    }
  }, []);
  console.log(user);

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
    }
  };

  useEffect(() => {
    fetchComplaints();
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();

    // Basic validation
    if (!title.trim() || !description.trim() || !flatNumber || !issueDate) {
      alert("Please fill in all required fields.");
      return;
    }

    setLoading(true);

    const formData = new FormData();
    formData.append("title", title);
    formData.append("description", description);
    formData.append("flatNumber", flatNumber);
    formData.append("issueDate", new Date(issueDate).toISOString());
    formData.append("priority", priority);
    if (image) formData.append("image", image);

    console.log("Submitting complaint with data:");
    for (let [key, value] of formData.entries()) {
      console.log(`${key}: ${value}`);
    }

    try {
      const res = await axios.post("/complaints/raise", formData, {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "multipart/form-data",
        },
      });

      console.log("Complaint created:", res.data);
      // Reset form
      setTitle("");
      setDescription("");
      setIssueDate("");
      setImage(null);
      setPriority("Low");
      fetchComplaints(); // refresh complaints list
    } catch (error) {
      console.error(
        "Error submitting complaint:",
        error.response?.data || error.message
      );
      alert("Failed to submit complaint");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="complaint-container">
      <div className="form-card">
        <h2 className="form-title">🔧 Raise a Maintenance Complaint</h2>
        <form
          onSubmit={handleSubmit}
          encType="multipart/form-data"
          className="complaint-form"
        >
          <div className="form-group">
            <label>📄 Complaint Title:</label>
            <input
              type="text"
              value={title}
              required
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Leaking tap, broken light..."
            />
          </div>

          <div className="form-group">
            <label>📝 Description:</label>
            <textarea
              value={description}
              required
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the issue in detail"
            />
          </div>

          <div className="form-group">
            <label>🏠 Block/Flat Number:</label>
            <input
              type="text"
              value={flatNumber}
              readOnly
              disabled
              placeholder="Flat number (auto-filled)"
            />
          </div>

          <div className="form-group">
            <label>📅 Date of Issue:</label>
            <input
              type="date"
              value={issueDate}
              required
              onChange={(e) => setIssueDate(e.target.value)}
            />
          </div>

          <div className="form-group">
            <label>📁 Upload Image (optional):</label>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => setImage(e.target.files[0])}
            />
          </div>

          <div className="form-group">
            <label htmlFor="priority">🎯 Priority Level:</label>
            <select
              id="priority"
              name="priority"
              value={priority}
              onChange={(e) => setPriority(e.target.value)}
              required
            >
              <option value="Low">Low</option>
              <option value="Medium">Medium</option>
              <option value="High">High</option>
            </select>
          </div>

          <button type="submit" className="submit-btn">
            {loading ? "Submitting..." : "Submit Complaint"}
          </button>
        </form>
      </div>

      <div className="complaint-history">
        <h3>Your Past Complaints</h3>
        {Array.isArray(complaints) && complaints.length === 0 ? (
          <p>No complaints raised yet.</p>
        ) : (
          <ul>
            {complaints.map((comp, index) => (
              <li key={comp._id || index} className="complaint-entry">
                <span className="status-dot yellow" />
                <strong>{comp.title}</strong> ({comp.status || "In Progress"})
                <br />
                <small>
                  Raised By: {user?.name || "N/A"} <br />
                  Flat: {comp.flatNumber || "N/A"} | Issue Date:{" "}
                  {comp.issueDate || "N/A"}
                </small>
                <p>{comp.description}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
};

export default RaiseComplaintForm;
