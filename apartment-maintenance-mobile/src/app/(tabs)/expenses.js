// Apartment spending, with a photo of the bill. Committee only.
import { useState } from "react";
import { Alert } from "react-native";
import useLoad from "../../lib/useLoad";
import { api, toFormData, upload } from "../../lib/api";
import { openFile } from "../../lib/files";
import { date, day, money } from "../../lib/format";
import { Actions, Button, Card, Empty, FormSheet, Line, Muted, Screen, Stats, Strong } from "../../ui";

const CATEGORIES = ["Electricity", "Water", "Security", "Housekeeping", "Lift maintenance", "Repairs", "Staff salaries", "Common area expenses", "Other"];
const METHODS = ["Cash", "Bank transfer", "UPI", "Cheque", "Card", "Other"];

export default function Expenses() {
  const [dialog, setDialog] = useState(null);
  const { data, error, loading, reload } = useLoad("/expenses", { limit: 100 });
  const done = (res) => {
    reload();
    Alert.alert("Saved", [res.data.message, res.data.note].filter(Boolean).join(". "));
  };

  return (
    <Screen loading={loading} error={error} onRefresh={reload}>
      <Button icon="add" title="Record expense" onPress={() => setDialog({ type: "new" })} />
      {data && <Stats items={[["Total spent", money(data.totalAmount)], ["Entries", data.total]]} />}

      <Card>
        {data?.items.length === 0 && <Empty>No expenses recorded</Empty>}
        {data?.items.map((e) => (
          <Line key={e._id} right={<Strong>{money(e.amount)}</Strong>}>
            <Strong>{e.title}</Strong>
            <Muted>{[date(e.expenseDate), e.category, e.vendor, e.paymentMethod].filter(Boolean).join(" · ")}</Muted>
            <Actions>
              {e.receipt && <Button small kind="secondary" icon="attach-outline" title="View bill" onPress={() => openFile(`/documents/${e.receipt._id}/download`, e.receipt.originalName)} />}
              <Button small kind="secondary" title="Void" onPress={() => setDialog({ type: "void", expense: e })} />
            </Actions>
          </Line>
        ))}
        {data && data.total > data.items.length && <Muted>Showing the latest {data.items.length}. Older entries are on the website.</Muted>}
      </Card>

      {dialog?.type === "new" && (
        <FormSheet
          title="Record expense"
          onClose={() => setDialog(null)}
          initial={{ expenseDate: day(), paymentMethod: "UPI" }}
          fields={[
            { name: "title", label: "Title", required: true, placeholder: "Common area electricity" },
            { name: "amount", label: "Amount (₹)", type: "number", required: true },
            { name: "category", label: "Category", type: "choice", options: CATEGORIES, required: true },
            { name: "expenseDate", label: "Expense date", type: "date", required: true, max: new Date() },
            { name: "vendor", label: "Paid to" },
            { name: "paymentMethod", label: "Payment method", type: "choice", options: METHODS },
            { name: "reference", label: "Reference number" },
            { name: "receipt", label: "Photo of the bill", type: "photos", limit: 1 },
          ]}
          onSubmit={async ({ receipt, ...values }) =>
            done(await api.post("/expenses", toFormData({ ...values, receipt: receipt?.[0] }), upload))
          }
        />
      )}
      {dialog?.type === "void" && (
        <FormSheet
          title={`Void "${dialog.expense.title}"`}
          submitLabel="Void expense"
          onClose={() => setDialog(null)}
          fields={[{ name: "reason", label: "Reason", type: "multiline", required: true }]}
          onSubmit={async (values) => done(await api.delete(`/expenses/${dialog.expense._id}`, { data: values }))}
        />
      )}
    </Screen>
  );
}
