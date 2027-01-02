// The apartment's books. Every member sees them; only the committee changes them.
import { useState } from "react";
import { Alert, Share, Text, View } from "react-native";
import { useAuth } from "../../lib/auth";
import useLoad from "../../lib/useLoad";
import { api, clean } from "../../lib/api";
import { openFile } from "../../lib/files";
import { date, day, methodName, money, monthLabel, shiftMonth, thisMonth } from "../../lib/format";
import { Actions, Badge, Button, Card, colors, Empty, FormSheet, Line, Muted, Screen, Stats, Strong } from "../../ui";

const METHODS = ["UPI", "Cash", "Bank transfer", "Cheque", "Card", "Other"];

/** Plain text for the residents' chat group. */
const summaryText = ({ month, entries, dues }) => {
  const spent = entries.filter((e) => !e.cancelled && e.out).map((e) => `- ${e.title}: ${money(e.out)}`);
  const pending = dues.map((d) => `- ${d.flat}: ${money(d.amount)} (${d.charges.join(", ")})`);
  return [
    `Apartment accounts, ${month.label}`,
    `Opening balance: ${money(month.opening)}`,
    `Received: ${money(month.received)}`,
    `Spent: ${money(month.spent)}`,
    `Closing balance: ${money(month.closing)}`,
    ...(spent.length ? ["", "Spent on:", ...spent] : []),
    ...(pending.length ? ["", "Yet to pay:", ...pending] : []),
  ].join("\n");
};

const Entry = ({ entry: e, onRemove }) => {
  const amount = e.out || e.in;
  return (
    <Line
      right={
        <>
          <Text style={{ fontWeight: "700", color: e.out ? colors.error : colors.success, textDecorationLine: e.cancelled ? "line-through" : "none" }}>
            {amount ? `${e.out ? "−" : "+"}${money(amount)}` : "—"}
          </Text>
          <Muted>{money(e.balance)}</Muted>
        </>
      }
    >
      <Strong>{e.title}</Strong>
      <Muted>{[date(e.day), e.flat && `Flat ${e.flat}`, e.party, e.category, methodName(e.method), e.reference, e.note].filter(Boolean).join(" · ")}</Muted>
      {e.was !== null && e.was !== undefined && <Muted>First entered as {money(e.was)}</Muted>}
      {e.cancelled ? <><Badge value="Cancelled" tone="red" /><Muted>{e.cancelled}</Muted></> : null}
      {e.receipt && (
        <Actions>
          <Button small kind="secondary" icon="attach-outline" title="View bill" onPress={() => openFile(`/documents/${e.receipt._id}/download`, e.receipt.originalName)} />
        </Actions>
      )}
      {onRemove && e.kind === "income" && !e.cancelled && (
        <Actions><Button small kind="secondary" title="Remove" onPress={() => onRemove(e)} /></Actions>
      )}
    </Line>
  );
};

