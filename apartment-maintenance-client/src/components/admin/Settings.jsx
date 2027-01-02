import API from "../../api/axios";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import useFetch from "../../hooks/useFetch";
import { Card, DataTable, ErrorState, Form, PageHeader, Skeleton } from "../ui";
import { dateTime } from "../../utils/format";

export default function Settings() {
  const toast = useToast();
  const { features } = useAuth();
  const { data, error, reload } = useFetch("/settings");
  const log = useFetch("/settings/audit-log", { limit: 20 });
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <Skeleton />;
  const s = data.settings;
  const sla = (name) => ({ name: `sla${name}`, label: `${name} priority (hours)`, type: "number", min: 1, required: true });

  return (
    <>
      <PageHeader title="Settings" subtitle="Defaults used across the portal" />
      <Card title="Application">
        <Form
          values={{ ...s, slaUrgent: s.slaHours.Urgent, slaHigh: s.slaHours.High, slaMedium: s.slaHours.Medium, slaLow: s.slaHours.Low }}
          fields={[
            { name: "apartmentName", label: "Apartment name", required: true, hint: "Shown on receipts" },
            { name: "supportEmail", label: "Support email", type: "email" },
            { name: "supportPhone", label: "Support phone", type: "tel" },
            { name: "defaultMaintenanceAmount", label: "Default maintenance amount (₹)", type: "number", min: 0, required: true },
            ...(features.rent ? [{ name: "defaultRentDueDay", label: "Default rent due day", type: "number", min: 1, max: 31, required: true }] : []),
            sla("Urgent"), sla("High"), sla("Medium"), sla("Low"),
          ]}
          onSubmit={async (v) => {
            await API.put("/settings", {
              apartmentName: v.apartmentName,
              supportEmail: v.supportEmail,
              supportPhone: v.supportPhone,
              defaultMaintenanceAmount: v.defaultMaintenanceAmount,
              defaultRentDueDay: v.defaultRentDueDay ?? s.defaultRentDueDay,
              slaHours: { Urgent: v.slaUrgent, High: v.slaHigh, Medium: v.slaMedium, Low: v.slaLow },
            });
            toast.success("Settings saved");
            reload();
          }}
        />
      </Card>
      <Card title="Audit log">
        <DataTable
          rows={log.data?.items}
          loading={log.loading}
          error={log.error}
          columns={[
            { header: "When", render: (a) => dateTime(a.createdAt) },
            { header: "Who", render: (a) => a.actor?.name || "System" },
            { header: "Action", key: "action" },
            { header: "Details", render: (a) => a.summary || "—" },
          ]}
        />
      </Card>
    </>
  );
}
