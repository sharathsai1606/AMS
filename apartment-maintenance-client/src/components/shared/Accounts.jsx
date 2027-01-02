// The apartment's books. Every member sees them; only the committee changes them.
import { useState } from "react";
import { Copy, Download, Paperclip, Plus, Share2 } from "lucide-react";
import API, { clean, download, errorMessage } from "../../api/axios";
import { useAuth } from "../../context/AuthContext";
import { useToast } from "../../context/ToastContext";
import useFetch from "../../hooks/useFetch";
import { Badge, Card, DataTable, ErrorState, FormModal, PageHeader, Skeleton, StatCard } from "../ui";
import { date, inputDate, methodName, money } from "../../utils/format";

const METHODS = ["UPI", "Cash", "Bank transfer", "Cheque", "Card", "Other"];

/** Plain text for the residents' chat group. */
const summaryText = ({ month, entries, dues }) => {
  const live = entries.filter((e) => !e.cancelled);
  const spent = live.filter((e) => e.out).map((e) => `- ${e.title}: ${money(e.out)}`);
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

const Amount = ({ value, cancelled }) =>
  value ? <span className={cancelled ? "struck" : ""}>{money(value)}</span> : "—";

export default function Accounts() {
  const { user } = useAuth();
  const toast = useToast();
  const admin = user.role === "admin";
  const [period, setPeriod] = useState(() => inputDate(new Date()).slice(0, 7));
  const [dialog, setDialog] = useState(null);
  const { data, error, reload } = useFetch("/accounts", { period });

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!data) return <Skeleton rows={8} />;
  const { month, opening } = data;

  const save = (url, name, query) => download(url, name, query).catch((e) => toast.error(errorMessage(e)));
  const statement = (format) => save("/accounts/statement", `statement-${data.period}.${format}`, { period: data.period, format });
  const copy = () =>
    navigator.clipboard
      .writeText(summaryText(data))
      .then(() => toast.success("Summary copied. Paste it into your group chat."))
      .catch(() => toast.error("Could not copy. Download the statement instead."));

  // On a phone the summary can go straight to WhatsApp.
  const canShare = typeof navigator.share === "function" && window.matchMedia?.("(pointer: coarse)").matches;
  const share = () => navigator.share({ text: summaryText(data) }).catch(() => {});

  const done = (message) => {
    toast.success(message);
    setDialog(null);
    reload();
  };

  return (
    <>
      <PageHeader
        title="Accounts"
        subtitle="What came in, what was spent and what is left"
        actions={
          <>
            <input type="month" value={period} onChange={(e) => e.target.value && setPeriod(e.target.value)} aria-label="Statement month" />
            {canShare && <button type="button" className="btn btn-primary" onClick={share}><Share2 size={16} /> Share</button>}
            <button type="button" className="btn btn-secondary" onClick={copy}><Copy size={16} /> Copy summary</button>
            <button type="button" className="btn btn-secondary" onClick={() => statement("pdf")}><Download size={16} /> PDF</button>
            <button type="button" className="btn btn-secondary" onClick={() => statement("csv")}><Download size={16} /> CSV</button>
          </>
        }
      />

      <div className="stats">
        <StatCard label="Balance in hand" value={money(data.balance)} />
        <StatCard label="Opening this month" value={money(month.opening)} />
        <StatCard label="Received" value={money(month.received)} />
        <StatCard label="Spent" value={money(month.spent)} />
        <StatCard label="Closing" value={money(month.closing)} />
        <StatCard label="Yet to be paid" value={money(data.due)} hint={`All charges up to ${month.label}`} />
      </div>

      <Card
        title="Opening balance"
        actions={
          admin && (
            <>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDialog({ type: "opening" })}>
                {opening ? "Change opening balance" : "Enter opening balance"}
              </button>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDialog({ type: "income" })}><Plus size={14} /> Other income</button>
            </>
          )
        }
      >
        {opening ? (
          <p>
            {money(opening.amount)} held on {date(opening.date)}
            <span className="muted"> · entered by {opening.by || "the committee"}{opening.reason && ` · ${opening.reason}`}</span>
            {data.beforeOpening > 0 && <span className="muted"> · {data.beforeOpening === 1 ? "1 older entry is" : `${data.beforeOpening} older entries are`} already included in it</span>}
          </p>
        ) : (
          <p className="muted">Not entered yet, so the balance below counts from zero.</p>
        )}
      </Card>

      <Card title={`Money in and out, ${month.label}`}>
        <DataTable
          rows={data.entries}
          emptyTitle="No entries for this month"
          columns={[
            { header: "Date", render: (e) => date(e.day) },
            {
              header: "Details",
              render: (e) => (
                <>
                  <strong>{e.title}</strong>
                  <br />
                  <small className="muted">{[e.flat && `Flat ${e.flat}`, e.party, e.category, e.note].filter(Boolean).join(" · ")}</small>
                  {e.was !== null && e.was !== undefined && <><br /><small className="muted">First entered as {money(e.was)}</small></>}
                  {e.cancelled && <><br /><Badge value="Cancelled" tone="red" /> <small className="muted">{e.cancelled}</small></>}
                </>
              ),
            },
            { header: "Method", render: (e) => <>{methodName(e.method)}<br /><small className="muted">{e.reference}</small></> },
            { header: "Received", align: "right", render: (e) => <Amount value={e.in} cancelled={e.cancelled} /> },
            { header: "Spent", align: "right", render: (e) => <Amount value={e.out} cancelled={e.cancelled} /> },
            { header: "Balance", align: "right", render: (e) => money(e.balance) },
            {
              header: "Proof",
              render: (e) => {
                if (e.receipt) {
                  return (
                    <button type="button" className="icon-btn" aria-label={`Download bill for ${e.title}`} onClick={() => save(`/documents/${e.receipt._id}/download`, e.receipt.originalName)}>
                      <Paperclip size={16} />
                    </button>
                  );
                }
                if (admin && e.kind === "income" && !e.cancelled) {
                  return <button type="button" className="btn btn-secondary btn-sm" onClick={() => setDialog({ type: "void", entry: e })}>Remove</button>;
                }
                return "—";
              },
            },
          ]}
        />
      </Card>

      <Card title="Flat by flat">
        <DataTable
          rows={data.flats}
          emptyTitle="No charges raised for this month"
          columns={[
            { header: "Flat", render: (f) => <>{f.flat}{f.mine && <small className="muted"> (yours)</small>}</> },
            { header: "Charge", render: (f) => <>{f.title}{f.adjusted && <><br /><small className="muted">{f.adjusted}</small></>}</> },
            { header: "Amount", align: "right", render: (f) => money(f.amount) },
            { header: "Paid", align: "right", render: (f) => money(f.paid) },
            { header: "Pending", align: "right", render: (f) => money(f.balance) },
            { header: "Status", render: (f) => <Badge value={f.status} /> },
          ]}
        />
      </Card>

      <Card title={`Yet to be paid, up to ${month.label}`}>
        <DataTable
          rows={data.dues.map((d) => ({ ...d, _id: d.flat }))}
          emptyTitle="Nothing is pending"
          columns={[
            { header: "Flat", key: "flat" },
            { header: "For", render: (d) => d.charges.join(", ") },
            { header: "Total due", align: "right", render: (d) => money(d.amount) },
          ]}
        />
      </Card>

      <Card title="Month by month">
        <DataTable
          rows={[...data.months].reverse().slice(0, 24).map((m) => ({ ...m, _id: m.period }))}
          columns={[
            { header: "Month", render: (m) => <button type="button" className="link-btn" onClick={() => setPeriod(m.period)}>{m.label}</button> },
            { header: "Opening", align: "right", render: (m) => money(m.opening) },
            { header: "Received", align: "right", render: (m) => money(m.received) },
            { header: "Spent", align: "right", render: (m) => money(m.spent) },
            { header: "Closing", align: "right", render: (m) => money(m.closing) },
          ]}
        />
      </Card>

      {dialog?.type === "opening" && (
        <FormModal
          title={opening ? "Change opening balance" : "Enter opening balance"}
          onClose={() => setDialog(null)}
          values={{ amount: opening?.amount ?? "", date: inputDate(opening?.date || new Date()) }}
          fields={[
            { name: "amount", label: "Cash and bank balance (₹)", type: "number", min: 0, step: "0.01", required: true },
            { name: "date", label: "Held on", type: "date", required: true, max: inputDate(new Date()), hint: "Entries from this day onwards are counted" },
            ...(opening ? [{ name: "reason", label: "Reason for the change", required: true, full: true }] : []),
          ]}
          onSubmit={async (values) => {
            await API.put("/accounts/opening", clean(values));
            done("Opening balance saved");
          }}
        />
      )}
      {dialog?.type === "income" && (
        <FormModal
          title="Record other income"
          onClose={() => setDialog(null)}
          values={{ incomeDate: inputDate(new Date()), method: "UPI" }}
          fields={[
            { name: "title", label: "What it is", required: true, full: true, placeholder: "Bank interest, hall fee…" },
            { name: "amount", label: "Amount (₹)", type: "number", min: 0.01, step: "0.01", required: true },
            { name: "incomeDate", label: "Date received", type: "date", required: true, max: inputDate(new Date()) },
            { name: "source", label: "Received from" },
            { name: "method", label: "Method", type: "select", options: METHODS },
            { name: "reference", label: "Reference number" },
          ]}
          onSubmit={async (values) => {
            const res = await API.post("/accounts/income", clean(values));
            done(["Income recorded", res.data.note].filter(Boolean).join(". "));
          }}
        />
      )}
      {dialog?.type === "void" && (
        <FormModal
          title={`Remove "${dialog.entry.title}"`}
          submitLabel="Remove from balance"
          onClose={() => setDialog(null)}
          fields={[{ name: "reason", label: "Reason", type: "textarea", rows: 2, maxLength: 300, required: true }]}
          onSubmit={async (values) => {
            await API.delete(`/accounts/income/${dialog.entry._id}`, { data: values });
            done("Entry removed from the balance");
          }}
        />
      )}
    </>
  );
}
