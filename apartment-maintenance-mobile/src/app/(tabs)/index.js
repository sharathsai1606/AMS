import { router } from "expo-router";
import { useAuth } from "../../lib/auth";
import useLoad from "../../lib/useLoad";
import { date, dateTime, money } from "../../lib/format";
import { Card, Empty, Line, Muted, Screen, Stats, Strong } from "../../ui";

const figures = (role, s) => {
  if (role === "admin") {
    return [
      ["Balance in hand", money(s.balance)],
      ["Outstanding", money(s.maintenanceOutstanding)],
      ["Collected", money(s.maintenanceCollected)],
      ["Flats occupied", `${s.occupiedFlats} of ${s.totalFlats}`],
      ["Open complaints", s.openComplaints],
      ["Active repairs", s.activeRequests],
    ];
  }
  if (role === "owner") {
    return [
      ["Balance in hand", money(s.balance)],
      ["Maintenance due", money(s.maintenanceDue)],
      ["Your flats", s.ownedFlats],
      ["Open complaints", s.activeComplaints],
    ];
  }
  if (role === "tenant") {
    return [
      ["Balance in hand", money(s.balance)],
      ["Your flat", s.flat || "Not linked"],
      ["Open complaints", s.activeComplaints],
      ["Active repairs", s.activeRequests],
    ];
  }
  return [["Assigned", s.assigned], ["In progress", s.inProgress]];
};

export default function Home() {
  const { user } = useAuth();
  const { data, error, loading, reload } = useLoad("/dashboard");
  const news = data?.notifications;

  return (
    <Screen loading={loading} error={error} onRefresh={reload}>
      <Muted>Signed in as {user.name}</Muted>
      {data && <Stats items={figures(user.role, data.stats)} />}
      {news && (
        <Card title="Latest news" onPress={() => router.push("/notifications")}>
          {news.length === 0 && <Empty>You are all caught up.</Empty>}
          {news.map((n) => (
            <Line key={n._id}>
              <Strong>{n.title}</Strong>
              <Muted>{n.message}</Muted>
              <Muted>{date(n.createdAt)}</Muted>
            </Line>
          ))}
        </Card>
      )}
      {data?.recentActivity && (
        <Card title="Recent activity">
          {data.recentActivity.length === 0 && <Empty>No activity yet</Empty>}
          {data.recentActivity.map((a) => (
            <Line key={a._id}>
              <Strong>{a.summary}</Strong>
              <Muted>{a.actor} · {dateTime(a.at)}</Muted>
            </Line>
          ))}
        </Card>
      )}
    </Screen>
  );
}
