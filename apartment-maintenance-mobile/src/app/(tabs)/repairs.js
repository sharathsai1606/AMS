import { useState } from "react";
import { router } from "expo-router";
import { useAuth } from "../../lib/auth";
import useLoad from "../../lib/useLoad";
import { api, toFormData, upload } from "../../lib/api";
import { date } from "../../lib/format";
import { Badge, Button, Card, Empty, FormSheet, Line, Muted, Screen, Strong } from "../../ui";

const CATEGORIES = ["Plumbing", "Electrical", "Water supply", "Lift", "Parking", "Security", "Cleaning", "Civil repairs", "Common area maintenance", "Other"];
const PRIORITIES = ["Low", "Medium", "High", "Urgent"];

export default function Repairs() {
  const { user } = useAuth();
  const resident = ["owner", "tenant"].includes(user.role);
  const [creating, setCreating] = useState(false);
  const { data, error, loading, reload } = useLoad("/maintenance-requests", { limit: 50 });
  // An owner may have several flats and has to say which one needs work.
  const flats = useLoad(user.role === "owner" ? "/properties" : null, { active: "yes", limit: 100 });
  const options = (flats.data?.items || []).map((p) => [p._id, p.label]);

  return (
    <Screen loading={loading} error={error} onRefresh={reload}>
      {resident && <Button icon="add" title="New repair request" onPress={() => setCreating(true)} />}
      <Card>
        {data?.items.length === 0 && <Empty>No repair requests</Empty>}
        {data?.items.map((r) => (
          <Line key={r._id} right={<Button small kind="secondary" title="Open" onPress={() => router.push(`/repair/${r._id}`)} />}>
            <Strong>{r.title}</Strong>
            <Muted>{r.requestNo} · {r.category} · Flat {r.flatNumber} · {date(r.createdAt)}</Muted>
            <Badge value={r.status} />
          </Line>
        ))}
      </Card>

      {creating && (
        <FormSheet
          title="New repair request"
          submitLabel="Submit request"
          onClose={() => setCreating(false)}
          initial={{ priority: "Medium" }}
          fields={[
            ...(options.length > 1 ? [{ name: "propertyId", label: "Flat", type: "choice", options, required: true }] : []),
            { name: "title", label: "What is wrong", required: true },
            { name: "description", label: "Description", type: "multiline", required: true },
            { name: "category", label: "Category", type: "choice", options: CATEGORIES, required: true },
            { name: "priority", label: "Priority", type: "choice", options: PRIORITIES },
            { name: "preferredVisitTime", label: "Preferred visit time", placeholder: "Weekdays after 6 pm" },
            { name: "images", label: "Photos", type: "photos", limit: 5 },
          ]}
          onSubmit={async (values) => {
            const res = await api.post("/maintenance-requests", toFormData(values), upload);
            reload();
            router.push(`/repair/${res.data.request._id}`);
          }}
        />
      )}
    </Screen>
  );
}
