import { useState } from "react";
import { Download, Paperclip, Pencil, Plus } from "lucide-react";
import API, { clean, download, errorMessage, toFormData } from "../../api/axios";
import { useToast } from "../../context/ToastContext";
import useFetch from "../../hooks/useFetch";
import useDebounce from "../../hooks/useDebounce";
import { Card, DataTable, FormModal, PageHeader, Pagination, SearchInput, Select, StatCard } from "../ui";
import { CategoryChart, SeriesChart } from "../ui/Charts";
import { date, inputDate, money } from "../../utils/format";

const CATEGORIES = ["Electricity", "Water", "Security", "Housekeeping", "Lift maintenance", "Repairs", "Staff salaries", "Common area expenses", "Other"];
const METHODS = ["Bank transfer", "UPI", "Cash", "Cheque", "Card", "Other"];
const monthName = (period) => new Date(`${period}-01T00:00:00Z`).toLocaleString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });

export default function Expenses() {
  const toast = useToast();
  const [filters, setFilters] = useState({ search: "", category: "", from: "", to: "", page: 1 });
  const [editing, setEditing] = useState(null);
  const [voiding, setVoiding] = useState(null);
  const search = useDebounce(filters.search);
  const params = { ...filters, search };
  const { data, error, loading, reload } = useFetch("/expenses", params);
  const set = (key) => (value) => setFilters((f) => ({ ...f, [key]: value, page: 1 }));
  const save = (url, name, query) => download(url, name, query).catch((e) => toast.error(errorMessage(e)));
  const isNew = editing && !editing._id;

  return (
    <>
      <PageHeader
        title="Expenses"
        subtitle="Apartment running costs"
        actions={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => { const { page: _page, ...query } = params; save("/expenses/export", "expenses-report.csv", clean(query)); }}><Download size={16} /> Export CSV</button>
            <button type="button" className="btn btn-primary" onClick={() => setEditing({ expenseDate: inputDate(new Date()), paymentMethod: "Bank transfer" })}><Plus size={16} /> Record expense</button>
          </>
        }
      />
      <div className="stats">
        <StatCard label="Total for these filters" value={data && money(data.totalAmount)} hint={data && `${data.total} entries`} />
      </div>
      {data && (
        <div className="grid">
          <SeriesChart title="Monthly expenses" data={data.byMonth.slice(-12).map((m) => ({ label: monthName(m.period), amount: m.amount }))} currency series={[{ key: "amount", label: "Expenses" }]} />
          <CategoryChart title="By category" currency data={data.byCategory.map((c) => ({ name: c.category, value: c.amount })).sort((a, b) => b.value - a.value)} />
        </div>
      )}
      <Card>
        <div className="toolbar">
          <SearchInput value={filters.search} onChange={set("search")} placeholder="Title, vendor or reference" />
          <Select label="Category" all="All categories" value={filters.category} onChange={set("category")} options={CATEGORIES} />
          <input type="date" value={filters.from} onChange={(e) => set("from")(e.target.value)} aria-label="From date" />
          <input type="date" value={filters.to} onChange={(e) => set("to")(e.target.value)} aria-label="To date" />
        </div>
        <DataTable
          rows={data?.items}
          loading={loading}
          error={error}
          onRetry={reload}
          emptyTitle="No expenses recorded"
          columns={[
            { header: "Date", render: (e) => date(e.expenseDate) },
            { header: "Expense", render: (e) => (<><strong>{e.title}</strong><br /><small className="muted">{e.vendor}</small></>) },
            { header: "Category", key: "category" },
            { header: "Amount", align: "right", render: (e) => money(e.amount) },
            { header: "Payment", render: (e) => <>{e.paymentMethod}<br /><small className="muted">{e.reference}</small></> },
            { header: "Receipt", render: (e) => (e.receipt ? <button type="button" className="icon-btn" aria-label={`Download receipt for ${e.title}`} onClick={() => save(`/documents/${e.receipt._id}/download`, e.receipt.originalName)}><Paperclip size={16} /></button> : "—") },
            {
              header: "Actions",
              render: (e) => (
                <div className="actions">
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditing({ ...e, expenseDate: inputDate(e.expenseDate), receipt: undefined })}><Pencil size={14} /> Edit</button>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setVoiding(e)}>Void</button>
                </div>
              ),
            },
          ]}
        />
        <Pagination page={data?.page} pages={data?.pages} total={data?.total} onChange={(page) => setFilters((f) => ({ ...f, page }))} />
      </Card>
      {editing && (
        <FormModal
          title={isNew ? "Record expense" : "Edit expense"}
          values={editing}
          onClose={() => setEditing(null)}
          fields={[
            { name: "title", label: "Title", required: true, full: true },
            { name: "category", label: "Category", type: "select", required: true, placeholder: "Choose a category", options: CATEGORIES },
            { name: "amount", label: "Amount (₹)", type: "number", min: 0.01, step: "0.01", required: true },
            { name: "expenseDate", label: "Expense date", type: "date", required: true, max: inputDate(new Date()) },
            { name: "vendor", label: "Vendor" },
            { name: "paymentMethod", label: "Payment method", type: "select", options: METHODS },
            { name: "reference", label: "Reference number" },
            { name: "description", label: "Description", type: "textarea", rows: 2, maxLength: 2000 },
            { name: "receipt", label: "Invoice or receipt", type: "file", full: true, accept: "application/pdf,image/png,image/jpeg,image/webp" },
          ]}
          onSubmit={async ({ title, category, amount, expenseDate, vendor, paymentMethod, reference, description, receipt }) => {
            const body = toFormData({ title, category, amount, expenseDate, vendor, paymentMethod, reference, description, receipt });
            const res = isNew ? await API.post("/expenses", body) : await API.put(`/expenses/${editing._id}`, body);
            toast.success(["Expense saved", res.data.note].filter(Boolean).join(". "));
            setEditing(null);
            reload();
          }}
        />
      )}
      {voiding && (
        <FormModal
          title={`Void "${voiding.title}"`}
          submitLabel="Void expense"
          onClose={() => setVoiding(null)}
          fields={[{ name: "reason", label: "Reason", type: "textarea", rows: 2, maxLength: 300, required: true }]}
          onSubmit={async (values) => {
            await API.delete(`/expenses/${voiding._id}`, { data: values });
            toast.success("Expense voided");
            setVoiding(null);
            reload();
          }}
        />
      )}
    </>
  );
}
