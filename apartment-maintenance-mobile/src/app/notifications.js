import { router } from "expo-router";
import useLoad from "../lib/useLoad";
import { api } from "../lib/api";
import { dateTime } from "../lib/format";
import { Button, Card, Empty, Line, Muted, Screen, Strong } from "../ui";

const target = (n) =>
  ({
    Complaint: n.relatedEntityId && `/complaint/${n.relatedEntityId}`,
    MaintenanceRequest: n.relatedEntityId && `/repair/${n.relatedEntityId}`,
    MaintenanceRecord: "/fees",
  })[n.relatedEntityType];

export default function Notifications() {
  const { data, error, loading, reload } = useLoad("/notifications", { limit: 50 });

  const open = async (n) => {
    if (!n.isRead) await api.patch(`/notifications/${n._id}/read`).catch(() => {});
    const path = target(n);
    if (path) router.push(path);
    else reload();
  };

  return (
    <Screen loading={loading} error={error} onRefresh={reload}>
      {data?.unread > 0 && <Button small kind="secondary" title="Mark all as read" onPress={() => api.patch("/notifications/read-all").then(reload, () => {})} />}
      <Card>
        {data?.items.length === 0 && <Empty>You are all caught up.</Empty>}
        {data?.items.map((n) => (
          <Line key={n._id} right={(!n.isRead || target(n)) && <Button small kind="secondary" title={target(n) ? "Open" : "Read"} onPress={() => open(n)} />}>
            <Strong>{n.isRead ? "" : "• "}{n.title}</Strong>
            <Muted>{n.message}</Muted>
            <Muted>{dateTime(n.createdAt)}</Muted>
          </Line>
        ))}
      </Card>
    </Screen>
  );
}
