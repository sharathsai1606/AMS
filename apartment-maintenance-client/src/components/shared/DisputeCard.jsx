import API, { errorMessage } from "../../api/axios";
import { useToast } from "../../context/ToastContext";
import { Badge, Card, Form } from "../ui";
import { date, dateTime } from "../../utils/format";

export const personName = (person) =>
  person ? `${person.name}${person.removed ? " (account removed)" : ""}` : "Unknown";

export default function DisputeCard({ dispute: d, onChanged, admin }) {
  const toast = useToast();
  const setStatus = async (status) => {
    try {
      await API.patch(`/disputes/${d._id}/status`, { status });
      toast.success("Status updated");
      onChanged();
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <Card>
      <div className="stack">
        <div className="card-header">
          <p className="prose"><strong>{d.description}</strong></p>
          {admin ? (
            <select value={d.status} onChange={(e) => setStatus(e.target.value)} aria-label="Dispute status" style={{ width: "auto" }}>
              {["Open", "In Review", "Resolved", "Rejected"].map((s) => <option key={s}>{s}</option>)}
            </select>
          ) : (
            <Badge value={d.status} />
          )}
        </div>
        <dl className="details">
          <div><dt>Raised by</dt><dd>{personName(d.raisedBy)}{d.raisedBy?.flatNumber && ` (${d.raisedBy.flatNumber})`}</dd></div>
          <div><dt>Against</dt><dd>{personName(d.against)}{d.against?.flatNumber && ` (${d.against.flatNumber})`}</dd></div>
          <div><dt>Flat</dt><dd>{d.flatNumber}</dd></div>
          <div><dt>Raised on</dt><dd>{date(d.createdAt)}</dd></div>
        </dl>
        {d.comments.length > 0 && (
          <ul className="list">
            {d.comments.map((c) => (
              <li key={c._id}>
                <div className="grow">
                  <strong>{c.author?.name || "Former user"}</strong> <span className="muted">({c.role})</span>
                  <p className="prose">{c.text}</p>
                </div>
                <small className="muted">{dateTime(c.createdAt)}</small>
              </li>
            ))}
          </ul>
        )}
        <details>
          <summary className="link-btn">Add a comment</summary>
          <Form
            columns={1}
            resetOnSuccess
            submitLabel="Add comment"
            fields={[{ name: "text", label: "Comment", type: "textarea", rows: 2, maxLength: 1000, required: true }]}
            onSubmit={async (values) => {
              await API.post(`/disputes/${d._id}/comments`, values);
              toast.success("Comment added");
              onChanged();
            }}
          />
        </details>
      </div>
    </Card>
  );
}
