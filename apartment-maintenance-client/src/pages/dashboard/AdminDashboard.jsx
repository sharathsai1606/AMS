import {
  AlertTriangle, Building2, DoorClosed, DoorOpen, Home, IndianRupee, MessageSquareWarning, Scale, Users, Wallet, Wrench,
} from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import useFetch from "../../hooks/useFetch";
import { Card, EmptyState, ErrorState, PageHeader, Skeleton, StatCard } from "../../components/ui";
import { CategoryChart, DonutChart, SeriesChart, STATUS } from "../../components/ui/Charts";
import { dateTime, money } from "../../utils/format";

export default function AdminDashboard() {
  const { features } = useAuth();
  const { data, error, reload } = useFetch("/dashboard");
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <Skeleton rows={8} />;
  const { stats: s, charts: c } = data;
  const base = "/admin-dashboard";

  return (
    <>
      <PageHeader title="Dashboard" subtitle="The whole apartment at a glance" />
      <div className="stats">
        <StatCard label="Balance in hand" value={money(s.balance)} icon={IndianRupee} tone="green" to={`${base}/accounts`} />
        <StatCard label="Total flats" value={s.totalFlats} icon={Building2} to={`${base}/properties`} />
        <StatCard label="Owners" value={s.totalOwners} icon={Users} to={`${base}/owners`} />
        <StatCard label="Tenants" value={s.totalTenants} icon={Home} to={`${base}/tenants`} />
        <StatCard label="Occupied flats" value={s.occupiedFlats} icon={DoorClosed} tone="green" />
        <StatCard label="Vacant flats" value={s.vacantFlats} icon={DoorOpen} tone="amber" />
        <StatCard label="Maintenance collected" value={money(s.maintenanceCollected)} icon={Wallet} tone="green" to={`${base}/maintenance`} />
        <StatCard label="Outstanding maintenance" value={money(s.maintenanceOutstanding)} icon={Wallet} tone="amber" to={`${base}/maintenance`} />
        <StatCard label="Open complaints" value={s.openComplaints} icon={MessageSquareWarning} tone="amber" to={`${base}/complaints`} />
        <StatCard label="Pending disputes" value={s.pendingDisputes} icon={Scale} tone="amber" to={`${base}/disputes`} />
        <StatCard label="Active maintenance requests" value={s.activeRequests} icon={Wrench} to={`${base}/requests`} />
        <StatCard label="Overdue requests" value={s.overdueRequests} icon={AlertTriangle} tone={s.overdueRequests ? "red" : "green"} to={`${base}/requests`} />
      </div>
      <div className="grid">
        <SeriesChart title="Monthly collections" data={c.collections} currency series={[{ key: "maintenance", label: "Maintenance" }, ...(features.rent ? [{ key: "rent", label: "Rent" }] : [])]} />
        <SeriesChart title="Monthly apartment expenses" data={c.expenses} currency series={[{ key: "amount", label: "Expenses" }]} />
        <DonutChart title="Maintenance records: paid and unpaid" data={c.paidVsUnpaid} colors={[STATUS.good, STATUS.warn]} />
        <DonutChart title="Occupancy" data={c.occupancy} colors={[STATUS.blue, STATUS.neutral]} />
        <CategoryChart title="Complaints by status" data={c.complaintStatus} />
        <SeriesChart title="Maintenance request trend" type="line" data={c.requestTrend} series={[{ key: "raised", label: "Raised" }, { key: "resolved", label: "Resolved" }]} />
      </div>
      <Card title="Recent activity">
        {data.recentActivity.length === 0 ? <EmptyState title="No activity yet" /> : (
          <ul className="list">
            {data.recentActivity.map((a) => (
              <li key={a._id}>
                <div className="grow"><strong>{a.actor}</strong> <span className="muted">· {a.action.replace(/[._]/g, " ")}</span><br />{a.summary}</div>
                <small className="muted">{dateTime(a.at)}</small>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
