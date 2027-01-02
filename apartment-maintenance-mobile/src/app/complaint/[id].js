import { useState } from "react";
import { useLocalSearchParams } from "expo-router";
import { useAuth } from "../../lib/auth";
import useLoad from "../../lib/useLoad";
import { api } from "../../lib/api";
import { openFile } from "../../lib/files";
import { date, dateTime } from "../../lib/format";
import { Actions, Badge, Body, Button, Card, Chips, confirm, Empty, FormSheet, Line, Muted, Screen, Strong } from "../../ui";

const STATUSES = ["Pending", "Escalated to Admin", "Assigned", "In Progress", "Resolved", "Closed"];

export default function Complaint() {
  const { id } = useLocalSearchParams();
  const { user } = useAuth();
  const [dialog, setDialog] = useState("");
  const { data, error, loading, reload } = useLoad(`/complaints/${id}`);
  const c = data?.complaint;
  const open = c && !["Resolved", "Closed"].includes(c.status);

  const send = async (method, path, body) => {
    await api[method](`/complaints/${id}${path}`, body);
    reload();
  };

  return (
    <Screen loading={loading} error={error} onRefresh={reload}>
      {c && (
        <>
          <Card>
            <Strong>{c.title}</Strong>
            <Muted>{c.complaintNo || "Complaint"} · {c.category} · Flat {c.flatNumber}</Muted>
            <Actions>
              <Badge value={c.priority} />
              <Badge value={c.status} />
            </Actions>
            <Body>{c.description}</Body>
            <Muted>Raised by {c.raisedBy?.name || "a former resident"} on {date(c.issueDate)}</Muted>
            <Muted>Assigned to {c.assignee?.name || "nobody yet"}</Muted>
            <Actions>
              {(c.attachments || []).map((f, i) => (
                <Button key={f._id} small kind="secondary" icon="image-outline" title={`Photo ${i + 1}`} onPress={() => openFile(`/documents/${f._id}/download`, f.originalName)} />
              ))}
            </Actions>
          </Card>

          {user.role === "tenant" && ["Assigned", "In Progress"].includes(c.status) && (
            <Card title="Is it sorted out?">
              <Actions>
                <Button small title="Yes, resolved" onPress={() => confirm("Mark as resolved?", c.title, () => send("patch", "/tenant-resolution", { tenantResolution: "yes" }))} />
                <Button small kind="secondary" title="No, not yet" onPress={() => confirm("Say it is not resolved?", c.title, () => send("patch", "/tenant-resolution", { tenantResolution: "no" }))} />
              </Actions>
            </Card>
          )}
          {user.role === "admin" && (
            <Card title="Status">
              <Chips options={STATUSES} value={c.status} onChange={(status) => status !== c.status && confirm("Change the status?", status, () => send("put", "/status", { status }))} />
            </Card>
          )}
          {user.role === "owner" && open && !c.forwardedToAdmin && (
            <Button kind="secondary" title="Forward to the committee" onPress={() => setDialog("forward")} />
          )}

          <Card title="Comments">
            {c.comments.length === 0 && <Empty>No comments yet</Empty>}
            {c.comments.map((m) => (
              <Line key={m._id}>
                <Strong>{m.author?.name || "Former user"}</Strong>
                <Body>{m.text}</Body>
                <Muted>{dateTime(m.createdAt)}</Muted>
              </Line>
            ))}
            {c.status !== "Closed" && <Button kind="secondary" title="Add comment" onPress={() => setDialog("comment")} />}
          </Card>
        </>
      )}

      {dialog === "comment" && (
        <FormSheet
          title="Add a comment"
          onClose={() => setDialog("")}
          fields={[{ name: "text", label: "Comment", type: "multiline", required: true }]}
          onSubmit={(values) => send("post", "/comment", values)}
        />
      )}
      {dialog === "forward" && (
        <FormSheet
          title="Forward to the committee"
          submitLabel="Forward"
          onClose={() => setDialog("")}
          fields={[{ name: "forwardComment", label: "Note (optional)", type: "multiline" }]}
          onSubmit={(values) => send("put", "/forward", values)}
        />
      )}
    </Screen>
  );
}
