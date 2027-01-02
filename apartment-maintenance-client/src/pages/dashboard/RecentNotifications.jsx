import { Link } from "react-router-dom";
import { Card, EmptyState } from "../../components/ui";
import { baseFor, notificationUrl } from "../../components/layout/navigation";
import { dateTime } from "../../utils/format";

export default function RecentNotifications({ role, items }) {
  return (
    <Card title="Recent notifications" actions={<Link to={`${baseFor(role)}/notifications`}>View all</Link>}>
      {!items.length ? <EmptyState title="Nothing new" /> : (
        <ul className="list">
          {items.map((n) => (
            <li key={n._id}>
              <div className="grow"><Link to={notificationUrl(role, n)}><strong>{n.title}</strong></Link><br />{n.message}</div>
              <small className="muted">{dateTime(n.createdAt)}</small>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
