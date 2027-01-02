import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Plus } from "lucide-react";
import API, { toFormData } from "../../api/axios";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import useFetch from "../../hooks/useFetch";
import useDebounce from "../../hooks/useDebounce";
import { Badge, Card, DataTable, FormModal, PageHeader, Pagination, SearchInput, Select } from "../ui";
import { requestsUrl } from "../layout/navigation";
import { date } from "../../utils/format";
import { CATEGORIES, PRIORITIES, STATUSES } from "./requestOptions";

export default function MaintenanceRequests({ assignedToMe }) {
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [filters, setFilters] = useState({ status: "", category: "", priority: "", overdue: "", search: "", page: 1 });
  const [creating, setCreating] = useState(false);
  const search = useDebounce(filters.search);
  const { data, error, loading, reload } = useFetch("/maintenance-requests", { ...filters, search, assignee: assignedToMe ? user.id : "" });
  const set = (key) => (value) => setFilters((f) => ({ ...f, [key]: value, page: 1 }));
  const resident = ["owner", "tenant"].includes(user.role) && !assignedToMe;
  // An owner may have several flats and has to say which one needs work.
  const flats = useFetch(resident && user.role === "owner" ? "/properties" : null, { active: "yes", limit: 100 });
  const flatOptions = (flats.data?.items || []).map((p) => [p._id, p.label]);
  const title = assignedToMe ? "Assigned Maintenance" : user.role === "staff" ? "Assigned Work" : "Maintenance Requests";

  return (
    <>
      <PageHeader
        title={title}
        subtitle="Repairs and services, tracked from submission to closure"
        actions={resident && <button type="button" className="btn btn-primary" onClick={() => setCreating(true)}><Plus size={16} /> New request</button>}
      />
      <Card>
        <div className="toolbar">
          <SearchInput value={filters.search} onChange={set("search")} placeholder="Search title, number or flat" />
          <Select label="Status" all="All statuses" value={filters.status} onChange={set("status")} options={STATUSES} />
          <Select label="Category" all="All categories" value={filters.category} onChange={set("category")} options={CATEGORIES} />
          <Select label="Priority" all="All priorities" value={filters.priority} onChange={set("priority")} options={PRIORITIES} />
          <Select label="SLA" all="Any due date" value={filters.overdue} onChange={set("overdue")} options={[["yes", "Overdue only"]]} />
        </div>
        <DataTable
          rows={data?.items}
          loading={loading}
          error={error}
          onRetry={reload}
          emptyTitle="No maintenance requests"
          emptyText={resident ? "Use “New request” when something needs fixing." : undefined}
          columns={[
            { header: "Request", render: (r) => (<><Link to={requestsUrl(user.role, r._id)}><strong>{r.title}</strong></Link><br /><small className="muted">{r.requestNo} · {r.category}</small></>) },
            { header: "Flat", key: "flatNumber" },
            { header: "Priority", render: (r) => <Badge value={r.priority} /> },
            { header: "Status", render: (r) => <div className="actions"><Badge value={r.status} />{r.overdue && <Badge value="Overdue" />}</div> },
            { header: "Assigned to", render: (r) => r.assignee?.name || "—" },
            { header: "Due by", render: (r) => date(r.expectedResolutionAt) },
          ]}
        />
        <Pagination page={data?.page} pages={data?.pages} total={data?.total} onChange={(page) => setFilters((f) => ({ ...f, page }))} />
      </Card>
      {creating && (user.role !== "owner" || flats.data) && (
        <FormModal
          title="New maintenance request"
          submitLabel="Submit request"
          onClose={() => setCreating(false)}
          values={{ priority: "Medium" }}
          fields={[
            ...(flatOptions.length > 1 ? [{ name: "propertyId", label: "Flat", type: "select", required: true, full: true, placeholder: "Choose a flat", options: flatOptions }] : []),
            { name: "category", label: "Category", type: "select", required: true, placeholder: "Choose a category", options: CATEGORIES },
            { name: "priority", label: "Priority", type: "select", options: PRIORITIES },
            { name: "title", label: "Title", required: true, full: true },
            { name: "description", label: "Description", type: "textarea", required: true },
            { name: "preferredVisitTime", label: "Preferred visit time", placeholder: "Weekdays after 6 pm", full: true },
            { name: "images", label: "Photos (up to 5)", type: "file", multiple: true, accept: "image/png,image/jpeg,image/webp", full: true },
          ]}
          onSubmit={async (values) => {
            const res = await API.post("/maintenance-requests", toFormData(values));
            toast.success(res.data.message);
            navigate(requestsUrl(user.role, res.data.request._id));
          }}
        />
      )}
    </>
  );
}
