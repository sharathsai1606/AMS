import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft } from "lucide-react";
import API, { errorMessage, toFormData } from "../../api/axios";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import useFetch from "../../hooks/useFetch";
import { Badge, Card, ErrorState, Form, FormModal, PageHeader, Skeleton } from "../ui";
import { requestsUrl } from "../layout/navigation";
import { date, dateTime, inputDate } from "../../utils/format";
import Attachments from "./Attachments";
import { PRIORITIES } from "./requestOptions";

const reasonField = [{ name: "reason", label: "Reason", type: "textarea", required: true, maxLength: 500 }];
const DIALOGS = {
  resolve: { title: "Mark as resolved", label: "Mark resolved", fields: [{ name: "notes", label: "Resolution notes", type: "textarea", required: true, maxLength: 1500 }] },
  reopen: { title: "Reopen request", label: "Reopen", fields: reasonField },
  escalate: { title: "Escalate request", label: "Escalate", fields: reasonField },
};

const BUTTONS = [
  ["review", "Mark under review", "btn-secondary"],
  ["accept", "Accept assignment", "btn-primary"],
  ["start", "Start work", "btn-primary"],
  ["resolve", "Mark resolved", "btn-primary"],
  ["close", "Confirm fixed and close", "btn-primary"],
  ["reopen", "Not fixed — reopen", "btn-secondary"],
  ["escalate", "Escalate", "btn-secondary"],
];

function Assignment({ request, onDone }) {
  const toast = useToast();
  const { data } = useFetch("/users/getAll");
  const { features } = useAuth();
  const roles = features.staff ? ["staff", "owner", "admin"] : ["owner", "admin"];
  const people = (data || []).filter((u) => u.isActive && roles.includes(u.role));
  return (
    <Card title="Assignment and schedule">
      <div className="stack">
        <Form
          columns={1}
          submitLabel={request.assignee ? "Reassign" : "Assign"}
          resetOnSuccess
          fields={[{ name: "assigneeId", label: "Assign to", type: "select", required: true, placeholder: "Choose a member", options: people.map((u) => [u._id, `${u.name} (${u.specialization || u.role})`]) }]}
          onSubmit={async (values) => {
            await API.post(`/maintenance-requests/${request._id}/assign`, values);
            toast.success("Request assigned");
            onDone();
          }}
        />
        <Form
          key={`${request.priority}-${request.expectedResolutionAt}`}
          columns={1}
          submitLabel="Update schedule"
          values={{ priority: request.priority, expectedResolutionAt: inputDate(request.expectedResolutionAt) }}
          fields={[
            { name: "priority", label: "Priority", type: "select", options: PRIORITIES },
            { name: "expectedResolutionAt", label: "Expected resolution date", type: "date" },
          ]}
          onSubmit={async (values) => {
            // Only send what changed, so a new priority can recalculate the date.
            const body = {};
            if (values.priority !== request.priority) body.priority = values.priority;
            if (values.expectedResolutionAt !== inputDate(request.expectedResolutionAt)) body.expectedResolutionAt = values.expectedResolutionAt;
            await API.patch(`/maintenance-requests/${request._id}`, body);
            toast.success("Schedule updated");
            onDone();
          }}
        />
      </div>
    </Card>
  );
}

