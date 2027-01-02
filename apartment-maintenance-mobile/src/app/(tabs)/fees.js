// Maintenance charges. Owners see their own; the committee records payments.
import { useState } from "react";
import { Alert } from "react-native";
import { useAuth } from "../../lib/auth";
import useLoad from "../../lib/useLoad";
import { api, clean } from "../../lib/api";
import { date, day, methodName, money, thisMonth } from "../../lib/format";
import { Actions, Badge, Button, Card, Chips, Empty, FormSheet, Line, Muted, Screen, Stats, Strong } from "../../ui";

const METHODS = ["upi", "cash", "bank transfer", "cheque"].map((m) => [m, methodName(m)]);

export default function Fees() {
  const { user } = useAuth();
  const admin = user.role === "admin";
  const [status, setStatus] = useState("unpaid");
  const [dialog, setDialog] = useState(null);
  const records = useLoad("/maintenance-records", status ? { status } : {});
  const summary = useLoad("/maintenance-records/summary");
  const settings = useLoad(admin ? "/settings" : null);
  const common = settings.data?.settings.defaultMaintenanceAmount || "";
  const reload = () => {
    records.reload();
    summary.reload();
    settings.reload();
  };
  const done = (res) => {
    reload();
    Alert.alert("Saved", [res.data.message, res.data.note].filter(Boolean).join(". "));
  };
  const open = (type, record, payment) => setDialog({ type, record, payment });
  const s = summary.data;

  return (
    <Screen loading={records.loading} error={records.error} onRefresh={reload}>
      {s && (
        <Stats
          items={[
            ["Billed", money(s.total)],
            ["Collected", money(s.paid)],
            ["Outstanding", money(s.outstanding)],
            [admin ? "Flat charges pending" : "Charges pending", s.unpaidCount],
          ]}
        />
      )}

      {admin && (
        <Card title="Monthly charges">
          <Muted>{common ? `${money(common)} per flat per month.` : "The monthly amount is not set yet."}</Muted>
          <Actions>
            <Button small title="Bill a month" onPress={() => open("generate")} />
            <Button small kind="secondary" title="Change amount" onPress={() => open("default")} />
            <Button small kind="secondary" title="One-off collection" onPress={() => open("special")} />
          </Actions>
        </Card>
      )}

      <Chips options={[["unpaid", "Unpaid"], ["paid", "Paid"], ["", "All"]]} value={status} onChange={setStatus} />

      <Card>
        {records.data?.length === 0 && <Empty>No maintenance records</Empty>}
        {records.data?.map((r) => (
          <Line key={r._id} right={<><Strong>{money(r.amount)}</Strong><Badge value={r.status} /></>}>
            <Strong>Flat {r.flatNumber} · {r.scheduleId?.month}</Strong>
            <Muted>{r.ownerName}</Muted>
            <Muted>{r.paidDate ? `Paid on ${date(r.paidDate)}` : `Due ${date(r.scheduleId?.dueDate)}`}{r.paidAmount && r.balance ? ` · ${money(r.balance)} left` : ""}</Muted>
            {r.adjustments.length > 0 && <Muted>{r.adjustments[r.adjustments.length - 1].reason}</Muted>}
            {r.payments.map((p) => (
              <Actions key={p._id}>
                <Muted>{money(p.amount)} · {methodName(p.method)}{p.status === "reversed" ? " · reversed" : ""}</Muted>
                {admin && p.status === "completed" && <Button small kind="secondary" title="Undo" onPress={() => open("undo", r, p)} />}
              </Actions>
            ))}
            {admin && (
              <Actions>
                {r.balance > 0 && <Button small icon="checkmark" title="Mark paid" onPress={() => open("pay", r)} />}
                <Button small kind="secondary" title="Adjust" onPress={() => open("adjust", r)} />
              </Actions>
            )}
          </Line>
        ))}
      </Card>

      {dialog?.type === "pay" && (
        <FormSheet
          title={`Payment · flat ${dialog.record.flatNumber}`}
          submitLabel="Mark as paid"
          onClose={() => setDialog(null)}
          initial={{ amount: String(dialog.record.balance), paymentDate: day(), method: "upi" }}
          fields={[
            { name: "amount", label: "Amount received (₹)", type: "number", required: true, hint: "Enter less for a part payment" },
            { name: "paymentDate", label: "Payment date", type: "date", required: true, max: new Date() },
            { name: "method", label: "Method", type: "choice", options: METHODS },
            { name: "reference", label: "Reference number" },
          ]}
          onSubmit={async (values) => done(await api.put(`/maintenance-records/${dialog.record._id}/mark-paid`, clean(values)))}
        />
      )}
      {dialog?.type === "adjust" && (
        <FormSheet
          title={`Adjust · flat ${dialog.record.flatNumber}`}
          onClose={() => setDialog(null)}
          initial={{ amount: String(dialog.record.amount) }}
          fields={[
            { name: "amount", label: "New amount (₹)", type: "number", required: true, hint: "Enter 0 to waive it" },
            { name: "reason", label: "Reason", required: true },
          ]}
          onSubmit={async (values) => done(await api.put(`/maintenance-records/${dialog.record._id}/amount`, values))}
        />
      )}
      {dialog?.type === "undo" && (
        <FormSheet
          title={`Undo payment of ${money(dialog.payment.amount)}`}
          submitLabel="Reverse payment"
          onClose={() => setDialog(null)}
          fields={[{ name: "reason", label: "Reason", required: true, hint: "The entry stays on record, marked as reversed" }]}
          onSubmit={async (values) => done(await api.post(`/payments/${dialog.payment._id}/reverse`, values))}
        />
      )}
      {dialog?.type === "default" && (
        <FormSheet
          title="Change monthly amount"
          onClose={() => setDialog(null)}
          initial={{ amount: String(common) }}
          fields={[{ name: "amount", label: "Amount per flat (₹)", type: "number", required: true, hint: "Used for charges you create from now on" }]}
          onSubmit={async (values) => done(await api.put("/maintenance-schedules/default-amount", values))}
        />
      )}
      {dialog?.type === "generate" && (
        <FormSheet
          title="Bill a month to every flat"
          submitLabel="Bill every flat"
          onClose={() => setDialog(null)}
          initial={{ month: thisMonth(), amount: String(common) }}
          fields={[
            { name: "month", label: "Month (YYYY-MM)", required: true },
            { name: "amount", label: "Amount per flat (₹)", type: "number", required: true },
            { name: "dueDate", label: "Due date", type: "date", required: true },
          ]}
          onSubmit={async (values) => done(await api.post("/maintenance-schedules/generate", values))}
        />
      )}
      {dialog?.type === "special" && (
        <FormSheet
          title="One-off collection"
          submitLabel="Bill every flat"
          onClose={() => setDialog(null)}
          initial={{ month: thisMonth() }}
          fields={[
            { name: "title", label: "What it is for", required: true, placeholder: "Lift repair" },
            { name: "amount", label: "Amount per flat (₹)", type: "number", required: true },
            { name: "month", label: "Month (YYYY-MM)", required: true },
            { name: "dueDate", label: "Due date", type: "date", required: true },
          ]}
          onSubmit={async (values) => done(await api.post("/maintenance-schedules/generate", { ...values, kind: "special" }))}
        />
      )}
    </Screen>
  );
}
