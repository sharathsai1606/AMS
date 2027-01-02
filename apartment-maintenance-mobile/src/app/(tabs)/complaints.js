import { useState } from "react";
import { router } from "expo-router";
import { useAuth } from "../../lib/auth";
import useLoad from "../../lib/useLoad";
import { api, toFormData, upload } from "../../lib/api";
import { date, day } from "../../lib/format";
import { Badge, Button, Card, Empty, FormSheet, Line, Muted, Screen, Strong } from "../../ui";

const CATEGORIES = ["General", "Noise", "Neighbour", "Plumbing", "Electrical", "Water supply", "Lift", "Parking", "Security", "Cleaning", "Billing", "Other"];
const PRIORITIES = ["Low", "Medium", "High"];

export default function Complaints() {
  const { user } = useAuth();
  const tenant = user.role === "tenant";
  const [creating, setCreating] = useState(false);
  const { data, error, loading, reload } = useLoad("/complaints", { limit: 50 });

  return (
    <Screen loading={loading} error={error} onRefresh={reload}>
      {tenant && <Button icon="add" title="Raise a complaint" onPress={() => setCreating(true)} />}
      <Card>
        {data?.complaints.length === 0 && <Empty>No complaints</Empty>}
        {data?.complaints.map((c) => (
          <Line key={c._id} right={<Button small kind="secondary" title="Open" onPress={() => router.push(`/complaint/${c._id}`)} />}>
            <Strong>{c.title}</Strong>
            <Muted>{[c.complaintNo, c.category, `Flat ${c.flatNumber}`, date(c.issueDate || c.createdAt)].filter(Boolean).join(" · ")}</Muted>
            <Badge value={c.status} />
          </Line>
        ))}
      </Card>

      {creating && (
        <FormSheet
          title="Raise a complaint"
          submitLabel="Submit complaint"
          onClose={() => setCreating(false)}
          initial={{ priority: "Low", category: "General", issueDate: day() }}
          fields={[
            { name: "title", label: "Title", required: true, placeholder: "Leaking tap, broken light…" },
            { name: "description", label: "Description", type: "multiline", required: true },
            { name: "category", label: "Category", type: "choice", options: CATEGORIES },
            { name: "priority", label: "Priority", type: "choice", options: PRIORITIES },
            { name: "issueDate", label: "Date of issue", type: "date", required: true, max: new Date() },
            { name: "image", label: "Photo", type: "photos", limit: 1 },
          ]}
          onSubmit={async ({ image, ...values }) => {
            await api.post("/complaints/raise", toFormData({ ...values, image: image?.[0] }), upload);
            reload();
          }}
        />
      )}
    </Screen>
  );
}
