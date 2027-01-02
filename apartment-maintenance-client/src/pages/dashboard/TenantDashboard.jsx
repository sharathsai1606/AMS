import { Link } from "react-router-dom";
import { CalendarClock, Home, IndianRupee, MessageSquareWarning, Wallet, Wrench } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import useFetch from "../../hooks/useFetch";
import { Card, ErrorState, PageHeader, Skeleton, StatCard } from "../../components/ui";
import RentPaymentCalendar from "../../components/tenant/RentPaymentCalendar";
import RecentNotifications from "./RecentNotifications";
import { date, money } from "../../utils/format";

export default function TenantDashboard() {
  const { user, features } = useAuth();
  const { data, error, reload } = useFetch("/dashboard");
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <Skeleton rows={8} />;
  const s = data.stats;
  const base = "/tenant-dashboard";

  return (
    <>
      <PageHeader title={`Welcome, ${user.name}`} subtitle={s.flat ? `Flat ${s.flat}` : "Your flat has not been set up yet"} />
      <div className="stats">
        <StatCard label="Current flat" value={s.flat || "Not assigned"} icon={Home} to={`${base}/my-flat`} />
        {s.flat && <StatCard label="Balance in hand" value={money(s.balance)} icon={IndianRupee} tone="green" to={`${base}/accounts`} />}
        {features.rent && (
          <>
            <StatCard label="Monthly rent" value={money(s.monthlyRent)} icon={IndianRupee} />
            <StatCard label="Upcoming due date" value={date(s.nextDueDate)} icon={CalendarClock} />
            <StatCard label="Pending payments" value={money(s.pendingAmount)} hint={`${s.pendingMonths} month(s)`} icon={Wallet} tone={s.pendingAmount ? "amber" : "green"} to={`${base}/rent`} />
          </>
        )}
        <StatCard label="Active complaints" value={s.activeComplaints} icon={MessageSquareWarning} to={`${base}/complaint`} />
        <StatCard label="Active maintenance requests" value={s.activeRequests} icon={Wrench} to={`${base}/requests`} />
      </div>
      {features.rent && (
        <Card title="Rent payment calendar" actions={<Link to={`${base}/rent`}>Pay rent</Link>}>
          <RentPaymentCalendar months={data.months} />
        </Card>
      )}
      <RecentNotifications role="tenant" items={data.notifications} />
    </>
  );
}
