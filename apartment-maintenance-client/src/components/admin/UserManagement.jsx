import { useState } from "react";
import { Pencil, Plus } from "lucide-react";
import API, { errorMessage } from "../../api/axios";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import useFetch from "../../hooks/useFetch";
import useDebounce from "../../hooks/useDebounce";
import { Badge, Card, DataTable, FormModal, PageHeader, Pagination, SearchInput, Select, useConfirm } from "../ui";
import { titleCase } from "../../utils/format";

const ALL_ROLES = ["tenant", "owner", "staff", "admin"];

/** Used for "User Management" and, with `role` preset, the Owners page. */
export default function UserManagement({ role: fixedRole, title = "User Management" }) {
  const { user: me, features } = useAuth();
  const ROLES = ALL_ROLES.filter((r) => r !== "staff" || features.staff).map((r) => [r, titleCase(r)]);
  const toast = useToast();
  const confirm = useConfirm();
  const [filters, setFilters] = useState({ search: "", role: "", flat: "", status: "", verified: "", page: 1 });
  const [editing, setEditing] = useState(null);
  const search = useDebounce(filters.search);
  const flat = useDebounce(filters.flat);
  const { data, error, loading, reload } = useFetch("/users", { ...filters, search, flat, role: fixedRole || filters.role });
  const set = (key) => (value) => setFilters((f) => ({ ...f, [key]: value, page: 1 }));

  const toggle = async (u) => {
    const deactivate = u.isActive;
    if (deactivate && !(await confirm({ title: "Deactivate account", message: `${u.name} will be signed out and unable to log in. Their records are kept.`, confirmLabel: "Deactivate", danger: true }))) return;
    try {
      const res = await API.patch(`/users/${u._id}/status`, { isActive: !u.isActive });
      toast.success(res.data.message);
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  const isNew = editing && !editing._id;

  return (
    <>
      <PageHeader
        title={title}
        subtitle={fixedRole ? "Owner accounts. Link flats from Properties and Flats." : "Accounts, roles and access"}
        actions={<button type="button" className="btn btn-primary" onClick={() => setEditing({ role: fixedRole || "tenant" })}><Plus size={16} /> Add user</button>}
      />
      <Card>
        <div className="toolbar">
          <SearchInput value={filters.search} onChange={set("search")} placeholder="Search name, email or phone" />
          {!fixedRole && <Select label="Role" all="All roles" value={filters.role} onChange={set("role")} options={ROLES} />}
          <input value={filters.flat} onChange={(e) => set("flat")(e.target.value)} placeholder="Flat number" aria-label="Filter by flat number" />
          <Select label="Account status" all="Active and inactive" value={filters.status} onChange={set("status")} options={[["active", "Active"], ["inactive", "Inactive"]]} />
          <Select label="Verification" all="Any verification" value={filters.verified} onChange={set("verified")} options={[["yes", "Verified"], ["no", "Unverified"]]} />
        </div>
        <DataTable
          rows={data?.items}
          loading={loading}
          error={error}
          onRetry={reload}
          emptyTitle="No users found"
          columns={[
            { header: "Name", render: (u) => (<><strong>{u.name}</strong><br /><small className="muted">{u.email}</small></>) },
            { header: "Phone", key: "phone" },
            { header: "Flat", render: (u) => u.flatNumber || "—" },
            { header: "Role", render: (u) => <>{titleCase(u.role)}{u.specialization && <><br /><small className="muted">{u.specialization}</small></>}</> },
            { header: "Verification", render: (u) => <Badge value={u.isVerified ? "Verified" : "Unverified"} /> },
            { header: "Account", render: (u) => <Badge value={u.isActive ? "Active" : "Inactive"} /> },
            {
              header: "Actions",
              render: (u) => (
                <div className="actions">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditing(u)} aria-label={`Edit ${u.name}`}><Pencil size={14} /> Edit</button>
                  {u._id !== me.id && (
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => toggle(u)}>{u.isActive ? "Deactivate" : "Activate"}</button>
                  )}
                </div>
              ),
            },
          ]}
        />
        <Pagination page={data?.page} pages={data?.pages} total={data?.total} onChange={(page) => setFilters((f) => ({ ...f, page }))} />
      </Card>
      {editing && (
        <FormModal
          title={isNew ? "Add user" : `Edit ${editing.name}`}
          submitLabel={isNew ? "Add and send invite" : "Save changes"}
          onClose={() => setEditing(null)}
          values={editing}
          fields={[
            { name: "name", label: "Full name", required: true },
            { name: "email", label: "Email", type: "email", required: true },
            { name: "phone", label: "Phone", type: "tel", required: true },
            { name: "role", label: "Role", type: "select", options: ROLES, disabled: editing._id === me.id },
            { name: "flatNumber", label: "Flat label", hint: "Replaced automatically once a flat is linked" },
            ...(features.staff ? [{ name: "specialization", label: "Staff specialisation", hint: "For maintenance staff" }] : []),
          ]}
          onSubmit={async ({ role, ...values }) => {
            const body = editing._id === me.id ? values : { ...values, role };
            const res = isNew ? await API.post("/users", body) : await API.put(`/users/${editing._id}`, body);
            toast.success(isNew ? res.data.message : "User updated");
            setEditing(null);
            reload();
          }}
        />
      )}
    </>
  );
}
