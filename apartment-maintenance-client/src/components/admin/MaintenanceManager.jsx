import { useState } from "react";
import { Check, Download, Pencil, Plus } from "lucide-react";
import API, { clean, download, errorMessage } from "../../api/axios";
import { useToast } from "../../context/ToastContext";
import useFetch from "../../hooks/useFetch";
import { Badge, Card, DataTable, Form, FormModal, Modal, PageHeader, SearchInput, Select, StatCard } from "../ui";
import useDebounce from "../../hooks/useDebounce";
import { date, inputDate, money, methodName } from "../../utils/format";

export default function MaintenanceManager() {
  const toast = useToast();
  const [filters, setFilters] = useState({ period: "", status: "", flat: "", ownerId: "" });
  const [paying, setPaying] = useState(null);
  const [adjusting, setAdjusting] = useState(null);
  const [history, setHistory] = useState(null);
  const [undoing, setUndoing] = useState(null);
  const [dialog, setDialog] = useState("");
  const flat = useDebounce(filters.flat);
  const params = { ...filters, flat };
  const records = useFetch("/maintenance-records", params);
  const summary = useFetch("/maintenance-records/summary", params);
  const owners = useFetch("/users/getAll");
  const settings = useFetch("/settings");
  const schedules = useFetch("/maintenance-schedules");
  const set = (key) => (value) => setFilters((f) => ({ ...f, [key]: value }));
  const reload = () => {
    records.reload();
    summary.reload();
    schedules.reload();
  };
  const common = settings.data?.settings.defaultMaintenanceAmount || "";
  const done = (message) => {
    toast.success(message);
    setDialog("");
    setAdjusting(null);
    setUndoing(null);
    setHistory(null);
    reload();
  };
  const s = summary.data;

  return (
    <>
      <PageHeader
        title="Maintenance Fees"
        subtitle="Monthly charges raised to flat owners"
        actions={
          <button type="button" className="btn btn-secondary" onClick={() => download("/maintenance-records/export", "maintenance-report.csv", clean(params)).catch((e) => toast.error(errorMessage(e)))}>
            <Download size={16} /> Export CSV
          </button>
        }
      />
      <div className="stats">
        <StatCard label="Billed" value={s && money(s.total)} />
        <StatCard label="Collected" value={s && money(s.paid)} hint={s && `${s.paidCount} records`} />
        <StatCard label="Outstanding" value={s && money(s.outstanding)} hint={s && `${s.unpaidCount} records`} />
      </div>
      <Card
        title="Monthly amount for every flat"
        actions={
          <>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDialog("default")}><Pencil size={14} /> Change monthly amount</button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDialog("billed")} disabled={!schedules.data?.items.length}>Change a month already billed</button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDialog("special")}><Plus size={14} /> One-off collection</button>
          </>
        }
      >
        <p>{common ? <><strong>{money(common)}</strong> per flat per month.</> : <span className="muted">Not set yet.</span>}</p>
      </Card>
      <Card title="Generate monthly charges">
        {settings.data && (
          <Form
            key={common}
            columns={4}
            submitLabel="Generate records"
            values={{ month: inputDate(new Date()).slice(0, 7), amount: settings.data.settings.defaultMaintenanceAmount || "" }}
            fields={[
              { name: "month", label: "Month", type: "month", required: true },
              { name: "amount", label: "Amount (₹)", type: "number", min: 1, required: true },
              { name: "dueDate", label: "Due date", type: "date", required: true },
              { name: "useFlatAmounts", label: "Use each flat's own maintenance amount where one is set", type: "checkbox" },
            ]}
            onSubmit={async (values) => {
              const res = await API.post("/maintenance-schedules/generate", values);
              toast.success(res.data.message);
              reload();
            }}
          />
        )}
      </Card>
      <Card title="Records">
        <div className="toolbar">
          <SearchInput value={filters.flat} onChange={set("flat")} placeholder="Flat number" />
          <input type="month" value={filters.period} onChange={(e) => set("period")(e.target.value)} aria-label="Month" />
          <Select label="Owner" all="All owners" value={filters.ownerId} onChange={set("ownerId")} options={(owners.data || []).filter((u) => u.role === "owner" || u.role === "admin").map((u) => [u._id, u.name])} />
          <Select label="Payment status" all="Paid and unpaid" value={filters.status} onChange={set("status")} options={[["paid", "Paid"], ["unpaid", "Unpaid"]]} />
        </div>
        <DataTable
          rows={records.data}
          loading={records.loading}
          error={records.error}
          onRetry={reload}
          emptyTitle="No maintenance records"
          columns={[
            { header: "Month", render: (r) => r.scheduleId?.month || "—" },
            { header: "Flat", render: (r) => <span className="nowrap">{r.flatNumber}</span> },
            { header: "Owner", key: "ownerName" },
            {
              header: "Amount",
              align: "right",
              render: (r) => (<>{money(r.amount)}{r.adjustments.length > 0 && <><br /><small className="muted">{r.adjustments.at(-1).reason}</small></>}</>),
            },
            { header: "Paid", align: "right", render: (r) => money(r.paidAmount) },
            { header: "Due date", render: (r) => date(r.scheduleId?.dueDate) },
            { header: "Status", render: (r) => <Badge value={r.status} /> },
            { header: "Paid on", render: (r) => (r.paidDate ? <>{date(r.paidDate)}<br /><small className="muted">{r.paymentReference}</small></> : "—") },
            {
              header: "Actions",
              render: (r) => (
                <div className="actions">
                  {r.balance > 0 && <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPaying(r)}><Check size={14} /> Mark paid</button>}
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => setAdjusting(r)} aria-label={`Adjust charge for flat ${r.flatNumber}`}>Adjust</button>
                  {r.payments.length > 0 && <button type="button" className="btn btn-secondary btn-sm" onClick={() => setHistory(r)}>History</button>}
                </div>
              ),
            },
          ]}
        />
      </Card>
      {paying && (
        <FormModal
          title={`Record payment · flat ${paying.flatNumber}`}
          submitLabel="Mark as paid"
          onClose={() => setPaying(null)}
          values={{ amount: paying.balance, paymentDate: inputDate(new Date()), method: "upi" }}
          fields={[
            { name: "amount", label: "Amount received (₹)", type: "number", min: 0.01, max: paying.balance, step: "0.01", required: true, hint: "Enter less for a part payment" },
            { name: "paymentDate", label: "Payment date", type: "date", required: true, max: inputDate(new Date()) },
            { name: "method", label: "Method", type: "select", options: ["upi", "cash", "bank transfer", "cheque"].map((m) => [m, methodName(m)]) },
            { name: "reference", label: "Reference number", full: true },
          ]}
          onSubmit={async (values) => {
            const res = await API.put(`/maintenance-records/${paying._id}/mark-paid`, clean(values));
            toast.success(["Payment recorded", res.data.note].filter(Boolean).join(". "));
            setPaying(null);
            reload();
          }}
        />
      )}
      {adjusting && (
        <FormModal
          title={`Adjust charge · flat ${adjusting.flatNumber}`}
          onClose={() => setAdjusting(null)}
          values={{ amount: adjusting.amount }}
          fields={[
            { name: "amount", label: "New amount (₹)", type: "number", min: 0, step: "0.01", required: true, hint: "Enter 0 to waive it" },
            { name: "reason", label: "Reason", required: true, full: true },
          ]}
          onSubmit={async (values) => {
            await API.put(`/maintenance-records/${adjusting._id}/amount`, values);
            done("Charge updated");
          }}
        />
      )}
      {history && !undoing && (
        <Modal title={`Payments · flat ${history.flatNumber}, ${history.scheduleId?.month || ""}`} onClose={() => setHistory(null)}>
          <ul className="list">
            {history.payments.map((p) => (
              <li key={p._id}>
                <div className="grow">
                  <strong>{money(p.amount)}</strong> <span className="muted">· {date(p.paidAt)} · {methodName(p.method)} {p.reference}</span>
                  <br />
                  <small className="muted">{p.receiptNo}{p.status === "reversed" && ` · reversed: ${p.reversalReason}`}</small>
                </div>
                {p.status === "completed" && <button type="button" className="btn btn-secondary btn-sm" onClick={() => setUndoing(p)}>Undo</button>}
              </li>
            ))}
          </ul>
        </Modal>
      )}
      {undoing && (
        <FormModal
          title={`Undo payment of ${money(undoing.amount)}`}
          submitLabel="Reverse payment"
          onClose={() => setUndoing(null)}
          fields={[{ name: "reason", label: "Reason", required: true, full: true, hint: "The entry stays on record, marked as reversed" }]}
          onSubmit={async (values) => {
            await API.post(`/payments/${undoing._id}/reverse`, values);
            done("Payment reversed");
          }}
        />
      )}
      {dialog === "default" && (
        <FormModal
          title="Change monthly amount"
          onClose={() => setDialog("")}
          values={{ amount: common }}
          fields={[{ name: "amount", label: "Amount per flat (₹)", type: "number", min: 1, required: true, full: true, hint: "Used for charges you create from now on" }]}
          onSubmit={async (values) => {
            const res = await API.put("/maintenance-schedules/default-amount", values);
            settings.reload();
            done(res.data.message);
          }}
        />
      )}
      {dialog === "billed" && (
        <FormModal
          title="Change a month already billed"
          onClose={() => setDialog("")}
          fields={[
            {
              name: "schedule", label: "Charge", type: "select", required: true, placeholder: "Choose", full: true,
              options: (schedules.data?.items || []).map((s) => [s._id, `${s.month} (${money(s.amount)})`]),
            },
            { name: "amount", label: "New amount per flat (₹)", type: "number", min: 1, required: true },
            { name: "reason", label: "Reason", required: true },
          ]}
          onSubmit={async ({ schedule, amount, reason }) => {
            const res = await API.put(`/maintenance-schedules/${schedule}/amount`, { amount, reason });
            done(res.data.message);
          }}
        />
      )}
      {dialog === "special" && (
        <FormModal
          title="One-off collection"
          submitLabel="Bill every flat"
          onClose={() => setDialog("")}
          values={{ month: inputDate(new Date()).slice(0, 7) }}
          fields={[
            { name: "title", label: "What it is for", required: true, full: true, placeholder: "Lift repair" },
            { name: "amount", label: "Amount per flat (₹)", type: "number", min: 1, required: true },
            { name: "month", label: "Month", type: "month", required: true },
            { name: "dueDate", label: "Due date", type: "date", required: true },
          ]}
          onSubmit={async (values) => {
            const res = await API.post("/maintenance-schedules/generate", { ...values, kind: "special" });
            done(res.data.message);
          }}
        />
      )}
    </>
  );
}
