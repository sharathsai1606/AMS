import React, { useEffect, useState } from "react";
import axios from "../../api/axios";
import "./Complaint.css";

const CAN_TENANT_EDIT = (status) => status !== "Resolved";
const CAN_TENANT_RESOLVE = (status) => status === "Assigned";

const Complaint = () => {
  const token = localStorage.getItem("token");
  const [complaints, setComplaints] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editRow, setEditRow] = useState(null);
  const [editDraft, setEditDraft] = useState({});
  const [resolutionDraft, setResolutionDraft] = useState({});

  const fetchComplaints = async () => {
    try {
      setLoading(true);
      const res = await axios.get("/complaints", {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = res.data;
      setComplaints(Array.isArray(data) ? data : data.complaints || []);
    } catch (err) {
      console.error("Failed to load complaints:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchComplaints();
  }, []);

  const startEdit = (c) => {
    setEditRow(c._id);
    setEditDraft({
      title: c.title,
      description: c.description,
      priority: c.priority,
    });
  };

  const cancelEdit = () => {
    setEditRow(null);
    setEditDraft({});
  };

  const saveEdit = async (id) => {
    try {
      setSaving(true);
      await axios.patch(
        `/complaints/${id}`,
        { ...editDraft },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      cancelEdit();
      fetchComplaints();
    } catch (e) {
      console.error(e);
      alert("Failed to update complaint");
    } finally {
      setSaving(false);
    }
  };

  const saveTenantResolution = async (id) => {
    const value = resolutionDraft[id];
    if (!value || value === "unset") return;
    try {
      setSaving(true);
      await axios.patch(
        `/complaints/${id}/tenant-resolution`,
        { tenantResolution: value },
        { headers: { Authorization: `Bearer ${token}` } }
      );
      fetchComplaints();
    } catch (e) {
      console.error(e);
      alert("Failed to send resolution");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="complaint-page">
      <div className="complaint-card">
        <h2>📋 My Complaints</h2>
        {loading && <p>Loading...</p>}
        {!loading && complaints.length === 0 && <p>No complaints yet.</p>}
        {!loading && complaints.length > 0 && (
          <table className="complaints-table">
            <thead>
              <tr>
                <th>S.No.</th>
                <th>Title</th>
                <th>Description</th>
                <th>Priority</th>
                <th>Issue Date</th>
                <th>Status</th>
                <th>Tenant Resolved?</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {complaints.map((c, idx) => {
                const isEditing = editRow === c._id;
                const canEdit = CAN_TENANT_EDIT(c.status);
                const canResolve = CAN_TENANT_RESOLVE(c.status);

                return (
                  <tr key={c._id || idx}>
                    <td>{idx + 1}</td>
                    <td>
                      {isEditing ? (
                        <input
                          value={editDraft.title}
                          onChange={(e) =>
                            setEditDraft((d) => ({
                              ...d,
                              title: e.target.value,
                            }))
                          }
                        />
                      ) : (
                        c.title
                      )}
                    </td>
                    <td>
                      {isEditing ? (
                        <textarea
                          value={editDraft.description}
                          onChange={(e) =>
                            setEditDraft((d) => ({
                              ...d,
                              description: e.target.value,
                            }))
                          }
                        />
                      ) : (
                        c.description
                      )}
                    </td>
                    <td>
                      {isEditing ? (
                        <select
                          value={editDraft.priority}
                          onChange={(e) =>
                            setEditDraft((d) => ({
                              ...d,
                              priority: e.target.value,
                            }))
                          }
                        >
                          <option value="Low">Low</option>
                          <option value="Medium">Medium</option>
                          <option value="High">High</option>
                        </select>
                      ) : (
                        c.priority
                      )}
                    </td>
                    <td>{c.issueDate?.split("T")[0]}</td>
                    <td>{c.status}</td>
                    <td>
                      {canResolve ? (
                        <>
                          <select
                            value={
                              resolutionDraft[c._id] ??
                              c.tenantResolution ??
                              "unset"
                            }
                            onChange={(e) =>
                              setResolutionDraft((d) => ({
                                ...d,
                                [c._id]: e.target.value,
                              }))
                            }
                          >
                            <option value="unset">-- select --</option>
                            <option value="yes">Yes</option>
                            <option value="no">No</option>
                          </select>
                          <button
                            className="btn-primary"
                            onClick={() => saveTenantResolution(c._id)}
                            disabled={saving}
                          >
                            Save
                          </button>
                        </>
                      ) : (
                        c.tenantResolution || "—"
                      )}
                    </td>
                    <td>
                      {isEditing ? (
                        <>
                          <button
                            className="btn-primary"
                            onClick={() => saveEdit(c._id)}
                            disabled={saving}
                          >
                            Save
                          </button>
                          <button
                            className="btn-secondary"
                            onClick={cancelEdit}
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <button
                          className="btn-secondary"
                          onClick={() => startEdit(c)}
                          disabled={!canEdit}
                        >
                          ✏ Edit
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
};

export default Complaint;
