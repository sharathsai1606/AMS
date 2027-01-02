import { useState } from "react";
import { Download, Trash2, Upload } from "lucide-react";
import API, { download, errorMessage, toFormData } from "../../api/axios";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import useFetch from "../../hooks/useFetch";
import useDebounce from "../../hooks/useDebounce";
import { Card, DataTable, FormModal, PageHeader, Pagination, SearchInput, Select, useConfirm } from "../ui";
import { date, fileSize } from "../../utils/format";

const CATEGORIES = [["rental_agreement", "Rental agreement"], ["tenant_document", "Tenant document"]];

function UploadDialog({ onClose, onDone }) {
  const { user } = useAuth();
  const toast = useToast();
  const needsChoice = user.role !== "tenant";
  const tenancies = useFetch(needsChoice ? "/tenancies" : null, { status: "active" });
  if (needsChoice && !tenancies.data) return null;

  const options = (tenancies.data?.items || []).map((t) => [t._id, `${[t.property?.block, t.property?.flatNumber].filter(Boolean).join("-")} · ${t.tenant?.name}`]);
  return (
    <FormModal
      title="Upload document"
      submitLabel="Upload"
      onClose={onClose}
      values={{ category: "rental_agreement" }}
      fields={[
        { name: "category", label: "Type", type: "select", options: CATEGORIES },
        { name: "title", label: "Title", placeholder: "Lease agreement 2027" },
        ...(needsChoice ? [{ name: "tenancyId", label: "Share with tenancy", type: "select", full: true, required: user.role === "owner", placeholder: user.role === "admin" ? "Keep private to administrators" : "Choose a tenancy", options }] : []),
        { name: "file", label: "File", type: "file", required: true, full: true, accept: "application/pdf,image/png,image/jpeg,image/webp", hint: "PDF, JPG, PNG or WEBP up to 5 MB" },
      ]}
      onSubmit={async (values) => {
        await API.post("/documents", toFormData(values));
        toast.success("Document uploaded");
        onDone();
        onClose();
      }}
    />
  );
}

export default function Documents() {
  const toast = useToast();
  const confirm = useConfirm();
  const [filters, setFilters] = useState({ search: "", category: "", page: 1 });
  const [uploading, setUploading] = useState(false);
  const search = useDebounce(filters.search);
  const { data, error, loading, reload } = useFetch("/documents", { ...filters, search });
  const set = (key) => (value) => setFilters((f) => ({ ...f, [key]: value, page: 1 }));

  const remove = async (doc) => {
    if (!(await confirm({ title: "Remove document", message: `Remove "${doc.title}"?`, confirmLabel: "Remove", danger: true }))) return;
    try {
      await API.delete(`/documents/${doc._id}`);
      toast.success("Document removed");
      reload();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <>
      <PageHeader
        title="Documents"
        subtitle="Private files, visible only to the people they concern"
        actions={<button type="button" className="btn btn-primary" onClick={() => setUploading(true)}><Upload size={16} /> Upload</button>}
      />
      <Card>
        <div className="toolbar">
          <SearchInput value={filters.search} onChange={set("search")} placeholder="Search documents" />
          <Select label="Type" all="All types" value={filters.category} onChange={set("category")} options={CATEGORIES} />
        </div>
        <DataTable
          rows={data?.items}
          loading={loading}
          error={error}
          onRetry={reload}
          emptyTitle="No documents yet"
          columns={[
            { header: "Title", render: (d) => (<><strong>{d.title || d.originalName}</strong><br /><small className="muted">{d.originalName} · {fileSize(d.size)}</small></>) },
            { header: "Type", render: (d) => CATEGORIES.find(([k]) => k === d.category)?.[1] },
            { header: "Uploaded by", render: (d) => d.uploadedBy?.name || "—" },
            { header: "Date", render: (d) => date(d.createdAt) },
            {
              header: "Actions",
              render: (d) => (
                <div className="actions">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => download(`/documents/${d._id}/download`, d.originalName).catch((e) => toast.error(errorMessage(e)))}><Download size={14} /> Download</button>
                  {d.canDelete && <button type="button" className="icon-btn" onClick={() => remove(d)} aria-label={`Remove ${d.title}`}><Trash2 size={16} /></button>}
                </div>
              ),
            },
          ]}
        />
        <Pagination page={data?.page} pages={data?.pages} total={data?.total} onChange={(page) => setFilters((f) => ({ ...f, page }))} />
      </Card>
      {uploading && <UploadDialog onClose={() => setUploading(false)} onDone={reload} />}
    </>
  );
}