export default function Accounts() {
  const { user } = useAuth();
  const admin = user.role === "admin";
  const [period, setPeriod] = useState(thisMonth);
  const [dialog, setDialog] = useState(null);
  const { data, error, loading, reload } = useLoad("/accounts", { period });
  const shown = data?.period === period ? data : null;
  const close = () => setDialog(null);
  const done = (res) => {
    reload();
    if (res.data?.note) Alert.alert("Saved", res.data.note);
  };

  return (
    <Screen loading={loading} error={error} onRefresh={reload}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        <Button small kind="secondary" icon="chevron-back" title="Earlier" onPress={() => setPeriod(shiftMonth(period, -1))} />
        <Strong>{monthLabel(period)}</Strong>
        <Button small kind="secondary" icon="chevron-forward" title="Later" disabled={period >= thisMonth()} onPress={() => setPeriod(shiftMonth(period, 1))} />
      </View>

      {shown && (
        <>
          <Stats
            items={[
              ["Balance in hand", money(shown.balance)],
              ["Yet to be paid", money(shown.due)],
              ["Opening this month", money(shown.month.opening)],
              ["Closing", money(shown.month.closing)],
              ["Received", money(shown.month.received)],
              ["Spent", money(shown.month.spent)],
            ]}
          />
          <Actions>
            <Button icon="share-social-outline" title="Share summary" onPress={() => Share.share({ message: summaryText(shown) })} />
            <Button kind="secondary" icon="document-outline" title="PDF" onPress={() => openFile("/accounts/statement", `statement-${period}.pdf`, { period, format: "pdf" })} />
          </Actions>

          <Card title="Opening balance">
            {shown.opening ? (
              <Muted>
                {money(shown.opening.amount)} held on {date(shown.opening.date)} · entered by {shown.opening.by || "the committee"}
                {shown.opening.reason ? ` · ${shown.opening.reason}` : ""}
              </Muted>
            ) : (
              <Muted>Not entered yet, so the balance counts from zero.</Muted>
            )}
            {admin && (
              <Actions>
                <Button small kind="secondary" title={shown.opening ? "Change" : "Enter"} onPress={() => setDialog({ type: "opening" })} />
                <Button small kind="secondary" icon="add" title="Other income" onPress={() => setDialog({ type: "income" })} />
              </Actions>
            )}
          </Card>

          <Card title="Money in and out">
            {shown.entries.length === 0 && <Empty>No entries for this month</Empty>}
            {shown.entries.map((e, i) => (
              <Entry key={`${e._id}-${i}`} entry={e} onRemove={admin ? (entry) => setDialog({ type: "void", entry }) : null} />
            ))}
          </Card>

          <Card title="Flat by flat">
            {shown.flats.length === 0 && <Empty>No charges raised for this month</Empty>}
            {shown.flats.map((f, i) => (
              <Line key={`${f.flat}-${i}`} right={<><Strong>{money(f.amount)}</Strong><Badge value={f.status} /></>}>
                <Strong>Flat {f.flat}{f.mine ? " (yours)" : ""}</Strong>
                <Muted>{f.title}</Muted>
                <Muted>Paid {money(f.paid)} · pending {money(f.balance)}</Muted>
                {f.adjusted ? <Muted>{f.adjusted}</Muted> : null}
              </Line>
            ))}
          </Card>

          <Card title="Yet to be paid">
            {shown.dues.length === 0 && <Empty>Nothing is pending</Empty>}
            {shown.dues.map((d) => (
              <Line key={d.flat} right={<Strong>{money(d.amount)}</Strong>}>
                <Strong>Flat {d.flat}</Strong>
                <Muted>{d.charges.join(", ")}</Muted>
              </Line>
            ))}
          </Card>
        </>
      )}

      {dialog?.type === "opening" && (
        <FormSheet
          title={shown.opening ? "Change opening balance" : "Enter opening balance"}
          onClose={close}
          initial={{ amount: shown.opening?.amount ?? "", date: shown.opening ? String(shown.opening.date).slice(0, 10) : day() }}
          fields={[
            { name: "amount", label: "Cash and bank balance (₹)", type: "number", required: true },
            { name: "date", label: "Held on", type: "date", required: true, max: new Date(), hint: "Entries from this day onwards are counted" },
            ...(shown.opening ? [{ name: "reason", label: "Reason for the change", required: true }] : []),
          ]}
          onSubmit={async (values) => done(await api.put("/accounts/opening", clean(values)))}
        />
      )}
      {dialog?.type === "income" && (
        <FormSheet
          title="Record other income"
          onClose={close}
          initial={{ incomeDate: day(), method: "UPI" }}
          fields={[
            { name: "title", label: "What it is", required: true, placeholder: "Bank interest, hall fee…" },
            { name: "amount", label: "Amount (₹)", type: "number", required: true },
            { name: "incomeDate", label: "Date received", type: "date", required: true, max: new Date() },
            { name: "source", label: "Received from" },
            { name: "method", label: "Method", type: "choice", options: METHODS },
            { name: "reference", label: "Reference number" },
          ]}
          onSubmit={async (values) => done(await api.post("/accounts/income", clean(values)))}
        />
      )}
      {dialog?.type === "void" && (
        <FormSheet
          title={`Remove "${dialog.entry.title}"`}
          submitLabel="Remove from balance"
          onClose={close}
          fields={[{ name: "reason", label: "Reason", type: "multiline", required: true }]}
          onSubmit={async (values) => done(await api.delete(`/accounts/income/${dialog.entry._id}`, { data: values }))}
        />
      )}
    </Screen>
  );
}
