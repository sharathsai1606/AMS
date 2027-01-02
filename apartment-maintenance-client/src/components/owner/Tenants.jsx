// Tenancy management, used by owners and administrators.
import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import API, { clean, errorMessage } from "../../api/axios";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import useFetch from "../../hooks/useFetch";
import { Badge, Card, DataTable, FormModal, PageHeader, Select, useConfirm } from "../ui";
import { date, inputDate, money } from "../../utils/format";

function AssignTenant({ onClose, onDone }) {
  const toast = useToast();
  const { features } = useAuth();
  const flats = useFetch("/properties", { occupancy: "vacant", active: "yes", limit: 100 });
  const tenants = useFetch("/tenancies/candidates");
  const vacant = (flats.data?.items || []).filter((p) => p.owner);

  if (!flats.data || !tenants.data) return null;
  return (
    <FormModal
      title="Add tenant"
      submitLabel="Assign tenant"
      onClose={onClose}
      values={{ startDate: inputDate(new Date()), dueDay: 5, rent: features.rent ? "" : 0 }}
      fields={[
        { name: "propertyId", label: "Flat", type: "select", required: true, placeholder: vacant.length ? "Choose a vacant flat" : "No vacant flats", options: vacant.map((p) => [p._id, p.label]) },
        { name: "tenantId", label: "Tenant", type: "select", required: true, placeholder: tenants.data.items.length ? "Choose a tenant" : "No eligible tenants", options: tenants.data.items.map((t) => [t._id, `${t.name} (${t.email})`]), hint: "Tenants appear here once they register with this flat number" },
        ...(features.rent
          ? [
              { name: "rent", label: "Monthly rent (₹)", type: "number", min: 0, required: true },
              { name: "dueDay", label: "Rent due day of month", type: "number", min: 1, max: 31, required: true },
            ]
          : []),
        { name: "startDate", label: "Start date", type: "date", required: true },
      ]}
      onSubmit={async (values) => {
        await API.post("/tenancies", clean(features.rent ? values : { ...values, rent: 0 }));
        toast.success("Tenant assigned");
        onDone();
        onClose();
      }}
    />
  );
}

export default function Tenants() {
  const { user, features } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [status, setStatus] = useState("active");
  const [editing, setEditing] = useState(null);
  const [adding, setAdding] = useState(false);
  const { data, error, loading, reload } = useFetch("/tenancies", { status });

  const end = async (t) => {
    const name = t.tenant?.name || "this tenant";
    if (!(await confirm({ title: "End tenancy", message: `End the tenancy of ${name}? Payment history is kept.`, confirmLabel: "End tenancy", danger: true }))) return;
    try {
      await API.post(`/tenancies/${t._id}/end`);
      toast.success("Tenancy ended");
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <>
      <PageHeader
        title="Tenants"
        subtitle={user.role === "admin" ? "Who lives where" : "Your tenants"}
        actions={<button type="button" className="btn btn-primary" onClick={() => setAdding(true)}><Plus size={16} /> Add tenant</button>}
      />
      <Card>
        <div className="toolbar">
          <Select label="Tenancy status" all="All tenancies" value={status} onChange={setStatus} options={[["active", "Active"], ["ended", "Ended"]]} />
        </div>
        <DataTable
          rows={data?.items}
          loading={loading}
          error={error}
          onRetry={reload}
          emptyTitle="No tenancies"
          columns={[
            { header: "Tenant", render: (t) => (<><strong>{t.tenant?.name || "Former resident"}</strong><br /><small className="muted">{t.tenant?.email} {t.tenant?.phone}</small></>) },
            { header: "Flat", render: (t) => [t.property?.block, t.property?.flatNumber].filter(Boolean).join("-") },
            ...(user.role === "admin" ? [{ header: "Owner", render: (t) => t.owner?.name || "—" }] : []),
            ...(features.rent
              ? [
                  { header: "Rent", align: "right", render: (t) => money(t.rent) },
                  { header: "Due day", render: (t) => t.dueDay },
                ]
              : []),
            { header: "Since", render: (t) => date(t.startDate) },
            { header: "Status", render: (t) => <Badge value={t.status === "active" ? "Active" : "Ended"} /> },
            {
              header: "Actions",
              render: (t) =>
                t.status === "active" ? (
                  <div className="actions">
                    {features.rent && <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditing(t)}><Pencil size={14} /> Terms</button>}
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => end(t)}>End</button>
                  </div>
                ) : date(t.endDate),
            },
          ]}
        />
      </Card>
      {adding && <AssignTenant onClose={() => setAdding(false)} onDone={reload} />}
      {editing && (
        <FormModal
          title="Update rent terms"
          values={editing}
          onClose={() => setEditing(null)}
          fields={[
            { name: "rent", label: "Monthly rent (₹)", type: "number", min: 0, required: true },
            { name: "dueDay", label: "Rent due day of month", type: "number", min: 1, max: 31, required: true },
          ]}
          onSubmit={async (values) => {
            await API.patch(`/tenancies/${editing._id}`, values);
            toast.success("Tenancy updated");
            setEditing(null);
            reload();
          }}
        />
      )}
    </>
  );
}
