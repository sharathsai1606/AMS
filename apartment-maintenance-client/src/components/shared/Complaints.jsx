import { useState } from "react";
import { Link } from "react-router-dom";
import { Pencil, Plus } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import useFetch from "../../hooks/useFetch";
import useDebounce from "../../hooks/useDebounce";
import { Badge, Card, DataTable, PageHeader, Pagination, SearchInput, Select } from "../ui";
import { complaintsUrl } from "../layout/navigation";
import { date } from "../../utils/format";
import ResolutionPrompt from "./ResolutionPrompt";
import EditComplaint from "./EditComplaint";
import { PRIORITIES, STATUSES, awaitsTenant, isOpen } from "./complaintOptions";

export default function Complaints() {
  const { user } = useAuth();
  const [filters, setFilters] = useState({ status: "", priority: "", search: "", forwarded: "", page: 1 });
  const [editing, setEditing] = useState(null);
  const search = useDebounce(filters.search);
  const { data, error, loading, reload } = useFetch("/complaints", { ...filters, search });
  const set = (key) => (value) => setFilters((f) => ({ ...f, [key]: value, page: 1 }));
  const tenant = user.role === "tenant";

  const columns = [
    { header: "Complaint", render: (c) => (<><Link to={complaintsUrl(user.role, c._id)}><strong>{c.title}</strong></Link><br /><small className="muted">{c.complaintNo || "—"} · {c.category}</small></>) },
    { header: "Flat", key: "flatNumber" },
    ...(tenant ? [] : [{ header: "Raised by", render: (c) => c.raisedBy?.name || "Former resident" }]),
    { header: "Priority", render: (c) => <Badge value={c.priority} /> },
    { header: "Status", render: (c) => <Badge value={c.status} /> },
    { header: "Raised", render: (c) => date(c.issueDate || c.createdAt) },
    ...(tenant
      ? [{
          header: "Actions",
          render: (c) => (
            <div className="actions">
              {isOpen(c) && (
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditing(c)}>
                  <Pencil size={14} /> Edit
                </button>
              )}
              {awaitsTenant(c) && <ResolutionPrompt complaint={c} onDone={reload} />}
              {!isOpen(c) && <span className="muted">—</span>}
            </div>
          ),
        }]
      : [{ header: "Assigned to", render: (c) => c.assignee?.name || "—" }]),
  ];

  return (
    <>
      <PageHeader
        title="Complaints"
        subtitle={{ admin: "All complaints across the apartment", owner: "Complaints about your flats", tenant: "Your complaints and their progress", staff: "Complaints assigned to you" }[user.role]}
        actions={tenant && <Link to="/tenant/raise-complaint" className="btn btn-primary"><Plus size={16} /> Raise complaint</Link>}
      />
      <Card>
        <div className="toolbar">
          <SearchInput value={filters.search} onChange={set("search")} placeholder="Search title or number" />
          <Select label="Status" all="All statuses" value={filters.status} onChange={set("status")} options={STATUSES} />
          <Select label="Priority" all="All priorities" value={filters.priority} onChange={set("priority")} options={PRIORITIES} />
          {user.role === "admin" && (
            <Select label="Source" all="All sources" value={filters.forwarded} onChange={set("forwarded")} options={[["yes", "Forwarded by owners"]]} />
          )}
        </div>
        <DataTable columns={columns} rows={data?.complaints} loading={loading} error={error} onRetry={reload} emptyTitle="No complaints found" />
        <Pagination page={data?.page} pages={data?.pages} total={data?.total} onChange={(page) => setFilters((f) => ({ ...f, page }))} />
      </Card>
      {editing && <EditComplaint complaint={editing} onClose={() => setEditing(null)} onSaved={reload} />}
    </>
  );
}
