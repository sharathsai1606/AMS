import { useAuth } from "../../context/AuthContext";
import useFetch from "../../hooks/useFetch";
import { Badge, Card, DataTable, PageHeader, StatCard } from "../ui";
import { date, money } from "../../utils/format";

export default function OwnerMaintenanceView() {
  const { user } = useAuth();
  // The API limits owners to their own records whatever id is sent.
  const { data, error, loading, reload } = useFetch("/maintenance-records", { ownerId: user.id });
  const records = data || [];
  const sum = (key) => records.reduce((total, r) => total + r[key], 0);

  return (
    <>
      <PageHeader title="Maintenance Fees" subtitle="Monthly charges for your flats" />
      <div className="stats">
        <StatCard label="Total dues" value={data && money(sum("amount"))} />
        <StatCard label="Paid" value={data && money(sum("paidAmount"))} />
        <StatCard label="Outstanding" value={data && money(sum("balance"))} />
      </div>
      <Card>
        <DataTable
          rows={data}
          loading={loading}
          error={error}
          onRetry={reload}
          emptyTitle="No maintenance dues found"
          columns={[
            { header: "Month", render: (r) => r.scheduleId?.month || "—" },
            { header: "Flat", key: "flatNumber" },
            {
              header: "Maintenance amount",
              align: "right",
              render: (r) => (<>{money(r.amount)}{r.adjustments.length > 0 && <><br /><small className="muted">{r.adjustments.at(-1).reason}</small></>}</>),
            },
            { header: "Paid", align: "right", render: (r) => money(r.paidAmount) },
            { header: "Due date", render: (r) => date(r.scheduleId?.dueDate) },
            { header: "Status", render: (r) => <Badge value={r.status} /> },
            { header: "Payment date", render: (r) => date(r.paidDate) },
            { header: "Reference", render: (r) => r.paymentReference || "—" },
          ]}
        />
      </Card>
    </>
  );
}
