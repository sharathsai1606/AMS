import { Link } from "react-router-dom";
import { AlertTriangle, CheckCircle2, ClipboardList, Hammer, Inbox, MessageSquareWarning } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import useFetch from "../../hooks/useFetch";
import { Badge, Card, DataTable, ErrorState, PageHeader, Skeleton, StatCard } from "../../components/ui";
import RecentNotifications from "./RecentNotifications";
import { date } from "../../utils/format";

export default function StaffDashboard() {
  const { user } = useAuth();
  const { data, error, reload } = useFetch("/dashboard");
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <Skeleton rows={8} />;
  const s = data.stats;

  return (
    <>
      <PageHeader title={`Welcome, ${user.name}`} subtitle="Your assigned work" />
      <div className="stats">
        <StatCard label="Open assignments" value={s.assigned} icon={ClipboardList} to="/staff-dashboard/work" />
        <StatCard label="Awaiting acceptance" value={s.awaitingAcceptance} icon={Inbox} tone="amber" />
        <StatCard label="In progress" value={s.inProgress} icon={Hammer} />
        <StatCard label="Overdue" value={s.overdue} icon={AlertTriangle} tone={s.overdue ? "red" : "green"} />
        <StatCard label="Resolved this month" value={s.resolvedThisMonth} icon={CheckCircle2} tone="green" />
        <StatCard label="Open complaints" value={s.openComplaints} icon={MessageSquareWarning} to="/staff-dashboard/complaints" />
      </div>
      <Card title="Next up" actions={<Link to="/staff-dashboard/work">All work</Link>}>
        <DataTable
          rows={data.queue}
          emptyTitle="No open work"
          columns={[
            { header: "Request", render: (r) => (<><Link to={`/staff-dashboard/work/${r._id}`}><strong>{r.title}</strong></Link><br /><small className="muted">{r.requestNo}</small></>) },
            { header: "Flat", key: "flatNumber" },
            { header: "Priority", render: (r) => <Badge value={r.priority} /> },
            { header: "Status", render: (r) => <Badge value={r.status} /> },
            { header: "Due by", render: (r) => date(r.expectedResolutionAt) },
          ]}
        />
      </Card>
      <RecentNotifications role="staff" items={data.notifications} />
    </>
  );
}
