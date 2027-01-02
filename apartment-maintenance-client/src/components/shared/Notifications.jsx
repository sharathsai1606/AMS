import { useState } from "react";
import { useNavigate } from "react-router-dom";
import API from "../../api/axios";
import { useAuth } from "../../context/AuthContext";
import useFetch from "../../hooks/useFetch";
import { Card, EmptyState, ErrorState, PageHeader, Pagination, Select, Skeleton } from "../ui";
import { notificationUrl } from "../layout/navigation";
import { dateTime } from "../../utils/format";

const changed = () => window.dispatchEvent(new Event("notifications:changed"));

export default function Notifications() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [filters, setFilters] = useState({ unread: "", page: 1 });
  const { data, error, reload } = useFetch("/notifications", filters);

  const refresh = () => {
    reload();
    changed();
  };
  const markRead = async (n) => {
    await API.patch(`/notifications/${n._id}/read`);
    refresh();
  };
  const open = async (n) => {
    if (!n.isRead) await API.patch(`/notifications/${n._id}/read`).catch(() => {});
    changed();
    const url = notificationUrl(user.role, n);
    if (url.endsWith("/notifications")) reload();
    else navigate(url);
  };

  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle={data ? `${data.unread} unread` : ""}
        actions={<button type="button" className="btn btn-secondary" disabled={!data?.unread} onClick={() => API.patch("/notifications/read-all").then(refresh)}>Mark all as read</button>}
      />
      <Card>
        <div className="toolbar">
          <Select label="Show" all="All notifications" value={filters.unread} onChange={(unread) => setFilters({ unread, page: 1 })} options={[["yes", "Unread only"]]} />
        </div>
        {error ? <ErrorState message={error} onRetry={reload} /> : !data ? <Skeleton /> : !data.items.length ? <EmptyState title="No notifications" /> : (
          <ul className="list">
            {data.items.map((n) => (
              <li key={n._id} className={n.isRead ? "" : "unread"}>
                <div className="grow">
                  <button type="button" className="link-btn" onClick={() => open(n)}>{n.title}</button>
                  <p>{n.message}</p>
                  <small className="muted">{dateTime(n.createdAt)}</small>
                </div>
                {!n.isRead && <button type="button" className="btn btn-secondary btn-sm" onClick={() => markRead(n)}>Mark as read</button>}
              </li>
            ))}
          </ul>
        )}
        <Pagination page={data?.page} pages={data?.pages} total={data?.total} onChange={(page) => setFilters((f) => ({ ...f, page }))} />
      </Card>
    </>
  );
}
