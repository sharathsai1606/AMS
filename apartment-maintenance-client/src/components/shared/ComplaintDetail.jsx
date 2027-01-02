import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Pencil } from "lucide-react";
import API, { errorMessage } from "../../api/axios";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import useFetch from "../../hooks/useFetch";
import { Badge, Card, ErrorState, Form, PageHeader, Skeleton } from "../ui";
import { complaintsUrl } from "../layout/navigation";
import { date, dateTime } from "../../utils/format";
import Attachments from "./Attachments";
import ResolutionPrompt from "./ResolutionPrompt";
import EditComplaint from "./EditComplaint";
import { STATUSES, awaitsTenant, isOpen } from "./complaintOptions";

function AdminActions({ complaint, onDone }) {
  const toast = useToast();
  const { data } = useFetch("/users/getAll");
  const { features } = useAuth();
  const roles = features.staff ? ["staff", "owner", "admin"] : ["owner", "admin"];
  const assignable = (data || []).filter((u) => u.isActive && roles.includes(u.role));

  const change = async (status) => {
    try {
      await API.put(`/complaints/${complaint._id}/status`, { status });
      toast.success("Status updated");
      onDone();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <Card title="Manage">
      <div className="stack">
        <label className="field">
          <span>Status</span>
          <select value={complaint.status} onChange={(e) => change(e.target.value)}>
            {STATUSES.map((s) => <option key={s}>{s}</option>)}
          </select>
        </label>
        <Form
          columns={1}
          submitLabel="Assign"
          resetOnSuccess
          fields={[{ name: "assigneeId", label: "Assign to", type: "select", required: true, placeholder: "Choose a member", options: assignable.map((u) => [u._id, `${u.name} (${u.role})`]) }]}
          onSubmit={async (values) => {
            await API.put(`/complaints/${complaint._id}/assign`, values);
            toast.success("Complaint assigned");
            onDone();
          }}
        />
      </div>
    </Card>
  );
}

export default function ComplaintDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const [editing, setEditing] = useState(false);
  const { data, error, loading, reload } = useFetch(`/complaints/${id}`);
  const c = data?.complaint;

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!c) return <Skeleton rows={6} />;

  const post = async (url, body, method = "post") => {
    const res = await API[method](url, body);
    toast.success(res.data.message);
    reload();
  };
  const tenant = user.role === "tenant";
  const owner = user.role === "owner";

  return (
    <>
      <Link to={complaintsUrl(user.role)} className="file-chip"><ArrowLeft size={16} /> Back to complaints</Link>
      <PageHeader
        title={c.title}
        subtitle={`${c.complaintNo || "Complaint"} · Flat ${c.flatNumber}`}
        actions={
          <>
            <Badge value={c.priority} />
            <Badge value={c.status} />
            {tenant && isOpen(c) && (
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditing(true)}><Pencil size={14} /> Edit</button>
            )}
          </>
        }
      />
      {tenant && awaitsTenant(c) && (
        <div className="notice">
          <span>The team has this complaint. Let us know once it is sorted out.</span>
          <ResolutionPrompt complaint={c} onDone={reload} />
        </div>
      )}
      <div className="split" aria-busy={loading}>
        <div className="stack">
          <Card title="Details">
            <div className="stack">
              <p className="prose">{c.description}</p>
              <dl className="details">
                <div><dt>Category</dt><dd>{c.category}</dd></div>
                <div><dt>Raised by</dt><dd>{c.raisedBy?.name || "Former resident"}</dd></div>
                <div><dt>Issue date</dt><dd>{date(c.issueDate)}</dd></div>
                <div><dt>Assigned to</dt><dd>{c.assignee?.name || "Not assigned"}</dd></div>
                <div><dt>Resident confirmation</dt><dd>{c.tenantResolution ? (c.tenantResolution === "yes" ? "Confirmed" : "Not resolved") : "—"}</dd></div>
                <div><dt>Last updated</dt><dd>{dateTime(c.updatedAt)}</dd></div>
              </dl>
              <Attachments files={c.attachments} />
            </div>
          </Card>
          <Card title="Comments">
            <ul className="list">
              {c.comments.length === 0 && <li className="muted">No comments yet.</li>}
              {c.comments.map((m) => (
                <li key={m._id}>
                  <div className="grow">
                    <strong>{m.author?.name || "Former user"}</strong> <span className="muted">({m.role})</span>
                    <p className="prose">{m.text}</p>
                  </div>
                  <small className="muted">{dateTime(m.createdAt)}</small>
                </li>
              ))}
            </ul>
            {c.status !== "Closed" && (
              <Form columns={1} submitLabel="Add comment" resetOnSuccess fields={[{ name: "text", label: "Comment", type: "textarea", rows: 2, maxLength: 1000, required: true }]} onSubmit={(v) => post(`/complaints/${id}/comment`, v)} />
            )}
          </Card>
        </div>
        <div className="stack">
          {user.role === "admin" && <AdminActions complaint={c} onDone={reload} />}
          {owner && isOpen(c) && !c.forwardedToAdmin && (
            <Card title="Forward to admin">
              <Form columns={1} submitLabel="Forward to admin" fields={[{ name: "forwardComment", label: "Note for the administrator (optional)", type: "textarea", rows: 2, maxLength: 1000 }]} onSubmit={(v) => post(`/complaints/${id}/forward`, v, "put")} />
            </Card>
          )}
          {user.role === "staff" && c.status === "Assigned" && (
            <Card title="Work">
              <button type="button" className="btn btn-primary" onClick={() => post(`/complaints/${id}/status`, { status: "In Progress" }, "put").catch((e) => toast.error(errorMessage(e)))}>Start work</button>
            </Card>
          )}
          <Card title="History">
            <ul className="list">
              {c.history.length === 0 && <li className="muted">No history recorded.</li>}
              {[...c.history].reverse().map((h) => (
                <li key={h._id}>
                  <div className="grow">{h.action}<br /><small className="muted">{h.by?.name || "System"}</small></div>
                  <small className="muted">{dateTime(h.at)}</small>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      </div>
      {editing && <EditComplaint complaint={c} onClose={() => setEditing(false)} onSaved={reload} />}
    </>
  );
}