export default function RequestDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const toast = useToast();
  const [dialog, setDialog] = useState("");
  const { data, error, reload } = useFetch(`/maintenance-requests/${id}`);
  const r = data?.request;

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!r) return <Skeleton rows={6} />;

  const can = (action) => r.actions.includes(action);
  const run = async (action, body) => {
    const res = await API.post(`/maintenance-requests/${id}/${action}`, body);
    toast.success(res.data.message);
    reload();
  };
  const click = (action) => (DIALOGS[action] ? setDialog(action) : run(action).catch((e) => toast.error(errorMessage(e))));

  return (
    <>
      <Link to={requestsUrl(user.role)} className="file-chip"><ArrowLeft size={16} /> Back to requests</Link>
      <PageHeader
        title={r.title}
        subtitle={`${r.requestNo} · ${r.category} · Flat ${r.flatNumber}`}
        actions={<><Badge value={r.priority} /><Badge value={r.status} />{r.overdue && <Badge value="Overdue" />}</>}
      />
      {BUTTONS.some(([a]) => can(a)) && (
        <div className="actions">
          {BUTTONS.filter(([a]) => can(a)).map(([action, label, style]) => (
            <button type="button" key={action} className={`btn ${style}`} onClick={() => click(action)}>{label}</button>
          ))}
        </div>
      )}
      <div className="split">
        <div className="stack">
          <Card title="Details">
            <div className="stack">
              <p className="prose">{r.description}</p>
              <dl className="details">
                <div><dt>Raised by</dt><dd>{r.raisedBy?.name || "Former resident"}{r.raisedBy?.phone && ` · ${r.raisedBy.phone}`}</dd></div>
                <div><dt>Preferred visit</dt><dd>{r.preferredVisitTime || "—"}</dd></div>
                <div><dt>Assigned to</dt><dd>{r.assignee?.name || "Not assigned"}{r.assignee && !r.acceptedAt && r.status === "Assigned" && " (not yet accepted)"}</dd></div>
                <div><dt>Created</dt><dd>{dateTime(r.createdAt)}</dd></div>
                <div><dt>Updated</dt><dd>{dateTime(r.updatedAt)}</dd></div>
                <div><dt>Expected resolution</dt><dd>{date(r.expectedResolutionAt)}</dd></div>
                <div><dt>SLA</dt><dd>{r.slaHours} hours{r.metSla === null ? "" : r.metSla ? " · met" : " · missed"}</dd></div>
                <div><dt>Times reopened</dt><dd>{r.reopenCount}</dd></div>
              </dl>
              {r.resolutionNotes && <div><h3>Resolution notes</h3><p className="prose">{r.resolutionNotes}</p></div>}
              <Attachments files={r.attachments} title="Photos from the resident" />
              <Attachments files={r.completionImages} title="Completion photos" />
            </div>
          </Card>
          <Card title="Activity">
            <ul className="list">
              {[...r.timeline].reverse().map((t) => (
                <li key={t._id}>
                  <div className="grow">
                    <p className="prose">{t.type === "note" && <Badge value="Work note" tone="gray" />} {t.text}</p>
                    <small className="muted">{t.by?.name || "System"}</small>
                  </div>
                  <small className="muted">{dateTime(t.at)}</small>
                </li>
              ))}
            </ul>
            <Form columns={1} submitLabel="Add comment" resetOnSuccess fields={[{ name: "text", label: "Comment", type: "textarea", rows: 2, maxLength: 1500, required: true }]} onSubmit={(v) => run("comments", v)} />
          </Card>
        </div>
        <div className="stack">
          {can("assign") && <Assignment request={r} onDone={reload} />}
          {can("note") && user.role !== "admin" && (
            <Card title="Work note">
              <Form columns={1} submitLabel="Add work note" resetOnSuccess fields={[{ name: "text", label: "What was done", type: "textarea", rows: 3, maxLength: 1500, required: true }]} onSubmit={(v) => run("notes", v)} />
            </Card>
          )}
          {can("upload") && (
            <Card title="Completion photos">
              <Form columns={1} submitLabel="Upload" resetOnSuccess fields={[{ name: "images", label: "Photos", type: "file", multiple: true, required: true, accept: "image/png,image/jpeg,image/webp" }]} onSubmit={(v) => run("images", toFormData(v))} />
            </Card>
          )}
        </div>
      </div>
      {dialog && (
        <FormModal
          title={DIALOGS[dialog].title}
          submitLabel={DIALOGS[dialog].label}
          fields={DIALOGS[dialog].fields}
          onClose={() => setDialog("")}
          onSubmit={async (values) => {
            await run(dialog, values);
            setDialog("");
          }}
        />
      )}
    </>
  );
}
