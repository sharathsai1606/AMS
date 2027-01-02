import { useState } from "react";
import { Download } from "lucide-react";
import API, { clean, download, errorMessage } from "../../api/axios";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import useFetch from "../../hooks/useFetch";
import useDebounce from "../../hooks/useDebounce";
import { Badge, Card, DataTable, PageHeader, Pagination, SearchInput, Select, StatCard } from "../ui";
import { SeriesChart } from "../ui/Charts";
import { date, money, titleCase } from "../../utils/format";

function OwnerSummary() {
  const { data } = useFetch("/payments/owner-summary");
  if (!data) return null;
  return (
    <div className="grid">
      <SeriesChart title="Rent by month" data={data.months} currency series={[{ key: "received", label: "Received" }, { key: "pending", label: "Pending" }]} />
      <Card title="Current tenants">
        <DataTable
          rows={data.tenants}
          emptyTitle="No active tenants"
          columns={[
            { header: "Tenant", key: "tenant" },
            { header: "Flat", key: "flat" },
            { header: "Rent", align: "right", render: (t) => money(t.rent) },
            { header: "Pending", align: "right", render: (t) => (t.pending ? <span title={t.pendingMonths.join(", ")}>{money(t.pending)}</span> : <Badge value="Paid" />) },
          ]}
        />
      </Card>
    </div>
  );
}

const TITLES = {
  admin: ["Payments", "Every recorded transaction"],
  owner: ["Rent Payments", "Rent received and pending across your flats"],
  tenant: ["Payment History", "Your payments and receipts"],
};

export default function Payments() {
  const { user, features } = useAuth();
  const toast = useToast();
  const [filters, setFilters] = useState({ status: "", type: "", period: "", flat: "", search: "", page: 1 });
  const search = useDebounce(filters.search);
  const flat = useDebounce(filters.flat);
  const params = { ...filters, search, flat };
  const { data, error, loading, reload } = useFetch("/payments", params);
  const set = (key) => (value) => setFilters((f) => ({ ...f, [key]: value, page: 1 }));
  const save = (url, name, query) => download(url, name, query).catch((e) => toast.error(errorMessage(e)));
  const [title, subtitle] =
    user.role === "owner" && !features.rent ? ["Receipts", "Your maintenance payments"] : TITLES[user.role];
  const sum = data?.summary;

  return (
    <>
      <PageHeader
        title={title}
        subtitle={subtitle}
        actions={
          <button type="button" className="btn btn-secondary" onClick={() => { const { page: _page, ...query } = params; save("/payments/export", "payments-report.csv", clean(query)); }}>
            <Download size={16} /> Export CSV
          </button>
        }
      />
      {user.role === "owner" && features.rent && <OwnerSummary />}
      <div className="stats">
        <StatCard label="Completed" value={sum && money(sum.completed?.amount || 0)} hint={sum && `${sum.completed?.count || 0} ${sum.completed?.count === 1 ? "payment" : "payments"}`} />
        {/* Only online payments can be half done or fail. */}
        {features.rent && (
          <>
            <StatCard label="Awaiting completion" value={sum && (sum.created?.count || 0) + (sum.pending?.count || 0)} />
            <StatCard label="Failed" value={sum && (sum.failed?.count || 0)} />
          </>
        )}
      </div>
      <Card title="Transactions">
        <div className="toolbar">
          <SearchInput value={filters.search} onChange={set("search")} placeholder="Receipt, reference or flat" />
          <input type="month" value={filters.period} onChange={(e) => set("period")(e.target.value)} aria-label="Month" />
          {user.role !== "tenant" && <input value={filters.flat} onChange={(e) => set("flat")(e.target.value)} placeholder="Flat" aria-label="Flat" />}
          {features.rent && <Select label="Type" all="All types" value={filters.type} onChange={set("type")} options={[["rent", "Rent"], ["maintenance", "Maintenance"]]} />}
          <Select label="Status" all="All statuses" value={filters.status} onChange={set("status")} options={(features.rent ? ["completed", "reversed", "created", "pending", "failed"] : ["completed", "reversed"]).map((s) => [s, titleCase(s)])} />
        </div>
        <DataTable
          rows={data?.items}
          loading={loading}
          error={error}
          onRetry={reload}
          emptyTitle="No payments found"
          columns={[
            { header: "Date", render: (p) => date(p.paidAt || p.createdAt) },
            { header: "For", render: (p) => <>{titleCase(p.type)}<br /><small className="muted">{p.title || p.period}</small></> },
            { header: "Flat", key: "flatNumber" },
            ...(user.role === "tenant" ? [] : [{ header: "Paid by", render: (p) => p.payer?.name || "—" }]),
            { header: "Amount", align: "right", render: (p) => money(p.amount) },
            { header: "Reference", render: (p) => <small>{p.captureId || p.reference || p.orderId || "—"}</small> },
            { header: "Status", render: (p) => <><Badge value={p.status} />{p.reversalReason && <><br /><small className="muted">{p.reversalReason}</small></>}{p.failureReason && <><br /><small className="muted">{titleCase(p.failureReason.toLowerCase())}</small></>}</> },
            {
              header: "Receipt",
              render: (p) =>
                p.status === "completed" ? (
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => save(`/payments/${p._id}/receipt`, `receipt-${p.receiptNo}.pdf`)} aria-label={`Download receipt ${p.receiptNo}`}>
                    <Download size={14} /> PDF
                  </button>
                ) : "—",
            },
          ]}
        />
        <Pagination page={data?.page} pages={data?.pages} total={data?.total} onChange={(page) => setFilters((f) => ({ ...f, page }))} />
      </Card>
    </>
  );
}
