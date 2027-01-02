import { useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { useAuth } from "../../lib/auth";
import useLoad from "../../lib/useLoad";
import { api } from "../../lib/api";
import { openFile } from "../../lib/files";
import { date, dateTime } from "../../lib/format";
import { Actions, Badge, Body, Button, Card, confirm, FormSheet, Line, Muted, Screen, Strong } from "../../ui";

// The server says which of these the signed-in person may do.
const BUTTONS = [
  ["review", "Mark under review"],
  ["accept", "Accept assignment"],
  ["start", "Start work"],
  ["resolve", "Mark resolved"],
  ["close", "Confirm fixed and close"],
  ["reopen", "Not fixed, reopen"],
  ["escalate", "Escalate"],
];
const ASKS = {
  resolve: { title: "Mark as resolved", field: { name: "notes", label: "What was done", type: "multiline", required: true } },
  reopen: { title: "Reopen request", field: { name: "reason", label: "Reason", type: "multiline", required: true } },
  escalate: { title: "Escalate request", field: { name: "reason", label: "Reason", type: "multiline", required: true } },
  comments: { title: "Add a comment", field: { name: "text", label: "Comment", type: "multiline", required: true } },
};

export default function Repair() {
  const { id } = useLocalSearchParams();
  const { user } = useAuth();
  const [dialog, setDialog] = useState("");
  const { data, error, loading, reload } = useLoad(`/maintenance-requests/${id}`);
  const people = useLoad(user.role === "admin" ? "/users/getAll" : null);
  const r = data?.request;

  const run = async (action, body) => {
    await api.post(`/maintenance-requests/${id}/${action}`, body);
    reload();
  };
  const press = (action, label) => {
    if (ASKS[action]) return setDialog(action);
    confirm(label, r.title, () => run(action));
  };
  const assignable = (people.data || []).filter((u) => u.isActive && ["owner", "admin", "staff"].includes(u.role)).map((u) => [u._id, u.name]);

  return (
    <Screen loading={loading} error={error} onRefresh={reload}>
      {r && (
        <>
          <Card>
            <Strong>{r.title}</Strong>
            <Muted>{r.requestNo} · {r.category} · Flat {r.flatNumber}</Muted>
            <Actions>
              <Badge value={r.priority} />
              <Badge value={r.status} />
              {r.overdue && <Badge value="Overdue" />}
            </Actions>
            <Body>{r.description}</Body>
            <Muted>Raised by {r.raisedBy?.name || "a former resident"}{r.raisedBy?.phone ? ` · ${r.raisedBy.phone}` : ""}</Muted>
            <Muted>Assigned to {r.assignee?.name || "nobody yet"} · expected by {date(r.expectedResolutionAt)}</Muted>
            {r.preferredVisitTime ? <Muted>Preferred visit: {r.preferredVisitTime}</Muted> : null}
            {r.resolutionNotes ? <Muted>Resolution: {r.resolutionNotes}</Muted> : null}
            <Actions>
              {[...(r.attachments || []), ...(r.completionImages || [])].map((f, i) => (
                <Button key={f._id} small kind="secondary" icon="image-outline" title={`Photo ${i + 1}`} onPress={() => openFile(`/documents/${f._id}/download`, f.originalName)} />
              ))}
            </Actions>
          </Card>

          <Actions>
            {BUTTONS.filter(([action]) => r.actions.includes(action)).map(([action, label]) => (
              <Button key={action} title={label} kind={["reopen", "escalate", "review"].includes(action) ? "secondary" : "primary"} onPress={() => press(action, label)} />
            ))}
            {r.actions.includes("assign") && <Button kind="secondary" title={r.assignee ? "Reassign" : "Assign"} onPress={() => setDialog("assign")} />}
          </Actions>

          <Card title="Activity">
            {[...r.timeline].reverse().map((t) => (
              <Line key={t._id}>
                <Body>{t.text}</Body>
                <Muted>{t.by?.name || "System"} · {dateTime(t.at)}</Muted>
              </Line>
            ))}
            <Button kind="secondary" title="Add comment" onPress={() => setDialog("comments")} />
          </Card>
        </>
      )}

      {ASKS[dialog] && (
        <FormSheet title={ASKS[dialog].title} fields={[ASKS[dialog].field]} onClose={() => setDialog("")} onSubmit={(values) => run(dialog, values)} />
      )}
      {dialog === "assign" && (
        <FormSheet
          title="Assign to"
          submitLabel="Assign"
          onClose={() => setDialog("")}
          fields={[{ name: "assigneeId", label: "Member", type: "choice", options: assignable, required: true }]}
          onSubmit={(values) => run("assign", values)}
        />
      )}
    </Screen>
  );
}
