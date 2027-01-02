import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import API, { clean } from "../../api/axios";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import useFetch from "../../hooks/useFetch";
import useDebounce from "../../hooks/useDebounce";
import { Badge, Card, DataTable, FormModal, PageHeader, Pagination, SearchInput, Select } from "../ui";
import { money } from "../../utils/format";

export default function Properties() {
  const { user, features } = useAuth();
  const toast = useToast();
  const admin = user.role === "admin";
  const [filters, setFilters] = useState({ search: "", occupancy: "", page: 1 });
  const [editing, setEditing] = useState(null);
  const search = useDebounce(filters.search);
  const { data, error, loading, reload } = useFetch("/properties", { ...filters, search });
  const owners = useFetch(admin ? "/users/getAll" : null);
  const set = (key) => (value) => setFilters((f) => ({ ...f, [key]: value, page: 1 }));
  const isNew = editing && !editing._id;

  const rentField = features.rent ? [{ name: "monthlyRent", label: "Monthly rent (₹)", type: "number", min: 0 }] : [];
  const ownerFields = [
    ...rentField,
    { name: "ownerOccupied", label: "I live in this flat (no tenant)", type: "checkbox" },
    { name: "details", label: "Property details", type: "textarea", rows: 3, maxLength: 2000 },
  ];
  const adminFields = [
    { name: "block", label: "Block or building" },
    { name: "flatNumber", label: "Flat number", required: true },
    { name: "floor", label: "Floor", type: "number", min: -5, max: 200 },
    {
      name: "owner", label: "Owner", type: "select", placeholder: "No owner yet",
      options: (owners.data || []).filter((u) => ["owner", "admin"].includes(u.role) && u.isActive).map((u) => [u._id, `${u.name} (${u.email})`]),
    },
    { name: "monthlyMaintenance", label: "Monthly maintenance (₹)", type: "number", min: 0 },
    ...rentField,
    { name: "ownerOccupied", label: "Owner lives in this flat", type: "checkbox" },
    { name: "isActive", label: "Flat is active", type: "checkbox" },
    { name: "details", label: "Property details", type: "textarea", rows: 3, maxLength: 2000 },
  ];

  const save = async (values) => {
    const body = admin ? { ...clean(values), block: values.block, details: values.details, owner: values.owner || null } : clean(values);
    if (isNew) await API.post("/properties", body);
    else await API.put(`/properties/${editing._id}`, body);
    toast.success(isNew ? "Flat added" : "Flat updated");
    setEditing(null);
    reload();
  };

  return (
    <>
      <PageHeader
        title={admin ? "Properties and Flats" : "My Units"}
        subtitle={admin ? "Every flat, its owner and occupancy" : "Flats registered to you"}
        actions={admin && <button type="button" className="btn btn-primary" onClick={() => setEditing({ isActive: true })}><Plus size={16} /> Add flat</button>}
      />
      <Card>
        <div className="toolbar">
          <SearchInput value={filters.search} onChange={set("search")} placeholder="Search flat or block" />
          <Select label="Occupancy" all="All flats" value={filters.occupancy} onChange={set("occupancy")} options={[["occupied", "Occupied"], ["vacant", "Vacant"]]} />
        </div>
        <DataTable
          rows={data?.items}
          loading={loading}
          error={error}
          onRetry={reload}
          emptyTitle="No flats found"
          emptyText={admin ? undefined : "The administrator links flats to your account."}
          columns={[
            { header: "Flat", render: (p) => (<><strong>{p.label}</strong><br /><small className="muted">Floor {p.floor}</small></>) },
            ...(admin ? [{ header: "Owner", render: (p) => p.owner?.name || "—" }] : []),
            { header: "Tenant", render: (p) => p.tenancy?.tenant?.name || (p.ownerOccupied ? "Owner occupied" : "—") },
            { header: "Maintenance", align: "right", render: (p) => (p.monthlyMaintenance ? money(p.monthlyMaintenance) : <span className="muted">Common amount</span>) },
            ...(features.rent ? [{ header: "Rent", align: "right", render: (p) => money(p.tenancy?.rent ?? p.monthlyRent) }] : []),
            { header: "Status", render: (p) => (<div className="actions"><Badge value={p.occupancy} />{!p.isActive && <Badge value="Inactive" />}</div>) },
            { header: "Actions", render: (p) => (<button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditing({ ...p, owner: p.owner?._id || "" })} aria-label={`Edit flat ${p.label}`}><Pencil size={14} /> Edit</button>) },
          ]}
        />
        <Pagination page={data?.page} pages={data?.pages} total={data?.total} onChange={(page) => setFilters((f) => ({ ...f, page }))} />
      </Card>
      {editing && (
        <FormModal
          title={isNew ? "Add flat" : `Edit flat ${editing.label}`}
          values={editing}
          fields={admin ? adminFields : ownerFields}
          onClose={() => setEditing(null)}
          onSubmit={save}
        />
      )}
    </>
  );
}
