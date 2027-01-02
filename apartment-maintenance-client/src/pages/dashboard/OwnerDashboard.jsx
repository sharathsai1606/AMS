import { Building2, DoorClosed, DoorOpen, IndianRupee, MessageSquareWarning, Scale, Users, Wallet, Clock } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import useFetch from "../../hooks/useFetch";
import { ErrorState, PageHeader, Skeleton, StatCard } from "../../components/ui";
import { SeriesChart } from "../../components/ui/Charts";
import RecentNotifications from "./RecentNotifications";
import { money } from "../../utils/format";

export default function OwnerDashboard() {
  const { user, features } = useAuth();
  const { data, error, reload } = useFetch("/dashboard");
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <Skeleton rows={8} />;
  const s = data.stats;
  const base = "/owner-dashboard";

  return (
    <>
      <PageHeader title={`Welcome, ${user.name}`} subtitle="Your flats and dues" />
      <div className="stats">
        <StatCard label="Balance in hand" value={money(s.balance)} icon={IndianRupee} tone="green" to={`${base}/accounts`} />
        <StatCard label="Owned flats" value={s.ownedFlats} icon={Building2} to={`${base}/units`} />
        <StatCard label="Occupied" value={s.occupiedFlats} icon={DoorClosed} tone="green" />
        <StatCard label="Vacant" value={s.vacantFlats} icon={DoorOpen} tone="amber" />
        <StatCard label="Active tenants" value={s.activeTenants} icon={Users} to={`${base}/tenants`} />
        {features.rent && (
          <>
            <StatCard label="Rent received this month" value={money(s.rentReceived)} icon={IndianRupee} tone="green" to={`${base}/rent-payments`} />
            <StatCard label="Pending rent" value={money(s.pendingRent)} icon={Clock} tone="amber" to={`${base}/rent-payments`} />
          </>
        )}
        <StatCard label="Maintenance dues" value={money(s.maintenanceDue)} icon={Wallet} tone="amber" to={`${base}/maintenance`} />
        <StatCard label="Active complaints" value={s.activeComplaints} icon={MessageSquareWarning} to={`${base}/complaints`} />
        <StatCard label="Active disputes" value={s.activeDisputes} icon={Scale} to={`${base}/raise-disputes`} />
      </div>
      <div className="grid">
        {features.rent && <SeriesChart title="Rent over the last six months" data={data.charts.rent} currency series={[{ key: "received", label: "Received" }, { key: "pending", label: "Pending" }]} />}
        <RecentNotifications role="owner" items={data.notifications} />
      </div>
    </>
  );
}
